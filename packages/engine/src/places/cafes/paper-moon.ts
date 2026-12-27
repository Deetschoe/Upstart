/** Paper Moon Books: a bookshop with a till made of books, and a moon you can sit in at the end. */

import { css, dice, disc, fill, fontOf, SANS, SERIF, write, type ArtPainter } from '../cafe-art.js';
import type { CafePlan } from '../cafe-plan.js';
import { LATTE } from '../catalogue.js';
import type { Point } from '../place-builder.js';
import { WARM, type RoomKit } from '../room-kit.js';

const WIDTH = 7.8;
const DEPTH = 13;
const HEIGHT = 4;

const MIDNIGHT = 0x27305c;
const PLUM = 0x5a3558;
const MOON = 0xf8e7b0;
const GOLD = 0xd8ab52;
const LAMP = 0x2f8a72;
const PAPER = 0xc9a274;
const CREAM = 0xf0e4cc;
const walnut = { region: 'wood', hex: 0x9a6c50 } as const;
const deep = { region: 'wood', hex: 0x6d4838 } as const;

const SPINES = [
  0xc2574a, 0x2f6f73, 0xd9a441, 0x3d4f7a, 0x7a9a62, 0x8a5a7a, 0xe2d6bd, 0xb56a3c, 0x4a3b5c,
] as const;

/** The way through to the reading room is cut out of a wall of books. */
const ARCH = Object.freeze({ z: 6.1, thick: 0.56, halfGap: 1.15, high: 2.95 });
const TILL = Object.freeze({ x: 2.35, z: 3.7, long: 2.6 });
const TABLE = Object.freeze({ x: -1.4, z: 8.85, w: 0.92, long: 2.9 });
const CRESCENT = Object.freeze({ x: 0.75, z: 11.75 });

/** A run of shelves on a wall, from the floor up. `x` is along the wall. */
function shelves(kit: RoomKit, x: number, wide: number, tall: number, seed: number, low = 0): void {
  const { b } = kit;
  const deepM = 0.32;
  const step = 0.38;
  b.box(x, low, deepM / 2 - 0.04, wide, 0.12, deepM + 0.06, deep);
  for (const side of [-1, 1]) {
    b.box(x + side * (wide / 2 - 0.025), low, deepM / 2, 0.05, tall, deepM, walnut);
  }
  let row = 0;
  for (let y = low + 0.12; y + step <= low + tall + 0.01; y += step) {
    const pieces = Math.max(1, Math.round((wide - 0.1) / 1.15));
    const each = (wide - 0.1) / pieces;
    for (let i = 0; i < pieces; i += 1) {
      const half = (seed + row + i) % 2;
      const px = x - wide / 2 + 0.05 + each * (i + 0.5);
      const [y0, y1, z] = [y, y + step - 0.045, deepM - 0.07];
      // Half of the picture is one shelf of books. Which half, and which way round, varies.
      const flip = (seed * 3 + row + i) % 3 === 0;
      b.quad(
        [px - each / 2, y0, z],
        [px + each / 2, y0, z],
        [px + each / 2, y1, z],
        [px - each / 2, y1, z],
        { region: 'books' },
        [flip ? 1 : 0, half * 0.5 + 0.03, flip ? 0 : 1, half * 0.5 + 0.49],
      );
    }
    b.box(x, y + step - 0.045, deepM / 2, wide - 0.06, 0.045, deepM, walnut);
    row += 1;
  }
}

/** One of four section names, on a brass-edged board. */
function section(kit: RoomKit, x: number, y: number, z: number, which: number): void {
  const { b } = kit;
  const [w, h] = [1.15, 0.33];
  b.box(x, y - 0.025, z, w + 0.05, h + 0.05, 0.03, { hex: GOLD });
  const [u, v] = [(which % 2) / 2, which < 2 ? 0.5 : 0];
  b.quad(
    [x - w / 2, y, z + 0.018],
    [x + w / 2, y, z + 0.018],
    [x + w / 2, y + h, z + 0.018],
    [x - w / 2, y + h, z + 0.018],
    { art: 'stripTwo' },
    [u, v, u + 0.5, v + 0.5],
  );
}

/** Books lying flat, a little out of true, the way they end up. */
function pile(
  kit: RoomKit,
  x: number,
  y: number,
  z: number,
  count: number,
  seed: number,
  wide = 0.24,
): number {
  const roll = dice(seed);
  let top = y;
  for (let i = 0; i < count; i += 1) {
    const thick = 0.035 + roll() * 0.035;
    const turn = (roll() - 0.5) * 0.5;
    const hex = SPINES[Math.floor(roll() * SPINES.length)] ?? PLUM;
    const at = top;
    kit.b.at(x, 0, z, turn, () => {
      kit.b.box(0, at, 0, wide * (0.8 + roll() * 0.2), thick, wide * 0.72, { hex });
    });
    top += thick;
  }
  return top;
}

