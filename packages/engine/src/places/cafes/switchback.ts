/** Switchback Coffee: an espresso bar from 1961, all worn mahogany, with a bean run on the wall. */

import { css, dice, disc, fill, fontOf, SANS, write, type ArtPainter } from '../cafe-art.js';
import type { CafePlan } from '../cafe-plan.js';
import { LATTE } from '../catalogue.js';
import { WARM, type RoomKit } from '../room-kit.js';

const WIDTH = 6.4;
const DEPTH = 7.8;
const HEIGHT = 3.5;

const MAHOGANY = 0x9a5f45;
const DARKER = 0x6b4034;
const OXBLOOD = 0x7c2a26;
const SMOKE = 0xead3a0;
const COPPER = 0xc8743c;
const BRASS = 0xd3a44a;
const MARBLE = 0xebe6da;
const SACK = 0xb99a6b;
const BEAN = 0x4a2a1c;
const IRON = 0x2c2a2b;

/** The bar stands across the end of the room, with a swing door left of it for whoever works it. */
const BAR = Object.freeze({ x: -0.65, z: 5.95, w: 5.1, h: 1.1 });
const BOOTH = Object.freeze({ x: 2.52, z: 2.95 });
const PENDANTS = [-2.35, -0.95, 0.95, 2.3] as const;

const boards = { region: 'wood', hex: MAHOGANY } as const;
const dark = { region: 'wood', hex: DARKER } as const;

/** One picture out of a sheet of them, counted from the top left. */
function cell(
  kit: RoomKit,
  at: { readonly x: number; readonly y: number; readonly z: number },
  size: readonly [number, number],
  from: { readonly column: number; readonly row: number; readonly of: readonly [number, number] },
): void {
  const { x, y, z } = at;
  const [w, h] = size;
  const [columns, rows] = from.of;
  kit.b.quad(
    [x - w / 2, y, z],
    [x + w / 2, y, z],
    [x + w / 2, y + h, z],
    [x - w / 2, y + h, z],
    { art: 'mural' },
    [
      from.column / columns,
      1 - (from.row + 1) / rows,
      (from.column + 1) / columns,
      1 - from.row / rows,
    ],
  );
}

/** Round seat, bent hoop for a back. Takes a sitter like any other chair. */
function bentwood(kit: RoomKit, x: number, z: number, headingRad: number): void {
  const { b } = kit;
  const wood = { hex: 0x5a3324 };
  kit.seat(x, z, headingRad);
  b.at(x, 0, z, headingRad, () => {
    b.tin(0, 0.42, 0, 0.21, 0.21, 0.045, { hex: 0xb98a55 }, { sides: 10 });
    for (const [px, pz] of [
      [-0.14, -0.14],
      [0.14, -0.14],
      [-0.14, 0.14],
      [0.14, 0.14],
    ] as const) {
      b.box(px, 0, pz, 0.032, 0.42, 0.032, wood);
    }
    // The hoop, in short straight pieces, and a smaller one inside it.
    for (const [half, tall] of [
      [0.19, 0.48],
      [0.1, 0.33],
    ] as const) {
      let last: readonly [number, number] = [half, 0.44];
      for (let i = 1; i <= 6; i += 1) {
        const angle = (i / 6) * Math.PI;
        const next = [Math.cos(angle) * half, 0.44 + Math.sin(angle) * tall] as const;
        const [[ax, ay], [bx, by]] = [last, next];
        const [run, rise] = [bx - ax, by - ay];
        const length = Math.hypot(run, rise);
        const [sx, sy] = [(-rise / length) * 0.016, (run / length) * 0.016];
        const strip = (z0: number, turn: boolean): void => {
          const ends = [
            [ax - sx, ay - sy, z0],
            [bx - sx, by - sy, z0],
            [bx + sx, by + sy, z0],
            [ax + sx, ay + sy, z0],
          ] as const;
          if (turn) b.quad(ends[0], ends[1], ends[2], ends[3], wood);
          else b.quad(ends[1], ends[0], ends[3], ends[2], wood);
        };
        strip(-0.19, true);
        strip(-0.19, false);
        last = next;
      }
    }
  });
}

