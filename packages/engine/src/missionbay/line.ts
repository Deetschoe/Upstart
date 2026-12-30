/** A line of points that is measured along: rails, a promenade, a row of cars. */

import type { Spot2 } from '../park/park-plan.js';

export interface Line {
  readonly points: readonly Spot2[];
  /** Metres from the start to each point. */
  readonly at: readonly number[];
  readonly longM: number;
}

export interface OnLine {
  x: number;
  z: number;
  /** The way it runs there: 0 is south, a quarter turn east. */
  yaw: number;
}

export function lineOf(points: readonly Spot2[]): Line {
  const at = [0];
  for (let i = 1; i < points.length; i += 1) {
    const [[ax, az], [bx, bz]] = [points[i - 1]!, points[i]!];
    at.push(at[i - 1]! + Math.hypot(bx - ax, bz - az));
  }
  return { points, at, longM: at[at.length - 1]! };
}

/** The point `s` metres along and `right` metres to the right of it. Ends go straight on. */
export function onLine({ points, at }: Line, s: number, right: number, out: OnLine): OnLine {
  let low = 0;
  let high = at.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (at[middle]! <= s) low = middle;
    else high = middle;
  }
  const [[ax, az], [bx, bz]] = [points[low]!, points[high]!];
  const long = at[high]! - at[low]! || 1;
  const t = s - at[low]!;
  const [ux, uz] = [(bx - ax) / long, (bz - az) / long];
  out.x = ax + ux * t - uz * right;
  out.z = az + uz * t + ux * right;
  out.yaw = Math.atan2(ux, uz);
  return out;
}

/** How far along the line comes nearest to a point, and how far off that is. */
export function nearestTo(
  { points, at }: Line,
  x: number,
  z: number,
): { readonly s: number; readonly awayM: number } {
  let s = 0;
  let awayM = Infinity;
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [[ax, az], [bx, bz]] = [points[i]!, points[i + 1]!];
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const away = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (away >= awayM) continue;
    awayM = away;
    s = at[i]! + Math.hypot(dx, dz) * t;
  }
  return { s, awayM };
}

/** The same line with a point at least every `stepM`, for whatever is laid along it. */
export function dense(points: readonly Spot2[], stepM: number): readonly Spot2[] {
  const out: Spot2[] = [points[0]!];
  for (let i = 1; i < points.length; i += 1) {
    const [[ax, az], [bx, bz]] = [points[i - 1]!, points[i]!];
    const parts = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / stepM));
    for (let k = 1; k <= parts; k += 1)
      out.push([ax + ((bx - ax) * k) / parts, az + ((bz - az) * k) / parts]);
  }
  return out;
}
