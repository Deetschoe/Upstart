/** Dulce Hora: the bakery's old cellar. Sofas, an oven that never went out, and it is always four. */

import { css, disc, fill, fontOf, HAND, pill, SANS, write, type ArtPainter } from '../cafe-art.js';
import type { CafePlan } from '../cafe-plan.js';
import { LATTE } from '../catalogue.js';
import type { Paint, PlaceBuilder } from '../place-builder.js';
import { WARM, type RoomKit } from '../room-kit.js';

const WIDTH = 8.8;
const DEPTH = 9.8;
const HEIGHT = 2.95;

const GUAVA = 0xa43c50;
const MARIGOLD = 0xe9a93a;
const TEAL = 0x1f5f63;
const PLUM = 0x6c3f6b;
const CREAM = 0xf6e6c8;
const LEAF = 0x4f8d62;
const WALNUT = 0x6a4128;
const CLAY = 0xc9764a;
const DARK = 0x2c2024;
const PAPER = [0xff7aa8, 0xffc845, 0x5fc7b8, 0xf28a4a, 0x9a7ad0] as const;

const BAR = Object.freeze({ x: -2.95, z: 3.2, w: 2.3 });
const HORNO = Object.freeze({ x: -3.15, z: 8.55 });
const TABLES = [1.75, 3.95] as const;
const TABLE_X = 2.75;
/** Somewhere to lie down, and the wall behind it. */
const LONG_SOFA = Object.freeze({ x: 3.88, z: 7.1, long: 3 });
const BACK_SOFA = Object.freeze({ x: 0.55, z: 9.27, long: 2.7 });
const LAMPS = [
  { x: 3.95, z: 9.3 },
  { x: -1.3, z: 9.3 },
  { x: 3.95, z: 5.2 },
] as const;

function plate(b: PlaceBuilder, x: number, y: number, z: number, r: number, paint: Paint): void {
  const sides = 14;
  const at = (i: number): readonly [number, number, number] => {
    const angle = (i / sides) * Math.PI * 2;
    return [x - Math.sin(angle) * r, y + Math.cos(angle) * r, z];
  };
  for (let i = 0; i < sides; i += 1) b.triangle([x, y, z], at(i), at(i + 1), paint);
}

/** Four in the afternoon, when you stop and have something sweet. None of them is broken. */
function clock(b: PlaceBuilder, x: number, y: number, r: number, frame: number): void {
  b.box(x, y - 0.03, 0.012, 0.06, 0.06, 0.024, { hex: frame });
  plate(b, x, y, 0.03, r, { hex: frame });
  plate(b, x, y, 0.035, r * 0.82, { hex: 0xfff8e6, glow: 0.95 });
  const hand = (angle: number, long: number, wide: number): void => {
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const [px, py] = [cos * wide, -sin * wide];
    b.quad(
      [x - px, y - py, 0.04],
      [x + px, y + py, 0.04],
      [x + px + sin * long, y + py + cos * long, 0.04],
      [x - px + sin * long, y - py + cos * long, 0.04],
      { hex: DARK },
    );
  };
  hand(0, r * 0.66, r * 0.045);
  hand((4 / 12) * Math.PI * 2, r * 0.44, r * 0.07);
}

