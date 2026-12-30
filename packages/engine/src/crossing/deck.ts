/**
 * The bridge itself: the round concrete ramp by Utah Street with its fence, the blue steel box
 * over the freeway, and the landing by San Bruno Avenue.
 */

import type { Building } from '../sights/scene.js';
import type { Point, Steel } from '../bridge/steel.js';
import { PAINT } from './paint.js';
import { FOOT_S, RAIL, SLAB_HALF_M, SPAN, WAY_HALF_M, WAY_LONG_M, onWay } from './plan.js';
import { bush } from './road.js';

/** Lower than this over the ground the ramp is a wall all the way down, higher a slab. */
export const SOLID_UNDER_M = 2.3;
const SLAB_M = 0.42;
export const FENCE_HIGH_M = 1.4;
/** The steel box: how high its sides are over the floor, how far it goes below. */
export const BOX_HIGH_M = 2.9;
const BOX_LOW_M = 0.5;
const PANEL_M = 4.8;
const BOX_OFF_M = 1.62;
const HANDRAIL_M = 1.06;
/** Of the wires, which are drawn a little stouter than they are, or nobody would see them. */
const WIRE_M = 0.022;
const WIRE_GAP_M = 0.3;

/** Columns under the ramp, clear of where one walks in below. */
export const COLUMNS: readonly number[] = Object.freeze([33, 38.5, 44, 49.5]);
export const COLUMN_HALF_M = 0.3;
/** What the bridge lies on at both ends: metres along the way. */
export const ABUTMENTS = Object.freeze([
  { from: 60.8, to: 63.9, half: 1.5 },
  { from: 111.4, to: 113.6, half: 1.9 },
]);
/** Benches at the landing: along the way, to the side of it. */
export const BENCHES: readonly (readonly [s: number, off: number])[] = Object.freeze([
  [120.8, -2.3],
  [123.6, -2.3],
]);

/** The ground below the way, as it is drawn there. */
export type Below = (x: number, z: number) => number;

