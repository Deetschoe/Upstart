/**
 * Who the player means when they hold the focus button.
 *
 * The nearest person is often not the one being looked at, so a few degrees off the middle count
 * the same as a step further away. Whoever is held already is kept until they are clearly gone:
 * a marker that hops between two people in a chat is worse than one on the wrong one.
 */

import type { Blocker } from '../world/blockers.js';

export interface FocusView {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Where the camera looks, which is what "ahead" means to the player. */
  readonly headingRad: number;
}

export interface FocusCandidate {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export const FOCUS_REACH_M = 9;
const FOCUS_ARC_RAD = Math.PI / 3;
const KEEP_REACH_M = 11;
const KEEP_ARC_RAD = 1.75;
/** Further up or down than this and they are on another floor, or up another street. */
const FOCUS_UP_M = 2.2;
/** What a whole radian off the middle costs, in metres. */
const OFF_CENTRE_M = 5;
/** This close they are being stood on, and which way they are says nothing. */
const TOUCHING_M = 0.7;

/** How far this one is from being the one meant, or `null` when they are not in it at all. */
export function focusScore(
  view: FocusView,
  { x, y, z }: FocusCandidate,
  kept: boolean,
): number | null {
  const dx = x - view.x;
  const dz = z - view.z;
  const apart = Math.hypot(dx, dz);
  if (apart > (kept ? KEEP_REACH_M : FOCUS_REACH_M) || Math.abs(y - view.y) > FOCUS_UP_M) {
    return null;
  }
  if (apart < TOUCHING_M) return apart;
  const turn = Math.atan2(dx, dz) - view.headingRad;
  const off = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
  if (off > (kept ? KEEP_ARC_RAD : FOCUS_ARC_RAD)) return null;
  return apart + off * OFF_CENTRE_M;
}

/** The one meant, out of these. `kept` stays for as long as they are still in reach. */
export function pickFocus<T extends FocusCandidate>(
  view: FocusView,
  people: Iterable<T>,
  kept: T | null,
): T | null {
  let best: T | null = null;
  let bestScore = Infinity;
  for (const who of people) {
    const score = focusScore(view, who, who === kept);
    if (score === null) continue;
    if (who === kept) return who;
    if (score < bestScore) {
      bestScore = score;
      best = who;
    }
  }
  return best;
}

/** Lower than this somebody can be seen over it. */
const SEE_OVER_M = 1.3;

/** Whether one of these walls stands between the two. Somebody behind a corner is not ahead. */
export function isHidden(
  view: FocusView,
  { x, z }: FocusCandidate,
  walls: readonly Blocker[],
): boolean {
  const dx = x - view.x;
  const dz = z - view.z;
  for (const wall of walls) {
    if (wall.maxY < view.y + SEE_OVER_M) continue;
    let from = 0;
    let to = 1;
    for (const [start, along, min, max] of [
      [view.x, dx, wall.minX, wall.maxX],
      [view.z, dz, wall.minZ, wall.maxZ],
    ] as const) {
      if (Math.abs(along) < 1e-6) {
        if (start <= min || start >= max) to = -1;
        continue;
      }
      const a = (min - start) / along;
      const b = (max - start) / along;
      from = Math.max(from, Math.min(a, b));
      to = Math.min(to, Math.max(a, b));
    }
    if (from >= to) continue;
    const { outline } = wall;
    if (outline === undefined || crosses(view.x, view.z, dx, dz, outline)) return true;
  }
  return false;
}

/** Real walls, because a box round a slanted building reaches out over its own pavement. */
function crosses(x: number, z: number, dx: number, dz: number, outline: Float64Array): boolean {
  for (let at = 0; at + 3 < outline.length; at += 4) {
    const ax = (outline[at] ?? 0) - x;
    const az = (outline[at + 1] ?? 0) - z;
    const ex = (outline[at + 2] ?? 0) - x - ax;
    const ez = (outline[at + 3] ?? 0) - z - az;
    const cross = dx * ez - dz * ex;
    if (Math.abs(cross) < 1e-9) continue;
    const along = (ax * ez - az * ex) / cross;
    const across = (ax * dz - az * dx) / cross;
    if (along > 0 && along < 1 && across >= 0 && across <= 1) return true;
  }
  return false;
}