/** The till. Every remaindered copy of the same four books, with a plank over them. */
function till(kit: RoomKit): void {
  const { b } = kit;
  const high = 1.06;
  b.at(TILL.x, 0, TILL.z, -Math.PI / 2, () => {
    b.box(0, 0, -0.1, TILL.long - 0.06, high - 0.05, 0.4, deep);
    const roll = dice(77);
    const columns = 9;
    const each = TILL.long / columns;
    for (let column = 0; column < columns; column += 1) {
      const x = -TILL.long / 2 + each * (column + 0.5);
      let y = 0;
      while (y < high - 0.07) {
        const thick = Math.min(0.06 + roll() * 0.055, high - 0.05 - y);
        const hex = SPINES[Math.floor(roll() * SPINES.length)] ?? PLUM;
        const out = roll() * 0.05;
        b.box(x, y, 0.2 + out / 2, each - 0.012, thick - 0.006, 0.24 + out, { hex });
        // A label on the spine of the fat ones.
        if (thick > 0.09)
          b.box(x, y + thick * 0.3, 0.325 + out, each * 0.5, thick * 0.35, 0.006, { hex: CREAM });
        y += thick;
      }
    }
    b.box(0, high - 0.05, 0.05, TILL.long + 0.12, 0.06, 0.78, walnut);
    kit.till(-0.12, high + 0.01, 0.02, 0);
    b.at(0.8, high + 0.01, -0.02, 0, () => {
      b.box(0, 0.07, 0, 0.66, 0.34, 0.4, { hex: PLUM });
      b.box(0, 0, 0, 0.6, 0.07, 0.34, { hex: 0x2c2a2b });
      b.box(0, 0.41, 0, 0.7, 0.03, 0.44, { hex: GOLD });
      for (const x of [-0.2, 0, 0.2]) kit.cup(x, 0.44, 0, CREAM);
    });
    cat(kit, -0.82, high + 0.01, 0.05);
  });
  kit.solid(TILL.x - 0.4, TILL.z - TILL.long / 2, TILL.x + 0.36, TILL.z + TILL.long / 2);
}

/** Index. She is on the payroll. */
function cat(kit: RoomKit, x: number, y: number, z: number): void {
  const { b } = kit;
  const fur = { hex: 0x3d3a44 };
  const pale = { hex: 0xf0e4cc };
  b.box(x, y, z, 0.5, 0.02, 0.34, { hex: 0xb9493a });
  b.tin(x, y + 0.02, z, 0.17, 0.12, 0.13, fur, { sides: 9 });
  b.tin(x + 0.03, y + 0.15, z, 0.12, 0.05, 0.04, fur, { sides: 9 });
  b.tin(x + 0.16, y + 0.03, z + 0.05, 0.08, 0.06, 0.11, fur, { sides: 7 });
  for (const dz of [0.01, 0.09]) {
    b.tin(x + 0.16, y + 0.13, z + dz, 0.022, 0.002, 0.05, fur, { sides: 4 });
  }
  b.box(x + 0.235, y + 0.05, z + 0.05, 0.012, 0.03, 0.05, pale);
  // The tail, round the front.
  for (let i = 0; i < 5; i += 1) {
    const angle = -1.3 + i * 0.5;
    b.box(
      x + Math.sin(angle) * 0.17,
      y + 0.02,
      z + Math.cos(angle) * 0.17,
      0.09,
      0.05,
      0.05,
      i === 4 ? pale : fur,
    );
  }
}

