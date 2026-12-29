/**
 * The flat on the third floor: one long room with a bed, a desk, a corner to cook in and a bay
 * window over the street. How much is in it is what the rent has paid for; the room is the same.
 */

import type { BufferGeometry } from 'three';

import type { BedKind } from '../career/contract.js';
import { createKit, finishRoom, type CareerRoom, type Origin } from '../career/office-room.js';
import { PlaceBuilder, type Paint } from '../places/place-builder.js';
import { WARM, WHITE, type Lamp, type RoomKit, type Spot } from '../places/room-kit.js';
import { SHELL_M } from '../places/rooms.js';
import { addView, type Hour } from './view.js';

export const FLAT_SIZE = Object.freeze({ width: 6.4, depth: 7.8, height: 2.9 });
const SIZE = FLAT_SIZE;
const HALF = SIZE.width / 2;
/** The bay: half its opening, half its front pane, how far it stands out, sill and lintel. */
const BAY = Object.freeze({ half: 1.7, inner: 1.05, out: 0.95, sill: 0.52, head: 2.48 });
/** As the kit lays it past the other walls, for the camera of somebody by the door. */
const APRON_M = 4.5;

const BED = Object.freeze({ x: 2.2, z: 1.9, w: 1.62, d: 2.06 });

/** The bed as somebody lying in it sees the room: the eye, and what it is turned to. */
export const PILLOW = Object.freeze({
  eye: Object.freeze([2.12, 0.86, 1.18] as const),
  to: Object.freeze([0.1, 1.42, 7.8] as const),
});
/** Beside the bed, facing the window: where one lies down from and gets up to. */
export const BEDSIDE: Spot = Object.freeze({ x: 0.98, z: 2.35, headingRad: 0 });
/** At the window seat. */
export const AT_WINDOW: Spot = Object.freeze({ x: 0, z: 7.05, headingRad: 0 });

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
  dusk: { ambient: [0.45, 0.39, 0.39], lamps: 0.72, window: 0.62, tint: [1, 0.6, 0.42] },
  night: { ambient: [0.27, 0.27, 0.34], lamps: 1, window: 0.2, tint: [0.62, 0.75, 1] },
});

const WALL = 0xefe3cc;
const ACCENT = 0x3f6f6a;
const TRIM = 0xf7f1e3;
const WALNUT = 0x7b5234;
const DARK = 0x2c2a2b;

export interface Flat extends CareerRoom {
  /** The street outside the window, a mesh of its own: it is far larger than the room. */
  readonly view: BufferGeometry;
}

