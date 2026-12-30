/**
 * How the flat is cut up: a small hall with the bathroom straight ahead, the room with the bay
 * window on the right hand and a kitchen on the left. All of it is some 37 square metres.
 *
 * Room coordinates, as in `places/room-kit.ts`: somebody coming in faces +z and has -x on their
 * right. The front of the house, with the windows in it, is the far wall.
 */

import type { Paint, PlaceBuilder } from '../places/place-builder.js';
import { armInRoom } from '../places/room-camera.js';
import type { Spot } from '../places/room-kit.js';
import { wallAhead } from '../world/blockers.js';

export const FLAT_SIZE = Object.freeze({ width: 6.1, depth: 6.1, height: 2.9 });
export const HALF = FLAT_SIZE.width / 2;

/** The front door and the bathroom's, one behind the other. */
export const DOOR_X = 0.95;
/** Inside the front door. */
export const INSIDE: Spot = Object.freeze({ x: DOOR_X, z: 1.25, headingRad: 0 });

/** Openings go nearly to the ceiling, as in any old house here, and the camera follows through. */
export const HEAD_M = 2.62;
/** Half as thick as the inner walls are. */
export const SKIN_M = 0.06;
/** The wall across, in front of the bathroom. */
export const ACROSS_Z = 3.36;
/** The way through to the big room. */
export const ARCH = Object.freeze({ from: 0.7, to: 2.6 });
export const BATH_DOOR = Object.freeze({ from: 0.3, to: 1.6 });
/** Where the kitchen begins. */
export const KITCHEN_X = 1.78;
/** The bathroom window: its middle, half its width, sill and lintel. */
export const BATH_WINDOW = Object.freeze({ x: 1.4, half: 0.92, sill: 0.86, head: 2.66 });
/** The bay: its middle, half its opening, half its front pane, how far it stands out, and up. */
export const BAY = Object.freeze({
  x: -1.55,
  half: 1.1,
  inner: 0.68,
  out: 0.86,
  sill: 0.52,
  head: 2.52,
});

/** From corner to corner on the floor, all the way up. */
export const INNER_WALLS = Object.freeze([
  { x0: -SKIN_M, z0: 0, x1: SKIN_M, z1: ARCH.from },
  { x0: -SKIN_M, z0: ARCH.to, x1: SKIN_M, z1: FLAT_SIZE.depth },
  { x0: SKIN_M, z0: ACROSS_Z - SKIN_M, x1: BATH_DOOR.from, z1: ACROSS_Z + SKIN_M },
  { x0: BATH_DOOR.to, z0: ACROSS_Z - SKIN_M, x1: HALF, z1: ACROSS_Z + SKIN_M },
] as const);

export const COLOURS = Object.freeze({
  wall: 0xefe3cc,
  accent: 0x3f6f6a,
  trim: 0xf7f1e3,
  walnut: 0x7b5234,
  dark: 0x2c2a2b,
  brass: 0xd6a94a,
  chrome: 0xc9d0d4,
  red: 0xc2543f,
  mustard: 0xd9a94f,
});

