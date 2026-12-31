/**
 * The flat on the third floor. One comes in to a small hall with the bathroom door straight
 * ahead, a kitchen on the left and, on the right, the room with the bed, the desk and the bay
 * window over the street. How much is in it is what the rent has paid for; the rooms are the same.
 */

import type { BufferGeometry } from 'three';

import type { BedKind } from '../career/contract.js';
import { createKit, finishRoom, type CareerRoom, type Origin } from '../career/office-room.js';
import { PlaceBuilder, type Paint } from '../places/place-builder.js';
import { WARM, WHITE, type Lamp, type RoomKit, type Spot } from '../places/room-kit.js';
import { SHELL_M } from '../places/rooms.js';
import { ball } from '../sights/shapes.js';
import { addBathroom, buildBathDoor } from './bathroom.js';
import {
  ACROSS_Z,
  addBoards,
  addDisc,
  addFace,
  addOpening,
  ARCH,
  BATH_DOOR,
  BATH_WINDOW,
  BAY,
  COLOURS,
  DOOR_X,
  FLAT_SIZE,
  HALF,
  HEAD_M,
  INNER_WALLS,
  KITCHEN_X,
  layFloor,
  LOOKS,
  SKIN_M,
} from './plan.js';
import { addView, type Hour } from './view.js';

const SIZE = FLAT_SIZE;
/** The hall goes on past the front door, for a camera behind somebody who has just come in. */
const APRON_M = 4.5;
/** The middle of the big room, and of the wall in the hall on the far side of the arch. */
const ROOM_X = -(HALF + SKIN_M) / 2;
const HALL_END = ACROSS_Z - SKIN_M;

/** Along the wall, its head at the front of the flat. */
const BED = Object.freeze({ x: -2.36, z: 1.12, w: 1.26, d: 1.98 });
const DESK_Z = 4.32;
const MUSIC_Z = 3.72;

/** The bed as somebody lying in it sees the room: the eye, and what it is turned to. */
export const PILLOW = Object.freeze({
  eye: Object.freeze([-2.3, 0.88, 0.5] as const),
  to: Object.freeze([-1.6, 1.3, 6.1] as const),
});
/** Beside the bed, facing the window: where one lies down from and gets up to. */
export const BEDSIDE: Spot = Object.freeze({ x: -1.2, z: 1.7, headingRad: 0 });
/** At the window seat. */
export const AT_WINDOW: Spot = Object.freeze({ x: BAY.x, z: 5.4, headingRad: 0 });
/** At the desk, and at the rings in the kitchen. */
export const AT_DESK: Spot = Object.freeze({ x: -1.85, z: DESK_Z, headingRad: -Math.PI / 2 });
export const AT_STOVE: Spot = Object.freeze({ x: 1.95, z: 1.7, headingRad: Math.PI / 2 });
/** In front of the record player, or of the radio where there is none. */
export const AT_MUSIC: Spot = Object.freeze({ x: -1.25, z: 3.55, headingRad: Math.PI / 2 });
/** The middle of the record on the player, and the top of the pot on the stove. */
export const RECORD = Object.freeze({ x: -SKIN_M - 0.24, y: 0.75, z: MUSIC_Z - 0.4 });
export const POT = Object.freeze({ x: 2.74, y: 1.17, z: 1.67 });

interface Light {
  readonly ambient: readonly [number, number, number];
  /** How much of the lamps is on, and what comes in at the window. */
  readonly lamps: number;
  readonly window: number;
  readonly tint: readonly [number, number, number];
}
const LIGHTS: Readonly<Record<Hour, Light>> = Object.freeze({
  morning: { ambient: [0.6, 0.55, 0.47], lamps: 0.12, window: 1.05, tint: [1, 0.85, 0.6] },
  day: { ambient: [0.62, 0.61, 0.58], lamps: 0.1, window: 0.9, tint: WHITE },
  dusk: { ambient: [0.46, 0.385, 0.35], lamps: 0.8, window: 0.62, tint: [1, 0.6, 0.42] },
  night: { ambient: [0.31, 0.265, 0.275], lamps: 1.05, window: 0.2, tint: [0.62, 0.75, 1] },
});

/** The pane in the bathroom door: the day behind it, or the lamp. */
const FROSTED: Readonly<Record<Hour, Paint>> = Object.freeze({
  morning: { hex: 0xffe6bd, glow: 1 },
  day: { hex: 0xd9ebf1, glow: 1 },
  dusk: { hex: 0xf6ad84, glow: 0.95 },
  night: { hex: 0xf3d79c, glow: 0.92 },
});

const { wall: WALL, accent: ACCENT, trim: TRIM, walnut: WALNUT, dark: DARK } = COLOURS;

export interface Flat extends CareerRoom {
  /** The street outside the window, a mesh of its own: it is far larger than the room. */
  readonly view: BufferGeometry;
  /** The bathroom door, hinged at its own origin. */
  readonly door: BufferGeometry;
}

