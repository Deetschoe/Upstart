/**
 * The three ways a place is written down in the bake, and how to get from one to the next.
 *
 * The game has metres from the middle of the world, `x` east and `z` south. The map files have the
 * model's own units, and the street planner metres of those, `x` east and `y` north. All of it is
 * the one fit in `content/georef/`: a flat plane laid through a point would drift by metres here.
 *
 * Offline only, like everything in this folder: `scripts/outer/bake.mjs` runs it.
 */
import type { SfPlacement } from '../../world/sf-source.js';
import type { MapPoint } from '../../world/sf-streets.js';
import type { Box } from '../ground.js';

export interface Place {
  readonly x: number;
  readonly z: number;
}

export interface Frame {
  readonly placement: SfPlacement;
  /** From the planner's metres to the game's. */
  toWorld(point: MapPoint): Place;
  toMap(place: Place): MapPoint;
}

export function frameOf(placement: SfPlacement): Frame {
  const { offsetX, offsetZ } = placement;
  return {
    placement,
    toWorld: ({ x, y }) => ({ x: x + offsetX, z: offsetZ - y }),
    toMap: ({ x, z }) => ({ x: x - offsetX, y: offsetZ - z }),
  };
}

/** How far outside a box a place is; 0 inside it. */
export function outsideM({ minX, maxX, minZ, maxZ }: Box, x: number, z: number): number {
  return Math.hypot(Math.max(minX - x, 0, x - maxX), Math.max(minZ - z, 0, z - maxZ));
}

export function grown({ minX, maxX, minZ, maxZ }: Box, byM: number): Box {
  return { minX: minX - byM, maxX: maxX + byM, minZ: minZ - byM, maxZ: maxZ + byM };
}