function archOfBooks(kit: RoomKit): void {
  const { b } = kit;
  const { z, thick, halfGap, high } = ARCH;
  const wide = WIDTH / 2 - halfGap;
  for (const yaw of [Math.PI, 0]) {
    b.at(0, 0, z + (yaw === 0 ? -0.02 : 0.02), yaw, () => {
      for (const side of [-1, 1]) {
        shelves(kit, side * (halfGap + wide / 2), wide, 3.94, side + 3 + (yaw === 0 ? 1 : 0));
      }
      // Across the top, one long shelf holding the sky up.
      b.box(0, high, 0.14, halfGap * 2, 0.09, 0.34, walnut);
      b.quad(
        [-halfGap, high + 0.09, 0.22],
        [halfGap, high + 0.09, 0.22],
        [halfGap, high + 0.46, 0.22],
        [-halfGap, high + 0.46, 0.22],
        { region: 'books' },
        [0, 0.03, 1, 0.49],
      );
      b.box(0, high + 0.46, 0.14, halfGap * 2, HEIGHT - high - 0.46, 0.3, deep);
      section(kit, 0, high + 0.6, 0.31, yaw === 0 ? 3 : 2);
    });
  }
  for (const side of [-1, 1]) {
    b.box(side * (halfGap - 0.02), 0, z, 0.06, high + 0.02, thick + 0.12, walnut);
    kit.solid(
      Math.min(side * halfGap, (side * WIDTH) / 2),
      z - thick / 2 - 0.06,
      Math.max(side * halfGap, (side * WIDTH) / 2),
      z + thick / 2 + 0.06,
      3.6,
    );
  }
}

/** Green shades in a row down the long table. */
function deskLamp(kit: RoomKit, x: number, z: number): void {
  const { b } = kit;
  const y = 0.755;
  b.tin(x, y, z, 0.085, 0.07, 0.025, { hex: GOLD }, { sides: 9 });
  b.box(x, y + 0.02, z, 0.02, 0.27, 0.02, { hex: GOLD });
  b.box(x, y + 0.29, z, 0.13, 0.075, 0.3, { hex: LAMP, glow: 0.95 });
  b.box(x, y + 0.365, z, 0.07, 0.03, 0.24, { hex: LAMP, glow: 0.8 });
  b.box(x, y + 0.272, z, 0.1, 0.02, 0.26, { hex: 0xfff0b8, glow: 1.25 });
}

function readingTable(kit: RoomKit): void {
  const { b } = kit;
  const { x, z, w, long } = TABLE;
  b.box(x, 0.695, z, w, 0.06, long, walnut);
  b.box(x, 0.6, z, w - 0.16, 0.1, long - 0.2, deep);
  b.box(x, 0.752, z, w - 0.2, 0.006, long - 0.2, { hex: 0x3f6b58 });
  for (const side of [-1, 1]) {
    b.box(x, 0, z + side * (long / 2 - 0.25), w - 0.3, 0.6, 0.1, deep);
    b.box(x, 0, z + side * (long / 2 - 0.25), w - 0.1, 0.07, 0.16, deep);
  }
  kit.solid(x - w / 2, z - long / 2, x + w / 2, z + long / 2, 0.76);
  kit.tableTop(x, 0.76, z, w, long);
  for (const dz of [-0.72, 0.72]) {
    for (const side of [-1, 1]) {
      kit.chair(x + side * 0.72, z + dz, (-side * Math.PI) / 2, side > 0 ? PLUM : 0x7a4a36);
    }
  }
  for (const dz of [-1.25, 0, 1.25]) deskLamp(kit, x, z + dz);
  pile(kit, x + 0.18, 0.758, z + 0.3, 4, 4, 0.22);
  // Left open, face down, which is a crime here.
  b.at(x - 0.2, 0.758, z - 0.27, 0.4, () => {
    b.box(-0.075, 0, 0, 0.14, 0.02, 0.2, { hex: 0xc2574a });
    b.box(0.075, 0, 0, 0.14, 0.02, 0.2, { hex: 0xb24a3e });
    b.box(0, 0.02, 0, 0.03, 0.02, 0.2, { hex: 0xc2574a });
  });
}

