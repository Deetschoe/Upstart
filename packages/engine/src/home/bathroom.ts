/**
 * The bathroom: a tub on four brass feet under a wide window, with the roofs of the Mission and
 * Twin Peaks in it. The window is the point of the room, so nothing stands in front of it.
 */

import type { BufferGeometry } from 'three';

import type { BedKind } from '../career/contract.js';
import { PlaceBuilder, type Paint } from '../places/place-builder.js';
import type { RoomKit } from '../places/room-kit.js';
import {
  ACROSS_Z,
  addBoards,
  addDisc,
  addFace,
  BATH_DOOR,
  BATH_WINDOW,
  COLOURS,
  FLAT_SIZE,
  HALF,
  LOOKS,
  SKIN_M,
} from './plan.js';

const WHITE = 0xfbfaf4;
const PLASTER = 0xf1cdb6;
const TUB = Object.freeze({ x: 1.5, z: 5.62, long: 0.83, deep: 0.38, y: 0.62 });
/** Tiles as high as this, and a rail of green ones along the top. */
const TILED_M = 1.24;
const [WEST, SOUTH] = [SKIN_M, ACROSS_Z + SKIN_M];

export const DOOR_WIDE = BATH_DOOR.to - BATH_DOOR.from;
export const HINGE = Object.freeze({ x: BATH_DOOR.from, z: ACROSS_Z });

/** The middle of the bathroom floor, at the tub, looking out. */
export const AT_TUB = Object.freeze({ x: 1.35, z: 4.75, headingRad: 0 });

function addWalls(kit: RoomKit, kind: BedKind): void {
  const { b } = kit;
  const { height, depth } = FLAT_SIZE;
  const paint: Paint = { hex: kind === 'bad' ? 0xe0d6c6 : PLASTER };
  const tile: Paint = { region: 'tile', hex: 0xf3f8f4 };
  const wall = (x: number, z: number, yaw: number, wide: number, from = 0, to = height): void => {
    if (from < TILED_M) addFace(b, x, z, yaw, wide, from, Math.min(to, TILED_M), tile, 0.62);
    if (to > TILED_M) addFace(b, x, z, yaw, wide, Math.max(from, TILED_M), to, paint);
    if (from > 0) return;
    addBoards(b, x, z, yaw, wide);
    b.at(x, 0, z, yaw, () => {
      b.flush = true;
      b.box(0, TILED_M - 0.03, 0.012, wide, 0.06, 0.024, { hex: 0x4d8f8a });
      b.flush = false;
    });
  };
  const deep = depth - SOUTH;
  wall(WEST, SOUTH + deep / 2, LOOKS.left, deep);
  wall(HALF, SOUTH + deep / 2, LOOKS.right, deep);
  for (const [from, to] of [
    [WEST, BATH_DOOR.from],
    [BATH_DOOR.to, HALF],
  ] as const) {
    wall((from + to) / 2, SOUTH, LOOKS.in, to - from);
  }
  const { x, half, sill, head } = BATH_WINDOW;
  for (const [from, to] of [
    [WEST, x - half],
    [x + half, HALF],
  ] as const) {
    wall((from + to) / 2, depth, LOOKS.out, to - from);
  }
  addFace(b, x, depth, LOOKS.out, half * 2, 0, sill, tile, 0.62);
  addFace(b, x, depth, LOOKS.out, half * 2, head, height, paint);
}

