/** The way back out of the water for whoever falls in at the wharf. */

import type { WorldPose } from '../runtime/world-layer.js';

/** How far in from the edge: behind the rail of a quay, or in the middle of a narrow float. */
const INWARD_M = Object.freeze([2.4, 0.9]);

/** A room lies far under the city, and somebody in one by the shore has not fallen in. */
const ROOMS_M = 40;

export const isInWater = (y: number, wetY: number): boolean => y < wetY && y > wetY - ROOMS_M;

/** Somewhere dry to climb out onto from the water, no farther than an arm and a leg. */
export function wayOut(
  dryAt: (x: number, z: number) => number | null,
  x: number,
  z: number,
): { readonly to: WorldPose; readonly y: number } | null {
  let best: { to: WorldPose; y: number } | null = null;
  for (let reach = 1.2; reach < 4.6 && best === null; reach += 0.8) {
    for (let i = 0; i < 16; i += 1) {
      const turn = (i / 16) * Math.PI * 2;
      const [ox, oz] = [x + Math.sin(turn) * reach, z + Math.cos(turn) * reach];
      const edgeY = dryAt(ox, oz);
      if (edgeY === null) continue;
      for (const inward of INWARD_M) {
        const [ix, iz] = [ox + Math.sin(turn) * inward, oz + Math.cos(turn) * inward];
        const y = dryAt(ix, iz);
        if (y === null || Math.abs(y - edgeY) > 0.5) continue;
        if (best === null || y < best.y) best = { to: { x: ix, z: iz, headingRad: turn }, y };
        break;
      }
    }
  }
  return best;
}
