/**
 * Whoever has just landed, by the minute on the clock and nothing else: down the bridge, along the
 * pier, round the belt for a bag, and out to the kerb with it. The crew comes off last, in a line.
 */

import { SERVICES, servicesFrom, type Service } from './flights.js';
import { BELT_ROUND, BELTS, CREW_DOOR } from './hall-plan.js';
import { turnAt } from './movements.js';
import { atGate, HALL, type Gate, type Terminal } from './terminals.js';

export type Point = readonly [a: number, b: number];

export interface Arrival {
  readonly service: Service;
  readonly gate: Gate;
  /** Which of the two belts, or `null` where nobody has more than they carry. */
  readonly belt: 0 | 1;
  /** Minutes since the plane stood still. */
  readonly sinceMin: number;
}

/** Somebody at one moment, in the plan of the terminal. */
export interface Walker {
  readonly a: number;
  readonly b: number;
  /** In the plan: 0 to the right, a quarter turn into the building. */
  readonly facing: number;
  readonly walkedM: number | null;
  readonly hasCase: boolean;
  readonly isLifting: boolean;
}

export interface BeltBag {
  readonly a: number;
  readonly b: number;
  readonly up: number;
  readonly facing: number;
  readonly hue: number;
}

const DAY = 1440;
/** From the first one off a plane to the last one out of the doors. */
export const LANDED_MIN = 14;
export const OFF_PLANE = 10;
export const CREW = 4;
const FIRST_OFF_MIN = 0.9;
const APART_MIN = 0.09;
const CREW_OFF_MIN = 2.3;
/** The next crew goes out to the plane as long as this before it leaves. */
const CREW_ON_MIN = 33;
const MPS = 1.3;
const M_PER_MIN = MPS * 60;
const FIRST_BAG_MIN = 6;
const BAG_APART_MIN = 0.24;
const BELT_M_PER_MIN = 27;
const LIFT_MIN = 0.05;

// --- Which belt ------------------------------------------------------------------------------------

const landingKey = (service: Service, atMin: number): string =>
  `${service.code} ${String(Math.round((((atMin % DAY) + DAY) % DAY) * 4) % (DAY * 4))}`;

/** The day gone through once, each plane given a belt that the one before has done with. */
const BELT_OF: ReadonlyMap<string, 0 | 1> = (() => {
  const out = new Map<string, 0 | 1>();
  const byTerminal = new Map<string, { service: Service; atMin: number }[]>();
  for (const service of SERVICES) {
    // While one is being pushed back the minutes are counted from another clock.
    const from = [0, 6].find((minute) => turnAt(service, minute, false).stage !== 'out') ?? 0;
    const sinceMin = turnAt(service, from, false).sinceMin - from;
    const list = byTerminal.get(service.terminal) ?? [];
    byTerminal.set(service.terminal, list);
    const first = (((-sinceMin % service.everyMin) + service.everyMin) % service.everyMin);
    for (let atMin = first; atMin < DAY; atMin += service.everyMin) list.push({ service, atMin });
  }
  for (const list of byTerminal.values()) {
    const free: [number, number] = [-Infinity, -Infinity];
    for (const { service, atMin } of list.sort((p, q) => p.atMin - q.atMin)) {
      const belt = free[0] <= free[1] ? 0 : 1;
      if (free[belt] > atMin) continue;
      free[belt] = atMin + LANDED_MIN;
      out.set(landingKey(service, atMin), belt);
    }
  }
  return out;
})(); // prettier-ignore

/** Everybody who has come off a plane here and is still in the building. At most one to a belt. */
export function arrivalsAt(t: Terminal, minute: number): readonly Arrival[] {
  const out: Arrival[] = [];
  for (const service of servicesFrom(t.id)) {
    const { stage, sinceMin } = turnAt(service, minute, false);
    if (stage !== 'stand' || sinceMin > LANDED_MIN) continue;
    const gate = t.gates.find(({ id }) => id === service.gate);
    const belt = BELT_OF.get(landingKey(service, minute - sinceMin));
    if (gate !== undefined && belt !== undefined) out.push({ service, gate, belt, sinceMin });
  }
  return out;
}

// --- Where they walk ---------------------------------------------------------------------------------

