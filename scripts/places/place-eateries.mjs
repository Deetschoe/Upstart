#!/usr/bin/env node
/**
 * Finds a wall for every restaurant in `places/eateries/slots/` and writes down where its door is.
 *
 *   node scripts/places/place-eateries.mjs            keep every door that still hangs right, move the rest
 *   node scripts/places/place-eateries.mjs --fresh    choose all of them again
 *   node scripts/places/place-eateries.mjs --check    write nothing, and fail if one hangs wrong
 *
 * Add `--why` to hear what was wrong with the walls that were passed over. Run it after a new line
 * in `slots/`, and after anything that moves a street, a wall, the ground, or somebody else's
 * door: the companies', the cafés' and the homes' go first. It reads the city the game downloads,
 * the squares round the model too. A restaurant on Valencia Street gets the door its front has.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createServer } from 'vite';

import { isWall, judge, readCity, ROOT } from './city-walls.mjs';

const SLOTS = join(ROOT, 'packages/engine/src/places/eateries/slots');
const COMPANIES = join(ROOT, 'content/companies/companies.json');
/** A long block. Further than this is another neighbourhood. */
const SEARCH_M = 150;
/** What it costs to be on the other side of the road. */
const ACROSS_M = 60;
/** Room between two fronts, and as wide as a company's door is. */
const BETWEEN_M = 1.2;
const COMPANY_FRONT_M = 3.4;
/** Free roam begins here, and nobody wants to begin inside a planter. */
const STARTS = [{ x: 634, z: -2258, clearM: 9 }];

const args = new Set(process.argv.slice(2));

const vite = await createServer({
  root: ROOT,
  configFile: false,
  appType: 'custom',
  logLevel: 'error',
  cacheDir: join(tmpdir(), 'upstart-place-eateries'),
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false },
});
const engine = {};
try {
  const load = (path) => vite.ssrLoadModule(`/packages/engine/src/${path}`);
  engine.ground = await load('world/sf-ground.ts');
  engine.shader = await load('render/sf-shader.ts');
  engine.outer = await load('outer/ground.ts');
  engine.tiles = await load('outer/height-tiles.ts');
  engine.cafes = await load('places/cafe-registry.ts');
  engine.cafeDoors = (await load('places/cafe-doors.ts')).CAFE_DOORS;
  engine.eateries = await load('places/eateries.ts');
  engine.home = await load('home/site.ts');
  engine.gus = await load('gus/site.ts');
  engine.valencia = await load('valencia/frontage.ts');
  engine.place = await load('district/place.ts');
  engine.furniture = await load('world/sf-furniture.ts');
  engine.streets = await load('names/street-book.ts');
  for (const list of ['city', 'chinatown']) {
    const name = list.toUpperCase();
    engine[list] = {
      name,
      slots: (await load(`places/eateries/slots/${list}.ts`))[`${name}_SLOTS`],
      doors: (await load(`places/eateries/slots/${list}.doors.ts`))[`${name}_DOORS`],
    };
  }
} finally {
  await vite.close();
}

const lists = [engine.city, engine.chinatown];
const slots = lists.flatMap((list) => list.slots);
const onWalls = slots.filter(({ on }) => on === undefined);
const world = await readCity(engine, ({ minX, maxX, minZ, maxZ }) =>
  onWalls.some(({ near: { x, z } }) => {
    const [dx, dz] = [Math.max(minX - x, 0, x - maxX), Math.max(minZ - z, 0, z - maxZ)];
    return dx * dx + dz * dz < (SEARCH_M + 60) ** 2;
  }),
);
if (world === null) {
  console.log('content/sf is not here, so there is no wall to hang a door on.');
  process.exit(1);
}

/** Every door that is there already, and how wide what is round it is. */
const taken = [
  ...JSON.parse(await readFile(COMPANIES, 'utf8')).buildings.map(({ door }) => ({
    ...door,
    frontM: COMPANY_FRONT_M,
  })),
  ...engine.cafes.CAFE_SLOTS.flatMap(({ id, world: where, frontM }) => {
    const door = engine.cafeDoors[id];
    return where !== 'city' || door === undefined ? [] : [{ ...door, frontM }];
  }),
  ...engine.eateries.EATERIES.map(({ foot }) => ({ ...foot, frontM: 9 })),
  ...[engine.home.HOME_DOOR, engine.home.SUSHI_DOOR, engine.gus.GUS_DOOR].map((foot) => ({
    ...foot,
    frontM: 9,
  })),
];