function horno(kit: RoomKit): void {
  const { b } = kit;
  const clay = { hex: CLAY };
  b.at(HORNO.x, 0, HORNO.z, Math.PI - 0.28, () => {
    b.box(0, 0, 0, 1.75, 0.72, 1.5, { region: 'brick', hex: 0xe6b79c });
    b.box(0, 0.72, 0.03, 1.85, 0.07, 1.62, { hex: 0xe2b48a });
    // Logs under it.
    b.box(0, 0.08, 0.755, 1, 0.5, 0.01, { hex: 0x1d1413 });
    for (const [x, y] of [
      [-0.32, 0.1],
      [-0.1, 0.1],
      [0.12, 0.1],
      [0.34, 0.1],
      [-0.2, 0.28],
      [0.02, 0.28],
      [0.24, 0.28],
    ] as const) {
      b.box(x, y, 0.72, 0.19, 0.16, 0.16, { hex: 0x7d5232 }, { hex: 0xd8ab74 });
    }
    // The dome, whitewashed once, and the fire in it.
    b.tin(0, 0.79, -0.08, 0.76, 0.76, 0.22, clay, { sides: 16, top: null });
    b.tin(0, 1.01, -0.08, 0.76, 0.66, 0.28, clay, { sides: 16, top: null });
    b.tin(0, 1.29, -0.08, 0.66, 0.42, 0.24, clay, { sides: 16, top: null });
    b.tin(0, 1.53, -0.08, 0.42, 0.14, 0.12, clay, { sides: 16 });
    b.tin(0, 1.6, -0.08, 0.13, 0.11, HEIGHT - 1.6, { hex: 0x8d5538 }, { sides: 10, top: null });
    b.box(0, 0.79, 0.6, 0.86, 0.42, 0.24, { hex: 0xdb8f60 });
    b.box(0, 1.21, 0.6, 0.64, 0.13, 0.24, { hex: 0xdb8f60 });
    b.panel(0, 0.8, 0.724, 0.6, 0.34, { hex: 0x2a0f0a, glow: 1 });
    b.panel(0, 1.14, 0.724, 0.4, 0.1, { hex: 0x2a0f0a, glow: 1 });
    for (const [x, w, h, hex] of [
      [0, 0.5, 0.1, 0xff6a24],
      [-0.13, 0.13, 0.24, 0xff8a2c],
      [0.1, 0.16, 0.3, 0xff9a34],
      [-0.01, 0.12, 0.2, 0xffd262],
      [0.15, 0.07, 0.17, 0xffe08a],
    ] as const) {
      const z = 0.727 + w * 0.01 + (hex % 7) * 0.001;
      b.triangle([x - w / 2, 0.81, z], [x + w / 2, 0.81, z], [x, 0.81 + h, z], { hex, glow: 1.3 });
    }
    // A saint of nobody in particular, and the peel.
    b.tin(0.62, 0.79, 0.62, 0.05, 0.05, 0.13, { hex: 0xffe2a0, glow: 1.15 }, { sides: 8 });
  });
  b.at(HORNO.x + 1.13, 0, HORNO.z + 0.7, 0, () => {
    b.box(0, 0, 0, 0.035, 1.5, 0.035, { hex: 0xb98a5a });
    b.box(0, 1.5, 0, 0.26, 0.36, 0.025, { hex: 0xb98a5a });
  });
  kit.solid(-WIDTH / 2, HORNO.z - 0.95, HORNO.x + 1, DEPTH, 1.45);
}

/** One of each: pink, yellow, white and chocolate, with the shell cut into the top. */
function concha(b: PlaceBuilder, x: number, y: number, z: number, hex: number): void {
  b.tin(x, y, z, 0.055, 0.065, 0.025, { hex: 0xd69a55 }, { sides: 9, top: null });
  b.tin(x, y + 0.025, z, 0.065, 0.035, 0.035, { hex }, { sides: 9 });
}

function bar(kit: RoomKit): void {
  const { b } = kit;
  const walnut = { region: 'wood', hex: 0xb98262 } as const;
  // Customers on local +z, which is +x in the room.
  b.at(BAR.x, 0, BAR.z, Math.PI / 2, () => {
    kit.counter(BAR.w, 0.6, 1.02, walnut, 0xd9a066);
    // Talavera, or as near as anybody could get to it for the money.
    for (let i = 0; i < 6; i += 1) {
      const x = -0.92 + i * 0.368;
      b.box(x, 0.32, 0.305, 0.32, 0.32, 0.014, { hex: i % 2 === 0 ? CREAM : 0x3c6fa8 });
      b.at(x, 0.48, 0.315, 0, () => {
        plate(b, 0, 0, 0, 0.11, { hex: i % 2 === 0 ? 0x3c6fa8 : CREAM });
        plate(b, 0, 0, 0.003, 0.05, { hex: MARIGOLD });
      });
    }
    b.at(0.55, 1.03, 0, 0, () => {
      for (const y of [0, 0.2]) {
        b.box(0, y, 0, 1, 0.025, 0.42, { hex: WALNUT });
        for (let i = 0; i < 6; i += 1) {
          for (const z of [-0.09, 0.1]) {
            const hex =
              [0xf19ab4, 0xf4d27a, 0xfaf1dd, 0x7a4a30][(i + (z > 0 ? 1 : 0)) % 4] ?? CREAM;
            concha(b, -0.4 + i * 0.16, y + 0.025, z, hex);
          }
        }
      }
      for (const side of [-1, 1]) b.box(side * 0.49, 0.02, 0, 0.02, 0.42, 0.4, { hex: WALNUT });
      b.box(0, 0.42, 0, 1.04, 0.025, 0.46, { hex: MARIGOLD });
    });
    kit.till(-0.28, 1.03, 0, 0);
    b.tin(-0.85, 1.03, 0, 0.1, 0.13, 0.2, { hex: 0x3c6fa8 }, { sides: 12, top: { hex: 0x5a3222 } });
    b.box(-0.82, 1.1, 0, 0.02, 0.34, 0.02, { hex: 0xb98a5a });
  });
  kit.solid(BAR.x - 0.33, BAR.z - BAR.w / 2, BAR.x + 0.33, BAR.z + BAR.w / 2);
}

