/**
 * The freeways on columns, as they are seen: a box of concrete with its parapets, the beams and
 * columns it lies on, walls where it comes down, lines, joints and lamps.
 *
 * They are cut into {@link SPANS}, each a stretch of one road. From near it has all of that, and
 * from far only what a silhouette needs. Both come from `plan.ts`, station by station, so what is
 * seen is what is driven on.
 */

import type { Point, Steel } from '../bridge/steel.js';
import { COAST_SURFACE, coastCode } from '../render/coast-shader.js';
import { TRUSS, toBridge, trussAt } from './bay-line.js';
import { laneAt } from './lanes.js';
import { BARREL, NOSES, type Nose } from './noses.js';
import { PAINT } from './paint.js';
import {
  EDGE,
  LANE_M,
  PARAPET,
  BAY,
  WAYS,
  isWalled,
  ceilingAt,
  columnHalfM,
  decksAt,
  depthOf,
  edgeOf,
  placeOn,
  type Bent,
  type Road,
  type Station,
} from './plan.js';

/** A stretch of a road from one station to another. */
export interface Span {
  readonly road: Road;
  /** The first station and the last, which the next one begins with. */
  readonly from: number;
  readonly to: number;
  readonly x: number;
  readonly z: number;
  readonly radiusM: number;
}

const SPAN_M = 220;

export const SPANS: readonly Span[] = Object.freeze(
  WAYS.flatMap((road) => {
    const { stations } = road;
    const count = Math.max(1, Math.round(road.longM / SPAN_M));
    const cuts = Array.from({ length: count + 1 }, (_, n) =>
      n === count
        ? stations.length - 1
        : stations.findIndex(({ s }) => s >= (road.longM * n) / count - 0.01),
    );
    return cuts.slice(1).map((to, n): Span => {
      const from = cuts[n] ?? 0;
      const mine = stations.slice(from, to + 1);
      const mid = placeOn(road, ((mine[0]?.s ?? 0) + (mine.at(-1)?.s ?? 0)) / 2);
      const radiusM = Math.max(...mine.map(({ x, z }) => Math.hypot(x - mid.x, z - mid.z))) + 12;
      return { road, from, to, x: mid.x, z: mid.z, radiusM };
    });
  }),
);

/** A place on a deck, metres to the right of its middle and above it. */
export const pointOn = (at: Station, u: number, up = 0): Point => [
  at.x - at.hz * u,
  at.y + at.bank * u + up,
  at.z + at.hx * u,
];

const PLAIN = coastCode(COAST_SURFACE.plain);
const CONCRETE = coastCode(COAST_SURFACE.wall, 0.42);
const TOP = coastCode(COAST_SURFACE.wall, 0.16);

/** Lines lie so high on the deck, metres: less, and from far off the deck comes through them. */
const LINE_UP_M = 0.022;
const LINE_HALF_M = 0.075;
const DASH = Object.freeze({ everyM: 14.6, longM: 3.8 });
/** From the outside of a parapet to the web below it. */
const OVERHANG_M = 1.25;
const BATTER_M = 0.5;
/** The edge of the slab under the parapet. */
const SLAB_M = 0.42;
/** Walls go on this far into the ground, which is not as flat as the middle of the road. */
const BURIED_M = 1.6;
/** Less of a deck than this between two others is not drawn. */
const LEAST_M = 0.12;

const overhangOf = (at: Station): number => Math.min(OVERHANG_M, at.half * 0.3);

