/**
 * The freeway, the airport loop, and the ground they are cut into.
 *
 * Each road is one curve sampled every 20 m. The same samples draw it, level the hills under
 * it, answer whether a point is on it and give the traffic its lines.
 */

import type { RoadLine } from '../runtime/world-layer.js';

import { FOOT_Z } from '../outer/ground.js';
import { smoothstep, wildHeight, type Grading } from './land.js';
import { JOINT, RING, RING_HALF } from './site.js';

export interface RoadPoint {
  readonly x: number;
  readonly z: number;
  /** Unit vector the way the samples run. */
  readonly dx: number;
  readonly dz: number;
  /** Metres from the start. */
  readonly s: number;
  readonly half: number;
  readonly y: number;
}

export type RouteId = 'freeway' | 'ring' | 'south';

export interface Route {
  readonly id: RouteId;
  readonly points: readonly RoadPoint[];
  readonly lift: number;
}

type Spot = readonly [number, number];

/** One spot lies on the line where the city ends: what is drawn begins there, and not in the grass behind it. */
const FREEWAY: readonly Spot[] = Object.freeze([
  [2118.3, 7793], [2132.1, FOOT_Z], [2190, 8100], [2340, 9000], [2420, 9910], [2540, 10900], [2560, 11650], [2350, 12330],
  [1980, 12930], [1690, 13560], [1430, 14350], [1330, 15200], [1370, 16000], [1490, 16700],
  [1760, 17400], [2030, 17860], [2090, 18010], [2160, 18120], [2250, 18160], [2360, 18160],
] as const); // prettier-ignore

/** 101 carries on to San Jose. Not today. */
const SOUTH: readonly Spot[] = Object.freeze([
  [1500, 16740], [1610, 17060], [1680, 17380], [1710, 17700], [1715, 18000], [1715, 18260],
] as const); // prettier-ignore

export const LANE_M = 3.8;
export const FREEWAY_HALF = 14;
/** Metres before the loop where three lanes each way become two. */
const NARROWS_M = 420;
const SAMPLE_M = 20;
/**
 * The real 101 comes in with four lanes each way and grass between them, wider than ours: over so
 * many metres of ours it draws in.
 */
const ARRIVES = Object.freeze({ half: 19, fromS: 90, toS: 290 });
/** Where it does, between the halves of the real one: traffic changes from its streets to ours. */
const ENTRY = Object.freeze({ x: 2132.1, z: FOOT_Z });
/** The lanes from the kerb inwards, as they lie over there. */
const TAKES_OVER = Object.freeze({ offsets: Object.freeze([13.7, 8.4, 5.2]), overM: 260 });
/** How far from a road the hills are still being pulled towards it. */
const REACH_M = 230;

function catmull(a: number, b: number, c: number, d: number, t: number): number {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

/** A smooth curve through the spots, sampled evenly enough to drive on. */
export function curveThrough(spots: readonly Spot[], stepM: number): Spot[] {
  const out: Spot[] = [];
  for (let i = 0; i + 1 < spots.length; i += 1) {
    const b = spots[i];
    const c = spots[i + 1];
    if (b === undefined || c === undefined) continue;
    // Mirrored past the ends, so the first and last stretch leave straight.
    const a = spots[i - 1] ?? [2 * b[0] - c[0], 2 * b[1] - c[1]];
    const d = spots[i + 2] ?? [2 * c[0] - b[0], 2 * c[1] - b[1]];
    const steps = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / stepM));
    for (let k = 0; k < steps; k += 1) {
      const t = k / steps;
      out.push([catmull(a[0], b[0], c[0], d[0], t), catmull(a[1], b[1], c[1], d[1], t)]);
    }
  }
  const last = spots[spots.length - 1];
  if (last !== undefined) out.push(last);
  return out;
}

