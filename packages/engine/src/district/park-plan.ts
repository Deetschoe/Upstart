/**
 * Dolores Park, as numbers: where its paths run, what stands on the lawns and who is out on them.
 *
 * The paths are the real ones off the map, in the plan's own metres (`./plan.ts`). The rest is
 * strewn by a seed on the side people do sit on: the upper south-west corner looks over the city,
 * the lawn by Dolores is where the dogs are, and the courts and the playground are where they are.
 */

import { hash2 } from '../airport/hash.js';
import type { Blocker } from '../world/blockers.js';

import { DOLORES_U, PARK } from './plan.js';
import { standing, turnedBox } from './solids.js';

type Spot = readonly [number, number];

export interface Path {
  readonly half: number;
  readonly points: readonly Spot[];
}

const path = (half: number, ...points: readonly Spot[]): Path => Object.freeze({ half, points });

/** The broad double walk along the line of 19th Street, and the round places on it. */
const AXIS_V = 222;
export const PATHS: readonly Path[] = Object.freeze([
  path(1.9, [-578, PARK.minV], [-563, 109], [-562, 200], [-563, 273], [-574, 374], [-576, PARK.maxV]),
  path(1.9, [PARK.maxU, 101], [-470, 102], [-521, 101], [-550, 120], [-563, 126]),
  path(1.7, [-550, 120], [-537.5, 167], [-514, 184], [-492, 187.5], [-472, 216], [-475, 265], [-472.7, 301]),
  path(2, [PARK.maxU, AXIS_V - 9], [-556, AXIS_V - 9]),
  path(2, [PARK.maxU, AXIS_V + 9], [-556, AXIS_V + 9]),
  path(1.6, [-564, AXIS_V], [PARK.minU, AXIS_V]),
  path(1.6, [PARK.maxU, 308], [-430, 346], [-453.6, 353], [-460.7, 327], [-472.7, 301]),
  path(1.6, [-460.7, 327], [-480, 335]),
  path(1.6, [-526, 335], [-564.5, 300]),
  path(1.6, [-453.6, 353], [-470, PARK.maxV]),
  path(1.5, [-471, PARK.minV], [-470, 102]),
  path(1.5, [-521, PARK.minV], [-521, 101]),
]); // prettier-ignore

export interface Disc {
  readonly u: number;
  readonly v: number;
  readonly r: number;
}
export const PLAZAS: readonly Disc[] = Object.freeze([
  { u: -424, v: AXIS_V, r: 11 },
  { u: -500.8, v: AXIS_V, r: 11 },
  { u: -556, v: AXIS_V, r: 10 },
]);
export const PLAYGROUND: Disc = Object.freeze({ u: -503, v: 335, r: 23 });

export interface Court {
  readonly u: number;
  readonly v: number;
  readonly wide: number;
  readonly long: number;
}
export const COURTS: readonly Court[] = Object.freeze([
  { u: -506, v: 77, wide: 16, long: 34 },
  { u: -488, v: 77, wide: 16, long: 34 },
  { u: -540, v: 77, wide: 16, long: 34 },
]);

function toPath(u: number, v: number): number {
  let nearest = Infinity;
  for (const { half, points } of PATHS) {
    for (let n = 0; n + 1 < points.length; n += 1) {
      const a = points[n];
      const b = points[n + 1];
      if (a === undefined || b === undefined) continue;
      const du = b[0] - a[0];
      const dv = b[1] - a[1];
      const t = Math.min(1, Math.max(0, ((u - a[0]) * du + (v - a[1]) * dv) / (du * du + dv * dv)));
      nearest = Math.min(nearest, Math.hypot(u - a[0] - du * t, v - a[1] - dv * t) - half);
    }
  }
  return nearest;
}

/** How far a place is from the nearest thing that is laid or built. */
export function clearance(u: number, v: number): number {
  let nearest = Math.min(u - PARK.minU, PARK.maxU - u, v - PARK.minV, PARK.maxV - v, toPath(u, v));
  for (const { u: cu, v: cv, r } of [...PLAZAS, PLAYGROUND]) {
    nearest = Math.min(nearest, Math.hypot(u - cu, v - cv) - r);
  }
  for (const { u: cu, v: cv, wide, long } of COURTS) {
    nearest = Math.min(
      nearest,
      Math.hypot(
        Math.max(0, Math.abs(u - cu) - wide / 2),
        Math.max(0, Math.abs(v - cv) - long / 2),
      ),
    );
  }
  return nearest;
}