interface Point {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Nearer than anybody stands to the corner of a wall, so that one always counts as ahead. */
const OFF_CORNER_M = 0.2;
/** The arm in rooms this small, and how far of it may hang out of the front door. */
const ARM_M = 3;
const OUT_M = 0.8;
const INNER_BLOCKERS = INNER_WALLS.map(({ x0, z0, x1, z1 }) => ({
  minX: x0,
  minZ: z0,
  maxX: x1,
  maxZ: z1,
  maxY: FLAT_SIZE.height,
}));
const share = (value: number): number => Math.min(1, Math.max(0, value));

/**
 * How far the camera's arm reaches, `0`–`1`. It hangs out of the front only by way of the front
 * door, and not through the arch and the wall behind the bed.
 */
export function armInFlat(origin: Point, from: Point, to: Point): number {
  const inFlat = ({ x, z }: Point): { x: number; z: number } => ({
    x: x - origin.x,
    z: z - origin.z,
  });
  const [a, c] = [inFlat(from), inFlat(to)];
  const long = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  let clear = armInRoom(FLAT_SIZE, origin, from, to, null);
  if (c.z < 0 && a.z > 0) {
    // Where the arm goes through the front wall, and how far that is on the hall's side.
    const middle = a.x + (c.x - a.x) * (a.z / (a.z - c.z));
    const isByTheDoor = share((Math.min(middle, a.x) - 0.25) / 0.4);
    const out = armInRoom(FLAT_SIZE, origin, from, to, DOOR_X);
    clear += (Math.min(out, (a.z + OUT_M) / (a.z - c.z)) - clear) * isByTheDoor;
  }
  for (const wall of INNER_BLOCKERS) clear = Math.min(clear, wallAhead(a, c, OFF_CORNER_M, wall));
  return long > ARM_M ? Math.min(clear, ARM_M / long) : clear;
}

/** Which way a piece of wall looks. */
export const LOOKS = Object.freeze({
  in: 0,
  out: Math.PI,
  left: Math.PI / 2,
  right: -Math.PI / 2,
});

/** A piece of wall seen from one side, between two heights, its middle at x and z. */
export function addFace(
  b: PlaceBuilder,
  x: number,
  z: number,
  yaw: number,
  wide: number,
  low: number,
  high: number,
  paint: Paint,
  tileM = 0.7,
): void {
  b.at(x, 0, z, yaw, () => {
    b.tiledPanel(0, low, 0, wide, high - low, tileM, paint);
  });
}

/** Boards along the foot and the top of a wall. */
export function addBoards(b: PlaceBuilder, x: number, z: number, yaw: number, wide: number): void {
  b.at(x, 0, z, yaw, () => {
    b.flush = true;
    b.box(0, 0, 0.02, wide, 0.12, 0.04, { hex: COLOURS.trim });
    b.box(0, FLAT_SIZE.height - 0.1, 0.03, wide, 0.1, 0.06, { hex: COLOURS.trim });
    b.flush = false;
  });
}

/** Floor in half-metre pieces, or the shadow of a bed is a smear across the room. */
export function layFloor(
  b: PlaceBuilder,
  [x0, z0, x1, z1]: readonly [number, number, number, number],
  tileM: number,
  paint: Paint,
): void {
  const pieces = Math.max(1, Math.round(tileM / 0.5));
  const step = tileM / pieces;
  for (let row = 0; z0 + row * step < z1 - 1e-4; row += 1) {
    for (let column = 0; x0 + column * step < x1 - 1e-4; column += 1) {
      const [left, near] = [x0 + column * step, z0 + row * step];
      const [right, far] = [Math.min(x1, left + step), Math.min(z1, near + step)];
      const [u, v] = [(column % pieces) / pieces, (row % pieces) / pieces];
      b.quad([left, 0, far], [right, 0, far], [right, 0, near], [left, 0, near], paint, [
        u,
        v,
        u + (right - left) / tileM,
        v + (far - near) / tileM,
      ]);
    }
  }
}

/** A round flat thing on a wall, facing local +z. */
export function addDisc(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  paint: Paint,
  sides = 16,
): void {
  for (let i = 0; i < sides; i += 1) {
    const [a, c] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
    b.triangle(
      [x, y, z],
      [x + Math.cos(a) * r, y + Math.sin(a) * r, z],
      [x + Math.cos(c) * r, y + Math.sin(c) * r, z],
      paint,
    );
  }
}

/**
 * A way through an inner wall: its lining, and a frame on both sides. Both faces of the wall over
 * it are drawn here, `near` being the one that looks along local +z.
 */
export function addOpening(
  b: PlaceBuilder,
  x: number,
  z: number,
  yaw: number,
  wide: number,
  [near, far]: readonly [Paint, Paint],
): void {
  const trim: Paint = { hex: COLOURS.trim };
  const over = FLAT_SIZE.height - HEAD_M;
  b.at(x, 0, z, yaw, () => {
    for (const side of [-1, 1]) {
      b.box(side * (wide / 2 + 0.01), 0, 0, 0.04, HEAD_M, SKIN_M * 2 + 0.03, trim);
      for (const face of [-1, 1]) {
        b.box(side * (wide / 2 + 0.06), 0, face * (SKIN_M + 0.015), 0.11, HEAD_M, 0.03, trim);
      }
    }
    b.box(0, HEAD_M, 0, wide + 0.3, 0.1, SKIN_M * 2 + 0.09, trim);
    b.panel(0, HEAD_M, SKIN_M, wide, over, near);
    b.at(0, 0, 0, Math.PI, () => {
      b.panel(0, HEAD_M, SKIN_M, wide, over, far);
    });
  });
}
