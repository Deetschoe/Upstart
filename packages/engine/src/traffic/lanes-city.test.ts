/**
 * The streets cars drive in Free Roam, held against the ground they drive on.
 *
 * Both files come from one plan (`scripts/sf-city.mjs`). They were not always made together: once a
 * sixth of all lanes lay on grass or went through houses, because each script had its own idea of
 * what a street is. This fails when one is made again without the other.
 */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

import { Mesh, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';

import { createRoutes } from '../airport/routes.js';
import { SF_SURFACE } from '../render/sf-shader.js';
import { isUnderTerminal } from '../world/landmarks/terminal-plan.js';
import { decodeSfGround, type SfGround } from '../world/sf-ground.js';
import { withoutDecks } from '../freeway/plan.js';
import { createLaneGraph } from './lanes.js';
import { LANES } from './lanes-on-disk.js';
import { decodeStreets, withRoadLines, type StreetMap } from './streets.js';

const CITY = new URL('../../../../content/sf/city.bin', import.meta.url);
const WHOLE = new URL('../../../../content/sf/outer/lanes.txt', import.meta.url);
const GROUND = new URL('../../../../content/sf/ground.bin', import.meta.url);
/** Half as wide as a car. */
const HALF_M = 0.9;
const STEP_M = 1;
/** Higher over the lane than any kerb or slope in a square of `ground.bin` is a building. */
const STOREY_M = 3;

/** What is drawn, from above, in squares of half a metre. */
const CELL_M = 0.5;
const MIN_X = -3100;
const MIN_Z = -3000;
const COLS = 14_000;
const ROWS = 10_000;
const TAR = 1;
const HOUSE = 2;

const arrayBuffer = (file: Buffer): ArrayBuffer =>
  file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;

/** Every triangle of the city as it is up close, read from the file that players download. */
async function drawnCity(): Promise<(x: number, z: number) => number> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(arrayBuffer(gunzipSync(readFileSync(CITY))), '');
  scene.updateMatrixWorld(true);
  const drawn = new Uint8Array(COLS * ROWS);
  const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
  const [a, b, c] = corners;
  scene.traverse((node) => {
    if (!(node instanceof Mesh) || !node.name.endsWith('-0')) return;
    const position = node.geometry.getAttribute('position');
    const surface = node.geometry.getAttribute('_surface');
    const index = node.geometry.getIndex()!;
    for (let at = 0; at < index.count; at += 3) {
      const kind = surface.getX(index.getX(at));
      if (kind === SF_SURFACE.ground || kind >= SF_SURFACE.grass) continue;
      corners.forEach((corner, k) => {
        corner.fromBufferAttribute(position, index.getX(at + k)).applyMatrix4(node.matrixWorld);
        corner.x = (corner.x - MIN_X) / CELL_M - 0.5;
        corner.z = (corner.z - MIN_Z) / CELL_M - 0.5;
      });
      const area2 = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
      if (Math.abs(area2) < 1e-6) continue;
      const mark = kind === SF_SURFACE.road ? TAR : HOUSE;
      const colTo = Math.min(COLS - 1, Math.max(a.x, b.x, c.x));
      const rowTo = Math.min(ROWS - 1, Math.max(a.z, b.z, c.z));
      for (let row = Math.max(0, Math.ceil(Math.min(a.z, b.z, c.z))); row <= rowTo; row += 1) {
        for (let col = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))); col <= colTo; col += 1) {
          const wb = ((col - a.x) * (c.z - a.z) - (c.x - a.x) * (row - a.z)) / area2;
          const wc = ((b.x - a.x) * (row - a.z) - (col - a.x) * (b.z - a.z)) / area2;
          if (wb >= 0 && wc >= 0 && wb + wc <= 1) drawn[row * COLS + col]! |= mark;
        }
      }
    }
  });
  return (x, z) =>
    drawn[Math.floor((z - MIN_Z) / CELL_M) * COLS + Math.floor((x - MIN_X) / CELL_M)] ?? 0;
}

/** Junctions a car could reach from the first one it is in, and all that have a street. */
function reachOf({ streets }: StreetMap): { readonly reached: number; readonly all: number } {
  const next = new Map<number, number[]>();
  for (const { from, to } of streets) {
    next.set(from, [...(next.get(from) ?? []), to]);
    next.set(to, [...(next.get(to) ?? []), from]);
  }
  const reached = new Set([...next.keys()].slice(0, 1));
  for (const junction of reached) {
    next.get(junction)?.forEach((other) => reached.add(other));
  }
  return { reached: reached.size, all: next.size };
}