/** The loop: from the joint south, east, north past the doors and back round. */
function ringSpots(): Spot[] {
  const { minX, maxX, minZ, maxZ, corner } = RING;
  const out: Spot[] = [];
  const straight = (x0: number, z0: number, x1: number, z1: number): void => {
    const steps = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / SAMPLE_M));
    for (let k = 0; k < steps; k += 1) {
      out.push([x0 + ((x1 - x0) * k) / steps, z0 + ((z1 - z0) * k) / steps]);
    }
  };
  const bend = (cx: number, cz: number, from: number): void => {
    for (let k = 0; k < 6; k += 1) {
      const angle = from - (k / 6) * (Math.PI / 2);
      out.push([cx + Math.cos(angle) * corner, cz + Math.sin(angle) * corner]);
    }
  };
  straight(minX, JOINT.z, minX, maxZ - corner);
  bend(minX + corner, maxZ - corner, Math.PI);
  straight(minX + corner, maxZ, maxX - corner, maxZ);
  bend(maxX - corner, maxZ - corner, Math.PI / 2);
  straight(maxX, maxZ - corner, maxX, minZ + corner);
  bend(maxX - corner, minZ + corner, 0);
  straight(maxX - corner, minZ, minX + corner, minZ);
  bend(minX + corner, minZ + corner, -Math.PI / 2);
  straight(minX, minZ + corner, minX, JOINT.z);
  out.push([minX, JOINT.z]);
  return out;
}

