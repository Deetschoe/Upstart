#!/usr/bin/env node
/**
 * Measures the houses round Alamo Square, so that the game can build them again as Victorians.
 *
 *   node scripts/sf-victorians.mjs            write packages/engine/src/alamo/plan.ts
 *   node scripts/sf-victorians.mjs --check    write nothing, and fail if that file is out of date
 *
 * The model has them as boxes with a level top. What is right about a box is where it stands, how
 * high it is and its outline, bays and all, and that is what is written here, with the street it
 * looks out on and how the ground lies in front of it. What the house then looks like is worked out
 * in `packages/engine/src/alamo/`. Run it after `optimise-sf.mjs`.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { format, resolveConfig } from 'prettier';

import { readCity } from './sf-read-city.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'packages/engine/src/alamo/plan.ts');

/** The park's own outline, and how far from it houses are still in its neighbourhood. */
const PARK = [
  [-1486, 392],
  [-1217, 353],
  [-1250, 166],
  [-1514, 209],
];
const REACH_M = 215;
/** The shops of Divisadero Street are shops, and no dwelling is this large or this high. */
const SHOPS_WEST_OF = -1583;
const LEAST_M2 = 45;
const MOST_M2 = 430;
const LEAST_HIGH_M = 6.5;
const MOST_HIGH_M = 18.5;
/** What stands in the way of the rule: churches, a school and an inn, by a point inside them. */
const NOT_HOMES = [
  [-1373, 113],
  [-1340, 3],
  [-1479, -61],
  [-1137, 57],
  [-1618, 352],
  [-1579, 379],
];
/** The houses that have a builder of their own, by a point inside them. */
const NAMED = {
  'steiner-722': [-1198, 269],
  'steiner-720': [-1198, 278],
  'steiner-718': [-1197, 284.5],
  'steiner-716': [-1195, 291.5],
  'steiner-714': [-1194, 298.5],
  'steiner-712': [-1193, 305.5],
  'steiner-710': [-1191, 312.5],
  'steiner-700': [-1193, 340],
  'steiner-1057': [-1283, -25],
  'golden-gate-1405': [-1292, -26],
  'golden-gate-1415': [-1305, -30],
  'golden-gate-1421': [-1314, -22],
};
/** The way a named house looks, where its other street is the nearer one. Radians. */
const LOOKS = { 'steiner-722': -1.41, 'steiner-1057': 1.73 };
/** The model has sheets far below the ground here and there. */
const DEEP_M = 0;
const KIND = { home: 2, shop: 3, roof: 4, road: 5, ground: 9, grass: 20 };
/** How far out of a wall its street may be. */
const STREET_M = 17;

const city = await readCity(ROOT);
const { corners, kinds, marks } = city;

// Everything flat, in squares of eight metres, to ask what the ground is.
const flat = new Map();
const inReach = (x, z) => x > -1760 && x < -970 && z > -80 && z < 640;
const roofs = [];
const walls = [];
for (let t = 0; t < city.count; t += 1) {
  const c = corners.subarray(t * 9, t * 9 + 9);
  if (!inReach(c[0], c[2])) continue;
  const kind = kinds[t];
  if (kind === KIND.roof) roofs.push(c);
  else if (kind === KIND.home || kind === KIND.shop) walls.push(c);
  else if (kind === KIND.road || kind === KIND.ground || kind >= KIND.grass) {
    const is =
      kind === KIND.road ? 'road' : kind === KIND.ground && marks[t * 12 + 3] > 5 ? 'path' : 'land';
    for (let i = low(c, 0); i <= high(c, 0); i += 1) {
      for (let j = low(c, 2); j <= high(c, 2); j += 1) {
        const key = `${i},${j}`;
        if (!flat.has(key)) flat.set(key, []);
        flat.get(key).push({ c, is });
      }
    }
  }
}
function low(c, axis) {
  return Math.floor(Math.min(c[axis], c[axis + 3], c[axis + 6]) / 8);
}
function high(c, axis) {
  return Math.floor(Math.max(c[axis], c[axis + 3], c[axis + 6]) / 8);
}

