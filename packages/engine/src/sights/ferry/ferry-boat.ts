/** One of the white boats that go over the bay all day, bow towards +z, afloat at y 0. */

import type { Paint, PlaceBuilder } from '../../places/place-builder.js';
import { strut } from '../shapes.js';

const WHITE: Paint = Object.freeze({ hex: 0xf4f6f4 });
const BLUE: Paint = Object.freeze({ hex: 0x1f4f86 });
const DARK: Paint = Object.freeze({ hex: 0x26303a });
const GLASS: Paint = Object.freeze({ hex: 0x7fa6b8 });
const ORANGE: Paint = Object.freeze({ hex: 0xe8703a });

export const BOAT = Object.freeze({ long: 38, wide: 10.5, deck: 1.9 });

/** A box with its front leaning back by `rake`, as wheelhouses do. */
function house(
  b: PlaceBuilder,
  w: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  rake: number,
  paint: Paint,
): void {
  const h = w / 2;
  const top = z1 - rake;
  b.quad([-h, y0, z1], [h, y0, z1], [h, y1, top], [-h, y1, top], paint);
  b.quad([h, y0, z0], [-h, y0, z0], [-h, y1, z0], [h, y1, z0], paint);
  b.quad([h, y0, z1], [h, y0, z0], [h, y1, z0], [h, y1, top], paint);
  b.quad([-h, y0, z0], [-h, y0, z1], [-h, y1, top], [-h, y1, z0], paint);
  b.quad([-h, y1, top], [h, y1, top], [h, y1, z0], [-h, y1, z0], WHITE);
}

function windows(
  b: PlaceBuilder,
  w: number,
  y: number,
  z0: number,
  z1: number,
  count: number,
): void {
  const each = (z1 - z0) / count;
  b.shining(() => {
    for (let i = 0; i < count; i += 1) {
      const z = z0 + (i + 0.5) * each;
      for (const side of [1, -1]) {
        b.at(side * (w / 2 + 0.03), y, z, (side * Math.PI) / 2, () => {
          b.panel(0, 0, 0, each * 0.78, 0.95, GLASS);
        });
      }
    }
  });
}

