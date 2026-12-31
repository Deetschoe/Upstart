/**
 * What is under the freeways, in numbers: fenced lots between the streets and the columns, most of
 * them full of parked cars, some of a road builder's things, one of a skate park. `scripts/freeway/lay.mjs`
 * finds them, `./under.ts` draws them, and what stands in one is run into where it is drawn.
 */

import { blockerOf, type Solid } from '../crossing/solids.js';
import type { VehicleKind } from '../traffic/vehicles.js';
import { LOTS_LAID } from './lots-laid.js';
import { ROADS, columnHalfM, placeOn, roadOf, type Road, type Station } from './plan.js';

export const STALL = Object.freeze({ wideM: 2.7, longM: 5.2 });
/** Between two rows that face each other. */
const AISLE_M = 5.8;
/** Narrower than this a car cannot turn into a stall. */
const ROW_M = STALL.longM + 5;
export const FENCE = Object.freeze({ highM: 2.1, bayM: 3 });
export const GATE_HALF_M = 3.5;
/** The tarmac lies so high over the ground, metres. */
export const TAR_UP_M = 0.05;

export type LotKind = 'cars' | 'robots' | 'yard' | 'works' | 'skate' | 'dogs';

export interface Gate {
  /** 0 left, 1 right, 2 where the lot begins, 3 where it ends. */
  readonly side: number;
  /** Along that side: along the road, or across it. */
  readonly at: number;
}

/** A place in a lot: metres along its road and to the right of it. */
export interface Place {
  readonly s: number;
  readonly u: number;
}

export interface Stall extends Place {
  /** Which side its nose is on. */
  readonly side: 1 | -1;
}

/** A box that stands in a lot, turned with the road. */
export interface Thing extends Place {
  readonly what: 'box' | 'rail' | 'loo' | 'ramp' | 'ledge' | 'booth' | 'sand' | 'bench' | 'pallets';
  readonly halfS: number;
  readonly halfU: number;
  readonly highM: number;
  readonly ink: number;
}

export interface Bay {
  readonly from: Place;
  readonly to: Place;
}

export interface Lot {
  readonly road: Road;
  readonly n: number;
  readonly kind: LotKind;
  readonly from: number;
  readonly to: number;
  readonly lo: number;
  readonly hi: number;
  readonly gate: Gate | null;
  readonly stalls: readonly Stall[];
  readonly things: readonly Thing[];
  readonly fence: readonly Bay[];
  /** One looks over it where there is something to see. */
  readonly fenceM: number;
  /** Of the ground there. */
  groundAt(s: number, u: number): number;
}

/** A number between 0 and 1 that is always the same for the same place. */
export function chance(a: number, b: number): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

const read = (rows: string): number[][] => {
  let last: readonly number[] = [];
  return rows.split(';').map((row) => {
    const now = row.split(' ').map((step, i) => (last[i] ?? 0) + Number(step));
    last = now;
    return now;
  });
};

/** The real ones: SoMa West Skatepark and the dog park beside it. */
const SKATE = Object.freeze({ x: -215, z: 930 });
/** Where the cars without a driver sleep, two streets from the pin board. */
const ROBOTS = Object.freeze({ x: 1500, z: 300 });

type Bare = Omit<Lot, 'kind' | 'stalls' | 'things' | 'fence' | 'fenceM'>;

function bareOf({ road: name, at, heights }: (typeof LOTS_LAID)[number], n: number): Bare {
  const road = roadOf(name);
  if (road === null) throw new Error(`no road called ${name}`);
  const [from = 0, to = 0, lo = 0, hi = 0, side = -1, along = 0] = at.split(' ').map((dm) => Number(dm) / 10); // prettier-ignore
  const rows = read(heights);
  const wide = (rows[0]?.length ?? 1) - 1;
  const long = rows.length - 1;
  return {
    road,
    n,
    from,
    to,
    lo,
    hi,
    gate: side < 0 ? null : { side: Math.round(side * 10), at: along },
    groundAt(s, u): number {
      const a = Math.min(1, Math.max(0, (s - from) / (to - from))) * long;
      const b = Math.min(1, Math.max(0, (u - lo) / (hi - lo))) * wide;
      const [i, k] = [Math.min(long - 1, Math.floor(a)), Math.min(wide - 1, Math.floor(b))];
      const mix = (row: readonly number[] | undefined): number => (row?.[k] ?? 0) + ((row?.[k + 1] ?? 0) - (row?.[k] ?? 0)) * (b - k); // prettier-ignore
      return (mix(rows[i]) + (mix(rows[i + 1]) - mix(rows[i])) * (a - i)) / 100;
    },
  };
}