function survey(spots: readonly Spot[], halfAt: (s: number, total: number) => number): RoadPoint[] {
  const lengths = [0];
  for (let i = 1; i < spots.length; i += 1) {
    const a = spots[i - 1] ?? [0, 0];
    const b = spots[i] ?? a;
    lengths.push((lengths[i - 1] ?? 0) + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = lengths[lengths.length - 1] ?? 0;
  const wild = spots.map(([x, z]) => wildHeight(x, z));
  return spots.map(([x, z], i) => {
    const before = spots[Math.max(0, i - 1)] ?? [x, z];
    const after = spots[Math.min(spots.length - 1, i + 1)] ?? [x, z];
    const long = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
    // The average of the hills either side, which is what a cutting and an embankment are.
    const reach = Math.min(12, i, spots.length - 1 - i);
    let sum = 0;
    for (let k = i - reach; k <= i + reach; k += 1) sum += wild[k] ?? 0;
    const s = lengths[i] ?? 0;
    return Object.freeze({
      x,
      z,
      dx: (after[0] - before[0]) / long,
      dz: (after[1] - before[1]) / long,
      s,
      half: halfAt(s, total),
      y: Math.max(3, sum / (2 * reach + 1)),
    });
  });
}

/** What {@link Routes.near} found. One object, rewritten by every call. */
export interface NearRoad {
  route: Route;
  /** Index of the sample before the nearest point. */
  index: number;
  distance: number;
  /** Signed: positive to the right of the way the samples run. */
  across: number;
  s: number;
  half: number;
  y: number;
}

export interface Routes {
  readonly freeway: Route;
  readonly ring: Route;
  readonly south: Route;
  readonly all: readonly Route[];
  /** The road nearest a point by its edge, or `null` with none within reach. */
  near(x: number, z: number): NearRoad | null;
  readonly grade: Grading;
  readonly lines: readonly RoadLine[];
}

const BUCKET_M = 200;

export function createRoutes(): Routes {
  const freeway: Route = Object.freeze({
    id: 'freeway',
    lift: 0.14,
    points: Object.freeze(
      survey(curveThrough(FREEWAY, SAMPLE_M), (s, total) =>
        s < ARRIVES.toS
          ? ARRIVES.half -
            (ARRIVES.half - FREEWAY_HALF) * smoothstep(ARRIVES.fromS, ARRIVES.toS, s)
          : FREEWAY_HALF -
            (FREEWAY_HALF - RING_HALF) * smoothstep(NARROWS_M + 60, NARROWS_M - 60, total - s),
      ),
    ),
  });
  const ring: Route = Object.freeze({
    id: 'ring',
    lift: 0.12,
    points: Object.freeze(survey(ringSpots(), () => RING_HALF)),
  });
  const south: Route = Object.freeze({
    id: 'south',
    lift: 0.1,
    points: Object.freeze(survey(curveThrough(SOUTH, SAMPLE_M), () => 8.5)),
  });
  const all = Object.freeze([freeway, ring, south]);

  // Every stretch is filed under each bucket it can reach, so a lookup reads one bucket.
  const buckets = new Map<number, (readonly [Route, number])[]>();
  const keyOf = (bx: number, bz: number): number => (bz + 500) * 4096 + bx + 1000;
  for (const route of all) {
    for (let i = 0; i + 1 < route.points.length; i += 1) {
      const a = route.points[i];
      const b = route.points[i + 1];
      if (a === undefined || b === undefined) continue;
      const fromX = Math.floor((Math.min(a.x, b.x) - REACH_M) / BUCKET_M);
      const toX = Math.floor((Math.max(a.x, b.x) + REACH_M) / BUCKET_M);
      const fromZ = Math.floor((Math.min(a.z, b.z) - REACH_M) / BUCKET_M);
      const toZ = Math.floor((Math.max(a.z, b.z) + REACH_M) / BUCKET_M);
      for (let bz = fromZ; bz <= toZ; bz += 1) {
        for (let bx = fromX; bx <= toX; bx += 1) {
          const key = keyOf(bx, bz);
          const list = buckets.get(key);
          if (list === undefined) buckets.set(key, [[route, i]]);
          else list.push([route, i]);
        }
      }
    }
  }

  const found: NearRoad = { route: freeway, index: 0, distance: 0, across: 0, s: 0, half: 0, y: 0 };

  function near(x: number, z: number): NearRoad | null {
    const list = buckets.get(keyOf(Math.floor(x / BUCKET_M), Math.floor(z / BUCKET_M)));
    if (list === undefined) return null;
    let best = Infinity;
    for (const entry of list) {
      const { points } = entry[0];
      const a = points[entry[1]];
      const b = points[entry[1] + 1];
      if (a === undefined || b === undefined) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const lengthSq = dx * dx + dz * dz;
      const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / lengthSq));
      const offX = x - a.x - dx * t;
      const offZ = z - a.z - dz * t;
      const distance = Math.sqrt(offX * offX + offZ * offZ);
      const half = a.half + (b.half - a.half) * t;
      if (distance - half < best) {
        best = distance - half;
        found.route = entry[0];
        found.index = entry[1];
        found.distance = distance;
        found.across = offZ * dx - offX * dz > 0 ? distance : -distance;
        found.s = a.s + (b.s - a.s) * t;
        found.half = half;
        found.y = a.y + (b.y - a.y) * t;
      }
    }
    return best < REACH_M ? found : null;
  }

  const lineOf = (
    points: readonly { readonly x: number; readonly z: number }[],
    lanesEachWay: number,
    laneWidthM: number,
    speedMps: number,
  ): RoadLine =>
    Object.freeze({
      points: Object.freeze(points.map(({ x, z }) => Object.freeze({ x, z }))),
      lanesEachWay,
      laneWidthM,
      speedMps,
    });
  const total = freeway.points[freeway.points.length - 1]?.s ?? 0;
  const narrow = freeway.points.findIndex((point) => point.s > total - NARROWS_M);

  return {
    freeway,
    ring,
    south,
    all,
    near,
    grade(x, z) {
      const road = near(x, z);
      if (road === null || road.route.id === 'ring') return null;
      // A cell is 40 m, so its far corner can be 57 m past the edge of the road it carries.
      return { y: road.y, share: 1 - smoothstep(road.half + 58, REACH_M, road.distance) };
    },
    lines: Object.freeze([
      Object.freeze({
        ...lineOf(
          [ENTRY, ...freeway.points.slice(0, narrow + 1).filter(({ z }) => z > ENTRY.z + 5)],
          3,
          LANE_M,
          27,
        ),
        startsAt: TAKES_OVER,
      }),
      lineOf(freeway.points.slice(narrow), 2, 3.6, 14),
      lineOf(ring.points, 2, 3.6, 9),
    ]),
  };
}
