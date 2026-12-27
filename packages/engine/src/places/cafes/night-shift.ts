/**
 * Night Shift: a panadería that starts at three in the morning. Take a tray, take the tongs, and
 * do not look for a system. The oven is older than everything else on the block.
 */

import { css, disc, fill, fontOf, HAND, pill, SANS, write, type ArtPainter } from '../cafe-art.js';
import { limb } from '../cafe-limb.js';
import type { CafePlan } from '../cafe-plan.js';
import { LATTE } from '../catalogue.js';
import { WARM, type RoomKit } from '../room-kit.js';

const WIDTH = 8;
const DEPTH = 11;
const HEIGHT = 3.55;

const PINK = 0xe8458b;
const MARIGOLD = 0xf7a823;
const TURQUOISE = 0x1fa7a0;
const COBALT = 0x2b4fa8;
const LIME = 0x9ac43c;
const RED = 0xd93a32;
const MILK = 0xfff3dc;
const CLAY = 0xc8623a;
const CRUST = 0xd8964c;
const PINE = 0xe2b274;

const FIESTA = [PINK, TURQUOISE, MARIGOLD, LIME, COBALT, RED] as const;
const hue = (i: number): number => FIESTA[((i % 6) + 6) % 6] ?? PINK;

const TABLES = [2.35, 4.45, 6.55] as const;
const TABLE_X = -3.1;
const COUNTER = Object.freeze({ x: 1.35, z: 8.05, w: 5.3 });
const OVEN = Object.freeze({ x: 0.1, z: 9.95 });
const ISLAND = Object.freeze({ x: 0.05, z: 4.35 });
const BENCH = Object.freeze({ x: -2.75, z: 9 });
/** The candle shelf over the table by the window. */
const ALTAR_Z = 1.75;

/** A concha: a bun with a shell of sugar on it, which is the only decoration it needs. */
function concha(kit: RoomKit, x: number, y: number, z: number, sugar: number): void {
  const { b } = kit;
  b.tin(x, y, z, 0.075, 0.085, 0.03, { hex: CRUST }, { sides: 8, top: null });
  b.tin(x, y + 0.03, z, 0.083, 0.045, 0.035, { hex: sugar }, { sides: 8 });
}

/** A tray of one thing, in rows. */
function tray(
  kit: RoomKit,
  at: { readonly x: number; readonly y: number; readonly z: number },
  kind: 'concha' | 'horn' | 'pig',
  i: number,
): void {
  const { b } = kit;
  const { x, y, z } = at;
  b.box(x, y, z, 0.46, 0.025, 0.62, { hex: hue(i) });
  for (let row = 0; row < 3; row += 1) {
    for (let column = 0; column < 2; column += 1) {
      const [px, pz] = [x - 0.105 + column * 0.21, z - 0.2 + row * 0.2];
      if (kind === 'concha') {
        concha(
          kit,
          px,
          y + 0.025,
          pz,
          [0xf59ab8, 0xffe08a, 0xfff1d6, 0x8a5432][(row + column + i) % 4] ?? MILK,
        );
      } else if (kind === 'horn') {
        limb(
          b,
          [px - 0.08, y + 0.06, pz + 0.03],
          [px, y + 0.07, pz - 0.02],
          [0.015, 0.045],
          { hex: CRUST },
          6,
        );
        limb(
          b,
          [px, y + 0.07, pz - 0.02],
          [px + 0.08, y + 0.06, pz + 0.03],
          [0.045, 0.015],
          { hex: 0xc27f39 },
          6,
        );
      } else {
        b.box(px, y + 0.025, pz, 0.14, 0.035, 0.08, { hex: 0x9a5a2e });
        b.box(px + 0.075, y + 0.03, pz, 0.05, 0.03, 0.05, { hex: 0x8a4e27 });
      }
    }
  }
}