/** Two circles, one bitten out of the other, cut from the same board as the ones at a fair. */
function moon(kit: RoomKit): void {
  const { b } = kit;
  const outer = { x: 0, y: 1.5, r: 1.42 };
  const inner = { x: 0.44, y: 1.6, r: 1.175 };
  const [front, back] = [0.17, -0.17];
  const face = { hex: MOON, glow: 1.02 };
  const edge = { hex: 0xe0bf74 };
  b.at(CRESCENT.x, 0, CRESCENT.z, Math.PI, () => {
    // Both arcs run from the lower tip round the fat side to the upper one, in step.
    const apart = Math.hypot(inner.x - outer.x, inner.y - outer.y);
    const lineOut = Math.acos((outer.r ** 2 + apart ** 2 - inner.r ** 2) / (2 * outer.r * apart));
    const lineIn = Math.acos((inner.r ** 2 + apart ** 2 - outer.r ** 2) / (-2 * inner.r * apart));
    const bite = Math.atan2(inner.y - outer.y, inner.x - outer.x);
    const steps = 26;
    const on = (circle: typeof outer, half: number, t: number): readonly [number, number] => {
      const angle = bite + half + t * (Math.PI * 2 - half * 2);
      return [circle.x + Math.cos(angle) * circle.r, circle.y + Math.sin(angle) * circle.r];
    };
    for (let i = 0; i < steps; i += 1) {
      const [t0, t1] = [i / steps, (i + 1) / steps];
      const [ox0, oy0] = on(outer, lineOut, t0);
      const [ox1, oy1] = on(outer, lineOut, t1);
      const [ix0, iy0] = on(inner, lineIn, t0);
      const [ix1, iy1] = on(inner, lineIn, t1);
      const at = (x: number, y: number, z: number): Point => [x, y, z];
      // Counter-clockwise round the moon, so outside is on the right of the way we go.
      b.quad(
        at(ox0, oy0, front),
        at(ox1, oy1, front),
        at(ix1, iy1, front),
        at(ix0, iy0, front),
        face,
      );
      b.quad(at(ox1, oy1, back), at(ox0, oy0, back), at(ix0, iy0, back), at(ix1, iy1, back), edge);
      b.quad(
        at(ox0, oy0, back),
        at(ox1, oy1, back),
        at(ox1, oy1, front),
        at(ox0, oy0, front),
        edge,
      );
      b.quad(at(ix1, iy1, back), at(ix0, iy0, back), at(ix0, iy0, front), at(ix1, iy1, front), {
        hex: 0xf3dc9c,
      });
    }
    // Asleep, and pleased about it.
    const ink = { hex: 0x9a6a3c };
    const z = front + 0.008;
    for (let i = 0; i < 5; i += 1) {
      const angle = Math.PI * (1.12 + i * 0.19);
      b.box(
        -0.98 + Math.cos(angle) * 0.12,
        1.86 + Math.sin(angle) * 0.07,
        z,
        0.05,
        0.028,
        0.012,
        ink,
      );
    }
    for (let i = 0; i < 5; i += 1) {
      const angle = Math.PI * (1.15 + i * 0.13);
      b.box(
        -0.9 + Math.cos(angle) * 0.17,
        1.24 + Math.sin(angle) * 0.1,
        z,
        0.055,
        0.03,
        0.012,
        ink,
      );
    }
    b.box(-1.08, 1.4, z, 0.13, 0.08, 0.01, { hex: 0xf0ae84, glow: 1 });
    // Feet, or it would roll.
    for (const x of [-0.5, 0.5]) b.box(x, 0, 0, 0.12, 0.24, 0.62, deep);
    b.box(0, 0, 0, 1.5, 0.07, 0.5, deep);
  });
  // In the lowest part of the bite, which is chair height because somebody measured.
  kit.seat(CRESCENT.x - 0.44, CRESCENT.z, Math.PI);
  kit.solid(CRESCENT.x - 1.3, CRESCENT.z - 0.2, CRESCENT.x + 1.4, CRESCENT.z + 0.25, 0.7);
}

function star(kit: RoomKit, x: number, y: number, z: number, r: number, yaw = 0): void {
  const { b } = kit;
  const paint = { hex: 0xffe7a0, glow: 1.1 };
  b.at(x, y, z, yaw, () => {
    const point = (i: number): Point => {
      const angle = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const out = i % 2 === 0 ? r : r * 0.42;
      return [Math.cos(angle) * out, Math.sin(angle) * out, 0];
    };
    for (let i = 0; i < 10; i += 1) {
      b.triangle([0, 0, 0], point(i), point(i + 1), paint);
      b.triangle([0, 0, 0], point(i + 1), point(i), paint);
    }
    if (y < HEIGHT - 0.3) b.box(0, r, 0, 0.012, HEIGHT - y - r, 0.012, { hex: 0x8a8fb0 });
  });
}

/** On a brass rail, for the shelf nobody dusts. */
function ladder(kit: RoomKit, along: number): void {
  const { b } = kit;
  const high = 2.72;
  b.box(0.35, high, 0.4, 4.6, 0.04, 0.04, { hex: GOLD });
  // Leans away from the shelf at the foot, in two flights of straight pieces.
  const steps = 8;
  for (let i = 0; i < steps; i += 1) {
    const y = (i / steps) * high;
    const z = 0.95 - (i / steps) * 0.5;
    for (const side of [-1, 1])
      b.box(along + side * 0.23, y, z, 0.05, high / steps + 0.02, 0.09, walnut);
    if (i > 0) b.box(along, y, z, 0.42, 0.04, 0.1, walnut);
  }
}

