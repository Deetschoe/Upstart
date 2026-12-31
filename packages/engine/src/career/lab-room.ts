/**
 * What makes a floor a laboratory: benches with a shelf of bottles down the middle, fume hoods,
 * freezers, a robot that pipettes, and glass between all that and the sofas.
 *
 * Everything goes into the one mesh of the room, like the desks of any other office, but for the arm
 * of the robot, which moves.
 */

import { addLaptop, type RoomKit } from '../places/room-kit.js';
import type { PlaceBuilder } from '../places/place-builder.js';
import { ARM_AT } from './lab-arm.js';
import { addBay, baysOf } from './lab-bays.js';
import type { OfficeLayout } from './office-layout.js';
import type { MovingPart } from './office-room.js';
import type { OfficeLook } from './office-templates.js';

const LAB_EXTRAS = Object.freeze([
  'glass-front',
  'hoods',
  'freezers',
  'robot-bench',
  'coats',
  'elements',
] as const);
export type LabExtra = (typeof LAB_EXTRAS)[number];

export const isLabExtra = (extra: string): extra is LabExtra =>
  LAB_EXTRAS.some((one) => one === extra);

const STEEL = 0xb9c1c5;
const WHITE_ENAMEL = 0xeef1f0;
const DARK = 0x2c2a2b;
const GLASS = 0xcfe2e4;
const PAPER = 0xf7f8f8;
/** Caps and what is in the bottles. Buffers are clear, and everybody dyes one of them. */
const LIQUIDS: readonly number[] = Object.freeze([
  0x4fa3c7, 0xe0a83c, 0xc9576a, 0x6fae7c, 0x8a74bd, 0xe07f4c,
]);
const BOTTLES: readonly number[] = Object.freeze([0xe9f0f0, 0xd5e4e6, 0x8a5a33, 0xf4f2ea]);
const DUCK = 0xf2c230;

/** The top of a bench, and what is standing on it. */
const TOP_M = 0.755;
/** Where the glass between the sofas and the benches is. */
const GLASS_Z = 4.62;
const GLASS_TOP_M = 2.5;
/** Half the way through it: there is no door, or everybody would have to be let in. */
const WAY_M = 0.95;
const ROBOT_M = Object.freeze({ w: 1.5, d: 0.8 });

type Random = () => number;
const pick = (list: readonly number[], random: Random): number =>
  list[Math.floor(random() * list.length)] ?? 0xffffff;

function bottle(b: PlaceBuilder, x: number, y: number, z: number, random: Random): void {
  const tall = 0.09 + random() * 0.09;
  const wide = 0.028 + random() * 0.018;
  const hex = pick(BOTTLES, random);
  b.tin(x, y, z, wide, wide, tall, { hex }, { sides: 6, top: null });
  b.tin(x, y + tall, z, wide, wide * 0.45, 0.02, { hex }, { sides: 6, top: null });
  b.tin(x, y + tall + 0.02, z, wide * 0.6, wide * 0.6, 0.022, { hex: pick(LIQUIDS, random) });
}

/** A cone of glass, a third full. */
function flask(b: PlaceBuilder, x: number, y: number, z: number, liquid: number): void {
  b.tin(x, y, z, 0.062, 0.045, 0.05, { hex: liquid }, { sides: 8, top: null });
  b.tin(x, y + 0.05, z, 0.045, 0.018, 0.075, { hex: GLASS }, { sides: 8, top: null });
  b.tin(x, y + 0.125, z, 0.018, 0.022, 0.04, { hex: GLASS }, { sides: 8 });
}

function microscope(b: PlaceBuilder, x: number, z: number): void {
  b.at(x, TOP_M, z, 0, () => {
    b.box(0, 0, 0, 0.17, 0.03, 0.22, { hex: DARK });
    b.box(0, 0.03, 0.08, 0.06, 0.27, 0.05, { hex: WHITE_ENAMEL });
    b.box(0, 0.11, 0, 0.13, 0.015, 0.12, { hex: DARK });
    b.box(0, 0.27, 0.02, 0.06, 0.05, 0.17, { hex: WHITE_ENAMEL });
    b.tin(0, 0.15, 0, 0.012, 0.024, 0.12, { hex: STEEL }, { sides: 6 });
    b.panel(0, 0.04, -0.111, 0.05, 0.012, { hex: 0xfff1c4, glow: 1.2 });
    // Two eyepieces, on the side of whoever is on the stool.
    for (const side of [-1, 1]) {
      b.tin(side * 0.03, 0.32, -0.05, 0.016, 0.016, 0.05, { hex: DARK }, { sides: 6 });
    }
  });
}