export interface Standing {
  readonly u: number;
  readonly v: number;
  /** Heading in the plan: 0 looks down `v`, a quarter turn looks along `u`. */
  readonly turn: number;
  readonly seed: number;
}

/** Strews things over a rectangle of lawn, each with room round it. */
function strew(
  count: number,
  salt: number,
  room: number,
  apart: number,
  [minU, maxU, minV, maxV]: readonly [number, number, number, number],
  taken: Standing[],
): readonly Standing[] {
  const found: Standing[] = [];
  for (let n = 0; n < count * 12 && found.length < count; n += 1) {
    const u = minU + hash2(n, salt) * (maxU - minU);
    const v = minV + hash2(n, salt + 1) * (maxV - minV);
    if (clearance(u, v) < room) continue;
    if (taken.some((each) => Math.hypot(each.u - u, each.v - v) < apart)) continue;
    const seed = hash2(n, salt + 2);
    const one = Object.freeze({ u, v, turn: seed * Math.PI * 2, seed });
    found.push(one);
    taken.push(one);
  }
  return Object.freeze(found);
}

/** The two ends of the promenade: the priest at the top of it and the bell at the bottom. */
export const HIDALGO = Object.freeze({ u: -556, v: AXIS_V, half: 1.7 });
export const BELL = Object.freeze({ u: -424, v: AXIS_V, half: 2.2 });
/** On the pavement, at the corner of 20th and Church. */
export const HYDRANT = Object.freeze({ u: -593, v: 392 });

/** The hill in the playground, which people walk over like the rest of the ground. */
export const MOUND = Object.freeze({ u: -517, v: 341, r: 8.6, high: 2.7 });
export function moundHeight(u: number, v: number): number {
  const out = Math.hypot(u - MOUND.u, v - MOUND.v) / MOUND.r;
  return out >= 1 ? 0 : (MOUND.high * (1 + Math.cos(Math.PI * out))) / 2;
}
export const SLIDE = Object.freeze({ from: [-515.6, 341], to: [-502, 341] } as const);
export const SWINGS: Spot = Object.freeze([-494, 327] as const);
export const NET = Object.freeze({ u: -507.5, v: 322, r: 3.1 });
export const BOAT = Object.freeze({ u: -492.5, v: 344 });
/** Climbing rocks: where, and how big. */
export const ROCKS: readonly (readonly [number, number, number])[] = Object.freeze([
  [-521.5, 331, 1.2],
  [-518.6, 329.6, 0.8],
  [-511, 350.6, 1.3],
  [-508.4, 351.8, 0.9],
  [-485.4, 335, 1.1],
] as const);

const palmAt = (u: number, v: number): Standing =>
  Object.freeze({ u, v, turn: 0, seed: hash2(Math.round(u * 5), Math.round(v * 11)) });
/** The tall ones: in pairs along the promenade, and in clumps by the playground and the courts. */
export const PARK_PALMS: readonly Standing[] = Object.freeze([
  ...[-447, -471, -514, -532].flatMap((u) => [palmAt(u, AXIS_V - 14.6), palmAt(u, AXIS_V + 14.6)]),
  ...([[-530, 322], [-526, 315], [-531, 313], [-479, 350], [-476, 344], [-481, 318]] as const).map(([u, v]) => palmAt(u, v)),
  ...([[-460, 88], [-456, 82], [-463, 80], [-452, 90]] as const).map(([u, v]) => palmAt(u, v)),
]); // prettier-ignore

/** The palms were there first, and nobody lies down against one. */
const taken: Standing[] = [...PARK_PALMS];
/** From a sitter's own side, down the hill and towards the towers. */
export const VIEW_TURN = Math.PI * 0.78;

/** Two people with a frisbee, on the one long gap in the crowd of the slope. */
export const THROWERS: readonly [Spot, Spot] = Object.freeze([[-535, 287], [-528, 267]] as const); // prettier-ignore

