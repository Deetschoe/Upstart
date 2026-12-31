/** A cable car, and the table of planks it is turned round on, for either end of the line. */

import type { Paint, PlaceBuilder } from '../places/place-builder.js';
import { ball, strut } from '../sights/shapes.js';

const DARK: Paint = Object.freeze({ hex: 0x2c2723 });
const IRON: Paint = Object.freeze({ hex: 0x2d3336 });
const GLASS: Paint = Object.freeze({ hex: 0x2f4c58 });

/** One of the little cars: open benches in front, a cabin behind, and a roof with windows in it. */
export function cableCar(b: PlaceBuilder): void {
  const [maroon, cream, trim, seat]: Paint[] = [
    { hex: 0x7c1f2c },
    { hex: 0xf0e3c2 },
    { hex: 0x2c5a7c },
    { hex: 0xa9713f },
  ];
  if (!maroon || !cream || !trim || !seat) return;
  b.box(0, 0.12, 0, 1.6, 0.4, 7.4, DARK);
  b.box(0, 0.5, 0, 2.3, 0.14, 8.3, { hex: 0x5a4030 });
  // The cabin.
  b.box(0, 0.64, -2.1, 2.24, 0.85, 3.7, maroon);
  b.box(0, 1.49, -2.1, 2.2, 0.94, 3.66, GLASS);
  for (const z of [-3.92, -3, -2.1, -1.2, -0.28])
    for (const s of [-1, 1]) b.box(s * 1.1, 1.45, z, 0.07, 1.02, 0.14, cream);
  b.box(0, 0.98, -2.1, 2.27, 0.1, 3.74, { hex: 0xd8b04a });
  // The open part: benches back to back, and poles to hang on by.
  for (const s of [-1, 1]) {
    b.box(s * 0.55, 0.64, 1.9, 0.5, 0.42, 3.4, seat);
    b.box(s * 0.32, 1.06, 1.9, 0.08, 0.62, 3.4, seat);
    for (const z of [0.2, 1.5, 2.8, 3.8])
      b.tin(s * 1.08, 0.6, z, 0.035, 0.035, 1.9, { hex: 0xd8b04a }, { sides: 4, top: null });
    b.box(s * 1.24, 0.34, 1.9, 0.3, 0.07, 3.7, { hex: 0x5a4030 });
  }
  b.box(0, 0.6, 3.95, 2.2, 0.95, 0.1, maroon);
  b.box(0, 1.55, 3.95, 0.5, 0.45, 0.14, trim);
  ball(b, 0, 1.2, 4.05, [0.17, 0.17, 0.1], { hex: 0xffe9b0, glow: 1.2 }, 8, 5);
  // The man's levers, in the middle of the front.
  for (const x of [-0.16, 0.1]) strut(b, [x, 0.64, 1.2], [x, 1.9, 0.9], 0.06, IRON, 3);
  b.box(0, 2.46, 0, 2.5, 0.13, 8.5, cream);
  b.box(0, 2.59, -0.1, 1.36, 0.34, 6.8, maroon);
  for (let z = -3; z <= 2.8; z += 0.97)
    for (const s of [-1, 1]) b.box(s * 0.68, 2.66, z, 0.05, 0.2, 0.7, { hex: 0xe9cf8f });
  b.box(0, 2.93, -0.1, 1.6, 0.1, 7.2, cream);
  for (const s of [-1, 1]) b.box(s * 1.22, 2.6, 0, 0.05, 0.28, 5, trim);
}

/** The table itself, with the car that stands on it. */
export function turningTable(b: PlaceBuilder): void {
  const boards = 13;
  for (let i = 0; i < boards; i += 1) {
    const [x0, x1] = [i, i + 1].map((k) => ((k / boards) * 2 - 1) * 5.36) as [number, number];
    const reach = (x: number): number => Math.sqrt(Math.max(0, 5.4 * 5.4 - x * x));
    const [p, q] = [reach(x0), reach(x1)];
    b.quad([x0, 0.03, p], [x1, 0.03, q], [x1, 0.03, -q], [x0, 0.03, -p], { hex: i % 2 === 0 ? 0x4c3c30 : 0x57463a }); // prettier-ignore
  }
  for (const off of [-0.54, 0, 0.54]) b.box(off, 0.02, 0, 0.09, 0.04, 10.6, { hex: 0x9ba1a3 });
  for (const s of [-1, 1]) strut(b, [s * 4.6, 0.5, -1.4], [s * 4.6, 0.5, 1.4], 0.12, IRON, 3);
  for (const s of [-1, 1]) for (const z of [-1.4, 1.4]) b.box(s * 4.6, 0, z, 0.1, 0.5, 0.1, IRON);
  b.at(0, 0.02, 0, 0, () => {
    cableCar(b);
  });
}
