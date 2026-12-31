#!/usr/bin/env node
/**
 * Finds the houses that were built after the city's survey, west and south of the model.
 *
 *   node scripts/outer/new-houses.mjs [--south] ANSWER...
 *
 * `houses.mjs` takes its outlines from a survey of 2010, so whatever went up since was an empty lot:
 * a hospital, a school's sports hall, whole blocks of flats at Mission Bay's back door. An ANSWER is
 * what an Overpass server says to `(way[building];relation[building];);out body geom;` for some
 * box, or for a list of ids. What it has and `content/osm/outer-houses.txt` has bare ground for is
 * written to `content/osm/new-houses.txt`, a line each as `houses.mjs` explains it. `source.mjs`
 * reads both, so bake afterwards as after any change of the houses. With `--south` the lines in the
 * file stay, and what is new south of where the city used to end is added to them.
 *
 * Map data (c) OpenStreetMap contributors, ODbL.
 */
import { readFileSync, writeFileSync } from 'node:fs';

import { createServer } from 'vite';

import { toWorld } from './lib.mjs';

const ROOT = new URL('../../', import.meta.url);
const isSouth = process.argv.includes('--south');
const answers = process.argv.slice(2).filter((word) => !word.startsWith('--'));
if (answers.length === 0) throw new Error('Say which files the answers are in.');
/** Where the city ended when the file was first written. */
const FIRST_FOOT_Z = 5112;
const CELL_M = 1;
const STRAIGHT_M = 0.4;
const LEAST_M2 = 45;
const LEAST_YARD_M2 = 40;
/** More of it than this under a roof that is there, and it is there. */
const TAKEN_SHARE = 0.25;
const STOREY_M = 3.3;
const SLENDER = 3.5;
/** Of a house that nobody noted a height of: by what it is, or else by how big it is. */
const USUAL_M = { school: 9, hospital: 20, apartments: 14, industrial: 9, service: 5, garage: 3.2, shed: 3, greenhouse: 3.5 }; // prettier-ignore
/** The map has no height for these: from what is known of their floors. */
const LOOKED_UP_M = new Map([
  ['w1349894682', 16.5],
  ['w1246126991', 17],
  ['w892145927', 12],
  ['w256494088', 10],
  ['w197055407', 14],
  ['r3644126', 15],
  ['w1288588410', 10],
  // Over a deck of cars, both of them.
  ['w266000432', 13.5],
  ['w1475450515', 15],
]);
/** Not houses, or not above the ground. */
const NO_HOUSE =
  /^(no|roof|construction|ruins|tower|train_station|carport|canopy|bridge|pier|ship|houseboat|boat|tent|container|static_caravan|kiosk|toilets)$/;
/** On the water, or a deck that is only just over the street. */
const BY_HAND = new Set(['w847856761', 'w32441852']);

const vite = await createServer({
  configFile: false,
  root: ROOT.pathname,
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
  logLevel: 'error',
});
const { DISTRICT_BOX, MODEL_BOX, OUTER_BOX, isInBox } = await vite.ssrLoadModule(
  '/packages/engine/src/outer/ground.ts',
);
const { readHouses } = await vite.ssrLoadModule('/packages/engine/src/outer/bake/houses.ts');
await vite.close();

const [originX, originZ] = [OUTER_BOX.minX, OUTER_BOX.minZ];
const columns = Math.ceil((OUTER_BOX.maxX - originX) / CELL_M);
const lines = Math.ceil((OUTER_BOX.maxZ - originZ) / CELL_M);
const taken = new Uint8Array(columns * lines);

/** Every cell whose middle is inside: over all the rings, so that a yard is outside. */
function cellsOf(rings) {
  const cells = [];
  const zs = rings[0].map(([, z]) => z);
  const from = Math.max(0, Math.ceil((Math.min(...zs) - originZ) / CELL_M - 0.5));
  const to = Math.min(lines - 1, Math.floor((Math.max(...zs) - originZ) / CELL_M - 0.5));
  for (let line = from; line <= to; line += 1) {
    const z = originZ + (line + 0.5) * CELL_M;
    const cuts = rings.flatMap((ring) =>
      ring.flatMap(([ax, az], n) => {
        const [bx, bz] = ring.at(n - 1);
        return az > z === bz > z ? [] : [((bx - ax) * (z - az)) / (bz - az) + ax];
      }),
    );
    cuts.sort((a, b) => a - b);
    for (let at = 0; at + 1 < cuts.length; at += 2) {
      const first = Math.max(0, Math.ceil((cuts[at] - originX) / CELL_M - 0.5));
      const last = Math.min(columns - 1, Math.floor((cuts[at + 1] - originX) / CELL_M - 0.5));
      for (let column = first; column <= last; column += 1) cells.push(line * columns + column);
    }
  }
  return cells;
}

const text = (name) => readFileSync(new URL(`content/osm/${name}`, ROOT), 'utf8');
const OUTPUT = 'new-houses.txt';
const had = isSouth ? text(OUTPUT).trimEnd().split('\n') : [];
for (const name of ['outer-houses.txt', 'rim-houses.txt', ...(isSouth ? [OUTPUT] : [])]) {
  for (const { rings } of readHouses(text(name))) {
    for (const cell of cellsOf(rings.map((ring) => ring.map(({ x, z }) => [x, z])))) taken[cell] = 1; // prettier-ignore
  }
}