function shell(kit: RoomKit): void {
  const { b } = kit;
  kit.onWall('west', () => {
    b.tiledPanel(0, 0, 0, DEPTH, 1.1, 1, { hex: COBALT });
    b.tiledPanel(0, 1.1, 0, DEPTH, HEIGHT - 1.1, 1, { hex: MARIGOLD });
    b.box(0, 1.06, 0.03, DEPTH, 0.09, 0.05, { hex: PINK });
    // The wall Xochi was asked to do a small corner of.
    const at = DEPTH / 2 - 4.45;
    b.box(at, 1.24, 0.015, 3.36, 2.12, 0.03, { hex: TURQUOISE });
    b.panel(at, 1.28, 0.035, 3.26, 2.04, { art: 'mural', glow: 0.98 });
  });
  kit.onWall('east', () => {
    b.tiledPanel(0, 0, 0, DEPTH, HEIGHT, 1, { hex: PINK });
    b.box(0, 0, 0.02, DEPTH, 0.14, 0.05, { hex: COBALT });
  });
  kit.onWall('back', () => {
    b.tiledPanel(0, 0, 0, WIDTH, 1.6, 1, { region: 'tile', hex: 0xffffff });
    b.tiledPanel(0, 1.6, 0, WIDTH, HEIGHT - 1.6, 1, { hex: TURQUOISE });
    for (let i = 0; i < 40; i += 1) {
      b.box(-WIDTH / 2 + 0.1 + i * 0.2, 1.52, 0.02, 0.19, 0.17, 0.03, {
        hex: i % 2 === 0 ? COBALT : MARIGOLD,
      });
    }
    // Local x runs the other way: the menu is on the left as one looks at the counter.
    b.box(-2.45, 1.78, 0.03, 2.62, 1.68, 0.05, { hex: PINK });
    b.panel(-2.45, 1.82, 0.06, 2.52, 1.58, { art: 'menu', glow: 1.05 });
    clock(kit, 2.6, 2.6);
    b.box(-2.45, 0, 0.27, 2.9, 0.9, 0.5, { hex: COBALT });
    b.box(-2.45, 0.9, 0.28, 2.96, 0.05, 0.56, { hex: PINE });
    for (let i = 0; i < 6; i += 1) kit.cup(-3.5 + i * 0.14, 0.95, 0.24, hue(i));
    kit.goods(-1.75, 0.95, 0.24, 1.3, 0.28, 0.2, { region: 'jars' });
  });
  kit.solid(1, DEPTH - 0.56, WIDTH / 2, DEPTH);
}

/** Three o'clock. It is always three o'clock. */
function clock(kit: RoomKit, x: number, y: number): void {
  const { b } = kit;
  const ring = (r: number, z: number, hex: number): void => {
    for (let i = 0; i < 18; i += 1) {
      const [p, q] = [(i / 18) * Math.PI * 2, ((i + 1) / 18) * Math.PI * 2];
      b.triangle(
        [x, y, z],
        [x + Math.cos(p) * r, y + Math.sin(p) * r, z],
        [x + Math.cos(q) * r, y + Math.sin(q) * r, z],
        { hex },
      );
    }
  };
  ring(0.42, 0.03, PINK);
  ring(0.35, 0.05, MILK);
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2;
    b.box(x + Math.cos(angle) * 0.29, y + Math.sin(angle) * 0.29 - 0.02, 0.055, 0.04, 0.04, 0.01, {
      hex: i % 3 === 0 ? RED : COBALT,
    });
  }
  b.box(x, y, 0.065, 0.03, 0.26, 0.01, { hex: 0x33241f });
  b.box(x + 0.09, y - 0.018, 0.07, 0.2, 0.036, 0.01, { hex: 0x33241f });
}

/** Domed, tiled in whatever was left over from three other kitchens, and never quite cold. */
function oven(kit: RoomKit): void {
  const { b } = kit;
  const { x, z } = OVEN;
  const sides = 14;
  const band = (
    y: number,
    low: number,
    high: number,
    h: number,
    colours: readonly number[],
  ): void => {
    for (let i = 0; i < sides; i += 1) {
      const [p, q] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
      const at = (angle: number, r: number, up: number): readonly [number, number, number] => [
        x + Math.sin(angle) * r,
        up,
        z + Math.cos(angle) * r,
      ];
      b.quad(at(p, low, y), at(q, low, y), at(q, high, y + h), at(p, high, y + h), {
        hex: colours[i % colours.length] ?? CLAY,
      });
    }
  };
  band(0, 1, 1, 0.86, [CLAY, 0xb9552f]);
  b.tin(x, 0.86, z, 1.06, 1.06, 0.09, { hex: MILK }, { sides });
  band(0.95, 0.98, 0.98, 0.22, [COBALT, MILK]);
  band(1.17, 0.98, 0.93, 0.2, [PINK, MARIGOLD, TURQUOISE]);
  band(1.37, 0.93, 0.8, 0.2, [MILK, COBALT]);
  band(1.57, 0.8, 0.58, 0.18, [TURQUOISE, PINK, MARIGOLD]);
  band(1.75, 0.58, 0.24, 0.13, [MARIGOLD, RED]);
  b.tin(x, 1.86, z, 0.2, 0.17, HEIGHT - 1.86, { hex: CLAY }, { sides: 9 });
  b.tin(x, 2.7, z, 0.23, 0.23, 0.08, { hex: MARIGOLD }, { sides: 9 });
  // The mouth, on the customers' side.
  b.at(x, 0.95, z - 0.96, Math.PI, () => {
    b.box(0, 0, 0, 0.96, 0.62, 0.16, { hex: CLAY });
    b.box(0, 0.62, 0, 0.66, 0.1, 0.16, { hex: CLAY });
    b.panel(0, 0.06, 0.085, 0.74, 0.44, { hex: 0x3a1208, glow: 1 });
    b.panel(0, 0.5, 0.085, 0.5, 0.09, { hex: 0x3a1208, glow: 1 });
    for (const [at, wide, tall, hex] of [
      [-0.2, 0.26, 0.32, 0xe8501c],
      [0.16, 0.3, 0.4, 0xe8501c],
      [-0.02, 0.3, 0.44, 0xff8a1f],
      [-0.18, 0.15, 0.2, 0xffc23d],
      [0.14, 0.16, 0.26, 0xffc23d],
      [0, 0.12, 0.24, 0xfff0a8],
    ] as const) {
      const out = 0.09 + (0.5 - tall) * 0.03;
      b.triangle([at - wide / 2, 0.07, out], [at + wide / 2, 0.07, out], [at, 0.07 + tall, out], {
        hex,
        glow: 1.3,
      });
    }
    b.box(0, -0.05, 0.12, 1.06, 0.06, 0.34, { hex: MILK });
  });
  kit.solid(x - 1, z - 1, x + 1, z + 1);
  // The peel, leaning where the next person will knock it over.
  limb(b, [-1.12, 0.05, 10.55], [-1.12, 1.9, 10.85], [0.022, 0.022], { hex: PINE }, 5);
  b.box(-1.12, 1.88, 10.86, 0.3, 0.42, 0.03, { hex: PINE });
}