function centrifuge(b: PlaceBuilder, x: number, z: number, accent: number): void {
  b.at(x, TOP_M, z, 0, () => {
    b.box(0, 0, 0, 0.32, 0.15, 0.32, { hex: WHITE_ENAMEL });
    b.tin(0, 0.15, 0.01, 0.145, 0.13, 0.05, { hex: accent }, { sides: 10 });
    b.panel(-0.05, 0.05, -0.163, 0.13, 0.05, { hex: 0x9fe3b4, glow: 1 });
    b.box(0.09, 0.05, -0.165, 0.04, 0.04, 0.01, { hex: DARK });
  });
}

/** Ninety-six holes are too many to draw. A dozen of them say the same. */
function plate(b: PlaceBuilder, x: number, y: number, z: number, random: Random): void {
  b.box(x, y, z, 0.128, 0.018, 0.086, { hex: 0xf4f6f5 });
  const hex = pick(LIQUIDS, random);
  for (let i = 0; i < 12; i += 1) {
    const [column, row] = [i % 4, Math.floor(i / 4)];
    if (random() < 0.16) continue;
    b.tiledFloor(x - 0.042 + column * 0.028, y + 0.0195, z - 0.024 + row * 0.024, 0.017, 0.015, 1, {
      hex,
    });
  }
}

function tubes(b: PlaceBuilder, x: number, z: number, random: Random, accent: number): void {
  b.box(x, TOP_M, z, 0.24, 0.05, 0.09, { hex: accent });
  for (let i = 0; i < 5; i += 1) {
    if (random() < 0.15) continue;
    const at = x - 0.09 + i * 0.045;
    b.box(at, TOP_M + 0.05, z, 0.02, 0.06, 0.02, { hex: GLASS });
    b.box(at, TOP_M + 0.11, z, 0.024, 0.018, 0.024, { hex: pick(LIQUIDS, random) });
  }
}

/** Pipettes on their stand, which is the first thing anybody labels with their name. */
function pipettes(b: PlaceBuilder, x: number, z: number): void {
  b.tin(x, TOP_M, z, 0.08, 0.08, 0.02, { hex: DARK }, { sides: 8 });
  b.box(x, TOP_M, z, 0.02, 0.3, 0.02, { hex: STEEL });
  for (let i = 0; i < 4; i += 1) {
    const turn = (i / 4) * Math.PI * 2 + 0.4;
    const [px, pz] = [x + Math.sin(turn) * 0.065, z + Math.cos(turn) * 0.065];
    b.box(px, TOP_M + 0.17, pz, 0.026, 0.13, 0.026, { hex: PAPER });
    b.box(px, TOP_M + 0.3, pz, 0.018, 0.025, 0.018, { hex: LIQUIDS[i] ?? 0xffffff });
    b.box(px, TOP_M + 0.07, pz, 0.012, 0.1, 0.012, { hex: GLASS });
  }
}

/** Something round and orange on a hot plate, being stirred since Tuesday. */
function hotplate(b: PlaceBuilder, x: number, z: number, random: Random): void {
  b.box(x, TOP_M, z, 0.18, 0.08, 0.2, { hex: WHITE_ENAMEL });
  b.box(x, TOP_M + 0.08, z + 0.01, 0.16, 0.012, 0.16, { hex: STEEL });
  b.panel(x + 0.04, TOP_M + 0.03, z - 0.103, 0.03, 0.03, { hex: 0xff8a5c, glow: 1.1 });
  flask(b, x, TOP_M + 0.092, z + 0.01, pick(LIQUIDS, random));
}

function duck(b: PlaceBuilder, x: number, y: number, z: number): void {
  b.box(x, y, z, 0.07, 0.045, 0.09, { hex: DUCK });
  b.box(x, y + 0.045, z - 0.02, 0.045, 0.04, 0.045, { hex: DUCK });
  b.box(x, y + 0.055, z - 0.05, 0.026, 0.012, 0.022, { hex: 0xe0702c });
}

/**
 * One place at a bench, seen by whoever sits at it: local +z is away from him, and at that edge
 * is the shelf he shares with whoever is on the other side.
 */
