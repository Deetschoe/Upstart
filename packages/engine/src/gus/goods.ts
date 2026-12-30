/**
 * The twelve things that can be taken off a shelf, standing on nought. The same shapes on the
 * shelf and in the basket.
 */

import { boule, toned } from '../places/eateries/food.js';
import type { PlaceBuilder, Point } from '../places/place-builder.js';
import { ball, lathe, strut } from '../sights/shapes.js';
import type { WareId } from './wares.js';

/** Ribbed, lopsided, and three colours at once. */
function tomato(b: PlaceBuilder): void {
  const ribs = 10;
  lathe(
    b, 0, 0, 0,
    [[0.03, 0.004], [0.075, 0.014], [0.092, 0.05], [0.078, 0.088], [0.03, 0.098], [0, 0.088]],
    (ring, side) => ({ hex: toned(ring > 2 && side % 3 === 0 ? 0xd9862f : 0xc6362a, side % 2 === 0 ? 1.06 : 0.84) }),
    ribs,
  ); // prettier-ignore
  for (let i = 0; i < 5; i += 1) {
    const turn = i * 1.257;
    const tip: Point = [Math.sin(turn) * 0.05, 0.103, Math.cos(turn) * 0.05];
    strut(b, [0, 0.094, 0], tip, 0.012, { hex: 0x4d7a35 }, 3);
  }
  strut(b, [0, 0.09, 0], [0.012, 0.128, 0], 0.014, { hex: 0x4d7a35 }, 3);
}

function avocado(b: PlaceBuilder): void {
  lathe(b, 0, 0, 0, [[0.02, 0], [0.058, 0.03], [0.055, 0.066], [0.03, 0.115], [0, 0.13]], (_, side) => ({ hex: side % 3 === 0 ? 0x4b6331 : 0x35491f }), 9); // prettier-ignore
  b.box(0, 0.126, 0, 0.012, 0.014, 0.012, { hex: 0x6b4a2a });
}

/** Three. In a punnet, on straw, with room to breathe. */
function strawberries(b: PlaceBuilder): void {
  b.box(0, 0, 0, 0.26, 0.03, 0.17, { hex: 0xe8dcc0 });
  for (const side of [-1, 1]) b.box(0, 0.03, side * 0.08, 0.26, 0.03, 0.012, { hex: 0xd2c19a });
  for (const [n, x] of [-0.08, 0, 0.08].entries()) {
    const red = { hex: n === 1 ? 0xd02a34 : 0xbd2330 };
    lathe(b, x, 0.03, (n - 1) * 0.012, [[0.006, 0], [0.03, 0.032], [0.034, 0.052], [0, 0.062]], red, 8); // prettier-ignore
    b.tin(x, 0.086, (n - 1) * 0.012, 0.03, 0.004, 0.014, { hex: 0x4f8a3c }, { sides: 5 });
  }
}

/** A half dozen, and every one of them has been to a better school. */
function eggs(b: PlaceBuilder): void {
  b.box(0, 0, 0, 0.27, 0.05, 0.18, { hex: 0x7d8b86 });
  for (let i = 0; i < 6; i += 1) {
    const [x, z] = [((i % 3) - 1) * 0.082, i < 3 ? -0.042 : 0.042];
    const shell = [0xe9c9a4, 0xf3e6cf, 0xd8a97c, 0xbfd4cf, 0xf0dcc0, 0xe2b98e][i] ?? 0xf3e6cf;
    ball(b, x, 0.064, z, [0.032, 0.042, 0.032], { hex: shell }, 8, 5);
  }
}

function olive(b: PlaceBuilder): void {
  lathe(b, 0, 0, 0, [[0.05, 0], [0.105, 0.014], [0.108, 0.02], [0, 0.012]], { hex: 0xfbf8ef }, 12); // prettier-ignore
  ball(b, 0, 0.034, 0, [0.026, 0.021, 0.021], { hex: 0x7f9440 }, 8, 5);
  b.box(0.026, 0.028, 0, 0.004, 0.012, 0.012, { hex: 0xb8322a });
  strut(b, [-0.02, 0.05, 0.01], [0.05, 0.09, -0.02], 0.005, { hex: 0xd2b27a }, 3);
}