/** One wide pane and a row of small ones over it, so that nothing crosses the hills. */
function addWindow(b: PlaceBuilder): void {
  const { x, half, sill, head } = BATH_WINDOW;
  const trim: Paint = { hex: COLOURS.trim };
  const deep = 0.2;
  b.at(x, 0, FLAT_SIZE.depth, Math.PI, () => {
    for (const side of [-1, 1]) {
      b.box(side * (half + 0.05), sill - 0.04, 0.02, 0.12, head - sill + 0.16, 0.06, trim);
      b.box(side * (half - 0.03), sill, -deep / 2, 0.06, head - sill, deep, trim);
    }
    b.box(0, head, 0.03, half * 2 + 0.3, 0.13, 0.09, trim);
    b.box(0, head - 0.05, -deep / 2, half * 2, 0.05, deep, trim);
    b.box(0, sill - 0.05, 0.03, half * 2 + 0.3, 0.05, 0.16, trim);
    b.box(0, sill, -deep / 2, half * 2, 0.05, deep, trim);
    b.box(0, head - 0.44, -deep + 0.05, half * 2, 0.045, 0.045, trim);
    for (const post of [-0.5, 0, 0.5]) {
      b.box(post * half, head - 0.42, -deep + 0.05, 0.03, 0.4, 0.035, trim);
    }
  });
}

/** Ovals one over the other, from the foot up over the rim and down again to the plug. */
const TUB_RINGS = Object.freeze([
  [0.13, 0.62, 0.52],
  [0.2, 0.8, 0.74],
  [0.42, 0.9, 0.88],
  [0.57, 0.94, 0.92],
  [0.585, 1, 1],
  [0.63, 1, 1],
  [0.63, 0.9, 0.8],
  [0.3, 0.8, 0.68],
  [0.2, 0.66, 0.5],
  [0.19, 0, 0],
] as const);
/** From here on it is enamel; below is the paint outside. */
const ENAMEL_FROM = 4;

function addTub(kit: RoomKit, kind: BedKind): void {
  const { b } = kit;
  const sides = 22;
  const corner = (ring: number, i: number): readonly [number, number, number] => {
    const [y, long, deep] = TUB_RINGS[ring] ?? TUB_RINGS[0];
    const a = (i / sides) * Math.PI * 2;
    // Squarer than an ellipse, or nobody could lie in it.
    const round = (value: number): number => Math.sign(value) * Math.abs(value) ** 0.74;
    return [
      TUB.x + round(Math.sin(a)) * long * TUB.long,
      y,
      TUB.z + round(Math.cos(a)) * deep * TUB.deep,
    ];
  };
  const outside = kind === 'bad' ? 0xcfcabd : 0x4d8f8a;
  for (let ring = 0; ring < TUB_RINGS.length - 1; ring += 1) {
    const paint: Paint = { hex: ring < ENAMEL_FROM ? outside : WHITE };
    for (let i = 0; i < sides; i += 1) {
      b.quad(corner(ring, i), corner(ring, i + 1), corner(ring + 1, i + 1), corner(ring + 1, i), paint); // prettier-ignore
    }
  }
  for (const dx of [-0.5, 0.5]) {
    for (const dz of [-0.17, 0.17]) {
      b.tin(TUB.x + dx, 0, TUB.z + dz, 0.05, 0.075, 0.17, { hex: COLOURS.brass }, { sides: 7 });
    }
  }
  kit.solid(TUB.x - TUB.long, TUB.z - TUB.deep, TUB.x + TUB.long, FLAT_SIZE.depth, 0.62);

  // Taps, and a pipe up the wall with a shower at the end of it.
  const metal: Paint = { hex: kind === 'bad' ? 0x9da3a4 : COLOURS.brass };
  const pipe = TUB.x + TUB.long + 0.09;
  b.tin(pipe, 0, TUB.z, 0.018, 0.018, 2.24, metal, { sides: 6 });
  b.box(pipe - 0.17, 2.22, TUB.z, 0.36, 0.03, 0.03, metal);
  b.tin(pipe - 0.34, 2.15, TUB.z, 0.12, 0.03, 0.07, metal, { sides: 12, under: metal });
  b.box(pipe - 0.11, 0.78, TUB.z, 0.22, 0.035, 0.05, metal);
  b.box(pipe - 0.2, 0.72, TUB.z, 0.04, 0.07, 0.04, metal);
  for (const dz of [-0.11, 0.11]) {
    b.tin(pipe - 0.03, 0.8, TUB.z + dz, 0.035, 0.035, 0.05, { hex: WHITE }, { sides: 7 });
  }
  if (kind === 'bad') return;
  // The curtain is drawn aside for good.
  for (let fold = 0; fold < 5; fold += 1) {
    const hex = fold % 2 === 0 ? 0xf6efe0 : 0xe6dac4;
    b.box(pipe + 0.05 - (fold % 2) * 0.05, 0.34, TUB.z - 0.4 + fold * 0.07, 0.09, 1.84, 0.065, {
      hex,
    });
  }
  b.box(pipe, 2.19, TUB.z, 0.025, 0.025, 0.9, metal);
  // Somebody has to be on watch.
  b.at(TUB.x - 0.66, 0.63, TUB.z - 0.3, 0.7, () => {
    b.tin(0, 0, 0, 0.045, 0.06, 0.055, { hex: 0xf4c430 }, { sides: 9 });
    b.tin(0, 0.05, 0.02, 0.035, 0.03, 0.06, { hex: 0xf4c430 }, { sides: 8 });
    b.box(0, 0.07, 0.06, 0.03, 0.014, 0.035, { hex: 0xe5702a });
  });
}