/** Lamps stand on the parapet on the right, where there is one. */
const LAMP = Object.freeze({ everyM: 54, highM: 9.4, outM: 2.7, seenM: 30 });
export interface Lamp {
  readonly at: Station;
  readonly u: number;
  readonly headU: number;
}
/** On the lower deck of the bridge they hang from the upper one, two beside each other. */
const HUNG = Object.freeze({ everyBays: 3, u: 5.6, upM: 5.75 });
const BEAM_M = 0.55;
/** Metres along the way out of the city of every so many bays of its steel. */
function baysOf(road: Road, every: number): readonly number[] {
  const first = road.stations[0];
  if (road !== BAY.out || first === undefined) return [];
  const from = toBridge(first.x, first.z).x;
  const count = Math.floor(TRUSS.bays / every);
  return Array.from({ length: count + 1 }, (_, n) => trussAt(n * every) - from);
}
const lampsOf = new Map<Road, readonly Lamp[]>(
  WAYS.map((road) => {
    const lamps = baysOf(road, HUNG.everyBays).flatMap((s): Lamp[] =>
      [-HUNG.u, HUNG.u].map((u) => ({ at: placeOn(road, s), u, headU: u })),
    );
    if (road === BAY.out) return [road, lamps];
    for (let s = 20; s < road.longM - 12; s += LAMP.everyM) {
      // A step further on where it would stand in a lane that leaves, or against a deck above.
      for (let m = 0; m < 30; m += 6) {
        const at = placeOn(road, s + m);
        if (at.y - at.ground < 0.6) continue;
        const side = at.rightEdge === EDGE.wall ? 1 : at.leftEdge === EDGE.wall ? -1 : 0;
        if (side === 0 || at.left + at.right < 3) continue;
        const u = side * ((side > 0 ? at.right : at.left) - PARAPET.wideM / 2);
        const [x, y, z] = pointOn(at, u);
        if (ceilingAt(x, z, y + 0.5) < y + LAMP.highM + 1.5) continue;
        lamps.push({ at, u, headU: u - side * LAMP.outM });
        break;
      }
    }
    return [road, lamps];
  }),
);

/** Of the roads over the water, which have no beams to say where their joints are. */
const JOINT_M = 36;
function jointsOf({ longM, bents, name }: Road): readonly number[] {
  if (![BAY.out, BAY.loop, BAY.back].some((road) => road.name === name))
    return bents.map(({ s }) => s);
  return Array.from({ length: Math.floor(longM / JOINT_M) }, (_, n) => (n + 0.5) * JOINT_M);
}

/** How much lamplight falls on a place on a deck. */
function shineOf({ road, from, to }: Span): (x: number, y: number, z: number) => number {
  const first = (road.stations[from]?.s ?? 0) - 40;
  const last = (road.stations[to]?.s ?? 0) + 40;
  const heads = (lampsOf.get(road) ?? [])
    .filter(({ at }) => at.s > first && at.s < last)
    .map(({ at, headU }) => pointOn(at, headU));
  return (x, _y, z) => {
    let sum = 0;
    for (const [hx, , hz] of heads) {
      const away = ((x - hx) ** 2 + (z - hz) ** 2) / 90;
      if (away < 9) sum += 0.62 / (1 + away * away * 0.6 + away);
    }
    return Math.min(0.8, 0.05 + sum);
  };
}

/** Between the last lane and the wall, at most. */
const SHOULDER_M = 1.55;
/** From the middle to the line along the edge. A road that gets another lane widens towards it. */
const paintedHalf = ({ lanes, half }: Station): number =>
  Math.max((lanes * LANE_M) / 2, half - SHOULDER_M);

/** The top of the deck: the lanes, and what is left beside them. */
function top(steel: Steel, a: Station, b: Station): void {
  const lanesHalf = (at: Station): number => paintedHalf(at) + 0.12;
  const clip = (at: Station, u: number): number => Math.min(at.right, Math.max(-at.left, u));
  const us = [
    [-a.left, -b.left],
    [clip(a, -lanesHalf(a)), clip(b, -lanesHalf(b))],
    [clip(a, lanesHalf(a)), clip(b, lanesHalf(b))],
    [a.right, b.right],
  ] as const;
  const inks = [PAINT.shoulder, PAINT.lane, PAINT.shoulder] as const;
  inks.forEach((ink, n) => {
    const [[a0, b0], [a1, b1]] = [us[n] ?? us[0], us[n + 1] ?? us[0]];
    if (a1 - a0 < 0.02 && b1 - b0 < 0.02) return;
    steel.quad(pointOn(a, a0), pointOn(a, a1), pointOn(b, b1), pointOn(b, b0), ink);
  });
}

