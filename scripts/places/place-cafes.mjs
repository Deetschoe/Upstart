#!/usr/bin/env node
/**
 * Finds a wall for every café and writes down where its door is.
 *
 *   node scripts/places/place-cafes.mjs            keep every door that still hangs right, move the rest
 *   node scripts/places/place-cafes.mjs --fresh    choose all of them again
 *   node scripts/places/place-cafes.mjs --check    write nothing, and fail if one hangs wrong
 *
 * Add `--why` to hear what was wrong with the walls that were passed over. Run it after anything
 * that moves a street, a wall or the ground: `optimise-sf.mjs`, a new bake, or a change to
 * `CAFE_SLOTS`. It reads the files the game downloads, `content/sf/` and the
 * Mission tiles under `pipeline/out/`, so what it finds is what is drawn. A world whose files are
 * not on this machine is left as it was.
 *
 * A door goes on a flat wall as wide and as high as the front, on level pavement with room to
 * walk past, in reach on foot, with a road beyond it. Of those, the one nearest to where the slot
 * asks for it wins, shops before houses.
 */
import { existsSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { createServer } from 'vite';

import { plainKind } from '../sf-read-city.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUT = join(ROOT, 'packages/engine/src/places/cafe-doors.ts');
const TILES = join(ROOT, 'pipeline/out/mission16th/bake/tiles');
const DELTAS = join(ROOT, 'content/deltas');

/** As high as a front is, with its cornice. */
const FRONT_TOP_M = 3.55;
/** What sticks out of the wall this far would stick into the front, or into whoever goes in. */
const CLEAR_OUT_M = 2.4;
/** The front's own footing covers half a metre; more than this and the doorstep shows a gap. */
const LEVEL_M = 0.22;
const SEARCH_M = 260;
const APART_M = 55;
/** Free roam begins here, and nobody wants to begin inside a planter. */
const STARTS = [{ x: 634, z: -2258, clearM: 9 }];
const BODY_M = 0.35;
/** Where the ground a front lays in front of itself gives way to the city's. As in `doors.ts`. */
const DOORSTEP_M = 2.3;
const CELL_M = 20;

const args = new Set(process.argv.slice(2));

/** Triangles by the 20 m square they are in. */
class Triangles {
  squares = new Map();
  /** @param {{ p: number[][], n: number[], kind: string, owner?: string }} triangle */
  add(triangle) {
    const xs = triangle.p.map((p) => p[0]);
    const zs = triangle.p.map((p) => p[2]);
    for (let i = Math.floor(Math.min(...xs) / CELL_M); i <= Math.max(...xs) / CELL_M; i += 1) {
      for (let j = Math.floor(Math.min(...zs) / CELL_M); j <= Math.max(...zs) / CELL_M; j += 1) {
        const key = `${i} ${j}`;
        if (!this.squares.has(key)) this.squares.set(key, []);
        this.squares.get(key).push(triangle);
      }
    }
  }
  near(x, z, radiusM) {
    const found = new Set();
    for (let i = Math.floor((x - radiusM) / CELL_M); i <= (x + radiusM) / CELL_M; i += 1) {
      for (let j = Math.floor((z - radiusM) / CELL_M); j <= (z + radiusM) / CELL_M; j += 1) {
        for (const triangle of this.squares.get(`${i} ${j}`) ?? []) found.add(triangle);
      }
    }
    return [...found];
  }
}

function normalOf([a, b, c]) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const long = Math.hypot(...n) || 1;
  return n.map((part) => part / long);
}

/** Every bit of ground over or under a point: how high it is, and what it is. */
function under(ground, x, z) {
  return ground.near(x, z, 0.01).flatMap(({ p: [a, b, c], kind }) => {
    const area = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
    if (Math.abs(area) < 1e-9) return [];
    const s = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / area;
    const t = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / area;
    if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) return [];
    return [{ y: a[1] + s * (b[1] - a[1]) + t * (c[1] - a[1]), kind }];
  });
}

// -- The two worlds --------------------------------------------------------------------------------