function marbleTable(kit: RoomKit, x: number, z: number): void {
  const { b } = kit;
  b.tin(x, 0.715, z, 0.36, 0.36, 0.04, { hex: MARBLE }, { sides: 14 });
  b.tin(x, 0.69, z, 0.37, 0.37, 0.025, { hex: BRASS }, { sides: 14, top: null });
  b.tin(x, 0.05, z, 0.035, 0.035, 0.65, { hex: IRON }, { sides: 6, top: null });
  b.tin(x, 0, z, 0.24, 0.05, 0.09, { hex: IRON }, { sides: 8 });
  kit.solid(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 0.76);
  kit.tableTop(x, 0.755, z, 0.62, 0.62);
}

/** Two settles face to face, with sixty years of elbows between them. */
function booth(kit: RoomKit): void {
  const { b } = kit;
  const { x, z } = BOOTH;
  const wide = 1.3;
  for (const side of [-1, 1]) {
    const seatZ = z + side * 0.7;
    b.box(x, 0, seatZ + side * 0.05, wide, 0.38, 0.54, boards);
    b.box(x, 0.38, seatZ + side * 0.05, wide - 0.04, 0.05, 0.54, { hex: OXBLOOD });
    b.box(x, 0, seatZ + side * 0.37, wide, 1, 0.1, boards);
    b.box(x, 0.5, seatZ + side * 0.31, wide - 0.14, 0.42, 0.03, { hex: OXBLOOD });
    b.box(x, 1, seatZ + side * 0.37, wide + 0.06, 0.07, 0.16, dark);
    b.box(x - wide / 2 - 0.02, 0, seatZ + side * 0.07, 0.06, 0.66, 0.6, dark);
    const [near, far] = [seatZ - 0.22, seatZ + 0.42];
    kit.solid(
      x - wide / 2,
      side > 0 ? near : seatZ - 0.42,
      x + wide / 2,
      side > 0 ? far : seatZ + 0.22,
      0.45,
    );
    // Forward of the middle: whoever sits here has not taken off the backpack.
    kit.seat(x - 0.3, seatZ - side * 0.06, side > 0 ? Math.PI : 0);
  }
  b.box(x + 0.04, 0.7, z, wide - 0.1, 0.055, 0.66, { region: 'wood', hex: 0xc68f63 });
  b.box(x + 0.04, 0, z, 0.12, 0.7, 0.4, dark);
  kit.solid(x - wide / 2 + 0.06, z - 0.33, x + wide / 2, z + 0.33, 0.76);
  kit.tableTop(x, 0.755, z, wide, 0.66);
  // Sugar, and somebody's change.
  b.tin(x + 0.42, 0.755, z, 0.045, 0.055, 0.13, { hex: 0xf4efe2 }, { sides: 8 });
  b.tin(x + 0.42, 0.885, z, 0.055, 0.02, 0.05, { hex: 0xaab2b6 }, { sides: 8 });
  kit.cup(x + 0.2, 0.755, z - 0.14, MARBLE);
}

/** The old machine: a copper boiler standing on end, four levers and a bird nobody dusts. */
function boiler(kit: RoomKit, x: number, y: number): void {
  const { b } = kit;
  const copper = { hex: COPPER };
  const brass = { hex: BRASS };
  const round = { sides: 12 } as const;
  b.tin(x, y, 0, 0.32, 0.3, 0.07, { hex: IRON }, round);
  b.tin(x, y + 0.07, 0, 0.25, 0.25, 0.62, copper, round);
  for (const up of [0.09, 0.34, 0.64]) b.tin(x, y + up, 0, 0.268, 0.268, 0.045, brass, round);
  b.tin(x, y + 0.69, 0, 0.26, 0.15, 0.13, copper, round);
  b.tin(x, y + 0.82, 0, 0.15, 0.03, 0.07, brass, round);
  b.tin(x, y + 0.88, 0, 0.03, 0.05, 0.1, brass);
  // Wings out, facing the customers.
  for (const side of [-1, 1]) {
    for (const [near, far] of [
      [0, 0.24],
      [0.05, 0.17],
    ] as const) {
      const wing = [
        [x, y + 0.9 + near, 0.02],
        [x + side * far, y + 1.07 + near, 0],
        [x, y + 1.0 + near, 0.02],
      ] as const;
      b.triangle(wing[0], wing[1], wing[2], brass);
      b.triangle(wing[2], wing[1], wing[0], brass);
    }
  }
  b.tin(x, y + 0.98, 0.02, 0.035, 0.03, 0.06, brass, { sides: 6 });
  // Group heads and levers on the working side and the front both, because it was built for show.
  for (const angle of [0.75, -0.75, Math.PI - 0.75, Math.PI + 0.75]) {
    b.at(x, y, 0, angle, () => {
      b.box(0, 0.36, 0.29, 0.1, 0.12, 0.12, brass);
      b.box(0, 0.3, 0.36, 0.09, 0.05, 0.1, { hex: IRON });
      b.box(0, 0.3, 0.46, 0.035, 0.035, 0.16, { hex: 0x3b2418 });
      b.box(0, 0.48, 0.31, 0.025, 0.3, 0.025, { hex: 0xaab2b6 });
      b.box(0, 0.78, 0.31, 0.04, 0.09, 0.04, { hex: 0x3b2418 });
    });
  }
  // The gauge.
  b.tin(x, y + 0.5, 0.21, 0.055, 0.055, 0.1, brass, { sides: 8 });
  b.box(x, y + 0.51, 0.27, 0.075, 0.075, 0.012, { hex: 0xf8f3e2 });
}

