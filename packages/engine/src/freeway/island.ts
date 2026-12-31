/**
 * Yerba Buena Island as one stands on it: the real hill (heights of the USGS), and cut into it the
 * hollow for the loop, the way in from the bridge and the view from the lookout.
 *
 * It is a net of squares in metres of the bridge (`./bay-line.ts`). What is drawn
 * (`../sights/yerba-buena.ts`) and what is stood on both read the same one, so nobody wades in it.
 */

import { BRIDGE, LOOP, VISTA, loopAt, lowerAt, toBridge, vistaAt, vistaY } from './bay-line.js';
import { BAY } from './plan.js';

/** The bore of the tunnel to Oakland, straight on from the far side of the loop. */
export const TUNNEL = Object.freeze({
  mouthX: 2440,
  endX: 2458,
  /** Behind its front the hill closes over it from here on. */
  roofX: 2446,
  halfM: 12,
  /** As high as the road that passes it. */
  y: loopAt(BAY.loop.longM / 2),
});

const xs = [1990, 2020, 2050, 2100, 2150, 2200, 2250, 2300, 2350, 2400, 2450, 2500, 2550, 2600, 2650, 2700, 2750, 2800, 2900, 3000, 3150]; // prettier-ignore
const zs = [-1040, -960, -870, -780, -700, -600, -500, -400, -300, -250, -200, -150, -100, -50, 0, 50, 100, 150, 200, 250, 300, 350, 400, 460]; // prettier-ignore
/** Over the bay, a row for every one of `zs` and a number for every one of `xs`. */
const HILL = [
  // The flat neck of land over to Treasure Island, which itself is drawn by `../bay/far-land.ts`.
  [-4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -4],
  [-4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -2, 2, 3, 3, 3, 3, 3, 3, 3, -3, -4],
  [-4, -4, -4, -4, -4, -4, -4, -4, -3, 0, 2, 3, 3, 3, 3, 3, 3, 2, 0, -4, -4],
  [-4, -4, -4, -4, -3, 1, 3, 3, 3, 3, 3, 3, 3, 3, 1, -2, -4, -4, -4, -4, -4],
  [-4, -4, -3, 3, 5, 6, 6, 5, 4, 3, 2, 0, -3, -4, -4, -4, -4, -4, -4, -4, -4],
  [-4, -3, 1, 9, 16, 17, 14, 11, 8, 5, 2, 0, -3, -4, -4, -4, -4, -4, -4, -4, -4],
  [-4, -1, 6, 24, 39, 41, 38, 32, 20, 6, 0, -3, -4, -4, -4, -4, -4, -4, -4, -4, -4],
  [-4, 0, 14, 46, 69, 67, 60, 53, 32, 10, 2, 1, -2, -4, -4, -4, -4, -4, -4, -4, -4],
  [-4, 1, 22, 58, 81, 85, 84, 69, 47, 25, 12, 5, 0, 1, 4, 4, 1, -2, -4, -4, -4],
  [-4, 1, 24, 60, 81, 88, 86, 76, 60, 44, 28, 16, 8, 10, 7, 7, 5, 1, -3, -4, -4],
  [-4, 1, 22, 56, 75, 84, 81, 79, 73, 58, 42, 33, 26, 22, 17, 14, 11, 5, 0, -4, -4],
  [-4, 1, 20, 52, 69, 79, 85, 86, 79, 69, 63, 55, 44, 38, 26, 26, 17, 10, 5, 0, -4],
  [-4, 0, 16, 44, 63, 76, 88, 92, 84, 75, 67, 60, 51, 43, 31, 25, 19, 14, 10, 5, -4],
  [-4, 0, 13, 41, 57, 69, 82, 96, 88, 79, 70, 61, 52, 44, 35, 28, 21, 15, 11, 6, -4],
  [-4, 0, 11, 37, 49, 60, 76, 92, 88, 80, 68, 58, 50, 42, 30, 23, 18, 14, 10, 6, -4],
  [-4, -1, 7, 28, 43, 48, 71, 89, 88, 78, 65, 55, 48, 35, 21, 15, 9, 8, 7, 4, -4],
  [-4, -3, 1, 9, 19, 35, 60, 79, 85, 74, 62, 52, 39, 25, 12, 6, 5, 4, 3, 0, -4],
  [-4, -4, -3, 1, 4, 23, 47, 64, 71, 66, 55, 44, 30, 16, 4, 3, 2, 1, 0, -3, -4],
  [-4, -4, -4, 0, 3, 10, 31, 47, 59, 54, 43, 36, 25, 12, 3, 2, 1, 0, -3, -4, -4],
  [-4, -4, -4, 0, 3, 5, 15, 31, 45, 42, 31, 24, 18, 7, 2, 0, -2, -4, -4, -4, -4],
  [-4, -4, -4, -1, 2, 4, 6, 18, 35, 29, 19, 13, 6, 2, 0, -3, -4, -4, -4, -4, -4],
  [-4, -4, -4, -3, 0, 2, 3, 8, 24, 15, 9, 7, 2, 0, -3, -4, -4, -4, -4, -4, -4],
  [-4, -4, -4, -4, -3, 0, 0, 4, 12, 6, 1, 1, 0, -3, -4, -4, -4, -4, -4, -4, -4],
  [-4, -4, -4, -4, -4, -4, -4, -4, -3, -4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -4],
] as const; // prettier-ignore