function counter(kit: RoomKit): void {
  const { b, wood } = kit;
  const { x, z, w } = COUNTER;
  b.at(x, 0, z, Math.PI, () => {
    kit.counter(w, 0.66, 1.04, { hex: MILK }, PINE);
    // Tiles, laid by eye.
    const [columns, rows, size] = [22, 4, 0.215];
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const [px, y] = [(column - (columns - 1) / 2) * 0.238, 0.13 + row * 0.215];
        const star = (row + column) % 2 === 0;
        b.panel(px, y, 0.345, size, size - 0.015, { hex: star ? COBALT : MILK });
        const [r, cy] = [star ? 0.075 : 0.055, y + 0.1];
        const inner = { hex: star ? MARIGOLD : hue(column + row) };
        b.quad(
          [px, cy - r, 0.35],
          [px + r, cy, 0.35],
          [px, cy + r, 0.35],
          [px - r, cy, 0.35],
          inner,
        );
      }
    }
    b.at(-1.75, 1.05, 0, 0, () => {
      b.box(0, 0.06, 0, 0.9, 0.38, 0.4, { hex: RED });
      b.box(0, 0, 0, 0.84, 0.06, 0.36, { hex: wood.dark });
      b.box(0, 0.44, 0, 0.94, 0.03, 0.42, { hex: wood.chrome });
      for (const at of [-0.3, -0.1, 0.1, 0.3]) kit.cup(at, 0.47, 0, hue(Math.round(at * 10) + 3));
    });
    kit.till(-0.4, 1.05, 0, 0);
    // A clay pot of café de olla, with the ladle in it.
    b.tin(-0.98, 1.05, 0, 0.12, 0.17, 0.12, { hex: CLAY }, { sides: 10, top: null });
    b.tin(-0.98, 1.17, 0, 0.17, 0.13, 0.1, { hex: CLAY }, { sides: 10, top: { hex: 0x2e1a12 } });
    limb(b, [-0.98, 1.24, 0], [-0.86, 1.48, 0.02], [0.012, 0.012], { hex: PINE }, 4);
    // Bags, folded, ready.
    for (let i = 0; i < 4; i += 1)
      b.box(0.62, 1.05 + i * 0.025, 0, 0.3, 0.02, 0.24, { hex: hue(i) });
    // The cake somebody ordered and has not dared to collect.
    b.tin(1.75, 1.05, 0, 0.06, 0.24, 0.1, { hex: MILK }, { sides: 12 });
    b.tin(1.75, 1.15, 0, 0.21, 0.21, 0.13, { hex: PINK }, { sides: 12, top: { hex: 0xfff7ec } });
    b.tin(1.75, 1.28, 0, 0.14, 0.14, 0.11, { hex: 0xfff7ec }, { sides: 12 });
    b.tin(1.75, 1.39, 0, 0.03, 0.012, 0.08, { hex: RED }, { sides: 6 });
  });
  kit.solid(x - w / 2, z - 0.36, x + w / 2, z + 0.38);
}

