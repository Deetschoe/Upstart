/** Boards, rails, piles and walls: what the wharf is carpentered from. */

import { ShapeUtils, Vector2 } from 'three';

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { strut } from '../sights/shapes.js';
import type { Rect, Spot2 } from './wharf-plan.js';

export const TIMBER: Paint = Object.freeze({ hex: 0x7d6a56 });
export const RAIL: Paint = Object.freeze({ hex: 0x9a8b78 });
export const PILE: Paint = Object.freeze({ hex: 0x51453a });
export const DARK: Paint = Object.freeze({ hex: 0x2c2723 });
export const WHITE: Paint = Object.freeze({ hex: 0xf1efe7 });
export const IRON: Paint = Object.freeze({ hex: 0x2d3336 });
export const WARM: Paint = Object.freeze({ hex: 0xffe3ab });

/** What is left of a ring of corners on one side of a line along an axis. */
function cutRing(ring: readonly Spot2[], axis: 0 | 1, at: number, isBelow: boolean): Spot2[] {
  const kept: Spot2[] = [];
  const isIn = (p: Spot2): boolean => (isBelow ? p[axis] <= at : p[axis] >= at);
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length] ?? p;
    if (isIn(p)) kept.push(p);
    if (isIn(p) === isIn(q)) return;
    const t = (at - p[axis]) / (q[axis] - p[axis]);
    kept.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
  });
  return kept;
}

/**
 * Covers whatever a ring of corners goes round with one picture over and over, cut to its edge.
 * Lies flat unless `heightAt` says otherwise.
 */
export function* lay(
  b: PlaceBuilder,
  ring: readonly Spot2[],
  tileM: number,
  paint: Paint,
  heightAt: (x: number, z: number) => number = () => 0,
): Generator<void, void, void> {
  const xs = ring.map(([x]) => x);
  const zs = ring.map(([, z]) => z);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  for (let x = Math.floor(x0 / tileM) * tileM; x < x1; x += tileM) {
    const strip = cutRing(cutRing(ring, 0, x, false), 0, x + tileM, true);
    if (strip.length < 3) continue;
    for (let z = Math.floor(z0 / tileM) * tileM; z < z1; z += tileM) {
      const cell = cutRing(cutRing(strip, 1, z, false), 1, z + tileM, true);
      const corners = cell.filter(([px, pz], i) => {
        const [qx, qz] = cell[(i + 1) % cell.length] ?? [px, pz];
        return Math.hypot(px - qx, pz - qz) > 1e-3;
      });
      if (corners.length < 3) continue;
      const flat = corners.map(([px, pz]) => new Vector2(px, -pz));
      // Seen from above, with z down the page, it has to go round the other way.
      const isTurned = ShapeUtils.area(flat) < 0;
      if (isTurned) {
        flat.reverse();
        corners.reverse();
      }
      for (const [i = 0, j = 0, k = 0] of ShapeUtils.triangulateShape(flat, [])) {
        const three = [corners[i], corners[j], corners[k]].map((p) => p ?? ([0, 0] as const));
        const [p, q, r] = three.map(([px, pz]): Point => [px, heightAt(px, pz), pz]);
        if (p === undefined || q === undefined || r === undefined) continue;
        b.triangle(
          p,
          q,
          r,
          paint,
          three.map(([px, pz]) => [(px - x) / tileM, 1 - (pz - z) / tileM]),
        );
      }
    }
    yield;
  }
}

/** Four corners as {@link PlaceBuilder.quad} has them, with the picture `across` by `up` times. */
export function patch(
  b: PlaceBuilder,
  [bl, br, tr, tl]: readonly [Point, Point, Point, Point],
  across: number,
  up: number,
  paint: Paint,
): void {
  const [n, m] = [Math.max(1, Math.round(across)), Math.max(1, Math.round(up))];
  const at = (u: number, v: number): Point => {
    const mix = (i: 0 | 1 | 2): number =>
      (bl[i] * (1 - u) + br[i] * u) * (1 - v) + (tl[i] * (1 - u) + tr[i] * u) * v;
    return [mix(0), mix(1), mix(2)];
  };
  for (let i = 0; i < n; i += 1)
    for (let j = 0; j < m; j += 1)
      b.quad(
        at(i / n, j / m),
        at((i + 1) / n, j / m),
        at((i + 1) / n, (j + 1) / m),
        at(i / n, (j + 1) / m),
        paint,
      );
}