/** Cut from corner to corner, and the other half is not mentioned. */
function sandwich(b: PlaceBuilder): void {
  b.box(0, 0, 0, 0.24, 0.012, 0.17, { hex: 0xf4efe2 });
  const slice = (y: number, high: number, hex: number, grow = 1): void => {
    const [p, q, r]: readonly [Point, Point, Point] = [[-0.09 * grow, y, 0.05 * grow], [0.09 * grow, y, 0.05 * grow], [0, y, -0.065 * grow]]; // prettier-ignore
    const lift = ([x, , z]: Point): Point => [x, y + high, z];
    for (const [from, to] of [[p, q], [q, r], [r, p]] as const) b.quad(from, to, lift(to), lift(from), { hex }); // prettier-ignore
    b.triangle(lift(p), lift(q), lift(r), { hex: toned(hex, 1.05) });
  };
  slice(0.012, 0.026, 0xd9a868);
  slice(0.038, 0.01, 0x7fae4a, 1.09);
  slice(0.048, 0.014, 0xd98a7a, 1.03);
  slice(0.062, 0.009, 0xf0c85a, 1.07);
  slice(0.071, 0.028, 0xcf9a58);
  strut(b, [0, 0.09, -0.005], [0, 0.17, -0.005], 0.007, { hex: 0xd2b27a }, 3);
  ball(b, 0, 0.165, -0.005, [0.013, 0.013, 0.013], { hex: 0x6f8f3a }, 6, 4);
}

/** A wedge with a rind, a bell of glass being more than anybody could pay for. */
function cheese(b: PlaceBuilder): void {
  b.box(0, 0, 0, 0.27, 0.018, 0.2, { hex: 0x9a6a3a });
  const [a, c, d]: readonly [Point, Point, Point] = [[-0.11, 0.018, 0.02], [0.09, 0.018, 0.085], [0.09, 0.018, -0.07]]; // prettier-ignore
  const up = ([x, y, z]: Point): Point => [x, y + 0.095, z];
  b.quad(a, c, up(c), up(a), { hex: 0xf2d27a });
  b.quad(c, d, up(d), up(c), { hex: 0xb5733a });
  b.quad(d, a, up(a), up(d), { hex: 0xe9c566 });
  b.triangle(up(a), up(c), up(d), { hex: 0xf7de92 });
  for (const [x, y, r] of [[0, 0.06, 0.013], [0.045, 0.085, 0.016], [0.055, 0.04, 0.01], [-0.045, 0.08, 0.008]] as const) {
    const z = 0.055 + x * 0.32;
    b.quad([x - r, y - r, z + 0.002], [x + r, y - r, z + r * 0.65 + 0.002], [x + r, y + r, z + r * 0.65 + 0.002], [x - r, y + r, z + 0.002], { hex: 0xd0a040 });
  } // prettier-ignore
}

function juice(b: PlaceBuilder): void {
  lathe(b, 0, 0, 0, [[0.042, 0], [0.044, 0.02], [0.044, 0.13], [0.02, 0.17], [0.02, 0.19]], (ring) => ({ hex: ring > 2 ? 0xeef4ea : 0x6fa83c }), 10); // prettier-ignore
  b.tin(0, 0.185, 0, 0.024, 0.024, 0.026, { hex: 0xf6f2e6 }, { sides: 10 });
  b.tin(0, 0.05, 0, 0.0455, 0.0455, 0.055, { hex: 0xfffaf0 }, { sides: 10, top: null });
}