/** The back wall, which has the window in it, and the window. */
function addBay(kit: RoomKit, kind: BedKind, hour: Hour): void {
  const { b } = kit;
  const { half, inner, out, sill, head } = BAY;
  const { height, depth } = SIZE;
  const wall: Paint = { hex: WALL };
  const trim: Paint = { hex: TRIM };
  for (const [from, to] of [
    [-HALF, BAY.x - half],
    [BAY.x + half, -SKIN_M],
  ] as const) {
    addFace(b, (from + to) / 2, depth, LOOKS.out, to - from, 0, height, wall);
    addBoards(b, (from + to) / 2, depth, LOOKS.out, to - from);
  }
  b.at(BAY.x, 0, depth, LOOKS.out, () => {
    for (const at of [-1, 1]) b.box(at * (half + 0.05), 0, 0.03, 0.12, head + 0.06, 0.08, trim);
    b.tiledPanel(0, head, 0, half * 2, height - head, 1, wall);
    b.box(0, head, 0.04, half * 2 + 0.34, 0.14, 0.1, trim);
    // The seat in the window, with a drawer in it and two cushions on it.
    b.panel(0, 0, 0, half * 2, sill, { hex: ACCENT });
    for (const at of [-0.55, 0.55]) {
      b.box(at, 0.09, 0.01, 1, sill - 0.17, 0.03, { hex: 0x4d807a });
      b.box(at, 0.24, 0.035, 0.16, 0.03, 0.03, { hex: 0xd6a94a });
    }
  });
  b.at(BAY.x, 0, depth, 0, () => {
    const cloth: Paint = { hex: 0xd9a94f };
    // Seen from above, so wound the other way round from a floor facing down.
    b.quad(
      [half, sill + 0.09, -0.04],
      [-half, sill + 0.09, -0.04],
      [-inner, sill + 0.09, out],
      [inner, sill + 0.09, out],
      cloth,
    );
    b.quad(
      [half, sill, -0.04],
      [-half, sill, -0.04],
      [-half, sill + 0.09, -0.04],
      [half, sill + 0.09, -0.04],
      {
        hex: 0xbb8c3a,
      },
    );
    b.at(-0.66, sill + 0.09, 0.3, 0.5, () => {
      b.box(0, 0, 0, 0.46, 0.42, 0.15, { hex: 0xc2543f });
    });
    b.at(0.66, sill + 0.09, 0.32, -0.55, () => {
      b.box(0, 0, 0, 0.42, 0.38, 0.14, { hex: 0x3b6b86 });
    });
    b.quad([-half, head, 0], [half, head, 0], [inner, head, out], [-inner, head, out], trim);

    // Three windows: posts, a rail across, and the bright line of the glass along the bottom.
    const pane = (x0: number, z0: number, x1: number, z1: number): void => {
      const long = Math.hypot(x1 - x0, z1 - z0);
      const yaw = Math.atan2(z1 - z0, -(x1 - x0));
      b.at((x0 + x1) / 2, sill, (z0 + z1) / 2, yaw, () => {
        const tall = head - sill;
        b.box(0, 0, 0, long, 0.11, 0.07, trim);
        b.box(0, tall - 0.12, 0, long, 0.12, 0.07, trim);
        b.box(0, tall * 0.5, 0.01, long, 0.055, 0.06, trim);
        for (const side of [-1, 1]) b.box(side * (long / 2 - 0.035), 0, 0, 0.075, tall, 0.08, trim);
      });
    };
    pane(half, 0, inner, out);
    pane(inner, out, -inner, out);
    pane(-inner, out, -half, 0);

    // Curtains, tied back.
    for (const side of [-1, 1]) {
      for (let fold = 0; fold < 4; fold += 1) {
        const x = side * (half + 0.12 - fold * 0.085);
        const hex = fold % 2 === 0 ? 0xf0dcc0 : 0xe0c8a6;
        b.box(x, 0.16, -0.1 - (fold % 2) * 0.03, 0.09, 1.05, 0.07, { hex });
        b.box(x - side * fold * 0.045, 1.21, -0.1 - (fold % 2) * 0.03, 0.12, 1.32, 0.07, { hex });
      }
    }
    b.box(0, head + 0.05, -0.11, half * 2 + 0.7, 0.035, 0.035, { hex: DARK });
  });
  if (kind !== 'bad') b.at(BAY.x + 0.02, sill + 0.09, depth + 0.34, 0.35, () => addCat(b));
  const sun = sunOf(hour);
  if (sun === null) return;
  addSun(b, BAY.x, 0.58, sun, [
    [5.3, 4.36],
    [4.25, 3.2],
  ]);
}

/** Comes in by the fire escape, belongs to nobody, and is asleep on the window seat. */
function addCat(b: PlaceBuilder): void {
  const [fur, dark, pale] = [{ hex: 0xd98f4e }, { hex: 0xb86d33 }, { hex: 0xf3dcb8 }];
  ball(b, 0, 0.085, 0, [0.2, 0.095, 0.145], fur, 10, 6);
  for (const x of [-0.09, -0.02, 0.05]) b.box(x, 0.168, -0.01, 0.022, 0.014, 0.13, dark);
  // Its chin is on the cushion, clear of the rest of it.
  const [hx, hz] = [0.14, -0.15];
  ball(b, hx, 0.078, hz, [0.082, 0.072, 0.074], fur, 10, 6);
  ball(b, hx, 0.055, hz - 0.058, [0.04, 0.028, 0.026], pale, 8, 4);
  b.box(hx, 0.066, hz - 0.082, 0.014, 0.009, 0.008, { hex: 0xb5574a });
  for (const side of [-1, 1]) {
    const x = hx + side * 0.048;
    const tip: [number, number, number] = [x + side * 0.012, 0.205, hz + 0.004];
    b.triangle([x + 0.032, 0.126, hz - 0.014], [x - 0.032, 0.126, hz - 0.014], tip, fur);
    b.triangle([x + 0.018, 0.134, hz - 0.016], [x - 0.018, 0.134, hz - 0.016], [tip[0], 0.184, hz - 0.004], { hex: 0xeab09a }); // prettier-ignore
    b.triangle([x - 0.032, 0.126, hz + 0.02], [x + 0.032, 0.126, hz + 0.02], tip, dark);
    b.box(hx + side * 0.034, 0.088, hz - 0.071, 0.024, 0.006, 0.008, { hex: DARK });
  }
  // The tail comes round to the nose.
  for (let i = 0; i < 7; i += 1) {
    const turn = Math.PI * (1.02 + i * 0.09);
    ball(b, Math.cos(turn) * 0.2, 0.035, Math.sin(turn) * 0.165, [0.036, 0.032, 0.03], i > 4 ? pale : fur, 6, 4); // prettier-ignore
  }
}

const sunOf = (hour: Hour): number | null =>
  hour === 'dusk' ? 0xf0915a : hour === 'morning' ? 0xffd694 : null;

/** The window laid on the floor by a low sun, pane by pane. */
function addSun(
  b: PlaceBuilder,
  middle: number,
  wide: number,
  hex: number,
  rows: readonly (readonly [number, number])[],
): void {
  for (const step of [-1, 0, 1]) {
    const x = middle + step * wide;
    const w = wide * 0.86;
    for (const [z0, z1] of rows) {
      const slide = (z: number): number => (SIZE.depth - z) * 0.32;
      const y = 0.028;
      b.quad(
        [x - w / 2 + slide(z0), y, z0],
        [x + w / 2 + slide(z0), y, z0],
        [x + w / 2 + slide(z1), y, z1],
        [x - w / 2 + slide(z1), y, z1],
        { hex, glow: 0.92 },
      );
    }
  }
}