/** Wrapped in brown paper, chosen by the first line only. */
function blindDates(kit: RoomKit, x: number, z: number): void {
  const { b } = kit;
  b.tin(x, 0.7, z, 0.58, 0.58, 0.05, walnut, { sides: 16 });
  b.tin(x, 0.05, z, 0.07, 0.07, 0.66, deep, { sides: 8, top: null });
  b.tin(x, 0, z, 0.36, 0.1, 0.08, deep, { sides: 10 });
  const parcels = [
    [-0.28, 0.16, 0.3],
    [0.26, 0.2, -0.4],
    [0.02, -0.3, 1.2],
    [-0.27, -0.15, -0.2],
    [0.29, -0.12, 0.5],
  ] as const;
  parcels.forEach(([dx, dz, turn], i) => {
    b.at(x + dx, 0.75, z + dz, turn, () => {
      for (let up = 0; up < 1 + (i % 3); up += 1) {
        b.box(0, up * 0.065, 0, 0.18, 0.06, 0.25, { hex: up % 2 === 0 ? PAPER : 0xb88f60 });
        b.box(0, up * 0.065, 0, 0.022, 0.064, 0.256, { hex: 0xd8506a });
      }
    });
  });
  b.box(x, 0.75, z, 0.03, 0.4, 0.03, deep);
  b.box(x, 1.12, z, 0.5, 0.64, 0.025, deep);
  for (const yaw of [Math.PI, 0]) {
    b.at(x, 1.14, z, yaw, () => {
      b.panel(0, 0, 0.02, 0.45, 0.6, { art: 'poster' });
    });
  }
  kit.solid(x - 0.5, z - 0.5, x + 0.5, z + 0.5, 0.8);
}

function floorLamp(kit: RoomKit, x: number, z: number): void {
  const { b } = kit;
  b.tin(x, 0, z, 0.17, 0.15, 0.04, { hex: GOLD }, { sides: 9 });
  b.box(x, 0.04, z, 0.03, 1.5, 0.03, { hex: GOLD });
  b.tin(
    x,
    1.45,
    z,
    0.26,
    0.15,
    0.3,
    { hex: 0xffdf9c, glow: 1.08 },
    {
      sides: 10,
      top: null,
      under: { hex: 0xfff0c0, glow: 1.25 },
    },
  );
  kit.solid(x - 0.12, z - 0.12, x + 0.12, z + 0.12, 0.6);
}