async function readCity(engine, wanted) {
  await MeshoptDecoder.ready;
  const packed = join(ROOT, 'content/sf/city.bin');
  const measured = join(ROOT, 'content/sf/ground.bin');
  if (!existsSync(packed) || !existsSync(measured)) return null;
  const file = gunzipSync(await readFile(packed));
  const end = 20 + file.readUInt32LE(12);
  // The same codec under the name glTF-Transform knows it by. See `optimise-sf.mjs`.
  const json = file.toString('latin1', 20, end);
  const known = json.replaceAll('KHR_meshopt_compression', 'EXT_meshopt_compression');
  file.write(known, 20, 'latin1');
  const document = await new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
    .readBinary(file);
  const { SF_SURFACE } = engine.shader;
  const kinds = { [SF_SURFACE.home]: 'home', [SF_SURFACE.shop]: 'shop', [SF_SURFACE.roof]: 'roof' };
  const flat = [
    SF_SURFACE.road,
    SF_SURFACE.ground,
    // Grass, wood, paving and the other kinds of open land, in the order they are numbered.
    ...Array.from({ length: 10 }, (_, i) => SF_SURFACE.grass + i),
  ];
  const triangles = new Triangles();
  const ground = new Triangles();
  for (const node of document.getRoot().listNodes()) {
    // The squares, and not the simpler copies of them for the distance.
    if (node.getMesh() === null || !node.getName().endsWith('-0')) continue;
    const m = node.getWorldMatrix();
    for (const primitive of node.getMesh().listPrimitives()) {
      const position = primitive.getAttribute('POSITION');
      const surface = primitive.getAttribute('_SURFACE');
      const index = primitive.getIndices().getArray();
      const at = Array.from({ length: position.getCount() }, (_, i) => {
        const [x, y, z] = position.getElement(i, []);
        return [
          m[0] * x + m[4] * y + m[8] * z + m[12],
          m[1] * x + m[5] * y + m[9] * z + m[13],
          m[2] * x + m[6] * y + m[10] * z + m[14],
        ];
      });
      for (let i = 0; i < index.length; i += 3) {
        const p = [at[index[i]], at[index[i + 1]], at[index[i + 2]]];
        if (!wanted(p[0][0], p[0][2])) continue;
        const code = plainKind(surface.getElement(index[i], [])[0]);
        if (kinds[code] !== undefined) triangles.add({ p, n: normalOf(p), kind: kinds[code] });
        else if (flat.includes(code)) ground.add({ p, kind: 'land' });
      }
    }
  }
  const bytes = await readFile(measured);
  const { heightfield, isRoad } = await engine.ground.decodeSfGround(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  );
  return {
    triangles,
    obstacles: [],
    isRoad,
    drawnAt: (x, z) => Math.max(...under(ground, x, z).map(({ y }) => y), -Infinity),
    groundAt: (x, z) => heightfield.heightAt(x, z),
    // The city has no footprints: a cell too high to step onto is a wall.
    openAt: (x, z, feetY) =>
      [
        [0, 0],
        [BODY_M, 0],
        [-BODY_M, 0],
        [0, BODY_M],
        [0, -BODY_M],
      ].every(([dx, dz]) => heightfield.heightAt(x + dx, z + dz) < feetY + 0.5),
  };
}