/** Which two of a rising list a number lies between, and how far on from the first of them. */
function between(list: ArrayLike<number>, at: number): readonly [index: number, share: number] {
  let [low, high] = [0, list.length - 2];
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if ((list[mid] ?? Infinity) <= at) low = mid;
    else high = mid - 1;
  }
  const [a, b] = [list[low] ?? 0, list[low + 1] ?? 1];
  return [low, Math.min(1, Math.max(0, (at - a) / (b - a)))];
}

function reliefAt(x: number, z: number): number {
  const [i, u] = between(xs, x);
  const [k, v] = between(zs, z);
  const row = (n: number): number => {
    const a = HILL[n]?.[i] ?? -4;
    return a + ((HILL[n]?.[i + 1] ?? -4) - a) * u;
  };
  const low = row(k);
  const flat = low + (row(k + 1) - low) * v;
  const rough = Math.sin(x * 0.071 + z * 0.043) + Math.sin(x * 0.031 - z * 0.083);
  return flat + rough * Math.min(1.7, Math.max(0, flat) * 0.09);
}

/** So far under a road the ground lies beside it, and so far out it stays there. */
const BELOW_M = 1;
const VERGE_M = 3;
const [CUT, GARDEN, LOOKING] = [1.15, 0.12, -0.26];
/** The view goes down no further than over so many metres. */
const VIEW_M = 32;
/** What is less than this from a road is cut, and beyond it the hill is what it always was. */
const REACH_M = 90;

interface Bed {
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly half: number;
  readonly is: 'road' | 'lookout' | 'tunnel';
}

function* beds(): Generator<Bed> {
  for (let x = 2090; x <= LOOP.x; x += 6) yield { x, z: 0, y: lowerAt(x), half: 10.1, is: 'road' };
  for (const { x, z, y, ground, half } of BAY.loop.stations) {
    if (ground > 0) yield { ...toBridge(x, z), y, half, is: 'road' };
  }
  const midM = (VISTA.innerM + VISTA.outerM) / 2;
  for (let step = VISTA.to; step <= VISTA.from; step += 1) {
    yield { ...vistaAt(midM, step), y: vistaY(step), half: VISTA.outerM - midM, is: 'lookout' };
  }
  for (let x = LOOP.midX + 60; x < TUNNEL.mouthX - 8; x += 5) {
    yield { x, z: 0, y: TUNNEL.y, half: TUNNEL.halfM, is: 'tunnel' };
  }
}

/** How much a place lies in the view from the lookout, over the city and out to the Golden Gate. */
export function viewAt(x: number, z: number): number {
  const turn = (Math.atan2(LOOP.x - x, VISTA.z - z) * 180) / Math.PI;
  const ease = (t: number): number => Math.min(1, Math.max(0, t));
  return ease((turn + 8) / 26) * ease((160 - turn) / 26);
}