const columns = ROADS.flatMap((road) =>
  road.bents.flatMap(({ s, columns: all }) => {
    const half = columnHalfM(placeOn(road, s));
    return all.map(({ x, z }) => ({ x, z, half }));
  }),
);

/** Where a place in a lot is in the world. */
export function groundOf(
  lot: Pick<Lot, 'road' | 'groundAt'>,
  { s, u }: Place,
): { x: number; y: number; z: number; way: Station } {
  // prettier-ignore
  const way = placeOn(lot.road, s);
  return { x: way.x - way.hz * u, y: lot.groundAt(s, u), z: way.z + way.hx * u, way };
}

/** Whether a rectangle in a lot has none of the columns in it. */
export function isClear(lot: Bare, { s, u }: Place, halfS: number, halfU: number): boolean {
  const { x, z, way } = groundOf(lot, { s, u });
  return columns.every((column) => {
    const [dx, dz] = [column.x - x, column.z - z];
    if (Math.abs(dx) > 14 || Math.abs(dz) > 14) return true;
    const along = Math.abs(dx * way.hx + dz * way.hz);
    const across = Math.abs(dz * way.hx - dx * way.hz);
    return along > halfS + column.half + 0.15 || across > halfU + column.half + 0.15;
  });
}

/** Whether something there would stand in the way in. */
function isInGate(
  { gate, from, to, lo, hi }: Bare,
  { s, u }: Place,
  halfS: number,
  halfU: number,
): boolean {
  // prettier-ignore
  if (gate === null) return false;
  const deepM = 6.5;
  if (gate.side < 2) {
    const off = gate.side === 0 ? u - lo : hi - u;
    return Math.abs(s - gate.at) < GATE_HALF_M + halfS && off < deepM + halfU;
  }
  const off = gate.side === 2 ? s - from : to - s;
  return Math.abs(u - gate.at) < GATE_HALF_M + halfU && off < deepM + halfS;
}

function stallsIn(lot: Bare): Stall[] {
  const wide = lot.hi - lot.lo;
  if (wide < ROW_M) return [];
  const both = wide >= STALL.longM * 2 + AISLE_M;
  const sides: readonly (1 | -1)[] = both ? [-1, 1] : lot.gate?.side === 1 ? [-1] : [1];
  const stalls: Stall[] = [];
  const count = Math.floor((lot.to - lot.from - 1.6) / STALL.wideM);
  const first = (lot.from + lot.to - count * STALL.wideM) / 2;
  for (const side of sides) {
    const u = side < 0 ? lot.lo + STALL.longM / 2 + 0.3 : lot.hi - STALL.longM / 2 - 0.3;
    for (let n = 0; n < count; n += 1) {
      const at = { s: first + (n + 0.5) * STALL.wideM, u, side };
      if (isInGate(lot, at, STALL.wideM / 2, STALL.longM / 2)) continue;
      if (isClear(lot, at, STALL.wideM / 2 - 0.2, STALL.longM / 2)) stalls.push(at);
    }
  }
  return stalls;
}

const CRATES = [0xa6452f, 0x2f6c8f, 0x3f7a55, 0xc98a2b, 0x7d8a90] as const;