/** Built facing local +z, like a chair, and just as free to sit on. */
function sofa(
  kit: RoomKit,
  at: { readonly x: number; readonly z: number; readonly long: number },
  headingRad: number,
  hex: number,
  pillows: readonly number[],
): void {
  const { b } = kit;
  const { long } = at;
  const soft = { hex };
  b.at(at.x, 0, at.z, headingRad, () => {
    b.box(0, 0.07, 0, long, 0.25, 0.86, soft);
    for (let i = 0; i < 3; i += 1) {
      const wide = (long - 0.4) / 3;
      const x = (i - 1) * wide;
      b.box(x, 0.32, 0.06, wide - 0.02, 0.12, 0.74, soft);
      b.box(x, 0.44, -0.24, wide - 0.03, 0.42, 0.16, soft);
    }
    b.box(0, 0.3, -0.36, long, 0.54, 0.16, soft);
    for (const side of [-1, 1]) {
      b.box(side * (long / 2 - 0.1), 0.3, 0, 0.2, 0.32, 0.86, soft);
      b.box(side * (long / 2 - 0.1), 0.62, 0, 0.24, 0.05, 0.88, soft);
      for (const z of [-0.36, 0.36])
        b.box(side * (long / 2 - 0.1), 0, z, 0.06, 0.07, 0.06, { hex: DARK });
    }
    pillows.forEach((pillow, i) => {
      const side = i === 0 ? -1 : 1;
      b.box(side * (long / 2 - 0.42), 0.46, -0.08, 0.36, 0.33, 0.12, { hex: pillow });
    });
  });
}

/** Asleep. She has the best place in the house and does not order. */
function cat(b: PlaceBuilder): void {
  const fur = { hex: 0xe0964a };
  const pale = { hex: 0xf3c791 };
  b.tin(0, 0, 0, 0.19, 0.12, 0.13, fur, { sides: 10 });
  b.box(0.04, 0.13, 0, 0.03, 0.006, 0.16, { hex: 0xb8702f });
  b.box(-0.05, 0.13, 0, 0.03, 0.006, 0.16, { hex: 0xb8702f });
  b.box(0.13, 0.03, 0.09, 0.12, 0.1, 0.11, fur);
  b.box(0.16, 0.03, 0.15, 0.06, 0.05, 0.02, pale);
  for (const x of [0.09, 0.17]) {
    b.triangle([x - 0.025, 0.13, 0.1], [x + 0.025, 0.13, 0.1], [x, 0.18, 0.1], fur);
    b.triangle([x + 0.025, 0.13, 0.1], [x - 0.025, 0.13, 0.1], [x, 0.18, 0.1], fur);
  }
  b.box(-0.08, 0, 0.17, 0.24, 0.05, 0.05, { hex: 0xb8702f });
}

function piano(kit: RoomKit): void {
  const { b } = kit;
  const wood = { hex: 0x4a2a20 };
  b.at(-WIDTH / 2 + 0.3, 0, 5.75, Math.PI / 2, () => {
    b.box(0, 0, -0.05, 1.45, 1.18, 0.4, wood);
    b.box(0, 1.18, -0.04, 1.52, 0.04, 0.46, { hex: 0x5c372a });
    b.box(0, 0.62, 0.28, 1.45, 0.09, 0.3, wood);
    b.box(0, 0.71, 0.28, 1.3, 0.02, 0.17, { hex: 0xfdf6e4 });
    for (let i = 0; i < 18; i += 1) {
      if (i % 7 === 2 || i % 7 === 6) continue;
      b.box(-0.6 + i * 0.07, 0.73, 0.25, 0.03, 0.02, 0.1, { hex: 0x17131a });
    }
    for (const side of [-1, 1]) b.box(side * 0.66, 0, 0.36, 0.08, 0.62, 0.08, wood);
    b.box(0, 0.84, 0.17, 0.5, 0.3, 0.02, { hex: 0xfaf1dd });
    for (const y of [0.92, 0.99, 1.06]) b.box(0, y, 0.182, 0.42, 0.008, 0.004, { hex: DARK });
    b.at(0.42, 1.22, 0.02, -0.4, () => cat(b));
    b.tin(-0.5, 1.22, 0, 0.05, 0.04, 0.16, { hex: 0xffe2a0, glow: 1.15 }, { sides: 8 });
  });
  kit.solid(-WIDTH / 2, 5, -WIDTH / 2 + 0.75, 6.5, 1.2);
  b.box(-3.2, 0.42, 5.75, 0.36, 0.06, 0.8, { hex: GUAVA });
  for (const x of [-3.33, -3.07])
    for (const z of [5.42, 6.08]) b.box(x, 0, z, 0.05, 0.42, 0.05, wood);
  kit.solid(-3.38, 5.35, -3.02, 6.15, 0.5);
}