export function addBoat(b: PlaceBuilder): void {
  const { long, wide, deck } = BOAT;
  const [back, front] = [-long / 2, long / 2];
  // Two hulls, each drawn to a point.
  for (const side of [-1, 1]) {
    const x = side * (wide / 2 - 1.3);
    const [l, r] = [x - 1.3, x + 1.3];
    const bow = front + 1.6;
    b.quad([r, -0.7, front - 7], [r, -0.7, back], [r, deck, back], [r, deck, front - 7], WHITE);
    b.quad([l, -0.7, back], [l, -0.7, front - 7], [l, deck, front - 7], [l, deck, back], WHITE);
    b.quad([r, -0.7, back], [l, -0.7, back], [l, deck, back], [r, deck, back], BLUE);
    b.quad([x, -0.7, bow - 1], [r, -0.7, front - 7], [r, deck, front - 7], [x, deck, bow], WHITE);
    b.quad([l, -0.7, front - 7], [x, -0.7, bow - 1], [x, deck, bow], [l, deck, front - 7], WHITE);
    b.triangle([l, deck, front - 7], [x, deck, bow], [r, deck, front - 7], { hex: 0xb9c2c4 });
    for (const [at, face] of [
      [r + 0.02, 1],
      [l - 0.02, -1],
    ] as const) {
      b.at(at, 0.25, (back + front - 7) / 2, (face * Math.PI) / 2, () => {
        b.panel(0, 0, 0, long - 7, 0.75, BLUE);
        b.panel(0, 0.86, 0, long - 7, 0.16, ORANGE);
      });
    }
  }
  b.box(0, deck - 0.5, -1.5, wide, 0.5, long - 6, WHITE, { hex: 0xdfe5e4 });
  house(b, wide - 1, deck, 4.6, back + 3, front - 7, 0.8, WHITE);
  windows(b, wide - 1, 2.9, back + 4.5, front - 9, 12);
  b.box(0, 4.6, -1.8, wide - 0.4, 0.16, long - 8, BLUE);
  house(b, wide - 2.4, 4.76, 7.1, back + 8, front - 11, 0.7, WHITE);
  windows(b, wide - 2.4, 5.5, back + 9, front - 12.5, 9);
  // The open deck aft, with benches and a rail.
  for (const x of [-(wide - 1) / 2, (wide - 1) / 2]) {
    strut(b, [x, 5.7, back + 3.2], [x, 5.7, back + 8], 0.08, DARK);
    for (let i = 0; i < 4; i += 1) b.box(x, 4.7, back + 3.2 + i * 1.6, 0.07, 1, 0.07, DARK);
  }
  strut(b, [-(wide - 1) / 2, 5.7, back + 3.2], [(wide - 1) / 2, 5.7, back + 3.2], 0.08, DARK);
  for (const x of [-2.4, 2.4]) b.box(x, 4.76, back + 5.6, 2.6, 0.45, 0.6, ORANGE);
  // The wheelhouse and what stands on it.
  house(b, 5.4, 7.1, 9.2, front - 19, front - 12.4, 0.9, WHITE);
  b.shining(() => {
    b.quad(
      [-2.4, 8, front - 12.75],
      [2.4, 8, front - 12.75],
      [2.4, 8.9, front - 13.13],
      [-2.4, 8.9, front - 13.13],
      GLASS,
    );
  });
  windows(b, 5.4, 8, front - 18.4, front - 13.8, 3);
  strut(b, [0, 9.2, front - 17], [0, 12.6, front - 17.6], 0.16, DARK);
  strut(b, [-1.2, 11.4, front - 17.4], [1.2, 11.4, front - 17.4], 0.1, DARK);
  b.box(0, 10.2, front - 16.7, 1.7, 0.18, 0.3, WHITE);
  for (const x of [-3, 3]) b.box(x, 7.1, back + 11, 1, 1.7, 1.7, BLUE);
  // People at the rail, as small as they are from the shore.
  const coats = [0xc9503a, 0xe0b04a, 0x3f6f8f, 0x5a7a4a, 0x8a5a86];
  coats.forEach((hex, i) => {
    const [x, z] = [-3.6 + i * 1.7, back + 3.9 + (i % 2) * 0.7];
    b.box(x, 4.76, z, 0.36, 1.25, 0.28, { hex });
    b.box(x, 6.03, z, 0.24, 0.27, 0.24, { hex: [0xe0ac85, 0x8a5a3c][i % 2] ?? 0xe0ac85 });
  });
}

/** White water behind and along her, only drawn when she moves. Last of all in her mesh. */
export function addWake(b: PlaceBuilder): void {
  const back = -BOAT.long / 2;
  const foam: Paint = { hex: 0xeaf5f6 };
  for (const side of [-1, 1]) {
    const x = side * 3.9;
    for (let i = 0; i < 6; i += 1) {
      const [z0, z1] = [back - i * 6, back - (i + 0.72) * 6];
      const [w0, w1] = [1.3 + i * 0.35, 0.9 + i * 0.35];
      const drift = side * i * 0.9;
      b.quad(
        [x + drift - w0, 0.06, z0],
        [x + drift + w0, 0.06, z0],
        [x + drift + side * 0.6 + w1, 0.06, z1],
        [x + drift + side * 0.6 - w1, 0.06, z1],
        foam,
      );
    }
    const bow = BOAT.long / 2 + 0.4;
    b.quad(
      [side * 5.4, 0.05, 4],
      [side * 7.2, 0.05, 2],
      [side * 5.6, 0.05, bow - 5],
      [side * 4.2, 0.05, bow],
      foam,
    );
    b.quad(
      [side * 4.2, 0.05, bow],
      [side * 5.6, 0.05, bow - 5],
      [side * 7.2, 0.05, 2],
      [side * 5.4, 0.05, 4],
      foam,
    );
  }
}
