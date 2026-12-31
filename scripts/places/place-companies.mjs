#!/usr/bin/env node
/**
 * Finds a street door for every building with a company in it, and writes the two files the game
 * reads: `content/companies/companies.json`, and `candidates.json` beside it.
 *
 *   node scripts/places/place-companies.mjs            keep every door that still hangs right, move the rest
 *   node scripts/places/place-companies.mjs --fresh    choose all of them again
 *   node scripts/places/place-companies.mjs --check    write nothing, and fail if one hangs wrong
 *
 * Add `--why` to hear what was wrong with the walls that were passed over. Run it after anything
 * that moves a street, a wall or the ground, and after `place-cafes.mjs`, whose doors go first.
 * It reads the city the game downloads, the model in `content/sf/` and the squares round it in
 * `content/sf/outer/`, and the shortlist that `node pipeline/tools/run.mjs companies build` writes,
 * so it needs no download of its own.
 *
 * The rule is the one of the cafés with a narrower front: a flat wall, level pavement with room
 * to walk past, in reach on foot, a road beyond it. Of those, the nearest to the address on its
 * own plot wins; when that plot has no such wall, the nearest next door on the same side of the
 * road. A building without one is left out: the last lines of the output name it with everybody in
 * it, and `candidates.json` says why.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { format } from 'prettier';
import { createServer } from 'vite';

import { plainKind } from '../sf-read-city.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SHORTLIST = join(ROOT, 'pipeline/src/companies/shortlist.json');
const OUT = join(ROOT, 'content/companies');
const CATALOGUE = join(OUT, 'companies.json');
const OUTER = join(ROOT, 'content/sf/outer');

/** A pair of glass doors with their frame, and the sign over them. */
const FRONT_M = 3.4;
const FRONT_TOP_M = 3.2;
/** What sticks out of the wall this far would stick into the front, or into whoever goes in. */
const CLEAR_OUT_M = 2.4;
/** The front's own footing covers half a metre; more than this and the doorstep shows a gap. */
const LEVEL_M = 0.25;
/** Two addresses have no such wall in reach. The footing hides this much as well, only just. */
const STEEPER_M = { '2-marina-blvd': 0.3, '850-folsom-st': 0.33 };
/** From an address to its door. A block here is 80 m deep, so further is another street. */
const SEARCH_M = 60;
/** An invented company has a stretch of street and no number, so it is less particular. */
const STREET_SEARCH_M = 160;
/** The drawn walls and the plots come from different surveys, so on the plot is give or take. */
const PLOT_SLACK_M = 4;
/** A neighbour may lend its wall when it is this near the plot. */
const NEXT_DOOR_M = 45;
/** More than any wall on the plot can cost. */
const NOT_ITS_OWN_M = 1000;
const APART_M = 6;
const ROUND_THE_CORNER_M = 40;
/** An invented company stands on its own, clear of any building with a real one. */
const ALONE_M = 45;
/** Free roam begins here, and nobody wants to begin inside a planter. */
const STARTS = [{ x: 634, z: -2258, clearM: 9 }];
const BODY_M = 0.35;
/** Where the ground a front lays in front of itself gives way to the city's. As in `doors.ts`. */
const DOORSTEP_M = 2.3;
const CELL_M = 20;
const FLOOR_M = 4.4;
const MOST_FLOORS = 60;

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

const isWall = (kind) => kind === 'home' || kind === 'shop' || kind === 'lobby';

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

// -- The city --------------------------------------------------------------------------------------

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