function floorLamp(kit: RoomKit, x: number, z: number): void {
  const { b } = kit;
  b.tin(x, 0, z, 0.15, 0.13, 0.03, { hex: DARK }, { sides: 10 });
  b.tin(x, 0.03, z, 0.018, 0.018, 1.42, { hex: 0xb98a3a });
  b.tin(
    x,
    1.4,
    z,
    0.25,
    0.15,
    0.3,
    { hex: 0xffd48a, glow: 1.1 },
    {
      sides: 12,
      top: { hex: 0xfff2cc, glow: 1.3 },
      under: { hex: 0xfff2cc, glow: 1.25 },
    },
  );
  kit.solid(x - 0.13, z - 0.13, x + 0.13, z + 0.13, 1.4);
}

/** Tissue paper on a string from wall to wall, cut by hand every October and never taken down. */
function papel(b: PlaceBuilder, z: number, first: number): void {
  const count = 15;
  const step = WIDTH / count;
  const high = (x: number): number => HEIGHT - 0.02 - 0.06 * (1 - (x / (WIDTH / 2)) ** 2);
  for (let i = 0; i < count; i += 1) {
    const x = -WIDTH / 2 + (i + 0.5) * step;
    const [x0, x1] = [x - step * 0.43, x + step * 0.43];
    const [y0, y1] = [high(x0), high(x1)];
    const paint = { hex: PAPER[(i + first) % PAPER.length] ?? PAPER[0], glow: 0.86 };
    const lift = (i % 3) * 0.02;
    // Two tails, so that the lower edge reads as cut.
    for (const [a, c, long] of [
      [0, 0.36, 0.2],
      [0.36, 0.64, 0.13],
      [0.64, 1, 0.2],
    ] as const) {
      const [xa, xc] = [x0 + (x1 - x0) * a, x0 + (x1 - x0) * c];
      const [ya, yc] = [y0 + (y1 - y0) * a, y0 + (y1 - y0) * c];
      const corners = [
        [xa, ya - long, z + lift],
        [xc, yc - long, z + lift],
        [xc, yc, z],
        [xa, ya, z],
      ] as const;
      b.quad(...corners, paint);
      b.quad(corners[1], corners[0], corners[3], corners[2], paint);
    }
  }
}

