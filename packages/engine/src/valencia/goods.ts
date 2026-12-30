/**
 * What lies in the windows of Valencia Street, in the round. Only the shops the player stands
 * near have any of it: from further off the picture behind the window says the same.
 *
 * Every trade gets a span of window floor, its middle at nought and its back at `z` 0.04, and
 * {@link OUT_M} of depth to lay things out in.
 */

import { FLAVOURS } from '../places/eateries/flavours.js';
import { dice } from '../places/sheet.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { ball, lathe, strut } from '../sights/shapes.js';

import { boardUv, coverUv, posterUv, recordUv, SPINES_UV } from './page.js';
import { OUT_M, paint, picture, planOf, shaded, SILL_M } from './shopfront.js';
import type { Goods, Shop } from './shops.js';

type Dress = (b: PlaceBuilder, w: number, roll: () => number) => void;

const WOOD = 0x9a6b42;
const pickOf = <T>(roll: () => number, from: readonly T[], spare: T): T =>
  from[Math.floor(roll() * from.length)] ?? spare;
/** `n` places spread over a width. */
const spread = (
  w: number,
  apart: number,
  put: (x: number, n: number) => void,
  edge = 0.1,
): void => {
  const count = Math.max(1, Math.floor((w - 2 * edge) / apart));
  for (let n = 0; n < count; n += 1) put(-w / 2 + edge + ((w - 2 * edge) * (n + 0.5)) / count, n);
};
const shelf = (b: PlaceBuilder, w: number, y: number, z: number, deep = 0.2, hex = WOOD): void => {
  b.box(0, y - 0.03, z, w - 0.1, 0.03, deep, paint(hex));
};
/** Something flat leaning back a little. */
function leaning(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  face: Paint,
): void {
  const back = h * 0.2;
  b.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z - back], [x - w / 2, y + h, z - back], face); // prettier-ignore
  const edge = paint(0xe9e2d2);
  b.quad([x + w / 2, y, z], [x + w / 2, y, z - 0.03], [x + w / 2, y + h, z - back - 0.03], [x + w / 2, y + h, z - back], edge); // prettier-ignore
}