/** A thin board on its edge, seen from both sides and too thin for its edges to be. */
export function slat(b: PlaceBuilder, from: Point, to: Point, high: number, paint: Paint): void {
  const h = high / 2;
  const [p, q]: readonly [Point, Point] = [
    [from[0], from[1] - h, from[2]],
    [to[0], to[1] - h, to[2]],
  ];
  const [r, s]: readonly [Point, Point] = [
    [to[0], to[1] + h, to[2]],
    [from[0], from[1] + h, from[2]],
  ];
  b.quad(p, q, r, s, paint);
  b.quad(q, p, s, r, paint);
}

/** A wooden railing: posts, a rail to lean on and two boards below. */
export function railing(
  b: PlaceBuilder,
  [x0, z0]: Spot2,
  [x1, z1]: Spot2,
  y0 = 0,
  y1 = y0,
  paint: Paint = RAIL,
): void {
  const long = Math.hypot(x1 - x0, z1 - z0);
  if (long < 0.2) return;
  const posts = Math.max(1, Math.round(long / 3.9));
  const yaw = Math.atan2(x1 - x0, z1 - z0);
  for (let i = 0; i < posts; i += 1) {
    const t = i / posts;
    const [x, y, z] = [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t];
    b.at(x, y, z, yaw, () => {
      // Three sides do: of a post this thin nobody sees more than two.
      b.tin(0, 0, 0, 0.085, 0.085, 1.1, TIMBER, { sides: 3, top: null });
    });
  }
  strut(b, [x0, y0 + 1.1, z0], [x1, y1 + 1.1, z1], 0.11, paint);
  for (const up of [0.4, 0.75]) slat(b, [x0, y0 + up, z0], [x1, y1 + up, z1], 0.09, paint);
}