export function* deck(steel: Steel, wires: Steel, below: Below): Building<void> {
  const on = (s: number, off: number, up = 0): Point => {
    const { x, y, z } = onWay(Math.min(WAY_LONG_M, s), off);
    return [x, y + up, z];
  };
  const ground = (s: number, off: number): Point => {
    const { x, z } = onWay(s, off);
    return [x, below(x, z) - 0.4, z];
  };
  const lamps: number[] = [];
  for (let s = SPAN.from + PANEL_M / 2; s < SPAN.to; s += PANEL_M) lamps.push(s);
  const shine = (x: number, _y: number, z: number): number => {
    let most = 0;
    for (const s of lamps) {
      const { x: lx, z: lz } = onWay(s);
      most = Math.max(most, 1 - Math.hypot(x - lx, z - lz) / 4.6);
    }
    return 0.16 + most * 0.62;
  };

  for (let s = FOOT_S; s < WAY_LONG_M; s += 1) {
    const isSteel = s >= SPAN.from && s < SPAN.to;
    const isRamp = s >= RAIL.from && s < SPAN.from;
    const top = isSteel ? PAINT.walk : s % 3 === 0 ? PAINT.slab : PAINT.paving;
    const w = isSteel || isRamp ? WAY_HALF_M : SLAB_HALF_M;
    steel.lit(isSteel ? shine : () => 0.05, PAINT.lamp, () => {
      steel.quad(on(s, -w), on(s, 0), on(s + 1, 0), on(s + 1, -w), top);
      steel.quad(on(s, 0), on(s, w), on(s + 1, w), on(s + 1, 0), top);
    });
    if (isSteel) continue;
    const { x, y, z } = onWay(s + 0.5);
    const isSolid = y - below(x, z) < SOLID_UNDER_M;
    const edge = SLAB_HALF_M;
    const foot = (at: number, off: number): Point => (isSolid ? ground(at, off) : on(at, off, -SLAB_M)); // prettier-ignore
    const lift = isRamp ? 0.18 : 0;
    const side = isSolid && isRamp ? PAINT.parapet : isRamp ? PAINT.slab : PAINT.slabUnder;
    steel.quad(foot(s, edge), foot(s + 1, edge), on(s + 1, edge, lift), on(s, edge, lift), side);
    steel.quad(foot(s + 1, -edge), foot(s, -edge), on(s, -edge, lift), on(s + 1, -edge, lift), side); // prettier-ignore
    if (!isSolid) {
      steel.quad(on(s, edge, -SLAB_M), on(s, -edge, -SLAB_M), on(s + 1, -edge, -SLAB_M), on(s + 1, edge, -SLAB_M), PAINT.slabUnder); // prettier-ignore
    }
    if (isRamp) {
      for (const way of [-1, 1]) {
        const [a, b] = way < 0 ? [-edge, -w] : [w, edge];
        steel.quad(on(s, a, lift), on(s, b, lift), on(s + 1, b, lift), on(s + 1, a, lift), PAINT.slab); // prettier-ignore
        const [p, q] = way < 0 ? [s + 1, s] : [s, s + 1];
        // The inner side of the kerb.
        steel.quad(on(q, way * w), on(p, way * w), on(p, way * w, lift), on(q, way * w, lift), PAINT.slab); // prettier-ignore
      }
    }
  }
  yield;

  for (const s of COLUMNS) {
    const { headingRad } = onWay(s);
    const [sin, cos] = [Math.sin(headingRad), Math.cos(headingRad)];
    const [x, y, z] = on(s, 0, -SLAB_M);
    const ring = (half: number, height: number): Point[] =>
      ([[1, 1], [1, -1], [-1, -1], [-1, 1]] as const).map(([a, b]): Point => [x + (cos * a + sin * b) * half, height, z + (-sin * a + cos * b) * half]); // prettier-ignore
    const foot = below(x, z) - 0.4;
    steel.walls(ring(COLUMN_HALF_M, foot), ring(COLUMN_HALF_M, y - 0.5), PAINT.column);
    steel.walls(ring(COLUMN_HALF_M, y - 0.5), ring(0.85, y + 0.02), PAINT.column);
  }
  for (const { from, to, half } of ABUTMENTS) {
    const ring = (up: (s: number, off: number) => Point): Point[] => [up(from, -half), up(from, half), up(to, half), up(to, -half)].reverse(); // prettier-ignore
    const head = ring((s, off) => on(s, off, -0.06));
    steel.walls(ring(ground), head, [PAINT.slab, PAINT.slabUnder, PAINT.slab, PAINT.slabUnder]);
  }
  yield;

  // The fence of the ramp, and the low one from the end of the steel to the pavement.
  for (const [from, to] of [
    [RAIL.from, SPAN.from],
    [SPAN.to, RAIL.to],
  ] as const) {
    for (const way of [-1, 1]) {
      const off = way * 1.54;
      for (let s = from; s < to; s += 1) {
        steel.bar(on(s, off, FENCE_HIGH_M), on(s + 1, off, FENCE_HIGH_M), 0.09, PAINT.rail, 5);
        steel.bar(on(s, off, 0.24), on(s + 1, off, 0.24), 0.05, PAINT.rail, 3);
        if ((s - from) % 2 === 0) steel.bar(on(s, off), on(s, off, FENCE_HIGH_M), 0.08, PAINT.rail, 5); // prettier-ignore
      }
      steel.bar(on(to, off), on(to, off, FENCE_HIGH_M), 0.08, PAINT.rail, 5);
      net(wires, on, from, to, off, 0.24, FENCE_HIGH_M);
    }
    yield;
  }

  // The steel box: chords, posts, beams across the top, no diagonals.
  const { from, to } = SPAN;
  const panels = Math.round((to - from) / PANEL_M);
  const at = (n: number): number => from + ((to - from) * n) / panels;
  steel.lit(
    (x, y, z) => shine(x, y, z) * 0.55,
    PAINT.lamp,
    () => {
      for (let n = 0; n <= panels; n += 1) {
        const s = at(n);
        for (const way of [-1, 1]) {
          const off = way * BOX_OFF_M;
          steel.bar(on(s, off, -BOX_LOW_M), on(s, off, BOX_HIGH_M), 0.2, PAINT.blue, 4);
          if (n === panels) continue;
          const next = at(n + 1);
          steel.bar(on(s, off, BOX_HIGH_M), on(next, off, BOX_HIGH_M), 0.22, PAINT.blue, 4, 0.26);
          steel.bar(on(s, off, -0.2), on(next, off, -0.2), 0.26, PAINT.blue, 4, 0.6);
          // The rail one holds, on bars of its own inside of the box.
          const rail = way * 1.34;
          steel.bar(on(s, rail, HANDRAIL_M), on(next, rail, HANDRAIL_M), 0.07, PAINT.blue, 5);
          steel.bar(on(s, rail, 0.12), on(next, rail, 0.12), 0.05, PAINT.blueDeep, 3);
          for (let k = s; k < next - 0.05; k += 0.16) {
            steel.bar(on(k, rail, 0.12), on(k, rail, HANDRAIL_M), 0.022, PAINT.blueDeep, 3);
          }
        }
        steel.bar(on(s, -BOX_OFF_M, BOX_HIGH_M), on(s, BOX_OFF_M, BOX_HIGH_M), 0.18, PAINT.blue, 4);
        steel.bar(on(s, -BOX_OFF_M, -0.36), on(s, BOX_OFF_M, -0.36), 0.2, PAINT.blueDeep, 4, 0.3);
      }
    },
  );
  yield;
  for (let s = from; s < to; s += 1) {
    steel.quad(on(s, BOX_OFF_M, -0.16), on(s, -BOX_OFF_M, -0.16), on(s + 1, -BOX_OFF_M, -0.16), on(s + 1, BOX_OFF_M, -0.16), PAINT.slabUnder); // prettier-ignore
    for (const way of [-1, 1]) {
      // From the floor to the chords, or one would look down past one's feet.
      const [a, b] = way < 0 ? [-BOX_OFF_M, -WAY_HALF_M] : [WAY_HALF_M, BOX_OFF_M];
      steel.quad(on(s, a, 0.02), on(s, b, 0.02), on(s + 1, b, 0.02), on(s + 1, a, 0.02), PAINT.blueDeep); // prettier-ignore
    }
  }
  for (const s of lamps) {
    for (const way of [-1, 1]) {
      const head = on(s, way * 1.44, BOX_HIGH_M - 0.16);
      const end = on(s + 0.7, way * 1.44, BOX_HIGH_M - 0.16);
      steel.bar(head, end, 0.1, PAINT.lamp, 4, 0.07, 1.3);
    }
  }
  for (const way of [-1, 1]) net(wires, on, from, to, way * BOX_OFF_M, 0.1, BOX_HIGH_M - 0.1);
  yield;

  garden(steel, below);
  landing(steel, on, below);
}