function furnish(kit: RoomKit): void {
  const { b } = kit;
  const guava = { hex: GUAVA };
  const brick = { region: 'brick', hex: 0xf0c4a8 } as const;
  const dado = (long: number): void => {
    b.tiledPanel(0, 0, 0, long, 1, 1, guava);
    b.tiledPanel(0, 0.98, 0.006, long, 0.06, 1, { hex: MARIGOLD });
  };

  kit.onWall('west', () => {
    dado(DEPTH);
    b.tiledPanel(0, 1, 0, DEPTH, HEIGHT - 1, 1, brick);
    // Local x of this wall runs from the back of the room to the front.
    const at = DEPTH / 2 - BAR.z;
    b.box(at, 1.36, 0.02, 1.98, 1.27, 0.05, { hex: WALNUT });
    b.panel(at, 1.4, 0.05, 1.9, 1.19, { art: 'menu', glow: 1.05 });
    b.at(at, 0, 0.18, 0, () => {
      kit.counter(2.3, 0.34, 0.95, { hex: 0x5c372a }, 0xd9a066);
      for (let i = 0; i < 7; i += 1) {
        const hex = [0x3c6fa8, CREAM, MARIGOLD, LEAF][i % 4] ?? CREAM;
        kit.cup(-0.95 + i * 0.13, 0.96, 0.02, hex);
      }
      b.box(0.65, 0.96, 0, 0.5, 0.3, 0.28, { hex: 0xc8d0d2 });
      b.box(0.65, 1.02, 0.145, 0.4, 0.09, 0.01, { hex: DARK });
    });
    // Over the piano.
    b.box(-0.85, 1.52, 0.02, 0.79, 1.02, 0.04, { hex: MARIGOLD });
    b.panel(-0.85, 1.55, 0.045, 0.72, 0.96, { art: 'poster', glow: 1 });
  });
  kit.solid(-WIDTH / 2, BAR.z - 1.15, -WIDTH / 2 + 0.38, BAR.z + 1.15);

  kit.onWall('east', () => {
    dado(DEPTH);
    b.tiledPanel(0, 1, 0, DEPTH, HEIGHT - 1, 1, brick);
    b.box(1.95, 1.14, 0.02, 2.62, 1.66, 0.05, { hex: MARIGOLD });
    b.panel(1.95, 1.18, 0.05, 2.54, 1.58, { art: 'mural', glow: 1 });
    // Books that people leave, between the two tables they left them on.
    for (const y of [1.35, 1.85]) {
      b.box(-2.05, y, 0.13, 1.1, 0.04, 0.26, { hex: WALNUT });
      kit.goods(-2.05, y + 0.04, 0.11, 1, 0.3, 0.2, { region: 'books' });
    }
  });

  kit.onWall('back', () => {
    b.tiledPanel(0, 0, 0, WIDTH, HEIGHT, 1, { hex: TEAL });
    b.box(0, 0, 0.03, WIDTH, 0.14, 0.06, { hex: 0x163f42 });
    // The pavement, from underneath.
    for (const x of [-2.75, -0.55, 1.65]) {
      b.box(x, 2.24, 0.04, 1.78, 0.62, 0.08, { hex: CREAM });
      b.panel(x, 2.3, 0.085, 1.66, 0.5, { art: 'stripTwo', glow: kit.night ? 0.8 : 1.05 });
      b.box(x, 2.3, 0.09, 0.04, 0.5, 0.04, { hex: CREAM });
      b.box(x, 2.21, 0.09, 1.84, 0.05, 0.18, { hex: CREAM });
    }
    for (const [x, y, r, frame] of [
      [-2.55, 1.62, 0.25, MARIGOLD],
      [-2.05, 1.86, 0.15, CREAM],
      [-1.95, 1.4, 0.18, GUAVA],
      [-1.45, 1.7, 0.27, 0xb98a5a],
      [-0.92, 1.44, 0.15, MARIGOLD],
      [-0.8, 1.88, 0.18, LEAF],
      [-0.3, 1.62, 0.25, CREAM],
      [0.2, 1.88, 0.14, GUAVA],
      [0.24, 1.42, 0.18, MARIGOLD],
      [0.68, 1.68, 0.2, 0xb98a5a],
    ] as const) {
      clock(b, x, y, r, frame);
    }
  });

  bar(kit);
  horno(kit);
  piano(kit);

  // The sofas, round a trunk that came from somewhere and is not going back.
  b.box(1.45, 0.006, 7.15, 3.5, 0.006, 2.7, { hex: DARK });
  b.quad([-0.25, 0.016, 8.45], [3.15, 0.016, 8.45], [3.15, 0.016, 5.85], [-0.25, 0.016, 5.85], {
    region: 'rug',
  });
  sofa(kit, LONG_SOFA, -Math.PI / 2, MARIGOLD, [GUAVA, 0x3c6fa8]);
  kit.solid(LONG_SOFA.x - 0.42, LONG_SOFA.z - 1.5, WIDTH / 2, LONG_SOFA.z + 1.5, 0.5);
  for (const z of [5.95, 7.1, 8.25]) kit.seat(LONG_SOFA.x - 0.12, z, -Math.PI / 2);
  sofa(kit, BACK_SOFA, Math.PI, PLUM, [MARIGOLD, 0xd98aa0]);
  kit.solid(BACK_SOFA.x - 1.35, BACK_SOFA.z - 0.42, BACK_SOFA.x + 1.35, DEPTH, 0.5);
  for (const x of [-0.25, 1.35]) kit.seat(x, BACK_SOFA.z - 0.12, Math.PI);
  kit.armchair(-0.65, 6.6, Math.PI * 0.42, LEAF, MARIGOLD);
  b.box(1.4, 0, 7.1, 1.1, 0.4, 0.66, { region: 'wood', hex: 0xb98262 });
  for (const x of [1, 1.8]) b.box(x, 0, 7.1, 0.06, 0.412, 0.68, { hex: 0xc9a040 });
  kit.solid(0.85, 6.77, 1.95, 7.43, 0.42);
  kit.cup(1.2, 0.41, 7, 0x3c6fa8);
  b.tin(1.55, 0.41, 7.15, 0.13, 0.15, 0.02, { hex: CREAM }, { sides: 12 });
  concha(b, 1.52, 0.43, 7.12, 0xf19ab4);
  concha(b, 1.6, 0.43, 7.2, 0xf4d27a);
  for (const { x, z } of LAMPS) {
    floorLamp(kit, x, z);
    kit.hung.push({ x, y: 1.6, z });
  }

  // Two tables that did not match when they were new, and their four chairs.
  const colours = [0x3c6fa8, MARIGOLD, LEAF, 0xd9607a];
  TABLES.forEach((z, i) => {
    kit.table(TABLE_X, z, { w: 0.78, d: 0.8, hex: i === 0 ? 0xd8a070 : 0xb98262 });
    kit.chair(TABLE_X - 0.67, z, Math.PI / 2, colours[i * 2] ?? CREAM);
    kit.chair(TABLE_X + 0.67, z, -Math.PI / 2, colours[i * 2 + 1] ?? CREAM);
    b.tin(
      TABLE_X,
      0.755,
      z + 0.25,
      0.035,
      0.035,
      0.08,
      { hex: 0xffc76a, glow: 1.15 },
      { sides: 8 },
    );
    kit.pendant(TABLE_X, z, 2.1, i === 0 ? LEAF : GUAVA);
  });
  kit.plant(-3.95, 1.2, 0.9, 0x3c6fa8);
  kit.plant(3.95, 0.55, 0.9, CLAY);

  for (const z of [2.85, 5.6, 8.35]) {
    b.box(0, HEIGHT - 0.16, z, WIDTH, 0.16, 0.2, { region: 'wood', hex: 0xa8765a });
  }
  [1.2, 4.75, 7.2].forEach((z, i) => papel(b, z, i * 2));

  kit.shopfront(brick);
  kit.ceiling(0xd9b995);
  kit.floor(1, { region: 'tile', hex: 0xd08a62 });
}

