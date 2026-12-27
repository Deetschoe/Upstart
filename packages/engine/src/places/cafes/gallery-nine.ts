/**
 * Gallery Nine: a warehouse that was an art gallery until the lease. A shipping container makes
 * the coffee, one long table holds the startups, and the stairs are for Series A and above.
 */

import { css, disc, fill, fontOf, MONO, pill, SANS, write, type ArtPainter } from '../cafe-art.js';
import { limb } from '../cafe-limb.js';
import type { CafePlan } from '../cafe-plan.js';
import { LATTE } from '../catalogue.js';
import { WARM, WHITE, type RoomKit } from '../room-kit.js';

const WIDTH = 12.6;
const DEPTH = 13.4;
const HEIGHT = 5.4;

const STEEL = 0x25282c;
const ACID = 0xf2c318;
const RUSTED = 0xc4552d;
const DEEP_RUST = 0xa44322;
const CONCRETE = 0xb4b3ae;
const PLY = 0xdcbb88;
const TEAL = 0x2f8a86;
const PAPER = 0xf5f2ea;

const LONG = Object.freeze({ x: -1.15, from: 3, to: 7.8, wide: 1.1 });
const PLACES = [3.5, 4.5, 6.1, 7.3] as const;
/** The upstairs, which nobody has been asked to. */
const UPSTAIRS = Object.freeze({ z: 10.75, y: 3.05 });
const BOX = Object.freeze({ x0: -2.5, x1: 2.9, z: 11.05, h: 2.72 });
const BOX_X = (BOX.x0 + BOX.x1) / 2;
const PEN = Object.freeze({ x: 2.9, z0: 2.2, z1: 5.9 });
const PONG = Object.freeze({ x: -4.35, z: 4.05, w: 1.52, d: 2.74 });

const steel = { hex: STEEL } as const;

function shell(kit: RoomKit): void {
  const { b, night } = kit;
  const brick = { region: 'brick', hex: 0xf0ddd0 } as const;
  kit.onWall('west', () => {
    b.tiledPanel(0, 0, 0, DEPTH, HEIGHT, 1.6, brick);
  });
  kit.onWall('east', () => {
    b.tiledPanel(0, 0, 0, DEPTH, HEIGHT, 1.6, brick);
  });
  kit.onWall('back', () => {
    b.tiledPanel(0, 0, 0, WIDTH, HEIGHT, 1.6, brick);
    // The old factory window, over the upstairs. A few panes were replaced with whatever fitted.
    const [columns, rows, pane, tall] = [14, 4, 0.72, 0.46];
    const left = -(columns * pane) / 2;
    b.box(0, 3.24, 0.01, columns * pane + 0.16, rows * tall + 0.16, 0.04, steel);
    const sky = night
      ? [0x2b3560, 0x252e55, 0x1f274a, 0x1a2140]
      : [0xf4e6c6, 0xdfe7dd, 0xbfdcea, 0x9fcbe6];
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const patched = (column * 7 + row * 5) % 19 === 0;
        b.panel(left + (column + 0.5) * pane, 3.32 + row * tall, 0.035, pane - 0.05, tall - 0.05, {
          hex: patched ? ACID : (sky[row] ?? 0xffffff),
          glow: patched ? 0.8 : 1.05,
        });
      }
    }
  });
  kit.shopfront(brick);
  kit.onWall('front', () => {
    // These windows are twice as wide as the picture of the street, so it is hung twice.
    const across = WIDTH / 2 - 0.85 - 0.125;
    for (const side of [-1, 1]) {
      for (const half of [-1, 1]) {
        b.panel(side * (0.85 + across / 2) + (half * across) / 4, 0.6, 0, across / 2, 1.9, {
          art: 'view',
          glow: night ? 0.85 : 1.05,
        });
      }
    }
    b.box(0, 2.62, 0.05, WIDTH, 0.2, 0.12, steel);
    b.box(-3.6, 3.12, 0.03, 2.6, 1.7, 0.06, steel);
    b.panel(-3.6, 3.17, 0.065, 2.5, 1.6, { art: 'mural', glow: 0.95 });
    b.box(3.2, 3.25, 0.02, 1.14, 1.5, 0.05, steel);
    b.panel(3.2, 3.29, 0.05, 1.06, 1.42, { art: 'posterTwo', glow: 0.95 });
  });
  // Trusses, and a silver duct with nowhere better to go.
  for (const z of [2.6, 5.6, 8.6]) {
    b.box(0, HEIGHT - 0.2, z, WIDTH, 0.16, 0.14, steel);
    b.box(0, HEIGHT - 1, z, WIDTH, 0.1, 0.1, steel);
    for (let i = 0; i < 8; i += 1) {
      const [x0, x1] = [-WIDTH / 2 + (i * WIDTH) / 8, -WIDTH / 2 + ((i + 1) * WIDTH) / 8];
      const [low, high] = [HEIGHT - 0.95, HEIGHT - 0.2];
      limb(
        b,
        [x0, i % 2 === 0 ? low : high, z],
        [x1, i % 2 === 0 ? high : low, z],
        [0.035, 0.035],
        steel,
        4,
      );
    }
  }
  const duct = { hex: 0xc3cbd0 };
  limb(b, [4.5, HEIGHT - 0.6, 0], [4.5, HEIGHT - 0.6, UPSTAIRS.z], [0.3, 0.3], duct, 10);
  for (const z of [1.2, 4.1, 7.1, 9.8]) {
    limb(
      b,
      [4.5, HEIGHT - 0.6, z - 0.05],
      [4.5, HEIGHT - 0.6, z + 0.05],
      [0.34, 0.34],
      { hex: 0x9ca6ac },
      10,
    );
  }
}

