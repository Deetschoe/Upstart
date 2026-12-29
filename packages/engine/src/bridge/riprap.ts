/**
 * The broken rock along the shores of the Gate: boulders in the surf, each with a thin edge of foam,
 * thickest under the wall of the fort. The heights of the shore are thirty metres apart, and by
 * themselves they would run into the water as one flat slope.
 */

import type { Building } from '../sights/scene.js';
import { PAINT } from './paint.js';
import type { Point, Steel } from './steel.js';

export type Boulder = readonly [x: number, z: number, wide: number];

const INKS = [PAINT.rock, PAINT.rockDeep, PAINT.rock, PAINT.rockWarm] as const;
const SIDES = 5;

const chance = (a: number, b: number): number => {
  const wild = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return wild - Math.floor(wild);
};

/** Down the slope, or up it, to where the ground is at a height. */
function toWater(
  heightAt: (x: number, z: number) => number,
  fromX: number,
  fromZ: number,
  y: number,
): readonly [number, number] {
  let [x, z] = [fromX, fromZ];
  for (let n = 0; n < 6; n += 1) {
    const off = heightAt(x, z) - y;
    const [gx, gz] = [heightAt(x + 1, z) - y - off, heightAt(x, z + 1) - y - off];
    const steep = gx * gx + gz * gz;
    // On the flat there is no telling which way.
    if (steep < 0.0004) break;
    const step = Math.min(6 / Math.sqrt(steep), Math.abs(off) / steep) * Math.sign(off);
    x -= gx * step;
    z -= gz * step;
  }
  return [x, z];
}

/** One in every square the waterline goes through. */
export function shoreline(
  heightAt: (x: number, z: number) => number,
  box: {
    readonly minX: number;
    readonly maxX: number;
    readonly minZ: number;
    readonly maxZ: number;
  },
  everyM: number,
): readonly Boulder[] {
  const all: Boulder[] = [];
  for (let z = box.minZ; z < box.maxZ; z += everyM) {
    for (let x = box.minX; x < box.maxX; x += everyM) {
      const corners = [
        heightAt(x, z),
        heightAt(x + everyM, z),
        heightAt(x, z + everyM),
        heightAt(x + everyM, z + everyM),
      ];
      const [low, high] = [Math.min(...corners), Math.max(...corners)];
      // Where the water ends, or a step above it.
      if (low > 1.2 || high < 0.8) continue;
      const luck = chance(x, z);
      const [u, v] = [chance(z, x), chance(x + 3, z + 7)];
      const [px, pz] = toWater(heightAt, x + u * everyM, z + v * everyM, 1.4 * v - 0.7);
      all.push([px, pz, 1.8 + 6.4 * luck ** 3]);
    }
  }
  return all;
}

function boulder(steel: Steel, [x, z, wide]: Boulder, foot: number, isInSurf: boolean): void {
  const turn = chance(x, z) * 6;
  const tall = wide * (0.34 + 0.4 * chance(z, x));
  const lean = wide * 0.16;
  const ring = (reach: number, y: number, by = 0): Point[] =>
    Array.from({ length: SIDES }, (_, n) => {
      const angle = turn + ((n + 0.3 * chance(n, x)) / SIDES) * Math.PI * 2;
      const r = reach * wide * (0.42 + 0.2 * chance(n + z, x));
      const up = y > foot + 0.5 ? tall * 0.45 * (chance(x, n + z) - 0.5) : 0;
      return [
        x + Math.sin(angle) * r + Math.cos(turn) * by,
        y + up,
        z + Math.cos(angle) * r - Math.sin(turn) * by,
      ];
    });
  const ink = INKS[Math.floor(chance(x + 1, z) * INKS.length)] ?? PAINT.rock;
  const head = ring(0.6, foot + tall, lean);
  steel.walls(ring(1.1, foot - 1), head, ink);
  steel.lid(head, ink === PAINT.rockDeep ? PAINT.rock : PAINT.rockWarm);
  if (isInSurf) steel.lid(ring(1.28, 0.16), PAINT.surf);
}

export function* riprap(
  steel: Steel,
  heightAt: (x: number, z: number) => number,
  all: readonly Boulder[],
): Building<void> {
  for (const [n, one] of all.entries()) {
    const y = heightAt(one[0], one[1]);
    boulder(steel, one, Math.max(-0.4, Math.min(y, 1.6)), y < 0.6);
    if (n % 40 === 39) yield;
  }
}
