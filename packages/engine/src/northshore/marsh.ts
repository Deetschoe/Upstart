/** The marsh behind the beach: reeds, herons, a walk of boards over the water, fences, driftwood. */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { ball, layOut, strut } from '../sights/shapes.js';
import { lay, railing, TIMBER } from '../wharf/decking.js';
import type { Spot2 } from '../wharf/wharf-plan.js';
import type { Blocker } from '../world/blockers.js';
import { drain, onRun } from './kit.js';
import { BOARDWALK, CRISSY_SHORE, EAST_BEACH, MARSH } from './shore-plan.js';

type Ground = (x: number, z: number) => number;

const WALK_HALF = 1.5;
const WALK_UP = [1.8, 1.65, 1.6, 1.3] as const;
const WALK = BOARDWALK.map(([x, z], i): [number, number, number] => [x, WALK_UP[i] ?? 1.6, z]);
export const walkAt = (x: number, z: number): number | null => onRun(WALK, WALK_HALF, x, z);

/** The two edges of the boards. */
function sides(): [Spot2, Spot2][] {
  return BOARDWALK.map(([x, z], i) => {
    const [ax, az] = BOARDWALK[Math.max(0, i - 1)] ?? [x, z];
    const [bx, bz] = BOARDWALK[Math.min(BOARDWALK.length - 1, i + 1)] ?? [x, z];
    const long = Math.hypot(bx - ax, bz - az) || 1;
    const [ox, oz] = [((bz - az) / long) * WALK_HALF, (-(bx - ax) / long) * WALK_HALF];
    return [
      [x + ox, z + oz],
      [x - ox, z - oz],
    ];
  });
}

export function boardwalk(b: PlaceBuilder): void {
  const edge = sides();
  for (let i = 0; i + 1 < edge.length; i += 1) {
    const [p, q] = [edge[i], edge[i + 1]];
    const [from, to] = [WALK_UP[i] ?? 1.6, WALK_UP[i + 1] ?? 1.6];
    if (p === undefined || q === undefined) continue;
    const ring = [p[0], q[0], q[1], p[1]];
    drain(lay(b, ring, 3, TIMBER, (x, z) => walkAt(x, z) ?? (from + to) / 2));
    railing(b, p[0], q[0], from, to);
    railing(b, p[1], q[1], from, to);
    const long = Math.hypot(q[0][0] - p[0][0], q[0][1] - p[0][1]);
    for (let k = 0; k * 5 < long; k += 1) {
      const t = (k * 5) / long;
      for (const s of [0, 1] as const) {
        const [ax, az] = [p[s][0] + (q[s][0] - p[s][0]) * t, p[s][1] + (q[s][1] - p[s][1]) * t];
        b.tin(ax, -1.2, az, 0.16, 0.14, from + 1.1, { hex: 0x6b5642 }, { sides: 5, top: null });
      }
    }
  }
}

const REEDS = [0xa9b45c, 0x8fa04c, 0xc9b670, 0xb7ad5e] as const;
const BLADES = 8;
/** A clump of stalks that fan out, each seen from either side. */
export function reeds(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  high: number,
  seed: number,
): void {
  for (let i = 0; i < BLADES; i += 1) {
    const turn = seed * 1.7 + i * 2.4;
    const [ux, uz] = [Math.sin(turn), Math.cos(turn)];
    const paint: Paint = { hex: REEDS[(seed + i) % 4] ?? REEDS[0] };
    const wide = 0.07 + (i % 3) * 0.02;
    const out = 0.12 + (i % 4) * 0.13;
    const [px, pz] = [x + ux * out, z + uz * out];
    const lean = high * (0.12 + (i % 3) * 0.1);
    const top: Point = [px + ux * lean, y + high * (0.7 + ((seed + i) % 4) * 0.13), pz + uz * lean];
    const [p, q]: [Point, Point] = [
      [px - uz * wide, y - 0.3, pz + ux * wide],
      [px + uz * wide, y - 0.3, pz - ux * wide],
    ];
    b.triangle(p, q, top, paint);
    b.triangle(q, p, top, paint);
  }
}

/** A tall white bird on one leg. */
function heron(b: PlaceBuilder, x: number, y: number, z: number, yaw: number): void {
  const white: Paint = { hex: 0xf4f3ec };
  const leg: Paint = { hex: 0x3a3a34 };
  b.at(x, y, z, yaw, () => {
    b.box(0, -0.4, 0, 0.03, 0.95, 0.03, leg);
    ball(b, 0, 0.72, -0.05, [0.14, 0.17, 0.32], white, 6, 4);
    strut(b, [0, 0.8, 0.2], [0, 1.1, 0.33], 0.07, white, 3);
    strut(b, [0, 1.1, 0.33], [0, 1.32, 0.24], 0.06, white, 3);
    strut(b, [0, 1.32, 0.24], [0, 1.3, 0.62], 0.035, { hex: 0xe5a53a }, 3);
  });
}