/** The highest ground under a point and what it is. */
function groundAt(x, z) {
  let best = null;
  for (const { c, is } of flat.get(`${Math.floor(x / 8)},${Math.floor(z / 8)}`) ?? []) {
    const area = (c[3] - c[0]) * (c[8] - c[2]) - (c[6] - c[0]) * (c[5] - c[2]);
    if (Math.abs(area) < 1e-6) continue;
    const b = ((x - c[0]) * (c[8] - c[2]) - (c[6] - c[0]) * (z - c[2])) / area;
    const d = ((c[3] - c[0]) * (z - c[2]) - (x - c[0]) * (c[5] - c[2])) / area;
    if (b < 0 || d < 0 || b + d > 1) continue;
    const y = c[1] + (c[4] - c[1]) * b + (c[7] - c[1]) * d;
    if (y > DEEP_M && (best === null || y > best.y)) best = { y, is };
  }
  return best;
}

/** Roof triangles that share corners are one house. */
function findHouses() {
  const parent = new Map();
  const find = (key) => {
    let at = key;
    while (parent.get(at) !== at) at = parent.get(at);
    parent.set(key, at);
    return at;
  };
  const keyOf = (c, i) => [c[i], c[i + 1], c[i + 2]].map((v) => Math.round(v * 20)).join();
  for (const c of roofs) {
    const keys = [0, 3, 6].map((i) => keyOf(c, i));
    for (const key of keys) if (!parent.has(key)) parent.set(key, key);
    for (const key of keys) parent.set(find(key), find(keys[0]));
  }
  const houses = new Map();
  for (const c of roofs) {
    const id = find(keyOf(c, 0));
    if (!houses.has(id)) houses.set(id, { roofs: [], foot: Infinity });
    houses.get(id).roofs.push(c);
  }
  for (const c of walls) {
    const key = [0, 3, 6].map((i) => keyOf(c, i)).find((k) => parent.has(k));
    if (key === undefined) continue;
    const house = houses.get(find(key));
    house.foot = Math.min(house.foot, c[1], c[4], c[7]);
  }
  return [...houses.values()].map(({ roofs: tops, foot }) => ({
    foot,
    top: tops[0][1],
    ring: outline(tops, keyOf),
  }));
}

/** The edges only one triangle has, joined up, and the longest loop of them. */
function outline(tops, keyOf) {
  const edges = new Map();
  const at = new Map();
  for (const c of tops) {
    const keys = [0, 3, 6].map((i) => {
      const key = keyOf(c, i);
      at.set(key, [c[i], c[i + 2]]);
      return key;
    });
    for (let i = 0; i < 3; i += 1) {
      const [a, b] = [keys[i], keys[(i + 1) % 3]];
      if (edges.get(b)?.has(a)) edges.get(b).delete(a);
      else edges.set(a, (edges.get(a) ?? new Set()).add(b));
    }
  }
  let best = [];
  for (const start of edges.keys()) {
    const ring = [];
    let key = start;
    while ((edges.get(key)?.size ?? 0) > 0) {
      ring.push(at.get(key));
      const next = [...edges.get(key)][0];
      edges.get(key).delete(next);
      key = next;
    }
    if (ring.length > 2 && Math.abs(areaOf(ring)) > Math.abs(areaOf(best))) best = ring;
  }
  // The same way round for all: seen from above with north up, against the clock.
  return areaOf(best) > 0 ? best.reverse() : best;
}

function areaOf(ring) {
  return ring.reduce((sum, [x, z], i) => {
    const [nx, nz] = ring[(i + 1) % ring.length];
    return sum + (x * nz - nx * z) / 2;
  }, 0);
}

function isInside(ring, x, z) {
  let inside = false;
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length];
    if (az > z !== bz > z && x < ax + ((bx - ax) * (z - az)) / (bz - az)) inside = !inside;
  });
  return inside;
}

function awayFromPark(x, z) {
  if (isInside(PARK, x, z)) return 0;
  return Math.min(
    ...PARK.map(([ax, az], i) => {
      const [bx, bz] = PARK[(i + 1) % PARK.length];
      const [dx, dz] = [bx - ax, bz - az];
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(ax + dx * t - x, az + dz * t - z);
    }),
  );
}

