#!/usr/bin/env node
/**
 * Fetches what OpenStreetMap says the ground of the San Francisco model is: lawn, square, car park,
 * pitch, pier or water.
 *
 * The model has one grey sheet of land with a height every hundred metres. It does not know where
 * a park is, and its shore is out by a block: the Bay is drawn as sand in some places and stands in
 * the streets of Mission Bay in others. `world/sf-cut.ts` cuts the land along the lines of this
 * file and says of each piece what it is.
 *
 * Writes `content/osm/san-francisco-land.txt`, which is committed, so that `optimise-sf.mjs` needs
 * no network. One line a shape, in the order they are to be painted, later ones over earlier ones:
 * `kind detail` and then its rings with ` / ` between them, in decimetres in the model's own frame,
 * each corner as the step from the one before. What is inside an odd number of rings is inside.
 * Read by `world/sf-land-use.ts`, which says what the letters mean.
 *
 *   node scripts/sf-land-use.mjs [--outer] [answer.json]   an answer already on disk, or a new one
 *
 * With `--outer` it is the ground of the whole city, for `scripts/outer/bake.mjs`, and goes to
 * `content/osm/outer-land.txt`.
 *
 * Map data (c) OpenStreetMap contributors, ODbL.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const isOuter = process.argv.includes('--outer');
const [saved] = process.argv.slice(2).filter((word) => word !== '--outer');
const OUTPUT = join(ROOT, `content/osm/${isOuter ? 'outer' : 'san-francisco'}-land.txt`);
const SERVER = 'https://overpass-api.de/api/interpreter';
const WHERE = isOuter ? '(37.730,-122.530,37.840,-122.360)' : '(37.733,-122.464,37.814,-122.370)';
const QUERY = `[out:json][timeout:170];(${[
  '["leisure"~"^(park|garden|pitch|playground|golf_course|dog_park|nature_reserve|recreation_ground|common|track)$"]',
  '["landuse"~"^(grass|recreation_ground|cemetery|village_green|construction|brownfield|greenfield|railway|flowerbed|meadow|forest)$"]',
  '["natural"~"^(water|coastline|sand|beach|scrub|wood|grassland|bare_rock|wetland|heath)$"]',
  '["man_made"~"^(pier|breakwater)$"]',
  '["amenity"="parking"]',
  '["place"="square"]',
  '["highway"]["area"="yes"]',
  '["highway"="pedestrian"]',
]
  .map((filter) => `wr${filter}${WHERE};`)
  .join('')});out body geom;`;

/** The model's zero in web mercator, as `sf-ways.mjs` found it, and what is a metre there. */
const ORIGIN = { x: -13_627_020.152, y: 4_548_809.86 };
const EARTH_M = 6_378_137;
const SCALE = 0.7901985237203235;
/** The land that is baked, with a little to spare, in the model's units. The rest is not kept. */
const KEPT = isOuter
  ? { minX: -12500, maxX: 5300, minY: -6800, maxY: 7000 }
  : { minX: -4500, maxX: 4150, minY: -3000, maxY: 3250 };
/** How far a line may move for the sake of a corner less. */
const SLACK_M = 0.5;
/** A lawn on a traffic island or a bed under one tree is not worth cutting the land for. */
const LEAST_M2 = 60;
const LEAST_GARDEN_M2 = 200;
const LEAST_PIER_M2 = 150;
/** A pier drawn as a line, if it is not one finger of a marina. */
const LONG_PIER_M = 60;
const PIER_HALF_M = 2;

/**
 * In the order they are painted. The last two are the shore: water over any land, piers over water.
 * The numbers are what `detail` says of a pitch.
 */