function upstairs(kit: RoomKit): void {
  const { b } = kit;
  const deep = DEPTH - UPSTAIRS.z;
  const middle = UPSTAIRS.z + deep / 2;
  b.tiledFloor(0, UPSTAIRS.y, middle, WIDTH, deep, 1, { hex: 0x5b5148 }, 'down');
  b.tiledFloor(0, UPSTAIRS.y + 0.18, middle, WIDTH, deep, 1, { hex: PLY });
  b.box(0, UPSTAIRS.y - 0.04, UPSTAIRS.z, WIDTH, 0.26, 0.12, steel);
  for (const y of [0.55, 1.05]) b.box(0, UPSTAIRS.y + y, UPSTAIRS.z, WIDTH, 0.045, 0.045, steel);
  for (let i = 0; i <= 12; i += 1) {
    const x = -WIDTH / 2 + 0.05 + (i * (WIDTH - 0.1)) / 12;
    b.box(x, UPSTAIRS.y + 0.2, UPSTAIRS.z, 0.04, 0.86, 0.04, steel);
  }
  // What the floor upstairs says about itself, in tubes.
  b.box(3.7, UPSTAIRS.y + 0.24, UPSTAIRS.z - 0.05, 2.5, 0.8, 0.05, { hex: 0x15171b });
  b.at(3.7, UPSTAIRS.y + 0.26, UPSTAIRS.z - 0.08, Math.PI, () => {
    b.panel(0, 0, 0, 2.42, 0.74, { art: 'stripTwo', glow: 1.2 });
  });
  for (const x of [-3.7, 3.9]) {
    b.box(x, 0, UPSTAIRS.z + 0.02, 0.2, UPSTAIRS.y, 0.2, steel);
    kit.solid(x - 0.1, UPSTAIRS.z - 0.08, x + 0.1, UPSTAIRS.z + 0.12);
  }

  // The stairs, along the right-hand wall, with a chain across the bottom of them.
  const [x, first, count] = [-WIDTH / 2 + 0.58, 6.9, 12];
  const run = (UPSTAIRS.z - first) / count;
  const rise = (UPSTAIRS.y + 0.18) / count;
  for (let i = 0; i < count; i += 1) {
    b.box(x, (i + 1) * rise - 0.06, first + (i + 0.5) * run, 1, 0.06, run + 0.04, {
      hex: PLY,
    });
  }
  for (const side of [-0.52, 0.52]) {
    limb(
      b,
      [x + side, 0.05, first],
      [x + side, UPSTAIRS.y + 0.05, UPSTAIRS.z],
      [0.09, 0.09],
      { hex: ACID },
      4,
    );
    b.box(x + side, 0, first - 0.05, 0.06, 1.1, 0.06, { hex: ACID });
  }
  limb(
    b,
    [x + 0.52, 1.05, first],
    [x + 0.52, UPSTAIRS.y + 1.1, UPSTAIRS.z],
    [0.03, 0.03],
    { hex: ACID },
    4,
  );
  limb(b, [x - 0.52, 0.95, first - 0.05], [x, 0.82, first - 0.05], [0.02, 0.02], steel, 4);
  limb(b, [x, 0.82, first - 0.05], [x + 0.52, 0.95, first - 0.05], [0.02, 0.02], steel, 4);
  b.box(x, 0.5, first - 0.07, 0.62, 0.36, 0.03, { hex: PAPER });
  b.at(x, 0.52, first - 0.09, Math.PI, () => {
    b.panel(0, 0, 0, 0.58, 0.32, { art: 'board', glow: 1 });
  });
  kit.solid(x - 0.6, first - 0.1, x + 0.6, UPSTAIRS.z);
}