function addBasin(kit: RoomKit, kind: BedKind, glass: Paint): void {
  const { b } = kit;
  const metal: Paint = { hex: kind === 'bad' ? 0x9da3a4 : COLOURS.brass };
  const z = 4.55;
  b.at(HALF, 0, z, LOOKS.right, () => {
    b.tin(0, 0, 0.24, 0.13, 0.08, 0.72, { hex: WHITE }, { sides: 10 });
    b.box(0, 0.72, 0.24, 0.6, 0.06, 0.46, { hex: WHITE });
    b.box(0, 0.78, 0.24, 0.64, 0.07, 0.5, { hex: WHITE });
    b.box(0, 0.851, 0.27, 0.46, 0.003, 0.32, { hex: 0xc9d8d8 });
    b.box(0, 0.854, 0.27, 0.34, 0.002, 0.22, { hex: 0xb4c8ca });
    b.tin(0, 0.85, 0.06, 0.018, 0.018, 0.16, metal, { sides: 6 });
    b.box(0, 0.99, 0.12, 0.03, 0.025, 0.14, metal);
    for (const side of [-0.13, 0.13]) b.tin(side, 0.85, 0.06, 0.025, 0.03, 0.05, metal);
    // The mirror has a little of the window in it.
    addDisc(b, 0, 1.6, 0.03, 0.34, metal, 24);
    addDisc(b, 0, 1.6, 0.034, 0.31, { hex: 0xb9cdd0 }, 24);
    b.quad([-0.2, 1.42, 0.036], [0, 1.36, 0.036], [0.17, 1.8, 0.036], [-0.06, 1.84, 0.036], glass);
    b.quad([0.06, 1.36, 0.036], [0.11, 1.37, 0.036], [0.26, 1.7, 0.036], [0.22, 1.76, 0.036], glass); // prettier-ignore
    for (const side of kind === 'bad' ? [0] : [-0.46, 0.46]) {
      const y = side === 0 ? 2.02 : 1.62;
      b.box(side, y - 0.06, 0.05, 0.05, 0.05, 0.1, metal);
      b.tin(side, y - 0.02, 0.1, 0.05, 0.06, 0.13, { hex: 0xffedc4, glow: 1.2 }, { sides: 9 });
    }
    if (kind === 'bad') return;
    b.tin(0.24, 0.85, 0.1, 0.032, 0.038, 0.09, { hex: 0x7fb0a8 }, { sides: 8 });
    b.box(0.235, 0.9, 0.1, 0.012, 0.13, 0.012, { hex: COLOURS.red });
    b.box(0.255, 0.9, 0.11, 0.012, 0.12, 0.012, { hex: 0x3b6b86 });
    b.box(-0.24, 0.85, 0.11, 0.09, 0.035, 0.06, { hex: 0xe9b7a4 });
  });
  kit.solid(HALF - 0.5, z - 0.32, HALF, z + 0.32, 0.86);
}