export function benchTop(
  b: PlaceBuilder,
  look: Pick<OfficeLook, 'deskM' | 'trim'>,
  how: { readonly accent: number; readonly mine: boolean; readonly random: Random },
): void {
  const { w, d } = look.deskM;
  const { accent, mine, random } = how;
  const edge = d / 2 - 0.09;
  // Drawers under one end, knees under the other.
  b.box(w / 2 - 0.28, 0.08, 0.06, 0.46, 0.62, d * 0.72, { hex: WHITE_ENAMEL });
  for (const y of [0.24, 0.42, 0.6]) {
    b.box(w / 2 - 0.28, y, 0.055 - d * 0.36, 0.16, 0.018, 0.02, { hex: look.trim });
  }
  for (const side of [-1, 1]) {
    b.box(side * (w / 2 - 0.03), TOP_M, edge + 0.05, 0.03, 0.82, 0.04, { hex: STEEL });
  }
  for (const up of [1.14, 1.42]) {
    b.box(0, up, edge, w - 0.04, 0.025, 0.17, { hex: WHITE_ENAMEL });
    b.box(0, up - 0.012, edge - 0.09, w - 0.04, 0.045, 0.012, { hex: accent });
    const count = 6 + Math.floor(random() * 4);
    for (let i = 0; i < count; i += 1) {
      if (random() < 0.2) continue;
      bottle(b, ((i + 0.5) / count - 0.5) * (w - 0.16), up + 0.025, edge - 0.005, random);
    }
  }
  // Under the lower shelf there is light on the bench, where there is work on it.
  b.box(0, 1.11, edge - 0.02, w * 0.7, 0.02, 0.05, { hex: 0xf3fbff, glow: 1.15 });

  if (mine) {
    b.at(0, TOP_M + 0.01, 0.02, Math.PI, () => {
      addLaptop(b, 0xc9d0d4, true);
    });
    tubes(b, -w / 2 + 0.24, 0.05, random, accent);
    duck(b, w / 2 - 0.4, TOP_M, 0.02);
    return;
  }
  const things = [
    (x: number) => {
      microscope(b, x, 0.02);
    },
    (x: number) => {
      centrifuge(b, x, 0.08, accent);
    },
    (x: number) => {
      hotplate(b, x, 0.06, random);
    },
    (x: number) => {
      pipettes(b, x, 0.08);
      plate(b, x, TOP_M, -0.16, random);
    },
    (x: number) => {
      tubes(b, x, 0.02, random, accent);
      plate(b, x + 0.02, TOP_M, -0.16, random);
    },
    (x: number) => {
      for (const i of [0, 1, 2]) {
        flask(b, x - 0.13 + i * 0.13, TOP_M, 0.08, LIQUIDS[(i * 2) % LIQUIDS.length] ?? 0xffffff);
      }
    },
  ];
  const first = Math.floor(random() * things.length);
  const then = first + 1 + Math.floor(random() * (things.length - 1));
  things[first]?.(-w * 0.27);
  if (random() > 0.25) things[then % things.length]?.(w * 0.25);
}

interface How {
  readonly look: OfficeLook;
  readonly layout: OfficeLayout;
  readonly accent: number;
  readonly random: Random;
  /** Which of the companies of its building this is. */
  readonly neighbour: number;
}

/** Frames and a frosted band. The glass itself would be one more material, and nobody sees it. */
function glassFront(kit: RoomKit, { look, layout, accent }: How): void {
  const { b } = kit;
  const half = layout.size.width / 2;
  const trim = { hex: look.trim };
  b.box(0, GLASS_TOP_M, GLASS_Z, half * 2, 0.1, 0.09, trim);
  for (const side of [-1, 1]) {
    const wide = half - WAY_M;
    const middle = side * (WAY_M + wide / 2);
    const bays = Math.max(2, Math.round(wide / 1.25));
    b.box(middle, 0, GLASS_Z, wide, 0.09, 0.09, trim);
    for (let i = 0; i <= bays; i += 1) {
      const x = side * (WAY_M + 0.03 + (i / bays) * (wide - 0.06));
      b.box(x, 0.09, GLASS_Z, 0.055, GLASS_TOP_M - 0.09, 0.07, trim);
    }
    // At the height of a forehead, so that nobody finds the glass with one.
    b.box(middle, 1.02, GLASS_Z, wide, 0.26, 0.014, { hex: 0xe7f0f0 });
    b.box(middle, 1.02, GLASS_Z, wide, 0.03, 0.018, { hex: accent });
    b.box(middle, 1.25, GLASS_Z, wide, 0.03, 0.018, { hex: accent });
    const inner = side * WAY_M;
    kit.solid(
      Math.min(inner, side * half),
      GLASS_Z - 0.05,
      Math.max(inner, side * half),
      GLASS_Z + 0.05,
      GLASS_TOP_M,
    );
  }
}