async function readMission() {
  if (!existsSync(TILES)) return null;
  const triangles = new Triangles();
  const ground = new Triangles();
  const obstacles = [];
  // The buildings that are drawn from a model of their own, whose walls are not in the bake.
  const replaced = new Set();
  for (const name of await readdir(DELTAS)) {
    if (!name.endsWith('.json')) continue;
    const { deltas } = JSON.parse(await readFile(join(DELTAS, name), 'utf8'));
    for (const { op, target, transform } of deltas) {
      if (op === 'replace') replaced.add(target);
      else obstacles.push({ x: transform.position.x, z: transform.position.z, radiusM: 0.6 });
    }
  }
  for (const tile of await readdir(TILES)) {
    const folder = join(TILES, tile);
    if (!existsSync(join(folder, 'manifest.json'))) continue;
    const manifest = JSON.parse(await readFile(join(folder, 'manifest.json'), 'utf8'));
    const origin = manifest.originLocal;
    for (const { asset, placements } of manifest.instanceSets) {
      for (const { position } of placements ?? []) obstacles.push({ ...position, radiusM: 0.4 });
      if (asset === undefined) continue;
      const file = await readFile(join(folder, asset.uri.split('/').at(-1)));
      for (let from = 0; from + 20 <= file.length; from += 20) {
        const [x, z] = [file.readFloatLE(from), file.readFloatLE(from + 8)];
        obstacles.push({ x, z, radiusM: 0.5 });
      }
    }
    const document = await new NodeIO().read(join(folder, 'lod0.glb'));
    for (const node of document.getRoot().listNodes()) {
      const isGround = node.getName().endsWith('_ground');
      for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
        const position = primitive.getAttribute('POSITION');
        const colour = primitive.getAttribute('COLOR_0')?.getArray();
        const across = primitive.getAttribute('COLOR_0')?.getElementSize() ?? 4;
        const index =
          primitive.getIndices()?.getArray() ??
          Array.from({ length: position.getCount() }, (_, i) => i);
        for (let i = 0; i < index.length; i += 3) {
          const p = [0, 1, 2].map((corner) => {
            const [x, y, z] = position.getElement(index[i + corner], []);
            return [x + origin.x, y + origin.y, z + origin.z];
          });
          const n = normalOf(p);
          // Asphalt is the only dark ground in the bake.
          if (isGround)
            ground.add({ p, n, kind: colour[index[i] * across] < 62 ? 'road' : 'land' });
          else {
            const owner = node.getName();
            triangles.add({ p, n, kind: replaced.has(owner) ? 'replaced' : 'home', owner });
          }
        }
      }
    }
  }
  const heightAt = (x, z) => Math.max(...under(ground, x, z).map(({ y }) => y), -Infinity);
  return {
    triangles,
    obstacles,
    isRoad: (x, z) => under(ground, x, z).some(({ kind }) => kind === 'road'),
    drawnAt: heightAt,
    groundAt: heightAt,
    openAt: (x, z, feetY) => {
      const box = { x, z, sin: 0, cos: 1, half: BODY_M, from: -BODY_M, to: BODY_M };
      return !triangles
        .near(x, z, 1)
        .some(({ p }) => touches(p, { ...box, low: feetY + 0.5, high: feetY + 1.7 }));
    },
  };
}

// -- The rule --------------------------------------------------------------------------------------

/** Whether a triangle reaches into an upright box: `from`..`to` out of a wall, `half` either way. */
function touches(p, { x, z, sin, cos, half, from, to, low, high }) {
  let shape = p.map(([px, py, pz]) => {
    const [dx, dz] = [px - x, pz - z];
    return [dx * cos - dz * sin, py, dx * sin + dz * cos];
  });
  for (const [axis, sign, limit] of [
    [0, 1, half],
    [0, -1, half],
    [1, 1, high],
    [1, -1, -low],
    [2, 1, to],
    [2, -1, -from],
  ]) {
    const inside = [];
    shape.forEach((a, i) => {
      const b = shape[(i + 1) % shape.length];
      const [da, db] = [limit - sign * a[axis], limit - sign * b[axis]];
      if (da >= 0) inside.push(a);
      if (da >= 0 !== db >= 0) {
        const t = da / (da - db);
        inside.push(a.map((value, k) => value + (b[k] - value) * t));
      }
    });
    if (inside.length === 0) return false;
    shape = inside;
  }
  return true;
}

function covers({ p }, u, y, foot) {
  const flat = p.map(([px, py, pz]) => [(px - foot.x) * foot.cos - (pz - foot.z) * foot.sin, py]);
  const side = ([ax, ay], [bx, by]) => (bx - ax) * (y - ay) - (by - ay) * (u - ax);
  const sides = [side(flat[0], flat[1]), side(flat[1], flat[2]), side(flat[2], flat[0])];
  return sides.every((s) => s >= -1e-4) || sides.every((s) => s <= 1e-4);
}

