/**
 * What the ice cream shop has that no other front does: it goes round the corner. A second name
 * and a wall of snapshots on Lexington, bulbs strung along both sides over the line, and stools
 * at the window for those who got theirs.
 *
 * In the front's own metres (`shopfront.ts`): `+z` is 20th Street, and the corner is at `-x`.
 */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { strut } from '../sights/shapes.js';

import { DOGS_UV, partOf, signUv } from './page.js';
import type { Shop } from './shops.js';

/** How far along Lexington the shop goes: as far as its house. */
export const ROUND_M = 7.1;
/** Below the bay windows upstairs. */
const HIGH_M = 3.12;
const OUT_M = 0.12;

/** Stools at the window east of the door, in pairs with a small table between. */
export const STOOLS: readonly { readonly x: number; readonly z: number; readonly turn: number }[] =
  Object.freeze([
    { x: 1.02, z: 0.98, turn: 0.5 },
    { x: 1.98, z: 0.98, turn: -0.5 },
    { x: 2.52, z: 0.98, turn: 0.45 },
    { x: 3.48, z: 0.98, turn: -0.45 },
  ]);
export const TABLES: readonly { readonly x: number; readonly z: number }[] = Object.freeze([
  { x: 1.5, z: 1.14 },
  { x: 3, z: 1.14 },
]);
export const STOOL_M = 0.46;

type Shine = (make: () => void, share?: number) => void;

interface Brushes {
  paint(hex: number): Paint;
  picture(uv: NonNullable<Paint['uv']>): Paint;
}

/** Bulbs on a wire between two points. */
function string(b: PlaceBuilder, from: Point, to: Point, brush: Brushes, shine: Shine): void {
  const bulbs = Math.max(2, Math.round(Math.hypot(to[0] - from[0], to[2] - from[2]) / 0.42));
  const at = (t: number): Point => [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t - 0.7 * t * (1 - t),
    from[2] + (to[2] - from[2]) * t,
  ];
  const wire = brush.paint(0x2a2523);
  for (let n = 0; n < 6; n += 1) strut(b, at(n / 6), at((n + 1) / 6), 0.012, wire, 3);
  shine(() => {
    for (let n = 0; n < bulbs; n += 1) {
      const [x, y, z] = at((n + 0.5) / bulbs);
      b.box(x, y - 0.08, z, 0.055, 0.075, 0.055, brush.paint(0xffe2a0));
    }
  }, 1);
}

export function round(
  b: PlaceBuilder,
  shop: Shop,
  wide: number,
  brush: Brushes,
  shine: Shine,
  behind: Paint,
): void {
  const { paint, picture } = brush;
  const [body, trim] = [paint(shop.body), paint(shop.trim)];
  const half = wide / 2;
  // Along Lexington. Turned, so that +z is that street and the corner is at nought.
  b.at(-half, 0, 0, -Math.PI / 2, () => {
    const mid = (0.53 - ROUND_M) / 2;
    const long = 0.53 + ROUND_M;
    b.box(mid, -0.5, OUT_M / 2, long, 0.5 + HIGH_M, OUT_M, body);
    b.box(mid, -0.5, OUT_M / 2 + 0.03, long, 0.92, OUT_M + 0.06, paint(shop.base));
    b.box(mid, HIGH_M, OUT_M / 2 + 0.04, long + 0.06, 0.08, OUT_M + 0.12, trim);
    // The window nearest the corner, with the end of the queue indoors behind it.
    b.box(-1.55, 0.56, OUT_M + 0.02, 2.5, 1.72, 0.05, trim);
    shine(() => {
      b.panel(-1.55, 0.63, OUT_M + 0.06, 2.36, 1.58, behind);
    });
    for (const x of [-1.55 - 0.4, -1.55 + 0.4])
      b.box(x, 0.63, OUT_M + 0.06, 0.05, 1.58, 0.04, trim);
    b.box(-1.55, 0.5, OUT_M + 0.08, 2.64, 0.06, 0.18, trim);
    // The dogs of the neighbourhood, in a frame at the height of a face.
    b.box(-4.9, 0.84, OUT_M + 0.02, 3.56, 1.42, 0.05, trim);
    shine(() => {
      b.panel(-4.9, 0.91, OUT_M + 0.06, 3.42, 1.28, picture(partOf(DOGS_UV, 0, 0, 1, 1)));
    }, 0.42);
    // The name again, for whoever comes along from Valencia.
    b.box(-3.3, 2.4, OUT_M + 0.02, 4.5, 0.62, 0.06, paint(shop.sign.ground));
    shine(() => {
      b.panel(-3.3, 2.44, OUT_M + 0.06, 4.32, 0.54, picture(signUv(shop)));
    }, 0.4);
  });

  // Arms with the bulbs between them: along the front, round the corner and up the side.
  const [out, y] = [1.25, 3.02];
  const front = [-half + 0.1, -half + wide * 0.36, -half + wide * 0.68, half - 0.1].map((x): Point => [x, y, 0.5 + out * 0.62]); // prettier-ignore
  const side = [-2.6, -ROUND_M + 0.15].map((z): Point => [-half - 0.95, y - 0.02, z]);
  const corner: Point = [-half - 0.95, y, 0.5 + out * 0.62];
  const iron = paint(0x2a2523);
  for (const [x, , z] of front) strut(b, [x, y + 0.03, 0.4], [x, y + 0.03, z], 0.02, iron, 4);
  for (const [x, , z] of side) strut(b, [-half, y + 0.01, z], [x, y + 0.01, z], 0.02, iron, 4);
  strut(b, [-half, y + 0.03, 0.4], [corner[0], y + 0.03, corner[2]], 0.02, iron, 4);
  const line: readonly Point[] = [...[...front].reverse(), corner, ...side];
  line.forEach((from, n) => {
    const to = line[n + 1];
    if (to !== undefined) string(b, from, to, brush, shine);
  });

  for (const { x, z } of STOOLS) {
    b.tin(x, STOOL_M - 0.05, z, 0.17, 0.16, 0.05, trim, { sides: 9, top: trim });
    b.tin(x, -0.12, z, 0.03, 0.03, STOOL_M + 0.08, iron, { sides: 5 });
    b.tin(x, -0.12, z, 0.15, 0.13, 0.05, iron, { sides: 9 });
  }
  for (const { x, z } of TABLES) {
    b.tin(x, 0.62, z, 0.25, 0.25, 0.035, paint(shop.body), { sides: 12, top: trim });
    b.tin(x, -0.12, z, 0.03, 0.03, 0.74, iron, { sides: 5 });
    b.tin(x, -0.12, z, 0.18, 0.16, 0.04, iron, { sides: 9 });
  }
}
