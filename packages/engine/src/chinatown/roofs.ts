/** Tiled roofs with corners that turn up, as the bazaars after 1906 wore them. */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { ball, strut } from '../sights/shapes.js';

import { paint, piece } from './page.js';

export const JADE = 0x2f8a63;
export const IMPERIAL = 0xe2a92c;
export const LACQUER = 0xb3261d;
export const GILT = 0xf0b92b;

export interface Roof {
  /** Half of it along the eaves and out from the middle, at the eaves and at the top. */
  readonly eaves: readonly [x: number, z: number];
  readonly top: readonly [x: number, z: number];
  readonly high: number;
  /** How far the corners turn up. */
  readonly lift?: number;
  readonly tiles?: number;
  readonly trim?: number;
  /** Bulbs along the eaves after dark. */
  readonly bulbs?: boolean;
  /** Against a wall that stands at z = 0: only the front half of it. */
  readonly isLeanTo?: boolean;
  /** The ends of the ridge curl into fishes. */
  readonly crest?: boolean;
}

const STEPS_UP = 2;
const TILE_M = 1.8;

type Edge = readonly [from: readonly [number, number], to: readonly [number, number]];

/** Its eaves are at `y`, round the point `x`, `z`. */
export function roof(b: PlaceBuilder, x: number, y: number, z: number, how: Roof): void {
  const { eaves, top, high, isLeanTo = false } = how;
  const [ex, ez] = eaves;
  const [tx, tz] = top;
  const lift = how.lift ?? high * 0.35;
  const tiles = piece('tile', how.tiles ?? JADE);
  const trim = paint(how.trim ?? LACQUER);
  const soffit = piece('coffer');
  const back = isLeanTo ? 0 : 1;
  // Corners as seen from above, front left first, each with the one over it.
  const low = [[-ex, ez], [ex, ez], [ex, -ez * back], [-ex, -ez * back]] as const; // prettier-ignore
  const over = [[-tx, tz], [tx, tz], [tx, -tz * back], [-tx, -tz * back]] as const; // prettier-ignore
  const sides = isLeanTo ? [3, 0, 1] : [0, 1, 2, 3];
  // A lamp's little hat has points to match.
  const size = Math.min(1, ex / 2.2, 0.35 + ez / 1.4);
  const curls = (corner: number): boolean => !isLeanTo || corner < 2;

  for (const side of sides) {
    const next = (side + 1) % 4;
    const edge: Edge = [low[side]!, low[next]!];
    const head: Edge = [over[side]!, over[next]!];
    const long = Math.hypot(edge[1][0] - edge[0][0], edge[1][1] - edge[0][1]);
    if (long < 0.05) continue;
    const across = Math.min(14, Math.max(long < 1.4 ? 1 : 2, Math.round(long / TILE_M)));
    const [liftA, liftB] = [curls(side) ? lift : 0, curls(next) ? lift : 0];
    // Only the last metre or two of a long eave turns up.
    const reach = Math.min(0.5, 2.2 / long);
    const rise = (s: number): number =>
      liftA * Math.max(0, 1 - s / reach) ** 2.4 + liftB * Math.max(0, 1 - (1 - s) / reach) ** 2.4;
    const at = (i: number, k: number): Point => {
      const [s, t] = [i / across, k / STEPS_UP];
      const [px, pz] = [0, 1].map((n) => {
        const a = edge[0][n]! + (edge[1][n]! - edge[0][n]!) * s;
        const c = head[0][n]! + (head[1][n]! - head[0][n]!) * s;
        return a + (c - a) * t;
      });
      return [x + px!, y + high * t ** 1.6 + rise(s) * (1 - t) ** 2, z + pz!];
    };
    const drop = (p: Point, by: number): Point => [p[0], p[1] - by, p[2]];
    for (let i = 0; i < across; i += 1) {
      for (let k = 0; k < STEPS_UP; k += 1)
        b.quad(at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), tiles);
      b.quad(
        drop(at(i, 0), 0.16 * size),
        drop(at(i + 1, 0), 0.16 * size),
        at(i + 1, 0),
        at(i, 0),
        trim,
      );
      // From below: painted squares, back to the wall.
      const [ia, ib] = [at(i, 1.4), at(i + 1, 1.4)];
      const inner = (p: Point): Point => [p[0], y - 0.12, p[2]];
      b.quad(
        inner(ia),
        inner(ib),
        drop(at(i + 1, 0), 0.16 * size),
        drop(at(i, 0), 0.16 * size),
        soffit,
      );
    }
    if (how.bulbs === true)
      b.shining(() => {
        for (let i = 0; i < across; i += 1)
          b.quad(drop(at(i, 0), 0.25), drop(at(i + 1, 0), 0.25), drop(at(i + 1, 0), 0.16 * size), drop(at(i, 0), 0.16 * size), paint(0xffd27a)); // prettier-ignore
      });
    if (!curls(side)) continue;
    // The hip, and the point of it that curls over the corner.
    for (let k = 0; k < STEPS_UP; k += 1) strut(b, at(0, k), at(0, k + 1), 0.16 * size, trim, 3);
    const tip = at(0, 0);
    const [ox, oz] = edge[0];
    const far = Math.hypot(ox, oz) || 1;
    strut(b, tip, [tip[0] + (ox / far) * 0.28 * size, tip[1] + 0.34 * size, tip[2] + (oz / far) * 0.28 * size], 0.13 * size, paint(how.trim ?? GILT), 3); // prettier-ignore
  }
  if (tz > 0.6 && tx > 0.6) return;
  ridge(b, x, y + high, z, Math.max(tx, tz), tx >= tz, trim, how.crest === true, size);
}

function ridge(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  half: number,
  isAlong: boolean,
  trim: Paint,
  crest: boolean,
  size: number,
): void {
  if (half < 0.35) {
    // A point rather than a ridge: a gilt gourd stands on it.
    ball(b, x, y + 0.18 * size, z, [0.2 * size, 0.22 * size, 0.2 * size], paint(GILT), 5, 3);
    ball(b, x, y + 0.5 * size, z, [0.12 * size, 0.2 * size, 0.12 * size], paint(GILT), 5, 3);
    return;
  }
  const [w, d] = isAlong ? [half * 2 + 0.3, 0.26] : [0.26, half * 2 + 0.3];
  b.box(x, y - 0.12, z, w, 0.36, d, trim);
  if (!crest) return;
  for (const end of [-1, 1]) {
    const at = (along: number, up: number): Point =>
      isAlong ? [x + end * along, y + up, z] : [x, y + up, z + end * along];
    strut(b, at(half, 0.1), at(half + 0.18, 0.6), 0.24, paint(GILT), 4);
    strut(b, at(half + 0.18, 0.6), at(half - 0.1, 0.95), 0.16, paint(GILT), 3);
  }
}
