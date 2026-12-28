/** The way out of a hall, the same in every one: glass with the day behind it, a green sign, a mat. */

import type { Paint, PlaceBuilder } from '../places/place-builder.js';

const HALF_M = 0.75;
const HIGH_M = 2.45;
const FRAME: Paint = Object.freeze({ hex: 0x3b4149 });

export interface InnerWall {
  /** Half of the wall the door is in, and how high that is. */
  readonly half: number;
  readonly top: number;
  readonly paint: Paint;
  readonly mat: number;
}

/** In a wall that faces local +z, over the point it is called at. */
export function innerDoor(
  b: PlaceBuilder,
  { half: w, top, paint, mat }: InnerWall,
  night: boolean,
): void {
  const half = HALF_M;
  b.quad([-w, 0, 0], [-half, 0, 0], [-half, top, 0], [-w, top, 0], paint);
  b.quad([half, 0, 0], [w, 0, 0], [w, top, 0], [half, top, 0], paint);
  b.quad([-half, HIGH_M, 0], [half, HIGH_M, 0], [half, top, 0], [-half, top, 0], paint);
  const behind: Paint = night ? { hex: 0x24314e, glow: 1 } : { hex: 0xeaf4fb, glow: 1.35 };
  b.panel(0, 0, -0.06, half * 2, HIGH_M, behind);
  for (const x of [-half, 0, half]) b.box(x, 0, 0, 0.09, HIGH_M, 0.12, FRAME);
  b.box(0, HIGH_M - 0.05, 0, half * 2 + 0.2, 0.12, 0.16, FRAME);
  b.box(0, 1, 0.02, half * 2, 0.06, 0.1, { hex: 0xc99a3f });
  // The same green sign with a way out on it as over every door of a big hall.
  b.box(0, HIGH_M + 0.27, 0.06, 0.9, 0.3, 0.1, { hex: 0x1d7a4c, glow: 1.5 });
  b.quad([-0.7, 0.02, 1.7], [0.7, 0.02, 1.7], [0.7, 0.02, 0.1], [-0.7, 0.02, 0.1], { hex: mat });
}
