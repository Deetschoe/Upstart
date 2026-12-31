/**
 * Everybody else who is flying today. They sit by the gates, look at the boards, push along the
 * piers and stand behind the counters, and have nothing to say. Whoever does is in `crowd.ts`.
 */

import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import { layOut } from '../sights/shapes.js';
import { createCrowd, type Crowd, type Role } from '../wharf/crowd.js';

import {
  BAR,
  benchesOf,
  CAFE,
  DESKS,
  gateBenches,
  HALL_BENCHES,
  LOST_DESK,
  OPEN_DESK,
  pierShops,
  RENTAL_DESK,
  SHOP_FRONTS,
} from './hall-plan.js';
import { LOOKERS, TERRACE_UP } from './heights.js';
import { CASE_SPOT, YOGIS } from './museum.js';
import { FLOOR_Y } from './site.js';
import {
  atGate,
  HALL,
  headingOut,
  localA,
  localB,
  turnOf,
  type Box,
  type Terminal,
} from './terminals.js';

type Point = readonly [a: number, b: number];

const IN = Math.PI / 2;
const OUT = -Math.PI / 2;
const TO_THE_LEFT = Math.PI;
/** Somebody who sits is made for a stool, and a bench is lower than that. */
const SINK_M = 0.27;
/** A seat is a metre wide, and this far in from the edge of a double bench. */
const SEAT_IN_M = 0.28;
/** Where `crowd.ts` sits people down, by any gate and in the hall. */
const KEPT_BY_GATE: readonly Point[] = [[-12.4, -3.2], [-12.4, -2.4], [-8.2, -4.9], [8.2, -2.6]]; // prettier-ignore
const KEPT_IN_HALL: readonly Point[] = [[8.2, 17.5], [17.2, 19.5]]; // prettier-ignore

export interface Bag {
  readonly a: number;
  readonly b: number;
  readonly hex: number;
}

const BAGS = [0x2b3a4a, 0xb8452f, 0x2f7a78, 0xd9a13a, 0x59606a, 0x6a4a7a] as const;

const near = ([a, b]: Point, [c, d]: Point, within: number): boolean =>
  Math.hypot(a - c, b - d) < within;

interface Seat {
  readonly at: Point;
  readonly yaw: number;
}

/** Both sides of a double bench, whichever way it runs. */
function seatsOn({ a0, a1, b0, b1 }: Box): Seat[] {
  const alongB = b1 - b0 > a1 - a0;
  const long = alongB ? b1 - b0 : a1 - a0;
  const seats: Seat[] = [];
  for (let n = 0.5; n < long; n += 1) {
    if (alongB) {
      seats.push({ at: [a0 + SEAT_IN_M, b0 + n], yaw: OUT }, { at: [a1 - SEAT_IN_M, b0 + n], yaw: IN });
    } else {
      seats.push(
        { at: [a0 + n, b0 + SEAT_IN_M], yaw: TO_THE_LEFT },
        { at: [a0 + n, b1 - SEAT_IN_M], yaw: 0 },
      );
    }
  }
  return seats;
} // prettier-ignore

/** Up and down the piers, on the sides, so that whoever has a plane to catch gets through. */
function walksOf(t: Terminal): readonly (readonly Point[])[] {
  const hall: Point[][] = [
    [[4, 4.4], [24, 4.4], [27, 12], [27, 25]],
    [[5, 12.6], [36, 12.6], [36, 26]],
    [[20, -5], [6, -5]],
  ]; // prettier-ignore
  if (t.international) {
    const s = Math.sign(t.gates[0]?.b ?? 1);
    return [
      ...hall,
      [[70.6, s * 34], [70.6, s * 100]],
      [[72.6, s * 98], [72.6, s * 40]],
      [[70.6, s * 104], [70.6, s * 160]],
    ]; // prettier-ignore
  }
  if (t.id === 't2') {
    return [...hall, [[69.8, -1.7], [150, -1.7]], [[196, 1.7], [120, 1.7]], [[192, -1.7], [128, -1.7]]]; // prettier-ignore
  }
  return [
    ...hall,
    ...[-1, 1].flatMap((s): Point[][] => [
      [[67.4, s * 14], [67.4, s * 65], [92, s * 65.4], [160, s * 65.4]],
      [[164, s * 68.6], [92, s * 68.6]],
    ]),
  ]; // prettier-ignore
}

interface Passengers {
  readonly roles: readonly Role[];
  readonly bags: readonly Bag[];
}

