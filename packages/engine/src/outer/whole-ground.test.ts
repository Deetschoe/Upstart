import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { createGround } from '../airport/ground.js';
import { STREET_ENDS } from '../airport/street-ends.js';
import { decodeStreets } from '../traffic/streets.js';
import { decodeSfGround } from '../world/sf-ground.js';
import { AREAS, isInside, isKeptBare, isTreeless } from './areas/index.js';
import { coarseHeight } from './height-tiles.js';
import { createOuterMapLand } from './map-land.js';
import { boxOf, FOOT_Z, isOuter, MODEL_BOX, OUTER_BOX, squareAt, squareName } from './ground.js';
import type { OuterIndex } from './city.js';
import { wholeGround } from './whole-ground.js';

const SF = new URL('../../../../content/sf/', import.meta.url);
const read = (name: string): ArrayBuffer => new Uint8Array(readFileSync(new URL(name, SF))).buffer;

/** Half as wide as a cell of the ground. */
const HALF_CELL_M = 1;

/**
 * How high a street begins, from a straight line through its first ten metres, or less.
 *
 * A cell of the ground is as high as the highest of its four corners, which on a hill is more than
 * the street in the middle of it: by half a cell of climb along the street and half a cell across.
 */
function endOf(
  heightAt: (out: number, aside: number) => number,
  isStreet: (out: number, aside: number) => boolean,
): number {
  const all = Array.from({ length: 40 }, (_, n) => 0.125 + n / 4);
  // What stands beside a street that runs along the line is no part of it.
  const edge = all.findIndex((out) => !isStreet(out, 0));
  const outs = edge < 0 ? all : all.slice(0, edge);
  const mean = (values: readonly number[]): number =>
    values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
  const ys = outs.map((out) => heightAt(out, 0));
  const [middle, y] = [mean(outs), mean(ys)];
  const along =
    mean(outs.map((out, n) => (out - middle) * (ys[n]! - y))) /
    mean(outs.map((out) => (out - middle) ** 2));
  const across = mean(
    outs.flatMap((out) =>
      [2, 4].flatMap((aside) =>
        isStreet(out, aside) && isStreet(out, -aside)
          ? [(heightAt(out, aside) - heightAt(out, -aside)) / (2 * aside)]
          : [],
      ),
    ),
  );
  return y - along * middle - (Math.abs(along) + Math.abs(across)) * HALF_CELL_M;
}