function addToilet(kit: RoomKit): void {
  const { b } = kit;
  const x = 2.2;
  b.at(x, 0, SOUTH, 0, () => {
    b.tin(0, 0, 0.36, 0.13, 0.1, 0.2, { hex: WHITE }, { sides: 12 });
    b.tin(0, 0.18, 0.4, 0.1, 0.2, 0.2, { hex: WHITE }, { sides: 14 });
    b.box(0, 0.2, 0.2, 0.26, 0.18, 0.22, { hex: WHITE });
    b.tin(0, 0.38, 0.4, 0.21, 0.21, 0.035, { region: 'wood', hex: 0xc58a5a }, { sides: 16 });
    b.box(0, 0.4, 0.1, 0.42, 0.38, 0.18, { hex: WHITE });
    b.box(0, 0.78, 0.1, 0.45, 0.04, 0.2, { hex: 0xf1efe6 });
    b.tin(0, 0.82, 0.1, 0.03, 0.03, 0.015, { hex: COLOURS.brass }, { sides: 8 });
    b.tin(0.4, 0.6, 0.07, 0.055, 0.055, 0.11, { hex: 0xf6f3ea }, { sides: 9 });
  });
  kit.solid(x - 0.23, SOUTH, x + 0.23, SOUTH + 0.62, 0.8);
}

export function addBathroom(kit: RoomKit, kind: BedKind, glass: Paint): void {
  const { b } = kit;
  addWalls(kit, kind);
  addWindow(b);
  addTub(kit, kind);
  addBasin(kit, kind, glass);
  addToilet(kit);
  // The door lies open against this wall, so nobody walks there.
  kit.solid(WEST, SOUTH, BATH_DOOR.from - 0.02, SOUTH + DOOR_WIDE, FLAT_SIZE.height);

  b.at(WEST, 0, 5.12, LOOKS.left, () => {
    const metal: Paint = { hex: kind === 'bad' ? 0x9da3a4 : COLOURS.brass };
    b.box(0, 1.42, 0.07, 0.56, 0.025, 0.025, metal);
    for (const side of [-0.27, 0.27]) b.box(side, 1.42, 0.035, 0.03, 0.03, 0.07, metal);
    b.box(-0.09, 0.82, 0.075, 0.3, 0.63, 0.045, { hex: kind === 'bad' ? 0xb9b2a3 : 0x3d7684 });
    if (kind !== 'good') return;
    b.box(0.15, 1.02, 0.075, 0.17, 0.43, 0.045, { hex: COLOURS.mustard });
    b.box(-0.09, 0.92, 0.1, 0.3, 0.05, 0.01, { hex: WHITE });
  });
  const { sill, x, half, head } = BATH_WINDOW;
  if (kind !== 'bad') {
    b.box(1.3, 0.002, 4.92, 0.92, 0.02, 0.52, { hex: 0xf4ecd8 });
    for (const dz of [-0.17, 0.17]) b.box(1.3, 0.02, 4.92 + dz, 0.92, 0.004, 0.05, { hex: 0x4d8f8a }); // prettier-ignore
    b.tin(x + half - 0.16, sill + 0.05, 6.02, 0.05, 0.07, 0.11, { hex: 0xb7643f }, { sides: 9 });
    kit.leaves(x + half - 0.16, sill + 0.14, 6.02, 0.26, 8);
  }
  if (kind === 'good') {
    for (const [dx, tall, hex] of [
      [-0.74, 0.15, 0x7fb0a8],
      [-0.62, 0.1, 0xe9b7a4],
      [-0.52, 0.12, 0xf0dcc0],
    ] as const) {
      b.tin(x + dx, sill + 0.05, 6.04, 0.034, 0.03, tall, { hex }, { sides: 8 });
    }
    // Ferns like it in here.
    const [fx, fy, fz] = [0.33, head - 0.62, 5.82];
    b.box(fx, fy + 0.2, fz, 0.008, FLAT_SIZE.height - fy - 0.2, 0.008, { hex: COLOURS.dark });
    b.tin(fx, fy, fz, 0.07, 0.12, 0.16, { hex: WHITE }, { sides: 9 });
    kit.leaves(fx, fy + 0.1, fz, 0.42, 12);
    kit.plant(2.78, 5.72, 0.75, 0x4d8f8a);
  }
  // A milk-glass globe on the ceiling.
  b.tin(1.5, FLAT_SIZE.height - 0.05, 4.6, 0.09, 0.09, 0.05, { hex: COLOURS.brass }, { sides: 10 });
  const globe: Paint = { hex: 0xfff0cd, glow: kind === 'bad' ? 1 : 1.15 };
  b.tin(1.5, FLAT_SIZE.height - 0.24, 4.6, 0.08, 0.14, 0.1, globe, { sides: 12, under: globe });
  b.tin(1.5, FLAT_SIZE.height - 0.14, 4.6, 0.14, 0.08, 0.09, globe, { sides: 12 });
}