function heightAt(roads: readonly Bed[], x: number, z: number): number {
  let least = reliefAt(x, z);
  const isInside = Math.hypot(x - LOOP.midX, z) < LOOP.radiusM;
  const view = viewAt(x, z);
  let beside = Infinity;
  for (const { x: bx, z: bz, y, half, is } of roads) {
    const out = Math.max(0, Math.hypot(x - bx, z - bz) - half - VERGE_M);
    if (out > REACH_M || (is === 'tunnel' && x >= TUNNEL.roofX)) continue;
    // Level under all of the lookout, and only beyond its rail down into the view.
    if (is === 'lookout') beside = Math.min(beside, out);
    else least = Math.min(least, y - BELOW_M + (isInside ? GARDEN : CUT) * out);
  }
  if (beside < REACH_M) {
    const slope = isInside ? GARDEN : CUT + (LOOKING - CUT) * view;
    const out = slope < 0 ? Math.min(beside, VIEW_M) : beside;
    least = Math.min(least, vistaY(0) - BELOW_M + slope * out);
  }
  return x < TUNNEL.roofX ? least : Math.max(least, overTunnel(x, z));
}

/** So high over the road the hill is laid on top of the bore, and falls off from there. */
const ROOF_M = 16.5;
const overTunnel = (x: number, z: number): number =>
  TUNNEL.y +
  ROOF_M -
  0.5 * Math.hypot(Math.max(0, Math.abs(z) - 17), Math.max(0, x - TUNNEL.endX - 14));

/** Numbers from one to the other, the second as well. */
const steps = (from: number, to: number, by: number): number[] =>
  Array.from({ length: Math.round((to - from) / by) + 1 }, (_, n) => from + n * by);

/** The lines of the net: close together round the loop, and wide apart on the rest of the hill. */
export const NET = Object.freeze({
  xs: Object.freeze([1990, 2020, 2050, 2080, 2110, 2135, 2160, 2180, ...steps(2194, 2458, 6), 2470, 2485, 2505, 2530, 2560, 2600, 2650, 2700, 2760, 2830, 2910, 3000, 3150]), // prettier-ignore
  zs: Object.freeze([-1040, -960, -870, -780, -700, -620, -550, -490, -430, -370, -320, -275, -235, -200, -170, -145, -125, ...steps(-108, 90, 6), 105, 125, 150, 180, 215, 255, 300, 350, 400, 460]), // prettier-ignore
});

let net: Float32Array | null = null;
/** Lays the hill a few rows at a time, for whoever has a frame to keep. */
export function* layHill(): Generator<void, Float32Array, void> {
  if (net !== null) return net;
  const roads = [...beds()];
  const laid = new Float32Array(NET.xs.length * NET.zs.length);
  for (const [k, z] of NET.zs.entries()) {
    NET.xs.forEach((x, i) => (laid[k * NET.xs.length + i] = heightAt(roads, x, z)));
    if (k % 5 === 4) yield;
  }
  net ??= laid;
  return net;
}
/** Heights of all corners, row after row of the ones with the same `z`. Laid once. */
export function hillNet(): Float32Array {
  const work = layHill();
  let piece = work.next();
  while (piece.done !== true) piece = work.next();
  return piece.value;
}

const FAR_X = NET.xs.at(-1) ?? 0;
const FAR_Z = NET.zs.at(-1) ?? 0;

/** The ground of the island at a place in metres of the bridge, or `null` where there is water. */
export function hillAt(x: number, z: number): number | null {
  if (x < (NET.xs[0] ?? 0) || x > FAR_X || z < (NET.zs[0] ?? 0) || z > FAR_Z) return null;
  const heights = net ?? hillNet();
  const wide = NET.xs.length;
  const [i, u] = between(NET.xs, x);
  const [k, v] = between(NET.zs, z);
  const at = (di: number, dk: number): number => heights[(k + dk) * wide + i + di] ?? -4;
  // As the two triangles lie that are drawn there.
  const [a, c] = [at(0, 0), at(1, 1)];
  const y = u > v ? a + (at(1, 0) - a) * u + (c - at(1, 0)) * v : a + (at(0, 1) - a) * v + (c - at(0, 1)) * u; // prettier-ignore
  return y > 0 ? y : null;
}

/** The same for a place in the world. */
export function islandAt(x: number, z: number): number | null {
  if (Math.hypot(x - BRIDGE.at.x, z - BRIDGE.at.z) < 1900) return null;
  const at = toBridge(x, z);
  return hillAt(at.x, at.z);
}