/** Blankets: thick on the slope with the view, thinner on the lawns below. */
const FIRST_COMERS: readonly Standing[] = Object.freeze([
  ...strew(17, 101, 2.4, 6, [-560, -478, 236, 386], taken),
  ...strew(9, 131, 2.4, 8, [-558, -478, 126, 210], taken),
  ...strew(9, 151, 2.4, 8, [-468, -416, 60, 208], taken),
  ...strew(7, 171, 2.4, 8, [-460, -416, 238, 388], taken),
]);
const LAWN_DOGS: readonly Standing[] = strew(9, 201, 1.5, 4, [-468, -416, 110, 300], taken);
export const TREES: readonly Standing[] = Object.freeze([
  ...strew(26, 301, 2.2, 7, [-588, -414, 56, 210], taken),
  ...strew(20, 331, 2.2, 7, [-588, -548, 236, 392], taken),
  ...strew(16, 351, 2.2, 8, [-468, -414, 238, 392], taken),
]);

// Everybody who came later. After the trees, so that those stay where they were.
for (let n = 0; n <= 4; n += 1) {
  const [[u0, v0], [u1, v1]] = THROWERS;
  taken.push({ u: u0 + ((u1 - u0) * n) / 4, v: v0 + ((v1 - v0) * n) / 4, turn: 0, seed: 0 });
}
/** Little shades against the wind, on the slope only: that is where the afternoon is spent. */
export const TENTS: readonly Standing[] = strew(6, 401, 2.6, 6, [-560, -478, 236, 386], taken);
export const BLANKETS: readonly Standing[] = Object.freeze([
  ...FIRST_COMERS,
  ...strew(18, 421, 2.2, 4.4, [-560, -478, 236, 386], taken),
  ...strew(5, 451, 2.2, 5, [-558, -478, 126, 210], taken),
  ...strew(5, 471, 2.2, 5, [-468, -416, 60, 208], taken),
]);
export const DOGS: readonly Standing[] = Object.freeze([
  ...LAWN_DOGS,
  ...strew(5, 491, 1.5, 2.6, [-556, -482, 240, 380], taken),
]);

const along = (u: number, v: number, turn: number): Standing =>
  Object.freeze({ u, v, turn, seed: hash2(Math.round(u * 7), Math.round(v * 3)) });
/** Backs to the hill, looking out. */
export const BENCHES: readonly Standing[] = Object.freeze([
  ...[130, 160, 190, 250, 280, 310, 340, 365].map((v) => along(-559.2, v, Math.PI / 2)),
  ...[-440, -458, -486, -522, -538].flatMap((u) => [
    along(u, AXIS_V - 12.2, Math.PI),
    along(u, AXIS_V + 12.2, 0),
  ]),
  ...[-430, -452, -490].map((u) => along(u, 104.6, 0)),
]);
export const VENDORS: readonly Standing[] = Object.freeze([
  along(-424, AXIS_V - 5, 0),
  along(-428, 104.4, Math.PI),
  along(-569.6, 296, Math.PI / 2),
  along(-503, AXIS_V + 5, Math.PI),
]);

/** A row down Dolores, on the grass between its carriageways. */
export function palms(minV: number, maxV: number): readonly Standing[] {
  const found: Standing[] = [];
  for (let v = minV; v < maxV; v += 12.5) found.push(along(DOLORES_U, v, v * 1.7));
  return found;
}

/** Where the wall round the park lets people in, wherever a path or a double walk ends at it. */
const GATE_HALF = 2.6;
interface Side {
  readonly from: Spot;
  readonly to: Spot;
}
const SIDES: readonly Side[] = Object.freeze([
  { from: [PARK.minU, PARK.minV], to: [PARK.maxU, PARK.minV] },
  { from: [PARK.maxU, PARK.minV], to: [PARK.maxU, PARK.maxV] },
  { from: [PARK.maxU, PARK.maxV], to: [PARK.minU, PARK.maxV] },
  { from: [PARK.minU, PARK.maxV], to: [PARK.minU, PARK.minV] },
]);

function allGates(): readonly Spot[] {
  const gates: Spot[] = [];
  for (const { points } of PATHS) {
    for (const point of [points[0], points[points.length - 1]]) {
      if (point === undefined) continue;
      const off = Math.min(
        Math.abs(point[0] - PARK.minU),
        Math.abs(point[0] - PARK.maxU),
        Math.abs(point[1] - PARK.minV),
        Math.abs(point[1] - PARK.maxV),
      );
      if (off < 0.5) gates.push(point);
    }
  }
  return Object.freeze(gates);
}
export const GATES = allGates();