function furnish(kit: RoomKit): void {
  const { b } = kit;
  const wall = { hex: PLUM };
  const sky = { hex: MIDNIGHT };
  // From the arch on, the walls are night.
  const cut = ARCH.z;
  for (const side of ['west', 'east'] as const) {
    kit.onWall(side, () => {
      const deeper = side === 'east' ? 1 : -1;
      const local = (z: number): number => (z - DEPTH / 2) * deeper;
      b.tiledPanel(local(cut / 2), 0, 0, cut, HEIGHT, 1, wall);
      b.tiledPanel(local((cut + DEPTH) / 2), 0, 0, DEPTH - cut, HEIGHT, 1, sky);
      b.box(0, HEIGHT - 0.14, 0.05, DEPTH, 0.14, 0.12, deep);
      if (side === 'west') {
        for (const [z, seed] of [
          [3.55, 1],
          [4.85, 2],
        ] as const) {
          shelves(kit, local(z), 1.26, 2.8, seed);
        }
        section(kit, local(4.2), 2.95, 0.12, 0);
        for (const [z, seed] of [
          [7.25, 4],
          [8.6, 5],
          [9.95, 6],
        ] as const) {
          shelves(kit, local(z), 1.3, 2.8, seed);
        }
        section(kit, local(8.6), 2.95, 0.12, 1);
        b.at(local(8.2), 0, 0, 0, () => {
          ladder(kit, 0);
        });
        // By the window: what was lost, and by whom.
        b.box(local(1.55), 1.35, 0.02, 0.86, 1.12, 0.05, { hex: GOLD });
        b.panel(local(1.55), 1.39, 0.05, 0.78, 1.04, { art: 'posterTwo' });
        return;
      }
      // Behind the till: the menu, cups, and the books on hold since spring.
      b.box(local(3.7), 1.62, 0.03, 2.06, 1.33, 0.05, { hex: GOLD });
      b.panel(local(3.7), 1.65, 0.06, 1.98, 1.27, { art: 'menu', glow: 1 });
      b.at(local(3.7), 0, 0.24, 0, () => {
        kit.counter(2.9, 0.44, 0.9, deep, 0xd8c3a0);
        for (let i = 0; i < 6; i += 1)
          kit.cup(-1.2 + i * 0.13, 0.91, 0, i % 2 === 0 ? CREAM : GOLD);
        for (let i = 0; i < 4; i += 1)
          pile(kit, 0.1 + i * 0.32, 0.91, 0, 3 + (i % 3), 20 + i, 0.25);
      });
      shelves(kit, local(1.35), 1.3, 1.3, 8);
      pile(kit, local(1.1), 1.3, 0.16, 4, 41);
      kit.leaves(local(1.6), 1.3, 0.16, 0.45, 9);
      for (const [z, seed] of [
        [7.25, 9],
        [10.6, 10],
      ] as const) {
        shelves(kit, local(z), 1.3, 2.8, seed);
      }
      shelves(kit, local(8.95), 1.9, 0.95, 11);
      kit.poster(local(8.95), 1.4, 'posterMeetup', 0.62);
      pile(kit, local(8.4), 0.95, 0.16, 5, 43);
      pile(kit, local(9.5), 0.95, 0.16, 3, 44);
    });
  }
  const half = WIDTH / 2;
  kit.solid(-half, 2.9, -half + 0.34, 5.5);
  kit.solid(-half, 6.6, -half + 0.34, 10.6);
  kit.solid(half - 0.5, 2.2, half, 5.2);
  kit.solid(half - 0.34, 0.7, half, 2.0);
  kit.solid(half - 0.34, 6.6, half, 11.25);
  kit.solid(-half, 7.9, -half + 0.75, 8.5, 1.1);

  // The end wall is a sky, painted by hand, by somebody who ran out of blue.
  kit.onWall('back', () => {
    b.tiledPanel(0, 0, 0, WIDTH, HEIGHT, 1, sky);
    b.panel(0, 0, 0.02, WIDTH, HEIGHT, { art: 'mural', glow: 0.92 });
  });
  moon(kit);
  for (const [x, y, z, r, yaw] of [
    [-1.5, 2.95, 11.3, 0.2, 0.2],
    [-0.75, 3.35, 11.6, 0.14, -0.3],
    [2.35, 3.25, 11.4, 0.17, 0.1],
    [2.75, 2.6, 11.7, 0.13, 0.4],
    [-2.6, 3.2, 11.7, 0.15, 0],
    [0.55, 3.45, 9.4, 0.15, 0.3],
    [-2.1, 3.3, 8.2, 0.12, -0.2],
  ] as const) {
    star(kit, x, y, z, r, yaw);
  }

  archOfBooks(kit);
  till(kit);
  readingTable(kit);
  blindDates(kit, -1.75, 3.85);

  // Under the window: a table for two, and the only daylight in the place.
  kit.table(-2.55, 1.5, { w: 0.74, d: 0.74, hex: 0xb98a64 });
  kit.chair(-1.88, 1.5, -Math.PI / 2, LAMP);
  kit.chair(-3.22, 1.5, Math.PI / 2, LAMP);
  kit.cup(-2.4, 0.755, 1.72, CREAM);
  pile(kit, -2.75, 0.755, 1.3, 3, 51, 0.22);

  // The corner people come for and then fall asleep in.
  b.quad([0.85, 0.012, 10.35], [3.3, 0.012, 10.35], [3.3, 0.012, 7.35], [0.85, 0.012, 7.35], {
    region: 'rug',
    hex: 0xe6dcf0,
  });
  kit.armchair(2.75, 7.75, -Math.PI * 0.3, 0x8a3f52, GOLD);
  kit.armchair(2.55, 10.05, Math.PI, 0x35607a, MOON);
  floorLamp(kit, 3.2, 8.8);
  b.tin(2.5, 0.44, 8.8, 0.26, 0.26, 0.04, walnut, { sides: 11 });
  b.box(2.5, 0, 8.8, 0.06, 0.44, 0.06, deep);
  kit.solid(2.26, 8.56, 2.74, 9.04, 0.5);
  kit.cup(2.4, 0.48, 8.72, CREAM);
  pile(kit, 2.58, 0.48, 8.9, 2, 61, 0.2);
  // Books that did not fit, on the floor, where the good ones are.
  for (const [x, z, count, seed] of [
    [-3.2, 2.45, 9, 71],
    [3.3, 11.6, 11, 72],
    [-3.25, 11.1, 13, 73],
    [-2.85, 11.35, 7, 74],
    [1.45, 0.45, 8, 75],
  ] as const) {
    pile(kit, x, 0, z, count, seed, 0.32);
    kit.solid(x - 0.16, z - 0.14, x + 0.16, z + 0.14, 0.5);
  }

  kit.pendant(-1.75, 3.85, 2.45, GOLD);
  kit.pendant(-2.55, 1.5, 2.1, LAMP);
  for (const z of [2.45, 4.95]) kit.pendant(TILL.x - 0.1, z, 2.2, LAMP);

  kit.shopfront(wall);
  kit.ceiling(MIDNIGHT);
  // Gold leaf on the ceiling, in no constellation that exists.
  const roll = dice(5);
  for (let i = 0; i < 70; i += 1) {
    const [x, z] = [(roll() - 0.5) * (WIDTH - 0.6), 0.4 + roll() * (DEPTH - 0.8)];
    const r = 0.025 + roll() * 0.035;
    const y = HEIGHT - 0.01;
    b.quad([x - r, y, z], [x, y, z - r], [x + r, y, z], [x, y, z + r], { hex: 0xffe7a0, glow: 1 });
  }
  kit.floor(2, { region: 'wood', hex: 0xb8917a });
}