/** Behind the glass of a hood it is always bright, and there is always something bubbling. */
function hood(kit: RoomKit, x: number, wall: number, { accent, random }: How): void {
  const { b } = kit;
  const [w, d, h] = [1.5, 0.84, 2.35];
  const z = wall - d / 2;
  kit.solid(x - w / 2, wall - d, x + w / 2, wall);
  b.at(x, 0, z, Math.PI, () => {
    b.box(0, 0, 0, w, 0.78, d - 0.06, { hex: WHITE_ENAMEL });
    for (const side of [-1, 1]) {
      b.box(side * 0.36, 0.12, d / 2 - 0.02, 0.66, 0.56, 0.02, { hex: 0xdde4e4 });
      b.box(side * 0.1, 0.56, d / 2, 0.03, 0.09, 0.02, { hex: DARK });
      b.box(side * (w / 2 - 0.06), 0.78, 0, 0.12, h - 0.78, d, { hex: WHITE_ENAMEL });
    }
    b.box(0, 0.78, 0, w, 0.05, d, { hex: STEEL });
    b.box(0, h - 0.5, 0, w, 0.5, d, { hex: WHITE_ENAMEL });
    // Inside: the back, lit, and the light it is lit by.
    b.panel(0, 0.83, -d / 2 + 0.08, w - 0.24, h - 1.33, { hex: 0xdcebee, glow: 0.92 });
    b.box(0, h - 0.54, 0.05, w - 0.3, 0.04, 0.1, { hex: 0xf3fbff, glow: 1.25 });
    // The sash, half way up. It is never supposed to be higher than this.
    b.box(0, 1.33, d / 2 - 0.05, w - 0.24, 0.05, 0.04, { hex: accent });
    b.box(0, h - 0.42, d / 2, 0.5, 0.2, 0.015, { hex: DARK });
    b.panel(-0.12, h - 0.38, d / 2 + 0.012, 0.18, 0.11, { hex: 0x9fe3b4, glow: 1 });
    b.panel(0.12, h - 0.35, d / 2 + 0.012, 0.05, 0.05, { hex: 0xffd98a, glow: 1.1 });
    const floor = 0.83;
    b.box(-0.42, floor, 0.02, 0.02, 0.62, 0.02, { hex: STEEL });
    b.tin(
      -0.33,
      floor + 0.3,
      0.02,
      0.05,
      0.085,
      0.07,
      { hex: pick(LIQUIDS, random) },
      { sides: 8 },
    );
    b.tin(-0.33, floor + 0.37, 0.02, 0.085, 0.03, 0.08, { hex: GLASS }, { sides: 8 });
    b.box(-0.33, floor, 0.02, 0.17, 0.09, 0.18, { hex: DARK });
    for (const i of [0, 1, 2])
      flask(b, 0.02 + i * 0.16, floor, 0.02 + (i % 2) * 0.12, pick(LIQUIDS, random));
    if (random() > 0.5) duck(b, 0.46, floor, 0.2);
  });
  // Up to the ceiling, where it all goes, and after that it is weather.
  b.box(x, h, wall - 0.36, 0.34, kit.plan.size.height - h, 0.34, { hex: STEEL });
}