const isFree = ({ x, z }, frontM) =>
  STARTS.every((start) => Math.hypot(start.x - x, start.z - z) >= start.clearM) &&
  taken.every(
    (door) => Math.hypot(door.x - x, door.z - z) >= (door.frontM + frontM) / 2 + BETWEEN_M,
  );

const furniture = await engine.furniture.decodeFurniture(
  new Uint8Array(await readFile(join(ROOT, 'content/sf/furniture.bin'))).buffer,
);
/** A tree, a lamp or a bin between the door and the kerb. */
const isBlocked = ({ x, z, headingRad }) => {
  const [sin, cos] = [Math.sin(headingRad), Math.cos(headingRad)];
  return furniture.x.some((at, i) => {
    const [dx, dz] = [at - x, furniture.z[i] - z];
    const [out, across] = [dx * sin + dz * cos, dx * cos - dz * sin];
    return out > -1.2 && out < 4.8 && Math.abs(across) < 1.9;
  });
};

const streets = engine.streets.createStreetBook(
  await readFile(join(ROOT, 'content/sf/street-names.txt'), 'utf8'),
);
/** The street somebody at the door is in: he stands on its pavement and looks for its sign. */
const streetAt = ({ x, z, headingRad }) =>
  streets.near(x + Math.sin(headingRad) * 3, z + Math.cos(headingRad) * 3, 60)[0]?.street.name;

function verdictOn(foot, { frontM, street }) {
  const isOn = street === undefined ? street : streetAt(foot);
  if (isOn !== street) return { fault: `it is on ${isOn ?? 'no street'} and not on ${street}` };
  if (!isFree(foot, frontM)) return { fault: 'another door is too near' };
  const verdict = judge(world, foot, frontM);
  return verdict.fault === undefined && isBlocked(foot) ? { fault: 'a tree or a lamp is before it' } : verdict; // prettier-ignore
}

/** Whether there is a road between the room behind a door and where it wants to be. */
function isAcross({ x, z, headingRad }, near) {
  const [px, pz] = [x - Math.sin(headingRad) * 2, z - Math.cos(headingRad) * 2];
  const awayM = Math.hypot(near.x - px, near.z - pz);
  for (let t = 0; t < 1; t += 0.5 / Math.max(awayM, 0.5)) {
    if (world.isRoad(px + (near.x - px) * t, pz + (near.z - pz) * t)) return true;
  }
  return false;
}

function find(slot) {
  const { id, near } = slot;
  const why = new Map();
  const tried = new Set();
  let best = null;
  const walls = world.triangles
    .near(near.x, near.z, SEARCH_M)
    .filter(({ n, kind }) => Math.abs(n[1]) < 0.02 && isWall(kind));
  for (const { p, n } of walls) {
    const headingRad = Math.atan2(n[0], n[2]);
    const [sin, cos] = [Math.sin(headingRad), Math.cos(headingRad)];
    const along = p.map(([x, , z]) => x * cos - z * sin);
    const plane = p[0][0] * sin + p[0][2] * cos;
    const [from, to] = [Math.min(...along), Math.max(...along)];
    for (let u = Math.ceil(from * 2) / 2; u <= to; u += 0.5) {
      const foot = { x: u * cos + plane * sin, z: -u * sin + plane * cos, headingRad };
      const key = `${Math.round(foot.x * 2)} ${Math.round(foot.z * 2)} ${Math.round(headingRad * 20)}`;
      if (tried.has(key)) continue;
      tried.add(key);
      const awayM = Math.hypot(foot.x - near.x, foot.z - near.z);
      if (awayM > SEARCH_M || (best !== null && awayM >= best.score)) continue;
      const verdict = verdictOn(foot, slot);
      if (verdict.fault !== undefined) {
        why.set(verdict.fault, (why.get(verdict.fault) ?? 0) + 1);
        continue;
      }
      const score = awayM + verdict.score + (isAcross(foot, near) ? ACROSS_M : 0);
      if (best === null || score < best.score) best = { ...foot, score, awayM };
    }
  }
  if (args.has('--why')) console.log(id, Object.fromEntries(why));
  const [most] = [...why].sort((a, b) => b[1] - a[1]);
  return best ?? { fault: `${most?.[0] ?? 'no wall is in reach'}, within ${SEARCH_M} m` };
}

