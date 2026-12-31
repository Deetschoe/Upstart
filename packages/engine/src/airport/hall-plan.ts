/**
 * What stands on the floors of a terminal. The hall is the same in all five, as it is when one
 * office draws them; the lounges and the gates follow from the floors in `terminals.ts`.
 */

import type { Blocker } from '../world/blockers.js';

import { GARDEN_BLOCKERS } from './gardens.js';
import { CASES, YOGA_WALLS } from './museum.js';
import { FLOOR_Y, GARAGE, LANE, TOWER } from './site.js';
import {
  box, CLAIM, CLAIM_WAY, DOOR_HALF, gateBox, HALL, TERMINALS, toBlocker, wallsOf, BRIDGE, WALL_THICK, type Box, type Gate, type Terminal,
} from './terminals.js'; // prettier-ignore

/** Glass either side of the doors that never moves. */
const FRONT_THICK = 0.3;

/** The rooms nobody is let into, which is most of an airport. */
export const backRoomsOf = (t: Terminal): readonly Box[] => [
  box(40, 62, -32, -13, HALL.partition),
  box(40, 62, 9, 20, HALL.partition),
  ...(t.hasClaim
    ? [box(40, CLAIM_WAY.a0, 28, 32, HALL.partition), box(CLAIM_WAY.a1, 62, 28, 32, HALL.partition)]
    : [box(40, 62, 28, 32, HALL.partition)]),
];

/** What of a wing nobody can walk into, which is all of it but the hall the bags come back in. */
export const wingsOf = (t: Terminal): readonly Box[] =>
  t.wings.flatMap((w) => {
    if (!t.hasClaim || w.b0 < 0) return [w];
    const { a0, a1, b0, b1 } = CLAIM;
    return [
      box(w.a0, a0, w.b0, w.b1, w.high),
      box(a1, w.a1, w.b0, w.b1, w.high),
      box(a0, a1, b1, w.b1, w.high),
      box(a0, CLAIM_WAY.a0, w.b0, b0, w.high),
      box(CLAIM_WAY.a1, a1, w.b0, b0, w.high),
    ];
  });

/** Two belts that go round and round: straight for `half` either side of the middle, then a bend. */
export interface Belt {
  readonly a: number;
  readonly b: number;
}
export const BELTS: readonly [Belt, Belt] = Object.freeze([
  Object.freeze({ a: 44, b: 46 }),
  Object.freeze({ a: 44, b: 62 }),
]);
/** `bend` to the middle of the belt, `outer` to its edge. */
export const BELT_ROUND = Object.freeze({ half: 5.4, bend: 1.25, outer: 1.7 });
/** For whoever's bag has gone to Denver, and for whoever wants a car. */
export const LOST_DESK = box(55.4, 56.2, 65, 71, 1.1);
export const LOST_SPOT = Object.freeze({ a: 54.2, b: 68 });
export const RENTAL_DESK = box(32, 32.8, 50, 58, 1.1);
export const RENTAL_SPOT = Object.freeze({ a: 34, b: 54 });
export const CLAIM_COLUMNS = Object.freeze([
  Object.freeze({ a: 38, b: 54 }),
  Object.freeze({ a: 50, b: 54 }),
]);
export const CLAIM_BENCHES: readonly Box[] = Object.freeze([
  box(56.8, 57.6, 41, 46, 0.95),
  box(56.8, 57.6, 48, 53, 0.95),
]);
/** Where crews come from and go to. */
export const CREW_DOOR = Object.freeze({ a: 62, b: -16 });

const claimThings = (): readonly Box[] => [
  ...BELTS.map(({ a, b }) => {
    const [long, wide] = [BELT_ROUND.half + BELT_ROUND.outer, BELT_ROUND.outer];
    return box(a - long, a + long, b - wide, b + wide, 1.2);
  }),
  ...CLAIM_COLUMNS.map(({ a, b }) => box(a - 0.35, a + 0.35, b - 0.35, b + 0.35, 4)),
  ...CLAIM_BENCHES,
  box(33, 33.8, 34.6, 38, 1),
  LOST_DESK,
  RENTAL_DESK,
];

/** The desks, from the far left to the one beside security. */
export const DESKS: readonly number[] = Object.freeze([-29, -25, -21, -17, -13]);
export const DESK_A = 30;
/** The one that has somebody at it. */
export const OPEN_DESK = 4;

/** Where tickets are sold without anybody: three by the doors and three down the hall. */
export const KIOSKS = Object.freeze([
  Object.freeze({ a: 13, b: -9 }),
  Object.freeze({ a: 13, b: -6.6 }),
  Object.freeze({ a: 13, b: 6.6 }),
  Object.freeze({ a: 13, b: 9 }),
]);

/** Behind the hall's right hand wall, open to it. */
export const SHOP_FRONTS: readonly (readonly [a0: number, a1: number])[] = Object.freeze([
  [3, 14],
  [15, 26],
  [27, 38],
]);

