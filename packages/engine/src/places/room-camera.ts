/**
 * How far the camera's arm may reach indoors.
 *
 * The walls stop it: past them there is only the floor's apron, the dark, and the backs of
 * whatever hangs there. The front one lets it out while the player stands before the door and
 * looks into the room, because coming in from the street would otherwise begin at the back of his
 * own neck. It closes as he turns to look along the windows, and as he walks aside.
 */

import type { RoomSize } from './room-kit.js';

interface Point {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Off the wall, past the shelves on it: seen from among them they have no backs. */
const OFF_WALL_M = 0.5;
/** Under the ceiling, which has no top: from above it the floor is an island in the dark. */
const UNDER_CEILING_M = 0.25;
/** From a lampshade, close to which it is all there is to see. */
const OFF_SHADE_M = 0.8;
/** How squarely the arm has to point out of the front wall: shut below, wide open above. */
const SHUT = 0.72;
const OPEN = 0.93;
/** How far to the side of the door he may be: wide open within the first, shut past the second. */
const BEFORE_M = 0.75;
const ASIDE_M = 1.6;

/**
 * The share of the way from one point to another, `0`–`1`, that is clear of the walls.
 *
 * @param doorX Where the door in the front wall is, or `null` where the player has none behind.
 */
export function armInRoom(
  size: RoomSize,
  origin: Point,
  from: Point,
  to: Point,
  doorX: number | null = 0,
): number {
  const reach = (start: number, end: number, low: number, high: number): number => {
    if (end > high) return Math.max(0, (high - start) / (end - start));
    if (end < low) return Math.max(0, (start - low) / (start - end));
    return 1;
  };
  const half = size.width / 2 - OFF_WALL_M;
  const [x0, z0] = [from.x - origin.x, from.z - origin.z];
  const [x1, z1] = [to.x - origin.x, to.z - origin.z];
  const sides = reach(x0, x1, -half, half);
  const back = reach(z0, z1, Number.NEGATIVE_INFINITY, size.depth - OFF_WALL_M);
  const front = reach(z0, z1, OFF_WALL_M, Number.POSITIVE_INFINITY);
  const under = reach(
    from.y - origin.y,
    to.y - origin.y,
    Number.NEGATIVE_INFINITY,
    size.height - UNDER_CEILING_M,
  );
  const long = Math.hypot(x1 - x0, z1 - z0);
  const out = long === 0 ? 1 : (z0 - z1) / long;
  const share = (value: number): number => Math.min(1, Math.max(0, value));
  const ajar =
    doorX === null
      ? 0
      : share((out - SHUT) / (OPEN - SHUT)) *
        share((ASIDE_M - Math.abs(x0 - doorX)) / (ASIDE_M - BEFORE_M));
  return Math.min(sides, back, under, front + (1 - front) * ajar);
}

/** How far round from right behind him: far enough for the plate to come out from behind his head. */
const ROUND_RAD = 0.95;
/** With his back to a wall: from beside him, and a little from the front. */
const BESIDE_RAD = 1.75;
/** Only when somebody is in the way of both: nearly from behind, and from across the table. */
const OTHER_RAD = Object.freeze([0.6, 2.4]);
/** The least of the arm that is worth having. */
const WORTH_IT = 0.5;
/** Close over the shoulder, which is still better than the back of a neighbour. */
const CRAMPED = 0.36;

/** At a table. Further off, the waiter and next door's lunch are in the picture and his is not. */
const AT_TABLE_M = 2.3;

/** As wide as somebody is, with a bit of his plate on either side. */
const BODY_M = 0.38;

interface Place {
  readonly x: number;
  readonly z: number;
}

/** Whether somebody is between the eye and the plate. */
const isHidden = (eye: Place, plate: Place, people: readonly Place[]): boolean =>
  people.some(({ x, z }) => {
    const [dx, dz] = [plate.x - eye.x, plate.z - eye.z];
    const along = ((x - eye.x) * dx + (z - eye.z) * dz) / (dx * dx + dz * dz || 1);
    if (along < -0.1 || along > 1) return false;
    return Math.hypot(x - eye.x - dx * along, z - eye.z - dz * along) < BODY_M;
  });

/**
 * Which way to look at somebody who sits down to eat: over the shoulder that has more room behind,
 * unless one of the guests is sitting in that view and there is another without. If it can be had,
 * one that the waiter does not come through either.
 */
export function overShoulder(
  size: RoomSize,
  seat: Place & { readonly headingRad: number; readonly table: Place },
  guests: readonly Place[] = [],
  waiter: readonly Place[] = [],
): number {
  const at = { x: seat.x, y: 1.4, z: seat.z };
  const behind = (lookRad: number): number =>
    armInRoom(size, { x: 0, y: 0, z: 0 }, at, { x: seat.x - Math.sin(lookRad) * 3, y: 2.2, z: seat.z - Math.cos(lookRad) * 3 }, null); // prettier-ignore
  const isClear = (lookRad: number, people: readonly Place[]): boolean => {
    const arm = Math.min(AT_TABLE_M, behind(lookRad) * 3);
    const eye = { x: seat.x - Math.sin(lookRad) * arm, z: seat.z - Math.cos(lookRad) * arm };
    return !isHidden(eye, seat.table, people);
  };
  const ways = [ROUND_RAD, BESIDE_RAD, ...OTHER_RAD].map((round) => {
    const [one, other] = [seat.headingRad + round, seat.headingRad - round];
    return behind(one) > behind(other) ? [one, other] : [other, one];
  });
  const [round = seat.headingRad, beside = round] = ways.map(([best]) => best ?? seat.headingRad);
  const best = behind(round) < WORTH_IT && behind(beside) > behind(round) ? beside : round;
  const all = [best, ...ways.flat().filter((way) => behind(way) >= WORTH_IT)];
  return (
    all.find((way) => isClear(way, [...guests, ...waiter])) ??
    all.find((way) => isClear(way, guests)) ??
    ways.flat().find((way) => behind(way) >= CRAMPED && isClear(way, guests)) ??
    best
  );
}

/** The share of the way that is not too far from somebody who is eating. */
export function armAtTable(from: Point, to: Point): number {
  return Math.min(1, AT_TABLE_M / Math.max(1e-6, Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z))); // prettier-ignore
}

/** The share of the way that is clear of lampshades. For somebody in a chair, who keeps still. */
export function armUnderLamps(
  hung: readonly Point[],
  origin: Point,
  from: Point,
  to: Point,
): number {
  const [dx, dy, dz] = [to.x - from.x, to.y - from.y, to.z - from.z];
  const long = Math.hypot(dx, dy, dz);
  if (long === 0) return 1;
  let clear = 1;
  for (const lamp of hung) {
    const [x, y, z] = [
      origin.x + lamp.x - from.x,
      origin.y + lamp.y - from.y,
      origin.z + lamp.z - from.z,
    ];
    const along = (x * dx + y * dy + z * dz) / long;
    const asideSq = x * x + y * y + z * z - along * along;
    // Beside the arm, behind his head, or right over it.
    if (asideSq >= OFF_SHADE_M ** 2 || along <= 0) continue;
    const enter = (along - Math.sqrt(OFF_SHADE_M ** 2 - asideSq)) / long;
    if (enter > 0.2 && enter < clear) clear = enter;
  }
  return clear;
}
