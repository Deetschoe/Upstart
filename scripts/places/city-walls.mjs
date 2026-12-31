/**
 * The walls and the pavement of the city the game downloads, and whether a shopfront of a given
 * size could hang somewhere in it. The rule is the one of `place-companies.mjs`: a flat wall,
 * level pavement with room to walk past, in reach on foot, a road beyond it.
 */
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer/decoder';

import { plainKind } from '../sf-read-city.mjs';

export const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUTER = join(ROOT, 'content/sf/outer');
/** As high as a front is, with its cornice. */
const FRONT_TOP_M = 3.55;
/** What sticks out of the wall this far would stick into the front, or into whoever goes in. */
const CLEAR_OUT_M = 2.4;
/** The front's own footing covers half a metre; more than this and the doorstep shows a gap. */
const LEVEL_M = 0.25;
const BODY_M = 0.35;
/** Where the ground a front lays in front of itself gives way to the city's. As in `doors.ts`. */
const DOORSTEP_M = 2.3;
const CELL_M = 20;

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

export const isWall = (kind) => kind === 'home' || kind === 'shop' || kind === 'lobby';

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

async function groundOf(engine, path) {
  const bytes = await readFile(path);
  return engine.ground.decodeSfGround(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  );
}

/** The squares round the model that are near an address, and the ground of all of it, as one. */
async function readOuter(engine, model, isNear) {
  if (!existsSync(join(OUTER, 'index.json'))) return { files: [], ground: model };
  const index = JSON.parse(await readFile(join(OUTER, 'index.json'), 'utf8'));
  const survey = gunzipSync(await readFile(join(OUTER, 'coarse.bin')));
  const heights = new Int16Array(new Uint8Array(survey).buffer);
  const names = Object.keys(index.squares).filter((name) => {
    const [col, row] = name.split('_').map(Number);
    return isNear(engine.outer.boxOf({ col, row }));
  });
  const { createHeightTiles } = engine.tiles;
  const tiles = createHeightTiles(model, { ...index.coarse, heights }, names.length);
  for (const name of names) tiles.put(name, await groundOf(engine, join(OUTER, `${name}.ground`)));
  return {
    files: names.map((name) => join(OUTER, `${name}.bin`)),
    ground: { heightfield: tiles.field, isRoad: tiles.isRoad },
  };
}

export async function readCity(engine, isNear) {
  await MeshoptDecoder.ready;
  const packed = join(ROOT, 'content/sf/city.bin');
  const measured = join(ROOT, 'content/sf/ground.bin');
  if (!existsSync(packed) || !existsSync(measured)) return null;
  const model = await groundOf(engine, measured);
  const outer = await readOuter(engine, model, isNear);
  const { heightfield, isRoad } = outer.ground;
  const triangles = new Triangles();
  const ground = new Triangles();
  const wanted = (x, z) => isNear({ minX: x, maxX: x, minZ: z, maxZ: z });
  for (const path of [packed, ...outer.files]) {
    await readMesh(engine, path, wanted, triangles, ground);
  }
  return {
    triangles,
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

async function readMesh(engine, path, wanted, triangles, ground) {
  const file = gunzipSync(await readFile(path));
  const end = 20 + file.readUInt32LE(12);
  // The same codec under the name glTF-Transform knows it by. See `optimise-sf.mjs`.
  const json = file.toString('latin1', 20, end);
  const known = json.replaceAll('KHR_meshopt_compression', 'EXT_meshopt_compression');
  file.write(known, 20, 'latin1');
  const document = await new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
    .readBinary(file);
  const { SF_SURFACE, SF_LANDMARK_SURFACE } = engine.shader;
  const kinds = {
    [SF_SURFACE.home]: 'home',
    [SF_SURFACE.shop]: 'shop',
    [SF_SURFACE.roof]: 'roof',
    // The glass at the foot of a tower that is built in code: what stands at 415 Mission Street.
    [SF_LANDMARK_SURFACE.lobby]: 'lobby',
  };
  const flat = [
    SF_SURFACE.road,
    SF_SURFACE.ground,
    // Grass, wood, paving and the other kinds of open land, in the order they are numbered.
    ...Array.from({ length: 10 }, (_, i) => SF_SURFACE.grass + i),
  ];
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
}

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

/** What is wrong with a front door here, or how good it is: less is better. */
export function judge(world, { x, z, headingRad }, frontM) {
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

  const near = world.triangles.near(...at(0, 1), half + 3);
  const wall = near.filter(
    ({ n, p, kind }) =>
      isWall(kind) &&
      n[0] * sin + n[2] * cos > 0.998 &&
      p.every(([px, , pz]) => Math.abs((px - x) * sin + (pz - z) * cos) < 0.07),
  );
  for (let along = -half; along <= half + 0.01; along += half / 8) {
    for (const up of [0.4, 1.3, 2.3, FRONT_TOP_M]) {
      if (!wall.some((triangle) => covers(triangle, along * 0.998, y + up, foot))) {
        return { fault: 'no flat wall is big enough' };
      }
    }
  }
  const box = { ...foot, half: half + 0.15, low: y + 0.35, high: y + FRONT_TOP_M };
  if (near.some(({ p }) => touches(p, { ...box, from: 0.1, to: CLEAR_OUT_M }))) {
    return { fault: 'something sticks out of the wall' };
  }
  return { score: slopeM * 20 + Math.max(0, kerbM - 6), kerbM, slopeM, y };
}