function addBed(kit: RoomKit, kind: BedKind): void {
  const { b } = kit;
  const { x, z, d } = BED;
  const w = kind === 'good' ? BED.w : 0.96;
  const h = kind === 'bad' ? 0.2 : 0.46;
  const at = x - (BED.w - w) / 2;
  if (kind !== 'bad') {
    b.box(at, 0.08, z, w + 0.06, 0.2, d + 0.04, { region: 'wood', hex: 0xc58a5a });
    b.box(at, 0, z - d / 2 - 0.05, w + 0.12, 1.02, 0.08, { region: 'wood', hex: 0xc58a5a });
  }
  b.box(at, Math.max(0, h - 0.2), z, w, 0.2, d, { hex: 0xf2ece0 });
  // The blanket is turned down at the top, hangs over the sides and has been slept under.
  const blanket = kind === 'good' ? 0x356b78 : kind === 'plain' ? 0x5f7396 : 0x7d7364;
  const from = z - d / 2 + 0.62;
  const long = d - 0.6;
  b.box(at, h - 0.13, from + long / 2, w + 0.09, 0.19, long, { hex: blanket });
  b.box(at, h + 0.02, from + 0.13, w + 0.1, 0.06, 0.28, { hex: 0xf7f2e6 });
  if (kind === 'good') {
    b.box(at, h - 0.11, z + d / 2 - 0.32, w + 0.13, 0.2, 0.44, { hex: 0xd9a94f });
    b.box(at + 0.14, h + 0.05, from + 0.8, 0.6, 0.035, 0.62, { hex: 0x3d7684 });
  }
  const pillows = kind === 'good' ? [-0.3, 0.3] : [0];
  for (const px of pillows) {
    b.at(at + px, h, z - d / 2 + 0.28, px * 0.2, () => {
      b.box(0, 0, 0, 0.56, 0.1, 0.38, { hex: 0xfaf6ec });
      b.box(0, 0.09, -0.02, 0.47, 0.05, 0.29, { hex: 0xfffcf4 });
    });
  }
  kit.solid(
    at - w / 2 - 0.05,
    z - d / 2 - 0.1,
    at + w / 2 + 0.05,
    z + d / 2 + 0.05,
    Math.max(0.3, h),
  );

  // Beside it a stool with a lamp and what is being read.
  const [sx, sz] = [at + w / 2 + 0.26, 0.24];
  b.tin(sx, 0, sz, 0.15, 0.18, 0.44, { hex: kind === 'bad' ? 0xb08a5a : WALNUT }, { sides: 9 });
  b.tin(sx, 0.44, sz, 0.055, 0.035, 0.13, { hex: 0xc2543f }, { sides: 8 });
  b.tin(sx, 0.55, sz, 0.12, 0.075, 0.15, { hex: 0xffdf9c, glow: 1.2 }, { sides: 10 });
  kit.solid(sx - 0.16, sz - 0.16, sx + 0.16, sz + 0.16, 0.5);

  // Drawers past the foot of it.
  if (kind === 'bad') return;
  b.at(-HALF, 0, 2.82, LOOKS.left, () => {
    b.box(0, 0.08, 0.24, 0.98, 0.84, 0.46, { hex: 0x4d807a });
    b.box(0, 0.92, 0.25, 1.04, 0.045, 0.5, { region: 'wood', hex: 0xc98f55 });
    for (let row = 0; row < 3; row += 1) {
      b.box(0, 0.13 + row * 0.26, 0.475, 0.9, 0.23, 0.025, { hex: 0x5d938c });
      for (const side of [-0.24, 0.24]) {
        b.box(side, 0.235 + row * 0.26, 0.5, 0.13, 0.025, 0.03, { hex: COLOURS.brass });
      }
    }
    // One of them never shuts, and it is always the socks.
    b.box(0.1, 0.6, 0.51, 0.5, 0.06, 0.05, { hex: 0xe9e0cc });
    b.box(0.24, 0.965, 0.22, 0.4, 0.2, 0.32, { hex: 0xcdb48a });
    b.box(-0.24, 0.965, 0.22, 0.28, 0.05, 0.22, { hex: COLOURS.red });
    b.box(-0.23, 1.015, 0.22, 0.25, 0.04, 0.2, { hex: 0xe8d9b0 });
  });
  kit.solid(-HALF, 2.31, -HALF + 0.5, 3.33);
}