/** A carton with a gable, and the one oat on it. */
function oatMilk(b: PlaceBuilder): void {
  const [w, high, ridge] = [0.09, 0.2, 0.255];
  const [h, white, blue] = [w / 2, { hex: 0xf4f0e4 }, { hex: 0x7ea6c4 }];
  b.box(0, 0, 0, w, high, w, white);
  b.box(0, 0, 0, w + 0.002, 0.055, w + 0.002, blue);
  b.quad([-h, high, h], [h, high, h], [h, ridge, 0], [-h, ridge, 0], blue);
  b.quad([h, high, -h], [-h, high, -h], [-h, ridge, 0], [h, ridge, 0], blue);
  b.triangle([h, high, h], [h, high, -h], [h, ridge, 0], white);
  b.triangle([-h, high, -h], [-h, high, h], [-h, ridge, 0], white);
  b.box(0, ridge - 0.004, 0, w, 0.028, 0.008, white);
  ball(b, 0, 0.125, h, [0.012, 0.026, 0.006], { hex: 0xc99a4e }, 6, 4);
}

/** One cube. It is from round here. */
function ice(b: PlaceBuilder): void {
  b.box(0, 0, 0, 0.15, 0.02, 0.15, { hex: 0xdfe8ea });
  b.at(0, 0.02, 0, 0.5, () => {
    b.box(0, 0, 0, 0.088, 0.086, 0.088, { hex: 0xbfe2ee, glow: 0.95 }, { hex: 0xe4f6fb, glow: 1 });
    b.box(-0.014, 0.0862, 0.01, 0.034, 0.002, 0.02, { hex: 0xffffff, glow: 1.1 });
  });
}

function wine(b: PlaceBuilder): void {
  const glass = 0x26382b;
  lathe(b, 0, 0, 0, [[0.038, 0], [0.04, 0.02], [0.04, 0.18], [0.015, 0.235], [0.015, 0.3]], (_, side) => ({ hex: side % 4 === 0 ? 0x4d6b50 : glass }), 10); // prettier-ignore
  b.tin(0, 0.262, 0, 0.0175, 0.0175, 0.044, { hex: 0x8f2430 }, { sides: 8 });
  b.tin(0, 0.06, 0, 0.0415, 0.0415, 0.085, { hex: 0xf3ead2 }, { sides: 10, top: null });
  b.box(0, 0.085, 0.041, 0.03, 0.03, 0.002, { hex: 0x3f6f9c });
}

const SHAPES: Readonly<Record<WareId, (b: PlaceBuilder) => void>> = Object.freeze({
  tomato,
  avocado,
  strawberries,
  eggs,
  olive,
  sandwich,
  cheese,
  juice,
  oatMilk,
  ice,
  wine,
  sourdough: (b) => {
    boule(b, 0, 0, 0, 0.15, 2);
  },
});

export function drawWare(b: PlaceBuilder, ware: WareId): void {
  SHAPES[ware](b);
}

/** A basket of woven slats, its handle over it, with whatever has been put in it. */
export function drawBasket(b: PlaceBuilder, wares: readonly WareId[]): void {
  const [w, d, high] = [0.36, 0.25, 0.17];
  for (let row = 0; row < 3; row += 1) {
    const [y, grow] = [row * 0.056, 1 + row * 0.05];
    const paint = { hex: row % 2 === 0 ? 0xc79352 : 0xa9763c };
    for (const side of [-1, 1]) {
      b.box(0, y, side * (d / 2) * grow, w * grow, 0.05, 0.012, paint);
      b.box(side * (w / 2) * grow, y, 0, 0.012, 0.05, d * grow, paint);
    }
  }
  b.box(0, 0, 0, w - 0.02, 0.012, d - 0.02, { hex: 0x8a5a30 });
  const hoop = (t: number): Point => {
    const turn = Math.PI * t;
    return [Math.cos(turn) * (w / 2) * 1.08, high + Math.sin(turn) * 0.2, 0];
  };
  for (let i = 0; i < 6; i += 1) {
    strut(b, hoop(i / 6), hoop((i + 1) / 6), 0.018, { hex: 0x8a5a30 });
  }
  wares.forEach((ware, i) => {
    const [x, z] = [((i % 4) - 1.5) * 0.085, i % 2 === 0 ? -0.05 : 0.05];
    b.at(x, 0.05 + Math.floor(i / 4) * 0.055, z, i * 1.3, () => {
      drawWare(b, ware);
    });
  });
}
