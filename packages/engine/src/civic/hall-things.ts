/** What stands about in the hall: lamps, palms, busts, the clock and the desk with the stamp. */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { BACK_M, CROSSING_M, DESK, GALLERY_M, LAMPS } from './hall-plan.js';
import { LAMPLIGHT, SCONCES } from './hall-light.js';
import { BRONZE, GILT, MOULDING, SHADOW, STONE, UPPER, WOOD } from './mason.js';

const LEAF: Paint = Object.freeze({ hex: 0x4f7a3f });
const LEAF_DARK: Paint = Object.freeze({ hex: 0x365c33 });
const INK: Paint = Object.freeze({ hex: 0x2a2730 });
const GREEN: Paint = Object.freeze({ hex: 0x2f5a49 });
const BRASS: Paint = Object.freeze({ hex: 0xd9ae55 });
const BLACK: Paint = Object.freeze({ hex: 0x2e2621 });

const QUARTER = Math.PI / 2;

/** A thing turned on a lathe: a radius for every height. */
function turned(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  outline: readonly (readonly [number, number])[],
  paint: Paint,
  sides = 8,
): void {
  for (let i = 1; i < outline.length; i += 1) {
    const [low, high] = [outline[i - 1], outline[i]];
    if (low === undefined || high === undefined) continue;
    b.tin(x, y + low[1], z, low[0], high[0], high[1] - low[1], paint, { sides, top: null });
  }
}

function globe(b: PlaceBuilder, x: number, y: number, z: number, r: number): void {
  b.shining(() => {
    turned(
      b,
      x,
      y,
      z,
      [
        [r * 0.45, 0],
        [r, r * 0.7],
        [r * 0.9, r * 1.3],
        [r * 0.3, r * 1.95],
      ],
      LAMPLIGHT,
      7,
    );
  });
}

function candelabrum(b: PlaceBuilder, x: number, z: number): void {
  for (let i = 0; i < 3; i += 1) {
    b.at(x, 0, z, (i / 3) * Math.PI * 2, () => {
      b.box(0, 0, 0.27, 0.13, 0.12, 0.26, BRONZE);
      b.quad(
        [-0.06, 0.12, 0.38],
        [0.06, 0.12, 0.38],
        [0.04, 0.62, 0.12],
        [-0.04, 0.62, 0.12],
        GILT,
      );
    });
  }
  turned(
    b,
    x,
    0.08,
    z,
    [
      [0.24, 0],
      [0.27, 0.14],
      [0.1, 0.36],
      [0.19, 0.56],
      [0.08, 0.74],
      [0.07, 1.5],
      [0.12, 1.62],
      [0.06, 1.74],
      [0.05, 2.3],
      [0.13, 2.42],
      [0.04, 2.56],
    ],
    GILT,
    8,
  );
  for (let i = 0; i < 6; i += 1) {
    const turn = (i / 6) * Math.PI * 2;
    b.at(x, 0, z, turn, () => {
      for (const [z0, y0, z1, y1] of [
        [0.05, 2.45, 0.3, 2.36],
        [0.3, 2.36, 0.46, 2.5],
      ] as const) {
        b.quad(
          [0.022, y0, z0],
          [0.022, y0 + 0.05, z0],
          [0.022, y1 + 0.05, z1],
          [0.022, y1, z1],
          GILT,
        );
        b.quad(
          [-0.022, y0 + 0.05, z0],
          [-0.022, y0, z0],
          [-0.022, y1, z1],
          [-0.022, y1 + 0.05, z1],
          GILT,
        );
      }
      b.tin(0, 2.52, 0.46, 0.03, 0.08, 0.05, GILT, { sides: 6 });
      globe(b, 0, 2.57, 0.46, 0.13);
    });
  }
  b.tin(x, 2.62, z, 0.03, 0.09, 0.3, GILT, { sides: 6 });
  globe(b, x, 2.92, z, 0.15);
}

function palm(b: PlaceBuilder, x: number, y: number, z: number, tall = 1.5): void {
  turned(
    b,
    x,
    y,
    z,
    [
      [0.22, 0],
      [0.3, 0.12],
      [0.26, 0.2],
      [0.38, 0.52],
      [0.42, 0.56],
      [0.36, 0.58],
    ],
    STONE,
    9,
  );
  b.tin(x, y + 0.5, z, 0.35, 0.35, 0.02, INK, { sides: 8 });
  const fronds = 11;
  for (let i = 0; i < fronds; i += 1) {
    const turn = i * 2.4;
    const reach = 0.55 + (i % 4) * 0.13;
    const high = tall * (0.75 + ((i * 7) % 5) * 0.09);
    b.at(x, y + 0.52, z, turn, () => {
      const spine: readonly (readonly [z: number, y: number, half: number])[] = [
        [0.03, 0, 0.02],
        [reach * 0.28, high * 0.62, 0.1],
        [reach * 0.72, high * 0.92, 0.15],
        [reach * 1.25, high * 0.72, 0.02],
      ];
      for (let k = 1; k < spine.length; k += 1) {
        const [low, top] = [spine[k - 1], spine[k]];
        if (low === undefined || top === undefined) continue;
        const [p, q, r, s]: [Point, Point, Point, Point] = [
          [low[2], low[1], low[0]],
          [-low[2], low[1], low[0]],
          [-top[2], top[1], top[0]],
          [top[2], top[1], top[0]],
        ];
        b.quad(p, q, r, s, LEAF);
        b.quad(q, p, s, r, LEAF_DARK);
      }
    });
  }
}

