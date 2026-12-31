import { WHITE } from '../park/parts.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';

/** A roof of cloth on four thin legs over a table that stands at nought and is sold from on +z. */
export function canopy(b: PlaceBuilder, colour: Paint): void {
  for (const x of [-1.35, 1.35]) for (const z of [-1.5, 0.75]) b.box(x, 0, z, 0.05, 2.25, 0.05, WHITE); // prettier-ignore
  const top: Point = [0, 3, -0.37];
  const rim: Point[] = [[-1.45, 2.25, 0.85], [1.45, 2.25, 0.85], [1.45, 2.25, -1.6], [-1.45, 2.25, -1.6]]; // prettier-ignore
  rim.forEach((p, i) => {
    const q = rim[(i + 1) % 4]!;
    const [low, lowQ]: readonly [Point, Point] = [[p[0], 2.03, p[2]], [q[0], 2.03, q[2]]]; // prettier-ignore
    b.triangle(p, q, top, colour);
    b.triangle(q, p, top, colour);
    b.quad(low, lowQ, q, p, colour);
    b.quad(lowQ, low, p, q, colour);
  });
}