const areaOf = (ring) =>
  ring.reduce((sum, [x, z], n) => {
    const [px, pz] = ring.at(n - 1);
    return sum + (px * z - x * pz) / 2;
  }, 0);

/** Drops the corners that hardly turn, least first, as long as none of them matters. */
function straightened(ring) {
  const points = ring.filter(([x, z], n) => {
    const [px, pz] = ring.at(n - 1);
    return Math.hypot(x - px, z - pz) > 0.05;
  });
  while (points.length > 3) {
    const off = points.map(([x, z], n) => {
      const [ax, az] = points.at(n - 1);
      const [bx, bz] = points[(n + 1) % points.length];
      const long = Math.hypot(bx - ax, bz - az) || 1e-9;
      return Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / long;
    });
    const least = Math.min(...off);
    if (least >= STRAIGHT_M) break;
    points.splice(off.indexOf(least), 1);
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

const number = (word) => {
  const value = Number.parseFloat(word ?? '');
  return Number.isFinite(value) ? (/['ft]/.test(word) ? value * 0.3048 : value) : null;
};
function heightOf(id, tags, area) {
  const floors = number(tags['building:levels']);
  return (
    number(tags.height) ??
    LOOKED_UP_M.get(id) ??
    (floors === null ? null : floors * STOREY_M + 1) ??
    USUAL_M[tags.building] ??
    // A hut in a yard, a house, or a hall.
    (area < 70 ? 3.6 : area < 400 ? 7.5 : 9)
  );
}
function useOf({ building, amenity, shop }, area) {
  if (amenity === 'parking') return 'w';
  if (/^(industrial|warehouse|garage|garages|parking|hangar|shed|service|greenhouse)$/.test(building)) return 'w'; // prettier-ignore
  if (shop !== undefined || /^(retail|commercial|hotel|office)$/.test(building)) return 's';
  return building === 'yes' && area > 900 ? 'w' : 'h';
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

const elements = new Map(
  answers
    .flatMap((name) => JSON.parse(readFileSync(name, 'utf8')).elements)
    .map((element) => [element.type[0] + element.id, element]),
);
// The biggest first: what the map has inside it or over it is a part of the same house.
const houses = [...elements]
  .flatMap(([id, element]) => {
    const { outer, inner } = outlinesOf(element);
    return outer.map((ring) => ({ id, tags: element.tags ?? {}, ring, inner }));
  })
  .map((house) => ({ ...house, area: Math.abs(areaOf(house.ring)) }))
  .sort((a, b) => b.area - a.area || (a.id < b.id ? -1 : 1));
const rows = [];
for (const { id, tags, ring: whole, inner, area } of houses) {
  if (BY_HAND.has(id) || NO_HOUSE.test(tags.building) || Number(tags.layer) < 0) continue;
  if (tags.location === 'underground' || area < LEAST_M2) continue;
  // North of the model are the wharves, where every shed was put up by hand.
  if (!whole.every(([x, z]) => isInBox(OUTER_BOX, x, z) && z > MODEL_BOX.minZ)) continue;
  if (isSouth && whole.every(([, z]) => z < FIRST_FOOT_Z)) continue;
  if (whole.some(([x, z]) => isInBox(MODEL_BOX, x, z) || isInBox(DISTRICT_BOX, x, z))) continue;
  const high = Math.min(heightOf(id, tags, area), SLENDER * Math.sqrt(area));
  if (high < 2.2) continue;
  const ring = straightened(whole);
  const yards = inner
    .map(straightened)
    .filter((yard) => yard.length > 2 && Math.abs(areaOf(yard)) > LEAST_YARD_M2);
  const cells = cellsOf([ring, ...yards]);
  if (cells.filter((cell) => taken[cell] === 1).length >= cells.length * TAKEN_SHARE) continue;
  for (const cell of cells) taken[cell] = 1;
  const line = `${useOf(tags, area)} ${Math.round(high * 10)} ${[ring, ...yards].map(written).join(' / ')}`;
  const square = ring[0].map((at) => Math.floor(at / 500));
  rows.push({ area, square, line });
}
rows.sort((a, b) => a.square[1] - b.square[1] || a.square[0] - b.square[0] || (a.line < b.line ? -1 : 1)); // prettier-ignore
writeFileSync(
  new URL(`content/osm/${OUTPUT}`, ROOT),
  `${[
    ...(isSouth
      ? had
      : [
          '# Houses newer than the survey. Outlines (c) OpenStreetMap contributors, ODbL.',
          '# Written by scripts/outer/new-houses.mjs. scripts/outer/houses.mjs says what a line means.',
        ]),
    ...rows.map(({ line }) => line),
  ].join('\n')}\n`,
);
const squares = [...new Set(rows.map(({ square }) => square.join('_')))];
console.log(
  `${rows.length} houses, ${Math.round(rows.reduce((sum, { area }) => sum + area, 0))} m2, in the squares ${squares.join()}`,
);