/** What is wrong with a front of this width here, or how good it is: less is better. */
function judge(world, { x, z, headingRad }, frontM) {
  const [sin, cos] = [Math.sin(headingRad), Math.cos(headingRad)];
  const foot = { x, z, sin, cos };
  const at = (along, out) => [x + cos * along + sin * out, z - sin * along + cos * out];
  const half = frontM / 2;
  const y = world.groundAt(...at(0, DOORSTEP_M));
  if (!Number.isFinite(y)) return { fault: 'there is no ground' };

  // Level, first, because it is quick and most of this city is not.
  let slopeM = 0;
  for (let along = -half; along <= half + 0.01; along += half / 4) {
    // Where people walk by it is the grid they stand on. Up against the wall the grid's squares
    // have the roof in them, so there it is the ground that is drawn; the front lays its own.
    for (const [height, out] of [
      [world.groundAt, DOORSTEP_M],
      [world.drawnAt, 0.25],
      [world.drawnAt, 1.2],
      [world.drawnAt, DOORSTEP_M],
    ]) {
      const off = Math.abs(height(...at(along, out)) - y);
      if (!(off <= LEVEL_M)) return { fault: 'the pavement is not level' };
      slopeM = Math.max(slopeM, off);
    }
  }
  for (let along = -half - 1; along <= half + 1; along += 1) {
    for (const out of [0.8, 1.5, 2.2]) {
      if (world.isRoad(...at(along, out))) return { fault: 'it would stand in the road' };
    }
  }
  let kerbM = 0;
  for (let out = 2.4; out <= 12 && kerbM === 0; out += 0.4) {
    if (world.isRoad(...at(0, out))) kerbM = out;
  }
  if (kerbM === 0) return { fault: 'it does not face a road' };
  for (const [along, out] of [
    ...[-0.4, 0, 0.4].flatMap((side) => [DOORSTEP_M, 3].map((far) => [side, far])),
    // Past the front, for everybody who is not coming in.
    ...[-half - 1, -half / 2, half / 2, half + 1].map((side) => [side, DOORSTEP_M]),
  ]) {
    if (!world.openAt(...at(along, out), y)) return { fault: 'it cannot be walked up to' };
  }
  for (const { x: ox, z: oz, radiusM } of world.obstacles) {
    const [dx, dz] = [ox - x, oz - z];
    const [along, out] = [dx * cos - dz * sin, dx * sin + dz * cos];
    if (Math.abs(along) < half + radiusM && out > -0.5 && out < 1.1 + radiusM) {
      return { fault: 'something already stands there' };
    }
    if (Math.abs(along) < 0.9 + radiusM && out > -0.5 && out < 3) {
      return { fault: 'something stands in front of the door' };
    }
  }

  const near = world.triangles.near(...at(0, 1), half + 3);
  const wall = near.filter(
    ({ n, p, kind }) =>
      (kind === 'home' || kind === 'shop') &&
      n[0] * sin + n[2] * cos > 0.998 &&
      p.every(([px, , pz]) => Math.abs((px - x) * sin + (pz - z) * cos) < 0.07),
  );
  let shop = 0;
  for (let along = -half; along <= half + 0.01; along += half / 6) {
    for (const up of [0.4, 1.3, 2.3, 3, FRONT_TOP_M]) {
      const hit = wall.find((triangle) => covers(triangle, along * 0.998, y + up, foot));
      if (hit === undefined) return { fault: 'the wall is not as big as the front' };
      if (hit.kind === 'shop') shop += 1;
    }
  }
  const box = { ...foot, half: half + 0.15, low: y + 0.35, high: y + 3.5 };
  if (near.some(({ p }) => touches(p, { ...box, from: 0.1, to: CLEAR_OUT_M }))) {
    return { fault: 'something sticks out of the wall' };
  }
  return { score: slopeM * 120 + (shop > 20 ? 0 : 30) + Math.max(0, kerbM - 5) * 4, kerbM, slopeM };
}

function find(world, slot, taken) {
  const { near, frontM } = slot;
  const walls = world.triangles
    .near(near.x, near.z, SEARCH_M)
    .filter(({ n, kind }) => Math.abs(n[1]) < 0.02 && (kind === 'home' || kind === 'shop'));
  let best = null;
  const tried = new Set();
  const why = new Map();
  for (const { p, n } of walls) {
    const headingRad = Math.atan2(n[0], n[2]);
    const [sin, cos] = [Math.sin(headingRad), Math.cos(headingRad)];
    const along = p.map(([x, , z]) => x * cos - z * sin);
    const plane = p[0][0] * sin + p[0][2] * cos;
    const [from, to] = [Math.min(...along), Math.max(...along)];
    // The middle of a front as wide as this wall can only be near the middle of the triangle.
    for (let u = Math.ceil(from * 2) / 2; u <= to; u += 0.5) {
      const [x, z] = [u * cos + plane * sin, -u * sin + plane * cos];
      const key = `${Math.round(x * 2)} ${Math.round(z * 2)} ${Math.round(headingRad * 20)}`;
      if (tried.has(key)) continue;
      tried.add(key);
      const awayM = Math.hypot(x - near.x, z - near.z);
      if (awayM > SEARCH_M || (best !== null && awayM >= best.score)) continue;
      if (taken.some((door) => Math.hypot(door.x - x, door.z - z) < APART_M)) continue;
      if (STARTS.some((start) => Math.hypot(start.x - x, start.z - z) < start.clearM)) continue;
      const foot = { x, z, headingRad };
      const verdict = judge(world, foot, frontM);
      if (verdict.fault !== undefined) {
        why.set(verdict.fault, (why.get(verdict.fault) ?? 0) + 1);
        continue;
      }
      const score = awayM + verdict.score;
      if (best === null || score < best.score) best = { ...verdict, ...foot, score, awayM };
    }
  }
  if (args.has('--why')) console.log(slot.id, Object.fromEntries(why));
  return best;
}

