/**
 * Small parts of the bridge are only worth drawing where the player is: the lines between the
 * lanes, the beams under the road, the lamp posts. All of them are in one buffer in the order in
 * which they stand along the bridge, and one stretch of it is drawn.
 */

import { BufferAttribute, type BufferGeometry } from 'three';

import { nearestS } from './bridge-plan.js';

/** The window moves on in steps, so that it is not cut again every frame. */
const STEP_M = 20;

export interface Stretch {
  /** Shows what stands within `reachM` of this place along the bridge. */
  step(s: number): void;
}

/** `originZ` is where the buffer counts from. The bridge runs very nearly due north. */
export function stretchOf(geometry: BufferGeometry, originZ: number, reachM: number): Stretch {
  const { index } = geometry;
  if (index === null) throw new Error('a stretch is cut from an index');
  const z = geometry.getAttribute('position');
  const triangles = Array.from({ length: index.count / 3 }, (_, n) => {
    const corners = [index.getX(n * 3), index.getX(n * 3 + 1), index.getX(n * 3 + 2)] as const;
    const mid = (z.getZ(corners[0]) + z.getZ(corners[1]) + z.getZ(corners[2])) / 3 + originZ;
    return { corners, s: nearestS(mid) };
  }).sort((a, b) => a.s - b.s);
  geometry.setIndex(
    new BufferAttribute(Uint32Array.from(triangles.flatMap((one) => one.corners)), 1),
  );
  const places = Float32Array.from(triangles, (one) => one.s);
  const firstFrom = (s: number): number => {
    let [low, high] = [0, places.length];
    while (low < high) {
      const mid = (low + high) >> 1;
      if ((places[mid] ?? 0) < s) low = mid + 1;
      else high = mid;
    }
    return low;
  };
  let at = Number.NaN;
  return {
    step(s): void {
      const next = Math.round(s / STEP_M) * STEP_M;
      if (next === at) return;
      at = next;
      const from = firstFrom(at - reachM);
      geometry.setDrawRange(from * 3, (firstFrom(at + reachM) - from) * 3);
    },
  };
}
