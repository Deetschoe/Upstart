/** The three that come to the kerb of Terminal 2, along +z, and the lane they come by. */

import { SKIN, type Shape } from './shape.js';
import { panel, writeOn } from './signs.js';
import { DOOR_Z, FLOOR_Y, FRONT_X, LANE } from './site.js';

const DARK = 0x23282e;
const GLASS = 0x2c3a44;
const WHITE = 0xf1f3f3;
const LAMP = 0xfff3cf;
const REAR = 0xc23b2e;
const RIGHT = Math.PI / 2;

function wheels(s: Shape, half: number, z: number, r: number): void {
  for (const side of [-1, 1]) {
    // Eight corners are round enough at a kerb.
    s.box(side * half, 0.02, z, 0.24, r * 2, r * 1.2, DARK);
    s.box(side * half, 0.02 + r * 0.4, z, 0.24, r * 1.2, r * 2, DARK, SKIN.plain, 0, true);
    s.box(side * (half + 0.02), 0.02 + r * 0.6, z, 0.24, r * 0.8, r * 0.8, 0xa9afb2);
  }
}

/** A body with a waist, and a cabin that leans in at the top. */
function saloon(s: Shape, hex: number, roof: number): void {
  s.box(0, 0.32, 0, 1.84, 0.5, 4.7, hex, SKIN.plain, 0, true);
  s.box(0, 0.82, 0, 1.76, 0.14, 4.5, hex);
  const [low, high] = [0.96, 1.5];
  const at = (x: number, y: number, z: number): readonly [number, number, number] => [x, y, z];
  const [a0, a1, b0, b1] = [-1.75, 1.25, -1.2, 0.5];
  const [w0, w1] = [0.84, 0.66];
  s.quad(at(-w0, low, a1), at(w0, low, a1), at(w1, high, b1), at(-w1, high, b1), GLASS, SKIN.sign);
  s.quad(at(w0, low, a0), at(-w0, low, a0), at(-w1, high, b0), at(w1, high, b0), GLASS, SKIN.sign);
  s.quad(at(w0, low, a1), at(w0, low, a0), at(w1, high, b0), at(w1, high, b1), GLASS, SKIN.sign);
  s.quad(
    at(-w0, low, a0),
    at(-w0, low, a1),
    at(-w1, high, b1),
    at(-w1, high, b0),
    GLASS,
    SKIN.sign,
  );
  s.box(0, high, (b0 + b1) / 2, w1 * 2 + 0.06, 0.07, b1 - b0 + 0.1, roof, SKIN.plain, 0, true);
  for (const side of [-1, 1]) {
    s.box(side * 0.79, low, -0.3, 0.1, 0.5, 0.1, hex);
    s.box(side * 0.7, 0.62, 2.33, 0.36, 0.14, 0.06, LAMP, SKIN.sign, 0, true);
    s.box(side * 0.7, 0.62, -2.33, 0.36, 0.14, 0.06, REAR, SKIN.sign, 0, true);
    s.box(side * 0.98, 0.98, 0.95, 0.16, 0.12, 0.1, hex, SKIN.plain, 0, true);
  }
  wheels(s, 0.82, 1.42, 0.34);
  wheels(s, 0.82, -1.42, 0.34);
}

export function drawRobotaxi(s: Shape): void {
  saloon(s, WHITE, WHITE);
  s.box(0, 1.57, -0.3, 0.7, 0.1, 0.7, DARK);
  s.box(0, 1.67, -0.3, 0.38, 0.26, 0.38, DARK);
  s.box(0, 1.74, -0.3, 0.4, 0.09, 0.4, 0x9fdbe2, SKIN.sign);
  for (const side of [-1, 1]) {
    s.box(side * 0.9, 0.55, 1.95, 0.14, 0.26, 0.2, DARK);
    writeOn(s, 'WAYMORE', side * 0.935, 0.56, -0.2, 0.2, side * RIGHT, 0x14323d, SKIN.plain);
  }
}

/** What Karl has left: fog grey, with a door off another one. */
export function drawRental(s: Shape): void {
  saloon(s, 0xb9c2c6, 0xb9c2c6);
  s.box(0.925, 0.36, 0.52, 0.02, 0.5, 1.06, 0x2f8f5b);
  s.box(-0.3, 0.83, 1.9, 0.5, 0.15, 0.6, 0x8d9396, SKIN.plain, 0.4);
  for (const side of [-1, 1]) writeOn(s, 'KARL RENTS', side * 0.94, 0.56, -0.62, 0.12, side * RIGHT, 0x1f5f3d, SKIN.plain);
  s.box(0, 0.5, -2.36, 0.5, 0.15, 0.02, WHITE, SKIN.plain, 0, true);
  writeOn(s, 'FOG 1', 0, 0.52, -2.375, 0.1, Math.PI, 0x14323d, SKIN.plain);
} // prettier-ignore