/** Three steps of bread down the middle of the shop. Everybody goes round it at least twice. */
function island(kit: RoomKit): void {
  const { b } = kit;
  const { x, z } = ISLAND;
  const long = 2.1;
  const paint = { hex: PINE };
  b.box(x, 0, z, 1.24, 0.1, long + 0.06, { hex: COBALT });
  b.box(x, 0.1, z, 1.16, 0.52, long, { hex: TURQUOISE });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i += 1) {
      b.box(x + side * 0.585, 0.17, z + (i - 1) * 0.68, 0.02, 0.38, 0.58, { hex: MARIGOLD });
    }
  }
  b.box(x, 0.62, z, 1.3, 0.04, long + 0.1, paint);
  b.box(x, 0.66, z, 0.36, 0.42, long, { hex: PINK });
  b.box(x, 1.08, z, 0.6, 0.04, long + 0.1, paint);
  const kinds = ['concha', 'horn', 'concha', 'pig', 'concha', 'horn'] as const;
  kinds.forEach((kind, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const at = z + (Math.floor(i / 2) - 1) * 0.68;
    tray(kit, { x: x + side * 0.42, y: 0.66, z: at }, kind, i);
  });
  for (let i = 0; i < 3; i += 1)
    tray(kit, { x, y: 1.12, z: z + (i - 1) * 0.68 }, i === 1 ? 'horn' : 'concha', i + 3);
  kit.solid(x - 0.65, z - long / 2 - 0.05, x + 0.65, z + long / 2 + 0.05);
}

/** Down the left-hand wall: the cabinet, and the trays and tongs. */
function cabinet(kit: RoomKit): void {
  const { b } = kit;
  const [from, to] = [3.1, 6.7];
  const [middle, long] = [(from + to) / 2, to - from];
  b.at(WIDTH / 2, 0, middle, -Math.PI / 2, () => {
    b.box(0, 0, 0.24, long, 0.5, 0.48, { hex: TURQUOISE });
    for (let i = 0; i < 4; i += 1)
      b.box((i - 1.5) * 0.9, 0.08, 0.485, 0.8, 0.34, 0.02, { hex: LIME });
    b.box(0, 2.14, 0.24, long + 0.1, 0.1, 0.54, { hex: COBALT });
    for (let i = 0; i <= 3; i += 1)
      b.box((i - 1.5) * 1.18, 0.5, 0.24, 0.06, 1.64, 0.48, { hex: COBALT });
    b.panel(0, 0.5, 0.02, long, 1.64, { hex: MILK });
    for (const [row, y] of [0.5, 1.02, 1.54].entries()) {
      b.box(0, y, 0.22, long, 0.035, 0.42, { hex: PINE });
      for (let bay = 0; bay < 3; bay += 1) {
        kit.goods((bay - 1) * 1.18, y + 0.035, 0.2, 1.08, 0.33, 0.32, {
          art: (row + bay) % 2 === 0 ? 'strip' : 'stripTwo',
          glow: 0.95,
        });
      }
    }
    b.box(0, 2.26, 0.26, 1.9, 0.58, 0.04, { hex: COBALT });
    b.panel(0, 2.29, 0.285, 1.84, 0.52, { art: 'board', glow: 1 });
  });
  kit.solid(WIDTH / 2 - 0.52, from, WIDTH / 2, to);
}

/** The people who are not here, and the starter, which is: it was theirs. */
function altar(kit: RoomKit): void {
  const { b } = kit;
  kit.onWall('east', () => {
    const at = ALTAR_Z - DEPTH / 2;
    b.box(at, 1.12, 0.14, 1.5, 0.06, 0.28, { hex: MARIGOLD });
    b.box(at, 1.5, 0.02, 0.68, 0.9, 0.04, { hex: MARIGOLD });
    b.panel(at, 1.53, 0.045, 0.62, 0.83, { art: 'poster', glow: 1 });
    for (const [x, tall, hex] of [
      [-0.62, 0.2, RED],
      [-0.46, 0.14, MILK],
      [0.46, 0.17, LIME],
      [0.62, 0.22, PINK],
    ] as const) {
      b.tin(at + x, 1.18, 0.16, 0.04, 0.04, tall, { hex }, { sides: 7 });
      b.tin(at + x, 1.18 + tall, 0.16, 0.02, 0, 0.07, { hex: 0xffd36a, glow: 1.3 }, { sides: 5 });
    }
    for (let i = 0; i < 11; i += 1) {
      const angle = Math.PI * (i / 10);
      const [px, py] = [at - Math.cos(angle) * 0.62, 1.72 + Math.sin(angle) * 0.86];
      b.tin(
        px,
        py - 0.05,
        0.05,
        0.05,
        0.075,
        0.09,
        { hex: i % 2 === 0 ? 0xff8a1f : 0xffb52e },
        { sides: 6 },
      );
    }
    // The starter, 1974, in its jar.
    b.tin(at, 1.18, 0.16, 0.08, 0.085, 0.17, { hex: 0xf3e6c8 }, { sides: 9, top: { hex: RED } });
  });
}