/** The back wall, which has the window in it, and the window. */
function addBay(kit: RoomKit, hour: Hour): void {
  const { b } = kit;
  const { half, inner, out, sill, head } = BAY;
  const { width, height, depth } = SIZE;
  const wall: Paint = { hex: WALL };
  const trim: Paint = { hex: TRIM };
  kit.onWall('back', () => {
    const side = width / 2 - half;
    for (const at of [-1, 1]) {
      b.tiledPanel(at * (half + side / 2), 0, 0, side, height, 1, wall);
      b.box(at * (half + side / 2), 0, 0.02, side, 0.12, 0.04, trim);
      b.box(at * (half + 0.05), 0, 0.03, 0.12, head + 0.06, 0.08, trim);
    }
    b.tiledPanel(0, head, 0, half * 2, height - head, 1, wall);
    b.box(0, head, 0.04, half * 2 + 0.34, 0.14, 0.1, trim);
    // The seat in the window, with a drawer in it and two cushions on it.
    b.panel(0, 0, 0, half * 2, sill, { hex: ACCENT });
    for (const at of [-0.86, 0.86]) {
      b.box(at, 0.09, 0.01, 1.52, sill - 0.17, 0.03, { hex: 0x4d807a });
      b.box(at, 0.24, 0.035, 0.16, 0.03, 0.03, { hex: 0xd6a94a });
    }
  });
  b.at(0, 0, depth, 0, () => {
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
    b.at(-1.02, sill + 0.09, 0.34, 0.5, () => {
      b.box(0, 0, 0, 0.46, 0.42, 0.15, { hex: 0xc2543f });
    });
    b.at(1.02, sill + 0.09, 0.36, -0.55, () => {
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
  if (hour === 'morning' || hour === 'dusk') addSun(b, hour === 'dusk' ? 0xf0915a : 0xffd694);
}

/** The window laid on the floor by a low sun, pane by pane. */
function addSun(b: PlaceBuilder, hex: number): void {
  for (const [x, w] of [
    [-0.72, 0.6],
    [0, 0.62],
    [0.72, 0.6],
  ] as const) {
    for (const [z0, z1] of [
      [6.95, 5.75],
      [5.62, 4.35],
    ] as const) {
      const slide = (z: number): number => (SIZE.depth - z) * 0.32;
      const y = 0.022;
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
  const w = kind === 'good' ? BED.w : 1.05;
  const h = kind === 'bad' ? 0.2 : 0.46;
  const at = x + (BED.w - w) / 2;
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
    b.box(at - 0.2, h + 0.05, from + 0.8, 0.7, 0.035, 0.62, { hex: 0x3d7684 });
  }
  const pillows = kind === 'good' ? [-0.4, 0.4] : [0];
  for (const px of pillows) {
    b.at(at + px, h, z - d / 2 + 0.3, px * 0.16, () => {
      b.box(0, 0, 0, 0.66, 0.1, 0.4, { hex: 0xfaf6ec });
      b.box(0, 0.09, -0.02, 0.56, 0.05, 0.31, { hex: 0xfffcf4 });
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
  const [sx, sz] = [at - w / 2 - 0.28, z - d / 2 + 0.12];
  b.tin(sx, 0, sz, 0.15, 0.18, 0.44, { hex: kind === 'bad' ? 0xb08a5a : WALNUT }, { sides: 9 });
  b.tin(sx, 0.44, sz, 0.055, 0.035, 0.13, { hex: 0xc2543f }, { sides: 8 });
  b.tin(sx, 0.55, sz, 0.12, 0.075, 0.15, { hex: 0xffdf9c, glow: 1.2 }, { sides: 10 });
  kit.solid(sx - 0.16, sz - 0.16, sx + 0.16, sz + 0.16, 0.5);

  // Drawers between the bed and the door. No taller, or the camera at the bedside is behind them.
  if (kind === 'bad') return;
  b.box(x + 0.1, 0.08, 0.36, 1.6, 0.84, 0.54, { hex: 0x4d807a });
  b.box(x + 0.1, 0.92, 0.37, 1.68, 0.045, 0.6, { region: 'wood', hex: 0xc98f55 });
  for (let row = 0; row < 3; row += 1) {
    for (const side of [-1, 1]) {
      b.box(x + 0.1 + side * 0.39, 0.13 + row * 0.26, 0.64, 0.74, 0.23, 0.025, { hex: 0x5d938c });
      b.box(x + 0.1 + side * 0.39, 0.235 + row * 0.26, 0.665, 0.16, 0.025, 0.03, { hex: 0xd6a94a });
    }
  }
  // One of them never shuts, and it is always the socks.
  b.box(x + 0.49, 0.6, 0.68, 0.6, 0.06, 0.05, { hex: 0xe9e0cc });
  b.box(x + 0.42, 0.965, 0.36, 0.5, 0.2, 0.36, { hex: 0xcdb48a });
  b.box(x - 0.36, 0.965, 0.36, 0.3, 0.05, 0.22, { hex: 0xc2543f });
  b.box(x - 0.35, 1.015, 0.36, 0.27, 0.04, 0.2, { hex: 0xe8d9b0 });
  kit.solid(x - 0.75, 0, x + 1, 0.7);
}

function addKitchen(kit: RoomKit, kind: BedKind): void {
  const { b } = kit;
  b.at(-HALF + 0.34, 0, 2.1, Math.PI / 2, () => {
    // x runs towards the door from here.
    kit.counter(2.1, 0.62, 0.93, { hex: kind === 'bad' ? 0xbdb6a4 : 0xe8dcc0 }, 0x9a6b44);
    for (const x of [-0.78, -0.26, 0.26, 0.78]) {
      b.box(x, 0.13, 0.32, 0.47, 0.68, 0.015, { hex: kind === 'bad' ? 0xc9c3b2 : 0xf4ead2 });
      b.box(x + 0.16, 0.7, 0.335, 0.03, 0.07, 0.02, { hex: 0xb98a3c });
    }
    b.panel(0, 0.98, -0.32, 2.1, 0.62, { region: 'tile', hex: 0xdff0ea });
    // Two rings, a kettle, a sink and yesterday's cup.
    b.box(0.6, 0.945, 0.03, 0.56, 0.02, 0.44, { hex: DARK });
    b.tin(0.46, 0.965, 0.03, 0.1, 0.1, 0.012, { hex: 0x5b5f63 }, { sides: 10 });
    b.tin(0.74, 0.965, 0.03, 0.11, 0.075, 0.17, { hex: 0xc2543f }, { sides: 10 });
    b.tin(0.74, 1.13, 0.03, 0.03, 0.02, 0.035, { hex: DARK }, { sides: 6 });
    b.box(0.6, 0.93, 0.33, 0.52, 0.03, 0.02, { hex: DARK });
    b.box(-0.35, 0.946, 0.03, 0.52, 0.008, 0.38, { hex: 0x9aa5aa });
    b.box(-0.35, 0.95, -0.2, 0.03, 0.28, 0.03, { hex: 0xc9d0d4 });
    b.box(-0.35, 1.21, -0.12, 0.03, 0.03, 0.19, { hex: 0xc9d0d4 });
    b.tin(
      -0.82,
      0.943,
      0.12,
      0.035,
      0.045,
      0.1,
      { hex: 0xf0b94c },
      { sides: 8, top: { hex: 0x4a2c1a } },
    );
    if (kind === 'bad') return;
    b.box(0, 1.66, -0.2, 2.1, 0.035, 0.24, { region: 'wood', hex: 0xd9a676 });
    kit.goods(-0.55, 1.695, -0.2, 0.9, 0.24, 0.16, { region: 'jars' });
    for (let i = 0; i < 4; i += 1) {
      const hex = [0xf6f1e4, 0x7fb0a8, 0xf6f1e4, 0xd98a5c][i] ?? 0xf6f1e4;
      b.tin(0.2 + i * 0.13, 1.695, -0.18, 0.035, 0.048, 0.1, { hex }, { sides: 8 });
    }
    b.tin(0.88, 1.695, -0.19, 0.06, 0.08, 0.12, { hex: 0xb7643f }, { sides: 8 });
  });
  kit.solid(-HALF, 1.03, -HALF + 0.7, 3.17, 0.95);
  if (kind !== 'bad') kit.leaves(-HALF + 0.15, 1.8, 1.22, 0.42, 7);
  // The refrigerator hums by the door.
  b.at(-HALF + 0.36, 0, 0.66, Math.PI / 2, () => {
    const hex = kind === 'bad' ? 0xd2cec2 : 0x9fc9bf;
    b.box(0, 0.05, 0, 0.64, 1.62, 0.66, { hex });
    b.box(0, 1.1, 0.335, 0.62, 0.015, 0.02, { hex: 0x5f7c76 });
    for (const y of [0.72, 1.2]) b.box(-0.24, y, 0.36, 0.03, 0.26, 0.04, { hex: 0xe9eef0 });
    b.panel(0.1, 1.26, 0.34, 0.2, 0.2, { region: 'noteTwo' });
    b.panel(0.12, 0.8, 0.34, 0.17, 0.17, { region: 'noteOne' });
  });
  kit.solid(-HALF, 0.3, -HALF + 0.72, 1.02, 1.45);
}

function addDesk(kit: RoomKit, kind: BedKind): void {
  const { b } = kit;
  const [x, z] = [-HALF + 0.38, 5];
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
  // He sits with his back to the room.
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

/** The long wall opposite the desk: records, or where they were. */
function addMusic(kit: RoomKit, kind: BedKind): void {
  const { b } = kit;
  const z = 5.1;
  if (kind === 'good') {
    b.at(HALF - 0.24, 0, z, -Math.PI / 2, () => {
      b.box(0, 0.06, 0, 1.9, 0.6, 0.44, { region: 'wood', hex: 0xc58a5a });
      b.panel(-0.47, 0.12, 0.224, 0.86, 0.46, { region: 'records' });
      b.panel(0.47, 0.12, 0.224, 0.86, 0.46, { region: 'records' });
      for (const x of [-0.93, 0, 0.93]) b.box(x, 0.06, 0.225, 0.04, 0.6, 0.03, { hex: 0xa8703f });
      // The player, with something on it.
      b.box(-0.35, 0.66, 0, 0.5, 0.09, 0.38, { hex: 0xb98a58 });
      b.tin(-0.4, 0.75, 0, 0.16, 0.16, 0.012, { hex: 0x17181a }, { sides: 16 });
      b.tin(-0.4, 0.762, 0, 0.055, 0.055, 0.003, { hex: 0xd96a3c }, { sides: 10 });
      b.box(-0.17, 0.77, 0.03, 0.018, 0.02, 0.26, { hex: 0xc9d0d4 });
      for (const x of [0.32, 0.76]) {
        b.box(x, 0.66, 0, 0.26, 0.42, 0.26, { hex: WALNUT }, { hex: DARK });
        b.at(x, 0, 0, 0, () => {
          b.panel(0, 0.72, 0.133, 0.17, 0.17, { hex: 0x55585c });
          b.panel(0, 0.94, 0.133, 0.09, 0.09, { hex: 0x77797c });
        });
      }
    });
    b.at(HALF, 0, z, -Math.PI / 2, () => {
      kit.poster(-0.42, 1.3, 'posterMeetup', 0.62);
      b.box(0.55, 1.42, 0.02, 0.62, 0.62, 0.04, { hex: 0xf4ead2 });
      b.panel(0.55, 1.46, 0.042, 0.54, 0.54, { hex: 0xe8a45c });
      b.panel(0.55, 1.46, 0.043, 0.54, 0.2, { hex: 0x2f5d7c });
      b.panel(0.66, 1.72, 0.044, 0.15, 0.15, { hex: 0xfff0c4 });
    });
    kit.solid(HALF - 0.48, z - 0.97, HALF, z + 0.97, 1.1);
    kit.armchair(1.95, 6.65, -2.45, 0xc9824a, 0xf0dcc0);
    return;
  }
  if (kind === 'plain') {
    kit.table(2.3, z, { w: 0.85, d: 0.75 });
    kit.chair(2.3, z - 0.67, 0, WALNUT);
    return;
  }
  // Not unpacked. There was no point last month and there is none now.
  for (const [x, bz, tall] of [
    [2.85, 5.3, 0.5],
    [2.3, 5.4, 0.36],
    [2.85, 5.32, 0.86],
    [2.75, 6.4, 0.42],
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
  b.at(-HALF + 0.42, 0.02, SIZE.depth - 0.3, 2.62, () => {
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

/** Floor up to the window wall and past the others, and a ceiling likewise. */
function addFloor(b: PlaceBuilder, kind: BedKind): void {
  const { width, depth, height } = SIZE;
  const [w, d] = [width + APRON_M * 2, depth + APRON_M];
  const paint: Paint = { region: 'wood', hex: kind === 'bad' ? 0xa89c8a : 0xd9a676 };
  b.tiledFloor(0, 0, depth - d / 2, w, d, 1, paint);
  b.tiledFloor(
    0,
    height,
    depth - d / 2,
    w,
    d,
    1,
    { hex: kind === 'bad' ? 0xd6d0c0 : 0xf3ecdc },
    'down',
  );
}

export function buildFlat(kind: BedKind, origin: Origin, hour: Hour): Flat {
  const light = LIGHTS[hour];
  const share = kind === 'bad' ? 0.72 : 1;
  const lamp = (x: number, y: number, z: number, power: number, reachM: number): Lamp => ({
    x,
    y,
    z,
    power: power * light.lamps * share,
    reachM,
    tint: WARM,
  });
  const kit = createKit(
    'home',
    SIZE,
    {
      ambient: light.ambient,
      lamps: [
        lamp(0, 2, 4.3, 0.95, 1.9),
        lamp(1.1, 0.75, 1.05, 0.6, 0.9),
        lamp(-2.7, 1.5, 1.8, 0.5, 1.1),
        lamp(-2.7, 1.1, 5.5, 0.45, 0.8),
        { x: 0, y: 1.9, z: SIZE.depth + 0.7, reachM: 2.6, power: light.window, tint: light.tint },
      ],
    },
    origin,
    hour === 'night',
  );
  const { b } = kit;
  // Dusk to the sides and behind, where only a camera by the door would look. Not in front of
  // the window.
  b.at(0, -SHELL_M / 2, SIZE.depth / 2, 0, () => {
    for (const yaw of [0, Math.PI / 2, -Math.PI / 2]) {
      b.at(0, 0, 0, yaw, () => {
        // Those at the sides end where the window begins.
        if (yaw === 0)
          b.panel(0, 0, -SHELL_M, SHELL_M * 2, SHELL_M * 2, { hex: 0x15161d, glow: 1 });
        else {
          const off = yaw > 0 ? 1 : -1;
          b.panel((off * (SHELL_M - 4.2)) / 2, 0, -8, SHELL_M + 4.2, SHELL_M * 2, {
            hex: 0x15161d,
            glow: 1,
          });
        }
      });
    }
  });

  for (const side of ['west', 'east'] as const) {
    kit.onWall(side, () => {
      const accent = side === 'west' && kind !== 'bad' ? 0xd9e2d2 : WALL;
      b.tiledPanel(0, 0, 0, SIZE.depth, SIZE.height, 1, { hex: accent });
      // On past the wall with the door, as the floor does.
      const back = (side === 'west' ? 1 : -1) * ((SIZE.depth + APRON_M) / 2);
      b.tiledPanel(back, 0, 0, APRON_M, SIZE.height, 1, { hex: accent });
      b.box(0, 0, 0.02, SIZE.depth, 0.12, 0.04, { hex: TRIM });
      b.box(0, SIZE.height - 0.1, 0.03, SIZE.depth, 0.1, 0.06, { hex: TRIM });
    });
  }
  kit.onWall('front', () => {
    b.tiledPanel(0, 0, 0, SIZE.width, SIZE.height, 1, { hex: WALL });
    b.box(0, 0, 0.02, SIZE.width, 0.12, 0.04, { hex: TRIM });
    b.panel(0, 0, 0.05, 0.94, 2.12, { hex: 0x2f6f8c });
    for (const y of [0.18, 1.1]) b.panel(0, y, 0.054, 0.66, 0.8, { hex: 0x3a7d9b });
    for (const x of [-0.53, 0.53]) b.box(x, 0, 0.05, 0.12, 2.24, 0.1, { hex: TRIM });
    b.box(0, 2.12, 0.05, 1.18, 0.12, 0.1, { hex: TRIM });
    b.tin(0.37, 1, 0.08, 0.03, 0.03, 0.045, { hex: 0xd6a94a }, { sides: 7 });
    // A row of hooks, a jacket on one of them.
    b.box(-0.98, 1.62, 0.03, 0.56, 0.08, 0.03, { hex: WALNUT });
    b.box(-1.1, 0.92, 0.09, 0.3, 0.72, 0.1, { hex: 0xd96a3c });
    b.box(-0.84, 1.2, 0.08, 0.2, 0.44, 0.06, { hex: 0x3b5a4c });
  });
  addBay(kit, hour);
  addBed(kit, kind);
  addKitchen(kit, kind);
  addDesk(kit, kind);
  addMusic(kit, kind);
  b.box(0, 0.002, 0.52, 0.86, 0.018, 0.56, { hex: 0x6e5b41 });
  for (const [x, hex] of [
    [-0.72, 0xf0ece2],
    [-0.88, 0xf0ece2],
  ] as const) {
    b.box(x, 0, 0.26, 0.095, 0.1, 0.27, { hex });
  }
  if (kind === 'bad') {
    b.box(0, SIZE.height - 0.5, 4.3, 0.02, 0.5, 0.02, { hex: DARK });
    b.tin(0, SIZE.height - 0.62, 4.3, 0.035, 0.055, 0.12, { hex: 0xffefc2, glow: 1.25 });
  } else {
    addSurfboard(b);
    kit.solid(-HALF, SIZE.depth - 0.62, -HALF + 0.85, SIZE.depth, 1.4);
    kit.pendant(0, 4.3, SIZE.height - 0.85, 0xc2543f);
    kit.plant(2.85, SIZE.depth - 0.42, 1.25, 0xb7643f);
  }
  if (kind === 'good') {
    b.box(0, 0, 4.9, 2.5, 0.012, 2.9, { hex: 0xb8604f });
    b.box(0, 0.006, 4.9, 2.26, 0.01, 2.66, { hex: 0xefe2c8 });
    for (const z of [3.95, 4.9, 5.85]) {
      b.box(0, 0.012, z, 1.9, 0.007, 0.34, { hex: 0x3f6f6a });
      b.box(0, 0.016, z, 1.3, 0.006, 0.13, { hex: 0xd9a94f });
    }
    kit.bulbs([-1.62, 2.44, SIZE.depth - 0.06], [1.62, 2.44, SIZE.depth - 0.06], 0.16);
    kit.plant(-2, SIZE.depth - 0.35, 0.8, 0x4d807a);
  }
  addFloor(b, kind);

  const view = new PlaceBuilder();
  addView(view, hour);
  return { ...finishRoom(kit, []), view: view.build() };
}
