/** Somebody on a bicycle, in few triangles, for the cyclists on the bridge. */

import { PAINT } from '../bridge/paint.js';
import type { Point, Steel } from '../bridge/steel.js';

/** What a corner does on its own. */
export const STILL = 0;
export const LEG_LEFT = 1;
export const LEG_RIGHT = 2;

function crate(steel: Steel, at: Point, size: Point, hex: number): void {
  const [x, y, z] = at;
  const [w, h, d] = [size[0] / 2, size[1], size[2] / 2];
  const ring = (up: number): Point[] => [[x - w, up, z + d], [x + w, up, z + d], [x + w, up, z - d], [x - w, up, z - d]]; // prettier-ignore
  steel.walls(ring(y), ring(y + h), hex);
  steel.lid(ring(y + h), hex);
}

/** Faces south. `mark` is told which corners go round with the pedals. */
export function cyclist(
  steel: Steel,
  jacket: number,
  mark: (kind: number, build: () => void) => void,
): void {
  const frame = 0xd6dadd;
  const dark = 0x23252b;
  for (const z of [-0.52, 0.52]) {
    const rim = (n: number): Point => {
      const turn = (n / 9) * Math.PI * 2;
      return [0, 0.35 + Math.cos(turn) * 0.33, z + Math.sin(turn) * 0.33];
    };
    for (let n = 0; n < 9; n += 1) steel.bar(rim(n), rim(n + 1), 0.045, dark);
  }
  for (const [a, b] of [
    [[0, 0.35, -0.52], [0, 0.34, 0]],
    [[0, 0.34, 0], [0, 0.9, -0.2]],
    [[0, 0.34, 0], [0, 0.84, 0.36]],
    [[0, 0.8, -0.17], [0, 0.84, 0.36]],
    [[0, 0.35, 0.52], [0, 0.98, 0.34]],
    [[0, 0.35, -0.52], [0, 0.8, -0.17]],
  ] as const) steel.bar(a, b, 0.045, frame, 4); // prettier-ignore
  steel.bar([-0.24, 1, 0.38], [0.24, 1, 0.38], 0.04, dark, 4);
  steel.bar([0, 0.98, -0.24], [0, 1.45, 0.06], 0.3, jacket, 6, 0.24);
  steel.lid([[-0.12, 1.45, 0.14], [0.12, 1.45, 0.14], [0.12, 1.47, -0.06], [-0.12, 1.47, -0.06]], jacket); // prettier-ignore
  crate(steel, [0, 0.88, -0.24], [0.28, 0.2, 0.26], dark);
  for (const side of [-1, 1]) {
    steel.bar([0.15 * side, 1.4, 0.04], [0.2 * side, 1.03, 0.37], 0.09, jacket, 4);
    mark(side < 0 ? LEG_LEFT : LEG_RIGHT, () => {
      steel.bar([0.1 * side, 0.95, -0.2], [0.11 * side, 0.68, 0.14], 0.13, dark, 4);
      steel.bar([0.11 * side, 0.68, 0.14], [0.1 * side, 0.3, 0.02], 0.1, 0xc99a78, 4);
      crate(steel, [0.1 * side, 0.22, 0.06], [0.09, 0.08, 0.24], PAINT.white);
    });
  }
  crate(steel, [0, 1.5, 0.12], [0.18, 0.2, 0.19], 0xc99a78);
  crate(steel, [0, 1.66, 0.1], [0.24, 0.1, 0.3], jacket);
}