const all = findHouses().filter(({ ring }) => ring.length > 2);
const standing = new Map();
for (const house of all) {
  const xs = house.ring.map(([x]) => x);
  const zs = house.ring.map(([, z]) => z);
  for (let i = Math.floor(Math.min(...xs) / 16); i <= Math.max(...xs) / 16; i += 1) {
    for (let j = Math.floor(Math.min(...zs) / 16); j <= Math.max(...zs) / 16; j += 1) {
      const key = `${i},${j}`;
      standing.set(key, [...(standing.get(key) ?? []), house]);
    }
  }
}
const builtOn = (x, z, but) =>
  (standing.get(`${Math.floor(x / 16)},${Math.floor(z / 16)}`) ?? []).some(
    (other) => other !== but && isInside(other.ring, x, z),
  );

/** How far straight out of a wall its street is, or null where a house or a yard is in between. */
function streetFrom(house, x, z, nx, nz) {
  for (let out = 0.4; out < STREET_M; out += 0.3) {
    const [px, pz] = [x + nx * out, z + nz * out];
    if (isInside(house.ring, px, pz)) continue;
    if (builtOn(px, pz, house)) return null;
    if (groundAt(px, pz)?.is === 'road') return out;
  }
  return null;
}

/** The walls that look out on a street, those that look the same way together. */
function frontsOf(house) {
  const looks = [];
  house.ring.forEach(([ax, az], i) => {
    const [bx, bz] = house.ring[(i + 1) % house.ring.length];
    const long = Math.hypot(bx - ax, bz - az);
    if (long < 1) return;
    // The ring runs against the clock as seen from above, so out is to its right.
    const [nx, nz] = [-(bz - az) / long, (bx - ax) / long];
    const street = streetFrom(house, (ax + bx) / 2, (az + bz) / 2, nx, nz);
    if (street === null) return;
    const wall = { a: [ax, az], b: [bx, bz], long, nx, nz, street };
    const look = looks.find(({ first }) => first.nx * nx + first.nz * nz > 0.9);
    if (look === undefined) looks.push({ first: wall, walls: [wall] });
    else {
      look.walls.push(wall);
      if (long > look.first.long) look.first = wall;
    }
  });
  return (
    looks
      .map(({ first, walls: along }) => {
        const long = along.reduce((sum, wall) => sum + wall.long, 0);
        const { nx, nz } = first;
        // Left to right as seen from the street.
        const [tx, tz] = [nz, -nx];
        const us = along.flatMap(({ a, b }) => [a, b].map(([x, z]) => x * tx + z * tz));
        const out = Math.max(
          ...along.flatMap(({ a, b }) => [a, b].map(([x, z]) => x * nx + z * nz)),
        );
        const [u0, u1] = [Math.min(...us), Math.max(...us)];
        return {
          long,
          nx,
          nz,
          tx,
          tz,
          u0,
          u1,
          out,
          street: Math.min(...along.map((w) => w.street)),
        };
      })
      .filter(({ long, u0, u1 }) => long > 2.4 && u1 - u0 > 3.6)
      // A corner house has its door in the shorter of its two sides: that is how the lots were sold.
      .sort((a, b) => a.street + (a.u1 - a.u0) * 0.3 - (b.street + (b.u1 - b.u0) * 0.3))
  );
}

const cm = (metres) => Math.round(metres * 100);

/** How the ground lies in front of a wall: how far out its pavement and its road are, and how high. */
function layOf(front) {
  const { nx, nz, tx, tz, u0, u1, out } = front;
  const at = (u, w) => groundAt(tx * u + nx * (out + w), tz * u + nz * (out + w));
  const middle = (u0 + u1) / 2;
  let path = null;
  let road = null;
  for (let w = 0; w < STREET_M && road === null; w += 0.1) {
    const is = at(middle, w)?.is;
    if (is === 'path') path ??= w;
    if (is === 'road') road = w;
  }
  road ??= STREET_M;
  path = Math.min(path ?? road, road);
  const inset = Math.min(0.3, (u1 - u0) / 4);
  // Next to a wall there is a gap in the ground here and there: then what is next to that counts.
  const y = (u, w) => {
    for (let further = 0; further < 4; further += 0.3) {
      const ground = at(u, w + further) ?? at(middle, w + further);
      if (ground != null) return ground.y;
    }
    return null;
  };
  const ys = [
    y(u0 + inset, 0.05),
    y(u1 - inset, 0.05),
    y(u0 + inset, Math.max(0.05, path - 0.1)),
    y(u1 - inset, Math.max(0.05, path - 0.1)),
  ];
  if (ys.some((v) => v === null)) return null;
  // Between those four corners the lawn is never quite flat: how far it comes up in the middle.
  let bulge = 0;
  for (let w = 0.2; w < path; w += 0.4) {
    for (let u = u0; u <= u1; u += 0.3) {
      const ground = at(u, w);
      if (ground?.is !== 'land') continue;
      const along = (u - u0 - inset) / (u1 - u0 - 2 * inset);
      const wall = ys[0] + (ys[1] - ys[0]) * along;
      const kerb = ys[2] + (ys[3] - ys[2]) * along;
      bulge = Math.max(bulge, ground.y - wall - (kerb - wall) * (w / path));
    }
  }
  return { path, road, ys, bulge: Math.min(bulge, 0.25) };
}

