#!/usr/bin/env node
/**
 * Fetches what OpenStreetMap says about the streets of the San Francisco model.
 *
 * The model's street lines were exported from OpenStreetMap and lost everything but their shape on
 * the way: a motorway, an alley and a crossing are all the same grey bar. Their corners still match
 * the map's to the millimetre, so the map itself can say which is which, and does it better than any
 * guess from how close the houses are. `world/sf-streets.ts` draws the city's streets from this file
 * and `scripts/traffic/bake-lanes.mjs` lets cars onto the ones it drew.
 *
 * Writes `content/osm/san-francisco-ways.txt`, which is committed, so that `optimise-sf.mjs` and
 * `bake-lanes.mjs` need no network. One line a way, `kind oneway lanes level` and then its corners in
 * decimetres in the model's own frame, each as the step from the one before. Read by
 * `world/sf-ways.ts`, which says what the letters mean.
 *
 *   node scripts/sf-ways.mjs [--outer|--south] [answer.json]   an Overpass answer already on disk, or a new one
 *
 * With `--outer` it is the ways of the whole city, for the squares round the model that
 * `scripts/outer/bake.mjs` makes, and they go to `content/osm/outer-ways.txt`. That was fetched in two
 * goes: `--south` adds the ways down to the county line to what is in the file, and touches none of
 * it. So nothing that was measured off the older streets moves because the map has changed since.
 *
 * Map data (c) OpenStreetMap contributors, ODbL.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const isSouth = process.argv.includes('--south');
const isOuter = isSouth || process.argv.includes('--outer');
const [saved] = process.argv.slice(2).filter((word) => !word.startsWith('--'));
const OUTPUT = join(ROOT, `content/osm/${isOuter ? 'outer' : 'san-francisco'}-ways.txt`);
/** How far south the first go went: a way that reaches farther north than this is in the file. */
const FIRST_FOOT_LAT = 37.73;
const WHERE = isSouth
  ? '37.700,-122.530,37.735,-122.360'
  : isOuter
    ? `${FIRST_FOOT_LAT},-122.530,37.840,-122.360`
    : '37.735,-122.462,37.812,-122.372';
const SERVER = 'https://overpass-api.de/api/interpreter';
const QUERY = `[out:json][timeout:150];way["highway"](${WHERE});out body geom;`;

/**
 * Where the model's zero is in web mercator. Found by laying the model's 52,000 street corners over
 * the map's: at this offset the middle one is out by less than a millimetre. (The landmarks in
 * `content/georef/` put it 62 m away, which is within what they claim for themselves.)
 */
const ORIGIN = { x: -13_627_020.152, y: 4_548_809.86 };
const EARTH_M = 6_378_137;

const KINDS = {
  motorway: 'F',
  trunk: 'A',
  primary: 'A',
  secondary: 'A',
  tertiary: 'S',
  residential: 'S',
  unclassified: 'S',
  living_street: 'S',
  motorway_link: 'L',
  trunk_link: 'L',
  primary_link: 'L',
  secondary_link: 'L',
  tertiary_link: 'L',
  service: 'V',
  pedestrian: 'Q',
  footway: 'P',
  path: 'P',
  steps: 'T',
  cycleway: 'P',
  track: 'P',
};
/** Ways into a garage and rows of a car park. */
const YARDS = new Set(['driveway', 'parking_aisle', 'drive-through', 'emergency_access']);
/** Every street is drawn with pavements and crossings of its own. */
const KERBSIDE = new Set(['sidewalk', 'crossing', 'traffic_island', 'access_aisle', 'link']);

function kindOf(tags) {
  const kind = KINDS[tags.highway];
  if (kind === undefined || tags.area === 'yes' || tags.indoor === 'yes' || tags.access === 'no') {
    return null;
  }
  if (kind === 'V' && (YARDS.has(tags.service) || tags.access === 'private')) return null;
  const onFoot = kind === 'P' || kind === 'T' || kind === 'Q';
  if (onFoot && (KERBSIDE.has(tags.footway) || KERBSIDE.has(tags.path) || tags.crossing)) {
    return null;
  }
  // Under the ground or over somebody's head, a path is not on the ground, which is all there is.
  if (onFoot && (tags.tunnel || tags.bridge || tags.covered === 'yes')) return null;
  return kind;
}

function lineOf({ tags, geometry }) {
  const kind = kindOf(tags);
  if (kind === null) return null;
  const isRound = tags.junction === 'roundabout' || tags.highway === 'motorway';
  const oneWay =
    tags.oneway === 'yes' || tags.oneway === '-1' || (isRound && tags.oneway !== 'no') ? 1 : 0;
  const lanes = Math.max(0, Number.parseInt(tags.lanes ?? '0', 10) || 0);
  const level =
    tags.tunnel !== undefined && tags.tunnel !== 'no'
      ? tags.tunnel === 'building_passage'
        ? 0
        : -1
      : tags.bridge !== undefined && tags.bridge !== 'no'
        ? 1
        : 0;
  const rad = Math.PI / 180;
  const corners = geometry.map(({ lat, lon }) => [
    Math.round((EARTH_M * lon * rad - ORIGIN.x) * 10),
    Math.round((EARTH_M * Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2)) - ORIGIN.y) * 10),
  ]);
  if (tags.oneway === '-1') corners.reverse();
  const steps = corners.flatMap(([x, y], i) => {
    const [fromX, fromY] = corners[i - 1] ?? [0, 0];
    return x === fromX && y === fromY && i > 0 ? [] : [x - fromX, y - fromY];
  });
  return steps.length < 4 ? null : [kind, oneWay, lanes, level, ...steps].join(' ');
}

async function answer() {
  if (saved !== undefined) return JSON.parse(await readFile(saved, 'utf8'));
  const response = await fetch(SERVER, {
    method: 'POST',
    headers: {
      'user-agent': 'map-tool/1.0',
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: `data=${encodeURIComponent(QUERY)}`,
  });
  if (!response.ok) throw new Error(`The map server said ${response.status}.`);
  return response.json();
}

const { elements, osm3s } = await answer();
const lines = elements
  .filter((way) => way.type === 'way')
  .filter(({ geometry }) => !isSouth || geometry.every(({ lat }) => lat < FIRST_FOOT_LAT))
  .sort((a, b) => a.id - b.id)
  .map(lineOf)
  .filter((line) => line !== null);
const had = isSouth ? (await readFile(OUTPUT, 'utf8')).trimEnd().split('\n') : [];
const head = [
  '# Streets and paths of San Francisco. Map data (c) OpenStreetMap contributors, ODbL.',
  `# As of ${osm3s.timestamp_osm_base}. Written by scripts/sf-ways.mjs, read by world/sf-ways.ts.`,
];
if (isSouth && had.some((line) => line.startsWith('# South'))) {
  throw new Error('The south is in the file. Take it out from its own heading on, then ask again.');
}
const added = `# South of the first, as of ${osm3s.timestamp_osm_base}.`;
await mkdir(dirname(OUTPUT), { recursive: true });
await writeFile(OUTPUT, `${[...(isSouth ? [...had, added] : head), ...lines].join('\n')}\n`);
console.log(`${lines.length} ways, ${(Buffer.byteLength(lines.join('\n')) / 1024).toFixed(0)} KB`);