/** Chain link: thin wires leaning both ways, to be seen from both sides. */
function net(
  wires: Steel,
  on: (s: number, off: number, up?: number) => Point,
  from: number,
  to: number,
  off: number,
  low: number,
  high: number,
): void {
  const tall = high - low;
  const strip = (s0: number, u0: number, s1: number, u1: number): void => {
    const [a, b] = [on(s0, off, low + u0), on(s1, off, low + u1)];
    const t = WIRE_M;
    wires.quad(a, b, [b[0], b[1] + t, b[2]], [a[0], a[1] + t, a[2]], PAINT.link);
    wires.quad([a[0], a[1] + t, a[2]], [b[0], b[1] + t, b[2]], b, a, PAINT.link);
  };
  for (let s = from - tall; s < to; s += WIRE_GAP_M) {
    // Cut off where the fence begins and ends.
    const [s0, s1] = [Math.max(from, s), Math.min(to, s + tall)];
    if (s1 - s0 < 0.05) continue;
    strip(s0, s0 - s, s1, s1 - s);
    strip(s0, tall - (s0 - s), s1, tall - (s1 - s));
  }
}

/** Round bushes and a low wall to sit on, in the round of the ramp and by its foot. */
function garden(steel: Steel, below: Below): void {
  const [mx, mz] = [1156.4, 1842.6];
  for (let n = 0; n < 11; n += 1) {
    const a = n * 2.4;
    const r = n === 0 ? 0 : 0.7 + (n % 4) * 0.72;
    const [x, z] = [mx + Math.cos(a) * r, mz + Math.sin(a) * r];
    bush(steel, [x, below(x, z), z], 0.62 + (n % 3) * 0.12, 0.72 + (n % 2) * 0.18, 700 + n);
  }
  for (const [x, z, n] of [
    [1151.6, 1857.4, 0], [1154.3, 1858.3, 2], [1153.9, 1855.9, 3],
  ] as const) bush(steel, [x, below(x, z), z], 0.7, 0.8, 730 + n); // prettier-ignore
}

function landing(
  steel: Steel,
  on: (s: number, off: number, up?: number) => Point,
  below: Below,
): void {
  for (const [s, off] of BENCHES) {
    const top = (a: number, b: number, up: number): Point => {
      const at = on(s + a, off + b);
      return [at[0], below(at[0], at[2]) + up, at[2]];
    };
    for (const a of [-0.65, 0.65]) steel.bar(top(a, 0, -0.2), top(a, 0, 0.42), 0.12, PAINT.steel, 4, 0.36); // prettier-ignore
    for (const b of [-0.17, 0, 0.17]) steel.bar(top(-0.85, b, 0.46), top(0.85, b, 0.46), 0.14, PAINT.bench, 4, 0.05); // prettier-ignore
    steel.bar(top(-0.85, -0.26, 0.78), top(0.85, -0.26, 0.78), 0.06, PAINT.bench, 4, 0.22);
  }
}
