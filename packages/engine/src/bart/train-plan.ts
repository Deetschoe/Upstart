/**
 * The train in metres of its own: `z` the way it goes, `x` towards the platform, nought on its
 * floor. Both tracks have the same one, turned round for the other way.
 */

import { PLATFORM, PLATFORM_Y, TRACK_X, type Wall } from './plan.js';
import { abs, hypot, signOf } from './numbers.js'; // prettier-ignore

export const CAR_M = 21;
export const CARS = 4;
/** From the middle of the train to its end. */
export const TRAIN_M = (CAR_M * CARS) / 2;
/** Half as wide as it is. */
export const SIDE_M = 1.55;
/** Half of what is free between the seats. */
export const AISLE_M = 0.55;
export const DOORS_Z = Object.freeze([-7, 0, 7]);
export const DOOR_M = 1.6;
export const DOOR_HIGH_M = 2.05;
export const CAR_HIGH_M = 2.3;
export const SEAT_Y = 0.46;

/** Middle of every car, the last one first. */
export const CAR_Z: readonly number[] = Object.freeze(
  Array.from({ length: CARS }, (_, n) => (n - (CARS - 1) / 2) * CAR_M),
);

export interface Seat {
  readonly x: number;
  readonly z: number;
  /** Which way whoever sits there faces, `1` ahead. */
  readonly way: -1 | 1;
}

/** Two and two beside the aisle, between the doors, and facing each other in the middle. */
export const SEATS: readonly Seat[] = Object.freeze(
  CAR_Z.flatMap((car) =>
    [-5.1, -3.9, -2.4, 2.4, 3.9, 5.1, -9.4, 9.4].flatMap((z) =>
      [-1.18, -0.68, 0.68, 1.18].map((x): Seat => ({ x, z: car + z, way: z < 0 ? 1 : -1 })),
    ),
  ),
);
/** Rows of two, as something to walk round. */
const ROWS: readonly Seat[] = SEATS.filter((_, n) => n % 4 === 0 || n % 4 === 3);

/** `1` for the train on the left of the hall, which goes north. Its own `x` is the hall's then. */
export type Track = -1 | 1;
export const trackOf = (way: 'south' | 'north'): Track => (way === 'south' ? -1 : 1);

/**
 * From the train to the station. Southbound goes along the station's `z` with the platform on
 * its left, which is where `x` is.
 */
export const outX = (track: Track, x: number): number => track * TRACK_X - track * x;
export const outZ = (track: Track, z: number, offset: number): number => -track * (z + offset);
export const inX = (track: Track, x: number): number => (track * TRACK_X - x) * track;
export const inZ = (track: Track, z: number, offset: number): number => -track * z - offset;

/** Whether somebody stands on the floor of the train, going by its middle. */
export const isAboard = (track: Track, x: number, z: number, offset: number): boolean =>
  abs(inX(track, x)) < SIDE_M + 0.02 && abs(inZ(track, z, offset)) < TRAIN_M - 0.3;

/** The sides, with gaps where the doors stand open, the ends, and the seats. */
export function trainWalls(track: Track, offset: number, isOpen: boolean): Wall[] {
  const y = PLATFORM_Y;
  const wall = (x0: number, z0: number, x1: number, z1: number, half: number, high = 2.4): Wall => ({
    ax: outX(track, x0), az: outZ(track, z0, offset),
    bx: outX(track, x1), bz: outZ(track, z1, offset),
    low: y - 1, high: y + high, half,
  }); // prettier-ignore
  const half = 0.05;
  const out = [
    wall(-SIDE_M, -TRAIN_M, -SIDE_M, TRAIN_M, half),
    wall(-SIDE_M, -TRAIN_M + 0.4, SIDE_M, -TRAIN_M + 0.4, half),
    wall(-SIDE_M, TRAIN_M - 0.4, SIDE_M, TRAIN_M - 0.4, half),
  ];
  let from = -TRAIN_M;
  if (isOpen) {
    for (const car of CAR_Z) {
      for (const door of DOORS_Z) {
        out.push(wall(SIDE_M, from, SIDE_M, car + door - DOOR_M / 2, half));
        from = car + door + DOOR_M / 2;
      }
    }
  }
  out.push(wall(SIDE_M, from, SIDE_M, TRAIN_M, half));
  // Between two cars it is only as wide as somebody with a bicycle.
  for (const car of CAR_Z.slice(1)) {
    for (const side of [-1, 1]) {
      out.push(wall(side * 0.55, car - CAR_M / 2, side * SIDE_M, car - CAR_M / 2, 0.3));
    }
  }
  for (const { x, z } of ROWS) {
    out.push(wall(signOf(x) * 0.52, z, signOf(x) * SIDE_M, z, 0.3, SEAT_Y));
  }
  return out;
}

/**
 * While it goes, whoever stands keeps to the aisle: any nearer to a side and the camera behind
 * them would look in through it. `share` of the way there, from 0 to 1.
 */
export function aisleWalls(track: Track, share: number): Wall[] {
  const outer = SIDE_M + 0.4;
  const inner = SIDE_M - (SIDE_M - AISLE_M) * share;
  return [-1, 1].map((side) => {
    const x = outX(track, (side * (outer + inner)) / 2);
    const [az, bz] = [outZ(track, -TRAIN_M, 0), outZ(track, TRAIN_M, 0)];
    return { ax: x, az, bx: x, bz, low: PLATFORM_Y - 1, high: PLATFORM_Y + 2.4, half: (outer - inner) / 2 }; // prettier-ignore
  });
}

/** The nearest seat within reach. */
export function seatNear(x: number, z: number, reachM: number): Seat | null {
  let best: Seat | null = null;
  let bestM = reachM;
  for (const seat of SEATS) {
    const off = hypot(seat.x - x, seat.z - z);
    if (off >= bestM) continue;
    best = seat;
    bestM = off;
  }
  return best;
}

/** Level with a platform as long as this one. */
export const isAtPlatform = (z: number): boolean => abs(z) < PLATFORM.z;