const KINDS = ['grass', 'wood', 'sand', 'dirt', 'paving', 'parking', 'play', 'pitch'];
const LETTERS = {
  grass: 'G',
  wood: 'T',
  sand: 'B',
  dirt: 'D',
  paving: 'S',
  parking: 'C',
  play: 'Y',
  pitch: 'F',
  water: 'W',
  pond: 'L',
  pier: 'P',
};
const SPORTS = {
  tennis: 1,
  pickleball: 1,
  basketball: 2,
  baseball: 3,
  softball: 3,
  soccer: 4,
  american_football: 4,
  football: 4,
  field_hockey: 4,
  rugby: 4,
};
const GREEN = {
  leisure: new Set([
    'park',
    'garden',
    'golf_course',
    'dog_park',
    'nature_reserve',
    'recreation_ground',
  ]),
  landuse: new Set([
    'grass',
    'recreation_ground',
    'cemetery',
    'village_green',
    'flowerbed',
    'meadow',
  ]),
  natural: new Set(['grassland', 'wetland', 'heath']),
};
/** Parks by name only: a square is paved, whatever the trees on it are called. */
const PAVED_PARK = /plaza|union square|promenade|terminal/i;
const GREEN_PLAZA = /alta plaza/i;

function kindOf(tags) {
  if (tags.leisure === 'pitch') return 'pitch';
  if (tags.leisure === 'playground' || tags.leisure === 'track') return 'play';
  if (tags.amenity === 'parking') {
    return (tags.parking ?? 'surface') === 'surface' ? 'parking' : null;
  }
  if (tags.highway !== undefined) {
    return tags.area === 'yes' || tags.type === 'multipolygon' ? 'paving' : null;
  }
  if (tags.natural === 'water') return /creek/i.test(tags.name ?? '') ? 'water' : 'pond';
  if (tags.natural === 'sand' || tags.natural === 'beach') return 'sand';
  if (tags.natural === 'bare_rock') return 'dirt';
  if (/^(wood|scrub)$/.test(tags.natural ?? '') || tags.landuse === 'forest') return 'wood';
  if (/^(construction|brownfield|greenfield|railway)$/.test(tags.landuse ?? '')) return 'dirt';
  if (tags.place === 'square' && tags.leisure !== 'park') return 'paving';
  // A common in the middle of town is a square, and one with a lawn on it is an airfield of old.
  if (tags.leisure === 'common') {
    return tags.landuse === 'grass' || tags.surface === 'grass' ? 'grass' : 'paving';
  }
  // The tide goes in and out of Crissy Marsh, and the map of the shore stops at the beach.
  if (tags.wetland === 'tidalflat' && tags.tidal === 'yes') return 'water';
  if (tags.leisure === 'park' && PAVED_PARK.test(tags.name ?? '') && !GREEN_PLAZA.test(tags.name)) {
    return 'paving';
  }
  if (Object.entries(GREEN).some(([key, values]) => values.has(tags[key]))) return 'grass';
  return null;
}

const rad = Math.PI / 180;
/** Decimetres in the model's frame. Everything below is in those. */
const place = ({ lat, lon }) => [
  Math.round((EARTH_M * lon * rad - ORIGIN.x) * 10),
  Math.round((EARTH_M * Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2)) - ORIGIN.y) * 10),
];
const DM = 10 / SCALE;
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

function areaOf(ring) {
  return ring.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = ring[(i + 1) % ring.length];
    return sum + (x * nextY - nextX * y) / 2;
  }, 0);
}

/** Leaves out the corners that a line within {@link SLACK_M} can do without. */
function plainer(line) {
  if (line.length < 3) return line;
  const [first] = line;
  const last = line[line.length - 1];
  const length = Math.hypot(last[0] - first[0], last[1] - first[1]);
  let worst = 0;
  let at = 0;
  line.forEach(([x, y], i) => {
    const away =
      length === 0
        ? Math.hypot(x - first[0], y - first[1])
        : Math.abs((last[0] - first[0]) * (y - first[1]) - (last[1] - first[1]) * (x - first[0])) /
          length;
    if (away > worst) [worst, at] = [away, i];
  });
  if (worst <= SLACK_M * DM) return [first, last];
  return [...plainer(line.slice(0, at + 1)).slice(0, -1), ...plainer(line.slice(at))];
}

const plainerRing = (ring) => plainer([...ring, ring[0]]).slice(0, -1);

