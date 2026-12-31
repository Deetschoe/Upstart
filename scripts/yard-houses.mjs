#!/usr/bin/env node
/**
 * Finds the houses the bought model left out, and writes them down for `optimise-sf.mjs` to put up.
 *
 *   node scripts/yard-houses.mjs SOURCES
 *
 * Whoever drew the model skipped nearly every house that the map has as a relation, which is each one
 * with a yard in it, and what was built since is not in it either: a school, a hotel or a block of
 * flats was an empty lot. Whatever OpenStreetMap has a house on and the model has bare ground is
 * written to `content/osm/yard-houses.txt`, a line each as `outer/houses.mjs` explains it: the
 * outline from OpenStreetMap, and its height from there or, where nobody noted it, from the city's own survey.
 * Those that want a look of their own are in `mission-bay.mjs` and are left out here, and so is
 * what the game builds by hand.
 *
 * SOURCES keeps the answers. Its `houses` is the folder of the same name that `outer/houses.mjs` fills.
 *
 * Map data (c) OpenStreetMap contributors, ODbL. Heights from DataSF (ynuv-fyni, PDDL).
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

import { NodeIO } from '@gltf-transform/core';
import { createServer } from 'vite';

import { PLACEMENT, SCALE, kept, toMercator, toWorld } from './outer/lib.mjs';

const ROOT = new URL('../', import.meta.url);
const [sources] = process.argv.slice(2);
if (sources === undefined) throw new Error('Say which folder the downloads are in.');
const SERVER = 'https://overpass-api.de/api/interpreter';
const EARTH_M = 6_378_137;
/** One question of the map covers this much of the game, so that no answer is too long. */
const TILE_M = 1700;
const CELL_M = 1;
/** Out of a straight line by less than this, a corner is no use to anybody. */
const STRAIGHT_M = 0.55;
const LEAST_M2 = 45;
const LEAST_YARD_M2 = 40;
/** More of it than this under a roof that is there, and it is there. */
const TAKEN_SHARE = 0.4;
const STOREY_M = 3.3;
const SLENDER = 3.5;
const UNKNOWN_M = 10;
/** Not houses, or not above the ground. */
const NO_HOUSE =
  /^(no|roof|construction|ruins|tower|train_station|carport|canopy|anchorage|bridge|pier|ship|houseboat|boat|tent|container|grandstand|kiosk|toilets)$/;
/** Where the game stands something of its own that the map calls a house. */
const BY_HAND = new Set([
  // City Hall, the ballpark and St Mary's.
  ...['r7261820', 'r7330762', 'r7814696'],
  // Sheds and shelters in parks that are furnished by hand.
  ...['w1055773988', 'w1075265276', 'w1025679456', 'w1057034240', 'w1057034239', 'w1386525152'],
  // The glass hall at the foot of the Transamerica Pyramid, which is part of the redwoods there.
  'w1316030009',
  // What stands under and between the ramps of the Bay Bridge, where the decks and their columns are.
  ...['w1541139764', 'w1579648941'],
  // The adobe of Mission Dolores: `south/dolores.ts`.
  'w256442765',
]);

const vite = await createServer({
  configFile: false,
  root: ROOT.pathname,
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
  logLevel: 'error',
});
const { DISTRICT_BOX, MODEL_BOX, isInBox } = await vite.ssrLoadModule(
  '/packages/engine/src/outer/ground.ts',
);
const { readHouses } = await vite.ssrLoadModule('/packages/engine/src/outer/bake/houses.ts');
const { quarterPlots, readQuarter } = await vite.ssrLoadModule(
  '/packages/engine/src/world/quarter.ts',
);
await vite.close();

/** The model, cell by cell. */
const [originX, originZ] = [Math.floor(MODEL_BOX.minX), Math.floor(MODEL_BOX.minZ)];
const columns = Math.ceil((MODEL_BOX.maxX - originX) / CELL_M);
const lines = Math.ceil((MODEL_BOX.maxZ - originZ) / CELL_M);
const taken = new Uint8Array(columns * lines);
const surveyed = new Float32Array(columns * lines);

/** Calls `see` with every cell whose middle is inside: over all the rings, so that a yard is outside. */
function cellsOf(rings, see) {
  const zs = rings[0].map(([, z]) => z);
  const from = Math.max(0, Math.ceil((Math.min(...zs) - originZ) / CELL_M - 0.5));
  const to = Math.min(lines - 1, Math.floor((Math.max(...zs) - originZ) / CELL_M - 0.5));
  for (let line = from; line <= to; line += 1) {
    const z = originZ + (line + 0.5) * CELL_M;
    const cuts = [];
    for (const ring of rings) {
      ring.forEach(([ax, az], n) => {
        const [bx, bz] = ring.at(n - 1);
        if (az > z !== bz > z) cuts.push(((bx - ax) * (z - az)) / (bz - az) + ax);
      });
    }
    cuts.sort((a, b) => a - b);
    for (let at = 0; at + 1 < cuts.length; at += 2) {
      const first = Math.max(0, Math.ceil((cuts[at] - originX) / CELL_M - 0.5));
      const last = Math.min(columns - 1, Math.floor((cuts[at + 1] - originX) / CELL_M - 0.5));
      for (let column = first; column <= last; column += 1) see(line * columns + column);
    }
  }
}