/** Two rings, a sink and a refrigerator, along two and a half metres of wall. */
function addKitchen(kit: RoomKit, kind: BedKind): void {
  const { b } = kit;
  const isBare = kind === 'bad';
  const [from, to] = [0.8, HALL_END];
  const long = to - from;
  b.at(HALF - 0.33, 0, (from + to) / 2, LOOKS.right, () => {
    // x runs away from the front door from here.
    kit.counter(long, 0.62, 0.93, { hex: isBare ? 0xbdb6a4 : 0xe8dcc0 }, 0x9a6b44);
    const doors = 5;
    const w = long / doors;
    for (let i = 0; i < doors; i += 1) {
      const x = (i - (doors - 1) / 2) * w;
      if (i === 1) {
        // The oven, with somebody's tea towel over the handle.
        b.box(x, 0.13, 0.32, w - 0.04, 0.72, 0.015, { hex: isBare ? 0xb8b6ae : 0xf3efe2 });
        b.box(x, 0.24, 0.33, w - 0.16, 0.34, 0.012, { hex: 0x3a3d42 });
        b.box(x, 0.68, 0.36, w - 0.14, 0.025, 0.03, { hex: COLOURS.chrome });
        for (const knob of [-0.12, 0, 0.12]) {
          b.box(x + knob, 0.76, 0.335, 0.04, 0.04, 0.03, { hex: DARK });
        }
        if (!isBare) b.box(x + 0.08, 0.4, 0.385, 0.16, 0.3, 0.015, { hex: COLOURS.red });
        continue;
      }
      b.box(x, 0.13, 0.32, w - 0.05, 0.68, 0.015, { hex: isBare ? 0xc9c3b2 : 0x7fae9f });
      b.box(x + 0.15, 0.66, 0.335, 0.03, 0.09, 0.02, { hex: COLOURS.brass });
    }
    b.tiledPanel(0, 0.98, -0.325, long, 0.93, 0.62, { region: 'tile', hex: 0xdff0ea });
    const rings = -w;
    b.box(rings, 0.945, 0.02, 0.5, 0.02, 0.44, { hex: DARK });
    b.tin(rings - 0.12, 0.965, 0.08, 0.09, 0.09, 0.012, { hex: 0x5b5f63 }, { sides: 10 });
    if (!isBare) {
      // The kettle, on the ring that is free.
      const enamel: Paint = { hex: COLOURS.mustard };
      b.tin(rings - 0.12, 0.977, 0.08, 0.088, 0.062, 0.12, enamel, { sides: 12 });
      b.tin(rings - 0.12, 1.097, 0.08, 0.016, 0.012, 0.025, { hex: DARK }, { sides: 6 });
      b.box(rings - 0.215, 1.05, 0.08, 0.055, 0.022, 0.024, enamel);
      for (const dx of [-0.06, 0.06]) b.box(rings - 0.12 + dx, 1.08, 0.08, 0.012, 0.09, 0.016, { hex: DARK }); // prettier-ignore
      b.box(rings - 0.12, 1.165, 0.08, 0.132, 0.016, 0.022, { hex: DARK });
    }
    const pot: Paint = { hex: COLOURS.red };
    b.tin(rings + 0.12, 0.965, -0.02, 0.105, 0.115, 0.12, pot, { sides: 14 });
    b.tin(rings + 0.12, 1.085, -0.02, 0.122, 0.118, 0.012, { hex: 0xa9432f }, { sides: 14 });
    b.tin(rings + 0.12, 1.097, -0.02, 0.11, 0.05, 0.028, pot, { sides: 14 });
    b.tin(rings + 0.12, 1.125, -0.02, 0.016, 0.022, 0.026, { hex: DARK }, { sides: 8 });
    for (const dx of [-0.135, 0.135])
      b.box(rings + 0.12 + dx, 1.045, -0.02, 0.05, 0.018, 0.07, pot);
    const sink = w * 0.8;
    b.box(sink, 0.946, 0.03, 0.5, 0.008, 0.38, { hex: 0x9aa5aa });
    b.box(sink, 0.95, -0.2, 0.03, 0.28, 0.03, { hex: COLOURS.chrome });
    b.box(sink, 1.21, -0.12, 0.03, 0.03, 0.19, { hex: COLOURS.chrome });
    // Yesterday's cup.
    const cup = { sides: 8, top: { hex: 0x4a2c1a } };
    b.tin(0.05, 0.943, 0.14, 0.035, 0.045, 0.1, { hex: 0xf0b94c }, cup);
    if (isBare) return;

    b.box(long / 2 - 0.26, 0.945, -0.02, 0.36, 0.025, 0.24, { region: 'wood', hex: 0xd9a676 });
    for (const [dx, dz, hex] of [
      [-0.07, 0, 0xf0a030],
      [0.06, 0.03, 0xf0a030],
      [0, -0.07, 0xc9d15a],
    ] as const) {
      b.tin(long / 2 - 0.26 + dx, 0.97, dz, 0.045, 0.045, 0.07, { hex }, { sides: 7 });
    }
    // Over the head of whoever cooks, and over the camera behind them when they turn round.
    b.box(0, 1.98, -0.2, long, 0.035, 0.24, { region: 'wood', hex: 0xd9a676 });
    kit.goods(-0.62, 2.015, -0.2, 0.96, 0.24, 0.16, { region: 'jars' });
    for (let i = 0; i < 4; i += 1) {
      const hex = [0xf6f1e4, 0x7fb0a8, 0xf6f1e4, 0xd98a5c][i] ?? 0xf6f1e4;
      b.tin(0.08 + i * 0.13, 2.015, -0.18, 0.035, 0.048, 0.1, { hex }, { sides: 8 });
    }
    b.box(0.82, 2.015, -0.2, 0.44, 0.02, 0.2, { hex: 0xf6f1e4 });
    for (const y of [2.035, 2.055, 2.075]) {
      b.box(0.82, y, -0.2, 0.42 - (y - 2.035) * 2, 0.018, 0.19, { hex: 0xe9dfca });
    }
    // A warm strip under the shelf, mugs on hooks beside it, and basil that somebody waters.
    b.box(0.1, 1.965, -0.12, 1.5, 0.014, 0.03, { hex: 0xffe3ac, glow: 1.2 });
    for (const [i, hex] of [0xc2543f, 0xf6f1e4, 0x3b6b86].entries()) {
      const x = 0.62 + i * 0.13;
      b.box(x, 1.91, -0.12, 0.008, 0.06, 0.008, { hex: DARK });
      b.tin(x, 1.81, -0.12, 0.036, 0.042, 0.09, { hex }, { sides: 8 });
    }
    b.tin(0.33, 0.943, -0.2, 0.05, 0.065, 0.1, { hex: 0xb7643f }, { sides: 9, top: { hex: 0x3b2a20 } }); // prettier-ignore
    kit.leaves(0.33, 1.02, -0.2, 0.2, 9);
    if (kind !== 'good') return;
    // Pans on a rail, biggest first, and a second shelf that nobody can reach.
    b.box(-0.1, 1.76, -0.29, 1.3, 0.02, 0.02, { hex: COLOURS.brass });
    for (const [dx, r] of [
      [-0.6, 0.15],
      [-0.28, 0.12],
      [0, 0.09],
    ] as const) {
      b.box(dx, 1.61, -0.28, 0.025, 0.16, 0.015, { hex: DARK });
      b.at(dx, 1.61 - r, -0.3, 0, () => {
        addDisc(b, 0, 0, 0.03, r, { hex: 0xb8703f }, 14);
        addDisc(b, 0, 0, 0.034, r * 0.84, { hex: 0xd08a52 }, 14);
      });
    }
    b.box(0, 2.4, -0.2, long, 0.035, 0.24, { region: 'wood', hex: 0xd9a676 });
    kit.goods(0.55, 2.435, -0.2, 0.9, 0.24, 0.16, { region: 'boxes' });
    b.tin(-0.35, 2.435, -0.2, 0.07, 0.1, 0.16, { hex: 0x3f8f96 }, { sides: 9 });
    b.tin(-0.62, 2.435, -0.2, 0.1, 0.07, 0.2, { hex: COLOURS.mustard }, { sides: 9 });
  });
  kit.solid(HALF - 0.67, from, HALF, to, 0.95);
  if (!isBare) {
    b.tin(HALF - 0.14, 2.015, 3.16, 0.055, 0.075, 0.12, { hex: 0xb7643f }, { sides: 8 });
    kit.leaves(HALF - 0.16, 2.12, 3.12, 0.42, 7);
  }
  // The refrigerator hums by the door.
  b.at(HALF - 0.35, 0, 0.42, LOOKS.right, () => {
    const hex = isBare ? 0xd2cec2 : 0x9fc9bf;
    b.box(0, 0.05, 0, 0.66, 1.62, 0.66, { hex });
    b.box(0, 1.1, 0.335, 0.64, 0.015, 0.02, { hex: 0x5f7c76 });
    for (const y of [0.72, 1.2]) b.box(0.25, y, 0.36, 0.03, 0.26, 0.04, { hex: 0xe9eef0 });
    b.panel(-0.08, 1.26, 0.34, 0.2, 0.2, { region: 'noteTwo' });
    b.panel(-0.1, 0.8, 0.34, 0.17, 0.17, { region: 'noteOne' });
    if (isBare) return;
    b.box(0.08, 1.67, 0, 0.36, 0.2, 0.3, { hex: 0xcdb48a });
  });
  kit.solid(HALF - 0.72, 0, HALF, from, 1.45);
  if (isBare) return;

  // Breakfast for one, or two who like each other.
  const [tx, tz] = [2.0, 2.98];
  b.tin(tx, 0, tz, 0.17, 0.03, 0.03, { hex: DARK }, { sides: 12 });
  b.tin(tx, 0.03, tz, 0.022, 0.022, 0.7, { hex: DARK }, { sides: 6 });
  b.tin(tx, 0.72, tz, 0.27, 0.27, 0.03, { hex: 0xf7f2e6 }, { sides: 18 });
  kit.cup(tx - 0.08, 0.75, tz - 0.05, 0x3b6b86);
  b.tin(tx + 0.1, 0.75, tz + 0.08, 0.04, 0.03, 0.14, { hex: 0x7fb0a8 }, { sides: 8 });
  kit.leaves(tx + 0.1, 0.86, tz + 0.08, 0.2, 6);
  kit.solid(tx - 0.26, tz - 0.26, tx + 0.26, HALL_END, 0.75);
}

