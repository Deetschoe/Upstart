/** Paths on the cliffs. */

import type { Point, Steel } from '../bridge/steel.js';
import { COAST_SURFACE, coastCode } from '../render/coast-shader.js';
import type { Building } from '../sights/scene.js';
import { rod } from './masonry.js';
import { chance, shade } from './part.js';

const TIMBER = 0x7b6a52;
const TREAD = 0xa5875a;
export type Way = readonly Point[];

/** Timber let into the slope where a way is steep, with posts and a rope beside it. */
export function* pathDown(
  steel: Steel,
  groundAt: (x: number, z: number) => number,
  ways: readonly Way[],
  hasTreads = true,
): Building<void> {
  for (const way of ways) {
    for (let n = 1; n < way.length; n += 1) {
      const [a, b] = [way[n - 1]!, way[n]!];
      const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
      const [ux, uz] = [(b[0] - a[0]) / long, (b[2] - a[2]) / long];
      let rope: Point | null = null;
      for (let s = 0; s < long; s += 1.4) {
        const [x, z] = [a[0] + ux * s, a[2] + uz * s];
        const y = groundAt(x, z);
        const [px, pz] = [-uz * 1.35, ux * 1.35];
        const [l, r] = [groundAt(x + px, z + pz), groundAt(x - px, z - pz)];
        const ahead = groundAt(x + ux * 1.4, z + uz * 1.4);
        const isSteep = hasTreads && Math.abs(ahead - y) > 0.2;
        if (isSteep) {
          // One beam across, and the earth it holds.
          steel.bar([x + px, l + 0.03, z + pz], [x - px, r + 0.03, z - pz], 0.2, shade(TIMBER, 0.8 + chance(s + n) * 0.4), 4); // prettier-ignore
          const [ex, ez] = [ux * 1.3, uz * 1.3];
          const [fl, fr] = [groundAt(x + px + ex, z + pz + ez), groundAt(x - px + ex, z - pz + ez)];
          steel.of(coastCode(COAST_SURFACE.ground), () => {
            steel.quad([x + px, l + 0.06, z + pz], [x + px + ex, fl + 0.06, z + pz + ez], [x - px + ex, fr + 0.06, z - pz + ez], [x - px, r + 0.06, z - pz], shade(TREAD, 0.96 + chance(s * 3) * 0.08)); // prettier-ignore
          });
        }
        if (Math.round(s / 1.4) % 3 !== 0) continue;
        const [qx, qz] = [x - px * 1.25, z - pz * 1.25];
        const foot = groundAt(qx, qz);
        rod(steel, [qx, foot - 0.2, qz], [qx, foot + 1.05, qz], 0.13, TIMBER, 4);
        const top: Point = [qx, foot + 0.98, qz];
        if (rope !== null) {
          const mid: Point = [(rope[0] + top[0]) / 2, (rope[1] + top[1]) / 2 - 0.13, (rope[2] + top[2]) / 2]; // prettier-ignore
          steel.bar(rope, mid, 0.035, 0x8c8a80);
          steel.bar(mid, top, 0.035, 0x8c8a80);
        }
        rope = top;
      }
      yield;
    }
  }
}