const BENCH_HIGH = 0.95;
/** Back to back rows in the hall and the lounge. */
export const HALL_BENCHES: readonly Box[] = Object.freeze([
  box(8, 9.4, 15, 22, BENCH_HIGH),
  box(16, 17.4, 15, 22, BENCH_HIGH),
  box(72, 73.4, 17, 28, BENCH_HIGH),
  box(78, 79.4, 17, 28, BENCH_HIGH),
  box(72, 73.4, -28, -17, BENCH_HIGH),
  box(78, 79.4, -28, -17, BENCH_HIGH),
]);

/** Belts between posts: each a straight run from one point to another. */
export type Rope = readonly [a0: number, b0: number, a1: number, b1: number];
const HALL_ROPES: readonly Rope[] = Object.freeze([
  [22, -11, 28.4, -11],
  [22, -15, 28.4, -15],
  [32, -5, 40, -5],
  [32, 1, 37.4, 1],
  [34.4, -2, 40, -2],
]);

/** Where the officer checks passes: a wall of glass with one way through. */
export const CHECK = Object.freeze({ a: 45.5, b0: -1.2, b1: 1.2 });
/** The scanner you walk through, in the second wall of glass. */
export const ARCH = Object.freeze({ a: 54, b0: -1, b1: 1 });
export const PODIUM = box(43.4, 44.2, -3.6, -2.4, 1.15);
export const BELT = box(48, 60, 4.2, 5.4, 0.85);
export const TUNNEL = box(52.6, 55.6, 3.8, 5.8, 1.9);
export const TRAY_SPOT = Object.freeze({ a: 49.6, b: 3 });
export const GLASS_WALLS: readonly Box[] = Object.freeze([
  box(CHECK.a - 0.08, CHECK.a + 0.08, -13, CHECK.b0, 2.6),
  box(CHECK.a - 0.08, CHECK.a + 0.08, CHECK.b1, 9, 2.6),
  box(ARCH.a - 0.08, ARCH.a + 0.08, -13, ARCH.b0, 2.6),
  box(ARCH.a - 0.08, ARCH.a + 0.08, ARCH.b1, 3.8, 2.6),
  box(ARCH.a - 0.08, ARCH.a + 0.08, 5.8, 9, 2.6),
]);

export const CAFE = box(62.6, 66, -30, -20, 3.4);
/** One more before the plane, with the planes behind it. */
export const BAR = box(82.6, 85.4, -29, -19, 3.4);
/** Lifts in the hall's left wall: up to the trains, and in Terminal 2 to the roof. */
export const TRAIN_LIFT_A = 7;
export const ROOF_LIFT_A = 15;
/** The way home, on this side of security. */
export const RIDE_SPOT = Object.freeze({ a: 65, b: 16 });
export const RIDE_STAND = box(63, 63.6, 14.6, 17.4, 2.4);

/** The gates that open and shut, as what stands in the way while they are shut. */
export const SHUT = Object.freeze({
  check: box(CHECK.a - 0.08, CHECK.a + 0.08, CHECK.b0, CHECK.b1, 1.1),
  arch: box(ARCH.a - 0.08, ARCH.a + 0.08, ARCH.b0, ARCH.b1, 1.1),
  exit: box(61, 61.2, 20, 28, 1.2),
});

// --- Along the piers -------------------------------------------------------------------------------

/** Shops on the arms, against the wall that has no planes behind it. */
export function pierShops(t: Terminal): readonly Box[] {
  if (t.id === 't1' || t.id === 't3') return [box(62.2, 65.2, -52, -36, 3.6), box(62.2, 65.2, 36, 52, 3.6)];
  if (t.id === 'intlA') return [box(62.2, 65.2, -84, -40, 3.6)];
  if (t.id === 'intlG') return [box(62.2, 65.2, 40, 84, 3.6)];
  return [];
} // prettier-ignore

/** Beside the door, and never in front of it. */
export const gateDesk = (g: Gate): Box => gateBox(g, -3.5, -2.6, -5.4, -2.4, 1.12);
/** Four rows of seats, their ends to the window. */
export const gateBenches = (g: Gate): readonly Box[] =>
  [-12.6, -8.4, 7, 11.2].map((side) => gateBox(g, -6.6, -1.6, side, side + 1.4, BENCH_HIGH));
/** The queue stands between these two. The way for whoever is next is beside it. */
export function gateRopes(g: Gate): readonly Rope[] {
  return [1.5, 3.9].map((side) => {
    const run = gateBox(g, -8, -2.2, side, side, 1);
    return [run.a0, run.b0, run.a1, run.b1];
  });
}

export const benchesOf = (t: Terminal): readonly Box[] => [
  ...HALL_BENCHES,
  ...t.gates.flatMap(gateBenches),
];
export const ropesOf = (t: Terminal): readonly Rope[] => [
  ...HALL_ROPES,
  ...t.gates.flatMap(gateRopes),
];

