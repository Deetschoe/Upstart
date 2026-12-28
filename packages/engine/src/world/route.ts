/**
 * The way from here to there along the streets, for whoever is shown it: a line on the map, marks
 * on the ground, and which way to turn next.
 *
 * It searches junctions and not lanes. A lane is where a car may drive this second, and there are
 * five times as many of them; a person asking for the way wants the street. One search looks at a
 * few hundred junctions a call and goes on in the next frame, so that a way across the whole city
 * is never a long frame.
 */

import type { StreetMap } from '../traffic/streets.js';

interface Spot {
  readonly x: number;
  readonly z: number;
}

export type TurnKind = 'bearLeft' | 'bearRight' | 'turnLeft' | 'turnRight' | 'turnBack';

export interface Turn {
  /** Metres along the way. */
  readonly atM: number;
  readonly kind: TurnKind;
}

export interface Way {
  /** `x, z, x, z`, in the order they are passed. */
  readonly xz: readonly number[];
  /** How far along each of those points is. */
  readonly alongM: readonly number[];
  /** Half of the half of the street that is driven on, or `0` where it is all one way. */
  readonly sideM: readonly number[];
  readonly lengthM: number;
  readonly turns: readonly Turn[];
}

export interface WayWanted {
  readonly from: Spot;
  readonly to: Spot;
  /** One-way streets count, and so does which way the car is pointing. */
  readonly byCar: boolean;
  /** Radians, 0 towards +z and π/2 towards +x, as everywhere. */
  readonly headingRad: number;
}

export interface WaySearch {
  /** Looks at up to so many junctions. `undefined` while there is more to look at. */
  step(looks: number): Way | null | undefined;
}

export interface StreetGraph {
  search(wanted: WayWanted): WaySearch;
}

/** Nobody is taken to a street this far off to begin with. */
const REACH_M = 420;
/** Turning a car round in the street is worth going this much further to avoid. */
const TURN_ROUND_M = 70;

interface Edge {
  readonly street: number;
  readonly to: number;
  readonly lengthM: number;
  readonly isForward: boolean;
}

interface Foot {
  readonly street: number;
  /** Metres from the beginning of the street. */
  readonly atM: number;
  readonly x: number;
  readonly z: number;
  readonly awayM: number;
}

/** A heap of places in an array of costs, the least first. */
function createHeap(): { put(at: number, cost: number): void; take(): number | undefined } {
  const ats: number[] = [];
  const costs: number[] = [];
  return {
    put(at, cost) {
      let hole = ats.length;
      while (hole > 0) {
        const up = (hole - 1) >> 1;
        if (costs[up]! <= cost) break;
        ats[hole] = ats[up]!;
        costs[hole] = costs[up]!;
        hole = up;
      }
      ats[hole] = at;
      costs[hole] = cost;
    },
    take() {
      const first = ats[0];
      const at = ats.pop();
      const cost = costs.pop();
      if (at === undefined || cost === undefined || ats.length === 0) return first;
      let hole = 0;
      for (;;) {
        let down = hole * 2 + 1;
        if (down + 1 < ats.length && costs[down + 1]! < costs[down]!) down += 1;
        if (down >= ats.length || costs[down]! >= cost) break;
        ats[hole] = ats[down]!;
        costs[hole] = costs[down]!;
        hole = down;
      }
      ats[hole] = at;
      costs[hole] = cost;
      return first;
    },
  };
}