/** Cut paper on a string, from wall to wall. */
function paper(kit: RoomKit, z: number, first: number): void {
  const { b } = kit;
  const count = 14;
  const wide = (WIDTH - 0.3) / count;
  const height = (x: number): number => HEIGHT - 0.12 - 0.2 * (1 - (x / (WIDTH / 2)) ** 2);
  for (let i = 0; i < count; i += 1) {
    const x = -WIDTH / 2 + 0.15 + (i + 0.5) * wide;
    const y = height(x);
    const half = wide / 2 - 0.02;
    const paint = { hex: hue(i + first), glow: 0.95 };
    for (const side of [-1, 1]) {
      const at = z + side * 0.004;
      const s = side * half;
      b.quad([x - s, y - 0.25, at], [x + s, y - 0.25, at], [x + s, y, at], [x - s, y, at], paint);
      for (const third of [-1, 0, 1]) {
        const cx = x + (third * half * 2) / 3;
        b.triangle(
          [cx - s / 3, y - 0.25, at],
          [cx, y - 0.33, at],
          [cx + s / 3, y - 0.25, at],
          paint,
        );
      }
      // What has been cut out of it.
      b.quad(
        [x - s * 0.4, y - 0.13, at + side * 0.003],
        [x, y - 0.19, at + side * 0.003],
        [x + s * 0.4, y - 0.13, at + side * 0.003],
        [x, y - 0.07, at + side * 0.003],
        { hex: MILK, glow: 0.95 },
      );
    }
  }
}

function pinata(kit: RoomKit, x: number, y: number, z: number): void {
  const { b } = kit;
  b.box(x, y + 0.2, z, 0.012, HEIGHT - y - 0.2, 0.012, { hex: 0x33241f });
  b.tin(x, y - 0.15, z, 0.12, 0.2, 0.14, { hex: PINK }, { sides: 9, under: { hex: MARIGOLD } });
  b.tin(x, y - 0.01, z, 0.2, 0.1, 0.18, { hex: MARIGOLD }, { sides: 9 });
  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * Math.PI * 2;
    const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
    limb(
      b,
      [x + dx * 0.13, y + dy * 0.13, z],
      [x + dx * 0.44, y + dy * 0.44, z],
      [0.085, 0.005],
      { hex: hue(i) },
      6,
    );
  }
}

function furnish(kit: RoomKit): void {
  const { b } = kit;
  shell(kit);
  oven(kit);
  counter(kit);
  island(kit);
  cabinet(kit);
  altar(kit);

  TABLES.forEach((z, i) => {
    kit.table(TABLE_X, z, { w: 0.86, d: 0.74 });
    // Oilcloth, with a stripe.
    b.box(TABLE_X, 0.753, z, 0.9, 0.006, 0.78, { hex: hue(i + 1) });
    for (const side of [-1, 1])
      b.box(TABLE_X + side * 0.28, 0.757, z, 0.08, 0.005, 0.78, { hex: MILK });
    kit.chair(TABLE_X, z - 0.67, 0, hue(i));
    kit.chair(TABLE_X, z + 0.67, Math.PI, hue(i + 3));
    b.tin(TABLE_X - 0.28, 0.76, z, 0.035, 0.045, 0.11, { hex: COBALT }, { sides: 7 });
    kit.leaves(TABLE_X - 0.28, 0.84, z, 0.2, 5);
    kit.pendant(TABLE_X, z, 2.3, hue(i + 2));
  });
  // By the window, under the candles.
  kit.table(2.75, ALTAR_Z, { w: 0.74, d: 0.74 });
  b.box(2.75, 0.753, ALTAR_Z, 0.78, 0.006, 0.78, { hex: LIME });
  kit.chair(2.08, ALTAR_Z, Math.PI / 2, RED);
  kit.cup(2.62, 0.76, ALTAR_Z + 0.22, PINK);

  // The bench where tomorrow is made.
  b.box(BENCH.x, 0, BENCH.z, 1.9, 0.86, 0.72, { hex: COBALT });
  b.box(BENCH.x, 0.86, BENCH.z, 2, 0.06, 0.82, { hex: PINE });
  b.box(BENCH.x + 0.1, 0.921, BENCH.z, 1.4, 0.004, 0.6, { hex: 0xfffaf0 });
  kit.solid(BENCH.x - 1.25, BENCH.z - 0.41, BENCH.x + 1, BENCH.z + 0.41);
  for (let i = 0; i < 5; i += 1) {
    b.tin(
      BENCH.x - 0.5 + i * 0.2,
      0.925,
      BENCH.z - 0.16,
      0.08,
      0.05,
      0.07,
      { hex: 0xf6e3bd },
      { sides: 8 },
    );
  }
  b.tin(BENCH.x + 0.1, 0.925, BENCH.z + 0.14, 0.2, 0.12, 0.11, { hex: 0xf6e3bd }, { sides: 9 });
  limb(
    b,
    [BENCH.x - 0.75, 0.97, BENCH.z - 0.1],
    [BENCH.x - 0.62, 0.97, BENCH.z + 0.26],
    [0.04, 0.04],
    { hex: PINE },
    7,
  );
  for (const [x, z, tall] of [
    [-3.65, 10.6, 0.62],
    [-3.15, 10.65, 0.5],
  ] as const) {
    b.tin(x, 0, z, 0.24, 0.2, tall, { hex: 0xefe2c4 }, { sides: 9, top: { hex: 0xfffaf0 } });
    kit.solid(x - 0.22, z - 0.22, x + 0.22, z + 0.22);
  }
  // Somebody could otherwise get behind the counter between the oven and the bench.
  b.box(-1.5, 0, BENCH.z, 0.5, 0.86, 0.06, { hex: MARIGOLD });
  kit.solid(-1.75, BENCH.z - 0.05, -0.9, BENCH.z + 0.05);

  for (const [i, z] of [2.1, 5.9, 7.5].entries()) paper(kit, z, i * 2);
  pinata(kit, 2.35, 2.5, 6.9);
  for (const x of [0.3, 1.9, 3.3]) kit.pendant(x, COUNTER.z - 0.05, 2.5, hue(Math.round(x * 2)));

  kit.shopfront({ hex: MARIGOLD });
  kit.ceiling(0xfbe3bd);
  // Clay tiles and cream ones, set as diamonds would be if anybody had had the time.
  const size = 0.5;
  for (let row = 0; row * size < DEPTH; row += 1) {
    for (let column = 0; column * size < WIDTH; column += 1) {
      if ((row + column) % 2 !== 0) continue;
      const [x, z] = [-WIDTH / 2 + (column + 0.5) * size, (row + 0.5) * size];
      const r = size / 2;
      b.quad([x, 0.004, z + r], [x + r, 0.004, z], [x, 0.004, z - r], [x - r, 0.004, z], {
        hex: (row + column) % 4 === 0 ? 0xf3ddb4 : 0x3f9d98,
      });
    }
  }
  kit.floor(1, { hex: 0xc9694a });
}