// -- Putting it together ---------------------------------------------------------------------------

const vite = await createServer({
  root: ROOT,
  configFile: false,
  appType: 'custom',
  logLevel: 'error',
  cacheDir: join(tmpdir(), 'upstart-place-cafes'),
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false },
});
const engine = {};
try {
  const load = (path) => vite.ssrLoadModule(`/packages/engine/src/${path}`);
  engine.ground = await load('world/sf-ground.ts');
  engine.shader = await load('render/sf-shader.ts');
  engine.slots = (await load('places/cafe-registry.ts')).CAFE_SLOTS;
  engine.doors = (await load('places/cafe-doors.ts')).CAFE_DOORS;
} finally {
  await vite.close();
}

// Cold Start's door belongs to the story, and is in `gameplay/place-sites.ts`.
const slots = engine.slots.filter(({ id }) => id !== 'cafe');
const cityMarks = slots.flatMap(({ id, world, near }) =>
  world === 'city' ? [near, ...(engine.doors[id] === undefined ? [] : [engine.doors[id]])] : [],
);
const worlds = {
  city: await readCity(engine, (x, z) =>
    cityMarks.some((mark) => Math.hypot(mark.x - x, mark.z - z) < SEARCH_M + 60),
  ),
  mission: await readMission(),
};

const taken = [];
const doors = {};
const faults = [];
for (const slot of slots) {
  const { id, frontM } = slot;
  const world = worlds[slot.world];
  const old = engine.doors[id];
  if (world === null) {
    console.log(`${id}: the ${slot.world}'s files are not here, left alone`);
    if (old !== undefined) doors[id] = old;
    continue;
  }
  const verdict = old === undefined ? { fault: 'it has no door yet' } : judge(world, old, frontM);
  if (verdict.fault !== undefined) faults.push(`${id}: ${verdict.fault}`);
  if (args.has('--check')) continue;
  if (verdict.fault === undefined && !args.has('--fresh')) {
    doors[id] = old;
    taken.push(old);
    continue;
  }
  const found = find(world, slot, taken);
  if (found === null) {
    console.log(`${id}: no wall within ${SEARCH_M} m of ${slot.near.x}, ${slot.near.z}`);
    process.exitCode = 1;
    continue;
  }
  const round = (value, by) => Math.round(value * by) / by;
  const foot = {
    x: round(found.x, 1000),
    z: round(found.z, 1000),
    headingRad: round(found.headingRad, 10000),
  };
  taken.push(foot);
  doors[id] = foot;
  const told = [`${found.awayM.toFixed(0)} m from its slot`, `kerb at ${found.kerbM.toFixed(1)} m`];
  console.log(
    `${id}: ${foot.x}, ${foot.z}, ${told.join(', ')}, ${found.slopeM.toFixed(2)} m of slope`,
  );
}

if (args.has('--check')) {
  for (const fault of faults) console.log(fault);
  console.log(faults.length === 0 ? 'Every café hangs right.' : 'Run it without --check.');
  if (faults.length > 0) process.exitCode = 1;
} else {
  const lines = Object.entries(doors).map(([id, { x, z, headingRad }]) => {
    const key = id.includes('-') ? `'${id}'` : id;
    return `  ${key}: Object.freeze({ x: ${x}, z: ${z}, headingRad: ${headingRad} }),\n`;
  });
  const file = `/**
 * Which wall each café hangs on. Written by \`node scripts/places/place-cafes.mjs\`: run that
 * instead of editing this, and again whenever the streets or the ground have changed.
 */

import type { CafeId } from './cafe-registry.js';
import type { WallFoot } from './doors.js';

export const CAFE_DOORS: Partial<Readonly<Record<CafeId, WallFoot>>> = Object.freeze({
${lines.join('')}});
`;
  await writeFile(OUT, file);
}
