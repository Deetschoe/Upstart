/** The two pieces most things in the park are put together from: a beam and a board. */

import type { Flat, Kit, Paint, Spot } from './kit.js';
import { beside, type Place } from './park-plan.js';

/** Four sides from one spot to another. Its ends are open, and always in something else. */
export function beam(kit: Kit, a: Spot, b: Spot, half: number, look: Paint, halfUp = half): void {
  const d: Spot = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const long = Math.hypot(...d);
  if (!kit.isFine && long < 1) return;
  const flat = Math.hypot(d[0], d[2]);
  // Sideways, and square to both.
  const s: Spot = flat < 1e-3 ? [1, 0, 0] : [-d[2] / flat, 0, d[0] / flat];
  const t: Spot = [
    (s[1] * d[2] - s[2] * d[1]) / long,
    (s[2] * d[0] - s[0] * d[2]) / long,
    (s[0] * d[1] - s[1] * d[0]) / long,
  ];
  const at = (p: Spot, i: number, j: number): Spot => [
    p[0] + s[0] * half * i + t[0] * halfUp * j,
    p[1] + s[1] * half * i + t[1] * halfUp * j,
    p[2] + s[2] * half * i + t[2] * halfUp * j,
  ];
  const round = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  round.forEach(([i, j], k) => {
    const [i1, j1] = round[(k + 1) % 4] ?? [i, j];
    kit.piece([at(a, i1, j1), at(a, i, j), at(b, i, j), at(b, i1, j1)], look);
  });
}

/** A board that lies flat, seen from above and from its edges. */
export function board(
  kit: Kit,
  at: Place,
  turn: number,
  [halfU, halfW]: Flat,
  [y0, y1]: Flat,
  look: Paint,
  [u, w]: Flat = [0, 0],
): void {
  if (!kit.isFine && Math.max(halfU, halfW) < 0.5) return;
  const ring = [
    beside(at, turn, u - halfU, w + halfW),
    beside(at, turn, u + halfU, w + halfW),
    beside(at, turn, u + halfU, w - halfW),
    beside(at, turn, u - halfU, w - halfW),
  ];
  const first = ring[0];
  if (first === undefined) return;
  kit.walls([...ring, first], y0, y1, look);
  kit.level(ring, y1, look);
}