/** Twenty feet of it, which is still more kitchen than most people here have at home. */
function container(kit: RoomKit): void {
  const { b, wood } = kit;
  const wide = BOX.x1 - BOX.x0;
  const deep = DEPTH - BOX.z;
  const ridges = (y: number, h: number): void => {
    const count = Math.round(wide / 0.2);
    for (let i = 0; i < count; i += 1) {
      const out = i % 2 === 0 ? 0.05 : 0;
      b.box(BOX.x0 + ((i + 0.5) * wide) / count, y, BOX.z - out / 2, wide / count, h, 0.1 + out, {
        hex: i % 2 === 0 ? RUSTED : DEEP_RUST,
      });
    }
  };
  ridges(0.1, 0.9);
  ridges(2.3, 0.42);
  const frame = { hex: 0x7d3218 };
  b.box(BOX_X, 0, BOX.z, wide + 0.1, 0.12, 0.2, frame);
  b.box(BOX_X, BOX.h - 0.08, BOX.z, wide + 0.1, 0.14, 0.2, frame);
  b.box(BOX_X, 2.24, BOX.z, wide + 0.1, 0.08, 0.18, frame);
  for (const x of [BOX.x0, BOX.x1]) {
    b.box(x, 0, BOX.z, 0.16, BOX.h, 0.2, frame);
    b.box(x, 0, BOX.z + deep / 2, 0.08, BOX.h, deep, { hex: DEEP_RUST });
  }
  b.tiledFloor(BOX_X, BOX.h - 0.06, BOX.z + deep / 2, wide, deep, 1, { hex: 0xe9e4d8 }, 'down');
  // The side of the box, propped open, is the awning.
  for (let i = 0; i < 26; i += 1) {
    const x = BOX.x0 + 0.1 + ((i + 0.5) * (wide - 0.2)) / 26;
    const half = (wide - 0.2) / 52;
    const hex = i % 2 === 0 ? RUSTED : DEEP_RUST;
    const [near, far] = [BOX.z - 0.08, BOX.z - 0.92];
    b.quad(
      [x + half, 2.52, far],
      [x - half, 2.52, far],
      [x - half, 2.3, near],
      [x + half, 2.3, near],
      { hex },
    );
    b.quad(
      [x - half, 2.52, far],
      [x + half, 2.52, far],
      [x + half, 2.3, near],
      [x - half, 2.3, near],
      { hex },
    );
  }
  b.box(BOX_X, 2.5, BOX.z - 0.93, wide - 0.1, 0.06, 0.06, { hex: ACID });
  for (const x of [BOX.x0 + 0.12, BOX.x1 - 0.12]) {
    limb(b, [x, 1.25, BOX.z - 0.05], [x, 2.5, BOX.z - 0.9], [0.02, 0.02], steel, 4);
  }

  // The counter is the sill of the opening.
  b.box(BOX_X, 1.02, BOX.z - 0.08, wide - 0.1, 0.07, 0.66, { hex: PLY });
  b.at(BOX_X, 1.09, BOX.z - 0.05, Math.PI, () => {
    b.at(1.55, 0, 0, 0, () => {
      b.box(0, 0.06, 0, 0.95, 0.4, 0.42, { hex: STEEL });
      b.box(0, 0, 0, 0.88, 0.06, 0.38, { hex: wood.chrome });
      b.box(0, 0.16, 0.215, 0.8, 0.05, 0.02, { hex: ACID });
      b.box(0, 0.46, 0, 0.98, 0.03, 0.44, { hex: wood.chrome });
      for (const x of [-0.32, -0.16, 0, 0.16, 0.32]) kit.cup(x, 0.49, 0, PAPER);
    });
    b.at(-1.5, 0, 0, 0, () => {
      b.box(0, 0, 0, 1.32, 0.05, 0.46, steel);
      b.box(0, 0.05, 0, 1.28, 0.38, 0.4, { hex: PAPER }, { art: 'strip', glow: 1 });
      b.box(0, 0.43, 0, 1.34, 0.03, 0.44, steel);
    });
    kit.till(0.15, 0, 0, 0);
  });
  kit.solid(BOX.x0 - 0.1, BOX.z - 0.42, BOX.x1 + 0.1, BOX.z + 0.12);
  kit.solid(BOX.x0 - 0.06, BOX.z, BOX.x0 + 0.06, DEPTH);
  kit.solid(BOX.x1 - 0.06, BOX.z, BOX.x1 + 0.06, DEPTH);

  kit.onWall('back', () => {
    // Local x runs the other way.
    b.tiledPanel(-BOX_X, 0, 0.03, wide, BOX.h, 1, { hex: 0xf1ece0 });
    b.box(-BOX_X, 0, 0.3, wide - 0.2, 0.92, 0.5, { hex: 0x3a4146 });
    b.box(-BOX_X, 0.92, 0.32, wide - 0.2, 0.05, 0.56, { hex: wood.chrome });
    b.box(-BOX_X, 1.24, 0.05, 1.84, 1.16, 0.04, steel);
    b.panel(-BOX_X, 1.27, 0.08, 1.76, 1.1, { art: 'menu', glow: 1.05 });
    for (const side of [-1, 1]) {
      for (const y of [1.42, 1.9]) {
        b.box(-BOX_X + side * 1.75, y, 0.16, 1.4, 0.04, 0.28, steel);
        kit.goods(-BOX_X + side * 1.75, y + 0.04, 0.15, 1.3, 0.28, 0.2, {
          region: side < 0 ? 'jars' : 'boxes',
        });
      }
    }
  });
  kit.solid(BOX.x0, DEPTH - 0.6, BOX.x1, DEPTH);
}