function addDesk(kit: RoomKit, kind: BedKind): void {
  const { b } = kit;
  const [x, z] = [-HALF + 0.38, DESK_Z];
  const wood: Paint = { region: 'wood', hex: 0xe0b184 };
  if (kind === 'bad') {
    // Two boxes and a board do just as well.
    for (const dz of [-0.45, 0.45]) b.box(x, 0, z + dz, 0.5, 0.68, 0.34, { hex: 0xb08a5a });
  } else {
    for (const dz of [-0.68, 0.68]) {
      for (const dx of [-0.28, 0.28]) b.box(x + dx, 0, z + dz, 0.05, 0.7, 0.05, { hex: WALNUT });
    }
    b.at(x + 0.32, 0, z - 0.42, Math.PI / 2, () => {
      b.box(0, 0.53, 0, 0.5, 0.17, 0.02, { hex: 0xc58a5a });
      b.box(0, 0.6, 0.015, 0.1, 0.025, 0.02, { hex: 0xd6a94a });
    });
  }
  b.box(x, 0.7, z, 0.72, 0.045, 1.55, wood);
  kit.solid(x - 0.38, z - 0.8, x + 0.36, z + 0.8, 0.76);
  kit.tableTop(x, 0.745, z, 0.72, 1.55);
  // One sits with one's back to the room.
  kit.laptop(x + 0.02, 0.745, z, -Math.PI / 2, 0xc9d0d4);
  kit.cup(x + 0.1, 0.745, z + 0.42, 0xc2543f);
  b.box(x - 0.18, 0.745, z - 0.52, 0.2, 0.05, 0.28, { hex: 0x3b6b86 });
  b.box(x - 0.17, 0.795, z - 0.5, 0.19, 0.035, 0.26, { hex: 0xd9a94f });
  b.box(x - 0.24, 0.745, z + 0.62, 0.09, 0.015, 0.09, { hex: DARK });
  b.box(x - 0.24, 0.76, z + 0.62, 0.02, 0.36, 0.02, { hex: DARK });
  b.box(x - 0.13, 1.1, z + 0.62, 0.26, 0.05, 0.1, { hex: DARK });
  b.box(x - 0.06, 1.085, z + 0.62, 0.12, 0.015, 0.08, { hex: 0xffe9b8, glow: 1.3 });
  if (kind !== 'bad') kit.chair(x + 0.7, z, -Math.PI / 2, 0x4d807a);
  b.at(-HALF, 0, z, Math.PI / 2, () => {
    if (kind === 'bad') return;
    kit.poster(0.42, 1.24, 'posterFog', 0.58);
    b.panel(-0.3, 1.62, 0.02, 0.24, 0.24, { region: 'noteOne' });
    b.panel(-0.58, 1.5, 0.021, 0.22, 0.22, { region: 'noteThree' });
    b.panel(-0.34, 1.3, 0.022, 0.21, 0.21, { region: 'noteTwo' });
  });
}

/** Where the reading lamp stands, by the armchair. */
const READING = [-0.22, 4.82] as const;

function addCandle(b: PlaceBuilder, x: number, y: number, z: number, tall = 0.1): void {
  b.tin(x, y, z, 0.055, 0.06, 0.012, { hex: 0x3f8f96 }, { sides: 10 });
  b.tin(x, y + 0.012, z, 0.026, 0.025, tall, { hex: 0xf7ecd2, glow: 0.95 }, { sides: 8 });
  ball(b, x, y + tall + 0.034, z, [0.009, 0.02, 0.009], { hex: 0xffc45e, glow: 1.4 }, 6, 4);
}

/** What turns while music plays, as a mesh of its own around its own middle. */
export function buildRecord(hour: Hour): BufferGeometry {
  const { ambient, lamps } = LIGHTS[hour];
  const b = new PlaceBuilder((_at, _normal, out) => {
    [out.r, out.g, out.b] = ambient.map((channel, i) => channel + lamps * (WARM[i] ?? 1) * 0.4) as [
      number,
      number,
      number,
    ];
  });
  b.tin(0, 0, 0, 0.16, 0.16, 0.012, { hex: 0x17181a }, { sides: 24 });
  b.tin(0, 0.012, 0, 0.055, 0.055, 0.003, { hex: 0xd96a3c }, { sides: 14 });
  // Without these nobody would see that it turns.
  b.box(0.03, 0.0155, 0, 0.03, 0.001, 0.014, { hex: 0xf4ead2 });
  for (const turn of [0, Math.PI]) {
    b.at(0, 0, 0, turn, () => {
      b.quad([-0.012, 0.0126, 0.14], [0.03, 0.0126, 0.14], [0.012, 0.0126, 0.065], [-0.004, 0.0126, 0.065], { hex: 0x3a3c40 }); // prettier-ignore
    });
  }
  return b.build();
}