/** Two hands, one concha, and the moon it was made under. */
const hands: ArtPainter = (c, w, h) => {
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#2b2a72');
  sky.addColorStop(0.6, '#8b2f86');
  sky.addColorStop(1, '#f0603f');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 16; i += 1) {
    c.save();
    c.translate(w / 2, 74);
    c.rotate((i / 16) * Math.PI * 2);
    c.fillStyle = i % 2 === 0 ? '#ffc93c' : '#ff8a2a';
    c.beginPath();
    c.moveTo(-7, -44);
    c.lineTo(0, i % 2 === 0 ? -74 : -62);
    c.lineTo(7, -44);
    c.fill();
    c.restore();
  }
  disc(c, '#ffe9b0', w / 2, 74, 46);
  // The concha.
  disc(c, '#c98242', w / 2, 80, 34, 0.86);
  disc(c, '#f78fb3', w / 2, 75, 32, 0.84);
  c.strokeStyle = '#fff2e2';
  c.lineWidth = 3;
  for (const bend of [-26, -13, 0, 13, 26]) {
    c.beginPath();
    c.moveTo(w / 2, 100);
    c.quadraticCurveTo(w / 2 + bend * 1.3, 76, w / 2 + bend, 53 + Math.abs(bend) * 0.24);
    c.stroke();
  }
  // The hands, from either side.
  for (const side of [-1, 1]) {
    c.fillStyle = side < 0 ? '#8a4b2c' : '#c07a4a';
    c.beginPath();
    c.moveTo(w / 2 + side * 100, h);
    c.quadraticCurveTo(w / 2 + side * 78, 112, w / 2 + side * 40, 104);
    c.quadraticCurveTo(w / 2 + side * 8, 100, w / 2 + side * 5, 112);
    c.quadraticCurveTo(w / 2 + side * 26, 128, w / 2 + side * 44, h);
    c.fill();
    pill(c, side < 0 ? '#1fa7a0' : '#ffc93c', w / 2 + side * 72 - 32, h - 17, 64, 20, 6);
  }
  // Agaves in the corners, and the hill with the tower on it behind them.
  for (const x of [26, w - 26]) {
    for (let i = -4; i <= 4; i += 1) {
      c.fillStyle = i % 2 === 0 ? '#2f9e6e' : '#58c08a';
      c.beginPath();
      c.moveTo(x - 6, h);
      c.lineTo(x + i * 9, h - 44 + Math.abs(i) * 6);
      c.lineTo(x + 6, h);
      c.fill();
    }
  }
  c.strokeStyle = '#ffd9c9';
  c.lineWidth = 2;
  for (const x of [w - 34, w - 26, w - 18]) {
    c.beginPath();
    c.moveTo(w - 26 + (x - (w - 26)) * 1.4, 78);
    c.lineTo(w - 26 + (x - (w - 26)) * 0.6, 52);
    c.lineTo(x, 30);
    c.stroke();
  }
  fill(c, '#ffd9c9', w - 36, 50, 20, 3);
  // A hummingbird that has smelled it.
  c.fillStyle = '#34d1c4';
  c.beginPath();
  c.moveTo(66, 48);
  c.lineTo(36, 38);
  c.lineTo(18, 54);
  c.lineTo(40, 54);
  c.fill();
  c.fillStyle = '#9ac43c';
  c.beginPath();
  c.moveTo(48, 44);
  c.lineTo(22, 14);
  c.lineTo(38, 42);
  c.fill();
  disc(c, '#34d1c4', 62, 46, 7);
  fill(c, '#231c40', 68, 45, 17, 2);
  disc(c, '#231c40', 64, 44, 1.6);
};