function bar(kit: RoomKit): void {
  const { b } = kit;
  b.at(BAR.x, 0, BAR.z, Math.PI, () => {
    kit.counter(BAR.w, 0.62, BAR.h, dark, 0xc9beb0);
    const count = 6;
    const each = BAR.w / count;
    for (let i = 0; i < count; i += 1) {
      const x = -BAR.w / 2 + each * (i + 0.5);
      b.box(x, 0.2, 0.33, each - 0.14, 0.74, 0.03, boards);
      // Rubbed pale at the height of a knee.
      b.box(x, 0.4, 0.348, each - 0.42, 0.34, 0.012, { region: 'wood', hex: 0xc08a66 });
    }
    b.box(0, 0.97, 0.35, BAR.w, 0.05, 0.06, { hex: BRASS });
    b.box(0, 0.17, 0.5, BAR.w, 0.045, 0.045, { hex: BRASS });
    for (let i = 0; i <= 3; i += 1) {
      b.box(-BAR.w / 2 + 0.1 + (i * (BAR.w - 0.2)) / 3, 0, 0.5, 0.05, 0.18, 0.05, { hex: BRASS });
    }
    boiler(kit, 2.1, BAR.h + 0.01);
    kit.till(-1.05, BAR.h + 0.01, 0, 0);
    // Two buns under glass, near enough: a stand, and a brass dome that lives beside it.
    b.tin(-2.05, BAR.h + 0.01, 0, 0.06, 0.03, 0.12, { hex: MARBLE });
    b.tin(-2.05, BAR.h + 0.13, 0, 0.2, 0.21, 0.025, { hex: MARBLE }, { sides: 12 });
    for (const [dx, dz] of [
      [-0.09, 0.03],
      [0.08, 0.06],
      [0, -0.09],
    ] as const) {
      b.tin(-2.05 + dx, BAR.h + 0.155, dz, 0.075, 0.035, 0.08, { hex: 0xc98a4b }, { sides: 7 });
    }
    for (let i = 0; i < 5; i += 1) kit.cup(0.95 + i * 0.12, BAR.h + 0.01, -0.12, MARBLE);
    for (let i = 0; i < 4; i += 1) kit.cup(1.01 + i * 0.12, BAR.h + 0.1, -0.12, MARBLE);
  });
  kit.solid(BAR.x - BAR.w / 2, BAR.z - 0.38, BAR.x + BAR.w / 2, BAR.z + 0.34);
  // The way round, on a spring hinge.
  const gate = BAR.x + BAR.w / 2;
  const wide = WIDTH / 2 - gate;
  for (const [i, y] of [0.3, 0.44, 0.58, 0.72, 0.86].entries()) {
    b.box(gate + wide / 2, y, BAR.z, wide - 0.2, 0.09, 0.03, i % 2 === 0 ? boards : dark);
  }
  for (const x of [gate + 0.09, gate + wide - 0.07]) b.box(x, 0.25, BAR.z, 0.09, 0.78, 0.05, dark);
  kit.solid(gate, BAR.z - 0.1, WIDTH / 2, BAR.z + 0.1);
  // Three stools, one of them somebody's.
  for (const x of [-0.85, -1.75, -2.65]) kit.stool(x, 5.12, x === -2.65 ? 0x35513f : OXBLOOD);
}