/** Lines that go on from each other, end to end, as one. */
function joined(lines) {
  const left = lines.filter((line) => line.length > 1).map((line) => [...line]);
  const whole = [];
  while (left.length > 0) {
    let line = left.pop();
    for (let found = true; found && !same(line[0], line[line.length - 1]);) {
      found = false;
      for (let i = 0; i < left.length && !found; i += 1) {
        const other = left[i];
        const end = line[line.length - 1];
        if (same(other[0], end)) line = [...line, ...other.slice(1)];
        else if (same(other[other.length - 1], end)) line = [...line, ...other.reverse().slice(1)];
        else if (same(other[other.length - 1], line[0])) line = [...other, ...line.slice(1)];
        else if (same(other[0], line[0])) line = [...other.reverse(), ...line.slice(1)];
        else continue;
        left.splice(i, 1);
        found = true;
      }
    }
    whole.push(line);
  }
  return whole;
}

function ringsOf(element) {
  const lines =
    element.type === 'way'
      ? [element.geometry.map(place)]
      : element.members
          .filter(({ type, geometry }) => type === 'way' && geometry)
          .map(({ geometry }) => geometry.map(place));
  return joined(lines)
    .filter((line) => line.length > 3 && same(line[0], line[line.length - 1]))
    .map((line) => line.slice(0, -1));
}

/**
 * The Bay as one shape. The map has only its edge, with the land on the left all the way, from far
 * down the east shore round to the Golden Gate; the way back is over the sea, well off the model.
 */
function bayOf(elements) {
  const shore = joinedOneWay(
    elements
      .filter(({ type, tags }) => type === 'way' && tags?.natural === 'coastline')
      .map(({ geometry }) => geometry.map(place)),
  );
  const mainland = shore.find((line) => !same(line[0], line[line.length - 1]));
  if (
    mainland === undefined ||
    shore.filter((line) => line !== mainland).some((l) => areaOf(l) < 0)
  ) {
    throw new Error(
      'The shore is not one line any more. Look at the coastline ways in the answer.',
    );
  }
  const [start] = mainland;
  const end = mainland[mainland.length - 1];
  const far = 200_000;
  return [...mainland, [end[0] - far, end[1]], [end[0] - far, far], [far, far], [far, start[1]]];
}

/** As {@link joined}, but no line may be turned round, because which side is wet depends on it. */
function joinedOneWay(lines) {
  const left = lines.map((line) => [...line]);
  const whole = [];
  while (left.length > 0) {
    let line = left.pop();
    for (;;) {
      const next = left.findIndex((other) => same(other[0], line[line.length - 1]));
      const before = left.findIndex((other) => same(other[other.length - 1], line[0]));
      if (next >= 0) line = [...line, ...left.splice(next, 1)[0].slice(1)];
      else if (before >= 0) line = [...left.splice(before, 1)[0], ...line.slice(1)];
      else break;
    }
    whole.push(line);
  }
  return whole;
}

/** A plank walk that is only a line on the map, as wide as two people passing. */
function wideOf(line) {
  const half = PIER_HALF_M * DM;
  const side = (sign) =>
    line.map(([x, y], i) => {
      const [fromX, fromY] = line[Math.max(0, i - 1)];
      const [toX, toY] = line[Math.min(line.length - 1, i + 1)];
      const length = Math.hypot(toX - fromX, toY - fromY) || 1;
      return [
        Math.round(x - (sign * half * (toY - fromY)) / length),
        Math.round(y + (sign * half * (toX - fromX)) / length),
      ];
    });
  return [...side(1), ...side(-1).reverse()];
}