/** The low wall, in lengths short enough to follow the ground. */
export function wallPieces(): readonly Side[] {
  const pieces: Side[] = [];
  for (const { from, to } of SIDES) {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const du = (to[0] - from[0]) / long;
    const dv = (to[1] - from[1]) / long;
    const cuts = GATES.map((gate) => ({
      at: (gate[0] - from[0]) * du + (gate[1] - from[1]) * dv,
      off: Math.abs((gate[0] - from[0]) * dv - (gate[1] - from[1]) * du),
    }))
      .filter(({ at, off }) => off < 0.5 && at >= 0 && at <= long)
      .sort((a, b) => a.at - b.at);
    let start = 0;
    for (const end of [...cuts.map(({ at }) => at - GATE_HALF), long]) {
      const count = Math.ceil((end - start) / 14);
      for (let n = 0; n < count; n += 1) {
        const a = start + ((end - start) * n) / count;
        const b = start + ((end - start) * (n + 1)) / count;
        pieces.push({
          from: [from[0] + du * a, from[1] + dv * a],
          to: [from[0] + du * b, from[1] + dv * b],
        });
      }
      start = end + GATE_HALF * 2;
    }
  }
  return pieces;
}
export const WALL_HIGH_M = 0.5;
/**
 * What of it is in the way: a line down its middle, low and in short lengths. A length blocks as
 * high as its uphill end, and a jump on the spot carries nobody across the whole of the stone.
 */
const WALL_STOPS = Object.freeze({ highM: 0.2, thickM: 0.2, longM: 3 });

/** Posts across each way in: a person fits between two of them and a car does not. */
export const POSTS: readonly Spot[] = Object.freeze(
  GATES.flatMap(([u, v]) => {
    const across = Math.abs(u - PARK.minU) < 0.5 || Math.abs(u - PARK.maxU) < 0.5;
    return [-0.95, 0.95].map((off): Spot => (across ? [u, v + off] : [u + off, v]));
  }),
);

/** Everything in the park that nobody walks through. `groundAt` is `null` off our ground. */
export function parkSolids(groundAt: (x: number, z: number) => number | null): readonly Blocker[] {
  const found: Blocker[] = [];
  const box = (at: Spot, turn: number, wide: number, deep: number, high: number): void => {
    const one = standing(turnedBox(at, turn, wide, deep), high, groundAt);
    if (one !== null) found.push(one);
  };
  for (const { from, to } of wallPieces()) {
    const du = to[0] - from[0];
    const dv = to[1] - from[1];
    const long = Math.hypot(du, dv);
    const count = Math.ceil(long / WALL_STOPS.longM);
    for (let n = 0; n < count; n += 1) {
      const t = (n + 0.5) / count;
      const at: Spot = [from[0] + du * t, from[1] + dv * t];
      box(at, Math.atan2(-dv, du), long / count, WALL_STOPS.thickM, WALL_STOPS.highM);
    }
  }
  for (const post of POSTS) box(post, 0, 0.24, 0.24, 0.95);
  for (const { u, v, turn } of BENCHES) box([u, v], turn, 1.8, 0.6, 0.9);
  for (const { u, v, turn } of VENDORS) box([u, v], turn, 2, 1.1, 1.2);
  for (const { u, v } of [...TREES, ...PARK_PALMS]) box([u, v], 0, 0.5, 0.5, 4);
  box([HIDALGO.u, HIDALGO.v], 0, 3.4, 3.4, 5);
  box([BELL.u, BELL.v], 0, 3, 4.6, 4);
  box([HYDRANT.u, HYDRANT.v], 0, 0.4, 0.4, 0.9);
  box([BOAT.u, BOAT.v], 0, 6.4, 2.4, 1.4);
  for (const [u, v, size] of ROCKS) box([u, v], 0, size * 1.6, size * 1.6, size * 0.8);
  for (const [u, v] of PLAY_POSTS) box([u, v], 0, 0.5, 0.5, 3);
  return found;
}

/** What stands up in the playground: the feet of the swings, the mast, and the gate of the slide. */
const PLAY_POSTS: readonly Spot[] = Object.freeze([
  [SWINGS[0] - 3.4, SWINGS[1]], [SWINGS[0] + 3.4, SWINGS[1]], [NET.u, NET.v],
] as const); // prettier-ignore