/** Somebody the city once thanked: shoulders, neck and head on a pillar. */
function bust(b: PlaceBuilder, x: number, z: number, turnRad: number, isBearded: boolean): void {
  b.at(x, GALLERY_M, z, turnRad, () => {
    b.box(0, 0, 0, 0.62, 0.16, 0.62, SHADOW);
    b.box(0, 0.16, 0, 0.46, 1, 0.46, STONE);
    b.box(0, 1.16, 0, 0.56, 0.08, 0.56, MOULDING);
    const metal: Paint = { hex: 0x6f5636 };
    b.tin(0, 1.24, 0, 0.1, 0.13, 0.08, metal);
    b.box(0, 1.32, 0, 0.5, 0.2, 0.26, metal);
    b.box(0, 1.5, 0, 0.34, 0.08, 0.22, metal);
    b.tin(0, 1.56, 0, 0.075, 0.07, 0.12, metal);
    turned(
      b,
      0,
      1.64,
      0.02,
      [
        [0.07, 0],
        [0.125, 0.09],
        [0.135, 0.2],
        [0.1, 0.31],
        [0, 0.35],
      ],
      metal,
      9,
    );
    b.box(0, 1.76, 0.15, 0.036, 0.07, 0.05, metal);
    if (isBearded) b.box(0, 1.6, 0.11, 0.13, 0.13, 0.08, { hex: 0x5a452b });
  });
}

function sconce(b: PlaceBuilder, x: number, z: number, turnRad: number): void {
  b.at(x, GALLERY_M + 2.2, z, turnRad, () => {
    b.box(0, -0.2, 0.03, 0.16, 0.5, 0.05, GILT);
    b.box(0, 0, 0.16, 0.05, 0.05, 0.26, GILT);
    for (const side of [-1, 1]) {
      b.box(side * 0.12, 0.02, 0.24, 0.26, 0.04, 0.04, GILT);
      globe(b, side * 0.2, 0.08, 0.24, 0.1);
    }
  });
}

/** The clock that looks at the stairs from over the gallery of the door. */
function clock(b: PlaceBuilder): void {
  b.at(0, GALLERY_M + 6.1, -BACK_M + 0.05, 0, () => {
    const disc = (r: number, z: number, paint: Paint): void => {
      const at = (i: number): Point => [
        Math.cos((i * Math.PI) / 12) * r,
        Math.sin((i * Math.PI) / 12) * r,
        z,
      ];
      for (let i = 0; i < 24; i += 1) b.triangle([0, 0, z], at(i), at(i + 1), paint);
    };
    b.tin(0, -1.1, 0.1, 0.5, 0.8, 0.35, GILT, { sides: 10 });
    disc(0.86, 0.3, GILT);
    b.shining(() => {
      disc(0.72, 0.32, { hex: 0xfff4d8, glow: 1.05 });
    });
    const hand = (turn: number, long: number, half: number): void => {
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
      const at = (x: number, y: number): Point => [x * cos + y * sin, y * cos - x * sin, 0.35];
      b.quad(at(-half, -0.1), at(half, -0.1), at(half * 0.6, long), at(-half * 0.6, long), INK);
    };
    for (let hour = 0; hour < 12; hour += 1) {
      const turn = (hour * Math.PI) / 6;
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
      const at = (x: number, y: number): Point => [x * cos + y * sin, y * cos - x * sin, 0.34];
      const half = hour % 3 === 0 ? 0.035 : 0.018;
      b.quad(at(-half, 0.55), at(half, 0.55), at(half, 0.67), at(-half, 0.67), INK);
    }
    hand(-0.9, 0.36, 0.04);
    hand(0.95, 0.56, 0.026);
  });
}