/** What holds a deck up along its edge, and the dark under it. `ring` has its water outside. */
export function underneath(
  b: PlaceBuilder,
  ring: readonly Spot2[],
  from: number,
  to: number,
  waterY: number,
): void {
  // Which side of the way they run is out.
  const area = ring.reduce((sum, [x, z], i) => {
    const [nx, nz] = ring[(i + 1) % ring.length] ?? [x, z];
    return sum + x * nz - nx * z;
  }, 0);
  const side = area > 0 ? 1 : -1;
  for (let i = from; i < to; i += 1) {
    const [p, q] = [ring[i] ?? [0, 0], ring[i + 1] ?? [0, 0]];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (long < 0.1) continue;
    const out = Math.atan2((q[1] - p[1]) * side, -(q[0] - p[0]) * side);
    b.at((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, out, () => {
      // Three boards as the edge, and behind them only shadow down to the water.
      b.panel(0, -0.55, 0.02, long, 0.57, TIMBER);
      b.panel(0, -0.62, 0.05, long, 0.16, DARK);
      b.panel(0, waterY - 0.4, -1.3, long + 1.6, -waterY + 0.4, DARK);
    });
    const count = Math.max(1, Math.round(long / 8));
    for (let k = 0; k < count; k += 1) {
      const t = (k + 0.5) / count;
      const [x, z] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      b.tin(x, waterY - 1, z, 0.24, 0.22, 0.8 - waterY + (k % 3 === 1 ? 1.1 : 0), PILE, {
        sides: 5,
        // Only the ones that stand out over the boards show their caps.
        top: k % 3 === 1 ? WHITE : null,
      });
    }
  }
}

/** A round lamp or two on an iron post. */
export function lampPost(b: PlaceBuilder, x: number, z: number, y = 0, high = 4.1): void {
  b.tin(x, y, z, 0.2, 0.12, 0.45, IRON, { sides: 6 });
  b.tin(x, y + 0.45, z, 0.07, 0.05, high - 0.7, IRON, { sides: 5, top: null });
  b.box(x, y + high - 0.3, z, 0.36, 0.07, 0.36, IRON);
  b.shining(() => {
    b.tin(x, y + high - 0.23, z, 0.13, 0.2, 0.36, WARM, { sides: 6 });
  });
  b.tin(x, y + high + 0.13, z, 0.26, 0.03, 0.2, IRON, { sides: 6 });
}

/** A half barrel or a box with something in flower in it. */
export function planter(b: PlaceBuilder, x: number, z: number, hex: number, y = 0): void {
  b.tin(x, y, z, 0.42, 0.52, 0.55, { hex: 0x7a5636 }, { sides: 8, top: { hex: 0x3a2b20 } });
  for (let i = 0; i < 3; i += 1) {
    const turn = i * 2.1;
    const [px, pz] = [x + Math.sin(turn) * 0.26, z + Math.cos(turn) * 0.26];
    b.tin(px, y + 0.5, pz, 0.16, 0.24, 0.24, { hex: 0x4f7a41 }, { sides: 4, top: null });
    b.tin(px, y + 0.72, pz, 0.26, 0.04, 0.2, { hex }, { sides: 5 });
  }
}

/** Two planks and four legs. */
export function bench(b: PlaceBuilder, x: number, z: number, yaw: number): void {
  b.at(x, 0, z, yaw, () => {
    b.box(0, 0.42, 0, 2, 0.07, 0.46, RAIL);
    b.box(0, 0.62, -0.26, 2, 0.34, 0.06, RAIL);
    for (const s of [-0.85, 0.85]) b.box(s, 0, 0, 0.1, 0.42, 0.42, TIMBER);
  });
}

/** Runs something that builds in stretches as if the builder stood elsewhere and turned. */
export function* turnedBy<T>(
  b: PlaceBuilder,
  [x, y, z]: Point,
  yawRad: number,
  build: Generator<void, T, void>,
): Generator<void, T, void> {
  for (;;) {
    let step: IteratorResult<void, T> | null = null;
    b.at(x, y, z, yawRad, () => {
      step = build.next();
    });
    const now = step as IteratorResult<void, T> | null;
    if (now?.done === true) return now.value;
    yield;
  }
}

const JOINT: Paint = Object.freeze({ hex: 0x7f7c74 });
type Run = (from: number, to: number) => void;
/** The lines between slabs that were poured one by one, wherever all of a slab is on `isOn`. */
export function joints(
  b: PlaceBuilder,
  [x0, z0, x1, z1]: Rect,
  wide: number,
  deep: number,
  isOn: (x: number, z: number) => boolean = () => true,
): void {
  const y = 0.036;
  const thick = 0.05;
  const [across, down] = [Math.ceil((x1 - x0 - 0.1) / wide), Math.ceil((z1 - z0 - 0.1) / deep)];
  const xAt = (i: number): number => Math.min(x1, x0 + i * wide);
  const zAt = (j: number): number => Math.min(z1, z0 + j * deep);
  const isSlab = (i: number, j: number): boolean =>
    i < across &&
    j < down &&
    [i, i + 1].every((k) => [j, j + 1].every((l) => isOn(xAt(k), zAt(l))));
  /** Slabs in a row share one line. */
  const runs = (count: number, has: (k: number) => boolean, draw: Run): void => {
    let from = -1;
    for (let k = 0; k <= count; k += 1) {
      const isIn = k < count && has(k);
      if (isIn && from < 0) from = k;
      if (isIn || from < 0) continue;
      draw(from, k);
      from = -1;
    }
  };
  for (let j = 0; j < down; j += 1)
    runs(
      across,
      (i) => isSlab(i, j),
      (i, k) => {
        const [l, r, z] = [xAt(i), xAt(k), zAt(j)];
        b.quad([l, y, z + thick], [r, y, z + thick], [r, y, z], [l, y, z], JOINT);
      },
    );
  for (let i = 0; i < across; i += 1)
    runs(
      down,
      (j) => isSlab(i, j),
      (j, k) => {
        const [x, n, f] = [xAt(i), zAt(j), zAt(k)];
        b.quad([x, y, f], [x + thick, y, f], [x + thick, y, n], [x, y, n], JOINT);
      },
    );
}