interface Route {
  readonly points: readonly Point[];
  /** How far along each corner is. */
  readonly at: readonly number[];
  readonly long: number;
}

function route(points: readonly Point[]): Route {
  const at = [0];
  points.forEach((p, n) => {
    const last = points[n - 1];
    if (last !== undefined) at.push((at.at(-1) ?? 0) + Math.hypot(p[0] - last[0], p[1] - last[1]));
  });
  return { points, at, long: at.at(-1) ?? 0 };
}

function pointAt({ points, at, long }: Route, m: number): Point {
  const far = Math.min(long, Math.max(0, m));
  let n = 1;
  while (n < points.length - 1 && (at[n] ?? 0) < far) n += 1;
  const [p, q] = [points[n - 1] ?? [0, 0], points[n] ?? points[n - 1] ?? [0, 0]];
  const from = at[n - 1] ?? 0;
  const share = (far - from) / Math.max(0.001, (at[n] ?? from) - from);
  return [p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share];
}

const ROUND_M = 0.95;

/** So far along, corners cut a little, and `aside` metres to the right of the middle. */
function along(way: Route, m: number, aside: number): { a: number; b: number; facing: number } {
  const [p, q] = [pointAt(way, m - ROUND_M), pointAt(way, m + ROUND_M)];
  const [da, db] = [q[0] - p[0], q[1] - p[1]];
  const long = Math.max(0.001, Math.hypot(da, db));
  return {
    a: (p[0] + q[0]) / 2 - (db / long) * aside,
    b: (p[1] + q[1]) / 2 + (da / long) * aside,
    facing: Math.atan2(da, db),
  };
}

const PIER_A = 68.8;

/** From the door of the plane to the way out of the lounge, or the other way about. */
function offPlane(t: Terminal, g: Gate): readonly Point[] {
  const start: Point[] = [atGate(g, 14.4, 0), atGate(g, -9.4, 0)];
  const end = start[1] ?? [0, 0];
  if (t.international) {
    const side = Math.sign(g.b);
    return [...start, [74, end[1]], [74, side * 36], [PIER_A, side * 31]];
  }
  if (Math.abs(g.b) < 30) return [...start, [end[0], 0], [PIER_A, 0]];
  const middle = Math.sign(g.b) * 67;
  return [...start, [g.a, middle], [PIER_A, middle]];
}

/** Past the end of the last bench and out through the doors. */
const TO_KERB: readonly Point[] = [
  [38, 25], [20, 25.2], [6.4, 25], [4.6, 12], [2, 1.2], [-4.4, 1.2], [-5.2, 20],
]; // prettier-ignore
const LANE_A = 54.4;

/** Where the n-th of them stands to watch the belt. The first ones get the far end. */
export function belowBelt(belt: 0 | 1, n: number): Point {
  const { a, b } = BELTS[belt];
  const out = BELT_ROUND.outer + 0.75;
  return n < 7 ? [a - 5 + n * 1.5, b - out] : [a + 1 + (n - 7) * 1.5, b + out];
}

function toBelt(belt: 0 | 1, n: number): readonly Point[] {
  const spot = belowBelt(belt, n);
  const out = [
    [49, 25],
    [49, 35],
  ] as const;
  if (n >= 7) return [...out, [LANE_A, 40], [LANE_A, spot[1]], spot];
  return belt === 0 ? [...out, spot] : [...out, [LANE_A, 40], [LANE_A, spot[1] - 3], spot];
}

interface Ways {
  readonly off: Route;
  readonly crew: Route;
}
const routes = new Map<string, Ways>();
const backs = new Map<string, Route>();

function waysOf(t: Terminal, g: Gate, belt: 0 | 1, n: number): Ways {
  const key = `${g.id} ${String(belt)} ${String(n)}`;
  let found = routes.get(key);
  if (found === undefined) {
    const off = offPlane(t, g);
    const out: Point[] = [[PIER_A, 24], [HALL.gates, 25]];
    found = {
      off: route([...off, ...out, ...(t.hasClaim ? toBelt(belt, n) : TO_KERB)]),
      crew: route([...off, [PIER_A, CREW_DOOR.b], [CREW_DOOR.a + 0.4, CREW_DOOR.b]]),
    };
    routes.set(key, found);
  }
  return found;
} // prettier-ignore