function longTable(kit: RoomKit): void {
  const { b } = kit;
  const long = LONG.to - LONG.from;
  const middle = (LONG.from + LONG.to) / 2;
  b.box(LONG.x, 0.69, middle, LONG.wide, 0.065, long, { hex: PLY });
  b.box(LONG.x, 0.757, middle, 0.16, 0.012, long - 0.3, steel);
  for (const z of [LONG.from + 0.3, middle, LONG.to - 0.3]) {
    for (const side of [-1, 1]) {
      limb(
        b,
        [LONG.x + side * 0.45, 0, z],
        [LONG.x - side * 0.3, 0.69, z],
        [0.035, 0.035],
        { hex: ACID },
        4,
      );
    }
  }
  kit.solid(LONG.x - LONG.wide / 2, LONG.from, LONG.x + LONG.wide / 2, LONG.to, 0.76);
  kit.tableTop(LONG.x, 0.755, middle, LONG.wide, long);
  const hues = [STEEL, TEAL, STEEL, RUSTED];
  PLACES.forEach((z, i) => {
    kit.chair(LONG.x + 0.85, z, -Math.PI / 2, hues[i] ?? STEEL);
    kit.chair(LONG.x - 0.85, z, Math.PI / 2, hues[3 - i] ?? STEEL);
  });
  // Power comes down from the roof, because the floor sockets were "a phase two".
  for (const z of [4.2, 6.6]) {
    limb(b, [LONG.x, HEIGHT - 1, z], [LONG.x, 1.5, z], [0.018, 0.018], { hex: RUSTED }, 4);
    b.box(LONG.x, 1.32, z, 0.13, 0.2, 0.13, { hex: ACID });
  }
  // Everybody's, and what they drink out of.
  const machines = [
    [0.27, 3.5, -1, 0x4a5058],
    [-0.27, 3.5, 1, 0xc9d0d4],
    [-0.18, 4.5, 1, 0x5a6270],
    [-0.18, 7.3, 1, 0xc9d0d4],
  ] as const;
  for (const [x, z, faces, hex] of machines) {
    kit.laptop(LONG.x + x, 0.757, z, (faces * Math.PI) / 2, hex);
    kit.cup(LONG.x + x + faces * 0.05, 0.757, z + 0.36, PAPER);
  }
  // Nine stickers' worth of dead startup, one still in its box.
  b.box(LONG.x + 0.1, 0.757, 5.4, 0.3, 0.16, 0.22, { hex: 0xb98a58 });
  b.box(LONG.x + 0.1, 0.917, 5.4, 0.07, 0.004, 0.22, { hex: PAPER });
}

