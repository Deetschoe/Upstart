/** Fronts of stucco: a wall with a curved top, and the windows that are set into it. */

import type { Paint, PlaceBuilder } from '../places/place-builder.js';
import { archedWall, archPoint } from '../sights/shapes.js';

/** The top of a wall from left to right: `[along, up]`. */
export type Profile = readonly (readonly [number, number])[];

/** The same to the other side of the middle, which is the last point given. */
export const mirrored = (half: Profile): Profile => [
  ...half,
  ...half
    .slice(0, -1)
    .reverse()
    .map(([x, y]) => [-x, y] as const),
];

/** A slab under a line, its face at local z `at`, `deep` metres thick behind that. */
export function under(
  b: PlaceBuilder,
  top: Profile,
  foot: number,
  at: number,
  deep: number,
  face: Paint,
  edge: Paint = face,
): void {
  const back = at - deep;
  top.slice(1).forEach(([x1, y1], i) => {
    const [x0, y0] = top[i]!;
    if (x1 - x0 > 1e-3) {
      b.quad([x0, foot, at], [x1, foot, at], [x1, y1, at], [x0, y0, at], face);
      b.quad([x1, foot, back], [x0, foot, back], [x0, y0, back], [x1, y1, back], face);
    }
    b.quad([x0, y0, at], [x1, y1, at], [x1, y1, back], [x0, y0, back], edge);
  });
  const [[l, ly], [r, ry]] = [top[0]!, top.at(-1)!];
  b.quad([l, foot, back], [l, foot, at], [l, ly, at], [l, ly, back], face);
  b.quad([r, foot, at], [r, foot, back], [r, ry, back], [r, ry, at], face);
}

export interface Pane {
  readonly wide: number;
  /** Over its sill: where the curve begins, and how far that goes up. */
  readonly spring: number;
  readonly rise: number;
  /** Bars across it, and up it. */
  readonly bars: readonly [across: number, up: number];
}

/** A window with a round head on the wall at local z 0, its sill's middle at the origin. */
export function archWindow(
  b: PlaceBuilder,
  { wide, spring, rise, bars }: Pane,
  glass: Paint,
  trim: Paint,
  lit = true,
): void {
  const h = wide / 2;
  const arch = { wall: wide, top: spring, wide, spring, rise, deep: 0, steps: 8 };
  const pane = (): void => {
    b.quad([-h, 0, 0.04], [h, 0, 0.04], [h, spring, 0.04], [-h, spring, 0.04], glass);
    for (let i = 0; i < 8; i += 1) {
      const [x0, y0] = archPoint(arch, i / 8);
      const [x1, y1] = archPoint(arch, (i + 1) / 8);
      b.triangle([0, spring, 0.04], [x1, y1, 0.04], [x0, y0, 0.04], glass);
    }
  };
  if (lit) b.shining(pane);
  else pane();
  archedWall(b, arch, trim, trim, { paint: trim, wide: 0.28, out: 0.22 });
  for (const side of [-1, 1]) b.box(side * (h + 0.14), 0, 0.11, 0.28, spring, 0.22, trim);
  b.box(0, -0.24, 0.16, wide + 0.9, 0.24, 0.32, trim);
  for (let i = 1; i <= bars[1]; i += 1) {
    const x = -h + (wide * i) / (bars[1] + 1);
    const up = spring + rise * Math.sqrt(Math.max(0, 1 - (x / h) ** 2));
    b.box(x, 0, 0.07, 0.09, up, 0.05, trim);
  }
  for (let i = 1; i <= bars[0]; i += 1)
    b.box(0, (spring * i) / bars[0] - 0.045, 0.07, wide, 0.09, 0.05, trim);
}
