/**
 * The long thin things beside the road: the concrete down the middle, the sound walls behind the
 * houses, and what closes 101 to the south. Drawn and bumped into from the same list.
 */

import { FOOT_Z } from '../outer/ground.js';
import type { Blocker } from '../world/blockers.js';

import type { Land } from './land.js';
import type { RoadPoint, Route, Routes } from './routes.js';
import type { Town } from './town.js';

export interface Fence {
  readonly kind: 'divider' | 'sound' | 'closed';
  readonly ax: number;
  readonly az: number;
  readonly ay: number;
  readonly bx: number;
  readonly bz: number;
  readonly by: number;
  readonly thick: number;
  readonly high: number;
  readonly box: Blocker;
}

export interface Fences {
  readonly all: readonly Fence[];
  collect(x: number, z: number, radiusM: number, out: Blocker[]): void;
}

const CELL = 200;
const SOUND_OUT_M = 5;
/** Between the open lanes and the end of the barrier across the closed ones. */
const CLEAR_M = 4;

/** The concrete down the middle starts once the model's own road has let go of ours. */
function hasDivider(point: RoadPoint, route: Route): boolean {
  const total = route.points[route.points.length - 1]?.s ?? 0;
  return point.s > 120 && point.s < total - 90;
}

export function createFences(land: Land, routes: Routes, town: Town): Fences {
  const all: Fence[] = [];
  const buckets = new Map<number, Blocker[]>();

  function put(
    kind: Fence['kind'],
    ax: number,
    az: number,
    bx: number,
    bz: number,
    thick: number,
    solid: number,
    high: number,
  ): void {
    const long = Math.hypot(bx - ax, bz - az) || 1;
    // Outside lies on the (dz, -dx) side of every wall, going round.
    const nx = ((bz - az) / long) * (solid / 2);
    const nz = (-(bx - ax) / long) * (solid / 2);
    const corners = [
      [ax + nx, az + nz],
      [bx + nx, bz + nz],
      [bx - nx, bz - nz],
      [ax - nx, az - nz],
    ] as const;
    const outline = new Float64Array(16);
    corners.forEach(([x, z], n) => {
      const next = corners[(n + 1) % 4] ?? corners[0];
      outline.set([x, z, next[0], next[1]], n * 4);
    });
    const xs = corners.map(([x]) => x);
    const zs = corners.map(([, z]) => z);
    const ay = land.groundAt(ax, az);
    const by = land.groundAt(bx, bz);
    const box: Blocker = Object.freeze({
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
      maxY: Math.max(ay, by) + high,
      outline,
    });
    all.push({ kind, ax, az, ay, bx, bz, by, thick, high, box });
    const key = Math.floor((ax + bx) / 2 / CELL) * 4096 + Math.floor((az + bz) / 2 / CELL);
    const bucket = buckets.get(key);
    if (bucket === undefined) buckets.set(key, [box]);
    else bucket.push(box);
  }

  const { freeway, south } = routes;
  for (let n = 0; n + 1 < freeway.points.length; n += 1) {
    const a = freeway.points[n];
    const b = freeway.points[n + 1];
    if (a === undefined || b === undefined || a.z < FOOT_Z) continue;
    if (hasDivider(a, freeway)) put('divider', a.x, a.z, b.x, b.z, 0.6, 1, 1.1);
    if (a.s < 260) continue;
    for (const side of [-1, 1]) {
      const ax = a.x - a.dz * side * (a.half + SOUND_OUT_M);
      const az = a.z + a.dx * side * (a.half + SOUND_OUT_M);
      const bx = b.x - b.dz * side * (b.half + SOUND_OUT_M);
      const bz = b.z + b.dx * side * (b.half + SOUND_OUT_M);
      const midX = (ax + bx) / 2 - a.dz * side * 55;
      const midZ = (az + bz) / 2 + a.dx * side * 55;
      if (!town.homesAt(midX, midZ) || town.streetAt(ax, az) || town.streetAt(bx, bz)) continue;
      if (town.streetAt((ax + bx) / 2, (az + bz) / 2)) continue;
      put('sound', ax, az, bx, bz, 0.35, 1, 3.4);
    }
  }
  // Where the old road has let go of ours: any nearer and it would close the open lanes as well.
  const last = south.points.find((here) =>
    freeway.points.every(
      (open) => Math.hypot(open.x - here.x, open.z - here.z) > open.half + here.half + CLEAR_M,
    ),
  );
  if (last !== undefined) {
    const reach = last.half + 1;
    put(
      'closed',
      last.x - last.dz * reach,
      last.z + last.dx * reach,
      last.x + last.dz * reach,
      last.z - last.dx * reach,
      0.5,
      1,
      1.1,
    );
  }

  return {
    all,
    collect(x, z, radiusM, out) {
      const fromI = Math.floor((x - radiusM - 12) / CELL);
      const toI = Math.floor((x + radiusM + 12) / CELL);
      const fromJ = Math.floor((z - radiusM - 12) / CELL);
      const toJ = Math.floor((z + radiusM + 12) / CELL);
      for (let i = fromI; i <= toI; i += 1) {
        for (let j = fromJ; j <= toJ; j += 1) {
          for (const box of buckets.get(i * 4096 + j) ?? []) {
            if (
              box.minX - radiusM < x &&
              box.maxX + radiusM > x &&
              box.minZ - radiusM < z &&
              box.maxZ + radiusM > z
            )
              out.push(box);
          }
        }
      }
    },
  };
}