describe('the streets of San Francisco', () => {
  const map = decodeStreets(LANES);
  let ground: SfGround;
  let drawnAt: (x: number, z: number) => number;

  beforeAll(async () => {
    [ground, drawnAt] = await Promise.all([
      decodeSfGround(arrayBuffer(readFileSync(GROUND))),
      drawnCity(),
    ]);
  }, 60_000);

  it('keeps the whole width of a car on the road, and out of the houses', () => {
    let metres = 0;
    let offRoad = 0;
    let inHouses = 0;
    let underRoof = 0;
    let offGround = 0;
    const walls: string[] = [];
    for (const { xs, zs, ys } of createLaneGraph(withoutDecks(map)).lanes) {
      for (let at = 1; at < xs.length; at += 1) {
        const [x, z, y] = [xs[at - 1]!, zs[at - 1]!, ys[at - 1]!];
        const [east, south, up] = [xs[at]! - x, zs[at]! - z, ys[at]! - y];
        const length = Math.hypot(east, south);
        for (let m = 0; m < length; m += STEP_M) {
          const share = m / length;
          const sides = [-HALF_M, 0, HALF_M].map((side) => ({
            x: x + east * share + (south / length) * side,
            z: z + south * share - (east / length) * side,
          }));
          const drawn = sides.map((side) => drawnAt(side.x, side.z));
          metres += STEP_M;
          offRoad += drawn.some((kind) => (kind & TAR) === 0) ? STEP_M : 0;
          // Seen from above, a roof with a street under it is a house like any other. There is one, and
          // whether its walls are in the way is what `walls` tells.
          const isHouse = drawn.some((kind) => (kind & HOUSE) !== 0);
          if (isHouse && sides.every((side) => isUnderTerminal(side.x, side.z)))
            underRoof += STEP_M;
          else if (isHouse) inHouses += STEP_M;
          // A square of ground is as high as the highest thing in it, so the wall beside a lane
          // lifts one side of the car. Inside a house, both would be up.
          const over =
            Math.min(...sides.map((side) => ground.heightfield.heightAt(side.x, side.z))) -
            (y + up * share);
          offGround += Math.abs(over) > 1 ? STEP_M : 0;
          if (over > STOREY_M) {
            walls.push(`${sides[1]!.x.toFixed(0)},${sides[1]!.z.toFixed(0)}`);
          }
        }
      }
    }
    expect(metres).toBeGreaterThan(700_000);
    expect(walls).toEqual([]);
    expect(inHouses).toBe(0);
    // Four lanes of First Street and Fremont Street, through the whole of the bus terminal.
    expect(underRoof).toBeGreaterThan(4 * 40);
    expect(offRoad / metres).toBeLessThan(0.005);
    expect(offGround / metres).toBeLessThan(0.005);
  });

  it('knows a house from a road, or the test above says nothing', () => {
    let [tar, houses, all] = [0, 0, 0];
    for (let x = -2500; x < 2000; x += 7) {
      for (let z = -2000; z < 1500; z += 7) {
        const kind = drawnAt(x, z);
        all += 1;
        tar += (kind & TAR) === 0 ? 0 : 1;
        houses += (kind & HOUSE) === 0 ? 0 : 1;
      }
    }
    expect(tar / all).toBeGreaterThan(0.1);
    expect(houses / all).toBeGreaterThan(0.1);
  });

  it('is one network', () => {
    const { all, reached } = reachOf(map);
    expect(reached).toBe(all);
  });

  it('is one network with the city round it, and the way to the airport on it', () => {
    const { lines } = createRoutes();
    const whole = withRoadLines(decodeStreets(readFileSync(WHOLE, 'utf8')), lines, () => 0);
    const { all, reached } = reachOf(whole);
    expect(all).toBeGreaterThan(1.5 * reachOf(map).all);
    // All but the few that are on a pier or behind a gate.
    expect(reached).toBeGreaterThan(0.99 * all);
  });

  it('keeps the freeways of the south moving: no light and no stop, but where two of them cross', () => {
    const whole = decodeStreets(readFileSync(WHOLE, 'utf8'));
    const graph = createLaneGraph(whole);
    const isUs101 = ({ points }: (typeof whole.streets)[number]): boolean =>
      points.every(({ x, z }) => x > 1000 && z > 5300);
    const lanes = graph.lanes.filter((lane) => lane.isHighway);
    const long = lanes.reduce((sum, { lengthM }) => sum + lengthM, 0);
    // The 101 down to the county line and the 280 to Daly City, both ways, two lanes each.
    expect(long).toBeGreaterThan(40_000);
    const waits = lanes.filter(({ control }) => control !== 'free');
    expect(waits.length).toBeLessThan(0.3 * lanes.length);
    // Past the hospital curve the 101 meets nothing but streets and ramps.
    const south = lanes.filter(({ street }) => isUs101(whole.streets[street]!));
    expect(south.length).toBeGreaterThan(10);
    expect(south.filter(({ control }) => control !== 'free')).toHaveLength(0);
  });

  it('lets every lane go on to another', () => {
    const graph = createLaneGraph(map);
    expect(graph.lanes.filter((lane) => graph.turnsFrom(lane).length === 0)).toHaveLength(0);
  });
});