/** Points along a line, so many metres apart. */
export function* pointsOn(
  line: readonly Spot2[],
  stepM: number,
  isRound = false,
): Generator<readonly [x: number, z: number, i: number]> {
  // prettier-ignore
  let n = 0;
  let left = 0;
  const ends = isRound ? line.length : line.length - 1;
  for (let i = 0; i < ends; i += 1) {
    const [p, q] = [line[i], line[(i + 1) % line.length]];
    if (p === undefined || q === undefined) continue;
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    let on = left;
    for (; on < long; on += stepM) {
      yield [p[0] + ((q[0] - p[0]) * on) / long, p[1] + ((q[1] - p[1]) * on) / long, n];
      n += 1;
    }
    left = on - long;
  }
}

export function* raiseMarsh(b: PlaceBuilder, ground: Ground): Generator<void, void, void> {
  boardwalk(b);
  yield;
  for (const [x, z, i] of pointsOn(MARSH, 2.1, true)) {
    // They stand together, with open water between one lot and the next.
    if (Math.sin(i * 0.23) + Math.sin(i * 0.071) < -0.35) continue;
    const [ox, oz] = [Math.sin(i * 5.3) * 2.6, Math.cos(i * 3.7) * 2.6];
    if (walkAt(x + ox, z + oz) !== null) continue;
    reeds(b, x + ox, Math.max(-0.4, ground(x + ox, z + oz)), z + oz, 1.3 + (i % 4) * 0.25, i);
    if (i % 60 === 0) yield;
  }
  for (const [x, z, yaw] of [
    [-3134, -2930, 1.2],
    [-3160, -2900, -0.6],
    [-3092, -2905, 2.6],
    [-3300, -2860, 0.4],
    [-3480, -2820, 1.9],
  ] as const) {
    heron(b, x, -0.35, z, yaw);
    reeds(b, x + 1.4, -0.4, z + 0.8, 1.2, Math.round(-x));
  }
}

const WOOD: Paint = Object.freeze({ hex: 0x9b8d7c });
/** Tree trunks the sea has brought, bleached and lying as they came. */
export function driftwood(b: PlaceBuilder, ground: Ground): void {
  for (const line of [CRISSY_SHORE, EAST_BEACH])
    for (const [x, z, i] of pointsOn(line, 47)) {
      const [ox, oz] = [Math.sin(i * 4.1) * 8, 9 + Math.sin(i * 2.3) * 4];
      const y = ground(x + ox, z + oz);
      const turn = 1.2 + Math.sin(i * 9.1);
      const [ux, uz] = [Math.sin(turn), Math.cos(turn)];
      const long = 1.6 + (i % 3) * 0.8;
      strut(b, [x + ox - ux * long, y + 0.12, z + oz - uz * long], [x + ox + ux * long, y + 0.24, z + oz + uz * long], 0.32, WOOD); // prettier-ignore
      strut(b, [x + ox, y + 0.15, z + oz], [x + ox + uz * 0.9, y + 0.75, z + oz - ux * 0.9], 0.13, WOOD, 3); // prettier-ignore
    }
}

/** Posts with two round rails, which keep feet off the dunes. */
export function duneFence(b: PlaceBuilder, line: readonly Spot2[], ground: Ground): void {
  let last: Point | null = null;
  for (const [x, z, i] of pointsOn(line, 4.5)) {
    const y = ground(x, z);
    b.tin(x, y - 0.2, z, 0.1, 0.09, 1.15, WOOD, { sides: 5 });
    if (last !== null)
      for (const up of [0.45, 0.82])
        strut(b, [last[0], last[1] + up, last[2]], [x, y + up, z], 0.09, WOOD, 3);
    last = [x, y, z];
    if (i % 5 === 2) reeds(b, x + 0.4, y, z - 1.6, 0.8, i);
  }
}

/** The rails of the boards, a piece for every stretch and side. */
export const marshSolids = (): Blocker[] => {
  const edge = sides();
  const { fence } = layOut({ x: 0, y: 0, z: 0 }, 0);
  return edge.slice(0, -1).flatMap((p, i) => {
    const q = edge[i + 1] ?? p;
    return ([0, 1] as const).map((s) => fence(p[s][0], p[s][1], q[s][0], q[s][1], 2.8, 0.16));
  });
};
