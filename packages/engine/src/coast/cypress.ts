/** The trees of the coast: cypresses that have leaned away from the ocean all their lives. */

import type { Point, Steel } from '../bridge/steel.js';
import { chance, mix, shade } from './part.js';

const BARK = 0x6d5a4a;
const GREEN = 0x33492f;

/** A shelf of dark green, flat below and a heap above, longer the way the wind goes. */
function shelf(
  steel: Steel,
  [x, y, z]: Point,
  r: number,
  high: number,
  hex: number,
  seed: number,
): void {
  const SIDES = 7;
  const ring = (share: number, up: number, off: number): Point[] =>
    Array.from({ length: SIDES }, (_, n) => {
      const a = -((n + off) / SIDES) * Math.PI * 2;
      const wide = r * share * (0.78 + 0.44 * chance(seed + n * 2.3 + off));
      return [
        x + Math.cos(a) * wide * 1.35 + up * 0.35,
        y + up * (0.8 + 0.4 * chance(seed + n)),
        z + Math.sin(a) * wide,
      ];
    });
  const foot = ring(0.82, 0, 0);
  const rim = ring(1, high * 0.4, 0.2);
  const head = ring(0.5, high, 0.5);
  steel.walls(
    foot,
    rim,
    foot.map((_, n) => shade(hex, 0.62 + 0.14 * chance(seed + n))),
  );
  steel.walls(
    rim,
    head,
    foot.map((_, n) => shade(hex, 0.92 + 0.26 * chance(seed + n * 5))),
  );
  steel.lid(head, shade(hex, 1.18));
  steel.lid([...foot].reverse(), shade(hex, 0.5));
}

export function cypress(steel: Steel, [x, y, z]: Point, high: number, seed: number): void {
  const lean = 0.12 + chance(seed) * 0.3;
  const knee: Point = [x + high * lean * 0.35, y + high * 0.42, z + (chance(seed + 1) - 0.5) * 0.8];
  const top: Point = [x + high * lean, y + high * 0.86, z + (chance(seed + 2) - 0.5) * 2];
  steel.bar([x, y - 0.5, z], knee, high * 0.075, BARK, 5);
  steel.bar(knee, top, high * 0.045, BARK, 4);
  const shelves = 4 + Math.floor(chance(seed + 3) * 3);
  for (let n = 0; n < shelves; n += 1) {
    const t = n / (shelves - 1);
    const from: Point = [mix(knee[0], top[0], t), mix(knee[1], top[1], t), mix(knee[2], top[2], t)];
    const turn = chance(seed + n * 5) * 6.283;
    const out = high * mix(0.24, 0.05, t);
    const at: Point = [
      from[0] + Math.cos(turn) * out + high * 0.07,
      from[1] + high * 0.03,
      from[2] + Math.sin(turn) * out,
    ];
    if (n < 3) steel.bar(from, at, high * 0.025, BARK, 3);
    shelf(
      steel,
      at,
      high * mix(0.25, 0.17, t),
      high * mix(0.13, 0.17, t),
      shade(GREEN, 0.85 + chance(seed + n) * 0.4),
      seed + n * 11,
    );
  }
}

/** A cypress the wind has killed, over the path. */
export function deadTree(steel: Steel, [x, y, z]: Point): void {
  const grow = (
    from: Point,
    dir: Point,
    long: number,
    thick: number,
    left: number,
    seed: number,
  ): void => {
    // prettier-ignore
    const to: Point = [from[0] + dir[0] * long, from[1] + dir[1] * long, from[2] + dir[2] * long];
    steel.bar(from, to, thick, shade(0x8f8371, 0.85 + 0.3 * chance(seed)), thick > 0.12 ? 5 : 3);
    if (left === 0) return;
    const many = left > 2 ? 3 : 2;
    for (let n = 0; n < many; n += 1) {
      const turn = chance(seed + n * 3) * 6.3;
      // All of it leans away from the ocean.
      const next: Point = [dir[0] * 0.6 + Math.cos(turn) * 0.55 + 0.28, dir[1] * 0.55 + 0.3 * chance(seed + n), dir[2] * 0.6 + Math.sin(turn) * 0.55]; // prettier-ignore
      const by = Math.hypot(...next);
      grow(to, [next[0] / by, next[1] / by, next[2] / by], long * mix(0.6, 0.82, chance(seed + n * 7)), thick * 0.6, left - 1, seed * 1.7 + n * 5); // prettier-ignore
    }
  };
  grow([x, y - 0.3, z], [0.12, 0.98, 0.1], 2.6, 0.42, 4, 3);
}