function backOf(belt: 0 | 1, n: number): Route {
  const key = `${String(belt)} ${String(n)}`;
  let found = backs.get(key);
  if (found === undefined) {
    found = route([...[...toBelt(belt, n)].reverse(), ...TO_KERB]);
    backs.set(key, found);
  }
  return found;
}

/** Nobody walks in a line of ants, but on the bridge there is no room for anything else. */
const asideOf = (n: number, walkedM: number, long: number): number =>
  (0.2 + ((n * 7) % 5) * 0.13) *
  Math.min(1, Math.max(0, (walkedM - 26) / 6), Math.max(0, (long - walkedM - 10) / 4));

/** The n-th passenger, or `null` while they are still in their seat and after they have gone. */
export function passengerAt(t: Terminal, one: Arrival, n: number): Walker | null {
  const { off } = waysOf(t, one.gate, one.belt, n);
  const walked = (one.sinceMin - FIRST_OFF_MIN - n * APART_MIN) * M_PER_MIN;
  if (walked < 0) return null;
  if (walked < off.long) {
    const at = along(off, walked, asideOf(n, walked, off.long));
    return { ...at, walkedM: walked, hasCase: !t.hasClaim, isLifting: false };
  }
  if (!t.hasClaim) return null;
  const { b } = BELTS[one.belt];
  const [spotA, spotB] = belowBelt(one.belt, n);
  const toRight = spotB < b;
  const has = pickedMin(one.belt, n);
  if (one.sinceMin < has + LIFT_MIN) {
    const isLifting = one.sinceMin > has - LIFT_MIN / 2;
    return { a: spotA, b: spotB, facing: toRight ? 0 : Math.PI, walkedM: null, hasCase: false, isLifting };
  }
  const back = backOf(one.belt, n);
  const gone = (one.sinceMin - has - LIFT_MIN) * M_PER_MIN;
  if (gone > back.long) return null;
  const at = along(back, gone, Math.min(1, Math.max(0, gone - 10) / 4) * (0.2 + ((n * 7) % 5) * 0.13));
  return { ...at, walkedM: gone, hasCase: true, isLifting: false };
} // prettier-ignore

/** One of the crew, close behind the one before. */
export function crewAt(t: Terminal, one: Arrival, n: number): Walker | null {
  const { crew } = waysOf(t, one.gate, one.belt, 0);
  const walked = (one.sinceMin - CREW_OFF_MIN) * M_PER_MIN - n * 1.7;
  if (walked < 0 || walked > crew.long) return null;
  return { ...along(crew, walked, 0), walkedM: walked, hasCase: true, isLifting: false };
}

/** And of the crew that goes out to a plane, from the same door. */
export function crewOut(t: Terminal, minute: number, n: number): Walker | null {
  for (const service of servicesFrom(t.id)) {
    const { stage, toGoMin } = turnAt(service, minute, false);
    if (stage !== 'stand' || toGoMin > CREW_ON_MIN || toGoMin < CREW_ON_MIN - 5) continue;
    const gate = t.gates.find(({ id }) => id === service.gate);
    if (gate === undefined) continue;
    const { crew } = waysOf(t, gate, 0, 0);
    const walked = (CREW_ON_MIN - toGoMin) * M_PER_MIN - n * 1.7;
    if (walked < 0 || walked > crew.long) continue;
    const { a, b, facing } = along(crew, crew.long - walked, -0.9 * Math.min(1, walked / 4, Math.max(0, (crew.long - walked - 26) / 6)));
    return { a, b, facing: facing + Math.PI, walkedM: walked, hasCase: true, isLifting: false };
  }
  return null;
} // prettier-ignore

// --- The belt ------------------------------------------------------------------------------------------

const { half: STRAIGHT, bend: BEND } = BELT_ROUND;
export const BELT_LONG = 4 * STRAIGHT + 2 * Math.PI * BEND;
/** Bags slide on to it here. */
const CHUTE_M = STRAIGHT;