const bread =
  (plain: boolean): ArtPainter =>
  (c, w, h) => {
    fill(c, plain ? '#fff0d2' : '#ffe6ef', 0, 0, w, h);
    fill(c, plain ? '#f2c879' : '#f3a9c2', 0, h - 8, w, 8);
    for (let i = 0; i < 6; i += 1) {
      const x = 16 + i * 30;
      if (plain) {
        // Horns, and little sugar pigs.
        if (i % 2 === 0) {
          c.strokeStyle = '#c27f39';
          c.lineWidth = 11;
          c.lineCap = 'round';
          c.beginPath();
          c.arc(x, h - 12, 10, Math.PI * 1.08, Math.PI * 1.92);
          c.stroke();
        } else {
          pill(c, '#8a4e27', x - 12, h - 27, 22, 13, 6);
          disc(c, '#8a4e27', x + 11, h - 23, 6);
          for (const leg of [-9, 3]) fill(c, '#8a4e27', x + leg, h - 16, 5, 8);
        }
      } else {
        disc(c, '#c98242', x, h - 16, 13, 0.75);
        disc(
          c,
          ['#f57fa8', '#ffd45e', '#fff7ea', '#7a4526'][i % 4] ?? '#f57fa8',
          x,
          h - 20,
          12,
          0.72,
        );
        c.strokeStyle = i % 4 === 2 ? 'rgba(200,130,66,0.7)' : 'rgba(255,255,255,0.75)';
        c.lineWidth = 1.4;
        for (const bend of [-7, 0, 7]) {
          c.beginPath();
          c.moveTo(x, h - 12);
          c.quadraticCurveTo(x + bend * 1.4, h - 20, x + bend, h - 27);
          c.stroke();
        }
      }
    }
  };

const founder: ArtPainter = (c, w, h) => {
  fill(c, '#f6dfb4', 0, 0, w, h);
  disc(c, '#f0c987', w / 2, 46, 34);
  // Doña Chelo, in the apron she is said to have been born in.
  pill(c, css(PINK), w / 2 - 25, 62, 50, 44, 16);
  pill(c, '#fff7ec', w / 2 - 15, 68, 30, 34, 5);
  disc(c, '#a5683f', w / 2, 46, 15, 1.1);
  disc(c, '#d9d4cf', w / 2, 34, 16, 0.6);
  disc(c, '#d9d4cf', w / 2, 24, 7);
  for (const side of [-1, 1]) disc(c, '#3a241a', w / 2 + side * 6, 47, 1.7);
  c.strokeStyle = '#7a3a28';
  c.lineWidth = 1.6;
  c.beginPath();
  c.arc(w / 2, 50, 6, 0.4, Math.PI - 0.4);
  c.stroke();
  fill(c, css(COBALT), 0, h - 17, w, 17);
  write(c, 'she never slept in', w / 2, h - 8, {
    font: `700 9px ${HAND}`,
    colour: '#fff3dc',
    align: 'center',
    max: w - 6,
  });
};

const board: ArtPainter = (c, w, h) => {
  fill(c, css(PINK), 0, 0, w, h);
  c.strokeStyle = '#ffd45e';
  c.lineWidth = 4;
  c.strokeRect(5, 5, w - 10, h - 10);
  const how = { align: 'center', max: w - 20 } as const;
  write(c, 'PAN', w / 2, 31, { ...how, font: `700 34px ${HAND}`, colour: '#fff3dc' });
  write(c, 'DULCE', w / 2, 61, { ...how, font: `700 24px ${HAND}`, colour: '#ffd45e' });
  write(c, 'y lattes, $6', w / 2, 90, { ...how, font: `700 14px ${SANS}`, colour: '#fff3dc' });
};

