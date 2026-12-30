/**
 * The line people keep to on the walks of the bridge, one either side of the road. Along the span it
 * lies in the middle of the walk. At a tower it swings out round the leg, which leaves no more than
 * two metres, and in again. Everything on it is counted in metres along that line and in metres to
 * the right of it, for whoever goes north.
 */

import { DECK, GLASSES, LEG, SPAN, on, onBridge, railingAt } from './bridge-plan.js';

export type Side = -1 | 1;

export interface PathAt {
  x: number;
  y: number;
  z: number;
  /** For somebody going north. */
  headingRad: number;
}
export interface PathSpot {
  p: number;
  n: number;
}

export interface PathLine {
  /** `1` is the walk on the side of the city, `-1` that of the ocean. */
  readonly side: Side;
  readonly lengthM: number;
  at(p: number, n: number, out: PathAt): PathAt;
  /** How far to the left and the right there is room for the middle of somebody. */
  leftAt(p: number): number;
  rightAt(p: number): number;
  /** How sharply it bends here: metres for a radius. */
  bendAt(p: number): number;
  /** Where there is only room for one, from the south. */
  readonly necks: readonly (readonly [from: number, to: number])[];
  /** Where the line passes `s`, see `bridge-plan.ts`. */
  pAt(s: number): number;
  /** `null` for a place that is not on this walk. */
  find(x: number, z: number, out: PathSpot): PathSpot | null;
}

/** Between the two ends of the walk that are not somebody's front door. */
export const PATH_S = Object.freeze({ from: -604, to: 1650 });
const WALK_UP_M = 0.16;
const MIDDLE = 11.6;
const HALF_M = 1.05;
/** From the middle of a bicycle to anything made of steel. */
const CLEAR_M = 0.325;
/** So far either side of a tower the walk winds round its leg. */
const NECK_M = 13.5;
const STEP_M = 0.25;
/** From the open walk into the gap beside a leg: metres from the tower, and off the road's middle. */
const ROUND: readonly (readonly [fromTower: number, off: number])[] = Object.freeze([
  [16, MIDDLE],
  [12.6, 11.62],
  [10.1, 12],
  [8.4, 13.5],
  [7.6, 15.5],
  [6.5, 17.45],
  [4.9, 18.1],
  [2, 18.1],
]);
/** The telescopes stand in the way of whoever keeps to the middle. */
const BESIDE_GLASS = 17.78;