export function createStreetGraph({ junctions, streets }: StreetMap): StreetGraph {
  const lengths = streets.map(({ points }) => {
    let sum = 0;
    for (let i = 1; i < points.length; i += 1) {
      sum += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.z - points[i - 1]!.z);
    }
    return sum;
  });
  const edges: Edge[][] = junctions.map(() => []);
  streets.forEach(({ from, to }, street) => {
    const lengthM = lengths[street]!;
    edges[from]?.push({ street, to, lengthM, isForward: true });
    edges[to]?.push({ street, to: from, lengthM, isForward: false });
  });

  function footOn(street: number, { x, z }: Spot, best: Foot | null): Foot | null {
    const { points } = streets[street]!;
    let along = 0;
    for (let i = 1; i < points.length; i += 1) {
      const a = points[i - 1]!;
      const b = points[i]!;
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const long = Math.hypot(dx, dz);
      if (long === 0) continue;
      const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (long * long)));
      const [px, pz] = [a.x + dx * t, a.z + dz * t];
      const awayM = Math.hypot(px - x, pz - z);
      if (awayM < (best?.awayM ?? REACH_M)) {
        best = { street, atM: along + long * t, x: px, z: pz, awayM };
      }
      along += long;
    }
    return best;
  }

  function nearest(spot: Spot): Foot | null {
    let best: Foot | null = null;
    streets.forEach(({ points }, street) => {
      const first = points[0];
      // No point of a street is further from its beginning than the street is long.
      if (first === undefined) return;
      const reach = (best?.awayM ?? REACH_M) + lengths[street]!;
      if (Math.abs(first.x - spot.x) > reach || Math.abs(first.z - spot.z) > reach) return;
      best = footOn(street, spot, best);
    });
    return best;
  }

  /** The part of a street between two places on it, in the order it is gone along. */
  function piece(street: number, fromM: number, toM: number, side: number, out: Drawn): void {
    const { points, widthM, oneWay } = streets[street]!;
    const sideM = oneWay || side === 0 ? 0 : Math.min(2.6, widthM / 4);
    const isForward = toM >= fromM;
    const [low, high] = isForward ? [fromM, toM] : [toM, fromM];
    const found: [number, number][] = [];
    let along = 0;
    for (let i = 1; i < points.length; i += 1) {
      const a = points[i - 1]!;
      const b = points[i]!;
      const long = Math.hypot(b.x - a.x, b.z - a.z);
      if (long > 0 && along <= high && along + long >= low) {
        for (const m of [Math.max(low, along), Math.min(high, along + long)]) {
          const t = (m - along) / long;
          found.push([a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t]);
        }
      }
      along += long;
    }
    if (!isForward) found.reverse();
    for (const [x, z] of found) out.add(x, z, sideM);
  }

  return {
    search({ from, to, byCar, headingRad }) {
      const start = nearest(from);
      const goal = nearest(to);
      const costs = new Float64Array(junctions.length).fill(Infinity);
      const cameBy: (Edge | null)[] = junctions.map(() => null);
      const cameFrom = new Int32Array(junctions.length).fill(-1);
      const done = new Uint8Array(junctions.length);
      /** Whether the way sets off towards the end of its first street to get to this junction. */
      const setsOffForward = new Uint8Array(junctions.length);
      const heap = createHeap();
      let bestM = Infinity;
      /** The junction the way leaves by to the goal. `-1` for one that never leaves its street. */
      let last: number | null = null;
      let comesInBackwards = false;

      const guess = (at: number): number =>
        goal === null ? 0 : Math.hypot(junctions[at]!.x - goal.x, junctions[at]!.z - goal.z);
      const offer = (
        at: number,
        cost: number,
        by: Edge | null,
        before: number,
        isForward: boolean,
      ): void => {
        if (cost >= costs[at]!) return;
        setsOffForward[at] = isForward ? 1 : 0;
        costs[at] = cost;
        cameBy[at] = by;
        cameFrom[at] = before;
        heap.put(at, cost + guess(at));
      };

      if (start !== null && goal !== null) {
        const { street, atM } = start;
        const { from: a, to: b, points, oneWay } = streets[street]!;
        const [first, end] = [points[0]!, points[points.length - 1]!];
        // Along the street as a whole: good enough to know which end is in front of the car.
        const isAhead =
          (end.x - first.x) * Math.sin(headingRad) + (end.z - first.z) * Math.cos(headingRad) >= 0;
        const back = (isForward: boolean): number =>
          byCar && isForward !== isAhead && !oneWay ? TURN_ROUND_M : 0;
        offer(b, lengths[street]! - atM + back(true), null, -1, true);
        if (!(byCar && oneWay)) offer(a, atM + back(false), null, -1, false);
        if (goal.street === street) {
          const along = goal.atM - atM;
          if (along >= 0 || !(byCar && oneWay)) {
            bestM = Math.abs(along) + back(along >= 0);
            last = -1;
          }
        }
      }

      function draw(): Way | null {
        if (start === null || goal === null || last === null) return null;
        const out = createDrawn();
        const side = byCar ? 1 : 0;
        if (last === -1) {
          piece(start.street, start.atM, goal.atM, side, out);
          return out.finish([]);
        }
        const steps: { by: Edge; to: number }[] = [];
        let at = last;
        for (let by = cameBy[at]; by != null; by = cameBy[at]) {
          steps.push({ by, to: at });
          at = cameFrom[at]!;
        }
        const corners: number[] = [];
        const firstM = setsOffForward[last] === 1 ? lengths[start.street]! : 0;
        piece(start.street, start.atM, firstM, side, out);
        const corner = (junction: number): void => {
          // A bend in a street with no other way out of it is not a turn. A dead end is one.
          if (edges[junction]!.length !== 2) corners.push(out.length);
        };
        corner(at);
        for (const { by, to: next } of steps.reverse()) {
          piece(by.street, by.isForward ? 0 : by.lengthM, by.isForward ? by.lengthM : 0, side, out);
          corner(next);
        }
        piece(goal.street, comesInBackwards ? lengths[goal.street]! : 0, goal.atM, side, out);
        return out.finish(corners);
      }

      /** What is left once a junction at an end of the last street has been reached. */
      function goalBy(junction: number): { readonly m: number; readonly isBack: boolean } {
        const { street, atM } = goal!;
        const { from: a, to: b, oneWay } = streets[street]!;
        const forth = a === junction ? atM : Infinity;
        const back = b === junction && !(byCar && oneWay) ? lengths[street]! - atM : Infinity;
        return back < forth ? { m: back, isBack: true } : { m: forth, isBack: false };
      }

      return {
        step(looks) {
          if (start === null || goal === null) return null;
          for (let look = 0; look < looks; look += 1) {
            const at = heap.take();
            if (at === undefined || costs[at]! + guess(at) >= bestM) return draw();
            if (done[at] === 1) continue;
            done[at] = 1;
            const { m, isBack } = goalBy(at);
            if (costs[at]! + m < bestM) {
              bestM = costs[at]! + m;
              last = at;
              comesInBackwards = isBack;
            }
            for (const edge of edges[at]!) {
              if (byCar && !edge.isForward && streets[edge.street]!.oneWay) continue;
              if (done[edge.to] !== 1)
                offer(edge.to, costs[at]! + edge.lengthM, edge, at, setsOffForward[at] === 1);
            }
          }
          return undefined;
        },
      };
    },
  };
}