/** Beans go in at the ceiling and take four bends to reach the grinder. */
function beanRun(kit: RoomKit): void {
  const { b } = kit;
  const copper = { hex: COPPER };
  const [left, right] = [0.35, 2.55];
  const bends = [2.92, 2.62, 2.32, 2.02, 1.72] as const;
  const [back, front] = [0.02, 0.2];
  b.tin(left + 0.05, 2.98, 0.14, 0.09, 0.26, 0.36, copper, { sides: 10, top: { hex: BEAN } });
  for (let i = 0; i + 1 < bends.length; i += 1) {
    const [high, low] = [bends[i] ?? 0, bends[i + 1] ?? 0];
    const rightwards = i % 2 === 0;
    const [from, to] = rightwards ? [left, right] : [right, left];
    const y = (x: number): number => high + ((low - high) * (x - from)) / (to - from);
    const side = (z: number, up: number): void => {
      b.quad(
        [left, y(left) - 0.02, z],
        [right, y(right) - 0.02, z],
        [right, y(right) + up, z],
        [left, y(left) + up, z],
        copper,
      );
    };
    side(front, 0.07);
    // The bed of it, seen from above and from below, and the beans on their way down.
    b.quad(
      [left, y(left), front],
      [right, y(right), front],
      [right, y(right), back],
      [left, y(left), back],
      { hex: 0x8f4d28 },
    );
    b.quad(
      [left, y(left) - 0.02, back],
      [right, y(right) - 0.02, back],
      [right, y(right) - 0.02, front],
      [left, y(left) - 0.02, front],
      { hex: 0x8f4d28 },
    );
    for (let bean = 0; bean < 7; bean += 1) {
      const x = left + 0.18 + bean * 0.29 + (i % 2) * 0.09;
      b.box(x, y(x) + 0.03, 0.12 + (bean % 2) * 0.03, 0.09, 0.07, 0.07, { hex: BEAN });
    }
    // Where they turn round.
    b.box(to + (rightwards ? 0.05 : -0.05), low - 0.05, 0.11, 0.09, 0.3, 0.2, { hex: BRASS });
    b.box(from + (to - from) * 0.5, y((from + to) / 2) - 0.1, 0.06, 0.05, 0.08, 0.1, {
      hex: IRON,
    });
  }
  b.box(left - 0.02, 1.3, 0.12, 0.08, 0.42, 0.1, copper);
}

function backBar(kit: RoomKit): void {
  const { b } = kit;
  kit.onWall('back', () => {
    b.tiledPanel(0, 0, 0, WIDTH, 1.2, 1, boards);
    b.tiledPanel(0, 1.2, 0, WIDTH, HEIGHT - 1.2, 1, { hex: OXBLOOD });
    b.box(0, 1.18, 0.03, WIDTH, 0.07, 0.07, dark);
    // Seen from inside, +x of this wall is on the right.
    b.box(-1.15, 1.72, 0.03, 2.06, 1.33, 0.06, dark);
    b.panel(-1.15, 1.75, 0.065, 1.98, 1.27, { art: 'menu', glow: 1 });
    beanRun(kit);
    // The clock stopped at four minutes past five, one October.
    b.at(-2.72, 2.52, 0.05, 0, () => {
      b.box(0, -0.24, 0, 0.5, 0.5, 0.07, dark);
      b.box(0, -0.2, 0.037, 0.42, 0.42, 0.012, { hex: 0xf6ecd0 });
      b.box(0, -0.005, 0.05, 0.022, 0.17, 0.012, { hex: IRON });
      b.box(0.045, -0.055, 0.05, 0.085, 0.024, 0.012, { hex: IRON });
    });
    b.at(0.2, 0, 0.28, 0, () => {
      kit.counter(5.6, 0.5, 0.9, dark, 0xc9beb0);
      // The grinder under the last bend.
      b.box(0.13, 0.91, 0, 0.26, 0.26, 0.26, { hex: OXBLOOD });
      b.tin(0.13, 1.17, 0, 0.08, 0.17, 0.2, copperTin, { sides: 8, top: { hex: BEAN } });
      const syrups = [0x9c4a2a, 0xd9a441, 0x4f7a54, 0x7a3550, 0xc9b27a, 0x3f5f7a];
      syrups.forEach((hex, i) => {
        const x = -2.35 + i * 0.16;
        b.tin(x, 0.91, -0.05, 0.045, 0.045, 0.2, { hex }, { sides: 7 });
        b.tin(x, 1.11, -0.05, 0.04, 0.014, 0.1, { hex }, { sides: 7 });
      });
      for (let i = 0; i < 7; i += 1) {
        for (let up = 0; up < 2 + (i % 3 === 0 ? 1 : 0); up += 1) {
          kit.cup(0.95 + i * 0.13, 0.91 + up * 0.085, 0, up % 2 === 0 ? MARBLE : 0xb9493a);
        }
      }
    });
  });
  kit.solid(-WIDTH / 2, DEPTH - 0.55, WIDTH / 2, DEPTH);
}
const copperTin = { hex: COPPER } as const;

