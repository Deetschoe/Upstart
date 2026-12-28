/**
 * The land behind the wharf, for as long as nobody else has put any there, and the way back out
 * of the water for whoever falls in.
 */

import type { PlaceBuilder } from '../places/place-builder.js';
import type { WorldHost, WorldPose } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import type { Origin } from '../sights/shapes.js';
import { lay } from './decking.js';
import { isWithin, SHORE, SHORE_BACK_Z, SHORE_Y, WATER_Y, type Spot2 } from './wharf-plan.js';

/** Where the city that is always there begins, and where its slope has run out. */
const EDGE_Z = -2945;
const FLAT_Z = -3140;
/** Places that are land in every version of this shore. Under water they mean there is none. */
const PROBES: readonly Spot2[] = Object.freeze([
  [340, -3230],
  [560, -3260],
  [860, -3190],
] as const);
/** The road along the water, by the middle of it. */
const ROAD: readonly Spot2[] = Object.freeze([
  [-140, -3240],
  [150, -3240],
  [296, -3266],
  [439, -3289],
  [575, -3308],
  [663, -3291],
  [737, -3277],
  [893, -3252],
  [995, -3199],
  [1012, -3190],
] as const);
const ROAD_HALF = 7;

const LAND: readonly Spot2[] = Object.freeze([
  ...SHORE,
  [1012, SHORE_BACK_Z] as const,
  [-140, SHORE_BACK_Z] as const,
]);

export interface Shore {
  /** Height of this ground, or null where it is not. */
  landAt(x: number, z: number): number | null;
  isRoad(x: number, z: number): boolean;
}

/** Whether the city has land of its own here. */
export const isBare = (host: WorldHost): boolean =>
  PROBES.every(([x, z]) => host.groundAt(x, z) < WATER_Y + 0.6);

/** Where the road is at an x, or null beside it. */
function roadZ(x: number): number {
  for (let i = 0; i + 1 < ROAD.length; i += 1) {
    const [p, q] = [ROAD[i] ?? [0, 0], ROAD[i + 1] ?? [0, 0]];
    if (x <= q[0]) return p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]);
  }
  return ROAD.at(-1)?.[1] ?? 0;
}

export function* layShore(host: WorldHost, b: PlaceBuilder, at: Origin): Building<Shore> {
  const edge: number[] = [];
  for (let x = -140; x <= 1040; x += 20) edge.push(Math.max(SHORE_Y, host.streetAt(x, EDGE_Z)));
  const heightAt = (x: number, z: number): number => {
    const i = Math.max(0, Math.min(edge.length - 2, Math.floor((x + 140) / 20)));
    const t = Math.max(0, Math.min(1, (x + 140) / 20 - i));
    const top = (edge[i] ?? SHORE_Y) * (1 - t) + (edge[i + 1] ?? SHORE_Y) * t;
    const s = Math.max(0, Math.min(1, (z - FLAT_Z) / (SHORE_BACK_Z - FLAT_Z)));
    return SHORE_Y + (top - SHORE_Y) * s * s * (3 - 2 * s);
  };
  const ring = LAND.map(([x, z]): Spot2 => [x - at.x, z - at.z]);
  yield* lay(b, ring, 40, { hex: 0xb9b2a3 }, (x, z) => heightAt(x + at.x, z + at.z) - at.y);
  const strip: Spot2[] = [
    ...ROAD.map(([x, z]): Spot2 => [x - at.x, z - ROAD_HALF - at.z]),
    ...[...ROAD].reverse().map(([x, z]): Spot2 => [x - at.x, z + ROAD_HALF - at.z]),
  ];
  yield* lay(b, strip, 40, { hex: 0x6d6c6a }, () => SHORE_Y - at.y + 0.03);
  // The wall down to the water.
  for (let i = 0; i + 1 < SHORE.length; i += 1) {
    const [p, q] = [SHORE[i] ?? [0, 0], SHORE[i + 1] ?? [0, 0]];
    const [low, high] = [WATER_Y - 1 - at.y, SHORE_Y - at.y];
    const [x0, z0, x1, z1] = [p[0] - at.x, p[1] - at.z, q[0] - at.x, q[1] - at.z];
    b.quad([x1, low, z1], [x0, low, z0], [x0, high, z0], [x1, high, z1], { hex: 0x8e887b });
  }
  return {
    landAt: (x, z) => (isWithin(LAND, x, z) ? heightAt(x, z) : null),
    isRoad: (x, z) => Math.abs(z - roadZ(x)) < ROAD_HALF && isWithin(LAND, x, z),
  };
}

/** Somewhere dry to climb out onto from the water, no farther than an arm and a leg. */
export function wayOut(
  dryAt: (x: number, z: number) => number | null,
  x: number,
  z: number,
): { readonly to: WorldPose; readonly y: number } | null {
  let best: { to: WorldPose; y: number } | null = null;
  for (let reach = 1.2; reach < 4.6 && best === null; reach += 0.8) {
    for (let i = 0; i < 16; i += 1) {
      const turn = (i / 16) * Math.PI * 2;
      const [ox, oz] = [x + Math.sin(turn) * reach, z + Math.cos(turn) * reach];
      const [ix, iz] = [ox + Math.sin(turn) * 0.9, oz + Math.cos(turn) * 0.9];
      const y = dryAt(ix, iz);
      if (dryAt(ox, oz) === null || y === null || (best !== null && best.y <= y)) continue;
      best = { to: { x: ix, z: iz, headingRad: turn }, y };
    }
  }
  return best;
}