function thingsIn(lot: Bare, kind: LotKind): Thing[] {
  const things: Thing[] = [];
  const { from, to, lo, hi, n } = lot;
  const middle = (lo + hi) / 2;
  const put = (thing: Thing): void => {
    const { halfS, halfU, s, u } = thing;
    if (s - halfS < from + 0.4 || s + halfS > to - 0.4 || u - halfU < lo + 0.3 || u + halfU > hi - 0.3) return; // prettier-ignore
    if (isInGate(lot, thing, halfS, halfU) || !isClear(lot, thing, halfS, halfU)) return;
    if (things.some((other) => Math.abs(other.s - s) < other.halfS + halfS + 0.3 && Math.abs(other.u - u) < other.halfU + halfU + 0.3)) return; // prettier-ignore
    things.push(thing);
  };
  /** Along the side that is away from the gate. */
  const back = lot.gate?.side === 1 ? -1 : 1;
  const edge = (inM: number): number => (back > 0 ? hi - inM : lo + inM);
  if (kind === 'yard') {
    for (let s = from + 4; s < to - 3; s += 3.4) {
      const roll = chance(s, n);
      const ink = CRATES[Math.floor(chance(n, s) * CRATES.length)] ?? CRATES[0];
      if (roll < 0.42) put({ what: 'box', s: s + 0.3, u: edge(1.7), halfS: 3.05, halfU: 1.22, highM: 2.59, ink }); // prettier-ignore
      else if (roll < 0.6) put({ what: 'pallets', s, u: edge(1.1), halfS: 0.6, halfU: 0.6, highM: 0.5 + roll, ink: 0xb08a5a }); // prettier-ignore
      else if (roll < 0.8) put({ what: 'rail', s, u: edge(0.9), halfS: 1.5, halfU: 0.31, highM: 0.82, ink: 0xb9b4a7 }); // prettier-ignore
    }
    put({ what: 'loo', s: from + 1.6, u: edge(1.2), halfS: 0.58, halfU: 0.58, highM: 2.3, ink: 0x3c7fb1 }); // prettier-ignore
  }
  if (kind === 'works') {
    for (let s = from + 3; s < to - 2; s += 3.35) {
      for (const row of [0.9, 1.75, 2.6]) {
        if (chance(s, row + n) > 0.32) put({ what: 'rail', s, u: edge(row), halfS: 1.5, halfU: 0.31, highM: 0.82, ink: 0xb9b4a7 }); // prettier-ignore
      }
    }
    put({ what: 'sand', s: (from + to) / 2 + 2, u: middle, halfS: 2, halfU: 2, highM: 1.5, ink: 0xc7ad7d }); // prettier-ignore
  }
  if (kind === 'skate') {
    put({ what: 'ramp', s: from + 2.2, u: middle, halfS: 1.7, halfU: Math.min(5, (hi - lo) / 2 - 1.2), highM: 1.5, ink: 1 }); // prettier-ignore
    put({ what: 'ramp', s: to - 2.2, u: middle, halfS: 1.7, halfU: Math.min(5, (hi - lo) / 2 - 1.2), highM: 1.2, ink: -1 }); // prettier-ignore
    for (let s = from + 9; s < to - 8; s += 6.5) {
      const u = lo + 2.4 + chance(s, 3) * (hi - lo - 4.8);
      put({ what: 'ledge', s, u, halfS: 1.5, halfU: 0.45, highM: chance(s, 4) < 0.5 ? 0.45 : 0.3, ink: 0xb9b4a7 }); // prettier-ignore
    }
  }
  if (kind === 'dogs') {
    for (let s = from + 6; s < to - 5; s += 7) put({ what: 'bench', s, u: edge(0.9), halfS: 0.9, halfU: 0.28, highM: 0.46, ink: 0x9a6b43 }); // prettier-ignore
  }
  if (kind === 'cars' && hi - lo > 15 && to - from > 40 && lot.gate !== null) {
    const { side, at } = lot.gate;
    // Beside the way in, where one pays.
    const s = side === 2 ? from + 7.4 : side === 3 ? to - 7.4 : at + GATE_HALF_M + 1.4;
    const u = side === 0 ? lo + 7.3 : side === 1 ? hi - 7.3 : at;
    put({ what: 'booth', s, u, halfS: 0.9, halfU: 0.9, highM: 2.5, ink: 0xe9e3d2 });
  }
  return things;
}