/** So far round: along the near side to the right, about the end, and back along the far side. */
export function onBelt(belt: 0 | 1, m: number): { a: number; b: number; facing: number } {
  const { a, b } = BELTS[belt];
  const at = ((m % BELT_LONG) + BELT_LONG) % BELT_LONG;
  const arc = Math.PI * BEND;
  if (at < 2 * STRAIGHT) return { a: a - STRAIGHT + at, b: b - BEND, facing: Math.PI / 2 };
  if (at < 2 * STRAIGHT + arc) {
    const by = (at - 2 * STRAIGHT) / BEND;
    return { a: a + STRAIGHT + Math.sin(by) * BEND, b: b - Math.cos(by) * BEND, facing: Math.PI / 2 - by };
  }
  if (at < 4 * STRAIGHT + arc) {
    return { a: a + STRAIGHT - (at - 2 * STRAIGHT - arc), b: b + BEND, facing: -Math.PI / 2 };
  }
  const by = (at - 4 * STRAIGHT - arc) / BEND;
  return { a: a - STRAIGHT - Math.sin(by) * BEND, b: b + Math.cos(by) * BEND, facing: -Math.PI / 2 - by };
} // prettier-ignore

/** How far round the belt the n-th of them stands. */
function spotM(belt: 0 | 1, n: number): number {
  const [a] = belowBelt(belt, n);
  const from = BELTS[belt].a - STRAIGHT;
  return n < 7 ? a - from : 4 * STRAIGHT + Math.PI * BEND - (a - from);
}

/** Bags come out in nobody's order. */
const outMin = (n: number): number => FIRST_BAG_MIN + ((n * 7 + 3) % OFF_PLANE) * BAG_APART_MIN;

export function pickedMin(belt: 0 | 1, n: number): number {
  const round = (((spotM(belt, n) - CHUTE_M) % BELT_LONG) + BELT_LONG) % BELT_LONG;
  return outMin(n) + SLIDE_MIN + round / BELT_M_PER_MIN;
}
const SLIDE_MIN = 0.05;

export const isTurning = (one: Arrival | undefined): boolean =>
  one !== undefined && one.sinceMin > FIRST_BAG_MIN - 0.4 && one.sinceMin < LANDED_MIN - 0.6;

/** How far the belt has gone round by now. It is the bags of one plane that move it. */
export const beltM = (one: Arrival | undefined): number =>
  one === undefined
    ? 0
    : (Math.min(LANDED_MIN - 0.6, Math.max(FIRST_BAG_MIN - 0.4, one.sinceMin)) - FIRST_BAG_MIN) *
      BELT_M_PER_MIN;

/** What lies on a belt now: everybody's, and the one that nobody has ever come for. */
export function bagsOn(belt: 0 | 1, one: Arrival | undefined): readonly BeltBag[] {
  const orphan = onBelt(belt, beltM(one) + 21 + belt * 3);
  const out: BeltBag[] = [{ ...orphan, up: 0, hue: 5 + belt }];
  if (one === undefined) return out;
  for (let n = 0; n < OFF_PLANE + 2; n += 1) {
    const since = one.sinceMin - outMin(n % OFF_PLANE) - (n < OFF_PLANE ? 0 : 0.12);
    if (since < 0 || (n < OFF_PLANE && one.sinceMin > pickedMin(belt, n))) continue;
    // Two of them have missed their connection, and nobody waits for those either.
    if (n >= OFF_PLANE && one.sinceMin > LANDED_MIN - 1) continue;
    const slid = Math.min(1, since / SLIDE_MIN);
    const at = onBelt(belt, CHUTE_M + Math.max(0, since - SLIDE_MIN) * BELT_M_PER_MIN);
    const { b } = BELTS[belt];
    out.push({ ...at, b: b + (at.b - b) * slid, up: (1 - slid) * 0.55, hue: n * 3 + one.service.code.length });
  }
  return out;
} // prettier-ignore

/** Whether anybody off a plane is within `reachM` of a point, for a door that lets them through. */
export function isAnybodyBy(t: Terminal, minute: number, [a, b]: Point, reachM: number): boolean {
  return arrivalsAt(t, minute).some((one) => {
    for (let n = 0; n < OFF_PLANE + CREW; n += 1) {
      const who = n < OFF_PLANE ? passengerAt(t, one, n) : crewAt(t, one, n - OFF_PLANE);
      if (who !== null && Math.hypot(who.a - a, who.b - b) < reachM) return true;
    }
    return false;
  });
}