/** Taller than anybody, colder than anywhere, and the only thing here with an alarm of its own. */
function freezer(
  kit: RoomKit,
  x: number,
  wall: number,
  { accent, random }: How,
  warm: boolean,
): void {
  const { b } = kit;
  const [w, d, h] = [0.86, 0.8, 1.98];
  kit.solid(x - w / 2, wall - d, x + w / 2, wall);
  b.at(x, 0, wall - d / 2, Math.PI, () => {
    b.box(0, 0.08, 0, w, h - 0.08, d - 0.05, { hex: WHITE_ENAMEL });
    b.box(0, 0, 0, w - 0.08, 0.08, d - 0.12, { hex: DARK });
    b.box(0, 0.2, d / 2 - 0.02, w - 0.05, 1.32, 0.05, { hex: 0xe3e9ea });
    b.box(0, 1.56, d / 2 - 0.02, w - 0.05, 0.38, 0.05, { hex: accent });
    b.box(w / 2 - 0.1, 0.72, d / 2 + 0.03, 0.045, 0.46, 0.05, { hex: DARK });
    b.box(-0.06, 1.66, d / 2 + 0.01, 0.36, 0.17, 0.012, { hex: DARK });
    minusEighty(b, -0.19, 1.695, d / 2 + 0.018, warm ? 0xffb199 : 0xa8e6ff);
    // Notes, and one magnet that has outlived two companies.
    for (let i = 0; i < 3; i += 1) {
      b.panel(-0.22 + i * 0.17, 1.02 + random() * 0.26, d / 2 + 0.008, 0.1, 0.1, {
        hex: [0xf6e27a, 0xf3b6c4, 0xbfe3c4][i] ?? PAPER,
      });
    }
    b.box(-0.2, h, 0.05, 0.4, 0.16, 0.3, { hex: 0xc79a62 });
  });
}

/** A minus, an 8 and a 0, in the bars of an old clock. */
function minusEighty(b: PlaceBuilder, x: number, y: number, z: number, hex: number): void {
  const [w, h, t] = [0.062, 0.05, 0.013];
  const paint = { hex, glow: 1.2 };
  const across = (at: number, up: number): void => {
    b.panel(at + w / 2, y + up, z, w, t, paint);
  };
  across(x, h);
  for (const [digit, middle] of [
    [1, true],
    [2, false],
  ] as const) {
    const left = x + digit * 0.092;
    across(left, 0);
    across(left, 2 * h);
    if (middle) across(left, h);
    for (const side of [0, 1]) b.panel(left + side * w, y, z, t, 2 * h + t, paint);
  }
}

/** Where the arm of a room this deep turns, for whoever moves it. */
export const armSpot = (depth: number): MovingPart['at'] => ({
  x: -ARM_AT.x,
  y: ARM_AT.y,
  z: depth - ROBOT_M.d / 2 - ARM_AT.z,
});

/** The bench of the robot that does the pipetting, in its cage. */
function robotBench(kit: RoomKit, wall: number, { accent, random, look }: How): void {
  const { b } = kit;
  const { w, d } = ROBOT_M;
  kit.solid(-w / 2, wall - d, w / 2, wall);
  b.at(0, 0, wall - d / 2, Math.PI, () => {
    b.box(0, 0, 0, w, 0.76, d - 0.04, { hex: WHITE_ENAMEL });
    b.box(0, 0.5, d / 2 - 0.02, w, 0.06, 0.02, { hex: accent });
    b.box(0, 0.76, 0, w + 0.04, 0.04, d, { hex: look.deskTop });
    for (const side of [-1, 1]) {
      for (const deep of [-1, 1]) {
        b.box(side * (w / 2 - 0.03), 0.8, deep * (d / 2 - 0.04), 0.05, 1.2, 0.05, { hex: STEEL });
      }
    }
    b.box(0, 2, 0, w, 0.09, d, { hex: WHITE_ENAMEL });
    b.panel(0, 1.99, d / 2 + 0.004, w * 0.8, 0.03, { hex: accent, glow: 1.2 });
    b.box(0, 1.97, 0, w - 0.3, 0.025, 0.16, { hex: 0xf3fbff, glow: 1.2 });
    for (let i = 0; i < 8; i += 1) {
      const [column, row] = [i % 4, Math.floor(i / 4)];
      plate(b, -0.5 + column * 0.18, 0.8, 0.02 + row * 0.2, random);
    }
    // Dark behind the arm, which is white, or nobody would see it work.
    b.panel(0, 0.8, -d / 2 + 0.03, w - 0.1, 1.2, { hex: 0x6f8791 });
    // Only what the arm turns on. The arm is a mesh of its own, see lab-arm.ts.
    b.tin(ARM_AT.x, 0.8, ARM_AT.z, 0.13, 0.1, 0.14, { hex: DARK }, { sides: 10 });
    b.tin(ARM_AT.x, 0.94, ARM_AT.z, 0.06, 0.06, 0.62, { hex: STEEL }, { sides: 8 });
    b.box(-0.13, 0.8, -0.26, 0.17, 0.12, 0.17, { hex: 0xe3b23c });
  });
}