export function drawCab(s: Shape): void {
  saloon(s, 0xe0b13c, 0xe0b13c);
  s.box(0, 1.57, -0.3, 0.66, 0.2, 0.24, LAMP, SKIN.sign);
  writeOn(s, 'TAXI', 0, 1.6, -0.17, 0.13, 0, DARK);
  for (const side of [-1, 1]) {
    for (let n = 0; n < 12; n += 1) if (n % 2 === 0) s.box(side * 0.925, 0.74, -1.65 + n * 0.3, 0.012, 0.08, 0.3, DARK);
    writeOn(s, 'CASH IS FINE', side * 0.935, 0.5, -0.1, 0.17, side * RIGHT, DARK, SKIN.plain);
  }
} // prettier-ignore

export function drawShuttle(s: Shape): void {
  const teal = 0x2a8494;
  s.box(0, 0.4, -0.35, 2.2, 0.85, 6.4, WHITE, SKIN.plain, 0, true);
  s.box(0, 0.5, -0.35, 2.23, 0.24, 6.42, teal);
  s.box(0, 1.25, -0.5, 2.12, 0.85, 6.1, GLASS, SKIN.sign);
  s.box(0, 2.1, -0.5, 2.2, 0.55, 6.2, WHITE, SKIN.plain, 0, true);
  for (const z of [-3.5, -2.1, -0.6, 0.9, 2.4]) {
    for (const side of [-1, 1]) s.box(side * 1.05, 1.25, z, 0.12, 0.85, 0.16, WHITE);
  }
  // The nose of the van it was built on.
  s.box(0, 0.4, 3.1, 1.9, 0.72, 1.1, WHITE, SKIN.plain, 0, true);
  const g = [[-0.95, 1.12, 3.4], [0.95, 1.12, 3.4], [0.95, 2.1, 2.56], [-0.95, 2.1, 2.56]] as const; // prettier-ignore
  s.quad(g[0], g[1], g[2], g[3], GLASS, SKIN.sign);
  for (const side of [-1, 1]) {
    s.box(side * 0.72, 0.72, 3.64, 0.32, 0.18, 0.06, LAMP, SKIN.sign, 0, true);
    s.box(side * 0.9, 0.8, -3.57, 0.18, 0.4, 0.06, REAR, SKIN.sign, 0, true);
    s.box(side * 1.18, 1.35, 2.8, 0.2, 0.36, 0.1, DARK, SKIN.plain, 0, true);
    writeOn(s, 'PARK AND PRAY', side * 1.11, 2.26, -0.5, 0.26, side * RIGHT, teal, SKIN.plain);
  }
  writeOn(s, 'HOTELS', 0, 2.26, 2.62, 0.26, 0, 0xffb84a, SKIN.sign);
  wheels(s, 1, 2.5, 0.38);
  wheels(s, 1, -2.4, 0.38);
}

/** The lane along the front, with a mouth at both ends that nobody walks into. */
export function drawPickupLane(shape: Shape): void {
  const x = FRONT_X + LANE.a;
  const y = FLOOR_Y + 0.02;
  const [z0, z1] = [DOOR_Z + LANE.to, DOOR_Z + LANE.from];
  const lay = { x: 0, z: 0, dx: 0, dz: 1, half: 5 };
  shape.slab(x - LANE.half, x + LANE.half, z0, z1, y, 0x50555a, SKIN.tar, lay);
  for (const side of [-1, 1]) {
    shape.slab(x + side * LANE.half - 0.07, x + side * LANE.half + 0.07, z0, z1, y + 0.02, side > 0 ? 0xe0b13c : WHITE, SKIN.sign);
  }
  // Where everybody crosses to the door.
  for (let n = 0; n < 5; n += 1) {
    const from = DOOR_Z - 2.3 + n;
    shape.slab(x - LANE.half + 0.15, x + LANE.half - 0.15, from, from + 0.55, y + 0.02, WHITE, SKIN.sign);
  }
  for (const [end, way] of [[z1, 1], [z0, -1]] as const) {
    const mid = end + (way * LANE.mouthM) / 2;
    shape.box(x, FLOOR_Y, mid, LANE.half * 2 + 1, 3.6, LANE.mouthM, 0xb7b3a8);
    shape.box(x, FLOOR_Y + 3.6, mid, LANE.half * 2 + 1.4, 0.25, LANE.mouthM + 0.4, WHITE, SKIN.plain, 0, true);
    shape.box(x, FLOOR_Y, end - way * 0.01, LANE.half * 2, 3, 0.04, 0x14181c, SKIN.sign);
    shape.box(x, FLOOR_Y + 2.9, end - way * 0.05, LANE.half * 2 - 0.4, 0.07, 0.06, LAMP, SKIN.sign, 0, true);
    panel(shape, [way > 0 ? 'NO ENTRY' : 'LEVEL BELOW'], x, FLOOR_Y + 3.05, end - way * 0.1, LANE.half * 2, 0.5, way > 0 ? Math.PI : 0, way > 0 ? 0xb8452f : 0x14456b, WHITE, 0.08);
  }
} // prettier-ignore