/** The same people at the same terminal every time. */
export function passengersOf(t: Terminal): Passengers {
  const roll = dice(4100 + Math.round(t.x + t.z * 3));
  const roles: Role[] = [];
  const bags: Bag[] = [];
  const kept = [...KEPT_IN_HALL, ...t.gates.flatMap((g) => KEPT_BY_GATE.map(([s, o]) => atGate(g, o, s)))];
  const stand = (at: Point, yaw: number, doing: Role['doing'] = 'watch', isChild = false): void => {
    roles.push({ doing, path: [at], yaw, isChild });
  };
  /** Behind them, or beside their feet. */
  const bag = ([a, b]: Point): void => {
    bags.push({ a, b, hex: BAGS[Math.floor(roll() * BAGS.length)] ?? BAGS[0] });
  };

  const sitDown = (benches: readonly Box[], least: number, most: number): void => {
    const free = benches.flatMap(seatsOn).filter(({ at }) => !kept.some((other) => near(at, other, 0.75)));
    for (let left = least + Math.floor(roll() * (most - least + 1)); left > 0; left -= 1) {
      const [seat] = free.splice(Math.floor(roll() * free.length), 1);
      if (seat === undefined) return;
      const { at, yaw } = seat;
      roles.push({ doing: 'watch', path: [at], yaw, isSeated: true, isChild: roll() < 0.12 });
      if (roll() < 0.4) bag([at[0] + Math.sin(yaw) * 0.75, at[1] + Math.cos(yaw) * 0.75]);
    }
  };

  sitDown(HALL_BENCHES, 7, 10);
  for (const g of t.gates) {
    sitDown(gateBenches(g), 4, 7);
    // Somebody always stands at the window and looks at the plane.
    const out = headingOut(g);
    stand(atGate(g, -0.8, -9.7), out);
    if (roll() < 0.5) stand(atGate(g, -0.85, -10.6), out, 'watch', true);
  }
  DESKS.forEach((b, n) => {
    if (n === OPEN_DESK) return;
    stand([32.4, b], OUT, 'serve');
    for (let k = 0; k < (n + 1) % 3; k += 1) {
      const a = 29.1 - k * 1.7;
      stand([a, b + 0.2 * (k % 2)], IN);
      bag([a - 0.25, b + 0.75]);
    }
  });
  SHOP_FRONTS.forEach(([a0, a1], n) => {
    stand([(a0 + a1) / 2 + 1, 29.9], TO_THE_LEFT, 'serve');
    if (n > 0) stand([(a0 + a1) / 2 + 1.4, 27.8], 0);
  });
  stand([CAFE.a1 - 1.6, (CAFE.b0 + CAFE.b1) / 2 + 1], IN, 'serve');
  const bar = (BAR.b0 + BAR.b1) / 2;
  stand([BAR.a0 + 1.4, bar + 0.8], OUT, 'serve');
  for (const b of [bar - 2.4, bar + 3.6]) stand([BAR.a0 - 0.55, b], IN);
  for (const mat of YOGIS) stand(mat, IN);
  stand([CASE_SPOT.a - 0.2, CASE_SPOT.b - 3.6], IN);
  if (t.hasClaim) {
    stand([LOST_DESK.a1 + 0.5, (LOST_DESK.b0 + LOST_DESK.b1) / 2], OUT, 'serve');
    stand([RENTAL_DESK.a0 - 0.5, (RENTAL_DESK.b0 + RENTAL_DESK.b1) / 2], IN, 'serve');
  }
  for (const shop of pierShops(t)) stand([shop.a1 - 1.4, (shop.b0 + shop.b1) / 2 + 1.6], IN, 'serve');
  // In front of the big board, looking up.
  for (const at of [[22.4, 8.2], [23.6, 9.5], [21.2, 9.9]] as const) {
    stand(at, IN);
    bag([at[0] - 0.2, at[1] - 0.6]);
  } // prettier-ignore
  for (const path of walksOf(t)) roles.push({ doing: 'stroll', path, yaw: 0 });
  return { roles, bags };
} // prettier-ignore

/** Up on the terrace, over the wing where nobody else is. */
const ROOF_PIECE = 10;
const ON_THE_ROOF: readonly Role[] = Object.freeze(
  LOOKERS.map(({ at, yaw, isChild }) => ({
    doing: 'watch' as const,
    path: [at],
    yaw,
    isChild: isChild === true,
  })),
);

/** Those by one gate are drawn together, since nobody sees all the gates at once. */
function pieceOf(t: Terminal, { path, doing }: Role): number {
  const [a, b] = path[0] ?? [0, 0];
  if (doing === 'stroll') return a < HALL.security ? 0 : 9;
  if (a < HALL.gates) return 0;
  let best = 8;
  let least = 15;
  t.gates.forEach((g, n) => {
    const away = Math.hypot(g.a - a, g.b - b);
    if (away < least) [best, least] = [n + 1, away];
  });
  return best;
}

export function* peopleOf(host: WorldHost, t: Terminal): Building<Crowd> {
  const at = { x: t.x, y: FLOOR_Y, z: t.z };
  const benches = benchesOf(t);
  return yield* createCrowd(
    host,
    `airport-people-${t.id}`,
    at,
    layOut(at, turnOf(t)),
    [...passengersOf(t).roles, ...(t.id === 't2' ? ON_THE_ROOF : [])],
    (role) => (ON_THE_ROOF.includes(role) ? ROOF_PIECE : pieceOf(t, role)),
    (x, z) => {
      const [a, b] = [localA(t, x, z), localB(t, x, z)];
      if (t.id === 't2' && b < -HALL.half - 3) return FLOOR_Y + TERRACE_UP;
      const sits = benches.some((s) => a > s.a0 && a < s.a1 && b > s.b0 && b < s.b1);
      return FLOOR_Y - (sits ? SINK_M : 0);
    },
    'airport',
  );
}