/** The wall opposite the desk: records, or where they were. */
function addMusic(kit: RoomKit, kind: BedKind): void {
  const { b } = kit;
  const z = MUSIC_Z;
  const wall = -SKIN_M;
  if (kind === 'good') {
    b.at(wall - 0.24, 0, z, -Math.PI / 2, () => {
      b.box(0, 0.06, 0, 1.9, 0.6, 0.44, { region: 'wood', hex: 0xc58a5a });
      b.panel(-0.47, 0.12, 0.224, 0.86, 0.46, { region: 'records' });
      b.panel(0.47, 0.12, 0.224, 0.86, 0.46, { region: 'records' });
      for (const x of [-0.93, 0, 0.93]) b.box(x, 0.06, 0.225, 0.04, 0.6, 0.03, { hex: 0xa8703f });
      // The player, with something on it.
      b.box(-0.35, 0.66, 0, 0.5, 0.09, 0.38, { hex: 0xb98a58 });
      b.box(-0.17, 0.77, 0.03, 0.018, 0.02, 0.26, { hex: 0xc9d0d4 });
      for (const x of [0.32, 0.76]) {
        b.box(x, 0.66, 0, 0.26, 0.42, 0.26, { hex: WALNUT }, { hex: DARK });
        b.at(x, 0, 0, 0, () => {
          b.panel(0, 0.72, 0.133, 0.17, 0.17, { hex: 0x55585c });
          b.panel(0, 0.94, 0.133, 0.09, 0.09, { hex: 0x77797c });
        });
      }
    });
    b.at(wall, 0, z, -Math.PI / 2, () => {
      kit.poster(-0.42, 1.3, 'posterMeetup', 0.62);
      b.box(0.55, 1.42, 0.02, 0.62, 0.62, 0.04, { hex: 0xf4ead2 });
      b.panel(0.55, 1.46, 0.042, 0.54, 0.54, { hex: 0xe8a45c });
      b.panel(0.55, 1.46, 0.043, 0.54, 0.2, { hex: 0x2f5d7c });
      b.panel(0.66, 1.72, 0.044, 0.15, 0.15, { hex: 0xfff0c4 });
    });
    kit.solid(wall - 0.48, z - 0.97, wall, z + 0.97, 1.1);
    // The candle, between the player and the first speaker.
    addCandle(b, wall - 0.3, 0.66, z + 0.04);
    addCandle(b, wall - 0.2, 0.66, z + 0.12, 0.07);
    kit.armchair(-0.6, 5.24, -2.2, 0xc9824a, 0xf0dcc0);
    // A throw over the back of it, and the lamp one reads by.
    b.at(-0.6, 0, 5.24, -2.2, () => {
      const wool = [0xf0dcc0, 0xc2543f, 0xf0dcc0, 0x3f6f6a, 0xf0dcc0];
      for (const [i, hex] of wool.entries()) {
        const x = -0.3 + i * 0.085;
        b.box(x, 0.905, -0.28, 0.085, 0.018, 0.22, { hex });
        b.box(x, 0.52, -0.182, 0.085, 0.39, 0.014, { hex });
      }
    });
    const [lx, lz] = READING;
    b.tin(lx, 0, lz, 0.13, 0.13, 0.025, { hex: DARK }, { sides: 12 });
    b.tin(lx, 0.025, lz, 0.012, 0.012, 1.42, { hex: COLOURS.brass }, { sides: 6 });
    const shade: Paint = { hex: 0xffd793, glow: 1.12 };
    b.tin(lx, 1.38, lz, 0.18, 0.12, 0.25, shade, { sides: 14, top: shade, under: shade });
    kit.solid(lx - 0.1, lz - 0.1, lx + 0.1, lz + 0.1, 1.6);
    return;
  }
  if (kind === 'plain') {
    kit.table(-0.56, z, { w: 0.85, d: 0.75 });
    kit.chair(-0.56, z - 0.67, 0, WALNUT);
    // A radio with a dial that glows, and a candle in a saucer.
    b.at(-0.34, 0.755, z + 0.06, -Math.PI / 2, () => {
      b.box(0, 0, 0, 0.34, 0.2, 0.12, { hex: COLOURS.red });
      b.box(0.075, 0.03, 0.062, 0.15, 0.14, 0.008, { hex: 0xe9dcc0 });
      b.box(-0.085, 0.1, 0.062, 0.12, 0.06, 0.008, { hex: 0xffdf9c, glow: 1.1 });
      for (const x of [-0.115, -0.055]) b.box(x, 0.035, 0.064, 0.035, 0.035, 0.02, { hex: DARK });
      b.box(0, 0.2, 0, 0.2, 0.02, 0.03, { hex: DARK });
    });
    addCandle(b, -0.72, 0.755, z - 0.2);
    return;
  }
  // Not unpacked. There was no point last month and there is none now.
  for (const [x, bz, tall] of [
    [-0.36, 3.6, 0.5],
    [-0.42, 4.14, 0.36],
    [-0.35, 3.62, 0.86],
    [-0.44, 5.5, 0.42],
  ] as const) {
    b.box(x, tall - 0.4, bz, 0.52, 0.4, 0.46, { hex: 0xb08a5a });
    b.box(x, tall, bz, 0.08, 0.004, 0.46, { hex: 0xd9c9a2 });
    kit.solid(x - 0.26, bz - 0.23, x + 0.26, bz + 0.23, tall);
  }
}

/** Stood in the corner, and never quite dry. */
function addSurfboard(b: PlaceBuilder): void {
  const tall = 2.35;
  const parts = 12;
  const half = (t: number): number => 0.27 * Math.sin(Math.PI * (0.06 + t * 0.94)) ** 0.62;
  b.at(-0.44, 0.02, 0.4, -0.3, () => {
    for (let i = 0; i < parts; i += 1) {
      const [t0, t1] = [i / parts, (i + 1) / parts];
      const [y0, y1] = [t0 * tall, t1 * tall];
      const [w0, w1] = [half(t0), half(t1)];
      const lean = (t: number): number => -t * 0.22;
      const [z0, z1] = [lean(t0), lean(t1)];
      const hex = i === 4 || i === 6 ? 0xd96a3c : i === 5 ? 0xf0b94c : 0xf4ecd8;
      b.quad([-w0, y0, z0], [w0, y0, z0], [w1, y1, z1], [-w1, y1, z1], { hex });
      b.quad(
        [-0.012, y0, z0 + 0.003],
        [0.012, y0, z0 + 0.003],
        [0.012, y1, z1 + 0.003],
        [-0.012, y1, z1 + 0.003],
        {
          hex: 0x7b5234,
        },
      );
      b.quad([w0, y0, z0 - 0.05], [-w0, y0, z0 - 0.05], [-w1, y1, z1 - 0.05], [w1, y1, z1 - 0.05], {
        hex: 0x3f8f96,
      });
      for (const side of [-1, 1]) {
        const [a, c] = side > 0 ? [z0, z0 - 0.05] : [z0 - 0.05, z0];
        const [d, e] = side > 0 ? [z1, z1 - 0.05] : [z1 - 0.05, z1];
        b.quad([side * w0, y0, a], [side * w0, y0, c], [side * w1, y1, e], [side * w1, y1, d], {
          hex: 0xe5dbc2,
        });
      }
    }
  });
}

/** The moon over the hills, in a walnut frame. */
function addPrint(b: PlaceBuilder, x: number, y: number): void {
  const [w, h] = [0.4, 0.52];
  b.box(x, y, 0.015, w + 0.1, h + 0.1, 0.03, { hex: WALNUT });
  b.panel(x, y + 0.03, 0.032, w + 0.04, h + 0.04, { hex: 0xf7f1e3 });
  b.panel(x, y + 0.07, 0.034, w - 0.06, h - 0.04, { hex: 0xf0b98a });
  b.at(x + 0.05, y + 0.4, 0, 0, () => addDisc(b, 0, 0, 0.036, 0.062, { hex: 0xfff1cf }, 18));
  for (const [i, hex] of [0xd98668, 0x8f6f7c, 0x3f5f6a].entries()) {
    const z = 0.038 + i * 0.002;
    const top = y + 0.32 - i * 0.075;
    const parts = 8;
    const wide = w - 0.06;
    for (let n = 0; n < parts; n += 1) {
      const at = (k: number): [number, number] => [
        x - wide / 2 + (k / parts) * wide,
        top + Math.sin(k * 0.95 + i * 2.1) * 0.026,
      ];
      const [[x0, y0], [x1, y1]] = [at(n), at(n + 1)];
      b.quad([x0, y + 0.07, z], [x1, y + 0.07, z], [x1, y1, z], [x0, y0, z], { hex });
    }
  }
}