/** Paint on the deck between two places along it, if all of it lies on this deck. */
function mark(
  steel: Steel,
  a: Station,
  b: Station,
  [ua, ub]: readonly [number, number],
  halfM: number,
  hex: number,
): void {
  if (Math.max(ua, ub) + halfM > Math.min(a.right, b.right)) return;
  if (Math.min(ua, ub) - halfM < -Math.min(a.left, b.left)) return;
  steel.quad(
    pointOn(a, ua - halfM, LINE_UP_M),
    pointOn(a, ua + halfM, LINE_UP_M),
    pointOn(b, ub + halfM, LINE_UP_M),
    pointOn(b, ub - halfM, LINE_UP_M),
    hex,
  );
}

function lines(steel: Steel, road: Road, a: Station, b: Station): void {
  const isSame = a.lanes === b.lanes;
  for (const side of [-1, 1]) {
    const u = (at: Station): number => side * paintedHalf(at);
    if (edgeOf(a, b, side) === EDGE.open) continue;
    mark(steel, a, b, [u(a), u(b)], LINE_HALF_M, side < 0 ? PAINT.yellow : PAINT.line);
  }
  if (!isSame) return;
  for (let k = Math.floor(a.s / DASH.everyM); k * DASH.everyM < b.s; k += 1) {
    const [from, to] = [Math.max(a.s, k * DASH.everyM), Math.min(b.s, k * DASH.everyM + DASH.longM)]; // prettier-ignore
    if (to - from < 0.3) continue;
    const [p, q] = [placeOn(road, from), placeOn(road, to)];
    for (let lane = 1; lane < a.lanes; lane += 1) {
      const u = laneAt(lane, a.lanes) - LANE_M / 2;
      mark(steel, p, q, [u, u], LINE_HALF_M, PAINT.line);
    }
    // Where another deck lies beside this one its lanes begin over a short dashed line.
    for (const side of [-1, 1]) {
      const u = (side * a.lanes * LANE_M) / 2;
      if (edgeOf(a, b, side) === EDGE.open) mark(steel, p, q, [u, u], LINE_HALF_M, PAINT.line);
    }
  }
}

/** The wall at an edge, and what of the box below it is on that side. */
function edge(steel: Steel, a: Station, b: Station, side: 1 | -1): void {
  const kind = edgeOf(a, b, side);
  const of = (at: Station): number => (side < 0 ? at.left : at.right);
  const at = (one: Station, in_: number, up: number): Point =>
    pointOn(one, side * (of(one) - in_), up);
  // Seen from outside on the right, and mirrored on the left.
  const face = (p: Point, q: Point, r: Point, s: Point, hex: number): void => {
    if (side > 0) steel.quad(p, q, r, s, hex);
    else steel.quad(q, p, s, r, hex);
  };
  const { highM, wideM } = PARAPET;
  const hasWall = kind !== EDGE.open;
  if (hasWall) {
    const wide = kind === EDGE.median ? wideM / 2 : wideM;
    face(at(b, wide + 0.12, 0), at(a, wide + 0.12, 0), at(a, wide, highM), at(b, wide, highM), PAINT.barrier); // prettier-ignore
    face(at(b, wide, highM), at(a, wide, highM), at(a, 0, highM), at(b, 0, highM), PAINT.barrierTop); // prettier-ignore
    face(at(a, 0, -SLAB_M), at(b, 0, -SLAB_M), at(b, 0, highM), at(a, 0, highM), PAINT.fascia);
  }
  const deep = (one: Station): number => -depthOf(one);
  if (isWalled(a) && isWalled(b)) {
    const foot = (one: Station): Point => {
      const [x, , z] = at(one, 0, 0);
      return [x, Math.min(one.ground, one.y) - BURIED_M, z];
    };
    face(foot(a), foot(b), at(b, 0, hasWall ? -SLAB_M : 0), at(a, 0, hasWall ? -SLAB_M : 0), PAINT.wall); // prettier-ignore
    return;
  }
  if (!hasWall) {
    face(at(a, 0, deep(a)), at(b, 0, deep(b)), at(b, 0, -0.05), at(a, 0, -0.05), PAINT.web);
    return;
  }
  const [oa, ob] = [overhangOf(a), overhangOf(b)];
  face(at(a, oa, -SLAB_M - 0.2), at(b, ob, -SLAB_M - 0.2), at(b, 0, -SLAB_M), at(a, 0, -SLAB_M), PAINT.overhang); // prettier-ignore
  face(at(a, oa + BATTER_M, deep(a)), at(b, ob + BATTER_M, deep(b)), at(b, ob, -SLAB_M - 0.2), at(a, oa, -SLAB_M - 0.2), PAINT.web); // prettier-ignore
}

