/** What is laid on the ground of the park and built over it: paths, floors, tiled roofs. */

import { ShapeUtils, Vector2 } from 'three';

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import type { Spot2 } from './park-plan.js';

type GroundY = (x: number, z: number) => number;

/** Just off the grass, so that the two do not flicker through one another from far away. */
const LIFT = 0.05;

/** A path along a line, on ground that is not flat. */
export function laidPath(
  b: PlaceBuilder,
  groundY: GroundY,
  line: readonly Spot2[],
  wide: number,
  wears: Paint,
  lift = LIFT,
): void {
  const edges = line.map(([x, z], i): readonly [Point, Point] => {
    const from = line[Math.max(0, i - 1)]!;
    const to = line[Math.min(line.length - 1, i + 1)]!;
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    const [sx, sz] = [((to[1] - from[1]) / long) * wide * 0.5, (-(to[0] - from[0]) / long) * wide * 0.5]; // prettier-ignore
    return [
      [x + sx, groundY(x + sx, z + sz) + lift, z + sz],
      [x - sx, groundY(x - sx, z - sz) + lift, z - sz],
    ];
  });
  for (let i = 0; i + 1 < edges.length; i += 1) {
    const [[a, c], [d, e]] = [edges[i]!, edges[i + 1]!];
    b.quad(c, a, d, e, wears);
  }
}

/** A curve through points that are far apart. */
export function curved(points: readonly Spot2[], steps = 4, isClosed = false): readonly Spot2[] {
  const n = points.length;
  const at = (i: number): Spot2 => points[isClosed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))]!; // prettier-ignore
  const line: Spot2[] = [];
  const last = isClosed ? n : n - 1;
  for (let i = 0; i < last; i += 1) {
    const [p, q, r, s] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < steps; k += 1) {
      const t = k / steps;
      const mix = (j: 0 | 1): number =>
        0.5 *
        (2 * q[j] +
          (r[j] - p[j]) * t +
          (2 * p[j] - 5 * q[j] + 4 * r[j] - s[j]) * t * t +
          (3 * q[j] - p[j] - 3 * r[j] + s[j]) * t * t * t);
      line.push([mix(0), mix(1)]);
    }
  }
  line.push(at(last));
  return line;
}

/** A floor of slabs over a box of the plan, following the ground. */
export function laidFloor(
  b: PlaceBuilder,
  groundY: GroundY,
  [x0, z0, x1, z1]: readonly [number, number, number, number],
  cellM: number,
  wears: (i: number, k: number) => Paint | null,
  lift = LIFT,
): void {
  const [cols, rows] = [Math.ceil((x1 - x0) / cellM), Math.ceil((z1 - z0) / cellM)];
  const at = (i: number, k: number): Point => {
    const [x, z] = [x0 + ((x1 - x0) * i) / cols, z0 + ((z1 - z0) * k) / rows];
    return [x, groundY(x, z) + lift, z];
  };
  for (let i = 0; i < cols; i += 1)
    for (let k = 0; k < rows; k += 1) {
      const paint = wears(i, k);
      if (paint !== null) b.quad(at(i, k + 1), at(i + 1, k + 1), at(i + 1, k), at(i, k), paint);
    }
}

export interface RoofShape {
  /** Half its width and depth at the eaves, and at the top. */
  readonly eaves: Spot2;
  readonly top: Spot2;
  readonly rise: number;
  /** How far the corners turn up. */
  readonly curl: number;
  readonly paint: Paint;
  readonly under: Paint;
  /** The edge of it, in another colour. */
  readonly edge?: Paint;
}

/** A tiled roof of the East: it hangs like a cloth from its ridge, and its corners turn up. */
export function curledRoof(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  shape: RoofShape,
): void {
  // prettier-ignore
  const { eaves, top, rise, curl, paint, under, edge } = shape;
  const [across, up] = [4, 3];
  const point = (side: number, i: number, k: number): Point => {
    const u = (i / across) * 2 - 1;
    const v = k / up;
    const [hw, hd] = [eaves[0] + (top[0] - eaves[0]) * v, eaves[1] + (top[1] - eaves[1]) * v];
    const py = y + rise * v ** 1.45 + curl * u ** 4 * (1 - v) ** 2;
    if (side === 0) return [x + u * hw, py, z + hd];
    if (side === 1) return [x + hw, py, z - u * hd];
    if (side === 2) return [x - u * hw, py, z - hd];
    return [x - hw, py, z + u * hd];
  };
  for (let side = 0; side < 4; side += 1)
    for (let i = 0; i < across; i += 1) {
      for (let k = 0; k < up; k += 1)
        b.quad(point(side, i, k), point(side, i + 1, k), point(side, i + 1, k + 1), point(side, i, k + 1), paint); // prettier-ignore
      const [p, q] = [point(side, i, 0), point(side, i + 1, 0)];
      if (edge !== undefined)
        b.quad([p[0], p[1] - 0.12, p[2]], [q[0], q[1] - 0.12, q[2]], q, p, edge);
      const middle: Point = [x, y + rise * 0.15, z];
      b.triangle([q[0], q[1] - 0.1, q[2]], [p[0], p[1] - 0.1, p[2]], middle, under);
    }
  if (top[0] > 0.05 && top[1] > 0.05)
    b.box(x, y + rise - 0.02, z, top[0] * 2, 0.05, top[1] * 2, paint);
}

/** A sheet over any ring, however it bends, on the ground or level. */
export function laidSheet(
  b: PlaceBuilder,
  ring: readonly Spot2[],
  yAt: GroundY,
  wears: Paint,
): void {
  const points = ring.map(([x, z]) => new Vector2(x, z));
  for (const [i, j, k] of ShapeUtils.triangulateShape(points, [])) {
    const [p, q, r] = [ring[i!]!, ring[j!]!, ring[k!]!];
    const at = ([x, z]: Spot2): Point => [x, yAt(x, z), z];
    const turn = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    if (turn > 0) b.triangle(at(p), at(r), at(q), wears);
    else b.triangle(at(p), at(q), at(r), wears);
  }
}
