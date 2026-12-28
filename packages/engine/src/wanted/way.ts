/**
 * The way to somebody, for a driver with a siren.
 *
 * A robotaxi asks `findRoute`, which knows the rules of the road and goes round three blocks
 * rather than up a one way street. The police go up the one way street. So this looks from
 * junction to junction and does not care which way the lanes in between point, which also makes
 * it a far smaller question: a few dozen corners instead of hundreds of lanes and turns.
 */

import { clamp, wrapAngle } from '../core/math.js';
import { pointAlong, type Lane, type LaneGraph } from '../traffic/lanes.js';
import { nearestLane } from '../traffic/routes.js';

/** A line to drive along: points a few metres apart. */
export interface Way {
  readonly xs: readonly number[];
  readonly zs: readonly number[];
  /** Goes all the way there, rather than as far as anybody plans ahead. */
  readonly isWhole: boolean;
}

/** A street, driven one way or the other. */
interface Leg {
  readonly lane: Lane;
  /** Against its lane: there is no other half to this street. */
  readonly isBack: boolean;
}

interface Start extends Leg {
  /** Metres from this end of the leg. */
  readonly at: number;
  readonly costM: number;
}

const POINT_M = 3;
const LONGEST_M = 260;
/** The street somebody is on is at most this far away. */
const REACH_M = 70;
/** Turning round in the road costs about as much as this much of it. */
const ROUND_M = 32;
/** Oncoming cars are in the way. */
const AGAINST = 1.35;
const MOST_CORNERS = 1500;

const point = { x: 0, y: 0, z: 0 };
const near: Lane[] = [];

const startOf = ({ lane, isBack }: Leg): number => (isBack ? lane.to : lane.from);
const endOf = ({ lane, isBack }: Leg): number => (isBack ? lane.from : lane.to);
const costOf = ({ lane, isBack }: Leg): number => lane.lengthM * (isBack ? AGAINST : 1);

function pointOn({ lane, isBack }: Leg, at: number): void {
  pointAlong(lane, isBack ? lane.lengthM - at : at, point);
}

/** The other half of a street, or this half driven the wrong way. */
function otherWay(graph: LaneGraph, lane: Lane): Leg {
  const twin = graph.junctions[lane.to]?.leaving.find(
    (one) => one.index === 0 && one.street === lane.street && one.to === lane.from,
  );
  return twin === undefined ? { lane, isBack: true } : { lane: twin, isBack: false };
}

/** Every street from a corner, whichever way it is meant to be driven. */
function legsFrom(graph: LaneGraph, corner: number): Leg[] {
  const legs: Leg[] = [];
  const junction = graph.junctions[corner];
  if (junction === undefined) return legs;
  for (const lane of junction.leaving) {
    if (lane.index === 0) legs.push({ lane, isBack: false });
  }
  for (const lane of junction.arriving) {
    if (lane.index !== 0) continue;
    if (legs.some((leg) => !leg.isBack && leg.lane.street === lane.street)) continue;
    legs.push({ lane, isBack: true });
  }
  return legs;
}

/** How far along a lane is nearest to a point, and how far off that is. */
function nearestOn(lane: Lane, x: number, z: number, withinM: number): { s: number; m: number } {
  let s = 0;
  let m = Infinity;
  for (let at = 0; at <= lane.lengthM; at += 3) {
    pointAlong(lane, at, point);
    const awayM = Math.hypot(point.x - x, point.z - z);
    if (awayM > withinM + 3) at += awayM - withinM - 3;
    else if (awayM < m) {
      m = awayM;
      s = at;
    }
  }
  return { s, m };
}

function startsFrom(graph: LaneGraph, x: number, z: number, headingRad: number): Start[] {
  const starts: Start[] = [];
  const add = (leg: Leg, s: number, offM: number): void => {
    const at = leg.isBack ? leg.lane.lengthM - s : s;
    pointOn(leg, Math.min(at, leg.lane.lengthM - 1));
    const { x: fromX, z: fromZ } = point;
    pointOn(leg, Math.min(at, leg.lane.lengthM - 1) + 1);
    const off = Math.abs(wrapAngle(Math.atan2(point.x - fromX, point.z - fromZ) - headingRad));
    starts.push({ ...leg, at, costM: offM * 1.5 + (off > 1.9 ? ROUND_M : off * 6) });
  };
  for (const withinM of [14, REACH_M]) {
    near.length = 0;
    graph.near(x, z, withinM, near);
    for (const lane of near) {
      if (lane.index > 0) continue;
      const { s, m } = nearestOn(lane, x, z, withinM);
      if (m > withinM) continue;
      add({ lane, isBack: false }, s, m);
      const other = otherWay(graph, lane);
      if (other.isBack) add(other, s, m);
    }
    if (starts.length > 0) break;
  }
  return starts;
}

interface Corner {
  costM: number;
  readonly cameBy: Leg | null;
  readonly start: Start;
  readonly from: number;
  isDone: boolean;
}