/** The front door from inside, and what one takes off when one is through it. */
function addHall(kit: RoomKit, kind: BedKind): void {
  const { b } = kit;
  kit.onWall('front', () => {
    b.at(DOOR_X, 0, 0, 0, () => {
      b.panel(0, 0, 0.05, 0.94, 2.12, { hex: 0x2f6f8c });
      for (const y of [0.18, 1.1]) b.panel(0, y, 0.054, 0.66, 0.8, { hex: 0x3a7d9b });
      for (const x of [-0.53, 0.53]) b.box(x, 0, 0.05, 0.12, 2.24, 0.1, { hex: TRIM });
      b.box(0, 2.12, 0.05, 1.18, 0.12, 0.1, { hex: TRIM });
      b.tin(0.37, 1, 0.08, 0.03, 0.03, 0.045, { hex: COLOURS.brass }, { sides: 7 });
    });
    // A row of hooks, a jacket on one of them.
    b.at(1.96, 0, 0, 0, () => {
      b.box(0, 1.62, 0.03, 0.56, 0.08, 0.03, { hex: WALNUT });
      b.box(-0.12, 0.92, 0.09, 0.3, 0.72, 0.1, { hex: 0xd96a3c });
      b.box(0.15, 1.2, 0.08, 0.2, 0.44, 0.06, { hex: 0x3b5a4c });
      for (const x of [-0.18, -0.02]) b.box(x, 0, 0.2, 0.095, 0.1, 0.27, { hex: 0xf0ece2 });
    });
  });
  b.box(DOOR_X, 0.002, 0.52, 0.86, 0.018, 0.56, { hex: 0x6e5b41 });
  if (kind === 'bad') return;
  b.at(SKIN_M, 0, (ARCH.to + HALL_END) / 2, LOOKS.left, () => {
    addPrint(b, -0.03, 1.36);
  });
  if (kind !== 'good') return;
  // A runner from one door to the other.
  b.box(DOOR_X, 0, 1.98, 0.78, 0.01, 2.1, { hex: 0xb8604f });
  b.box(DOOR_X, 0.004, 1.98, 0.66, 0.009, 1.98, { hex: 0xefe2c8 });
  for (let i = 0; i < 5; i += 1) {
    b.box(DOOR_X, 0.008, 1.2 + i * 0.39, 0.5, 0.008, 0.12, { hex: i % 2 === 0 ? ACCENT : COLOURS.mustard }); // prettier-ignore
  }
}

/** Walls, and the ways through them. The bathroom does its own. */
interface Walls {
  hall(): void;
  room(): void;
}
function wallsOf(kit: RoomKit, kind: BedKind): Walls {
  const { b } = kit;
  const { height, depth } = SIZE;
  const wall: Paint = { hex: WALL };
  const accent: Paint = { hex: kind === 'bad' ? WALL : 0xd9e2d2 };
  const face = (x: number, yaw: number, from: number, to: number, paint: Paint): void => {
    addFace(b, x, (from + to) / 2, yaw, to - from, 0, height, paint, 1);
    addBoards(b, x, (from + to) / 2, yaw, to - from);
  };
  const across = (z: number, yaw: number, from: number, to: number): void => {
    addFace(b, (from + to) / 2, z, yaw, to - from, 0, height, wall, 1);
    addBoards(b, (from + to) / 2, z, yaw, to - from);
  };
  return {
    hall() {
      across(0, LOOKS.in, SKIN_M, HALF);
      across(HALL_END, LOOKS.out, SKIN_M, BATH_DOOR.from);
      across(HALL_END, LOOKS.out, BATH_DOOR.to, HALF);
      // On past the wall with the front door, as the floor does.
      face(HALF, LOOKS.right, -APRON_M, HALL_END, { hex: kind === 'bad' ? WALL : 0xc9d8c4 });
      face(SKIN_M, LOOKS.left, -APRON_M, ARCH.from, wall);
      face(SKIN_M, LOOKS.left, ARCH.to, HALL_END, wall);
      const bath: Paint = { hex: kind === 'bad' ? 0xe0d6c6 : 0xf1cdb6 };
      const door = BATH_DOOR.to - BATH_DOOR.from;
      addOpening(b, (BATH_DOOR.from + BATH_DOOR.to) / 2, ACROSS_Z, LOOKS.in, door, [bath, wall]);
      addOpening(b, 0, (ARCH.from + ARCH.to) / 2, LOOKS.left, ARCH.to - ARCH.from, [wall, wall]);
    },
    room() {
      across(0, LOOKS.in, -HALF, -SKIN_M);
      face(-HALF, LOOKS.left, 0, depth, accent);
      face(-SKIN_M, LOOKS.right, 0, ARCH.from, wall);
      face(-SKIN_M, LOOKS.right, ARCH.to, depth, wall);
    },
  };
}

/** The dark to the sides and behind. Not in front of the windows. */
function addDark(b: PlaceBuilder): void {
  const dark: Paint = { hex: 0x15161d, glow: 1 };
  const reach = SIZE.depth / 2 + 0.3;
  b.at(0, -SHELL_M / 2, SIZE.depth / 2, 0, () => {
    b.panel(0, 0, -SHELL_M, SHELL_M * 2, SHELL_M * 2, dark);
    for (const side of [-1, 1]) {
      b.at(0, 0, 0, (side * Math.PI) / 2, () => {
        b.panel((side * (SHELL_M - reach)) / 2, 0, -8, SHELL_M + reach, SHELL_M * 2, dark);
      });
    }
  });
}