/** Everybody who ever ran the place, in frames that do not match. */
function family(kit: RoomKit): void {
  const { b } = kit;
  const frames = [
    [1.45, 1.62, 0.5, 0.62],
    [0.78, 1.5, 0.42, 0.52],
    [0.76, 2.12, 0.38, 0.47],
    [0.14, 1.66, 0.54, 0.67],
    [-0.52, 1.5, 0.44, 0.55],
    [-0.5, 2.15, 0.36, 0.45],
    [-1.12, 1.58, 0.5, 0.62],
    [1.42, 2.34, 0.4, 0.5],
  ] as const;
  frames.forEach(([x, y, w, h], i) => {
    b.box(x, y, 0.02, w + 0.07, h + 0.07, 0.035, i % 3 === 0 ? { hex: BRASS } : dark);
    cell(kit, { x, y: y + 0.035, z: 0.04 }, [w, h], {
      column: i % 4,
      row: Math.floor(i / 4),
      of: [4, 2],
    });
  });
}

function sack(kit: RoomKit, x: number, y: number, z: number, r: number): void {
  const cloth = { hex: SACK };
  kit.b.tin(x, y, z, r * 0.86, r, 0.16, cloth, { sides: 9, top: null });
  kit.b.tin(x, y + 0.16, z, r, r * 0.8, 0.2, cloth, { sides: 9 });
}

