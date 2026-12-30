/** Broken walls, boulders and boxes for the coast, each with what somebody bumps into. */

import type { Point, Steel } from '../bridge/steel.js';
import { outlined } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { chance, shade } from './part.js';

type Flat = readonly [x: number, z: number];

/** A box from corner to corner, without its bottom. */
export function block(
  steel: Steel,
  [x0, y0, z0]: Point,
  [x1, y1, z1]: Point,
  hex: number,
  top = hex,
  glow = 0,
): void {
  const foot: readonly Point[] = [[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]]; // prettier-ignore
  const head = foot.map(([x, , z]): Point => [x, y1, z]);
  foot.forEach((a, i) => {
    const next = (i + 1) % 4;
    // Two of its sides a little darker, so that a corner is one in any light.
    const ink = i % 2 === 0 ? hex : shade(hex, 0.9);
    steel.quad(a, foot[next]!, head[next]!, head[i]!, ink, glow);
  });
  steel.quad(head[0]!, head[1]!, head[2]!, head[3]!, top, glow);
}

/** A round bar with both its ends, for what is looked at from close by. */
export function rod(
  steel: Steel,
  from: Point,
  to: Point,
  thick: number,
  hex: number,
  sides = 6,
  ends = hex,
): void {
  steel.bar(from, to, thick, hex, sides);
  const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const long = Math.hypot(dx, dy, dz) || 1;
  const flat = Math.hypot(dx, dz);
  // The same corners as `Steel.bar` has.
  const side: Point = flat < 1e-3 ? [1, 0, 0] : [-dz / flat, 0, dx / flat];
  const [fx, fy, fz] = [dx / long, dy / long, dz / long];
  const up: Point = [
    side[1] * fz - side[2] * fy,
    side[2] * fx - side[0] * fz,
    side[0] * fy - side[1] * fx,
  ];
  const reach = (sides === 4 ? Math.SQRT1_2 : 0.5) * thick;
  const ring = (at: Point): Point[] =>
    Array.from({ length: sides }, (_, n): Point => {
      const turn = ((n + 0.5) / sides) * Math.PI * 2;
      const [a, b] = [Math.cos(turn) * reach, Math.sin(turn) * reach];
      return [
        at[0] + side[0] * a + up[0] * b,
        at[1] + side[1] * a + up[1] * b,
        at[2] + side[2] * a + up[2] * b,
      ];
    });
  steel.lid(ring(from), ends);
  steel.lid(ring(to).reverse(), ends);
}

/** The end of a piece of wall at its first place, the one at its second, and its top. */
export type WallFace = 'a' | 'b' | 'top';

/**
 * A piece of wall between two places, with a top that can slope. Solid up to its lower end. What
 * is `hidden` by its neighbours is left out.
 */
export function wallPiece(
  steel: Steel,
  [ax, az]: Flat,
  [bx, bz]: Flat,
  thick: number,
  foot: number | readonly [number, number],
  [topA, topB]: readonly [number, number],
  hex: number,
  hidden: readonly WallFace[] = [],
): Blocker {
  const [footA, footB] = typeof foot === 'number' ? [foot, foot] : foot;
  const long = Math.hypot(bx - ax, bz - az) || 1;
  const [nx, nz] = [(-(bz - az) / long) * thick * 0.5, ((bx - ax) / long) * thick * 0.5];
  const ring: readonly Flat[] = [[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]]; // prettier-ignore
  const tops = [topA, topB, topB, topA];
  const feet = [footA, footB, footB, footA];
  const low = ring.map(([x, z], i): Point => [x, feet[i]!, z]);
  const high = ring.map(([x, z], i): Point => [x, tops[i]!, z]);
  low.forEach((a, i) => {
    if ((i === 1 && hidden.includes('b')) || (i === 3 && hidden.includes('a'))) return;
    const next = (i + 1) % 4;
    steel.quad(a, low[next]!, high[next]!, high[i]!, shade(hex, i % 2 === 0 ? 1 : 0.88));
  });
  if (!hidden.includes('top')) steel.quad(high[0]!, high[1]!, high[2]!, high[3]!, shade(hex, 1.12));
  return outlined([...ring].reverse(), Math.min(topA, topB) - 0.03);
}

export interface BrokenWall {
  readonly from: Flat;
  readonly to: Flat;
  readonly thick: number;
  readonly foot: number;
  readonly high: number;
  /** How much of its height may be missing, `0`–`1`, and how often a piece is gone altogether. */
  readonly worn: number;
  readonly gaps?: number;
  readonly hex: number;
  readonly seed: number;
  readonly pieceM?: number;
}

/** A wall the sea and a hundred winters have been at. */
export function brokenWall(steel: Steel, wall: BrokenWall): Blocker[] {
  const { from, to, thick, foot, high, worn, hex, seed } = wall;
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const count = Math.max(1, Math.round(long / (wall.pieceM ?? 2.6)));
  const at = (t: number): Flat => [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t,
  ];
  const topOf = (n: number): number =>
    foot + high * (1 - worn * chance(seed + n * 1.7) * (0.55 + 0.45 * Math.sin(n * 0.9 + seed)));
  const isThere = (n: number): boolean =>
    n >= 0 && n < count && chance(seed * 3 + n) >= (wall.gaps ?? 0);
  const solids: Blocker[] = [];
  for (let n = 0; n < count; n += 1) {
    if (!isThere(n)) continue;
    // Two pieces that touch are as high as each other there, and nobody sees in between.
    const hidden: WallFace[] = [];
    if (isThere(n - 1)) hidden.push('a');
    if (isThere(n + 1)) hidden.push('b');
    const ink = shade(hex, 0.94 + chance(seed + n * 5) * 0.1);
    const tops = [topOf(n), topOf(n + 1)] as const;
    solids.push(
      wallPiece(steel, at(n / count), at((n + 1) / count), thick, foot, tops, ink, hidden),
    );
  }
  return solids;
}

/** A boulder: a ring round its foot, a smaller one over it, turned, and a lid. */
export function boulder(
  steel: Steel,
  [x, y, z]: Point,
  r: number,
  high: number,
  hex: number,
  seed: number,
  wet = 0,
): void {
  const sides = r > 2.4 ? 7 : 5;
  const ring = (at: number, share: number, turn: number): Point[] =>
    Array.from({ length: sides }, (_, n) => {
      const a = -((n + turn) / sides) * Math.PI * 2;
      const wide = r * share * (0.75 + 0.5 * chance(seed + n * 3.1 + at));
      return [
        x + Math.cos(a) * wide,
        y + at * (0.85 + 0.3 * chance(seed + n)),
        z + Math.sin(a) * wide,
      ];
    });
  const foot = ring(0, 1, 0);
  const waist = ring(high * 0.55, 0.92, 0.3);
  const head = ring(high, 0.5, 0.6);
  steel.walls(foot, waist, foot.map((_, n) => shade(hex, (0.72 + 0.2 * chance(seed + n * 2)) * (1 - wet * 0.45)))); // prettier-ignore
  steel.walls(
    waist,
    head,
    foot.map((_, n) => shade(hex, 0.86 + 0.24 * chance(seed + n * 7))),
  );
  steel.lid(head, shade(hex, 1.1));
}