async function readCity(engine, isNear) {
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

/** What is wrong with a front door here, or how good it is: less is better. */
function judge(world, { x, z, headingRad }, levelM = LEVEL_M) {
  const [sin, cos] = [Math.sin(headingRad), Math.cos(headingRad)];
  const foot = { x, z, sin, cos };
  const at = (along, out) => [x + cos * along + sin * out, z - sin * along + cos * out];
  const half = FRONT_M / 2;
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
      if (!(off <= levelM)) return { fault: 'the pavement is not level' };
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
  for (let along = -half; along <= half + 0.01; along += half / 6) {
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

/** How many floors the drawn building has behind a door, from the roof over the first rooms. */
function floorsAt(world, { x, z, headingRad }, streetY) {
  const [sin, cos] = [Math.sin(headingRad), Math.cos(headingRad)];
  const roofs = [2, 5, 8].flatMap((back) =>
    under(world.triangles, x - sin * back, z - cos * back).map(({ y }) => y),
  );
  const heightM = Math.max(streetY, ...roofs) - streetY;
  return Math.min(MOST_FLOORS, Math.max(1, Math.round(heightM / FLOOR_M)));
}

/** What it costs a door, in metres, to be round the corner from its own street. */
function cornerM({ x, z, headingRad }, { street }) {
  if (street === null) return 0;
  const [sin, cos] = [Math.sin(headingRad), Math.cos(headingRad)];
  // Its street has to run past the wall, and on the side the door opens to.
  const across = Math.abs(sin * Math.sin(street.headingRad) + cos * Math.cos(street.headingRad));
  const ahead = (street.x - x) * sin + (street.z - z) * cos;
  return across < 0.4 && ahead > -4 ? 0 : ROUND_THE_CORNER_M;
}

/** Whether a front may hang here at all, whatever the wall is like. */
function isFree({ x, z }, building, taken) {
  if (STARTS.some((start) => Math.hypot(start.x - x, start.z - z) < start.clearM)) return false;
  return taken.every((door) => {
    const alone = !building.numbered && door.numbered;
    return Math.hypot(door.x - x, door.z - z) >= (alone ? ALONE_M : door.clearM);
  });
}

/** From the room behind a door to the plot of the address: how far, and to which point. */
function toPlot({ x, z, headingRad }, { plot }) {
  const [px, pz] = [x - Math.sin(headingRad) * 2, z - Math.cos(headingRad) * 2];
  let inside = false;
  let nearest = { x: px, z: pz, awayM: Infinity };
  for (const ring of plot) {
    ring.forEach(([bx, bz], i) => {
      const [ax, az] = ring[(i + ring.length - 1) % ring.length];
      if (az > pz !== bz > pz && px < ((bx - ax) * (pz - az)) / (bz - az) + ax) inside = !inside;
      const longSq = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
      const t = Math.min(1, Math.max(0, ((px - ax) * (bx - ax) + (pz - az) * (bz - az)) / longSq));
      const [x1, z1] = [ax + (bx - ax) * t, az + (bz - az) * t];
      const awayM = Math.hypot(x1 - px, z1 - pz);
      if (awayM < nearest.awayM) nearest = { x: x1, z: z1, awayM };
    });
  }
  return { from: { x: px, z: pz }, nearest, awayM: inside ? 0 : nearest.awayM };
}

/** What a door that is not on its own plot costs, or why it cannot be that far from it. */
function lentWall(world, foot, building) {
  if (building.plot.length === 0) return { own: true };
  const { from, nearest, awayM } = toPlot(foot, building);
  if (awayM <= PLOT_SLACK_M) return { own: true };
  if (awayM > Math.max(NEXT_DOOR_M, building.reachM ?? 0))
    return { fault: 'it is on another building' };
  for (let t = 0; t <= 1; t += 0.5 / awayM) {
    if (world.isRoad(from.x + (nearest.x - from.x) * t, from.z + (nearest.z - from.z) * t)) {
      return { fault: 'it is across the road' };
    }
  }
  return { own: false };
}

function find(world, building, taken) {
  const { at } = building;
  const reachM = reachOf(building);
  const strangerM = strangerReachOf(building);
  const walls = world.triangles
    .near(at.x, at.z, reachM)
    .filter(({ n, kind }) => Math.abs(n[1]) < 0.02 && isWall(kind));
  if (walls.length === 0) return { fault: 'the drawn city has no building there' };
  let best = null;
  const tried = new Set();
  const why = new Map();
  for (const { p, n } of walls) {
    const headingRad = Math.atan2(n[0], n[2]);
    const [sin, cos] = [Math.sin(headingRad), Math.cos(headingRad)];
    const along = p.map(([x, , z]) => x * cos - z * sin);
    const plane = p[0][0] * sin + p[0][2] * cos;
    const [from, to] = [Math.min(...along), Math.max(...along)];
    for (let u = Math.ceil(from * 2) / 2; u <= to; u += 0.5) {
      const [x, z] = [u * cos + plane * sin, -u * sin + plane * cos];
      const key = `${Math.round(x * 2)} ${Math.round(z * 2)} ${Math.round(headingRad * 20)}`;
      if (tried.has(key)) continue;
      tried.add(key);
      const awayM = Math.hypot(x - at.x, z - at.z);
      if (awayM > reachM) continue;
      const foot = { x, z, headingRad };
      const lent = lentWall(world, foot, building);
      if (lent.own !== true && awayM > strangerM) continue;
      const strangeM = lent.own === false ? NOT_ITS_OWN_M : 0;
      if (best !== null && awayM + strangeM >= best.score) continue;
      let verdict = lent;
      if (lent.fault === undefined) {
        verdict = isFree(foot, building, taken)
          ? judge(world, foot, STEEPER_M[building.id])
          : { fault: 'another door is too near' };
      }
      if (verdict.fault !== undefined) {
        why.set(verdict.fault, (why.get(verdict.fault) ?? 0) + 1);
        continue;
      }
      const cornered = cornerM(foot, building);
      const score = awayM + strangeM + cornered + verdict.score;
      if (best === null || score < best.score)
        best = { ...verdict, ...foot, score, awayM, cornered, own: strangeM === 0 };
    }
  }
  if (args.has('--why')) console.log(building.id, Object.fromEntries(why));
  if (best !== null) return best;
  const [most] = [...why].sort((a, b) => b[1] - a[1]);
  return { fault: `${most?.[0] ?? 'no wall is in reach'}, within ${reachM.toFixed(0)} m` };
}

/** How far from its address a neighbour's wall may be. */
const strangerReachOf = ({ numbered, reachM }) => reachM ?? (numbered ? SEARCH_M : STREET_SEARCH_M);

/** And a wall of its own: a laboratory can fill a whole block, with its number on one corner. */
const OWN_SEARCH_M = 160;
const reachOf = (building) => {
  const { x, z } = building.at;
  const cornersM = building.plot.flat().map(([px, pz]) => Math.hypot(px - x, pz - z));
  const ownM = Math.min(OWN_SEARCH_M, Math.max(0, ...cornersM));
  return Math.max(ownM, strangerReachOf(building));
};

// -- Putting it together ---------------------------------------------------------------------------

const vite = await createServer({
  root: ROOT,
  configFile: false,
  appType: 'custom',
  logLevel: 'error',
  cacheDir: join(tmpdir(), 'upstart-place-companies'),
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
  engine.slots = (await load('places/cafe-registry.ts')).CAFE_SLOTS;
  engine.doors = (await load('places/cafe-doors.ts')).CAFE_DOORS;
  engine.assemble = (await vite.ssrLoadModule('/pipeline/src/companies/assemble.ts')).assemble;
} finally {
  await vite.close();
}

const shortlist = JSON.parse(await readFile(SHORTLIST, 'utf8'));
const before = existsSync(CATALOGUE) ? JSON.parse(await readFile(CATALOGUE, 'utf8')) : null;
const addresses = shortlist.buildings.map((one) => ({ ...one.at, reachM: reachOf(one) + 60 }));
const world = await readCity(engine, ({ minX, maxX, minZ, maxZ }) =>
  addresses.some(({ x, z, reachM }) => {
    const [dx, dz] = [Math.max(minX - x, 0, x - maxX), Math.max(minZ - z, 0, z - maxZ)];
    return dx * dx + dz * dz < reachM * reachM;
  }),
);
if (world === null) {
  console.log('content/sf is not here, so there is no wall to hang a door on.');
  process.exit(1);
}

/** The cafés were here first. */
const taken = engine.slots.flatMap(({ id, world: where, frontM }) => {
  const door = engine.doors[id];
  if (where !== 'city' || door === undefined) return [];
  return [{ ...door, clearM: (frontM + FRONT_M) / 2 + 1, numbered: false }];
});
const claim = (foot, { numbered }) => taken.push({ ...foot, clearM: APART_M, numbered });

// The best known choose first, and the invented ones last.
const tiers = ['landmark', 'featured', 'standard'];
const importance = ({ id, numbered }) =>
  numbered
    ? Math.min(
        ...shortlist.companies
          .filter(({ buildingId }) => buildingId === id)
          .map(({ tier }) => tiers.indexOf(tier)),
      )
    : tiers.length;
const order = [...shortlist.buildings].sort((a, b) => importance(a) - importance(b));

const withdrawn = new Set(
  (before?.companies ?? []).filter((one) => one.withdrawn).map((one) => one.buildingId),
);
const placed = new Map();
const faults = [];
const waiting = [];
// Doors that still hang right keep their place before anybody chooses a new one.
for (const building of order) {
  const old = before?.buildings.find(({ id }) => id === building.id)?.door;
  const kept = old !== undefined && Math.hypot(old.x - building.at.x, old.z - building.at.z);
  let verdict = { fault: 'it has no door yet' };
  if (old !== undefined) {
    const lent = lentWall(world, old, building);
    if (kept > reachOf(building)) verdict = { fault: 'its address has moved' };
    else if (!isFree(old, building, taken)) verdict = { fault: 'another door is too near' };
    else verdict = lent.fault === undefined ? judge(world, old, STEEPER_M[building.id]) : lent;
    if (verdict.fault !== undefined && !withdrawn.has(building.id)) {
      faults.push(`${building.id}: ${verdict.fault}`);
    }
  }
  if (verdict.fault !== undefined || args.has('--fresh')) {
    waiting.push(building);
    continue;
  }
  claim(old, building);
  placed.set(building.id, {
    door: old,
    floors: building.floors ?? floorsAt(world, old, verdict.y),
  });
}

if (args.has('--check')) {
  for (const fault of faults) console.log(fault);
  console.log(faults.length === 0 ? 'Every company hangs right.' : 'Run it without --check.');
  process.exit(faults.length === 0 ? 0 : 1);
}

for (const building of waiting) {
  const found = find(world, building, taken);
  if (found.fault !== undefined) {
    placed.set(building.id, found);
    console.log(`${building.id}: no door, ${found.fault}`);
    continue;
  }
  const round = (value, by) => Math.round(value * by) / by;
  const door = {
    x: round(found.x, 1000),
    z: round(found.z, 1000),
    headingRad: round(found.headingRad, 10000),
  };
  claim(door, building);
  const floors = building.floors ?? floorsAt(world, door, found.y);
  placed.set(building.id, { door, floors });
  console.log(
    `${building.id}: ${door.x}, ${door.z}, ${found.awayM.toFixed(0)} m from its address, ${floors} floors${found.cornered > 0 ? ', round the corner' : ''}${found.own ? '' : ', next door'}`,
  );
}

const { catalogue, candidates } = engine.assemble(shortlist, placed, before);
await mkdir(OUT, { recursive: true });
const style = { parser: 'json', printWidth: 100 };
await writeFile(CATALOGUE, await format(JSON.stringify(catalogue, null, 2), style));
await writeFile(
  join(OUT, 'candidates.json'),
  await format(JSON.stringify(candidates, null, 2), style),
);
const real = catalogue.companies.filter(({ kind, withdrawn: gone }) => kind === 'real' && !gone);
const sure = (confidence) => real.filter((company) => company.confidence === confidence).length;
console.log(
  `${real.length} real companies (${sure('verified')} verified, ${sure('likely')} likely, ` +
    `${sure('unverified')} unverified) and ${catalogue.companies.length - real.length} others ` +
    `behind ${catalogue.buildings.length} doors.`,
);

const lost = shortlist.buildings.filter(({ id }) => placed.get(id)?.fault !== undefined);
if (lost.length > 0) {
  console.log(`\n${lost.length} buildings have no door, so nobody can visit who is in them:`);
  for (const { id, address, numbered } of lost) {
    const inside = shortlist.companies.filter(({ buildingId }) => buildingId === id);
    const had = before?.buildings.some((one) => one.id === id) ? ' IT HAD ONE BEFORE.' : '';
    console.log(
      `  ${address}${numbered ? '' : ' (a street without a number)'}: ${placed.get(id).fault}.` +
        `${had} ${inside.map(({ name }) => name).join(', ')}`,
    );
  }
}