/** Three sides or four, but none where the next lot goes on, and none across the way in. */
function fenceOf(lot: Bare, all: readonly Bare[]): Bay[] {
  const { from, to, lo, hi, gate } = lot;
  const bays: Bay[] = [];
  const line = (side: number, start: number, end: number, at: (m: number) => Place): void => {
    const parts: (readonly [number, number])[] =
      gate?.side === side ? [[start, gate.at - GATE_HALF_M], [gate.at + GATE_HALF_M, end]] : [[start, end]]; // prettier-ignore
    for (const [a, b] of parts) {
      if (b - a < 0.8) continue;
      const count = Math.max(1, Math.round((b - a) / FENCE.bayM));
      for (let n = 0; n < count; n += 1) bays.push({ from: at(a + ((b - a) * n) / count), to: at(a + ((b - a) * (n + 1)) / count) }); // prettier-ignore
    }
  };
  const goesOn = (at: number): boolean =>
    all.some(
      (other) =>
        other !== lot &&
        other.road === lot.road &&
        Math.min(Math.abs(other.from - at), Math.abs(other.to - at)) < 3.2 &&
        other.lo < hi - 2 &&
        other.hi > lo + 2,
    );
  line(0, from, to, (s) => ({ s, u: lo }));
  line(1, from, to, (s) => ({ s, u: hi }));
  if (!goesOn(from)) line(2, lo, hi, (u) => ({ s: from, u }));
  if (!goesOn(to)) line(3, lo, hi, (u) => ({ s: to, u }));
  return bays;
}

function layOut(): Lot[] {
  const all = LOTS_LAID.map(bareOf);
  const nearest = (
    to: { x: number; z: number },
    least: number,
    but: readonly Bare[] = [],
  ): Bare | undefined =>
    // prettier-ignore
    all
      .filter((lot) => !but.includes(lot) && lot.hi - lot.lo >= least && lot.to - lot.from > 24)
      .map((lot) => {
        const { x, z } = groundOf(lot, { s: (lot.from + lot.to) / 2, u: (lot.lo + lot.hi) / 2 });
        return [Math.hypot(x - to.x, z - to.z), lot] as const;
      })
      .sort(([a], [b]) => a - b)[0]?.[1];
  const skate = nearest(SKATE, 9);
  const dogs = nearest(SKATE, 7.5, skate === undefined ? [] : [skate]);
  const robots = nearest(ROBOTS, 15);
  return all.map((lot, n) => {
    const stalls = stallsIn(lot);
    const kind: LotKind =
      lot === skate ? 'skate'
      : lot === dogs ? 'dogs'
      : lot === robots ? 'robots'
      : stalls.length >= 4 ? 'cars'
      : n % 2 === 0 ? 'yard'
      : 'works'; // prettier-ignore
    const isPark = kind === 'cars' || kind === 'robots';
    const things = thingsIn(lot, kind);
    const isFree = ({ s, u }: Stall): boolean =>
      things.every((thing) => Math.abs(thing.s - s) > thing.halfS + 1.4 || Math.abs(thing.u - u) > thing.halfU + 2.7); // prettier-ignore
    return { ...lot, kind, stalls: isPark ? stalls.filter(isFree) : [], things, fence: fenceOf(lot, all), fenceM: kind === 'skate' || kind === 'dogs' ? 1.15 : FENCE.highM }; // prettier-ignore
  });
}

let laid: readonly Lot[] | null = null;
/** All of them, worked out when somebody first comes near. */
export const lots = (): readonly Lot[] => (laid ??= layOut());

interface Ground {
  readonly x: number;
  readonly z: number;
  /** No part of it is further than this from there, along either axis. */
  readonly reachM: number;
  readonly lo: number;
  readonly hi: number;
  readonly steps: readonly Pick<Station, 'x' | 'z' | 'hx' | 'hz'>[];
}
let grounds: readonly Ground[] | null = null;
/** Every tree and lamp of the city asks, so where the lots lie is worked out only once. */
const groundsOf = (all: readonly Lot[]): Ground[] =>
  all.map(({ road, from, to, lo, hi }) => {
    const { x, z } = placeOn(road, (from + to) / 2);
    const steps: Station[] = [];
    for (let s = from; s <= to; s += 2) steps.push(placeOn(road, s));
    return { x, z, reachM: (to - from) / 2 + 14, lo, hi, steps };
  });