interface Drawn {
  readonly length: number;
  add(x: number, z: number, sideM: number): void;
  finish(corners: readonly number[]): Way;
}

/** Points nearer to each other than this are one. */
const SAME_M = 0.4;
/** How far before and after a corner a street is asked which way it goes. */
const CORNER_M = 15;
const BEAR_RAD = 0.5;
const TURN_RAD = 0.98;
const BACK_RAD = 2.45;

function createDrawn(): Drawn {
  const xz: number[] = [];
  const alongM: number[] = [];
  const sides: number[] = [];
  return {
    get length() {
      return alongM.length;
    },
    add(x, z, sideM) {
      const n = xz.length;
      const long = n === 0 ? 0 : Math.hypot(x - xz[n - 2]!, z - xz[n - 1]!);
      if (n > 0 && long < SAME_M) return;
      xz.push(x, z);
      sides.push(sideM);
      alongM.push(n === 0 ? 0 : alongM[alongM.length - 1]! + long);
    },
    finish(corners) {
      const lengthM = alongM[alongM.length - 1] ?? 0;
      const way = { xz, alongM, sideM: sides, lengthM, turns: [] };
      const turns: Turn[] = [];
      for (const corner of corners) {
        const atM = alongM[Math.max(0, corner - 1)] ?? 0;
        const kind = turnAt(way, atM);
        const before = turns[turns.length - 1];
        if (kind !== null && (before === undefined || atM - before.atM > CORNER_M)) {
          turns.push({ atM, kind });
        }
      }
      return { ...way, turns };
    },
  };
}

function turnAt(way: Way, atM: number): TurnKind | null {
  const [a, b, c] = [atM - CORNER_M, atM, atM + CORNER_M].map((m) => pointOn(way, m));
  if (atM < 1 || atM > way.lengthM - 1 || !a || !b || !c) return null;
  const [inX, inZ] = [b.x - a.x, b.z - a.z];
  const [outX, outZ] = [c.x - b.x, c.z - b.z];
  // With z to the south, clockwise from above is to the right.
  const right = Math.atan2(inX * outZ - inZ * outX, inX * outX + inZ * outZ);
  const much = Math.abs(right);
  if (much < BEAR_RAD) return null;
  if (much > BACK_RAD) return 'turnBack';
  if (much < TURN_RAD) return right > 0 ? 'bearRight' : 'bearLeft';
  return right > 0 ? 'turnRight' : 'turnLeft';
}

export interface OnWay extends Spot {
  /** Which way the way goes there, as a unit vector. */
  readonly dx: number;
  readonly dz: number;
  readonly sideM: number;
}

/** The place so far along, held at both ends. */
export function pointOn({ xz, alongM, sideM }: Way, atM: number): OnWay | null {
  if (alongM.length < 2) return null;
  let low = 1;
  let high = alongM.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (alongM[middle]! < atM) low = middle + 1;
    else high = middle;
  }
  const from = alongM[low - 1]!;
  const long = alongM[low]! - from;
  const t = Math.min(1, Math.max(0, (atM - from) / long));
  const [ax, az, bx, bz] = [xz[low * 2 - 2]!, xz[low * 2 - 1]!, xz[low * 2]!, xz[low * 2 + 1]!];
  return {
    x: ax + (bx - ax) * t,
    z: az + (bz - az) * t,
    dx: (bx - ax) / long,
    dz: (bz - az) / long,
    sideM: sideM[low]!,
  };
}

/** How far back and ahead of where somebody was to look for where they are. */
const BACK_M = 40;
const AHEAD_M = 160;

/** Where on the way somebody is, near where they last were, and how far off it. */
export function alongWay(
  { xz, alongM }: Way,
  { x, z }: Spot,
  lastM: number,
): { readonly atM: number; readonly awayM: number } {
  let atM = lastM;
  let awayM = Infinity;
  for (let i = 1; i < alongM.length; i += 1) {
    if (alongM[i]! < lastM - BACK_M) continue;
    if (alongM[i - 1]! > lastM + AHEAD_M) break;
    const [ax, az] = [xz[i * 2 - 2]!, xz[i * 2 - 1]!];
    const [dx, dz] = [xz[i * 2]! - ax, xz[i * 2 + 1]! - az];
    const long = alongM[i]! - alongM[i - 1]!;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (long * long)));
    const away = Math.hypot(ax + dx * t - x, az + dz * t - z);
    if (away < awayM) {
      awayM = away;
      atM = alongM[i - 1]! + long * t;
    }
  }
  return { atM, awayM };
}