/** Two bats, one net, and since the reorganisation a desk. */
function pingPong(kit: RoomKit): void {
  const { b } = kit;
  const { x, z, w, d } = PONG;
  b.box(x, 0.7, z, w, 0.055, d, { hex: 0x24618c });
  const white = { hex: PAPER };
  for (const side of [-1, 1]) {
    b.box(x + side * (w / 2 - 0.02), 0.752, z, 0.035, 0.006, d, white);
    b.box(x, 0.752, z + side * (d / 2 - 0.02), w, 0.006, 0.035, white);
    b.box(x + side * 0.55, 0, z - 0.9, 0.06, 0.7, 0.06, steel);
    b.box(x + side * 0.55, 0, z + 0.9, 0.06, 0.7, 0.06, steel);
  }
  b.box(x, 0.752, z, 0.02, 0.006, d, white);
  b.box(x, 0.755, z, w + 0.2, 0.14, 0.02, { hex: 0xd6dcdf });
  for (const side of [-1, 1]) b.box(x + side * (w / 2 + 0.1), 0.7, z, 0.03, 0.22, 0.03, steel);
  kit.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0.76);
  kit.tableTop(x, 0.755, z, w, d);
  for (const [at, hex] of [
    [z - 0.75, ACID],
    [z + 0.75, TEAL],
  ] as const) {
    kit.chair(x + w / 2 + 0.3, at, -Math.PI / 2, hex);
    kit.chair(x - w / 2 - 0.3, at, Math.PI / 2, hex);
  }
  b.at(x - 0.25, 0.757, z + 0.28, 0.6, () => {
    b.tin(0, 0, 0, 0.085, 0.085, 0.015, { hex: 0xc0392b }, { sides: 10 });
    b.box(0, 0, 0.12, 0.03, 0.02, 0.11, { hex: PLY });
  });
  b.tin(x + 0.12, 0.757, z + 0.2, 0.012, 0.02, 0.035, white, { sides: 6 });
  kit.cup(x - 0.4, 0.757, z - 1.1, TEAL);
}

/** The meeting room. It had glass, until somebody walked into it during a demo. */
function meetingRoom(kit: RoomKit): void {
  const { b } = kit;
  const { x, z0, z1 } = PEN;
  const right = WIDTH / 2;
  const wide = right - x;
  const gate = z1 - 1.4;
  for (const z of [z0, gate, z1]) b.box(x, 0, z, 0.06, 2.3, 0.06, steel);
  b.box(x, 2.3, (z0 + z1) / 2, 0.06, 0.06, z1 - z0 + 0.09, steel);
  // Seen from right behind it, the frame cuts the room in four.
  for (let z = z0; z < z1 + 0.1; z += 0.6) kit.hung.push({ x, y: 2, z });
  for (const z of [z0, z1]) {
    b.box(x + wide / 2, 2.3, z, wide, 0.06, 0.06, steel);
    b.box(x + wide / 2, 0, z, wide, 0.7, 0.05, { hex: PLY });
    kit.solid(x - 0.05, z - 0.05, right, z + 0.05, 1.3);
  }
  b.box(x, 0, (z0 + gate) / 2, 0.05, 0.7, gate - z0, { hex: PLY });
  kit.solid(x - 0.05, z0, x + 0.05, gate, 1.3);
  kit.table(4.35, 3.95, { w: 1, d: 0.74, hex: PAPER });
  kit.chair(4.35, 3.28, 0, TEAL);
  kit.chair(4.35, 4.62, Math.PI, TEAL);
  kit.laptop(4.35, 0.755, 3.9, 0, 0x4a5058);
  kit.onWall('east', () => {
    const at = 4.05 - DEPTH / 2;
    b.box(at, 0.85, 0.02, 1.62, 1.72, 0.05, { hex: 0x9ca6ac });
    b.panel(at, 0.9, 0.05, 1.54, 1.62, { art: 'poster', glow: 1 });
    b.box(at, 0.82, 0.09, 1.2, 0.03, 0.1, { hex: 0x9ca6ac });
  });
}

function beanbag(kit: RoomKit, x: number, z: number, headingRad: number, hex: number): void {
  const { b } = kit;
  kit.seat(x, z, headingRad);
  b.at(x, 0, z, headingRad, () => {
    const bag = { hex };
    b.tin(0, 0, -0.04, 0.42, 0.5, 0.2, bag, { sides: 10, top: null });
    b.tin(0, 0.2, -0.04, 0.5, 0.36, 0.23, bag, { sides: 10 });
    b.tin(0, 0.38, -0.3, 0.3, 0.12, 0.42, bag, { sides: 9 });
  });
  kit.solid(x - 0.4, z - 0.4, x + 0.4, z + 0.4, 0.44);
}