/** How far the bottom of the box reaches to one side. */
function soffitTo(a: Station, b: Station, at: Station, side: 1 | -1): number {
  const to = side < 0 ? at.left : at.right;
  const isIn = edgeOf(a, b, side) !== EDGE.open;
  return side * (to - (isIn ? overhangOf(at) + BATTER_M : 0));
}

function underside(steel: Steel, a: Station, b: Station): void {
  if (isWalled(a) && isWalled(b)) return;
  const [da, db] = [-depthOf(a), -depthOf(b)];
  steel.quad(
    pointOn(a, soffitTo(a, b, a, 1), da),
    pointOn(a, soffitTo(a, b, a, -1), da),
    pointOn(b, soffitTo(a, b, b, -1), db),
    pointOn(b, soffitTo(a, b, b, 1), db),
    PAINT.soffit,
  );
}

/** The end of the solid part, which begins there or stops. */
function abutment(steel: Steel, at: Station, isBefore: boolean): void {
  const foot = (u: number): Point => {
    const [x, , z] = pointOn(at, u);
    return [x, Math.min(at.ground, at.y) - BURIED_M, z];
  };
  const [l, r] = [-at.left, at.right];
  const ring = [foot(l), foot(r), pointOn(at, r, -SLAB_M), pointOn(at, l, -SLAB_M)] as const;
  if (isBefore) steel.quad(...ring, PAINT.wall);
  else steel.quad(ring[1], ring[0], ring[3], ring[2], PAINT.wall);
}

const COLUMN = Object.freeze({ sides: 8, flareM: 1.7 });
/** Below the box, so that one sees it lie there. */
export const CAP_DROP_M = 0.28;
const CAP_HALF_M = 0.95;

function ringAt(
  at: Station,
  u: number,
  y: number,
  halfM: number,
  alongM = halfM,
  sides: number = COLUMN.sides,
): Point[] {
  const [cx, , cz] = pointOn(at, u);
  return Array.from({ length: sides }, (_, n): Point => {
    const turn = ((n + 0.5) / sides) * Math.PI * 2;
    const k = 1 / Math.cos(Math.PI / sides);
    const [r, f] = [Math.cos(turn) * halfM * k, Math.sin(turn) * alongM * k];
    return [cx - at.hz * r + at.hx * f, y, cz + at.hx * r + at.hz * f];
  });
}

/** How high a beam may reach that goes on under the deck next door: never up through its lanes. */
function crownUnder(road: Road, at: Station, least: number, most: number): number {
  let crown = at.y - SLAB_M - 0.1;
  for (let u = least; u <= most; u += 0.5) {
    if (u > -at.left && u < at.right) continue;
    const [x, , z] = pointOn(at, u);
    decksAt(x, z, (other) => {
      const isBeside = other.road !== road && Math.abs(other.y - at.y) < 1.6;
      if (isBeside) crown = Math.min(crown, other.y - SLAB_M - 0.1);
    });
  }
  return crown;
}

