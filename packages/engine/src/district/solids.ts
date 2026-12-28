/** What is solid in the district: a closed row of corners on the ground and how high it reaches. */

import type { Plan } from '../airport/shape.js';
import type { Blocker } from '../world/blockers.js';

import { toWorld } from './plan.js';

/** A closed row of corners as something solid. Outside is on the left of the way round. */
export function solid(corners: Plan, maxY: number): Blocker {
  const outline = new Float64Array(corners.length * 4);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  corners.forEach(([x, z], n) => {
    const next = corners[(n + 1) % corners.length] ?? [x, z];
    outline.set([x, z, next[0], next[1]], n * 4);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  });
  return Object.freeze({ minX, maxX, minZ, maxZ, maxY, outline });
}

/**
 * A box turned in the plan, as a corner list the way {@link solid} wants it, in the world.
 *
 * Clockwise seen from above, which is with the outside on the left.
 */
export function turnedBox(
  [u, v]: readonly [number, number],
  turn: number,
  wide: number,
  deep: number,
): Plan {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const corner = (a: number, b: number): readonly [number, number] =>
    toWorld(
      u + (a * wide * c) / 2 + (b * deep * s) / 2,
      v - (a * wide * s) / 2 + (b * deep * c) / 2,
    );
  return [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
}

/** The box as something solid, standing so far over the highest of its corners. */
export function standing(
  corners: Plan,
  high: number,
  groundAt: (x: number, z: number) => number | null,
): Blocker | null {
  let top = -Infinity;
  for (const [x, z] of corners) {
    const y = groundAt(x, z);
    if (y === null) return null;
    top = Math.max(top, y);
  }
  return solid(corners, top + high);
}