function piersOf(elements) {
  return elements.flatMap((element) => {
    if (!/^(pier|breakwater)$/.test(element.tags?.man_made ?? '')) return [];
    const rings = ringsOf(element);
    if (rings.length > 0) {
      const size = Math.max(...rings.map((ring) => Math.abs(areaOf(ring)))) / DM ** 2;
      return size < LEAST_PIER_M2 ? [] : [rings];
    }
    if (element.type !== 'way') return [];
    const line = plainer(element.geometry.map(place));
    const length = line
      .slice(1)
      .reduce((sum, [x, y], i) => sum + Math.hypot(x - line[i][0], y - line[i][1]), 0);
    return length < LONG_PIER_M * DM ? [] : [[wideOf(line)]];
  });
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
elements.sort((a, b) => a.id - b.id);

/**
 * The square in front of City Hall, which the map has only the gardens and playgrounds of. Its
 * corners are out in the streets round it.
 */
const CITY_HALL_SQUARE = [
  { lat: 37.77837, lon: -122.41981 },
  { lat: 37.77855, lon: -122.41836 },
  { lat: 37.78018, lon: -122.41868 },
  { lat: 37.78, lon: -122.42013 },
].map(place);

/**
 * The forecourt round three sides of St Mary's Cathedral. The map calls it parking at the kerb,
 * which is otherwise left out, and it would be back yards with no houses.
 */
const CATHEDRAL_COURT = 547_204_366;

/**
 * The decks of the shopping centre at Masonic and Geary. Many storeys of parking are a house to the
 * map, and are left out as houses are; but the model has none here, and they would be back yards.
 */
const DECKS = new Set([581_937_740, 1_343_562_514]);
const kindOfPlace = ({ id, tags = {} }) => {
  if (id === CATHEDRAL_COURT) return 'paving';
  return DECKS.has(id) ? 'parking' : kindOf(tags);
};

const land = elements.flatMap((element) => {
  const tags = element.tags ?? {};
  const kind = kindOfPlace(element);
  if (kind === null) return [];
  const rings = ringsOf(element);
  const size = Math.max(0, ...rings.map((ring) => Math.abs(areaOf(ring)))) / DM ** 2;
  if (size < (tags.leisure === 'garden' ? LEAST_GARDEN_M2 : LEAST_M2)) return [];
  const [sport = ''] = (tags.sport ?? '').split(';');
  // One pitch each, so that each can have lines of its own.
  const shapes = kind === 'pitch' ? rings.map((ring) => [ring]) : [rings];
  return shapes.map((shape) => ({ kind, size, detail: SPORTS[sport] ?? 0, rings: shape }));
});
const shapes = [
  { kind: 'paving', detail: 0, rings: [CITY_HALL_SQUARE] },
  // The big ones first: a lawn in a wood in a park.
  ...land
    .filter(({ kind }) => KINDS.includes(kind))
    .sort((a, b) => {
      // Lawns lie in squares as well as squares in parks; what is marked out lies on all of them.
      const rank = ({ kind }) => Math.max(KINDS.indexOf('paving'), KINDS.indexOf(kind));
      return rank(a) - rank(b) || b.size - a.size;
    }),
  ...land.filter(({ kind }) => kind === 'pond'),
  { kind: 'water', detail: 0, rings: [bayOf(elements)] },
  ...land.filter(({ kind }) => kind === 'water'),
  ...piersOf(elements).map((rings) => ({ kind: 'pier', detail: 0, rings })),
];

const lines = shapes.flatMap(({ kind, detail, rings }) => {
  const kept = rings
    .map(plainerRing)
    .filter((ring) => ring.length > 2)
    .filter((ring) => {
      const xs = ring.map(([x]) => x / 10);
      const ys = ring.map(([, y]) => y / 10);
      return (
        Math.max(...xs) > KEPT.minX &&
        Math.min(...xs) < KEPT.maxX &&
        Math.max(...ys) > KEPT.minY &&
        Math.min(...ys) < KEPT.maxY
      );
    });
  if (kept.length === 0) return [];
  const text = kept.map((ring) =>
    ring
      .flatMap(([x, y], i) => {
        const [fromX, fromY] = ring[i - 1] ?? [0, 0];
        return [x - fromX, y - fromY];
      })
      .join(' '),
  );
  return [`${LETTERS[kind]} ${detail} ${text.join(' / ')}`];
});
const head = [
  '# What the ground of San Francisco is. Map data (c) OpenStreetMap contributors, ODbL.',
  `# As of ${osm3s.timestamp_osm_base}. Written by scripts/sf-land-use.mjs, read by world/sf-land-use.ts.`,
];
await mkdir(dirname(OUTPUT), { recursive: true });
await writeFile(OUTPUT, `${[...head, ...lines].join('\n')}\n`);
console.log(
  `${lines.length} shapes, ${(Buffer.byteLength(lines.join('\n')) / 1024).toFixed(0)} KB`,
);