/** What is at the top of the stairs: a railing, the pavement, and everybody from the knee down. */
const feet = (c: Parameters<ArtPainter>[0], w: number, floor: number, scale: number): void => {
  const people = [
    [0.1, '#3c5fa8', '#f2efe6'],
    [0.31, '#2c2024', '#d9573b'],
    [0.62, '#7a4a80', '#2c2024'],
    [0.86, '#c9a46a', '#ffffff'],
  ] as const;
  for (const [t, trousers, shoe] of people) {
    for (const [side, back] of [
      [-1, 3],
      [1, 0],
    ] as const) {
      const x = w * t + side * 6 * scale;
      fill(c, trousers, x - 3 * scale, 0, 6 * scale, floor - (3 + back) * scale);
      pill(c, shoe, x - 4 * scale, floor - (5 + back) * scale, 13 * scale, 5 * scale, 2 * scale);
    }
  }
};

const underPavement: ArtPainter = (c, w, h, { night }) => {
  fill(c, night ? '#2c3350' : '#bfe0ea', 0, 0, w, h);
  fill(c, night ? '#4a4660' : '#e7c9a0', 0, h * 0.3, w, h * 0.45);
  feet(c, w, h * 0.84, 1.25);
  fill(c, night ? '#4d4f5e' : '#b7b2a8', 0, h * 0.84, w, h * 0.16);
};

/** Out of the front windows: the area, its steps, and daylight a floor up. */
const area: ArtPainter = (c, w, h, { night }) => {
  fill(c, night ? '#2c3350' : '#bfe0ea', 0, 0, w, h);
  fill(c, night ? '#4a4660' : '#e7c9a0', 0, 12, w, 44);
  feet(c, w, 54, 1.5);
  fill(c, night ? '#4d4f5e' : '#b7b2a8', 0, 54, w, 9);
  fill(c, night ? '#4a2c2c' : '#a95a42', 0, 63, w, h - 63);
  c.globalAlpha = 0.25;
  for (let row = 0; row < 9; row += 1) {
    fill(c, '#f0d0b4', 0, 73 + row * 11, w, 1.5);
    for (let x = (row % 2) * 12; x < w; x += 24) fill(c, '#f0d0b4', x, 63 + row * 11, 1.5, 11);
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 8; i += 1) {
    const [y, grey] = [54 + i * 13.5, (night ? 70 : 150) + i * 8];
    fill(
      c,
      `rgb(${String(grey + 12)},${String(grey + 4)},${String(grey - 8)})`,
      88 - i * 2,
      y,
      80 + i * 4,
      14,
    );
    fill(c, 'rgba(40,24,24,0.35)', 88 - i * 2, y + 5, 80 + i * 4, 9);
  }
  for (const [x, colour] of [
    [30, '#ff7aa8'],
    [58, '#ffc845'],
    [204, '#ff7aa8'],
    [232, '#f28a4a'],
  ] as const) {
    fill(c, '#3c6fa8', x - 8, h - 24, 16, 18);
    for (const [dx, dy] of [
      [-6, -29],
      [6, -30],
      [0, -36],
    ] as const) {
      disc(c, '#4f8d62', x + dx, h + dy + 3, 6);
      disc(c, colour, x + dx, h + dy, 4);
    }
  }
  fill(c, '#2c2024', 0, 26, w, 2.5);
  for (let x = 4; x < w; x += 12) if (x < 84 || x > 172) fill(c, '#2c2024', x, 26, 1.5, 28);
};