export function buildFlat(kind: BedKind, origin: Origin, hour: Hour): Flat {
  const light = LIGHTS[hour];
  const { height, depth } = SIZE;
  const isBare = kind === 'bad';
  const lamp = (x: number, y: number, z: number, power: number, reachM: number): Lamp => ({
    x,
    y,
    z,
    power: power * light.lamps * (isBare ? 0.72 : 1),
    reachM,
    tint: WARM,
  });
  const outside = (x: number, power: number): Lamp => ({
    x,
    y: 1.9,
    z: depth + 0.7,
    reachM: 2.6,
    power: light.window * power,
    tint: light.tint,
  });
  // Lamps shine through anything, so each room is built under its own.
  const lamps: Lamp[] = [];
  const under = (its: readonly Lamp[], build: () => void): void => {
    lamps.splice(0, lamps.length, ...its);
    build();
  };
  const kit = createKit('home', SIZE, { ambient: light.ambient, lamps }, origin, hour === 'night');
  const { b } = kit;
  const walls = wallsOf(kit, kind);
  for (const { x0, z0, x1, z1 } of INNER_WALLS) kit.solid(x0, z0, x1, z1, height);
  // Behind the front door, where only the camera goes.
  kit.solid(-SKIN_M, -APRON_M, SKIN_M, 0, height);
  const ceiling: Paint = { hex: isBare ? 0xd6d0c0 : 0xf3ecdc };
  const over = (x0: number, z0: number, x1: number, z1: number): void => {
    b.tiledFloor((x0 + x1) / 2, height, (z0 + z1) / 2, x1 - x0, z1 - z0, 1, ceiling, 'down');
  };
  const bulb = (x: number, z: number): void => {
    b.box(x, height - 0.5, z, 0.02, 0.5, 0.02, { hex: DARK });
    b.tin(x, height - 0.62, z, 0.035, 0.055, 0.12, { hex: 0xffefc2, glow: 1.25 });
  };
  const boards: Paint = { region: 'wood', hex: isBare ? 0xa89c8a : 0xd9a676 };
  addDark(b);

  under(
    [
      lamp(1, 2.4, 1.9, 0.75, 1.7),
      lamp(2.3, 1.95, 1.95, 0.75, 1.3),
      { ...outside(1, 0.4), z: ACROSS_Z + 0.6 },
      { ...outside(-0.5, 0.45), z: 1.65 },
    ],
    () => {
      walls.hall();
      addHall(kit, kind);
      addKitchen(kit, kind);
      over(0, -APRON_M, HALF, ACROSS_Z);
      if (isBare) bulb(1.7, 1.9);
      else {
        kit.pendant(2.16, 1.8, height - 0.72, COLOURS.mustard);
        const globe: Paint = { hex: 0xfff0cd, glow: 1.15 };
        // The kitchen is a room of its own under its own beam, with a string of lights along it.
        const beam: Paint = { hex: TRIM };
        b.box(KITCHEN_X, HEAD_M, HALL_END / 2, 0.12, height - HEAD_M, HALL_END, beam);
        b.box(KITCHEN_X, 0, HALL_END - 0.05, 0.12, HEAD_M, 0.1, beam);
        kit.bulbs([KITCHEN_X - 0.09, 2.6, 0.12], [KITCHEN_X - 0.09, 2.6, HALL_END - 0.1], 0.06);
        b.tin(DOOR_X, height - 0.17, 1.75, 0.09, 0.15, 0.13, globe, { sides: 12, under: globe });
      }
      layFloor(b, [0, -APRON_M, KITCHEN_X, ACROSS_Z], 1, boards);
      const check: Paint = { region: 'checker', hex: isBare ? 0xbdb8ac : 0xf2ead8 };
      layFloor(b, [KITCHEN_X, -APRON_M, HALF, ACROSS_Z], 1, check);
    },
  );

  under(
    [
      lamp(1.5, 2.45, 4.6, 0.95, 1.9),
      lamp(HALF - 0.2, 1.6, 4.55, 0.4, 0.9),
      outside(BATH_WINDOW.x, 1),
    ],
    () => {
      addBathroom(kit, kind, FROSTED[hour]);
      over(0, ACROSS_Z, HALF, depth);
      const tiles: Paint = { region: 'tile', hex: isBare ? 0xb9c0ba : 0xb8d4cc };
      const sun = sunOf(hour);
      if (sun !== null) addSun(b, BATH_WINDOW.x, 0.5, sun, [[5.16, 4]]);
      layFloor(b, [0, ACROSS_Z, HALF, depth], 0.8, tiles);
    },
  );

  under(
    [
      lamp(-1.8, 2, 3.7, 0.95, 1.9),
      lamp(BED.x + BED.w / 2 + 0.26, 0.75, 0.24, 0.6, 0.9),
      lamp(-2.6, 1.1, DESK_Z + 0.6, 0.45, 0.8),
      ...(kind === 'good' ? [lamp(READING[0] - 0.1, 1.45, READING[1], 0.6, 1.1)] : []),
      outside(BAY.x, 1),
    ],
    () => {
      walls.room();
      addBay(kit, kind, hour);
      addBed(kit, kind);
      addDesk(kit, kind);
      addMusic(kit, kind);
      over(-HALF, 0, 0, depth);
      if (isBare) bulb(ROOM_X, 3.4);
      else {
        addSurfboard(b);
        kit.solid(-0.78, 0, -SKIN_M, 0.46, 1.4);
        // Over the desk, out of the way of whoever looks at the window.
        kit.pendant(-2.5, DESK_Z - 0.12, height - 0.74, COLOURS.red);
        kit.plant(-0.3, 5.86, 1.15, 0xb7643f);
        // Little lights over the bed, from corner to corner.
        kit.bulbs([-HALF + 0.07, 2.3, 0.08], [-0.9, 2.3, 0.08], 0.2);
        kit.bulbs([-HALF + 0.07, 2.3, 0.08], [-HALF + 0.07, 2.3, 2.9], 0.2);
      }
      if (kind === 'good') {
        const [rx, rz] = [-1.44, 3.62];
        b.box(rx, 0, rz, 1.62, 0.012, 2.3, { hex: 0xb8604f });
        b.box(rx, 0.006, rz, 1.44, 0.01, 2.12, { hex: 0xefe2c8 });
        for (const dz of [-0.72, 0, 0.72]) {
          b.box(rx, 0.012, rz + dz, 1.2, 0.007, 0.28, { hex: ACCENT });
          b.box(rx, 0.016, rz + dz, 0.8, 0.006, 0.11, { hex: COLOURS.mustard });
        }
        const z = depth - 0.06;
        kit.bulbs([BAY.x - 1.02, 2.46, z], [BAY.x + 1.02, 2.46, z], 0.14);
        kit.plant(-2.84, 5.84, 0.72, 0x4d807a);
      }
      layFloor(b, [-HALF, 0, 0, depth], 1, boards);
    },
  );

  const view = new PlaceBuilder();
  addView(view, hour);
  const by = light.ambient.map((channel) => channel + 0.3 * light.lamps + 0.18) as [
    number,
    number,
    number,
  ];
  return {
    ...finishRoom(kit, []),
    view: view.build(),
    door: buildBathDoor(by, FROSTED[hour]),
  };
}