describe('the ground of the whole city', async () => {
  const { field, isRoad } = await wholeGround(await decodeSfGround(read('ground.bin')), (name) =>
    read(`outer/${name}`),
  );
  const index = JSON.parse(
    readFileSync(new URL('outer/index.json', SF), 'utf8'),
  ) as unknown as OuterIndex;
  const heights = new Int16Array(
    await new Response(
      new Blob([read('outer/coarse.bin')]).stream().pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer(),
  );
  const coarse = { ...index.coarse, heights };

  it('has the lakes of the big park on its map, to wade in, and no puddle in a street', async () => {
    const unpacked = new Blob([read('outer/map.bin')])
      .stream()
      .pipeThrough(new DecompressionStream('gzip'));
    const cells = new Uint8Array(await new Response(unpacked).arrayBuffer());
    const map = createOuterMapLand(cells, coarse);
    for (const [x, z] of [
      [-6600, 865],
      [-5100, 1120],
    ] as const) {
      expect(map.surfaceAt(x, z)).toBe('sea');
      expect(map.lakeDepthAt(x, z)).toBeCloseTo(0.6);
      const { x: dryX, z: dryZ } = map.ashore(x, z);
      expect(Math.hypot(dryX - x, dryZ - z)).toBeLessThan(150);
      expect(map.lakeDepthAt(dryX, dryZ)).toBeLessThan(0.3);
    }
    // The ocean is not a lake, and its floor is another's business.
    expect(map.lakeDepthAt(-8900, 900)).toBe(0);
    let wetStreets = 0;
    for (let x = OUTER_BOX.minX + 3; x < OUTER_BOX.maxX; x += 9) {
      for (let z = OUTER_BOX.minZ + 3; z < OUTER_BOX.maxZ; z += 9) {
        if (isOuter(x, z) && isRoad(x, z) && map.lakeDepthAt(x, z) > 0.3) wetStreets += 1;
      }
    }
    expect(wetStreets).toBe(0);
  });

  it('has no hole in it anywhere a player can get to', () => {
    const holes: string[] = [];
    for (let x = OUTER_BOX.minX + 3; x < OUTER_BOX.maxX; x += 9) {
      for (let z = OUTER_BOX.minZ + 3; z < OUTER_BOX.maxZ; z += 9) {
        if (!isOuter(x, z)) continue;
        const y = field.heightAt(x, z);
        const lies = coarseHeight(coarse, x, z);
        // Two metres of cliff between two points of the survey, but never the floor of a box.
        const isThere = Number.isFinite(y) && y > Math.min(lies, 0) - 12;
        if (!isThere || index.squares[squareName(squareAt(x, z))] === undefined) {
          holes.push(`${String(x)}, ${String(z)}: ${String(y)}`);
        }
      }
    }
    expect(holes).toEqual([]);
  });

  it('meets the model’s without a step in any street', () => {
    const steps: string[] = [];
    let crossed = 0;
    const { minX, maxX, minZ, maxZ } = MODEL_BOX;
    const look = (x: number, z: number, dx: number, dz: number): void => {
      if (![-6, -4, -2, -0.2, 0.2, 2, 4, 6].every((out) => isRoad(x + dx * out, z + dz * out)))
        return;
      crossed += 1;
      const end = (side: number): number => {
        const at = (out: number, aside: number): [number, number] => [
          x + dx * out * side + dz * aside,
          z + dz * out * side + dx * aside,
        ];
        return endOf(
          (out, aside) => field.heightAt(...at(out, aside)),
          (out, aside) => isRoad(...at(out, aside)),
        );
      };
      const step = end(1) - end(-1);
      // No more than a cell can be out on a steep corner. What is drawn meets: see `seams.test.ts`.
      if (Math.abs(step) > 0.45) steps.push(`${String(x)}, ${String(z)}: ${step.toFixed(2)}`);
    };
    for (let z = minZ + 2; z < maxZ; z += 2) look(minX, z, -1, 0);
    for (let x = minX + 2; x < maxX; x += 2) {
      look(x, minZ, 0, -1);
      if (isOuter(x, maxZ + 1)) look(x, maxZ, 0, 1);
    }
    expect(crossed).toBeGreaterThan(200);
    expect(steps).toEqual([]);
  });

  it('goes on from square to square without a step in any street', () => {
    const steps: string[] = [];
    let crossed = 0;
    const look = (x: number, z: number, dx: number, dz: number): void => {
      if (![-3, -0.2, 0.2, 3].every((out) => isOuter(x + dx * out, z + dz * out))) return;
      if (![-3, -0.2, 0.2, 3].every((out) => isRoad(x + dx * out, z + dz * out))) return;
      crossed += 1;
      const y = (out: number): number => field.heightAt(x + dx * out, z + dz * out);
      // A cell of the ground is two metres long. Some of these hills climb nearly one in two, so what
      // counts is by how much more it goes up over the line than on either side of it.
      const step = Math.abs(y(1) - y(-1) - (y(3) - y(1) + y(-1) - y(-3)) / 2);
      if (step > 0.45) steps.push(`${String(x)}, ${String(z)}: ${step.toFixed(2)}`);
    };
    for (const name of Object.keys(index.squares)) {
      const [col = 0, row = 0] = name.split('_').map(Number);
      const { minX, maxX, minZ, maxZ } = boxOf({ col, row });
      for (let z = minZ + 1; z < maxZ; z += 2) look(minX, z, 1, 0);
      for (let x = minX + 1; x < maxX; x += 2) look(x, minZ, 0, 1);
    }
    expect(crossed).toBeGreaterThan(1000);
    expect(steps).toEqual([]);
  });

  it('goes on into the land to the airport without a step in any street', () => {
    const beyond = createGround();
    // Farther west the land beyond has ended: the streets there run out into the fog.
    const ends = STREET_ENDS.filter(({ x }) => x > MODEL_BOX.minX + 40);
    expect(ends.length).toBeGreaterThan(35);
    for (const { x, turn, widthM } of ends) {
      for (const aside of [-widthM / 4, 0, widthM / 4]) {
        const y = beyond.heightAt(x + aside, FOOT_Z + 0.2);
        expect(y, `${String(x)}`).not.toBeNull();
        const step = (y ?? 0) - field.heightAt(x + aside - turn * 0.2, FOOT_Z - 0.2);
        expect(Math.abs(step), `at ${String(x)}, ${String(aside)}`).toBeLessThan(0.45);
      }
    }
  });

  const { streets } = decodeStreets(new TextDecoder().decode(read('outer/lanes.txt')));

  it('has no house in a street that is driven on', () => {
    let looked = 0;
    const walls: string[] = [];
    for (const { points } of streets) {
      points.slice(1).forEach((to, n) => {
        const from = points[n]!;
        const long = Math.hypot(to.x - from.x, to.z - from.z);
        for (let on = 0; on < long; on += 6) {
          const [x, z] = [
            from.x + ((to.x - from.x) * on) / long,
            from.z + ((to.z - from.z) * on) / long,
          ];
          if (!isOuter(x, z)) continue;
          looked += 1;
          const y = from.y + ((to.y - from.y) * on) / long;
          const above = field.heightAt(x, z) - y;
          // Below, a cell beside the steepest streets of Twin Peaks may lie down the bank.
          if (above > 1.2 || above < -1.5) {
            walls.push(`${x.toFixed(0)}, ${z.toFixed(0)}: ${above.toFixed(1)}`);
          }
        }
      });
    }
    expect(looked).toBeGreaterThan(20_000);
    expect(walls).toEqual([]);
  });
});

describe('the areas somebody builds by hand', () => {
  it('are kept bare where their lists say so, and nowhere else', () => {
    expect(isKeptBare(-4000, 1200)).toBe(false);
    expect(isTreeless(-4000, 1200)).toBe(false);
    expect(isTreeless(-3850, -2800)).toBe(true);
    for (const { furniture } of Object.values(AREAS)) {
      for (const corners of furniture) {
        const middle = corners.reduce(([sx, sz], [x, z]) => [sx + x, sz + z], [0, 0]);
        const [x, z] = [middle[0]! / corners.length, middle[1]! / corners.length];
        if (isInside(corners, x, z)) expect(isKeptBare(x, z)).toBe(true);
      }
    }
  });
});