const night: ArtPainter = (c, w, h) => {
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1c2450');
  sky.addColorStop(0.6, '#3a3f7c');
  sky.addColorStop(1, '#7a5a92');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  const roll = dice(88);
  for (let i = 0; i < 80; i += 1) {
    disc(
      c,
      i % 6 === 0 ? '#ffe7a0' : 'rgba(255,255,255,0.75)',
      roll() * w,
      roll() * h * 0.7,
      0.6 + roll() * 1.1,
    );
  }
  // Clouds cut out of card, in layers, the near ones lighter.
  for (const [level, colour, seed] of [
    [0.76, '#5d5a9a', 3],
    [0.86, '#8a7fb6', 4],
    [0.97, '#c9bfdc', 5],
  ] as const) {
    const bump = dice(seed);
    for (let x = -10; x < w + 20; x += 21) {
      const y = h * level + bump() * 7;
      disc(c, colour, x, y, 14 + bump() * 7);
      fill(c, colour, x - 14, y, 32, h - y);
    }
  }
};

const sections: ArtPainter = (c, w, h) => {
  const names = ['FICTION', 'BUSINESS (FICTION)', 'READING ROOM', 'THE WAY OUT'];
  names.forEach((name, i) => {
    const [x, y] = [((i % 2) * w) / 2, i < 2 ? 0 : h / 2];
    fill(c, '#1f2748', x, y, w / 2, h / 2);
    write(c, name, x + w / 4, y + h / 4 + 1, {
      font: `700 13px ${SERIF}`,
      colour: '#f8e7b0',
      align: 'center',
      max: w / 2 - 10,
    });
  });
};

const blind: ArtPainter = (c, w, h) => {
  fill(c, css(PAPER), 0, 0, w, h);
  fill(c, '#d8506a', 0, 0, w, 5);
  fill(c, '#d8506a', 0, h - 5, w, 5);
  const lines: readonly (readonly [string, number, string])[] = [
    ['BLIND', 20, '#3a2418'],
    ['DATE', 20, '#3a2418'],
    ['with a book', 11, '#3a2418'],
    ['$9', 22, '#a8283f'],
    ['no returns', 10, '#3a2418'],
  ];
  let y = 11;
  for (const [text, size, colour] of lines) {
    write(c, text, w / 2, y + size * 0.6, {
      font: `800 ${String(size)}px ${SANS}`,
      colour,
      align: 'center',
      max: w - 12,
    });
    y += size * 1.13;
  }
};

const lost: ArtPainter = (c, w, h) => {
  fill(c, '#f6efda', 0, 0, w, h);
  fill(c, css(PLUM), 0, 0, w, 24);
  const middle = { align: 'center', max: w - 10 } as const;
  write(c, 'LOST', w / 2, 13, { ...middle, font: `800 17px ${SANS}`, colour: '#f8e7b0' });
  // The page, as last seen: from behind.
  c.save();
  c.translate(w / 2, 50);
  c.rotate(-0.12);
  fill(c, '#d8cdb0', -14, -18, 30, 38);
  fill(c, '#ffffff', -16, -20, 30, 38);
  for (let i = 0; i < 7; i += 1) fill(c, '#b9b2a2', -12, -15 + i * 4.6, i === 6 ? 11 : 22, 1.6);
  c.restore();
  write(c, 'PAGE 214', w / 2, 81, { ...middle, font: `800 13px ${SANS}`, colour: '#2f2a3a' });
  write(c, 'he was about', w / 2, 93, { ...middle, font: `600 9px ${SANS}`, colour: '#5a5262' });
  write(c, 'to tell her', w / 2, 103, { ...middle, font: `600 9px ${SANS}`, colour: '#5a5262' });
};