function bent(steel: Steel, road: Road, { s, columns }: Bent): void {
  const at = placeOn(road, s);
  const under = at.y - depthOf(at);
  const us = columns.map(({ u }) => u);
  if (us.length === 0) return;
  const half = columnHalfM(at);
  const least = Math.min(...us, -(at.left - overhangOf(at) - BATTER_M)) - half * 0.4;
  const most = Math.max(...us, at.right - overhangOf(at) - BATTER_M) + half * 0.4;
  const isWide = us.length > 1 || Math.abs(us[0] ?? 0) > 1.2 || at.half > 4;
  // A beam out of the box across to columns that stand beside it.
  const isPortal = least < -at.left - 0.2 || most > at.right + 0.2;
  const crown = isPortal ? crownUnder(road, at, least, most) : under + 0.1;
  const head = Math.min(under - (isWide ? CAP_DROP_M : 0), isPortal ? crown - 1.5 : Infinity);
  if (isWide) {
    const box = (y: number, inset: number): Point[] =>
      ([[least + inset, -1], [most - inset, -1], [most - inset, 1], [least + inset, 1]] as const).map(
        ([u, f]): Point => {
          const [x, , z] = pointOn(at, u);
          return [x + at.hx * f * CAP_HALF_M, y, z + at.hz * f * CAP_HALF_M];
        },
      ); // prettier-ignore
    const [foot, lid] = [box(head, isPortal ? 0 : 0.5), box(crown, 0)];
    steel.walls(foot, lid, PAINT.cap);
    steel.lid([...foot].reverse(), PAINT.cap);
    if (isPortal) steel.lid(lid, PAINT.cap);
  }
  for (const { u, footY } of columns) {
    const neck = Math.max(footY + 1, head - COLUMN.flareM);
    const [foot, mid, crown] = [
      ringAt(at, u, footY - 1.2, half),
      ringAt(at, u, neck, half),
      ringAt(at, u, head, isWide ? half * 1.12 : Math.min(at.half - 1.6, half * 2.4), half * 1.1),
    ];
    steel.walls(foot, mid, PAINT.column);
    steel.walls(mid, crown, PAINT.column);
  }
}

function lampPost(steel: Steel, { at, u, headU }: Lamp): void {
  const foot = pointOn(at, u, PARAPET.highM - 0.05);
  const high = LAMP.highM;
  const head = pointOn(at, u, high);
  const end = pointOn(at, headU, high + 0.55);
  const back = pointOn(at, headU + Math.sign(u) * 0.75, high + 0.42);
  steel.bar(foot, [foot[0], foot[1] + 0.35, foot[2]], 0.34, PAINT.steel, 4);
  steel.bar(foot, head, 0.17, PAINT.steel, 6);
  steel.bar(head, back, 0.1, PAINT.steel, 4);
  steel.bar(back, end, 0.32, PAINT.steel, 4, 0.15);
  const y = end[1] - 0.1;
  const [x, z] = [(end[0] + back[0]) / 2, (end[2] + back[2]) / 2];
  const r = 0.2;
  steel.quad([x - r, y, z - r], [x + r, y, z - r], [x + r, y, z + r], [x - r, y, z + r], PAINT.lamp, 1.6); // prettier-ignore
}

/** A lamp under the deck above, on a short rod from the beam there. */
function hungLamp(steel: Steel, { at, u }: Lamp): void {
  const along = (ahead: number, aside: number, up: number): Point => {
    const [x, y, z] = pointOn(at, u + aside, HUNG.upM + up);
    return [x + at.hx * ahead, y, z + at.hz * ahead];
  };
  steel.bar(along(0, 0, 0.1), along(0, 0, 0.55), 0.09, PAINT.steel, 4);
  steel.bar(along(-0.5, 0, 0.06), along(0.5, 0, 0.06), 0.34, PAINT.steel, 4, 0.16);
  steel.quad(along(-0.5, 0.15, -0.03), along(-0.5, -0.15, -0.03), along(0.5, -0.15, -0.03), along(0.5, 0.15, -0.03), PAINT.lamp, 1.6); // prettier-ignore
}