export function createPathLine(side: Side): PathLine {
  const rough: [s: number, off: number][] = [[PATH_S.from, MIDDLE]];
  for (const tower of [SPAN.south, SPAN.north]) {
    const hasGlass = GLASSES.some((one) => one.off * side > 0 && Math.abs(one.s - tower) < 8);
    const out = ROUND.map(([away, off]) => [away, hasGlass && off > 18 ? BESIDE_GLASS : off] as const); // prettier-ignore
    for (const [away, off] of out) rough.push([tower - away, off]);
    for (const [away, off] of [...out].reverse()) rough.push([tower + away, off]);
  }
  rough.push([PATH_S.to, MIDDLE]);
  const fine = rounded(rounded(rounded(rough)));

  const xs: number[] = [];
  const ys: number[] = [];
  const zs: number[] = [];
  const ss: number[] = [];
  const offs: number[] = [];
  let [lx, , lz] = on(PATH_S.from, side * MIDDLE);
  let owed = 0;
  for (let i = 0; i + 1 < fine.length; i += 1) {
    const [a, b] = [fine[i], fine[i + 1]];
    if (a === undefined || b === undefined) break;
    const parts = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05));
    for (let k = 0; k < parts; k += 1) {
      const s = a[0] + ((b[0] - a[0]) * k) / parts;
      const off = a[1] + ((b[1] - a[1]) * k) / parts;
      const [x, y, z] = on(s, side * off, WALK_UP_M);
      owed -= Math.hypot(x - lx, z - lz);
      [lx, lz] = [x, z];
      if (owed > 0) continue;
      owed += STEP_M;
      xs.push(x);
      ys.push(y);
      zs.push(z);
      ss.push(s);
      offs.push(off);
    }
  }
  const count = xs.length;
  const headings = new Float64Array(count);
  const bends = new Float32Array(count).fill(1e4);
  const lefts = new Float32Array(count);
  const rights = new Float32Array(count);
  const of = (list: ArrayLike<number>, i: number): number =>
    list[Math.min(count - 1, Math.max(0, i))] ?? 0;
  for (let i = 0; i < count; i += 1) {
    headings[i] = Math.atan2(of(xs, i + 1) - of(xs, i - 1), of(zs, i + 1) - of(zs, i - 1));
  }
  /** Away from the legs and the telescopes there is nothing on the walk, and nothing to measure. */
  const isBare = (s: number): boolean =>
    [SPAN.south, SPAN.north].every((tower) => Math.abs(s - tower) > 20) &&
    GLASSES.every((glass) => Math.abs(s - glass.s) > 5);
  const reach = (i: number, way: 1 | -1): number => {
    if (isBare(of(ss, i))) return HALF_M;
    const heading = of(headings, i);
    const isFree = (n: number): boolean =>
      roomAt(of(xs, i) - Math.cos(heading) * n * way, of(zs, i) + Math.sin(heading) * n * way, side) > CLEAR_M; // prettier-ignore
    let n = 0;
    while (n < HALF_M && isFree(n + 0.02)) n += 0.02;
    return n;
  };
  const reaches = ([-1, 1] as const).map((way) => Array.from(xs, (_, i) => reach(i, way)));
  for (let i = 0; i < count; i += 1) {
    // The narrowest of a metre and a half, for a bicycle is long and a corner is sharp.
    const least = (list: readonly number[] = []): number =>
      Math.min(...list.slice(Math.max(0, i - 3), i + 4));
    lefts[i] = -least(reaches[0]);
    rights[i] = least(reaches[1]);
  }
  for (let i = 4; i + 4 < count; i += 1) {
    const by = Math.abs(turnTo(of(headings, i - 4), of(headings, i + 4)));
    bends[i] = by < 1e-3 ? 1e4 : (8 * STEP_M) / by;
  }

  const between = (list: ArrayLike<number>, p: number): number => {
    const k = Math.min(count - 1.001, Math.max(0, p / STEP_M));
    const i = Math.floor(k);
    return of(list, i) + (of(list, i + 1) - of(list, i)) * (k - i);
  };
  const pAt = (s: number): number => {
    let [low, high] = [0, count - 1];
    while (high - low > 1) {
      const mid = (low + high) >> 1;
      if (of(ss, mid) <= s) low = mid;
      else high = mid;
    }
    return low * STEP_M;
  };

  const necks = [SPAN.south, SPAN.north].map((s) => [pAt(s - NECK_M), pAt(s + NECK_M)] as const);

  return {
    side,
    lengthM: (count - 1) * STEP_M,
    at(p, n, out): PathAt {
      const i = Math.min(count - 2, Math.max(0, Math.floor(p / STEP_M)));
      const from = of(headings, i);
      const heading = from + turnTo(from, of(headings, i + 1)) * Math.min(1, p / STEP_M - i);
      // The right of somebody whose forward is (sin, cos).
      out.x = between(xs, p) - Math.cos(heading) * n;
      out.y = between(ys, p);
      out.z = between(zs, p) + Math.sin(heading) * n;
      out.headingRad = heading;
      return out;
    },
    leftAt: (p) => between(lefts, p),
    rightAt: (p) => between(rights, p),
    bendAt: (p) => of(bends, Math.round(p / STEP_M)),
    necks,
    pAt,
    find(x, z, out): PathSpot | null {
      const at = onBridge(x, z);
      if (at === null || at.off * side < 9.5 || at.off * side > 20) return null;
      const middle = Math.round(pAt(at.s) / STEP_M);
      let best = Infinity;
      let found = 0;
      for (let i = Math.max(0, middle - 28); i <= Math.min(count - 1, middle + 28); i += 1) {
        const away = Math.hypot(of(xs, i) - x, of(zs, i) - z);
        if (away >= best) continue;
        best = away;
        found = i;
      }
      if (best > 6) return null;
      const heading = of(headings, found);
      const [dx, dz] = [x - of(xs, found), z - of(zs, found)];
      out.p = found * STEP_M + dx * Math.sin(heading) + dz * Math.cos(heading);
      out.n = -dx * Math.cos(heading) + dz * Math.sin(heading);
      return out;
    },
  };
}

/** From a place on a walk to the nearest railing, leg or telescope. */
function roomAt(x: number, z: number, side: Side): number {
  const at = onBridge(x, z);
  if (at === null) return 0;
  const off = at.off * side;
  let room = Math.min(railingAt(at.s) - off, off - DECK.road - 0.28);
  for (const tower of [SPAN.south, SPAN.north]) {
    const along = Math.max(0, Math.abs(at.s - tower) - LEG.halfAlong);
    const beside = Math.max(0, off - LEG.to, LEG.from - off);
    room = Math.min(room, Math.hypot(along, beside));
  }
  for (const glass of GLASSES) {
    if (glass.off * side > 0) room = Math.min(room, Math.hypot(at.s - glass.s, off - glass.off * side) - 0.2); // prettier-ignore
  }
  return room;
}

/** Cuts every corner at a quarter of the way. */
function rounded(line: readonly [number, number][]): [number, number][] {
  const first = line[0];
  const last = line.at(-1);
  if (first === undefined || last === undefined) return [];
  const out: [number, number][] = [first];
  for (let i = 0; i + 1 < line.length; i += 1) {
    const [a, b] = [line[i], line[i + 1]];
    if (a === undefined || b === undefined) break;
    // Never more than a metre and a half of a long one.
    const cut = Math.min(0.25, 1.5 / Math.max(0.01, Math.hypot(b[0] - a[0], b[1] - a[1])));
    if (i > 0) out.push([a[0] + (b[0] - a[0]) * cut, a[1] + (b[1] - a[1]) * cut]);
    if (i + 2 < line.length) out.push([b[0] + (a[0] - b[0]) * cut, b[1] + (a[1] - b[1]) * cut]);
  }
  out.push(last);
  return out;
}

/** The shorter way from one heading to another. */
export function turnTo(from: number, to: number): number {
  const by = (to - from) % (Math.PI * 2);
  if (by > Math.PI) return by - Math.PI * 2;
  return by < -Math.PI ? by + Math.PI * 2 : by;
}