const round = (value, by) => Math.round(value * by) / by;
const written = ({ x, z, headingRad }) => ({
  x: round(x, 1000),
  z: round(z, 1000),
  headingRad: round(headingRad, 10000),
});

const fronts = slots.some(({ on }) => on === 'valencia')
  ? engine.valencia.frontagesOf(engine.place.sharedPlace(false))
  : [];

/** The door of a front that is part of Valencia Street. */
function onValencia({ id, name }) {
  const front = fronts.find(({ shop }) => shop.room === id);
  if (front === undefined) return { fault: 'no shop of valencia/shops.ts has its room' };
  if (front.shop.door !== 'middle') return { fault: 'its front has the door on one side' };
  if (front.shop.name !== name) return { fault: 'its front has another name' };
  const out = engine.eateries.EATERY_DOOR_OUT_M;
  const [sin, cos] = [Math.sin(front.yawRad), Math.cos(front.yawRad)];
  return written({ x: front.x + sin * out, z: front.z + cos * out, headingRad: front.yawRad });
}

const doors = {};
const faults = [];
const waiting = [];
for (const slot of slots) {
  const old = lists.map((list) => list.doors[slot.id]).find((door) => door !== undefined);
  let verdict = { fault: 'it has no door yet' };
  if (slot.on === 'valencia') {
    const found = onValencia(slot);
    if (found.fault !== undefined) verdict = found;
    else {
      doors[slot.id] = found;
      taken.push({ ...found, frontM: slot.frontM });
      const isRight = old !== undefined && Math.hypot(old.x - found.x, old.z - found.z) < 0.01;
      if (!isRight) faults.push(`${slot.id}: its front is somewhere else`);
      continue;
    }
  } else if (old !== undefined) {
    const awayM = Math.hypot(old.x - slot.near.x, old.z - slot.near.z);
    verdict = awayM > SEARCH_M ? { fault: 'its address has moved' } : verdictOn(old, slot);
  }
  if (verdict.fault !== undefined) faults.push(`${slot.id}: ${verdict.fault}`);
  if (verdict.fault !== undefined || args.has('--fresh')) waiting.push(slot);
  else {
    doors[slot.id] = old;
    taken.push({ ...old, frontM: slot.frontM });
  }
}

if (args.has('--check')) {
  for (const fault of faults) console.log(fault);
  console.log(faults.length === 0 ? 'Every restaurant hangs right.' : 'Run it without --check.');
  process.exit(faults.length === 0 ? 0 : 1);
}

for (const slot of waiting) {
  const found = slot.on === 'valencia' ? onValencia(slot) : find(slot);
  if (found.fault !== undefined) {
    console.log(`${slot.id}: no door, ${found.fault}`);
    continue;
  }
  doors[slot.id] = written(found);
  taken.push({ ...doors[slot.id], frontM: slot.frontM });
  const { x, z } = doors[slot.id];
  console.log(`${slot.id}: ${x}, ${z}, ${found.awayM.toFixed(0)} m from where it wants to be`);
}

for (const { name, slots: own } of lists) {
  const lines = own.flatMap(({ id }) => {
    const door = doors[id];
    const key = /^[a-z]+$/.test(id) ? id : `'${id}'`;
    return door === undefined
      ? []
      : [`  ${key}: { x: ${door.x}, z: ${door.z}, headingRad: ${door.headingRad} },\n`];
  });
  const inside = lines.length === 0 ? '{}' : `{\n${lines.join('')}}`;
  await writeFile(
    join(SLOTS, `${name.toLowerCase()}.doors.ts`),
    `/**
 * Which wall each of these restaurants hangs on. Written by
 * \`node scripts/places/place-eateries.mjs\`: run that instead of editing this.
 */

import type { WallFoot } from '../../wall-foot.js';

export const ${name}_DOORS: Readonly<Record<string, WallFoot>> = Object.freeze(${inside});
`,
  );
}