const pairs = (ring) => ring.map(({ x, z }) => [x, z]);
const text = (name) => readFileSync(new URL(`content/osm/${name}`, ROOT), 'utf8');
for (const { rings } of [
  ...readHouses(text('rim-houses.txt')),
  ...quarterPlots(readQuarter(text('mission-bay.txt'))),
]) {
  cellsOf(rings.map(pairs), (cell) => (taken[cell] = 1));
}

/** The model as it was bought: what the bake takes out of it was taken out for a reason. */
const model = await new NodeIO().read(new URL('san_francisco_california_usa.glb', ROOT).pathname);
for (const node of model.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (mesh === null || !/building/i.test(`${node.getName()} ${mesh.getName()}`)) continue;
  const m = node.getWorldMatrix();
  for (const primitive of mesh.listPrimitives()) {
    const place = primitive.getAttribute('POSITION').getArray();
    const index = primitive.getIndices().getArray();
    const at = (corner) => {
      const [x, y, z] = place.subarray(index[corner] * 3, index[corner] * 3 + 3);
      return [
        (m[0] * x + m[4] * y + m[8] * z + m[12]) * SCALE + PLACEMENT.offsetX,
        (m[2] * x + m[6] * y + m[10] * z + m[14]) * SCALE + PLACEMENT.offsetZ,
      ];
    };
    for (let corner = 0; corner + 2 < index.length; corner += 3) {
      const face = [at(corner), at(corner + 1), at(corner + 2)];
      if (Math.abs(areaOf(face)) > 0.2) cellsOf([face], (cell) => (taken[cell] = 1));
    }
  }
}

for (const name of readdirSync(`${sources}/houses`).filter((file) => /^\d+\.json$/.test(file))) {
  for (const { hgt_median_m: high, shape } of JSON.parse(
    readFileSync(`${sources}/houses/${name}`, 'utf8'),
  )) {
    for (const polygon of shape?.coordinates ?? []) {
      const rings = polygon.map((line) => line.map(([lon, lat]) => toWorld(lon, lat)));
      if (isInBox(MODEL_BOX, ...rings[0][0])) cellsOf(rings, (cell) => (surveyed[cell] = high));
    }
  }
}

function areaOf(ring) {
  return ring.reduce((sum, [x, z], n) => {
    const [px, pz] = ring.at(n - 1);
    return sum + (px * z - x * pz) / 2;
  }, 0);
}

/** Drops the corners that hardly turn, least first, as long as none of them matters. */
function straightened(ring) {
  const points = ring.filter(([x, z], n) => {
    const [px, pz] = ring.at(n - 1);
    return Math.hypot(x - px, z - pz) > 0.05;
  });
  while (points.length > 3) {
    let least = STRAIGHT_M;
    let at = -1;
    points.forEach(([x, z], n) => {
      const [ax, az] = points.at(n - 1);
      const [bx, bz] = points[(n + 1) % points.length];
      const long = Math.hypot(bx - ax, bz - az) || 1e-9;
      const off = Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / long;
      if (off < least) [least, at] = [off, n];
    });
    if (at < 0) break;
    points.splice(at, 1);
  }
  return points;
}

/** The outlines of a relation come in pieces, which go together where they end alike. */
function joined(pieces) {
  const left = pieces.map((piece) => [...piece]);
  const same = ([ax, az], [bx, bz]) => ax === bx && az === bz;
  const done = [];
  while (left.length > 0) {
    let ring = left.shift();
    while (!same(ring[0], ring.at(-1))) {
      const next = left.findIndex(
        (piece) => same(piece[0], ring.at(-1)) || same(piece.at(-1), ring.at(-1)),
      );
      if (next < 0) break;
      const [piece] = left.splice(next, 1);
      ring = [...ring, ...(same(piece[0], ring.at(-1)) ? piece : piece.reverse()).slice(1)];
    }
    if (same(ring[0], ring.at(-1)) && ring.length > 3) done.push(ring.slice(0, -1));
  }
  return done;
}

const world = (geometry) => (geometry ?? []).filter(Boolean).map(({ lon, lat }) => toWorld(lon, lat)); // prettier-ignore
function outlinesOf(element) {
  const pieces = (role) =>
    joined((element.members ?? []).filter((m) => m.role === role && m.geometry).map((m) => world(m.geometry))); // prettier-ignore
  return element.type === 'way'
    ? { outer: joined([world(element.geometry)]), inner: [] }
    : { outer: pieces('outer'), inner: pieces('inner') };
}