const rows = [];
for (const house of all) {
  const { ring, foot, top } = house;
  const n = ring.length;
  const cx = ring.reduce((sum, [x]) => sum + x, 0) / n;
  const cz = ring.reduce((sum, [, z]) => sum + z, 0) / n;
  const name = Object.entries(NAMED).find(([, [x, z]]) => isInside(ring, x, z))?.[0] ?? '';
  const area = Math.abs(areaOf(ring));
  if (name === '') {
    if (awayFromPark(cx, cz) > REACH_M || awayFromPark(cx, cz) === 0) continue;
    if (cx < SHOPS_WEST_OF || area < LEAST_M2 || area > MOST_M2) continue;
    if (NOT_HOMES.some(([x, z]) => isInside(ring, x, z))) continue;
  }
  const fronts = frontsOf(house);
  const look = LOOKS[name];
  const front =
    look === undefined
      ? fronts[0]
      : fronts.find(({ nx, nz }) => nx * Math.sin(look) + nz * Math.cos(look) > 0.9);
  if (front === undefined) continue;
  const lay = layOf(front);
  if (lay === null) continue;
  const level = Math.max(lay.ys[0], lay.ys[1]);
  if (name === '' && (top - level < LEAST_HIGH_M || top - level > MOST_HIGH_M)) continue;
  const heading = Math.atan2(front.nx, front.nz);
  const side = fronts.find((other) => Math.abs(other.nx * front.nx + other.nz * front.nz) < 0.5);
  const x = front.tx * front.u0 + front.nx * front.out;
  const z = front.tz * front.u0 + front.nz * front.out;
  rows.push({
    order: [Math.round(heading * 2), Math.round(cx / 40), cz],
    text: [
      name,
      [cm(x), cm(z), Math.round(heading * 1e4), cm(front.u1 - front.u0)].join(' '),
      [cm(foot), cm(top), cm(lay.path), cm(lay.road), ...lay.ys.map(cm), cm(lay.bulge)].join(' '),
      side === undefined ? '' : Math.round(Math.atan2(side.nx, side.nz) * 1e4),
      ring.map(([px, pz]) => `${cm(px - x)},${cm(pz - z)}`).join(' '),
    ].join('|'),
  });
}
rows.sort((a, b) => a.order.reduce((d, v, i) => d || v - b.order[i], 0));

const source = `/**
 * The houses round Alamo Square as the city's model has them: what stays when they are built again.
 * Written by \`node scripts/sf-victorians.mjs\`: run that instead of editing this.
 *
 * Centimetres, and one house a line: its name if it has one | the left end of its front as seen
 * from the street, which way it looks (radians, ten thousandths) and how wide it is | its foot, its
 * top, how far out the pavement and the road begin, and the ground at the left and the right of the
 * wall and then of the pavement, and how far it bulges in between | the way its other street lies, for a corner | its outline, from
 * that left end.
 */
export const HOUSE_ROWS: readonly string[] = Object.freeze([
${rows.map(({ text }) => `  '${text}',`).join('\n')}
]);
`;
const text = await format(source, { ...(await resolveConfig(OUT)), parser: 'typescript' });
console.log(`${rows.length} houses: ${(text.length / 1000).toFixed(0)} kB`);
if (process.argv.includes('--check')) {
  if ((await readFile(OUT, 'utf8').catch(() => '')) !== text) {
    console.error(
      'packages/engine/src/alamo/plan.ts is out of date. Run: node scripts/sf-victorians.mjs',
    );
    process.exitCode = 1;
  }
} else {
  await writeFile(OUT, text);
}