function furnish(kit: RoomKit): void {
  const { b } = kit;
  const plaster = { hex: SMOKE };
  for (const wall of ['west', 'east'] as const) {
    kit.onWall(wall, () => {
      b.tiledPanel(0, 0, 0, DEPTH, 1.2, 1, boards);
      b.tiledPanel(0, 1.2, 0, DEPTH, HEIGHT - 1.2, 1, plaster);
      b.box(0, 1.18, 0.03, DEPTH, 0.07, 0.07, dark);
      b.box(0, 0, 0.02, DEPTH, 0.18, 0.05, dark);
      b.box(0, HEIGHT - 0.16, 0.03, DEPTH, 0.16, 0.08, dark);
      if (wall === 'west') {
        family(kit);
        return;
      }
      // Over the booth: who owes what. The slate has been full since the last boom.
      b.box(-0.95, 1.5, 0.02, 0.98, 1.27, 0.05, dark);
      b.panel(-0.95, 1.53, 0.05, 0.9, 1.2, { art: 'poster' });
      b.box(0.55, 1.62, 0.02, 0.76, 0.98, 0.04, { hex: BRASS });
      b.panel(0.55, 1.65, 0.045, 0.69, 0.92, { art: 'posterTwo' });
    });
  }
  bar(kit);
  backBar(kit);
  booth(kit);

  marbleTable(kit, -2.62, 1.95);
  bentwood(kit, -2.62, 1.28, 0);
  bentwood(kit, -2.62, 2.62, Math.PI);
  marbleTable(kit, -2.62, 3.95);
  bentwood(kit, -1.95, 3.95, -Math.PI / 2);
  kit.cup(-2.72, 0.755, 3.8, MARBLE);
  kit.cup(-2.5, 0.755, 2.12, 0xb9493a);
  // A newspaper, folded at the bad part.
  b.box(-2.7, 0.756, 1.78, 0.26, 0.012, 0.19, { hex: 0xe6e0d0 });
  b.box(-2.7, 0.768, 1.78, 0.2, 0.004, 0.05, { hex: 0x4a4744 });

  // The jukebox takes coins that went out of circulation.
  b.at(WIDTH / 2 - 0.3, 0, 4.55, -Math.PI / 2, () => {
    b.box(0, 0, 0, 0.82, 0.95, 0.5, boards);
    b.box(0, 0.95, 0, 0.74, 0.28, 0.46, dark);
    b.box(0, 1.23, 0, 0.56, 0.14, 0.42, dark);
    b.box(0, 0.88, 0.24, 0.6, 0.3, 0.03, { region: 'records', glow: 0.9 });
    for (const side of [-1, 1]) {
      b.box(side * 0.36, 0.08, 0.25, 0.06, 1.0, 0.04, { hex: 0xffb347, glow: 1.1 });
    }
    b.box(0, 0.14, 0.255, 0.56, 0.6, 0.02, { hex: OXBLOOD });
    for (let i = 0; i < 4; i += 1) b.box(0, 0.22 + i * 0.13, 0.27, 0.5, 0.03, 0.02, { hex: BRASS });
  });
  kit.solid(WIDTH / 2 - 0.58, 4.12, WIDTH / 2, 4.98);

  // Beans, delivered, not yet put away.
  sack(kit, 2.8, 0, 0.55, 0.33);
  sack(kit, 2.15, 0, 0.5, 0.31);
  sack(kit, 2.5, 0.36, 0.52, 0.31);
  kit.solid(1.82, 0.12, WIDTH / 2, 0.88, 0.7);
  kit.plant(-2.9, 0.42, 0.75, OXBLOOD);

  for (const x of PENDANTS) globe(kit, x, 5.35, 2.42);
  globe(kit, BOOTH.x, BOOTH.z, 2.72);
  globe(kit, -2.62, 2.9, 2.72);
  fan(kit, 0, 3.1);

  kit.shopfront(plaster);
  kit.ceiling(0xd9bf8c);
  // Pressed tin, or the ridges of it.
  for (let z = 0.65; z < DEPTH; z += 1.3) {
    b.box(0, HEIGHT - 0.035, z, WIDTH, 0.035, 0.05, { hex: 0xc4a774 });
  }
  for (let x = -2.6; x < WIDTH / 2; x += 1.3) {
    b.box(x, HEIGHT - 0.03, DEPTH / 2, 0.05, 0.03, DEPTH, { hex: 0xc4a774 });
  }
  kit.floor(1.4, { region: 'checker', hex: 0xd6b48c });
}

/** A milk-glass lamp on a brass rod. */
function globe(kit: RoomKit, x: number, z: number, y: number): void {
  const { b } = kit;
  kit.hung.push({ x, y, z });
  const glass = { hex: 0xffe9bd, glow: 1.12 };
  const round = { sides: 9, top: null } as const;
  b.box(x, y + 0.3, z, 0.025, HEIGHT - y - 0.3, 0.025, { hex: BRASS });
  b.tin(x, y + 0.27, z, 0.08, 0.05, 0.07, { hex: BRASS }, round);
  b.tin(x, y, z, 0.08, 0.15, 0.07, glass, { ...round, under: glass });
  b.tin(x, y + 0.07, z, 0.15, 0.15, 0.1, glass, round);
  b.tin(x, y + 0.17, z, 0.15, 0.07, 0.1, glass, round);
}

/** It has two speeds: off, and wobble. */
function fan(kit: RoomKit, x: number, z: number): void {
  const { b } = kit;
  b.box(x, HEIGHT - 0.4, z, 0.04, 0.4, 0.04, { hex: BRASS });
  b.tin(x, HEIGHT - 0.52, z, 0.09, 0.12, 0.14, { hex: BRASS }, { sides: 8, under: { hex: BRASS } });
  for (let i = 0; i < 4; i += 1) {
    b.at(x, 0, z, 0.4 + (i * Math.PI) / 2, () => {
      b.box(0, HEIGHT - 0.47, 0.55, 0.16, 0.02, 0.84, dark);
    });
  }
}