/** Across under the upper deck, from the steel on one side to the steel on the other. */
function crossbeam(steel: Steel, road: Road, s: number): void {
  const at = placeOn(road, s);
  const up = ceilingAt(at.x, at.z, at.y + 1) - at.y;
  if (up > 9) return;
  const reach = at.half + TRUSS.asideM;
  steel.bar(pointOn(at, -reach, up - 0.2), pointOn(at, reach, up - 0.2), BEAM_M, PAINT.steel, 4);
}

function joint(steel: Steel, road: Road, s: number): void {
  const at = placeOn(road, s);
  const [p, q] = [placeOn(road, s - 0.09), placeOn(road, s + 0.09)];
  const [l, r] = [-at.left + 0.4, at.right - 0.4];
  if (r - l > 1) steel.quad(pointOn(p, l, 0.012), pointOn(p, r, 0.012), pointOn(q, r, 0.012), pointOn(q, l, 0.012), PAINT.joint); // prettier-ignore
}

function barrels(steel: Steel, { road, at, u }: Nose): void {
  for (let n = 0; n < BARREL.count; n += 1) {
    const here = placeOn(road, at.s - 0.9 - n * BARREL.everyM);
    const side = Math.sign(u);
    const edgeU = side * ((side < 0 ? here.left : here.right) - 0.3);
    const y = pointOn(here, edgeU)[1];
    const [foot, lid] = [y, y + BARREL.highM].map((up) =>
      ringAt(here, edgeU, up, BARREL.halfM, BARREL.halfM, 7),
    );
    if (foot === undefined || lid === undefined) continue;
    const mid = foot.map(([x, , z]): Point => [x, y + BARREL.highM * 0.62, z]);
    steel.walls(foot, mid, PAINT.barrel);
    steel.walls(mid, lid, PAINT.barrelLid);
    steel.lid(lid, PAINT.barrelLid);
  }
}

/** Everything of a stretch, for whoever is near it. */
export function* nearSpan(steel: Steel, span: Span): Generator<void, void, void> {
  const { road, from, to } = span;
  const shine = shineOf(span);
  const under = (x: number, y: number, z: number): number => shine(x, y, z) * 0.12;
  let isSolid = isWalled(road.stations[from] as Station);
  for (let i = from; i < to; i += 1) {
    const [a, b] = [road.stations[i], road.stations[i + 1]];
    if (a === undefined || b === undefined) continue;
    const nowSolid = isWalled(a) && isWalled(b);
    if (nowSolid !== isSolid) steel.of(CONCRETE, () => abutment(steel, a, nowSolid));
    isSolid = nowSolid;
    if (Math.max(a.left + a.right, b.left + b.right) < LEAST_M) continue;
    steel.lit(shine, PAINT.lamplight, () => {
      steel.of(TOP, () => top(steel, a, b));
      steel.of(PLAIN, () => lines(steel, road, a, b));
      steel.of(CONCRETE, () => {
        edge(steel, a, b, 1);
        edge(steel, a, b, -1);
      });
    });
    steel.lit(under, PAINT.lamplight, () => steel.of(CONCRETE, () => underside(steel, a, b)));
    if (i % 8 === 0) yield;
  }
  const [first, last] = [road.stations[from]?.s ?? 0, road.stations[to]?.s ?? 0];
  const isMine = (s: number): boolean =>
    s >= first && (s < last || to === road.stations.length - 1);
  for (const one of road.bents) {
    if (isMine(one.s)) steel.of(CONCRETE, () => bent(steel, road, one));
  }
  steel.of(PLAIN, () => {
    for (const s of jointsOf(road)) if (isMine(s)) joint(steel, road, s);
    steel.lit(shine, PAINT.lamplight, () => {
      for (const s of baysOf(road, 1)) if (isMine(s)) crossbeam(steel, road, s);
    });
  });
  yield;
  steel.of(PLAIN, () => {
    for (const lamp of lampsOf.get(road) ?? []) {
      if (isMine(lamp.at.s)) (road === BAY.out ? hungLamp : lampPost)(steel, lamp);
    }
    for (const nose of NOSES) if (nose.road === road && isMine(nose.at.s)) barrels(steel, nose);
  });
}