const fascia: ArtPainter = (c, w, h, { plan }) => {
  const { ink, ground } = plan.front.sign;
  fill(c, ground, 0, 0, w, h);
  for (let i = 0; i < 32; i += 1) {
    c.fillStyle = css(hue(i + 1));
    c.beginPath();
    c.moveTo(i * 16, 0);
    c.lineTo(i * 16 + 16, 0);
    c.lineTo(i * 16 + 8, 12);
    c.fill();
  }
  // The moon at one end and breakfast at the other.
  disc(c, '#ffd45e', 52, 46, 24);
  disc(c, ground, 63, 40, 21);
  disc(c, '#c98242', w - 56, 50, 28, 0.8);
  disc(c, '#f57fa8', w - 56, 45, 26, 0.78);
  c.strokeStyle = '#fff3dc';
  c.lineWidth = 2.5;
  for (const bend of [-15, 0, 15]) {
    c.beginPath();
    c.moveTo(w - 56, 64);
    c.quadraticCurveTo(w - 56 + bend * 1.4, 44, w - 56 + bend, 29);
    c.stroke();
  }
  write(c, plan.name, w / 2 - 2, 38, {
    font: `700 42px ${fontOf(plan)}`,
    colour: ink,
    align: 'center',
    max: 300,
  });
  write(c, 'PANADERÍA Y CAFÉ, DESDE LAS 3 A.M.', w / 2 - 2, 67, {
    font: `700 13px ${SANS}`,
    colour: '#ffd45e',
    align: 'center',
    max: 300,
  });
};

export const CAFE_PLAN: CafePlan = Object.freeze({
  id: 'night-shift',
  name: 'Night Shift',
  size: Object.freeze({ width: WIDTH, depth: DEPTH, height: HEIGHT }),
  ambient: [0.56, 0.52, 0.5] as const,
  lamps: Object.freeze([
    {
      x: OVEN.x,
      y: 1.35,
      z: OVEN.z - 1.25,
      reachM: 1.7,
      power: 0.9,
      tint: [1, 0.62, 0.3] as const,
    },
    ...TABLES.map((z) => ({ x: TABLE_X, y: 2.05, z, reachM: 1.5, power: 0.5, tint: WARM })),
    ...[0.3, 1.9, 3.3].map((x) => ({
      x,
      y: 2.1,
      z: COUNTER.z - 0.3,
      reachM: 1.5,
      power: 0.4,
      tint: WARM,
    })),
    { x: 0, y: 2.7, z: 4.3, reachM: 2.2, power: 0.5, tint: WARM },
    { x: 3.7, y: 1.5, z: ALTAR_Z, reachM: 1.1, power: 0.5, tint: [1, 0.75, 0.4] as const },
  ]),
  counter: Object.freeze({ x: 1.6, z: COUNTER.z - 0.95, reachM: 1.7 }),
  counterPrompt: 'to pay for your tray, or order',
  staff: Object.freeze([
    {
      id: 'grocer',
      x: 1.75,
      z: COUNTER.z + 0.75,
      headingRad: Math.PI,
      says: Object.freeze([
        'Buenas! The store by day, the bread by night. Sleep is for people with investors.',
        'Take a tray, take the tongs. If you touch it, you have married it.',
        'Latte, six dollars. The coffee from the pot is five and it is better. I said nothing.',
      ]),
    },
    {
      id: 'nightCoder',
      x: BENCH.x,
      z: BENCH.z + 0.75,
      headingRad: Math.PI,
      says: Object.freeze([
        'I came in for a concha during an outage. That was in March.',
        'Dough is a long-running process. You cannot kill it. You can only fold it.',
      ]),
    },
  ] as const),
  guests: Object.freeze([
    { id: 'securityOfficer', x: TABLE_X, z: 4.45 - 0.67, headingRad: 0, seated: true },
    { id: 'muralist', x: -2.3, z: 4.45, headingRad: -Math.PI / 2 },
    { id: 'vinylSeller', x: 2.35, z: 4.75, headingRad: Math.PI / 2 },
  ] as const),
  tagline: 'Somebody has to be up.',
  menu: Object.freeze([
    LATTE,
    {
      item: 'coffee',
      name: 'Café de olla',
      line: 'Cinnamon, clove, a pot older than you.',
      price: 5,
    },
    {
      item: 'food',
      art: 'bun',
      name: 'Concha',
      line: 'Pink. The other colours are for beginners.',
      price: 3,
    },
    { item: 'food', art: 'bun', name: 'Marranito', line: 'A gingerbread pig. He knows.', price: 3 },
    { item: 'food', art: 'toast', name: 'Molletes', line: 'Beans, cheese, forgiveness.', price: 9 },
  ] as const),
  front: Object.freeze({
    width: 6.4,
    body: PINK,
    trim: MARIGOLD,
    door: TURQUOISE,
    awning: [0xfff3dc, 0x1fa7a0] as const,
    posts: 1,
    planters: true,
    sign: { ink: '#fff3dc', ground: '#2b2a72' },
    lettering: 'hand',
  } as const),
  art: Object.freeze({
    mural: hands,
    strip: bread(false),
    stripTwo: bread(true),
    poster: founder,
    board,
    fascia,
  }),
  furnish,
});