/** The people who ran it, and the year each of them was told it would not last. */
const portraits: ArtPainter = (c, w, h) => {
  const [wide, tall] = [w / 4, h / 2];
  const years: readonly (readonly [string, string, string, string])[] = [
    ['1961', '#cbb48c', '#3b3128', '#2a211c'],
    ['1974', '#d9b27a', '#a85a2c', '#5a3a22'],
    ['1989', '#b9c0b4', '#4a5a6a', '#2b2320'],
    ['1999', '#b9d0d6', '#7a5f9a', '#caa45a'],
    ['2008', '#c9c4bb', '#4b4f58', '#8a8580'],
    ['2016', '#e0c7b4', '#35513f', '#3a2a22'],
    ['2021', '#c4d2c2', '#8a3b36', '#d9d5cc'],
    ['now', '#efe0ba', '#c26a2d', '#7a4a2a'],
  ];
  years.forEach(([year, wall, coat, hair], i) => {
    const [x, y] = [(i % 4) * wide, Math.floor(i / 4) * tall];
    c.save();
    c.beginPath();
    c.rect(x, y, wide, tall);
    c.clip();
    fill(c, wall, x, y, wide, tall);
    // The same bar behind all of them.
    fill(c, 'rgba(70,38,28,0.55)', x, y + 40, wide, 18);
    disc(c, 'rgba(200,116,60,0.9)', x + 51, y + 34, 7, 1.7);
    const at = x + 27;
    disc(c, coat, at, y + 66, 19, 1.05);
    disc(c, ['#d9a27c', '#c68a5e', '#eebf9c'][i % 3] ?? '#d9a27c', at, y + 33, 11, 1.12);
    disc(c, hair, at, y + 24, 11, 0.6);
    if (i % 3 === 0) fill(c, hair, at - 6, y + 37, 12, 3);
    fill(c, '#2a211c', at - 5, y + 32, 2, 2.5);
    fill(c, '#2a211c', at + 3, y + 32, 2, 2.5);
    fill(c, '#f3e9d2', x, y + tall - 14, wide, 14);
    write(c, year, x + wide / 2, y + tall - 6.5, {
      font: `700 11px ${SANS}`,
      colour: '#4a2f22',
      align: 'center',
    });
    c.restore();
  });
};

const tabs: ArtPainter = (c, w, h) => {
  fill(c, '#26302b', 0, 0, w, h);
  const roll = dice(9);
  for (let i = 0; i < 12; i += 1) {
    fill(c, 'rgba(255,255,255,0.035)', roll() * w - 14, roll() * h, 44, 7);
  }
  write(c, 'WHO OWES', w / 2, 11, { font: `800 12px ${SANS}`, colour: '#ffd98c', align: 'center' });
  const owing: readonly (readonly [string, string, boolean])[] = [
    ['Dotcom Dan', '4,112', false],
    ['Webvanish', '88', true],
    ['The mayor', '6', false],
    ['Karl', 'rent', false],
    ['Seed Ed', 'equity', true],
    ['Robot', '0.0003', false],
  ];
  owing.forEach(([who, what, gone], i) => {
    const y = 27 + i * 13;
    write(c, who, 6, y, { font: `600 9px ${SANS}`, colour: '#eef0e6', max: (w - 12) * 0.6 });
    write(c, what, w - 6, y, {
      font: `700 9px ${SANS}`,
      colour: '#ffd98c',
      align: 'right',
      max: (w - 12) * 0.34,
    });
    if (gone) fill(c, '#e2574c', 5, y - 1, w - 10, 1.5);
  });
  write(c, 'pay by 2000', w / 2, h - 8, {
    font: `700 9px ${SANS}`,
    colour: '#a9d8c4',
    align: 'center',
  });
};

const rules: ArtPainter = (c, w, h) => {
  fill(c, '#f1e2b8', 0, 0, w, h);
  c.strokeStyle = css(OXBLOOD);
  c.lineWidth = 2;
  c.strokeRect(4, 4, w - 8, h - 8);
  const lines: readonly (readonly [string, number])[] = [
    ['CASH ONLY', 14],
    ['(fine, card)', 9],
    ['NO WI-FI', 15],
    ['(fine, ask)', 9],
    ['NO OAT', 15],
    ['(fine)', 9],
  ];
  let y = 6;
  for (const [text, size] of lines) {
    y += size * 0.52 + 2;
    write(c, text, w / 2, y, {
      font: `${size > 10 ? '800' : '600'} ${String(size)}px ${SANS}`,
      colour: size > 10 ? css(OXBLOOD) : '#6b5a48',
      align: 'center',
      max: w - 14,
    });
    y += size * 0.52;
  }
};