const books: Dress = (b, w, roll) => {
  shelf(b, w, 0.02, 0.27, 0.42);
  shelf(b, w, 1.24, 0.16, 0.24);
  spread(w, 0.27, (x, n) => {
    leaning(b, x, 0.02, 0.4, 0.2, 0.28, picture(coverUv(n * 3 + Math.floor(roll() * 5))));
    leaning(b, x + 0.05, 0.02, 0.2, 0.18, 0.44, picture(coverUv(n * 5 + 2)));
    leaning(b, x, 1.24, 0.24, 0.2, 0.28, picture(coverUv(n * 7 + 9)));
  });
  spread(w, 0.9, (x, n) => {
    if (n % 2 === 0) b.panel(x, 0.72, 0.1, 0.8, 0.2, picture(SPINES_UV));
    for (let k = 0; k < 4; k += 1) b.box(x + 0.3, 0.72 + k * 0.045, 0.2, 0.2 - k * 0.012, 0.042, 0.15, paint([0xb8412f, 0x1f5f74, 0xe9b63c, 0x2f6b4a][k] ?? WOOD)); // prettier-ignore
  });
  shelf(b, w, 0.72, 0.16, 0.24);
};
const records: Dress = (b, w) => {
  spread(w, 0.52, (x, n) => {
    b.box(x, 0, 0.3, 0.44, 0.26, 0.34, paint(WOOD));
    for (let k = 0; k < 4; k += 1) leaning(b, x, 0.06, 0.42 - k * 0.08, 0.36, 0.36 + k * 0.03, picture(recordUv(n * 3 + k))); // prettier-ignore
  });
  for (const y of [0.78, 1.26]) {
    shelf(b, w, y, 0.1, 0.1);
    spread(w, 0.44, (x, n) => { b.panel(x, y, 0.1, 0.36, 0.36, picture(recordUv(n + (y > 1 ? 4 : 0)))); }); // prettier-ignore
  }
};
/** A pot with something growing out of it. */
export function pot(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  size: number,
  clay: number,
  green: number,
  kind: number,
): void {
  b.tin(x, y, z, size * 0.32, size * 0.44, size * 0.6, paint(clay), {
    sides: 7,
    top: paint(0x4a3527),
  });
  const top = y + size * 0.58;
  const count = kind === 1 ? 5 : 8;
  for (let n = 0; n < count; n += 1) {
    const turn = (n / count) * Math.PI * 2 + size * 7;
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    const [long, up] = kind === 0 ? [size * 0.8, size * 0.9] : kind === 1 ? [size * 0.4, size * 1.7] : [size * 1.1, size * 0.35]; // prettier-ignore
    const half = size * (kind === 1 ? 0.13 : 0.2);
    const foot: Point = [x, top, z];
    const tip: Point = [x + s * long, top + up * (n % 2 === 0 ? 1 : 0.72), z + c * long * 0.7];
    const bow = kind === 2 ? 0.75 : 0.5;
    const mid = (side: number): Point => [
      x + s * long * bow + c * half * side,
      top + up * (kind === 2 ? 1.3 : 0.62),
      z + (c * long * bow - s * half * side) * 0.7,
    ];
    const hex = paint(shaded(green, 0.82 + (n % 3) * 0.16));
    b.triangle(foot, mid(1), tip, hex);
    b.triangle(foot, tip, mid(-1), hex);
    b.triangle(foot, tip, mid(1), hex);
    b.triangle(foot, mid(-1), tip, hex);
  }
}
const GREENS: readonly number[] = Object.freeze([0x3f7d4b, 0x5b9a50, 0x2f6b4a, 0x86ad58]);
const CLAYS: readonly number[] = Object.freeze([0xc8693f, 0xefe6d3, 0x2f6f6a, 0xe0b13c, 0xd99a8a]);
const plants: Dress = (b, w, roll) => {
  spread(w, 0.42, (x, n) => {
    pot(b, x, 0, 0.3, 0.26 + roll() * 0.16, pickOf(roll, CLAYS, 0xc8693f), pickOf(roll, GREENS, 0x3f7d4b), n % 3); // prettier-ignore
  });
  shelf(b, w, 0.98, 0.14, 0.2);
  spread(w, 0.46, (x, n) => {
    pot(b, x, 0.98, 0.15, 0.17 + roll() * 0.07, pickOf(roll, CLAYS, 0xefe6d3), pickOf(roll, GREENS, 0x5b9a50), (n + 2) % 3); // prettier-ignore
  });
  spread(w, 1.1, (x) => {
    strut(b, [x, 2.35, 0.26], [x, 1.84, 0.26], 0.012, paint(0xe9dcc0));
    pot(b, x, 1.66, 0.26, 0.24, pickOf(roll, CLAYS, 0xefe6d3), 0x5b9a50, 2);
  });
};
export function loaf(b: PlaceBuilder, x: number, y: number, z: number, r: number, long = 1): void {
  ball(b, x, y + r * 0.62, z, [r * long, r * 0.68, r], paint(0xb9742f), 8, 5);
  const cut = paint(0xe9c68a);
  for (const k of [-0.35, 0.1, 0.55]) {
    b.box(x + k * r * long, y + r * 1.18, z, r * 0.12, r * 0.08, r * 0.9, cut);
  }
}
const cakeStand = (b: PlaceBuilder, x: number, z: number, high: number): number => {
  b.tin(x, 0, z, 0.09, 0.03, high, paint(0xf4efe4), { sides: 8, top: null });
  b.tin(x, high, z, 0.19, 0.19, 0.02, paint(0xffffff), { sides: 10 });
  return high + 0.02;
};
const bread: Dress = (b, w, roll) => {
  spread(w, 0.62, (x, n) => {
    if (n % 2 === 0) {
      b.box(x, 0, 0.28, 0.52, 0.16, 0.34, paint(0xb98a56));
      for (let k = 0; k < 4; k += 1) loaf(b, x - 0.16 + (k % 2) * 0.3, 0.12 + Math.floor(k / 2) * 0.1, 0.2 + (k % 2) * 0.1, 0.12, 1.25); // prettier-ignore
      return;
    }
    const y = cakeStand(b, x, 0.28, 0.2 + roll() * 0.16);
    for (let k = 0; k < 7; k += 1) {
      const turn = (k / 6) * Math.PI * 2;
      const r = k === 6 ? 0 : 0.115;
      ball(b, x + Math.sin(turn) * r, y + (k === 6 ? 0.08 : 0.035), 0.28 + Math.cos(turn) * r, [0.06, 0.042, 0.05], paint(k % 2 === 0 ? 0xd08c3e : 0xc27a33), 6, 4); // prettier-ignore
    }
  });
  shelf(b, w, 1.12, 0.14, 0.2);
  spread(w, 0.34, (x) => { loaf(b, x, 1.12, 0.15, 0.11, 1.3); }); // prettier-ignore
};
const chocolate: Dress = (b, w, roll) => {
  const wraps = [0xf0d9a0, 0xb8412f, 0x2f6b6a, 0xe8845a, 0x3a4c8c, 0xefe6cf, 0x7a3b5e];
  spread(w, 0.44, (x, n) => {
    b.box(x, 0, 0.26, 0.36, 0.08 + (n % 2) * 0.12, 0.3, paint(0x6b4327));
    const y = 0.08 + (n % 2) * 0.12;
    for (let k = 0; k < 5; k += 1) b.box(x - 0.14 + k * 0.07, y, 0.26, 0.055, 0.2 + (k % 2) * 0.03, 0.16, paint(pickOf(roll, wraps, 0xf0d9a0)), paint(pickOf(roll, wraps, 0xb8412f))); // prettier-ignore
  });
  shelf(b, w, 0.92, 0.14, 0.2, 0x5b3a26);
  spread(w, 0.4, (x, n) => {
    const y = 0.92;
    b.box(x, y, 0.15, 0.24, 0.05, 0.15, paint(0x3d2417));
    for (let k = 0; k < 6; k += 1) b.box(x - 0.08 + (k % 3) * 0.08, y + 0.05, 0.11 + Math.floor(k / 3) * 0.08, 0.06, 0.03, 0.055, paint((k + n) % 3 === 0 ? 0xe8d3b0 : 0x5b3320)); // prettier-ignore
  });
};
const figure = (b: PlaceBuilder, x: number, cloth: number, second: number, tall: number): void => {
  const skin = paint(0xe6ddd0);
  b.tin(x, 0, 0.27, 0.16, 0.15, 0.02, paint(0x4b5054), { sides: 8 });
  strut(b, [x, 0.02, 0.27], [x, 0.7, 0.27], 0.03, paint(0x4b5054));
  const skirt = tall > 1.55;
  lathe(
    b,
    x,
    0,
    0.27,
    [
      [skirt ? 0.27 : 0.17, skirt ? 0.5 : 0.72],
      [0.14, 0.98],
    ],
    paint(second),
    9,
  );
  lathe(
    b,
    x,
    0,
    0.27,
    [
      [0.145, 0.96],
      [0.165, 1.2],
      [0.19, 1.36],
      [0.05, 1.46],
    ],
    paint(cloth),
    9,
  );
  lathe(
    b,
    x,
    0,
    0.27,
    [
      [0.04, 1.44],
      [0.035, 1.52],
    ],
    skin,
    6,
  );
  ball(b, x, 1.62, 0.27, [0.075, 0.11, 0.085], skin, 7, 5);
  for (const side of [-1, 1]) {
    strut(b, [x + side * 0.18, 1.33, 0.27], [x + side * 0.25, 1.05, 0.3], 0.08, paint(cloth));
    strut(b, [x + side * 0.25, 1.06, 0.3], [x + side * 0.22, 0.82, 0.34], 0.05, skin);
  }
};
const CLOTHS: readonly number[] = Object.freeze([0xb8412f, 0x2f6f6a, 0xe0b13c, 0x37508c, 0x7a3b5e, 0xefe6d3, 0xd9713a, 0x33383d]); // prettier-ignore
const clothes: Dress = (b, w, roll) => {
  spread(w, 0.86, (x, n) => { figure(b, x, pickOf(roll, CLOTHS, 0xb8412f), pickOf(roll, CLOTHS, 0x33383d), n % 2 === 0 ? 1.6 : 1.5); }); // prettier-ignore
  spread(w, 0.86, (x) => {
    for (let k = 0; k < 4; k += 1) b.box(x + 0.42, k * 0.055, 0.3, 0.28, 0.05, 0.22, paint(pickOf(roll, CLOTHS, 0xe0b13c))); // prettier-ignore
  }, 0.3); // prettier-ignore
};
export function shoe(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  hex: number,
  turn = 0.6,
): void {
  b.at(x, y, z, turn, () => {
    b.box(0, 0, 0, 0.27, 0.03, 0.1, paint(0xf6f4ee));
    b.box(-0.07, 0.03, 0, 0.13, 0.1, 0.09, paint(hex));
    b.quad([0, 0.03, 0.045], [0.13, 0.03, 0.045], [0.12, 0.05, 0.03], [0, 0.12, 0.045], paint(hex));
    b.quad([0, 0.12, 0.045], [0.12, 0.05, 0.03], [0.12, 0.05, -0.03], [0, 0.12, -0.045], paint(shaded(hex, 1.15))); // prettier-ignore
    b.quad([0.13, 0.03, -0.045], [0, 0.03, -0.045], [0, 0.12, -0.045], [0.12, 0.05, -0.03], paint(hex)); // prettier-ignore
    b.box(-0.02, 0.08, 0, 0.06, 0.012, 0.094, paint(0xffffff));
  });
}
const shoes: Dress = (b, w, roll) => {
  for (const [y, z] of [
    [0.02, 0.36],
    [0.42, 0.22],
    [0.82, 0.14],
    [1.22, 0.12],
  ] as const) {
    // prettier-ignore
    shelf(b, w, y, z, 0.18, 0xf2f0ea);
    spread(w, 0.4, (x) => { shoe(b, x, y, z, pickOf(roll, CLOTHS, 0xb8412f)); }); // prettier-ignore
  }
};
const bags: Dress = (b, w, roll) => {
  const hues = [0xf0563f, 0xf6c445, 0x3f8fd0, 0x57b28a, 0xf29bb4, 0x2a2a2a, 0xe6dcc5, 0x7d63b8];
  for (const y of [0, 0.62, 1.2]) {
    if (y > 0) shelf(b, w, y, 0.18, 0.24, 0xe9e6de);
    spread(w, 0.4, (x) => {
      const hex = pickOf(roll, hues, 0xf0563f);
      const h = 0.24 + roll() * 0.06;
      b.box(x, y, 0.2, 0.28, h, 0.12, paint(hex), paint(shaded(hex, 1.06)));
      for (const side of [-1, 1]) strut(b, [x + side * 0.07, y + h, 0.25], [x + side * 0.03, y + h + 0.13, 0.25], 0.022, paint(shaded(hex, 0.8))); // prettier-ignore
      b.box(x, y + h + 0.12, 0.25, 0.08, 0.02, 0.022, paint(shaded(hex, 0.8)));
    });
  }
};
const coffee: Dress = (b, w, roll) => {
  spread(w, 0.5, (x, n) => {
    if (n % 3 === 1) {
      pot(b, x, 0, 0.26, 0.26, 0xefe6d3, 0x5b9a50, 0);
      return;
    }
    // Bags of beans, and a kettle with a long neck.
    for (let k = 0; k < 3; k += 1) {
      const hex = pickOf(roll, [0xf3ece0, 0x23262a, 0xc6352e, 0x2f6b6a, 0xe2b34a], 0xf3ece0);
      b.box(x - 0.14 + k * 0.14, 0, 0.2 + (k % 2) * 0.12, 0.12, 0.24, 0.08, paint(hex));
      b.box(x - 0.14 + k * 0.14, 0.08, 0.245 + (k % 2) * 0.12, 0.08, 0.08, 0.004, paint(0xffffff));
    }
  });
  shelf(b, w, 0.95, 0.15, 0.22);
  spread(w, 0.42, (x, n) => {
    if (n % 2 === 0) {
      b.tin(x, 0.95, 0.16, 0.075, 0.06, 0.13, paint(0x24272b), { sides: 9 });
      strut(b, [x + 0.06, 0.98, 0.16], [x + 0.16, 1.08, 0.16], 0.014, paint(0x24272b));
      strut(b, [x - 0.06, 1.05, 0.16], [x - 0.13, 1.0, 0.16], 0.02, paint(WOOD));
      ball(b, x, 1.095, 0.16, [0.015, 0.015, 0.015], paint(WOOD), 5, 3);
    } else {
      for (let k = 0; k < 3; k += 1) b.tin(x - 0.1 + k * 0.1, 0.95, 0.16, 0.03, 0.042, 0.075, paint([0xf6f1e6, 0xe06a3a, 0x8fb0a4][k] ?? 0xffffff), { sides: 8, top: paint(0x4a2c1c) }); // prettier-ignore
    }
  });
};
const curios: Dress = (b, w, roll) => {
  spread(w, 0.56, (x, n) => {
    if (n % 3 === 0) {
      // Under a bell of glass there is only its foot and what it keeps.
      b.tin(x, 0, 0.28, 0.17, 0.17, 0.05, paint(0x4a2c1c), { sides: 10 });
      pot(b, x, 0.03, 0.28, 0.2, 0x7a8f6a, 0x5b9a50, 2);
      for (let k = 0; k < 6; k += 1) {
        const [s, c] = [Math.sin(k), Math.cos(k)];
        strut(b, [x + s * 0.16, 0.05, 0.28 + c * 0.16], [x + s * 0.03, 0.5, 0.28 + c * 0.03], 0.007, paint(0xe9f3ee)); // prettier-ignore
      }
    } else if (n % 3 === 1) {
      // A skull that was a deer's.
      const bone = paint(0xefe6cf);
      ball(b, x, 0.3, 0.26, [0.085, 0.1, 0.09], bone, 7, 5);
      b.box(x, 0.12, 0.33, 0.08, 0.13, 0.08, bone);
      for (const side of [-1, 1]) {
        b.box(x + side * 0.045, 0.28, 0.345, 0.035, 0.035, 0.01, paint(0x2a211a));
        strut(b, [x + side * 0.05, 0.38, 0.26], [x + side * 0.22, 0.62, 0.2], 0.025, bone);
        strut(b, [x + side * 0.22, 0.62, 0.2], [x + side * 0.16, 0.86, 0.26], 0.02, bone);
        strut(b, [x + side * 0.18, 0.56, 0.21], [x + side * 0.32, 0.7, 0.28], 0.018, bone);
      }
    } else {
      for (let k = 0; k < 3; k += 1) b.tin(x - 0.12 + k * 0.12, 0, 0.26, 0.045, 0.045, 0.14 + roll() * 0.16, paint(pickOf(roll, [0x8fb7ae, 0xd8c79a, 0xa9c3c0, 0xc78f4a], 0x8fb7ae)), { sides: 7 }); // prettier-ignore
    }
  });
  // Moths, pinned in their frames.
  spread(w, 0.5, (x, n) => {
    const y = 1.1 + (n % 2) * 0.36;
    b.box(x, y, 0.1, 0.36, 0.3, 0.03, paint(0x3a2a1c));
    b.panel(x, y + 0.03, 0.118, 0.3, 0.24, paint(0xf3ecd8));
    const wing = paint([0x4a8fc0, 0xd98a3a, 0x7fae5c, 0x9a4a6a][n % 4] ?? 0x4a8fc0);
    for (const side of [-1, 1]) {
      const at = (a: number, up: number): Point => [x + side * a, y + up, 0.13];
      const tri = (p: Point, q: Point, r: Point): void => { if (side > 0) b.triangle(p, q, r, wing); else b.triangle(p, r, q, wing); }; // prettier-ignore
      tri(at(0.01, 0.14), at(0.13, 0.15), at(0.12, 0.24));
      tri(at(0.01, 0.14), at(0.08, 0.05), at(0.11, 0.14));
    }
    b.panel(x, y + 0.08, 0.132, 0.015, 0.13, paint(0x2a211a));
  });
};
const pirate: Dress = (b, w, roll) => {
  spread(w, 0.78, (x, n) => {
    if (n % 2 === 0) {
      // A chest with its lid up, and everybody's gold.
      b.box(x, 0, 0.26, 0.5, 0.24, 0.3, paint(0x6b3f22));
      for (const side of [-1, 0, 1]) b.box(x + side * 0.2, 0, 0.262, 0.03, 0.25, 0.31, paint(0xc7993f)); // prettier-ignore
      b.quad([x - 0.25, 0.24, 0.11], [x + 0.25, 0.24, 0.11], [x + 0.25, 0.48, 0.06], [x - 0.25, 0.48, 0.06], paint(0x8a5530)); // prettier-ignore
      for (let k = 0; k < 14; k += 1) b.tin(x - 0.2 + roll() * 0.4, 0.23 + roll() * 0.05, 0.16 + roll() * 0.2, 0.035, 0.035, 0.012, paint(0xf0c445), { sides: 6 }); // prettier-ignore
    } else {
      lathe(b, x, 0, 0.27, [[0.14, 0], [0.18, 0.2], [0.18, 0.32], [0.14, 0.5], [0, 0.5]], paint(0x8a5a34), 10); // prettier-ignore
      for (const y of [0.1, 0.38]) lathe(b, x, y, 0.27, [[0.172, 0], [0.182, 0.04]], paint(0x3a3b40), 10); // prettier-ignore
      strut(b, [x - 0.13, 0.52, 0.3], [x + 0.03, 0.56, 0.3], 0.05, paint(0xc7993f));
      strut(b, [x + 0.03, 0.56, 0.3], [x + 0.18, 0.6, 0.3], 0.07, paint(0x6b3f22));
    }
  });
  shelf(b, w, 1.02, 0.14, 0.2, 0x4a2f22);
  // Jars of what a pirate runs out of, and a hook or two.
  spread(w, 0.2, (x, n) => {
    const hex = [0x3f8f7a, 0xd9713a, 0xefe6cf, 0x7a3b5e, 0xe9b63c][n % 5] ?? 0xefe6cf;
    b.tin(x, 1.02, 0.15, 0.06, 0.06, 0.15, paint(hex), { sides: 7 });
    b.tin(x, 1.17, 0.15, 0.05, 0.05, 0.03, paint(0xc7993f), { sides: 7 });
  });
  spread(w, 1.4, (x) => {
    // A ship's wheel on the back wall.
    const at = (turn: number, r: number): Point => [x + Math.sin(turn) * r, 1.8, 0.1 + 0 * r];
    const rim = (turn: number, r: number): Point => [x + Math.sin(turn) * r, 1.8 + Math.cos(turn) * r, 0.1]; // prettier-ignore
    for (let k = 0; k < 8; k += 1) {
      const turn = (k * Math.PI) / 4;
      strut(b, rim(turn, 0.2), rim(turn + Math.PI / 4, 0.2), 0.035, paint(0x8a5530));
      strut(b, at(0, 0), rim(turn, 0.28), 0.022, paint(0xc7993f));
    }
  });
};
const cards: Dress = (b, w, roll) => {
  for (const [y, z] of [
    [0, 0.38],
    [0.36, 0.26],
    [0.72, 0.18],
    [1.08, 0.12],
  ] as const) {
    // prettier-ignore
    shelf(b, w, y, z, 0.12, 0xfaf0d8);
    spread(w, 0.2, (x, n) => { leaning(b, x, y, z + 0.03, 0.15, 0.2, picture(coverUv(n * 3 + Math.floor(roll() * 9)), 0xfff4ea)); }); // prettier-ignore
  }
  spread(w, 0.7, (x, n) => {
    ball(b, x, 1.75 + (n % 2) * 0.2, 0.26, [0.13, 0.14, 0.13], paint([0xf0a3b0, 0xf6d36b, 0x9ed6c8][n % 3] ?? 0xf0a3b0), 8, 6); // prettier-ignore
    strut(b, [x, 1.88 + (n % 2) * 0.2, 0.26], [x, 2.36, 0.26], 0.008, paint(0xffffff));
  });
};
const zines: Dress = (b, w, roll) => {
  for (const [n, y] of [0.5, 0.95, 1.4].entries()) {
    strut(b, [-w / 2, y + 0.3, 0.2], [w / 2, y + 0.3, 0.2], 0.012, paint(0x2b2b30));
    spread(w, 0.28, (x, k) => {
      const uv = (k + n) % 3 === 0 ? posterUv(k + n) : coverUv(k * 5 + n * 3);
      const tip = (roll() - 0.5) * 0.04;
      b.quad([x - 0.1 + tip, y, 0.22], [x + 0.1 + tip, y, 0.22], [x + 0.1, y + 0.29, 0.2], [x - 0.1, y + 0.29, 0.2], picture(uv)); // prettier-ignore
      b.box(x, y + 0.27, 0.215, 0.018, 0.05, 0.02, paint(0xf0c445));
    });
  }
  spread(w, 0.36, (x, k) => {
    b.tin(x, 0, 0.32, 0.05, 0.055, 0.12, paint([0xf0563f, 0x2f6f6a, 0xf0c445][k % 3] ?? 0x2f6f6a), { sides: 8, top: paint(0x2a2622) }); // prettier-ignore
    for (let q = 0; q < 4; q += 1) strut(b, [x, 0.08, 0.32], [x + (q - 1.5) * 0.04, 0.27, 0.32 + (q % 2) * 0.03], 0.012, paint(pickOf(roll, CLOTHS, 0xe0b13c))); // prettier-ignore
  });
};
/** A bicycle from the side, its wheels on `y`. */
export function bicycle(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  hex: number,
  size = 1,
): void {
  const at = (a: number, up: number, out = 0): Point => [x + a * size, y + up * size, z + out];
  const tyre = paint(0x26272a);
  const frame = paint(hex);
  for (const side of [-1, 1]) {
    const c = side * 0.5;
    for (let n = 0; n < 12; n += 1) {
      const [p, q] = [(n * Math.PI) / 6, ((n + 1) * Math.PI) / 6];
      strut(b, at(c + Math.sin(p) * 0.31, 0.33 + Math.cos(p) * 0.31), at(c + Math.sin(q) * 0.31, 0.33 + Math.cos(q) * 0.31), 0.035, tyre); // prettier-ignore
      if (n % 2 === 0 && n < 6) strut(b, at(c + Math.sin(p) * 0.3, 0.33 + Math.cos(p) * 0.3), at(c - Math.sin(p) * 0.3, 0.33 - Math.cos(p) * 0.3), 0.008, paint(0xc9ccd0)); // prettier-ignore
    }
  }
  const [rear, crank, seat, head, front] = [at(-0.5, 0.33), at(-0.08, 0.3), at(-0.22, 0.8), at(0.34, 0.78), at(0.5, 0.33)]; // prettier-ignore
  for (const [p, q] of [[rear, crank], [rear, seat], [crank, seat], [seat, head], [crank, head], [head, front]] as const) strut(b, p, q, 0.034, frame); // prettier-ignore
  strut(b, seat, at(-0.24, 0.93), 0.026, paint(0xc9ccd0));
  b.box(x - 0.24 * size, y + 0.93 * size, z, 0.24 * size, 0.045, 0.1, paint(0x3a2419));
  strut(b, head, at(0.32, 0.95), 0.026, paint(0xc9ccd0));
  strut(b, at(0.32, 0.95, -0.2), at(0.32, 0.95, 0.2), 0.03, paint(0x26272a));
  strut(b, at(-0.08, 0.3, 0.06), at(0.02, 0.18, 0.06), 0.02, paint(0x55585e));
}
const bikes: Dress = (b, w, roll) => {
  spread(w, 1.75, (x) => { bicycle(b, x, 0, 0.27, pickOf(roll, [0xd1432f, 0x2a8f8b, 0xf0c445, 0x37508c, 0xf2efe6], 0xd1432f)); }); // prettier-ignore
  shelf(b, w, 1.36, 0.13, 0.2);
  spread(w, 0.4, (x, n) => {
    // Helmets, bells and bottles.
    if (n % 2 === 0) ball(b, x, 1.42, 0.14, [0.11, 0.1, 0.09], paint(pickOf(roll, CLOTHS, 0xe0b13c)), 8, 5); // prettier-ignore
    else for (const k of [-1, 1]) b.tin(x + k * 0.06, 1.36, 0.14, 0.033, 0.033, 0.18, paint(pickOf(roll, CLOTHS, 0x2f6f6a)), { sides: 7, top: paint(0x222326) }); // prettier-ignore
  });
};
const hardware: Dress = (b, w, roll) => {
  spread(w, 0.3, (x, n) => {
    const hex = pickOf(roll, [0xd1432f, 0xf0c445, 0x1d3f86, 0x3f8f63, 0xe9e6dc], 0xd1432f);
    for (let k = 0; k <= n % 3; k += 1) {
      b.tin(x, k * 0.2, 0.28, 0.1, 0.1, 0.19, paint(0xc9ccd0), { sides: 9, top: paint(shaded(hex, 1.1)) }); // prettier-ignore
      b.tin(x, k * 0.2 + 0.04, 0.28, 0.103, 0.103, 0.11, paint(hex), { sides: 9, top: null });
    }
  });
  b.box(0, 0.86, 0.1, w - 0.2, 0.95, 0.03, paint(0xc2a27a));
  spread(w, 0.26, (x, n) => {
    const [y, iron] = [1.2 + (n % 2) * 0.24, paint(0x8d9297)];
    const hand = paint(pickOf(roll, [0xd1432f, 0xf0c445, WOOD], WOOD));
    if (n % 3 === 0) { b.box(x, y - 0.2, 0.14, 0.03, 0.3, 0.03, hand); b.box(x, y + 0.1, 0.14, 0.15, 0.06, 0.05, iron); } // prettier-ignore
    else if (n % 3 === 1) { strut(b, [x, y - 0.18, 0.14], [x, y + 0.08, 0.14], 0.03, iron); ball(b, x, y + 0.13, 0.14, [0.05, 0.05, 0.02], iron, 7, 4); } // prettier-ignore
    else { b.box(x, y - 0.2, 0.14, 0.035, 0.13, 0.035, hand); strut(b, [x, y - 0.07, 0.14], [x, y + 0.13, 0.14], 0.014, iron); } // prettier-ignore
  });
};
const homeware: Dress = (b, w, roll) => {
  spread(w, 0.62, (x, n) => {
    if (n % 2 === 0) {
      lathe(b, x, 0, 0.27, [[0.06, 0], [0.1, 0.1], [0.045, 0.28], [0.02, 0.42]], paint(pickOf(roll, CLAYS, 0xefe6d3)), 9); // prettier-ignore
      lathe(
        b,
        x,
        0.4,
        0.27,
        [
          [0.19, 0],
          [0.11, 0.24],
        ],
        paint(0xfbf0d4),
        10,
      );
    } else {
      for (let k = 0; k < 3; k += 1) ball(b, x, 0.08 + k * 0.13, 0.25, [0.22 - k * 0.02, 0.075, 0.15], paint(pickOf(roll, [0xd98a6e, 0x8fb0a4, 0xe0b13c, 0xf4ecdc, 0x5f7f94], 0xd98a6e)), 8, 5); // prettier-ignore
    }
  });
  shelf(b, w, 1.02, 0.14, 0.2);
  spread(w, 0.3, (x) => {
    const h = 0.12 + roll() * 0.14;
    lathe(b, x, 1.02, 0.15, [[0.045, 0], [0.075, h * 0.45], [0.03, h * 0.85], [0.045, h]], paint(pickOf(roll, [0x8fb0a4, 0xf8f3e8, 0xd98a6e, 0x5f7f94, 0xc9a35a], 0x8fb0a4)), 8); // prettier-ignore
  });
};
const eyewear: Dress = (b, w, roll) => {
  for (const y of [0.22, 0.68, 1.14, 1.6]) {
    shelf(b, w, y, 0.14, 0.18, 0xf0ede6);
    spread(w, 0.3, (x) => {
      const hex = paint(pickOf(roll, [0x222326, 0xa4552c, 0xe2553d, 0x2f6b6a, 0xc9a35a, 0x37508c], 0x222326)); // prettier-ignore
      for (const side of [-1, 1]) {
        lathe(
          b,
          x + side * 0.055,
          y + 0.02,
          0.2,
          [
            [0.045, 0],
            [0.045, 0.012],
          ],
          hex,
          8,
        );
        for (let k = 0; k < 6; k += 1) {
          const [p, q] = [(k * Math.PI) / 3, ((k + 1) * Math.PI) / 3];
          strut(b, [x + side * 0.055 + Math.sin(p) * 0.043, y + 0.065 + Math.cos(p) * 0.036, 0.19], [x + side * 0.055 + Math.sin(q) * 0.043, y + 0.065 + Math.cos(q) * 0.036, 0.19], 0.012, hex); // prettier-ignore
        }
      }
      b.box(x, y + 0.07, 0.19, 0.03, 0.012, 0.012, hex);
    });
  }
};
const knives: Dress = (b, w, roll) => {
  for (const y of [0.72, 1.3]) {
    b.box(0, y + 0.24, 0.1, w - 0.2, 0.05, 0.03, paint(WOOD));
    spread(w, 0.17, (x) => {
      const long = 0.2 + roll() * 0.16;
      const deep = 0.02 + roll() * 0.024;
      const [y1, z] = [y + 0.3, 0.13];
      b.quad([x - deep, y1 - long * 0.9, z], [x + deep, y1 - long, z], [x + deep, y1, z], [x - deep, y1, z], paint(0xd3d8db)); // prettier-ignore
      b.box(x + deep * 0.2, y1, z, 0.026, 0.12, 0.026, paint(pickOf(roll, [0x2a211a, WOOD, 0x6b3a2a], WOOD))); // prettier-ignore
    });
  }
  spread(w, 0.6, (x, n) => {
    b.box(x, 0, 0.28, 0.5, 0.035, 0.28, paint(shaded(WOOD, 1.15 - (n % 2) * 0.3)));
    b.tin(x, 0.035, 0.28, 0.11, 0.15, 0.08, paint(n % 2 === 0 ? 0xc87a45 : 0x2b2d30), { sides: 10, top: paint(0x3a3b3e) }); // prettier-ignore
    strut(b, [x + 0.14, 0.1, 0.28], [x + 0.34, 0.13, 0.28], 0.025, paint(0x2b2d30));
  });
};
const scent: Dress = (b, w, roll) => {
  for (const [n, [y, z]] of (
    [
      [0, 0.36],
      [0.16, 0.24],
      [0.32, 0.13],
    ] as const
  ).entries()) {
    b.box(0, 0, z, w - 0.16, y + 0.12, 0.13, paint(shaded(0x5a4475, 1 + n * 0.12)));
    spread(w, 0.2, (x) => {
      const hex = pickOf(roll, [0xf0c98a, 0xe9a3ae, 0x9ed6c8, 0xcfe0ee, 0xd8b0e0, 0xf4efe2], 0xf0c98a); // prettier-ignore
      const h = 0.09 + roll() * 0.08;
      if (roll() > 0.5) b.box(x, y + 0.12, z, 0.085, h, 0.05, paint(hex));
      else b.tin(x, y + 0.12, z, 0.05, 0.038, h, paint(hex), { sides: 7 });
      b.tin(x, y + 0.12 + h, z, 0.018, 0.022, 0.045, paint(0xcaa65c), { sides: 6 });
    });
  }
  spread(w, 1, (x) => { pot(b, x, 0.9, 0.12, 0.2, 0xcaa65c, 0xe08aa0, 0); }); // prettier-ignore
  shelf(b, w, 0.9, 0.12, 0.18, 0xcaa65c);
};
const icecream: Dress = (b, w) => {
  const scoops = [0xf7a9b7, 0xfff0c9, 0x8a5a3c, 0xb8dfb0, 0xf6b65c, 0xd9c3ec];
  spread(w, 0.5, (x, n) => {
    lathe(
      b,
      x,
      0,
      0.27,
      [
        [0.02, 0.12],
        [0.11, 0.5],
      ],
      paint(0xd9a45a),
      9,
    );
    strut(b, [x, 0, 0.27], [x, 0.14, 0.27], 0.03, paint(0xffffff));
    b.tin(x, 0, 0.27, 0.09, 0.09, 0.015, paint(0xffffff), { sides: 9 });
    ball(b, x, 0.57, 0.27, [0.125, 0.115, 0.125], paint(scoops[n % 6] ?? 0xf7a9b7), 9, 6);
    if (n % 2 === 0) ball(b, x, 0.73, 0.27, [0.1, 0.095, 0.1], paint(scoops[(n + 2) % 6] ?? 0xfff0c9), 9, 6); // prettier-ignore
    ball(b, x, (n % 2 === 0 ? 0.73 : 0.57) + 0.12, 0.27, [0.025, 0.025, 0.025], paint(0xc8322f), 6, 4); // prettier-ignore
  });
};
/** The big cones of the shop round the corner, in what it really scoops. */
const scoops: Dress = (b, w) => {
  spread(w, 0.44, (x, n) => {
    const [low, high] = [FLAVOURS[(n * 4 + 1) % FLAVOURS.length], FLAVOURS[(n * 5) % FLAVOURS.length]]; // prettier-ignore
    if (low === undefined || high === undefined) return;
    lathe(b, x, 0.02, 0.27, [[0.02, 0.1], [0.105, 0.46]], paint(0xd9a45a), 9); // prettier-ignore
    strut(b, [x, 0, 0.27], [x, 0.12, 0.27], 0.03, paint(0xffffff));
    b.tin(x, 0, 0.27, 0.09, 0.09, 0.015, paint(0xffffff), { sides: 9 });
    ball(b, x, 0.53, 0.27, [0.125, 0.115, 0.125], paint(low.scoop), 9, 6);
    ball(b, x, 0.53, 0.29, [0.127, 0.02, 0.112], paint(low.swirl), 9, 4);
    if (n % 3 !== 1) ball(b, x, 0.7, 0.27, [0.105, 0.1, 0.105], paint(high.scoop), 9, 6);
  });
};
const cats: Dress = (b, w, roll) => {
  const coats = [0x3a3431, 0xd98a3e, 0xe9e2d4, 0x8a8580, 0xb98a5c];
  const cat = (x: number, y: number, z: number, hex: number, isUp: boolean): void => {
    const fur = paint(hex);
    if (isUp)
      lathe(
        b,
        x,
        y,
        z,
        [
          [0.1, 0],
          [0.11, 0.08],
          [0.06, 0.24],
        ],
        fur,
        8,
      );
    else ball(b, x, y + 0.08, z, [0.18, 0.085, 0.11], fur, 9, 5);
    const [hx, hy] = isUp ? [x, y + 0.29] : [x + 0.15, y + 0.13];
    ball(b, hx, hy, z + 0.03, [0.075, 0.068, 0.068], fur, 8, 5);
    for (const side of [-1, 1]) {
      b.triangle([hx + side * 0.065, hy + 0.03, z + 0.05], [hx + side * 0.02, hy + 0.055, z + 0.05], [hx + side * 0.055, hy + 0.12, z + 0.03], fur); // prettier-ignore
      b.triangle([hx + side * 0.02, hy + 0.055, z + 0.05], [hx + side * 0.065, hy + 0.03, z + 0.05], [hx + side * 0.055, hy + 0.12, z + 0.03], fur); // prettier-ignore
      b.box(hx + side * 0.028, hy + 0.005, z + 0.092, 0.014, 0.014, 0.008, paint(0xf0d060));
    }
    strut(b, [x - 0.1, y + 0.05, z], [x - 0.27, y + (isUp ? 0.03 : 0.12), z + 0.05], 0.03, fur);
  };
  spread(w, 0.95, (x, n) => {
    // A tree for them, wound with rope.
    strut(b, [x, 0, 0.24], [x, 0.95, 0.24], 0.09, paint(0xd8c08e));
    b.box(x, 0, 0.25, 0.42, 0.04, 0.32, paint(0xe9a3ae));
    b.box(x + 0.05, 0.95, 0.24, 0.44, 0.05, 0.3, paint(0xe9a3ae));
    cat(x, 1, 0.24, pickOf(roll, coats, 0xd98a3e), n % 2 === 0);
    cat(x + 0.3, 0.02, 0.3, pickOf(roll, coats, 0x3a3431), n % 2 === 1);
  });
};
const table = (b: PlaceBuilder, x: number, cloth: number, dish: (y: number) => void): void => {
  b.tin(x, 0, 0.27, 0.12, 0.03, 0.03, paint(0x2b2a28), { sides: 8 });
  strut(b, [x, 0.02, 0.27], [x, 0.3, 0.27], 0.035, paint(0x2b2a28));
  b.tin(x, 0.3, 0.27, 0.23, 0.23, 0.025, paint(cloth), { sides: 12 });
  dish(0.325);
};
const lampShade = (b: PlaceBuilder, x: number, hex: number): void => {
  strut(b, [x, 2.38, 0.27], [x, 1.86, 0.27], 0.01, paint(0x2b2a28));
  lathe(
    b,
    x,
    1.66,
    0.27,
    [
      [0.17, 0],
      [0.12, 0.1],
      [0.02, 0.2],
    ],
    paint(hex),
    10,
  );
  ball(b, x, 1.68, 0.27, [0.05, 0.05, 0.05], paint(0xfff0c0), 6, 4);
};
/** Paper cut full of holes, on a string. */
const paperFlags = (b: PlaceBuilder, w: number, y: number): void => {
  const hues = [0xe0526e, 0xf0c445, 0x3f8fd0, 0x57b28a, 0xf08a3a];
  spread(w, 0.26, (x, n) => {
    const hex = paint(hues[n % 5] ?? 0xe0526e);
    const sag = Math.cos((x / w) * Math.PI) * 0.1;
    b.quad([x - 0.11, y - 0.2 - sag, 0.36], [x + 0.11, y - 0.2 - sag, 0.36], [x + 0.11, y - sag, 0.36], [x - 0.11, y - sag, 0.36], hex); // prettier-ignore
    for (const k of [-1, 0, 1]) b.panel(x + k * 0.065, y - 0.14 - sag, 0.362, 0.03, 0.05, paint(0x5a2a20)); // prettier-ignore
  });
};
const tacos: Dress = (b, w) => {
  paperFlags(b, w, 2.3);
  spread(w, 0.8, (x, n) => {
    table(b, x, [0xf0c445, 0x3f8fd0, 0xe0526e][n % 3] ?? 0xf0c445, (y) => {
      b.tin(x, y, 0.27, 0.15, 0.16, 0.012, paint(0xfaf5e8), { sides: 10 });
      for (const k of [-1, 0, 1]) {
        const at = x + k * 0.075;
        b.at(at, y + 0.012, 0.27, Math.PI / 2, () => {
          lathe(
            b,
            0,
            0,
            0,
            [
              [0.07, 0],
              [0.05, 0.05],
              [0, 0.07],
            ],
            paint(0xe9bd62),
            6,
          );
        });
        ball(b, at, y + 0.07, 0.27, [0.028, 0.025, 0.06], paint(k === 0 ? 0xc8432f : 0x5b9a50), 6, 4); // prettier-ignore
      }
    });
    lampShade(b, x, [0xd1432f, 0x2a8f8b][n % 2] ?? 0xd1432f);
  });
};
const burritos: Dress = (b, w, roll) => {
  paperFlags(b, w, 2.3);
  spread(w, 0.4, (x, n) => {
    if (n % 2 === 0) {
      b.box(x, 0, 0.28, 0.34, 0.04, 0.24, paint(0xc23b2c));
      for (let k = 0; k < 3; k += 1) {
        strut(b, [x - 0.1 + k * 0.1, 0.09, 0.18], [x - 0.1 + k * 0.1, 0.1, 0.38], 0.08, paint(0xd3d8db)); // prettier-ignore
        ball(b, x - 0.1 + k * 0.1, 0.1, 0.38, [0.042, 0.04, 0.03], paint(0xefdcb0), 7, 4);
      }
    } else {
      for (let k = 0; k < 3; k += 1) {
        const hex = [0xc8322f, 0x5b9a50, 0xe07a2a][(k + n) % 3] ?? 0xc8322f;
        b.tin(x - 0.1 + k * 0.1, 0, 0.26, 0.035, 0.035, 0.16, paint(hex), { sides: 7 });
        b.tin(x - 0.1 + k * 0.1, 0.16, 0.26, 0.02, 0.01, 0.06, paint(0xffffff), { sides: 6 });
      }
    }
  });
  spread(w, 1.3, (x) => { b.panel(x, 0.75, 0.12, 0.5, 0.75, picture(boardUv(0))); }); // prettier-ignore
  spread(w, 0.55, (x) => { ball(b, x + roll() * 0.1, 0.08, 0.13, [0.07, 0.09, 0.07], paint(0x5f8f3a), 7, 5); }); // prettier-ignore
};
const diner: Dress = (b, w) => {
  spread(w, 0.95, (x, n) => {
    table(b, x, 0xf6efe0, (y) => {
      b.tin(x - 0.05, y, 0.29, 0.1, 0.12, 0.014, paint(0xffffff), { sides: 10 });
      ball(b, x - 0.05, y + 0.02, 0.29, [0.075, 0.028, 0.075], paint([0xe09a3a, 0xc8432f][n % 2] ?? 0xe09a3a), 8, 4); // prettier-ignore
      b.tin(x + 0.13, y, 0.24, 0.02, 0.03, 0.09, paint(0xc9dfe4), { sides: 7 });
    });
    b.tin(x + 0.02, 0.325, 0.18, 0.02, 0.015, 0.09, paint(0xfff6df), { sides: 6, top: paint(0xffb84a) }); // prettier-ignore
    lampShade(b, x, 0xc9a35a);
  });
};
const STEEL = 0xc9ced2;
const BRASS = 0xd8a63c;
/** Marigolds on a string between two points, hanging through in the middle. */
function garland(
  b: PlaceBuilder,
  [x0, x1]: readonly [number, number],
  y: number,
  z: number,
  sagM: number,
): void {
  const count = Math.max(4, Math.round((Math.abs(x1 - x0) + sagM) / 0.085));
  for (let n = 0; n <= count; n += 1) {
    const t = n / count;
    const size = 0.047 + (n % 3) * 0.004;
    const hex = [0xf59a1c, 0xf7c02c, 0xf0801a][Math.floor(n / 4) % 3] ?? 0xf59a1c;
    ball(b, x0 + (x1 - x0) * t, y - sagM * 4 * t * (1 - t), z, [size, size, size], paint(hex), 6, 4); // prettier-ignore
  }
}
/** A dosa rolled as long as an arm, on a leaf, with its three little bowls beside it. */
const dosas: Dress = (b, w) => {
  spread(w, 0.86, (x, n) => {
    b.tin(x, 0, 0.27, 0.05, 0.14, 0.18, paint(BRASS), { sides: 9 });
    b.box(x, 0.18, 0.28, 0.74, 0.014, 0.34, paint(n % 2 === 0 ? 0x3f8f45 : 0x357f3d));
    b.box(x, 0.194, 0.28, 0.74, 0.006, 0.02, paint(0x8fc26a));
    // Open at both ends, brown where the pan was hottest.
    b.at(x + 0.02, 0.26, 0.21, 0, () => {
      const long = 0.42;
      for (let k = 0; k < 9; k += 1) {
        const [p, q] = [(k / 9) * Math.PI * 2, ((k + 1) / 9) * Math.PI * 2];
        const at = (side: number, turn: number, r: number): Point => [side * long, Math.sin(turn) * r, Math.cos(turn) * r]; // prettier-ignore
        const hex = paint([0xe7ad54, 0xd8913a, 0xf0c070][k % 3] ?? 0xe7ad54);
        b.quad(at(-1, p, 0.066), at(1, p, 0.066), at(1, q, 0.066), at(-1, q, 0.066), hex);
        b.quad(at(-1, q, 0.052), at(1, q, 0.052), at(1, p, 0.052), at(-1, p, 0.052), paint(0xb9742c)); // prettier-ignore
      }
    });
    [0xd9571f, 0xf6f1e2, 0x7fae4c].forEach((hex, k) => {
      b.tin(x - 0.22 + k * 0.2, 0.2, 0.39, 0.045, 0.058, 0.05, paint(STEEL), { sides: 8, top: paint(hex) }); // prettier-ignore
    });
  });
  // Brass lamps on their chains, and the flowers over all of it.
  spread(w, 0.86, (x) => {
    strut(b, [x, 2.38, 0.24], [x, 1.62, 0.24], 0.012, paint(BRASS));
    lathe(b, x, 1.44, 0.24, [[0.02, 0], [0.1, 0.05], [0.13, 0.09], [0.03, 0.12], [0.015, 0.19]], paint(BRASS), 9); // prettier-ignore
    for (const side of [-1, 1]) ball(b, x + side * 0.1, 1.57, 0.24, [0.014, 0.034, 0.014], paint(0xffe08a), 5, 4); // prettier-ignore
  });
  const swags = Math.max(1, Math.round(w / 0.8));
  for (let n = 0; n < swags; n += 1) {
    garland(b, [-w / 2 + (w * n) / swags, -w / 2 + (w * (n + 1)) / swags], 2.3, 0.36, 0.22);
  }
};
/** Copper pots with the ladle in them, warm bread in a cloth, and coloured glass overhead. */
const curries: Dress = (b, w) => {
  const sauces = [0xd8642a, 0x4f7a35, 0xe3a02f, 0xa8331f];
  shelf(b, w, 0.12, 0.2, 0.3, 0x5a2a3f);
  spread(w, 0.5, (x, n) => {
    lathe(b, x, 0.12, 0.21, [[0.07, 0], [0.15, 0.06], [0.16, 0.13], [0.12, 0.19], [0.14, 0.21]], paint(0xc77440), 11); // prettier-ignore
    b.tin(x, 0.3, 0.21, 0.13, 0.13, 0.012, paint(0xe6ba8c), { sides: 11, top: paint(sauces[n % 4] ?? 0xd8642a) }); // prettier-ignore
    for (const side of [-1, 1]) ball(b, x + side * 0.165, 0.27, 0.21, [0.03, 0.022, 0.022], paint(BRASS), 6, 4); // prettier-ignore
    if (n % 2 === 0) strut(b, [x + 0.03, 0.31, 0.21], [x + 0.13, 0.56, 0.15], 0.014, paint(STEEL));
    // In front of them the plates: rice, or a pile of naan.
    b.tin(x + 0.1, 0, 0.41, 0.09, 0.11, 0.014, paint(0xf6efe0), { sides: 10 });
    if (n % 2 === 0) ball(b, x + 0.1, 0.02, 0.41, [0.075, 0.05, 0.06], paint(0xfaf3dc), 8, 4);
    else for (let k = 0; k < 3; k += 1) ball(b, x + 0.09 + k * 0.012, 0.022 + k * 0.018, 0.41, [0.092, 0.013, 0.062], paint(shaded(0xe5b877, 0.92 + k * 0.06)), 9, 4); // prettier-ignore
  });
  spread(w, 0.62, (x, n) => {
    const glass = [0xd43f6a, 0x1f9aa0, 0xf0b03a, 0x7a4bb0][n % 4] ?? 0xd43f6a;
    const y = 1.62 + (n % 2) * 0.24;
    strut(b, [x, 2.38, 0.27], [x, y + 0.27, 0.27], 0.01, paint(0x2b2a28));
    lathe(
      b,
      x,
      y,
      0.27,
      [
        [0.02, 0],
        [0.09, 0.07],
        [0.1, 0.13],
        [0.05, 0.22],
      ],
      paint(glass),
      9,
    );
    b.tin(x, y + 0.21, 0.27, 0.055, 0.02, 0.06, paint(BRASS), { sides: 8 });
    b.tin(x, y - 0.02, 0.27, 0.02, 0.03, 0.025, paint(BRASS), { sides: 6 });
  });
};
/** Rice by the pot: sealed ones in a stack, and one open and heaped. */
const biryanis: Dress = (b, w, roll) => {
  spread(w, 0.78, (x, n) => {
    if (n % 2 === 0) {
      lathe(b, x, 0, 0.27, [[0.16, 0], [0.25, 0.09], [0.26, 0.24], [0.2, 0.33], [0.23, 0.36]], paint(STEEL), 13); // prettier-ignore
      ball(b, x, 0.35, 0.27, [0.2, 0.13, 0.19], paint(0xf3c65a), 11, 6);
      for (let k = 0; k < 14; k += 1) {
        const [turn, out] = [roll() * 6.28, 0.04 + roll() * 0.12];
        const [px, pz] = [x + Math.cos(turn) * out, 0.27 + Math.sin(turn) * out * 0.95];
        const py = 0.35 + 0.13 * Math.sqrt(Math.max(0, 1 - (out / 0.2) ** 2));
        const [hex, size] = k % 7 === 0 ? [0xfdf8ec, 0.036] : k % 3 === 0 ? [0x9c4a22, 0.034] : k % 3 === 1 ? [0x4f9a43, 0.017] : [0xe8762a, 0.018]; // prettier-ignore
        ball(b, px, py, pz, [size, size * 0.75, size], paint(hex), 6, 4);
      }
      return;
    }
    // Clay, with a lid of dough baked on.
    for (let k = 0; k < 3; k += 1) {
      const [px, py] = k < 2 ? [x - 0.13 + k * 0.26, 0] : [x, 0.235];
      lathe(b, px, py, 0.27, [[0.07, 0], [0.12, 0.05], [0.125, 0.12], [0.09, 0.18], [0.1, 0.2]], paint(shaded(0xb4552c, 0.9 + k * 0.08)), 10); // prettier-ignore
      ball(b, px, py + 0.195, 0.27, [0.1, 0.04, 0.1], paint(0xe3b676), 9, 4);
    }
  });
  spread(w, 0.95, (x) => { lampShade(b, x, 0xb8281f); }); // prettier-ignore
};
/** Stacks of bamboo baskets, a tray of what is in them, and lamps over the lot. */
const dumplings: Dress = (b, w, roll) => {
  const bamboo = (k: number): number => shaded(0xd9ad68, 0.86 + (k % 3) * 0.09);
  spread(w, 0.62, (x, n) => {
    if (n % 3 === 1) {
      b.box(x, 0, 0.27, 0.5, 0.03, 0.3, paint(WOOD));
      for (let k = 0; k < 8; k += 1) ball(b, x - 0.18 + (k % 4) * 0.12, 0.05, 0.2 + Math.floor(k / 4) * 0.13, [0.048, 0.042, 0.048], paint(k % 2 === 0 ? 0xfbf3e2 : 0xefe2c6), 7, 4); // prettier-ignore
    } else {
      const high = 3 + Math.floor(roll() * 5);
      for (let k = 0; k < high; k += 1) b.tin(x, k * 0.1, 0.27, 0.17, 0.17, 0.088, paint(bamboo(k + n)), { sides: 10, top: paint(0x9a6c38) }); // prettier-ignore
      b.tin(x, high * 0.1 - 0.012, 0.27, 0.178, 0.1, 0.05, paint(0xe6bb78), { sides: 10, top: paint(0xc99652) }); // prettier-ignore
    }
    lampShade(b, x, 0xb8332a);
  });
};
const sandwiches: Dress = (b, w) => {
  spread(w, 0.62, (x, n) => {
    b.box(x, 0, 0.28, 0.44, 0.03, 0.26, paint(WOOD));
    // Bread, lettuce, tomato, cheese, bread: long ones.
    b.box(x, 0.03, 0.28, 0.36, 0.045, 0.12, paint(0xd9a45a));
    b.box(x, 0.075, 0.28, 0.38, 0.018, 0.145, paint(0x6fae4a));
    b.box(x, 0.093, 0.28, 0.35, 0.02, 0.125, paint(n % 2 === 0 ? 0xc8322f : 0xe08a7a));
    b.box(x, 0.113, 0.28, 0.37, 0.012, 0.135, paint(0xf6d36b));
    ball(b, x, 0.128, 0.28, [0.185, 0.055, 0.065], paint(0xc88a3e), 10, 5);
  });
  spread(w, 1.3, (x) => { b.panel(x, 0.62, 0.12, 0.5, 0.75, picture(boardUv(1))); }); // prettier-ignore
  shelf(b, w, 1.62, 0.14, 0.2);
  spread(w, 0.2, (x, n) => { b.tin(x, 1.62, 0.15, 0.055, 0.055, 0.16, paint([0xd9a62f, 0x7a9a4a, 0xc8432f][n % 3] ?? 0xd9a62f), { sides: 7, top: paint(0xc9ccd0) }); }); // prettier-ignore
};
const tea: Dress = (b, w, roll) => {
  spread(w, 0.5, (x, n) => {
    if (n % 2 === 0) {
      const hex = paint(pickOf(roll, [0xf4f3e6, 0x51684b, 0x9a5a3c], 0xf4f3e6));
      lathe(b, x, 0, 0.27, [[0.08, 0], [0.13, 0.08], [0.1, 0.17], [0.05, 0.19]], hex, 10);
      ball(b, x, 0.21, 0.27, [0.022, 0.022, 0.022], hex, 6, 4);
      strut(b, [x + 0.1, 0.08, 0.27], [x + 0.21, 0.17, 0.27], 0.026, hex);
      strut(b, [x - 0.11, 0.14, 0.27], [x - 0.2, 0.12, 0.27], 0.02, hex);
      strut(b, [x - 0.2, 0.13, 0.27], [x - 0.12, 0.05, 0.27], 0.02, hex);
    } else for (const k of [-1, 1]) b.tin(x + k * 0.08, 0, 0.27, 0.035, 0.05, 0.06, paint(0xf4f3e6), { sides: 9, top: paint(0x9fb04a) }); // prettier-ignore
  });
  for (const y of [0.85, 1.35]) {
    shelf(b, w, y, 0.14, 0.2);
    spread(w, 0.21, (x) => { b.tin(x, y, 0.15, 0.065, 0.065, 0.2, paint(pickOf(roll, [0x51684b, 0xc9a35a, 0xf4f3e6, 0xa4553c, 0x2f4f5f], 0x51684b)), { sides: 8, top: paint(0xc9ccd0) }); }); // prettier-ignore
  }
};
const bar: Dress = (b, w, roll) => {
  for (const y of [0.02, 0.5, 0.98]) {
    shelf(b, w, y, 0.2, 0.24, 0x4a2a1e);
    spread(w, 0.13, (x) => {
      const hex = paint(pickOf(roll, [0x3f7a45, 0xc98f3a, 0x7a3b1e, 0xd9e2d8, 0x2a5f74], 0x3f7a45));
      const h = 0.17 + roll() * 0.07;
      b.tin(x, y, 0.22, 0.036, 0.036, h, hex, { sides: 6, top: null });
      b.tin(x, y + h, 0.22, 0.036, 0.012, 0.05, hex, { sides: 6, top: null });
      b.tin(x, y + h + 0.05, 0.22, 0.012, 0.012, 0.06, hex, { sides: 5 });
    });
  }
  // Lanterns, and a record nobody has put away.
  spread(w, 0.7, (x, n) => { ball(b, x, 1.86, 0.26, [0.13, 0.15, 0.13], paint([0xe0526e, 0xf0c445, 0x57b28a][n % 3] ?? 0xe0526e), 10, 6); }); // prettier-ignore
};
const market: Dress = (b, w, roll) => {
  const fruit = [0xe07a2a, 0xc8322f, 0x7fae3f, 0xf0c445, 0x6b3a6e, 0xd98a3e];
  spread(w, 0.52, (x, n) => {
    b.box(x, 0, 0.3, 0.46, 0.14, 0.34, paint(0xb98a56));
    const hex = fruit[n % fruit.length] ?? 0xe07a2a;
    for (let k = 0; k < 11; k += 1) {
      const [i, j, up] = k < 8 ? [k % 4, Math.floor(k / 4), 0] : [k - 7.5, 0.5, 1];
      ball(b, x - 0.16 + i * 0.105, 0.17 + up * 0.07, 0.24 + j * 0.11, [0.052, 0.05, 0.052], paint(shaded(hex, 0.92 + roll() * 0.16)), 6, 4); // prettier-ignore
    }
  });
  for (const y of [0.78, 1.2, 1.62]) {
    shelf(b, w, y, 0.14, 0.2, 0xf4f1e8);
    spread(w, 0.15, (x, n) => {
      const hex = paint(pickOf(roll, [0xd1432f, 0xf0c445, 0x3f7d44, 0xf4f1e8, 0x37508c, 0xe07a2a], 0xd1432f)); // prettier-ignore
      if (n % 3 === 0) b.box(x, y, 0.15, 0.11, 0.2 + roll() * 0.08, 0.1, hex);
      else b.tin(x, y, 0.15, 0.045, 0.045, 0.13, hex, { sides: 7, top: paint(0xc9ccd0) });
    });
  }
};
const posters: Dress = (b, w, roll) => {
  spread(w, 0.62, (x, n) => {
    b.box(x, 0.12, 0.1, 0.56, 0.82, 0.03, paint(0x26211e));
    b.panel(x, 0.15, 0.12, 0.5, 0.75, picture(posterUv(n + Math.floor(roll() * 2))));
    b.box(x, 1.12, 0.1, 0.56, 0.82, 0.03, paint(0x26211e));
    b.panel(x, 1.15, 0.12, 0.5, 0.75, picture(posterUv(n + 3)));
  });
  spread(w, 0.28, (x) => { ball(b, x, 2.2, 0.3, [0.035, 0.035, 0.035], paint(0xffe0a0), 6, 4); }); // prettier-ignore
};
const nothing: Dress = () => undefined;

