/** Rocks that somebody could have carried here: no two alike, broad at the foot, and cracked. */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';

const SIDES = 6;
/** How high each ring of it is and how wide, over half its height and width. */
const RINGS = Object.freeze([
  [-0.7, 0.86],
  [-0.05, 1],
  [0.58, 0.78],
] as const);

/** A boulder about a middle, `half` across each way, with two shades for its broken sides. */
export function boulder(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  [rx, ry, rz]: readonly [number, number, number],
  wears: readonly [Paint, Paint],
  roll: () => number,
): void {
  const turn = roll() * Math.PI;
  const lean = (roll() - 0.5) * 0.4;
  const rings = RINGS.map(([up, wide]) =>
    Array.from({ length: SIDES }, (_, i): Point => {
      const a = turn + ((i + (roll() - 0.5) * 0.55) / SIDES) * Math.PI * 2;
      const r = wide * (0.8 + roll() * 0.36);
      return [
        x + (Math.sin(a) * r + up * lean) * rx,
        y + (up + (roll() - 0.5) * 0.22) * ry,
        z + Math.cos(a) * r * rz,
      ];
    }),
  );
  const top: Point = [x + (roll() - 0.5 + lean) * rx * 0.5, y + ry * (0.86 + roll() * 0.2), z];
  for (let i = 0; i < SIDES; i += 1) {
    const next = (i + 1) % SIDES;
    for (let k = 0; k + 1 < rings.length; k += 1) {
      const [low, high] = [rings[k]!, rings[k + 1]!];
      const one = wears[(i + k) % 2]!;
      // Split across one way or the other, so that no face of it is a tidy pane.
      if (roll() < 0.5) {
        b.triangle(low[i]!, low[next]!, high[next]!, one);
        b.triangle(low[i]!, high[next]!, high[i]!, one);
      } else {
        b.triangle(low[i]!, low[next]!, high[i]!, one);
        b.triangle(low[next]!, high[next]!, high[i]!, one);
      }
    }
    b.triangle(rings[2]![i]!, rings[2]![next]!, top, wears[i % 2]!);
  }
}