/** Lombard's bends, more or less, with the name driving down them. */
const fascia: ArtPainter = (c, w, h, { plan }) => {
  const { ink, ground } = plan.front.sign;
  fill(c, ground, 0, 0, w, h);
  fill(c, css(BRASS), 0, 0, w, 3);
  fill(c, css(BRASS), 0, h - 3, w, 3);
  c.strokeStyle = css(BRASS);
  c.lineWidth = 6;
  c.lineJoin = 'round';
  for (const side of [-1, 1]) {
    c.beginPath();
    [14, 27, 40, 53, 66].forEach((y, i) => {
      const x = w / 2 + side * (222 + (i % 2 === 0 ? -18 : 18));
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    });
    c.stroke();
  }
  write(c, plan.name, w / 2, h / 2 - 5, {
    font: `700 38px ${fontOf(plan)}`,
    colour: ink,
    align: 'center',
    max: 360,
  });
  write(c, 'ESPRESSO SINCE 1961', w / 2, h - 15, {
    font: `600 12px ${SANS}`,
    colour: css(BRASS),
    align: 'center',
  });
};

export const CAFE_PLAN: CafePlan = Object.freeze({
  id: 'switchback',
  name: 'Switchback Coffee',
  size: Object.freeze({ width: WIDTH, depth: DEPTH, height: HEIGHT }),
  ambient: [0.41, 0.38, 0.34] as const,
  lamps: Object.freeze([
    ...PENDANTS.map((x) => ({ x, y: 2.4, z: 5.3, reachM: 1.6, power: 0.62, tint: WARM })),
    { x: BOOTH.x, y: 2, z: BOOTH.z, reachM: 1.5, power: 0.75, tint: WARM },
    { x: -2.4, y: 2.3, z: 2.9, reachM: 1.9, power: 0.65, tint: WARM },
    { x: 0.2, y: 2.2, z: 6.9, reachM: 1.8, power: 0.5, tint: WARM },
    { x: 0, y: 2, z: 0.6, reachM: 2, power: 0.4, tint: [0.9, 0.95, 1] as const },
  ]),
  counter: Object.freeze({ x: 0.7, z: 5.05, reachM: 1.5 }),
  counterPrompt: 'to order at the bar',
  staff: Object.freeze([
    {
      id: 'robotaxiHater',
      x: 0.75,
      z: 6.75,
      headingRad: Math.PI,
      says: Object.freeze([
        'My father ran this bar. His father ran it. A car with no driver parks out front now.',
        'Latte is six. It was thirty cents, but so was the building.',
        'You want a seat, you buy a coffee. That is the whole subscription.',
      ]),
    },
  ] as const),
  guests: Object.freeze([
    { id: 'investor', x: -1.7, z: 5.0, headingRad: 0.5 },
    { id: 'doomer', x: -1.95, z: 3.95, headingRad: -Math.PI / 2, seated: true },
  ] as const),
  tagline: 'Four bends from bean to cup. Since 1961.',
  menu: Object.freeze([
    LATTE,
    { item: 'coffee', name: 'Hairpin', line: 'A ristretto. It turns on you.', price: 4 },
    {
      item: 'coffee',
      name: 'The 1961',
      line: 'Espresso and a glass of water. Stand up.',
      price: 3,
    },
    {
      item: 'food',
      art: 'bun',
      name: "Nonna's bun",
      line: 'She is not anybody’s nonna. She is a wholesaler.',
      price: 5,
    },
    {
      item: 'food',
      art: 'toast',
      name: 'Toast, buttered',
      line: 'One kind of bread. No, one.',
      price: 4,
    },
  ] as const),
  front: Object.freeze({
    width: 6.4,
    body: 0x6b2622,
    trim: 0x4a2c22,
    door: 0x35513f,
    awning: [0x35513f, 0xeadfc2] as const,
    posts: 1,
    planters: false,
    sign: { ink: '#f6e6bd', ground: '#4b1b19' },
    lettering: 'serif',
  } as const),
  art: Object.freeze({ mural: portraits, poster: tabs, posterTwo: rules, fascia }),
  furnish,
});