/** The door to a jet bridge while it is shut. */
export const gateDoor = (g: Gate): Box => gateBox(g, 0, WALL_THICK, -BRIDGE.half, BRIDGE.half, 3);
/** The sides and the far end of a bridge. Past the end is the aircraft. */
const bridgeSides = (g: Gate): readonly Box[] => [
  gateBox(g, WALL_THICK, BRIDGE.long + 1, -BRIDGE.half - 0.5, -BRIDGE.half, 6),
  gateBox(g, WALL_THICK, BRIDGE.long + 1, BRIDGE.half, BRIDGE.half + 0.5, 6),
  gateBox(g, BRIDGE.long, BRIDGE.long + 1, -BRIDGE.half, BRIDGE.half, 6),
];

// --- Outside, on the kerb ----------------------------------------------------------------------------

export const COLUMNS: readonly number[] = Object.freeze([-28, -14, 14, 28]);
export const COLUMN_A = -8;
export const BOLLARD_A = -7;
export const BOLLARDS: readonly number[] = Object.freeze(
  // None in front of the doors, where everybody walks.
  Array.from({ length: 25 }, (_, n) => (n - 12) * 1.8).filter((b) => Math.abs(b) > 2),
);
/** Along the kerb of Terminal 2, with the station beside it. */
export const TAXI_STAND = Object.freeze({ a: -9, b: -50 });
export const BART_BOX = box(-9, -4, 52, 62, 3.4);
export const BART_SPOT = Object.freeze({ a: -6.5, b: 50.6 });

// --- What stops you ------------------------------------------------------------------------------------

const post = (a: number, b: number, half: number, high: number): Box =>
  box(a - half, a + half, b - half, b + half, high);

function furniture(t: Terminal): Box[] {
  return [
    // Thick enough that a running jump cannot step through between two frames.
    box(-FRONT_THICK, 0.3, -HALL.half, -DOOR_HALF, HALL.eaves),
    box(-FRONT_THICK, 0.3, DOOR_HALF, HALL.half, HALL.eaves),
    ...wallsOf(t),
    ...wingsOf(t),
    ...backRoomsOf(t),
    ...(t.hasClaim ? claimThings() : []),
    ...DESKS.map((b) => box(DESK_A, DESK_A + 1, b - 1.6, b + 1.6, 1.12)),
    // The wall behind the desks, and the end that keeps you out from behind them.
    box(35, 35.6, -32, -10.5, 5.5),
    box(30.4, 35.6, -11.2, -10.6, 1.12),
    ...KIOSKS.map(({ a, b }) => box(a, a + 0.55, b - 0.45, b + 0.45, 1.5)),
    ...SHOP_FRONTS.map(([a0, a1]) => box(a0, a1, 28.6, 32, 4.4)),
    ...pierShops(t),
    ...benchesOf(t),
    ...ropesOf(t).map(([a0, b0, a1, b1]) => box(a0 - 0.1, a1 + 0.1, b0 - 0.1, b1 + 0.1, 1)),
    ...GLASS_WALLS,
    PODIUM,
    BELT,
    TUNNEL,
    CAFE,
    BAR,
    ...CASES,
    ...YOGA_WALLS,
    RIDE_STAND,
    ...t.gates.map(gateDesk),
    ...t.gates.flatMap(bridgeSides),
  ];
}

/** The mouths the taxis come out of and go into. */
const mouth = (from: number, to: number): Box =>
  box(LANE.a - LANE.half - 0.5, LANE.a + LANE.half + 0.5, from, to, 3.8);
const MOUTHS = [mouth(LANE.from, LANE.from + LANE.mouthM), mouth(LANE.to - LANE.mouthM, LANE.to)];

function kerb(t: Terminal): Box[] {
  return [
    ...COLUMNS.map((b) => post(COLUMN_A, b, 0.5, 9)),
    ...BOLLARDS.map((b) => post(BOLLARD_A, b, 0.16, 1)),
    ...(t.id === 't2' ? [...MOUTHS, BART_BOX, post(TAXI_STAND.a, TAXI_STAND.b, 0.2, 4)] : []),
  ];
}

/** Everything solid at a terminal that never moves, kept apart so that a step asks about one. */
export const SOLID: readonly { readonly terminal: Terminal; readonly blockers: readonly Blocker[] }[] =
  Object.freeze(
    TERMINALS.map((terminal) =>
      Object.freeze({
        terminal,
        blockers: Object.freeze(
          [...furniture(terminal), ...kerb(terminal)].map((one) => toBlocker(terminal, one)),
        ),
      }),
    ),
  ); // prettier-ignore

export const YARD_BLOCKERS: readonly Blocker[] = Object.freeze([
  Object.freeze({ ...GARAGE, maxY: FLOOR_Y + 14 }),
  Object.freeze({
    minX: TOWER.x - 6,
    maxX: TOWER.x + 6,
    minZ: TOWER.z - 6,
    maxZ: TOWER.z + 6,
    maxY: 70,
  }),
  ...GARDEN_BLOCKERS,
]);