/** The desk where papers are stamped: green leather, a lamp, a bell and more forms than it needs. */
function desk(b: PlaceBuilder): void {
  // Turned so that whoever is served stands at its front, on the side of the stairs.
  b.at(DESK.x, 0, DESK.z, -QUARTER, () => {
    const [wide, deep, top] = [DESK.half * 2, DESK.deep * 2, DESK.top];
    b.box(0, 0, 0, wide - 0.1, 0.14, deep - 0.1, { hex: 0x3d2014 });
    b.box(0, 0.14, 0, wide - 0.16, top - 0.2, deep - 0.16, WOOD);
    b.box(0, top - 0.06, 0, wide, 0.06, deep, { hex: 0x7a452b });
    b.box(-0.5, top, 0, 1.7, 0.006, deep - 0.24, GREEN);
    for (let i = 0; i < 5; i += 1) {
      const x = (i - 2) * 0.88;
      b.box(x, 0.24, deep / 2 - 0.07, 0.7, 0.58, 0.02, { hex: 0x7a452b });
      b.box(x, 0.3, deep / 2 - 0.055, 0.58, 0.46, 0.012, { hex: 0x52291a });
    }
    // Papers in heaps, each sheet a little askew.
    for (const [x, z, sheets, tint] of [
      [1.1, -0.1, 7, 0xf5efe2],
      [1.52, 0.05, 4, 0xdfe7ec],
      [1.9, -0.12, 9, 0xf0e2c2],
    ] as const) {
      for (let i = 0; i < sheets; i += 1) {
        b.at(x, top + i * 0.014, z, Math.sin(i * 2.7 + x) * 0.14, () => {
          b.box(0, 0, 0, 0.24, 0.012, 0.33, { hex: tint });
        });
      }
    }
    // The ink pad. The stamp on it and the paper in front of it can be moved: see `stamp.ts`.
    b.box(-0.1, top + 0.006, 0.08, 0.2, 0.03, 0.14, BLACK);
    b.box(-0.1, top + 0.036, 0.08, 0.16, 0.006, 0.1, { hex: 0xa62f34 });
    // A banker's lamp.
    b.tin(-1.7, top, 0, 0.11, 0.09, 0.03, BRASS);
    b.tin(-1.7, top + 0.03, 0, 0.015, 0.015, 0.34, BRASS, { sides: 5 });
    b.shining(() => {
      b.tin(
        -1.7,
        top + 0.36,
        0,
        0.18,
        0.09,
        0.12,
        { hex: 0x4fae7c, glow: 1.25 },
        { sides: 10, under: LAMPLIGHT },
      );
    });
    b.tin(0.55, top, 0.2, 0.07, 0.05, 0.04, BRASS, { sides: 9 });
    b.tin(0.55, top + 0.04, 0.2, 0.012, 0.012, 0.02, BRASS, { sides: 5 });
    // Behind it: pigeonholes with rolls and folders in them.
    b.at(0, 0, -1.72, 0, () => {
      b.flush = true;
      b.box(0, 0, 0, 3.4, 0.5, 0.4, WOOD);
      for (let i = 0; i <= 6; i += 1) b.box((i - 3) * 0.56, 0.5, 0, 0.04, 1.4, 0.36, WOOD);
      for (let row = 0; row <= 4; row += 1) b.box(0, 0.5 + row * 0.35, 0, 3.4, 0.04, 0.36, WOOD);
      b.panel(0, 0.5, -0.12, 3.36, 1.4, { hex: 0x3d2014 });
      for (let i = 0; i < 24; i += 1) {
        const [x, y] = [((i % 6) - 2.5) * 0.56, 0.54 + Math.floor(i / 6) * 0.35];
        if (i % 5 === 3) continue;
        const colour = [0xe9dcc0, 0xc9a26a, 0xa8b7bd, 0xb06a55][i % 4] ?? 0xe9dcc0;
        b.box(x, y, 0.02, 0.4, 0.05 + ((i * 3) % 4) * 0.055, 0.26, { hex: colour });
      }
      b.flush = false;
    });
  });
}

export function* furnish(b: PlaceBuilder): Generator<void, void> {
  for (const { x, z } of LAMPS) {
    candelabrum(b, x, z);
    yield;
  }
  for (const [x, z, turn] of SCONCES) sconce(b, x, z, turn);
  yield;
  for (const side of [-1, 1]) {
    palm(b, side * (CROSSING_M - 0.6), 0, 7.3);
    palm(b, side * (CROSSING_M - 0.6), 0, -7.3);
    palm(b, side * 7.7, 0, -BACK_M + 0.7, 1.9);
    palm(b, side * 7.6, GALLERY_M, BACK_M - 0.8, 1.3);
    yield;
    // In the corners of the passages, looking at whoever comes round.
    bust(b, side * 18.1, 18.1, side > 0 ? -QUARTER * 1.5 : QUARTER * 1.5, side > 0);
    bust(b, side * 18.1, -18.1, side > 0 ? -QUARTER / 2 : QUARTER / 2, side < 0);
    yield;
  }
  clock(b);
  yield;
  desk(b);
  // The runner from the door to the stairs.
  b.tiledFloor(0, 0.014, -14.2, 1.9, 8.6, 1.9, { hex: 0x7c2b2f });
  for (const side of [-1, 1]) {
    b.tiledFloor(side * 0.82, 0.018, -14.2, 0.07, 8.6, 1.9, GILT);
  }
  b.box(0, 0, -BACK_M + 0.1, 1.6, 0.015, 0.5, UPPER);
}