function bicycle(kit: RoomKit, along: number, y: number, hex: number): void {
  const { b } = kit;
  const tyre = 0.33;
  const at = 0.16;
  for (const side of [-0.52, 0.52]) {
    for (let i = 0; i < 12; i += 1) {
      const [p, q] = [(i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2];
      limb(
        b,
        [along + side + Math.cos(p) * tyre, y + Math.sin(p) * tyre, at],
        [along + side + Math.cos(q) * tyre, y + Math.sin(q) * tyre, at],
        [0.022, 0.022],
        steel,
        4,
      );
    }
  }
  const paint = { hex };
  const points = {
    back: [along - 0.52, y, at],
    front: [along + 0.52, y, at],
    crank: [along - 0.06, y - 0.03, at],
    saddle: [along - 0.2, y + 0.5, at],
    head: [along + 0.36, y + 0.5, at],
  } as const;
  for (const [from, to] of [
    ['back', 'crank'],
    ['back', 'saddle'],
    ['crank', 'saddle'],
    ['crank', 'head'],
    ['saddle', 'head'],
    ['head', 'front'],
  ] as const) {
    limb(b, points[from], points[to], [0.022, 0.022], paint, 4);
  }
  b.box(along - 0.22, y + 0.52, at, 0.24, 0.05, 0.1, steel);
  b.box(along + 0.38, y + 0.6, at, 0.05, 0.04, 0.34, steel);
  b.box(along + 0.02, y + 0.42, 0.06, 0.05, 0.05, 0.14, steel);
}

function lounge(kit: RoomKit): void {
  const { b } = kit;
  beanbag(kit, 5.2, 7.2, -Math.PI * 0.7, ACID);
  beanbag(kit, 5.4, 8.9, -Math.PI / 2, TEAL);
  beanbag(kit, 3.7, 8.6, Math.PI * 0.6, RUSTED);
  // A cable drum for a table.
  b.tin(4.5, 0, 7.95, 0.38, 0.38, 0.05, { hex: PLY }, { sides: 12 });
  b.tin(4.5, 0.05, 7.95, 0.2, 0.2, 0.33, { hex: 0x8a6a48 }, { sides: 10 });
  b.tin(4.5, 0.38, 7.95, 0.38, 0.38, 0.05, { hex: PLY }, { sides: 12 });
  kit.solid(4.2, 7.65, 4.8, 8.25, 0.43);
  kit.cup(4.6, 0.43, 7.85, TEAL);
  kit.onWall('east', () => {
    // The seat of the wall is the street end: +x of it is deeper into the room.
    bicycle(kit, 7.4 - DEPTH / 2, 2.3, ACID);
    bicycle(kit, 9.3 - DEPTH / 2, 2.75, TEAL);
  });
  // Trees in oil drums.
  for (const [x, z, hex, tall] of [
    [5.75, 10.1, TEAL, 1.9],
    [-5.7, 1.1, ACID, 1.7],
    [5.6, 1.1, RUSTED, 1.4],
  ] as const) {
    b.tin(x, 0, z, 0.29, 0.29, 0.8, { hex }, { sides: 12, top: { hex: 0x3b2a20 } });
    for (const y of [0.26, 0.52]) b.tin(x, y, z, 0.31, 0.31, 0.03, { hex }, { sides: 12 });
    kit.solid(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 0.8);
    kit.leaves(x, 0.78, z, tall, 13);
  }
  // Crates that arrived for the last exhibition. Nobody is sure whose they are.
  for (const [x, y, z, size] of [
    [-4.95, 0, 12, 1],
    [-3.75, 0, 12.4, 0.8],
    [-4.8, 1, 12.1, 0.7],
    [4.9, 0, 12.2, 1.1],
  ] as const) {
    b.box(x, y, z, size, size, size, { region: 'wood', hex: 0xd9b27c });
    b.box(x, y + size * 0.4, z - size / 2 - 0.005, size, 0.1, 0.02, { hex: DEEP_RUST });
    if (y === 0) kit.solid(x - size / 2, z - size / 2, x + size / 2, z + size / 2);
  }
}

function furnish(kit: RoomKit): void {
  const { b } = kit;
  shell(kit);
  upstairs(kit);
  container(kit);
  longTable(kit);
  pingPong(kit);
  meetingRoom(kit);
  lounge(kit);
  // Lamps out of the old loading bay.
  for (const [x, z] of [
    [LONG.x, 3.3],
    [LONG.x, 5.4],
    [LONG.x, 7.5],
    [PONG.x, PONG.z],
    [4.5, 8],
  ] as const) {
    b.box(x, 3.74, z, 0.03, HEIGHT - 4.74, 0.03, steel);
    b.tin(
      x,
      3.35,
      z,
      0.36,
      0.11,
      0.3,
      { hex: TEAL },
      { sides: 12, top: null, under: { hex: 0xfff0c8, glow: 1.2 } },
    );
    b.tin(x, 3.64, z, 0.11, 0.05, 0.11, steel, { sides: 8 });
  }
  kit.ceiling(0x6f7072);
  // Poured in one go, with the line the gallery's visitors were asked to stand behind.
  b.box(1.2, 0, 6.3, 0.07, 0.006, 7, { hex: ACID });
  kit.floor(2, { hex: CONCRETE });
}

/** The last picture to be sold here. The buyer has asked for his money back since. */
const revenue: ArtPainter = (c, w, h) => {
  fill(c, css(PAPER), 0, 0, w, h);
  for (let i = 1; i < 8; i += 1) fill(c, '#dcd7ca', 0, i * 20, w, 1);
  for (const [x, y, r, hue] of [
    [58, 104, 34, TEAL],
    [128, 70, 26, RUSTED],
    [206, 52, 38, ACID],
  ] as const) {
    disc(c, css(hue), x, y, r);
  }
  c.strokeStyle = css(STEEL);
  c.lineWidth = 7;
  c.lineJoin = 'round';
  c.beginPath();
  [18, 126, 66, 118, 98, 124, 142, 98, 176, 104, 236, 26].forEach((value, i, all) => {
    if (i % 2 === 0) c.lineTo(value, all[i + 1] ?? 0);
  });
  c.stroke();
  write(c, 'UNTITLED (REVENUE), NOT TO SCALE', 12, h - 10, {
    font: `600 9px ${MONO}`,
    colour: css(STEEL),
  });
};

const whiteboard: ArtPainter = (c, w, h) => {
  fill(c, '#fbfcfc', 0, 0, w, h);
  const pen = (colour: string, size = 11): { font: string; colour: string; max: number } => ({
    font: `700 ${String(size)}px 'Marker Felt','Segoe Print',cursive`,
    colour,
    max: w - 12,
  });
  write(c, 'dog app', 8, 13, pen('#2b6cb0'));
  fill(c, '#c0392b', 5, 12, 42, 2);
  write(c, 'dog AI', 8, 28, pen('#2b6cb0'));
  fill(c, '#c0392b', 5, 27, 38, 2);
  write(c, 'AI for dogs', 8, 43, pen('#2b6cb0'));
  write(c, '???', 14, 60, pen('#c0392b', 14));
  c.strokeStyle = '#2f8a53';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(46, 88);
  c.lineTo(46, 58);
  c.moveTo(46, 88);
  c.lineTo(78, 88);
  c.moveTo(48, 84);
  c.quadraticCurveTo(68, 84, 74, 58);
  c.stroke();
  write(c, 'us, probably', 8, 102, pen('#22272b', 10));
};

const nine: ArtPainter = (c, w, h) => {
  fill(c, css(ACID), 0, 0, w, h);
  write(c, '9', w / 2, h / 2 - 2, {
    font: `900 104px ${SANS}`,
    colour: css(STEEL),
    align: 'center',
  });
  write(c, 'pivots per wall', w / 2, h - 9, {
    font: `700 9px ${SANS}`,
    colour: css(STEEL),
    align: 'center',
  });
};

const neon: ArtPainter = (c, w, h) => {
  fill(c, '#15171b', 0, 0, w, h);
  c.shadowColor = '#ff6a4d';
  c.shadowBlur = 8;
  write(c, 'PRE-REVENUE', w / 2, 20, {
    font: `800 23px ${SANS}`,
    colour: '#ffb09e',
    align: 'center',
    max: w - 14,
  });
  c.shadowColor = '#4de0d4';
  write(c, 'happy hour 4 to 6', w / 2, 42, {
    font: `600 14px ${SANS}`,
    colour: '#b9fff8',
    align: 'center',
    max: w - 14,
  });
  c.shadowBlur = 0;
};

const chain: ArtPainter = (c, w, h) => {
  fill(c, css(STEEL), 0, 0, w, h);
  fill(c, css(ACID), 4, 4, w - 8, h - 8);
  const how = { colour: css(STEEL), align: 'center', max: w - 16 } as const;
  write(c, 'Gallery Nine', w / 2, 24, { ...how, font: `800 14px ${SANS}` });
  write(c, 'UPSTAIRS:', w / 2, 50, { ...how, font: `800 14px ${SANS}` });
  write(c, 'SERIES A', w / 2, 70, { ...how, font: `900 18px ${SANS}` });
  write(c, 'latte $6', w / 2, 94, { ...how, font: `700 14px ${SANS}` });
};

const cases: ArtPainter = (c, w, h) => {
  fill(c, '#efe9dc', 0, 0, w, h);
  fill(c, '#cfc7b6', 0, h - 9, w, 9);
  for (let i = 0; i < 6; i += 1) {
    const x = 18 + i * 30;
    if (i % 2 === 0) {
      pill(c, '#b26a35', x - 12, h - 30, 24, 20, 9);
      pill(c, '#d99a58', x - 9, h - 31, 18, 8, 4);
    } else {
      pill(c, '#6d4a31', x - 11, h - 24, 22, 14, 3);
      fill(c, '#f2c318', x - 11, h - 24, 22, 4);
    }
  }
};

const fascia: ArtPainter = (c, w, h, { plan }) => {
  const { ink, ground } = plan.front.sign;
  fill(c, ground, 0, 0, w, h);
  fill(c, ink, 0, 0, 82, h);
  write(c, '9', 41, h / 2 + 3, { font: `900 74px ${SANS}`, colour: ground, align: 'center' });
  write(c, 'GALLERY NINE', 104, h / 2 - 9, {
    font: `800 43px ${fontOf(plan)}`,
    colour: '#f5f2ea',
    max: 390,
  });
  write(c, 'COFFEE, DESKS, NO ART SINCE MARCH', 106, h - 17, {
    font: `600 14px ${SANS}`,
    colour: ink,
    max: 384,
  });
};

export const CAFE_PLAN: CafePlan = Object.freeze({
  id: 'gallery-nine',
  name: 'Gallery Nine',
  size: Object.freeze({ width: WIDTH, depth: DEPTH, height: HEIGHT }),
  ambient: [0.5, 0.5, 0.52] as const,
  lamps: Object.freeze([
    ...[3.3, 5.4, 7.5].map((z) => ({ x: LONG.x, y: 2.8, z, reachM: 2, power: 0.5, tint: WARM })),
    { x: PONG.x, y: 2.8, z: PONG.z, reachM: 2, power: 0.5, tint: WHITE },
    { x: 4.5, y: 2.8, z: 8, reachM: 2, power: 0.5, tint: WARM },
    { x: 4.4, y: 2.2, z: 4, reachM: 2, power: 0.35, tint: WHITE },
    { x: BOX_X, y: 2.3, z: 12, reachM: 1.7, power: 0.7, tint: WHITE },
    { x: 0, y: 4.2, z: 12.4, reachM: 3, power: 0.4, tint: [0.85, 0.93, 1] as const },
    { x: 0, y: 2.4, z: 0.6, reachM: 3, power: 0.4, tint: [0.9, 0.95, 1] as const },
  ]),
  counter: Object.freeze({ x: 0.5, z: BOX.z - 0.95, reachM: 1.7 }),
  counterPrompt: 'to order at the container',
  staff: Object.freeze([
    {
      id: 'funemployed',
      x: 0.5,
      z: BOX.z + 0.75,
      headingRad: Math.PI,
      says: Object.freeze([
        'I used to be a staff engineer. Now I am just staff.',
        'Six dollars for a latte. That is also the pre-money on table two.',
        'Upstairs is Series A only. There is nothing up there. Do not tell them.',
      ]),
    },
  ] as const),
  guests: Object.freeze([
    { id: 'stealthFounder', x: LONG.x + 0.85, z: 3.5, headingRad: -Math.PI / 2, seated: true },
    { id: 'infraEngineer', x: LONG.x - 0.85, z: 4.5, headingRad: Math.PI / 2, seated: true },
    { id: 'wrapperFounder', x: LONG.x - 0.85, z: 3.5, headingRad: Math.PI / 2, seated: true },
    { id: 'promptPoet', x: 3.7, z: 8.6, headingRad: Math.PI * 0.6, seated: true },
    { id: 'pivotFounder', x: 5.6, z: 4.5, headingRad: -Math.PI * 0.65 },
    { id: 'investor', x: 4.35, z: 3.28, headingRad: 0, seated: true },
  ] as const),
  tagline: 'Bring your own socket.',
  menu: Object.freeze([
    LATTE,
    { item: 'coffee', name: 'Runway', line: 'Espresso, stretched as far as it goes.', price: 5 },
    { item: 'coffee', name: 'Burn rate', line: 'Four shots. Gone by lunch.', price: 9 },
    {
      item: 'food',
      art: 'bun',
      name: 'Seed round',
      line: 'A poppy seed bun. It is round.',
      price: 7,
    },
    { item: 'food', art: 'toast', name: 'Down round', line: "Yesterday's, toasted.", price: 4 },
  ] as const),
  front: Object.freeze({
    width: 6.4,
    body: STEEL,
    trim: 0x4a4f55,
    door: ACID,
    awning: null,
    posts: 3,
    planters: false,
    sign: { ink: '#f2c318', ground: '#1d2023' },
    lettering: 'sans',
  } as const),
  art: Object.freeze({
    mural: revenue,
    poster: whiteboard,
    posterTwo: nine,
    stripTwo: neon,
    strip: cases,
    board: chain,
    fascia,
  }),
  furnish,
});