const courtyard: ArtPainter = (c, w, h) => {
  fill(c, '#f2b45a', 0, 0, w, h);
  disc(c, '#ffe3a0', w * 0.5, h * 0.5, 44);
  for (const [x, hex] of [
    [0, GUAVA],
    [186, 0x3c6fa8],
  ] as const) {
    fill(c, css(hex), x, 44, 70, h);
    fill(c, css(CREAM), x + 22, 78, 26, 40);
    fill(c, css(TEAL), x + 25, 81, 20, 34);
    fill(c, css(MARIGOLD), x, 40, 70, 6);
  }
  fill(c, css(CLAY), 0, 128, w, h - 128);
  // A table for one, a cup, and the sun going nowhere.
  fill(c, css(WALNUT), 98, 104, 60, 5);
  fill(c, css(WALNUT), 126, 108, 4, 30);
  pill(c, css(CREAM), 119, 90, 18, 14, 4);
  c.strokeStyle = css(CREAM);
  c.lineWidth = 2;
  for (const x of [124, 131]) {
    c.beginPath();
    c.moveTo(x, 86);
    c.quadraticCurveTo(x + 4, 80, x, 74);
    c.stroke();
  }
  for (let i = 0; i < 12; i += 1) {
    const [x, y] = [6 + i * 22, 13 + Math.sin((i / 11) * Math.PI) * 9];
    fill(c, css(PAPER[i % 5] ?? PAPER[0]), x - 9, y, 18, 15);
    for (const dx of [-5, 1]) fill(c, '#f2b45a', x + dx, y + 5, 4, 4);
  }
};

const menu: ArtPainter = (c, w, h, { plan }) => {
  fill(c, css(TEAL), 0, 0, w, h);
  write(c, plan.name, w / 2, 20, {
    font: `700 25px ${HAND}`,
    colour: css(MARIGOLD),
    align: 'center',
  });
  const step = 114 / plan.menu.length;
  plan.menu.forEach(({ name, price }, i) => {
    const y = 52 + i * step;
    write(c, name, 16, y, { font: `600 17px ${HAND}`, colour: css(CREAM), max: 188 });
    write(c, String(price), w - 16, y, {
      font: `700 17px ${HAND}`,
      colour: '#ff9ab8',
      align: 'right',
    });
  });
};

const four: ArtPainter = (c, w, h) => {
  fill(c, css(CREAM), 0, 0, w, h);
  disc(c, css(GUAVA), w / 2, 42, 29);
  disc(c, '#fff8e6', w / 2, 42, 24);
  c.strokeStyle = css(DARK);
  c.lineCap = 'round';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(w / 2, 23);
  c.lineTo(w / 2, 42);
  c.lineTo(w / 2 + 12, 49);
  c.stroke();
  const how = { align: 'center', max: w - 10 } as const;
  write(c, 'siempre son', w / 2, 83, { ...how, font: `700 13px ${HAND}`, colour: css(GUAVA) });
  write(c, 'las cuatro', w / 2, 99, { ...how, font: `700 13px ${HAND}`, colour: css(GUAVA) });
};

const fascia: ArtPainter = (c, w, h, { plan }) => {
  const { ink, ground } = plan.front.sign;
  fill(c, ground, 0, 0, w, h);
  for (let i = 0; i < 22; i += 1) {
    c.fillStyle = css(PAPER[i % 5] ?? PAPER[0]);
    c.beginPath();
    c.moveTo(i * 24 - 2, 0);
    c.lineTo(i * 24 + 22, 0);
    c.lineTo(i * 24 + 10, 15);
    c.fill();
  }
  write(c, plan.name, w / 2 - 22, h / 2 + 7, {
    font: `700 50px ${fontOf(plan)}`,
    colour: ink,
    align: 'center',
    max: 340,
  });
  disc(c, css(MARIGOLD), w - 62, h / 2 + 8, 25);
  disc(c, '#fff8e6', w - 62, h / 2 + 8, 20);
  c.strokeStyle = css(DARK);
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(w - 62, h / 2 - 7);
  c.lineTo(w - 62, h / 2 + 8);
  c.lineTo(w - 52, h / 2 + 14);
  c.stroke();
  write(c, 'abajo', 44, h / 2 + 8, { font: `600 17px ${SANS}`, colour: ink, align: 'center' });
};

/** Looking down into it from the pavement: tops of lamps, tops of heads. */
const windowArt: ArtPainter = (c, w, h) => {
  const warm = c.createLinearGradient(0, 0, 0, h);
  warm.addColorStop(0, '#5a2a30');
  warm.addColorStop(1, '#e39a4c');
  c.fillStyle = warm;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 11; i += 1)
    fill(c, css(PAPER[i % 5] ?? PAPER[0]), 4 + i * 23, 14 + (i % 2) * 3, 19, 17);
  disc(c, css(CLAY), 212, 92, 34);
  fill(c, css(CLAY), 178, 92, 68, 30);
  disc(c, '#2a0f0a', 212, 102, 17);
  disc(c, '#ff9a34', 212, 108, 10);
  disc(c, '#ffe08a', 212, 111, 5);
  pill(c, css(MARIGOLD), 18, 90, 124, 38, 12);
  pill(c, '#cf9230', 12, 108, 136, 30, 10);
  for (const [x, coat, hair] of [
    [54, '#5fa08a', '#2b1d1a'],
    [106, '#c0506a', '#8a5a30'],
  ] as const) {
    pill(c, coat, x - 15, 86, 30, 34, 11);
    disc(c, '#c98f68', x, 78, 10);
    disc(c, hair, x, 72, 10.5, 0.75);
  }
  for (const x of [80, 162]) {
    disc(c, 'rgba(255,226,150,0.3)', x, 58, 26);
    pill(c, '#ffd48a', x - 11, 48, 22, 17, 4);
    fill(c, '#7a4a28', x - 1, 65, 2, 40);
  }
  fill(c, '#7d4630', 0, 138, w, h - 138);
};