/** Puts a stretch of a leg on the end of the line, round the corner from the last one. */
function lay(xs: number[], zs: number[], leg: Leg, fromM: number, toM: number): void {
  const last = xs.length - 1;
  pointOn(leg, fromM);
  const { x, z } = point;
  const lastX = xs[last];
  const lastZ = zs[last];
  if (last >= 1 && lastX !== undefined && lastZ !== undefined) {
    pointOn(leg, Math.min(fromM + 1, leg.lane.lengthM));
    const gapM = Math.hypot(x - lastX, z - lastZ);
    const inX = lastX - (xs[last - 1] ?? 0);
    const inZ = lastZ - (zs[last - 1] ?? 0);
    const outX = point.x - x;
    const outZ = point.z - z;
    const inM = Math.max(0.01, Math.hypot(inX, inZ));
    const outM = Math.max(0.01, Math.hypot(outX, outZ));
    // A curve that leaves along the one street and arrives along the other.
    const pull = gapM * 0.38;
    const steps = Math.floor(gapM / 2);
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      const u = 1 - t;
      const a = u * u * u;
      const b = 3 * u * u * t;
      const c = 3 * u * t * t;
      const d = t * t * t;
      xs.push(
        a * lastX + b * (lastX + (inX / inM) * pull) + c * (x - (outX / outM) * pull) + d * x,
      );
      zs.push(
        a * lastZ + b * (lastZ + (inZ / inM) * pull) + c * (z - (outZ / outM) * pull) + d * z,
      );
    }
  }
  const steps = Math.max(1, Math.ceil((toM - fromM) / POINT_M));
  for (let i = 0; i <= steps; i += 1) {
    pointOn(leg, fromM + ((toM - fromM) * i) / steps);
    const end = xs.length - 1;
    if (end >= 0 && Math.hypot(point.x - (xs[end] ?? 0), point.z - (zs[end] ?? 0)) < 0.8) continue;
    xs.push(point.x);
    zs.push(point.z);
  }
}

/** `null` where one of the two is nowhere near a street, or no street leads there. */
export function findWay(
  graph: LaneGraph,
  from: { readonly x: number; readonly z: number; readonly headingRad: number },
  toX: number,
  toZ: number,
): Way | null {
  const goal = nearestLane(graph, toX, toZ, REACH_M);
  if (goal === null) return null;
  const starts = startsFrom(graph, from.x, from.z, from.headingRad);
  if (starts.length === 0) return null;
  const other = otherWay(graph, goal.lane);
  const goals: readonly { leg: Leg; at: number }[] = [
    { leg: { lane: goal.lane, isBack: false }, at: goal.s },
    {
      leg: other,
      at: clamp(
        other.lane === goal.lane
          ? goal.lane.lengthM - goal.s
          : nearestOn(other.lane, goal.x, goal.z, REACH_M).s,
        0,
        other.lane.lengthM,
      ),
    },
  ];
  const awayFrom = (corner: number): number => {
    const at = graph.junctions[corner];
    return at === undefined ? Infinity : Math.hypot(at.x - toX, at.z - toZ);
  };

  let bestM = Infinity;
  let finish: { start: Start; corner: number | null; goal: (typeof goals)[number] } | null = null;
  const corners = new Map<number, Corner>();
  const reach = (corner: number, one: Corner): void => {
    const was = corners.get(corner);
    if (was === undefined || one.costM < was.costM) corners.set(corner, one);
  };
  for (const start of starts) {
    for (const one of goals) {
      if (one.leg.lane !== start.lane || one.leg.isBack !== start.isBack) continue;
      if (one.at < start.at - 2) continue;
      const costM = start.costM + one.at - start.at;
      if (costM < bestM) {
        bestM = costM;
        finish = { start, corner: null, goal: one };
      }
    }
    const costM = start.costM + (start.lane.lengthM - start.at) * (start.isBack ? AGAINST : 1);
    reach(endOf(start), { costM, cameBy: null, start, from: -1, isDone: false });
  }
  for (let looks = 0; looks < MOST_CORNERS; looks += 1) {
    let at = -1;
    let next: Corner | null = null;
    let least = Infinity;
    for (const [corner, one] of corners) {
      if (one.isDone) continue;
      const guess = one.costM + awayFrom(corner);
      if (guess >= least) continue;
      least = guess;
      next = one;
      at = corner;
    }
    if (next === null || least >= bestM) break;
    next.isDone = true;
    for (const one of goals) {
      if (startOf(one.leg) !== at) continue;
      const costM = next.costM + one.at * (one.leg.isBack ? AGAINST : 1);
      if (costM >= bestM) continue;
      bestM = costM;
      finish = { start: next.start, corner: at, goal: one };
    }
    for (const leg of legsFrom(graph, at)) {
      const to = endOf(leg);
      if (to === at) continue;
      reach(to, {
        costM: next.costM + costOf(leg) + 6,
        cameBy: leg,
        start: next.start,
        from: at,
        isDone: false,
      });
    }
  }
  if (finish === null) return null;

  const legs: Leg[] = [];
  for (let at = finish.corner; at !== null;) {
    const corner = corners.get(at);
    if (corner?.cameBy == null) break;
    legs.unshift(corner.cameBy);
    at = corner.from;
  }
  const xs: number[] = [];
  const zs: number[] = [];
  const { start, goal: last } = finish;
  if (finish.corner === null) {
    lay(xs, zs, start, start.at, Math.max(start.at, last.at));
    return { xs, zs, isWhole: true };
  }
  lay(xs, zs, start, start.at, start.lane.lengthM);
  for (const leg of legs) {
    if (xs.length * POINT_M > LONGEST_M) return { xs, zs, isWhole: false };
    lay(xs, zs, leg, 0, leg.lane.lengthM);
  }
  lay(xs, zs, last.leg, 0, last.at);
  return { xs, zs, isWhole: true };
}
