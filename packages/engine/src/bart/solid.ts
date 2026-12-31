/** The walls of a station as the things people walk into. */

import type { Blocker } from '../world/blockers.js';
import { worldX, worldZ, type Turned } from './stations.js';
import type { Wall } from './plan.js';
import { hypot, max, min } from './numbers.js'; // prettier-ignore

export interface Solid {
  readonly low: number;
  readonly high: number;
  readonly blocker: Blocker;
}

/** @param top Height of its upper edge in the world. */
export function solidOf(f: Turned, at: Wall, y: number, top = y + at.high): Solid {
  const [dx, dz] = [at.bx - at.ax, at.bz - at.az];
  const long = hypot(dx, dz) || 1;
  const [ex, ez] = [(dx / long) * at.half, (dz / long) * at.half];
  // Round it so that the outside is on the side `(dz, -dx)` of every edge.
  const corners = [
    [at.ax - ez, at.az + ex],
    [at.bx - ez, at.bz + ex],
    [at.bx + ez, at.bz - ex],
    [at.ax + ez, at.az - ex],
  ].map(([x = 0, z = 0]) => [worldX(f, x, z), worldZ(f, x, z)] as const);
  const outline = new Float64Array(16);
  corners.forEach(([x, z], n) => {
    const [bx, bz] = corners[(n + 3) % 4] ?? [0, 0];
    outline.set([x, z, bx, bz], n * 4);
  });
  const xs = corners.map(([x]) => x);
  const zs = corners.map(([, z]) => z);
  return {
    low: y + at.low,
    high: top,
    blocker: {
      minX: min(...xs),
      maxX: max(...xs),
      minZ: min(...zs),
      maxZ: max(...zs),
      maxY: top,
      outline,
    },
  };
}

const HEAD_M = 1.6;

/** Adds what is in the way of somebody whose feet are at `y`. */
export function collectSolids(
  solids: readonly Solid[],
  x: number,
  y: number,
  z: number,
  radiusM: number,
  out: Blocker[],
): void {
  for (const { low, high, blocker } of solids) {
    if (low > y + HEAD_M || high < y + 0.05) continue;
    if (x + radiusM < blocker.minX || x - radiusM > blocker.maxX) continue;
    if (z + radiusM < blocker.minZ || z - radiusM > blocker.maxZ) continue;
    out.push(blocker);
  }
}