/** The way down. */
const doorway: ArtPainter = (c, w, h) => {
  fill(c, css(GUAVA), 0, 0, w, h);
  fill(c, '#ffc76a', w * 0.22, h * 0.1, w * 0.56, h * 0.42);
  pill(c, css(CLAY), w * 0.36, h * 0.28, w * 0.34, h * 0.24, 10);
  disc(c, '#ff7a2a', w * 0.53, h * 0.46, 5);
  for (let i = 0; i < 6; i += 1) {
    const [y, x] = [h * (0.52 + i * 0.08), w * (0.2 - i * 0.035)];
    fill(c, i % 2 === 0 ? '#c98a5e' : '#a96c46', x, y, w - x * 2, h * 0.09);
    fill(c, 'rgba(60,24,24,0.35)', x, y, w - x * 2, 2);
  }
  for (let i = 0; i < 4; i += 1) fill(c, css(PAPER[i] ?? PAPER[0]), 2 + i * 16, 2, 13, 9);
};

export const CAFE_PLAN: CafePlan = Object.freeze({
  id: 'dulce-hora',
  name: 'Dulce Hora',
  size: Object.freeze({ width: WIDTH, depth: DEPTH, height: HEIGHT }),
  ambient: [0.46, 0.4, 0.38] as const,
  lamps: Object.freeze([
    {
      x: HORNO.x + 0.3,
      y: 1,
      z: HORNO.z - 1.5,
      reachM: 1.7,
      power: 1,
      tint: [1, 0.6, 0.28] as const,
    },
    ...LAMPS.map(({ x, z }) => ({ x, y: 1.6, z, reachM: 1.7, power: 0.75, tint: WARM })),
    ...TABLES.map((z) => ({ x: TABLE_X, y: 1.9, z, reachM: 1.5, power: 0.65, tint: WARM })),
    { x: -2.6, y: 2.4, z: BAR.z, reachM: 1.8, power: 0.65, tint: WARM },
    { x: -3.6, y: 2, z: 5.8, reachM: 1.2, power: 0.4, tint: WARM },
    { x: 0, y: 2.4, z: 0.6, reachM: 2, power: 0.4, tint: [0.85, 0.95, 1] as const },
  ]),
  counter: Object.freeze({ x: BAR.x + 0.9, z: BAR.z, reachM: 1.6 }),
  counterPrompt: 'to order something sweet',
  staff: Object.freeze([
    {
      id: 'muralist',
      x: BAR.x - 0.65,
      z: BAR.z + 0.25,
      headingRad: Math.PI / 2,
      says: Object.freeze([
        'Mind the step. Welcome to Dulce Hora. It is four o’clock.',
        'Every clock says four because at four you stop and eat something sweet.',
        'Latte is six dollars. Sofas are free. Getting up from them is your problem.',
      ]),
    },
  ] as const),
  guests: Object.freeze([
    { id: 'funemployed', x: LONG_SOFA.x - 0.12, z: 8.25, headingRad: -Math.PI / 2, seated: true },
    { id: 'plantDealer', x: -0.65, z: 6.6, headingRad: Math.PI * 0.42, seated: true },
    { id: 'dogWalker', x: -2.2, z: 7.1, headingRad: -2.9 },
  ] as const),
  tagline: 'It is always four o’clock down here.',
  menu: Object.freeze([
    LATTE,
    { item: 'coffee', name: 'Café de olla', line: 'Cinnamon, clove, and the good pot.', price: 5 },
    { item: 'coffee', name: 'Champurrado', line: 'You could stand a spoon in it.', price: 6 },
    {
      item: 'food',
      art: 'bun',
      name: 'Concha',
      line: 'Pink. There is no reason to pick another.',
      price: 4,
    },
    { item: 'food', art: 'toast', name: 'Molletes', line: 'Beans, cheese, forgiveness.', price: 9 },
  ] as const),
  front: Object.freeze({
    width: 6.4,
    body: GUAVA,
    trim: MARIGOLD,
    door: TEAL,
    awning: null,
    posts: 3,
    planters: true,
    sign: { ink: '#fff0cf', ground: '#5c2233' },
    lettering: 'hand',
  } as const),
  art: Object.freeze({
    mural: courtyard,
    menu,
    poster: four,
    fascia,
    view: area,
    stripTwo: underPavement,
    window: windowArt,
    doorway,
  }),
  furnish,
});
