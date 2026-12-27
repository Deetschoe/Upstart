/**
 * The terminal on paper: where its walls, desks and gates are, in metres from the middle of the
 * front doors. `a` runs into the building (east), `b` runs along its front (south).
 *
 * Drawing it, walking into it and using it all read this file, so they cannot disagree.
 */

import type { Blocker } from '../world/blockers.js';

import { DOOR_Z, FLOOR_Y, FRONT_X, GARAGE, TOWER } from './site.js';

export interface Box {
  readonly a0: number;
  readonly a1: number;
  readonly b0: number;
  readonly b1: number;
  readonly high: number;
}

const box = (a0: number, a1: number, b0: number, b1: number, high: number): Box =>
  Object.freeze({ a0, a1, b0, b1, high });

export const HALL = Object.freeze({
  deep: 86,
  half: 32,
  /** Where the check-in hall ends and where the gates begin. */
  security: 40,
  gates: 62,
  eaves: 10.5,
  crown: 14.5,
  wingHalf: 80,
  wingHigh: 9.5,
  partition: 5,
});

export const DOOR_HALF = 2.5;
/** Glass either side of the doors that never moves. */
const FRONT_THICK = 0.3;

/** The rooms nobody is let into, which is most of an airport. */
export const BACK_ROOMS: readonly Box[] = Object.freeze([
  box(40, 62, -32, -13, HALL.partition),
  box(40, 62, 9, 20, HALL.partition),
  box(40, 62, 28, 32, HALL.partition),
]);

export const DESKS: readonly { readonly b: number; readonly sign: readonly string[] }[] =
  Object.freeze([
    { b: -29, sign: ['CLOSED', 'BACK IN 2019'] },
    { b: -25, sign: ['CLOSED', 'FOG TRAINING'] },
    { b: -21, sign: ['CLOSED', 'PIVOTED'] },
    { b: -17, sign: ['SELF SERVICE', 'IN THEORY'] },
    { b: -13, sign: ['OPEN', 'BRIEFLY'] },
  ]);
export const DESK_A = 30;
const DESK_BOXES = DESKS.map(({ b }) => box(DESK_A, DESK_A + 1, b - 1.6, b + 1.6, 1.12));

export const KIOSKS = Object.freeze([
  Object.freeze({ a: 13, b: -7 }),
  Object.freeze({ a: 13, b: 7 }),
  Object.freeze({ a: 13, b: 9.4 }),
]);
const KIOSK_BOXES = KIOSKS.map(({ a, b }) => box(a, a + 0.55, b - 0.45, b + 0.45, 1.5));

export const SHOPS: readonly {
  readonly a0: number;
  readonly a1: number;
  readonly name: string;
  readonly line: string;
}[] = Object.freeze([
  { a0: 3, a1: 14, name: 'SOURDOUGH', line: 'SOLD OUT SINCE 1849' },
  { a0: 15, a1: 26, name: 'DUTY FREE-ISH', line: 'OPENS WHEN THE FOG LIFTS' },
  { a0: 27, a1: 38, name: 'NECK PILLOWS', line: 'FROM $89. EACH SIDE' },
]);
const SHOP_BOXES = SHOPS.map(({ a0, a1 }) => box(a0, a1, 28.6, 32, 4.4));

/** Back to back rows. `faces` is the heading of the front seats. */
export const BENCHES: readonly Box[] = Object.freeze([
  box(8, 9.4, 15, 22, 0.95),
  box(16, 17.4, 15, 22, 0.95),
  box(24, 25.4, 15, 22, 0.95),
  box(70, 71.4, 2, 12, 0.95),
  box(75, 76.4, 2, 12, 0.95),
  box(80, 81.4, 2, 12, 0.95),
  box(75, 76.4, -28, -18, 0.95),
  box(80, 81.4, -28, -18, 0.95),
]);

/** Rope lanes, as posts joined by a belt: each a run of points. */
export const ROPES: readonly (readonly (readonly [number, number])[])[] = Object.freeze([
  [[22, -11], [28.4, -11]],
  [[22, -15], [28.4, -15]],
  [[32, -5], [40, -5]],
  [[32, 1], [37.4, 1]],
  [[34.4, -2], [40, -2]],
] as const); // prettier-ignore

/** Where the officer checks passes: a wall of glass with one way through. */
export const CHECK = Object.freeze({ a: 45.5, b0: -1.2, b1: 1.2 });
/** The scanner you walk through, in the second wall of glass. */
export const ARCH = Object.freeze({ a: 54, b0: -1, b1: 1 });
export const PODIUM = box(43.4, 44.2, -3.6, -2.4, 1.15);
export const BELT = box(48, 60, 4.2, 5.4, 0.85);
export const TUNNEL = box(52.6, 55.6, 3.8, 5.8, 1.9);
export const TRAY_SPOT = Object.freeze({ a: 49.6, b: 3 });
const SECURITY_WALLS: readonly Box[] = Object.freeze([
  box(CHECK.a - 0.08, CHECK.a + 0.08, -13, CHECK.b0, 2.6),
  box(CHECK.a - 0.08, CHECK.a + 0.08, CHECK.b1, 9, 2.6),
  box(ARCH.a - 0.08, ARCH.a + 0.08, -13, ARCH.b0, 2.6),
  box(ARCH.a - 0.08, ARCH.a + 0.08, ARCH.b1, 3.8, 2.6),
  box(ARCH.a - 0.08, ARCH.a + 0.08, 5.8, 9, 2.6),
]);
export const GLASS_WALLS = SECURITY_WALLS;