const degrees = ([x, y]) => [
  ((2 * Math.atan(Math.exp(y / EARTH_M)) - Math.PI / 2) * 180) / Math.PI,
  ((x / EARTH_M) * 180) / Math.PI,
];
mkdirSync(`${sources}/yards`, { recursive: true });
const found = new Map();
for (let x = MODEL_BOX.minX; x < MODEL_BOX.maxX; x += TILE_M) {
  for (let z = MODEL_BOX.minZ; z < MODEL_BOX.maxZ; z += TILE_M) {
    const box = [
      ...degrees(toMercator(x, Math.min(z + TILE_M, MODEL_BOX.maxZ))),
      ...degrees(toMercator(Math.min(x + TILE_M, MODEL_BOX.maxX), z)),
    ].map((at) => at.toFixed(6));
    const query = `[out:json][timeout:170][bbox:${box.join()}];(way[building];relation[building];);out body geom;`;
    const name = `${sources}/yards/${Math.round(x)}_${Math.round(z)}.json`;
    const url = `${SERVER}?data=${encodeURIComponent(query)}`;
    for (const element of JSON.parse(await kept(name, url, 200)).elements) {
      found.set(element.type[0] + element.id, element);
    }
  }
}

const number = (word) => {
  const value = Number.parseFloat(word ?? '');
  return value > 0 ? (/['ft]/.test(word) ? value * 0.3048 : value) : null;
};
function heightOf(tags, noted) {
  const floors = number(tags['building:levels']);
  noted.sort((a, b) => a - b);
  return (
    number(tags.height) ??
    (floors === null ? null : floors * STOREY_M + 1) ??
    noted[Math.floor(noted.length / 2)] ??
    UNKNOWN_M
  );
}
function useOf({ building, amenity, shop, industrial }) {
  if (/^(industrial|warehouse|garage|garages|parking|hangar|shed|manufacture|depot|service)$/.test(building)) return 'w'; // prettier-ignore
  if (amenity === 'parking' || industrial !== undefined) return 'w';
  return shop !== undefined || /^(retail|commercial|hotel|office|supermarket)$/.test(building)
    ? 's'
    : 'h';
}
const written = (ring) => {
  let [px, pz] = [0, 0];
  return ring
    .map(([x, z]) => {
      const [i, j] = [Math.round(x * 10), Math.round(z * 10)];
      const step = `${i - px} ${j - pz}`;
      [px, pz] = [i, j];
      return step;
    })
    .join(' ');
};

const rows = [];
// The biggest first: what the map has inside it or over it is a part of the same house.
const houses = [...found]
  .flatMap(([id, element]) => {
    const { outer, inner } = outlinesOf(element);
    return outer.map((ring) => ({ id, tags: element.tags ?? {}, ring, inner }));
  })
  .map((house) => ({ ...house, area: Math.abs(areaOf(house.ring)) }))
  .sort((a, b) => b.area - a.area || (a.id < b.id ? -1 : 1));
for (const { id, tags, ring: whole, inner, area } of houses) {
  if (BY_HAND.has(id) || NO_HOUSE.test(tags.building) || Number(tags.layer) < 0) continue;
  if (tags.location === 'underground' || tags['building:levels'] === '0' || area < LEAST_M2) continue; // prettier-ignore
  if (!whole.every(([x, z]) => isInBox(MODEL_BOX, x, z) && !isInBox(DISTRICT_BOX, x, z))) continue;
  const ring = straightened(whole);
  const within = (yard) => {
    let inside = false;
    const [x, z] = yard[0];
    whole.forEach(([ax, az], n) => {
      const [bx, bz] = whole.at(n - 1);
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
    });
    return inside;
  };
  const yards = inner
    .map(straightened)
    .filter((yard) => yard.length > 2 && Math.abs(areaOf(yard)) > LEAST_YARD_M2 && within(yard));
  const cells = [];
  cellsOf([ring, ...yards], (cell) => cells.push(cell));
  if (cells.filter((cell) => taken[cell] === 1).length >= cells.length * TAKEN_SHARE) continue;
  const noted = cells.map((cell) => surveyed[cell]).filter((high) => high > 2.2);
  const high = Math.min(heightOf(tags, noted), SLENDER * Math.sqrt(area));
  if (high < 2.2) continue;
  for (const cell of cells) taken[cell] = 1;
  const line = `${useOf(tags)} ${Math.round(high * 10)} ${[ring, ...yards].map(written).join(' / ')}`;
  const [x, z] = ring[0];
  rows.push({ id, area, square: Math.floor(z / 500) * 100 + Math.floor(x / 500), line, tags });
}
rows.sort((a, b) => a.square - b.square || (a.line < b.line ? -1 : 1));
writeFileSync(
  new URL('content/osm/yard-houses.txt', ROOT),
  `# Houses the model left out. Outlines (c) OpenStreetMap contributors, ODbL.
# Written by scripts/yard-houses.mjs. scripts/outer/houses.mjs says what a line means.
${rows.map(({ line }) => line).join('\n')}
`,
);
if (process.env.LIST) writeFileSync(process.env.LIST, JSON.stringify(rows));
console.log(
  `${rows.length} houses, ${Math.round(rows.reduce((sum, { area }) => sum + area, 0))} m2`,
);