/**
 * The door to it, a mesh of its own because it opens by itself. Hinged at its origin and shut
 * along +x, with the hall on its -z side. The day comes through the glass, and a tub of enamel
 * says which door it is.
 */
export function buildBathDoor(
  light: readonly [number, number, number],
  glass: Paint,
): BufferGeometry {
  const b = new PlaceBuilder((_at, [, ny], out) => {
    const by = ny > 0.5 ? 1.1 : 1;
    out.r = light[0] * by;
    out.g = light[1] * by;
    out.b = light[2] * by;
  });
  const paint: Paint = { hex: 0x4d8f8a };
  const inset: Paint = { hex: 0x43807b };
  const [w, h, d] = [DOOR_WIDE, 2.56, 0.05];
  const stile = 0.16;
  b.box(stile / 2, 0.02, 0, stile, h, d, paint);
  b.box(w - stile / 2, 0.02, 0, stile, h, d, paint);
  b.box(w / 2, 0.02, 0, w - stile * 2, 0.2, d, paint);
  b.box(w / 2, 0.9, 0, w - stile * 2, 0.16, d, paint);
  b.box(w / 2, h - 0.12, 0, w - stile * 2, 0.14, d, paint);
  b.box(w / 2, 0.22, 0, w - stile * 2, 0.68, d - 0.025, inset);
  b.box(w / 2, 1.06, 0, w - stile * 2, h - 1.18, 0.012, glass);
  for (const y of [1.55, 2.02]) b.box(w / 2, y, 0, w - stile * 2, 0.035, d - 0.01, paint);
  b.box(w / 2, 1.06, 0, 0.035, h - 1.18, d - 0.01, paint);
  for (const side of [-1, 1]) {
    b.tin(w - 0.08, 0.98, side * 0.06, 0.03, 0.03, 0.05, { hex: COLOURS.brass }, { sides: 8 });
  }
  b.at(w / 2, 0, -d / 2, Math.PI, () => {
    const [y, blue] = [1.7, { hex: 0x24586e }];
    b.box(0, y, 0.012, 0.46, 0.34, 0.024, blue);
    b.panel(0, y + 0.018, 0.0245, 0.424, 0.304, { hex: 0xfffdf5 });
    const z = 0.026;
    // A tub, its feet, its shower and three drops.
    b.quad([-0.1, y + 0.075, z], [0.1, y + 0.075, z], [0.145, y + 0.165, z], [-0.145, y + 0.165, z], blue); // prettier-ignore
    b.panel(0, y + 0.163, z, 0.33, 0.02, blue);
    for (const side of [-0.075, 0.075]) b.panel(side, y + 0.05, z, 0.022, 0.03, blue);
    b.panel(0.115, y + 0.18, z, 0.014, 0.1, blue);
    b.panel(0.08, y + 0.27, z, 0.084, 0.014, blue);
    b.panel(0.045, y + 0.252, z, 0.05, 0.02, blue);
    for (const [dx, dy] of [
      [0.028, 0.226],
      [0.045, 0.206],
      [0.062, 0.226],
    ] as const) {
      b.panel(dx, y + dy, z, 0.008, 0.018, blue);
    }
  });
  return b.build();
}