const DRESSED: Readonly<Record<Goods, Dress>> = Object.freeze({
  bags, bar, bikes, biryani: biryanis, books, bread, burritos, cards, cats, chocolate, clothes,
  coffee, curios, curry: curries, dosa: dosas, dumplings, eyewear, film: nothing, hardware, homeware, icecream, knives,
  market, music: posters, pirate, pizza: diner, plants, records, sandwiches, scent, scoops, shoes,
  stage: posters, tacos, tea, zines,
}); // prettier-ignore

/** Everything in the windows of a shop, and what it has put out on the pavement. */
export function* dress(b: PlaceBuilder, shop: Shop, wide: number): Generator<undefined, void> {
  const { windows, doorX } = planOf(shop, wide);
  const roll = dice(shop.at * 7 + 3);
  b.flush = false;
  for (const { x0, x1 } of windows) {
    b.at((x0 + x1) / 2, SILL_M, 0, 0, () => {
      DRESSED[shop.goods](b, x1 - x0 - 0.1, roll);
    });
    yield;
  }
  outside(b, shop, windows, doorX, roll);
}

function outside(
  b: PlaceBuilder,
  { goods, trim }: Shop,
  windows: readonly { readonly x0: number; readonly x1: number }[],
  doorX: number,
  roll: () => number,
): void {
  const [first] = windows;
  if (first === undefined) return;
  const mid = (first.x0 + first.x1) / 2;
  if (goods === 'market') {
    // The fruit stands on the pavement, on two steps under the awning.
    const fruit = [0xe07a2a, 0xc8322f, 0x7fae3f, 0xf0c445, 0x4f8f3a, 0xd98a3e];
    for (let n = 0; n < 6; n += 1) {
      const x = mid + (n % 3) * 0.62 - 0.62;
      const [y, z] = n < 3 ? [0.52, OUT_M + 0.14] : [0.3, OUT_M + 0.42];
      b.box(x, -0.1, z, 0.58, y + 0.1, 0.28, paint(shaded(WOOD, n < 3 ? 0.8 : 1)));
      for (let k = 0; k < 8; k += 1) ball(b, x - 0.2 + (k % 4) * 0.135, y + 0.04, z - 0.06 + Math.floor(k / 4) * 0.13, [0.066, 0.062, 0.066], paint(shaded(fruit[n] ?? 0xe07a2a, 0.9 + roll() * 0.2)), 6, 4); // prettier-ignore
    }
  } else if (goods === 'dosa') {
    // Flowers and mango leaves from post to post, the way a door is dressed for guests.
    const last = windows[windows.length - 1] ?? first;
    const [from, to] = [first.x0 - 0.1, last.x1 + 0.1];
    const swags = Math.max(2, Math.round((to - from) / 1.1));
    const wide = (to - from) / swags;
    for (let n = 0; n < swags; n += 1) {
      const x = from + wide * n;
      garland(b, [x, x + wide], 2.86, OUT_M + 0.13, 0.2);
      for (const leaf of [0.25, 0.5, 0.75]) {
        const [lx, ly] = [x + wide * leaf, 2.84 - 0.8 * leaf * (1 - leaf)];
        const green = paint(leaf === 0.5 ? 0x3f8f45 : 0x2f7438);
        b.quad([lx, ly - 0.24, OUT_M + 0.12], [lx + 0.045, ly - 0.1, OUT_M + 0.13], [lx, ly, OUT_M + 0.12], [lx - 0.045, ly - 0.1, OUT_M + 0.13], green); // prettier-ignore
      }
    }
    for (const x of [from, to]) for (let k = 0; k < 9; k += 1) ball(b, x, 2.84 - k * 0.1, OUT_M + 0.13, [0.052, 0.05, 0.052], paint(k % 3 === 2 ? 0xf7f1e0 : 0xf59a1c), 6, 4); // prettier-ignore
  } else if (goods === 'coffee' || goods === 'bread' || goods === 'sandwiches') {
    // A bench, and a board on the pavement.
    b.box(mid, 0.38, OUT_M + 0.26, 1.7, 0.06, 0.3, paint(shaded(trim, 0.95)));
    for (const side of [-1, 1]) b.box(mid + side * 0.7, -0.15, OUT_M + 0.26, 0.07, 0.53, 0.26, paint(0x2b2a28)); // prettier-ignore
    const x = doorX + (doorX > 0 ? -0.85 : 0.85);
    for (const turn of [0, Math.PI]) {
      b.at(x, -0.08, OUT_M + 0.55, turn, () => { leaning(b, 0, 0, 0.16, 0.5, 0.8, picture(boardUv(1))); }); // prettier-ignore
    }
  } else if (
    goods === 'plants' ||
    goods === 'homeware' ||
    goods === 'icecream' ||
    goods === 'tea'
  ) {
    for (const side of [-1, 1]) {
      const size = goods === 'plants' ? 0.62 : 0.5;
      pot(b, doorX + side * 0.78, -0.06, OUT_M + 0.28, size, pickOf(roll, CLAYS, 0xc8693f), pickOf(roll, GREENS, 0x3f7d4b), side > 0 ? 0 : 1); // prettier-ignore
    }
  }
}