/** Longer than this a stretch is not one straight piece, even from far away. */
const FAR_STEP_M = 34;
const DIM_STEP_M = 70;

/**
 * What is left of it on the horizon: the box and what it stands on. Farther still, `isDim`, a column
 * is as thin as a hair, and so are the walls from inside.
 */
export function farSpan(steel: Steel, { road, from, to }: Span, isDim = false): void {
  const stepM = isDim ? DIM_STEP_M : FAR_STEP_M;
  const at = road.stations;
  let i = from;
  while (i < to) {
    const a = at[i] as Station;
    let j = i + 1;
    while (j < to && (at[j + 1]?.s ?? Infinity) - a.s < stepM && isWalled(at[j] as Station) === isWalled(a)) j += 1; // prettier-ignore
    const b = at[j] as Station;
    i = j;
    if (Math.max(a.left + a.right, b.left + b.right) < 1) continue;
    const isLow = isWalled(a) && isWalled(b);
    const low = (one: Station): number => (isLow ? one.ground - one.y - 0.5 : -depthOf(one));
    const { highM } = PARAPET;
    const side = (one: Station, n: 1 | -1, up: number, in_ = 0): Point =>
      pointOn(one, n * ((n < 0 ? one.left : one.right) - in_), up);
    const slope = isLow ? 0 : 1.2;
    steel.quad(side(a, -1, 0), side(a, 1, 0), side(b, 1, 0), side(b, -1, 0), PAINT.lane);
    for (const n of [-1, 1] as const) {
      const up = edgeOf(a, b, n) === EDGE.open ? 0 : highM;
      const [p, q, r, s] = [side(a, n, low(a), slope), side(b, n, low(b), slope), side(b, n, up), side(a, n, up)]; // prettier-ignore
      if (n > 0) steel.quad(p, q, r, s, PAINT.fascia);
      else steel.quad(q, p, s, r, PAINT.fascia);
      if (isDim) continue;
      // The parapet from inside, or one looks through it from above.
      if (up > 0 && n > 0) steel.quad(side(b, n, 0), side(a, n, 0), side(a, n, up), side(b, n, up), PAINT.barrier); // prettier-ignore
      if (up > 0 && n < 0) steel.quad(side(a, n, 0), side(b, n, 0), side(b, n, up), side(a, n, up), PAINT.barrier); // prettier-ignore
    }
    if (!isLow) steel.quad(side(a, 1, low(a), 1.2), side(a, -1, low(a), 1.2), side(b, -1, low(b), 1.2), side(b, 1, low(b), 1.2), PAINT.soffit); // prettier-ignore
  }
  if (isDim) return;
  const [first, last] = [at[from]?.s ?? 0, at[to]?.s ?? 0];
  for (const { s, columns } of road.bents) {
    if (s < first || s >= last) continue;
    const here = placeOn(road, s);
    const half = columnHalfM(here);
    for (const { u, footY } of columns) {
      const ring = (y: number): Point[] => ringAt(here, u, y, half, half, 4);
      steel.walls(ring(footY - 0.5), ring(here.y - depthOf(here) + 0.1), PAINT.column);
    }
  }
}

/** Whether another deck lies right beside this one there, for signs and whoever stands about. */
export function isBeside(at: Station, u: number, road: Road): boolean {
  const [x, y, z] = pointOn(at, u);
  let is = false;
  decksAt(x, z, (other) => (is ||= other.road !== road && Math.abs(other.y - y) < 1.2));
  return is;
}