export const GATE_DESK = box(80.4, 81.4, -9.8, -6.2, 1.12);
export const SANDWICHES = box(62.6, 66, -30, -20, 3.4);
/** The way home, on this side of security. */
export const RIDE_SPOT = Object.freeze({ a: 65, b: 16 });
const RIDE_STAND = box(63, 63.6, 14.6, 17.4, 2.4);
export { RIDE_STAND };

/** Outside, on the kerb. */
export const COLUMNS: readonly number[] = Object.freeze([-28, -14, 14, 28]);
export const COLUMN_A = -8;
export const BOLLARD_A = -7;
export const BOLLARDS: readonly number[] = Object.freeze(
  // None in front of the doors, where everybody walks.
  Array.from({ length: 25 }, (_, n) => (n - 12) * 1.8).filter((b) => Math.abs(b) > 2),
);
export const TAXI_STAND = Object.freeze({ a: -9, b: -50 });
export const BART_BOX = box(-9, -4, 52, 62, 3.4);
export const BART_SPOT = Object.freeze({ a: -6.5, b: 50.6 });

/** The gates that open and shut, as what stands in the way while they are shut. */
export const SHUT = Object.freeze({
  check: box(CHECK.a - 0.08, CHECK.a + 0.08, CHECK.b0, CHECK.b1, 1.1),
  arch: box(ARCH.a - 0.08, ARCH.a + 0.08, ARCH.b0, ARCH.b1, 1.1),
  exit: box(61, 61.2, 20, 28, 1.2),
});

export const worldX = (a: number): number => FRONT_X + a;
export const worldZ = (b: number): number => DOOR_Z + b;

export function toBlocker({ a0, a1, b0, b1, high }: Box): Blocker {
  return Object.freeze({
    minX: worldX(a0),
    maxX: worldX(a1),
    minZ: worldZ(b0),
    maxZ: worldZ(b1),
    maxY: FLOOR_Y + high,
  });
}

/** Thick enough that a running jump cannot step through between two frames. */
const SHELL: readonly Box[] = Object.freeze([
  box(-FRONT_THICK, 0.3, -HALL.half, -DOOR_HALF, HALL.eaves),
  box(-FRONT_THICK, 0.3, DOOR_HALF, HALL.half, HALL.eaves),
  box(HALL.deep, HALL.deep + 1, -HALL.half, HALL.half, HALL.eaves),
  box(0, HALL.deep, -HALL.wingHalf, -HALL.half, HALL.wingHigh),
  box(0, HALL.deep, HALL.half, HALL.wingHalf, HALL.wingHigh),
]);

const ropeBoxes = ROPES.flatMap((run) =>
  run.slice(1).map((to, n) => {
    const from = run[n] ?? to;
    return box(
      Math.min(from[0], to[0]) - 0.1,
      Math.max(from[0], to[0]) + 0.1,
      Math.min(from[1], to[1]) - 0.1,
      Math.max(from[1], to[1]) + 0.1,
      1,
    );
  }),
);

export const HALL_BLOCKERS: readonly Blocker[] = Object.freeze(
  [
    ...SHELL,
    ...BACK_ROOMS,
    ...DESK_BOXES,
    // The wall behind the desks, and the ends that keep you out from behind them.
    box(35, 35.6, -32, -10.5, 5.5),
    box(30.4, 35.6, -11.2, -10.6, 1.12),
    ...KIOSK_BOXES,
    ...SHOP_BOXES,
    ...BENCHES,
    ...ropeBoxes,
    ...SECURITY_WALLS,
    PODIUM,
    BELT,
    TUNNEL,
    GATE_DESK,
    SANDWICHES,
    RIDE_STAND,
  ].map(toBlocker),
);

export const KERB_BLOCKERS: readonly Blocker[] = Object.freeze(
  [
    ...COLUMNS.map((b) => box(COLUMN_A - 0.5, COLUMN_A + 0.5, b - 0.5, b + 0.5, 9)),
    ...BOLLARDS.map((b) => box(BOLLARD_A - 0.16, BOLLARD_A + 0.16, b - 0.16, b + 0.16, 1)),
    BART_BOX,
    box(TAXI_STAND.a - 0.2, TAXI_STAND.a + 0.2, TAXI_STAND.b - 0.2, TAXI_STAND.b + 0.2, 4),
  ].map(toBlocker),
);

export const YARD_BLOCKERS: readonly Blocker[] = Object.freeze([
  Object.freeze({ ...GARAGE, maxY: FLOOR_Y + 14 }),
  Object.freeze({
    minX: TOWER.x - 6,
    maxX: TOWER.x + 6,
    minZ: TOWER.z - 6,
    maxZ: TOWER.z + 6,
    maxY: 70,
  }),
]);

export function insideHall(x: number, z: number): boolean {
  const a = x - FRONT_X;
  return a > 0.4 && a < HALL.deep && Math.abs(z - DOOR_Z) < HALL.half;
}

/** Height of the underside of the roof above the floor. */
export function roofAt(a: number): number {
  const t = (a + 9) / (HALL.deep + 13);
  return (
    HALL.eaves +
    (HALL.crown - HALL.eaves) * Math.sin(Math.PI * Math.min(1, Math.max(0, t * 0.86 + 0.07)))
  );
}