const fascia: ArtPainter = (c, w, h, { plan }) => {
  const { ink, ground } = plan.front.sign;
  fill(c, ground, 0, 0, w, h);
  const roll = dice(19);
  for (let i = 0; i < 46; i += 1) {
    disc(c, '#ffe7a0', roll() * w, roll() * h, 0.7 + roll() * 1.3);
  }
  fill(c, css(GOLD), 0, 0, w, 3);
  fill(c, css(GOLD), 0, h - 3, w, 3);
  disc(c, css(MOON), 50, h / 2, 28);
  disc(c, ground, 60, h / 2 - 4, 23);
  write(c, plan.name, w / 2 + 34, h / 2 - 5, {
    font: `700 42px ${fontOf(plan)}`,
    colour: ink,
    align: 'center',
    max: 370,
  });
  write(c, 'NEW, USED, OVERDUE   COFFEE', w / 2 + 34, h - 14, {
    font: `600 12px ${SANS}`,
    colour: css(GOLD),
    align: 'center',
  });
};

export const CAFE_PLAN: CafePlan = Object.freeze({
  id: 'paper-moon',
  name: 'Paper Moon Books',
  size: Object.freeze({ width: WIDTH, depth: DEPTH, height: HEIGHT }),
  ambient: [0.45, 0.42, 0.46] as const,
  lamps: Object.freeze([
    { x: -0.6, y: 2.6, z: 3.6, reachM: 2.4, power: 0.75, tint: WARM },
    { x: TILL.x - 0.2, y: 2.1, z: TILL.z, reachM: 1.8, power: 0.6, tint: WARM },
    { x: -2.55, y: 2.1, z: 1.5, reachM: 1.6, power: 0.6, tint: WARM },
    ...[-0.9, 0.9].map((dz) => ({
      x: TABLE.x,
      y: 1.5,
      z: TABLE.z + dz,
      reachM: 1.5,
      power: 0.7,
      tint: WARM,
    })),
    { x: 3, y: 1.7, z: 8.8, reachM: 1.9, power: 0.85, tint: WARM },
    { x: CRESCENT.x, y: 1.7, z: 10.9, reachM: 2, power: 0.75, tint: [1, 0.93, 0.74] as const },
  ]),
  counter: Object.freeze({ x: TILL.x - 0.95, z: TILL.z, reachM: 1.6 }),
  counterPrompt: 'to order at the till',
  staff: Object.freeze([
    {
      id: 'vinylSeller',
      x: 3.1,
      z: TILL.z,
      headingRad: -Math.PI / 2,
      says: Object.freeze([
        'The counter is holding itself up. So is the industry.',
        'A latte is six. You may read anything you do not fold.',
        'The moon at the back is free to sit in. It is made of paper. So is money.',
      ]),
    },
  ] as const),
  guests: Object.freeze([
    {
      id: 'promptPoet',
      x: TABLE.x - 0.72,
      z: TABLE.z + 0.72,
      headingRad: Math.PI / 2,
      seated: true,
    },
    { id: 'nimby', x: -2.95, z: 5.1, headingRad: -Math.PI / 2 },
    { id: 'skater', x: 2.75, z: 7.75, headingRad: -Math.PI * 0.3, seated: true },
  ] as const),
  tagline: 'It is only a paper moon. The rent is real.',
  menu: Object.freeze([
    LATTE,
    { item: 'coffee', name: 'First edition', line: 'Pour-over. Signed by the barista.', price: 7 },
    { item: 'coffee', name: 'The abridged', line: 'A short black. Same ending.', price: 4 },
    {
      item: 'food',
      art: 'bun',
      name: 'Moon bun',
      line: 'Waning. Somebody had a bite.',
      price: 6,
    },
    {
      item: 'food',
      art: 'toast',
      name: 'Marginalia',
      line: 'Toast with notes along the edge.',
      price: 9,
    },
  ] as const),
  front: Object.freeze({
    width: 6.4,
    body: MIDNIGHT,
    trim: GOLD,
    door: PLUM,
    awning: [MIDNIGHT, MOON] as const,
    posts: 3,
    planters: false,
    sign: { ink: '#f8e7b0', ground: '#1f2748' },
    lettering: 'serif',
  } as const),
  art: Object.freeze({
    mural: night,
    stripTwo: sections,
    poster: blind,
    posterTwo: lost,
    fascia,
  }),
  furnish,
});