/** Past the glass and before the first window. */
const COATS_Z = 5.65;

/** Coats on hooks: one more than there are people, and one that nobody has ever claimed. */
function coats(kit: RoomKit, { accent, layout, random }: How): void {
  const { b } = kit;
  const wall = layout.side === 1 ? 'east' : 'west';
  // Along the sofas, whichever way that wall runs.
  const along = (z: number): number => (z - layout.size.depth / 2) * (wall === 'east' ? 1 : -1);
  kit.onWall(wall, () => {
    b.box(along(COATS_Z), 1.78, 0.03, 1.7, 0.08, 0.05, { hex: accent });
    for (let i = 0; i < 4; i += 1) {
      const x = along(COATS_Z) - 0.63 + i * 0.42;
      const long = 0.95 + random() * 0.1;
      const hex = i === 2 ? 0xd7e4ec : 0xf5f5f1;
      b.box(x, 1.74 - long, 0.09, 0.3, long, 0.12, { hex });
      for (const side of [-1, 1]) {
        b.box(x + side * 0.18, 1.12, 0.09, 0.08, 0.56, 0.1, { hex: 0xeaebe6 });
      }
      b.box(x, 1.74 - long, 0.153, 0.012, long - 0.12, 0.006, { hex: 0xc6cbca });
      b.box(x + 0.08, 1.42, 0.153, 0.05, 0.06, 0.006, { hex: pick(LIQUIDS, random) });
    }
    // Goggles, on a nail.
    b.box(along(COATS_Z) + 1.05, 1.5, 0.05, 0.17, 0.07, 0.06, { hex: 0x9fd0dc });
  });
}

/** Which squares of the table are there, row by row: a gap is a bigger thing than an element. */
const ELEMENTS = Object.freeze([
  'x................x',
  'xx..........xxxxxx',
  'xx..........xxxxxx',
  'xxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxx',
]);
const FAMILIES: readonly number[] = Object.freeze([
  0xe58a72, 0xe9b75c, 0x8fb9d4, 0x9ccf9a, 0xb7a3da, 0xf0dc84,
]);

function elements(kit: RoomKit, { layout }: How): void {
  const { b } = kit;
  const wall = layout.side === 1 ? 'west' : 'east';
  const z = COATS_Z;
  const x = (z - layout.size.depth / 2) * (wall === 'east' ? 1 : -1);
  kit.onWall(wall, () => {
    b.box(x, 1.18, 0.02, 1.62, 0.84, 0.03, { hex: PAPER });
    ELEMENTS.forEach((row, r) => {
      [...row].forEach((square, c) => {
        if (square !== 'x') return;
        const family = c < 2 ? c : c < 12 ? 2 : 3 + ((c + (r > 3 ? 1 : 0)) % 3);
        b.panel(x - 0.7225 + c * 0.085, 1.86 - r * 0.115, 0.037, 0.073, 0.095, {
          hex: FAMILIES[family] ?? PAPER,
        });
      });
    });
  });
}

export function furnishLab(kit: RoomKit, extra: LabExtra, how: How): void {
  const { layout, random } = how;
  const { width, depth } = layout.size;
  switch (extra) {
    case 'glass-front':
      glassFront(kit, how);
      return;
    case 'robot-bench':
      robotBench(kit, depth, how);
      return;
    case 'hoods': {
      // As many as fit between the robot and the freezers.
      const count = width > 14 ? 2 : 1;
      for (let i = 0; i < count; i += 1) hood(kit, layout.side * (1.72 + i * 1.6), depth, how);
      return;
    }
    case 'freezers': {
      const count = width > 14 ? 4 : 3;
      const warm = Math.floor(random() * 9);
      for (let i = 0; i < count; i += 1) {
        const x = -layout.side * (1.32 + i * 0.93);
        // Next to the wall there is always a freezer: no laboratory does without.
        const bay = baysOf(how.neighbour)[i];
        if (bay === undefined) freezer(kit, x, depth, how, warm === i);
        else addBay(kit, bay, x, depth, how);
      }
      return;
    }
    case 'coats':
      coats(kit, how);
      return;
    case 'elements':
      elements(kit, how);
  }
}