/** Whether something that stands on the ground is in one of them, and in the way there. */
export function isInLot(x: number, z: number, aroundM = 0.6): boolean {
  grounds ??= groundsOf(lots());
  return grounds.some((lot) => {
    if (Math.abs(lot.x - x) > lot.reachM || Math.abs(lot.z - z) > lot.reachM) return false;
    return lot.steps.some((mid) => {
      const along = (x - mid.x) * mid.hx + (z - mid.z) * mid.hz;
      const u = (z - mid.z) * mid.hx - (x - mid.x) * mid.hz;
      return Math.abs(along) <= 1 + aroundM && u > lot.lo - aroundM && u < lot.hi + aroundM;
    });
  });
}

export interface Parked {
  readonly kind: VehicleKind;
  readonly look: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly headingRad: number;
  readonly pitchRad: number;
}

/** Who has parked there. A third of the stalls is free, or one could not leave anything there. */
export function parkedIn(all: readonly Lot[]): Parked[] {
  const parked: Parked[] = [];
  for (const lot of all) {
    lot.stalls.forEach((stall, i) => {
      const roll = chance(lot.n + 0.5, i + 1.3);
      const isRobots = lot.kind === 'robots';
      if (roll > (isRobots ? 0.9 : 0.68)) return;
      const kind: VehicleKind = isRobots ? 'waymore' : roll < 0.3 ? 'sedan' : roll < 0.48 ? 'hatch' : roll < 0.6 ? 'pickup' : 'van'; // prettier-ignore
      // Nobody parks as straight as the lines are.
      const at = groundOf(lot, { s: stall.s + (chance(i, 7) - 0.5) * 0.24, u: stall.u + (chance(i, 9) - 0.5) * 0.3 }); // prettier-ignore
      const nose = chance(i, lot.n) < 0.72 ? stall.side : -stall.side;
      const rise = lot.groundAt(stall.s, stall.u + 1.4) - lot.groundAt(stall.s, stall.u - 1.4);
      const { hx, hz } = at.way;
      const askew = isRobots ? 0 : (chance(i, 5) - 0.5) * 0.07;
      parked.push({
        kind,
        look: lot.n * 100 + i + 1,
        x: at.x,
        y: at.y + TAR_UP_M,
        z: at.z,
        headingRad: Math.atan2(-hz * nose, hx * nose) + askew,
        pitchRad: -Math.atan2(rise * nose, 2.8),
      });
    });
  }
  return parked;
}

/** Of a fence, thicker than it is drawn. */
const WIRE_M = 0.14;
/** The fence, and what stands behind it. */
export function solidsOf(all: readonly Lot[]): Solid[] {
  const solids: Solid[] = [];
  for (const lot of all) {
    const corner = (s: number, u: number): readonly [number, number] => {
      const { x, z } = groundOf(lot, { s, u });
      return [x, z];
    };
    for (const { from: a, to: b } of lot.fence) {
      const isAlong = a.u === b.u;
      const [ds, du] = isAlong ? [0, WIRE_M] : [WIRE_M, 0];
      const low = Math.min(lot.groundAt(a.s, a.u), lot.groundAt(b.s, b.u));
      const top = low + lot.fenceM + 0.2;
      const ring = [corner(a.s - ds, a.u - du), corner(b.s - ds, b.u - du), corner(b.s + ds, b.u + du), corner(a.s + ds, a.u + du)]; // prettier-ignore
      solids.push({ blocker: blockerOf(ring, top), bottomY: low - 2, clearY: top });
    }
    for (const { s, u, halfS, halfU, highM } of lot.things) {
      const top = lot.groundAt(s, u) + highM;
      const ring = [corner(s - halfS, u - halfU), corner(s + halfS, u - halfU), corner(s + halfS, u + halfU), corner(s - halfS, u + halfU)]; // prettier-ignore
      solids.push({ blocker: blockerOf(ring, top), bottomY: top - highM - 2, clearY: top });
    }
  }
  return solids;
}
