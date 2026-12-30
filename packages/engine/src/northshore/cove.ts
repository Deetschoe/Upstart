/**
 * Aquatic Park: the white bathhouse that was built like an ocean liner, the round towers that
 * called the swimmers in, the steps over the sand, the pier that goes round the cove, and the
 * table at the foot of Hyde Street on which the cable cars are turned.
 */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { ball, facingOut, lathe, outlined, solid, strut, type Origin } from '../sights/shapes.js';
import { DARK, IRON, lampPost, lay, patch, slat, WHITE } from '../wharf/decking.js';
import type { Hung } from '../wharf/lively.js';
import type { Spot2 } from '../wharf/wharf-plan.js';
import type { Blocker } from '../world/blockers.js';
import { CONCRETE, globeLamp, painted, palm, pole, STONE } from './kit.js';
import { ART } from './north-art.js';
import { lid, shipRail, stadium, wallRound } from './round.js';
import {
  BATH_Y,
  BATHHOUSE,
  BLEACHERS,
  CAR_TRACK,
  COVE_BEACH,
  CURVED_HALF,
  CURVED_PIER,
  CURVED_Y,
  PIER_END,
  TOWERS,
  TURNTABLE,
  WATER_Y,
} from './shore-plan.js';
import { thin } from './ships.js';

const PLASTER: Paint = Object.freeze({ hex: 0xf4f2ea });
const SHADE: Paint = Object.freeze({ hex: 0xd9dad3 });
const SEA_BLUE: Paint = Object.freeze({ hex: 0x2d6f86 });
const GLASS: Paint = Object.freeze({ hex: 0x2f4c58 });
const DECK: Paint = Object.freeze({ hex: 0xb9b4a8 });
const PARAPET: Paint = Object.freeze({ hex: 0xc3beb1 });

type Ground = (x: number, z: number) => number;

/** One storey over another, each shorter than the one it stands on. */
const DECKS = Object.freeze([
  { long: BATHHOUSE.long, wide: BATHHOUSE.wide, y: 0, high: 5.4 },
  { long: 60, wide: 14, y: 5.4, high: 4.2 },
  { long: 30, wide: 10.4, y: 9.6, high: 3.6 },
] as const);

function bathhouse(b: PlaceBuilder, night: boolean): void {
  const lit = night ? painted(ART.bandLit) : null;
  for (const [i, { long, wide, y, high }] of DECKS.entries()) {
    const ring = stadium(long, wide, 7);
    wallRound(b, ring, y, high, 7.4, painted(ART.band), lit);
    // A lip over the windows, as every deck of a ship has one.
    const lip = stadium(long + 1.1, wide + 1.1, 7);
    wallRound(b, lip, y + high - 0.12, 0.42, 40, PLASTER);
    lid(b, lip, y + high + 0.3, i === 0 ? SHADE : PLASTER);
    b.at(0, 0, 0, 0, () => {
      lid(b, [...lip].reverse(), y + high - 0.12, SHADE);
    });
    shipRail(b, lip, y + high + 0.3, WHITE);
  }
  const foot = stadium(BATHHOUSE.long + 0.1, BATHHOUSE.wide + 0.1, 7);
  wallRound(b, foot, -1.6, 2.2, 40, SEA_BLUE);
  // The wheelhouse, with glass that leans out all round, and the mast behind it.
  const top = DECKS[2].y + DECKS[2].high + 0.3;
  b.at(0, top, 4, 0, () => {
    lathe(
      b,
      0,
      0,
      0,
      [
        [3.4, 0],
        [3.4, 0.9],
      ],
      PLASTER,
      16,
    );
    lathe(
      b,
      0,
      0,
      0,
      [
        [3.4, 0.9],
        [3.6, 2.1],
      ],
      night ? { hex: 0xffdf9e, glow: 1.2 } : GLASS,
      16,
    );
    lathe(
      b,
      0,
      0,
      0,
      [
        [4.1, 2.1],
        [4.1, 2.45],
        [0, 2.7],
      ],
      PLASTER,
      16,
    );
  });
  pole(b, 0, top + 2.6, 2, 10);
  strut(b, [-2.4, top + 8.6, 2], [2.4, top + 8.6, 2], 0.12, WHITE, 3);
  for (const z of [-6, -10]) {
    b.tin(0, top, z, 0.55, 0.5, 1.7, PLASTER, { sides: 8, top: null });
    ball(b, 0.2, top + 1.9, z, [0.8, 0.7, 0.8], SEA_BLUE, 8, 5);
  }
  // Doors to the sand, under a round canopy, with steps before them.
  b.at(BATHHOUSE.wide / 2, 0, 0, Math.PI / 2, () => {
    b.box(0, 3.1, 1.2, 13, 0.24, 2.6, PLASTER);
    for (const x of [-6, -2, 2, 6]) b.tin(x, 0, 2.2, 0.14, 0.14, 3.1, WHITE, { sides: 6, top: null }); // prettier-ignore
    for (const x of [-4, 0, 4]) {
      b.panel(x, 0.05, 0.06, 2.4, 2.8, SEA_BLUE);
      for (const s of [-0.56, 0.56]) b.panel(x + s, 0.35, 0.09, 0.8, 2.2, night ? { hex: 0xffe0a0, glow: 1.15 } : GLASS); // prettier-ignore
    }
  });
  // Portholes along the blue of the bow and the stern.
  for (const s of [-1, 1])
    for (const z of [-26, -22, -18, 18, 22, 26])
      b.at((s * BATHHOUSE.wide) / 2, 0, z, (s * Math.PI) / 2, () => {
        b.panel(0, 0.7, 0.07, 0.7, 0.7, SEA_BLUE);
      });
}

function tower(b: PlaceBuilder, y: number, night: boolean): void {
  lathe(b, 0, y - 1, 0, [[2.6, 0], [2.6, 7.4], [3, 7.4], [3, 7.8], [2.6, 7.8], [2.6, 10.4], [3.1, 10.4], [3.1, 10.8], [0, 11]], (ring) => (ring === 5 ? (night ? { hex: 0xffe2a8, glow: 1.15 } : GLASS) : ring === 0 ? PLASTER : SHADE), 14); // prettier-ignore
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    b.box(Math.sin(a) * 2.6, y + 6.8, Math.cos(a) * 2.6, 0.22, 2.6, 0.22, PLASTER);
  }
}

// -- Steps to sit on ------------------------------------------------------------------------------

const ROWS = 8;
const ROW_M = 0.95;
const ROW_UP = 0.6;
const ROW_Y = 2.3;
const [[bx0, bz0], [bx1, bz1]] = [BLEACHERS.from, BLEACHERS.to];
const BLEACH_LONG = Math.hypot(bx1 - bx0, bz1 - bz0);
/** Its middle, and the way down to the water. */
const BLEACH = Object.freeze({
  x: (bx0 + bx1) / 2,
  z: (bz0 + bz1) / 2,
  yawRad: Math.atan2(bz1 - bz0, -(bx1 - bx0)),
});
const [bs, bc] = [Math.sin(BLEACH.yawRad), Math.cos(BLEACH.yawRad)];

function bleachers(b: PlaceBuilder): void {
  b.at(BLEACH.x, 0, BLEACH.z, BLEACH.yawRad, () => {
    for (let i = 0; i < ROWS; i += 1) {
      const [z, y] = [(ROWS - i - 0.5) * ROW_M, ROW_Y + i * ROW_UP];
      b.box(0, y - 1.3, z, BLEACH_LONG, 1.3, ROW_M, i % 2 === 0 ? CONCRETE : { hex: 0xc6c1b4 });
    }
    b.box(0, ROW_Y + ROWS * ROW_UP - 1.8, -0.5, BLEACH_LONG + 0.8, 2.3, 0.4, PARAPET);
    for (const x of [-BLEACH_LONG / 4, BLEACH_LONG / 4])
      for (let i = 0; i < ROWS; i += 1)
        b.box(x, ROW_Y + i * ROW_UP, (ROWS - i - 0.2) * ROW_M, 1.3, ROW_UP / 2, 0.5, STONE);
  });
}
/** The step under a point, or null beside them. */
export function rowAt(x: number, z: number): number | null {
  const [dx, dz] = [x - BLEACH.x, z - BLEACH.z];
  const [px, pz] = [dx * bc - dz * bs, dx * bs + dz * bc];
  if (Math.abs(px) > BLEACH_LONG / 2 || pz < -0.3 || pz > ROWS * ROW_M) return null;
  return ROW_Y + (ROWS - 1 - Math.min(ROWS - 1, Math.max(0, Math.floor(pz / ROW_M)))) * ROW_UP;
}
/** A seat so far along the row, counted from the lowest. */
export const seatAt = (along: number, row: number): Spot2 => {
  const z = (ROWS - row - 0.4) * ROW_M;
  return [BLEACH.x + along * bc + z * bs, BLEACH.z - along * bs + z * bc];
};
export const SEAT_YAW = BLEACH.yawRad;

// -- The pier round the cove ----------------------------------------------------------------------

/** The edge of the pier, so far to the side of its middle. */
function edge(by: number): Spot2[] {
  return CURVED_PIER.map(([x, z], i) => {
    const [ax, az] = CURVED_PIER[Math.max(0, i - 1)] ?? [x, z];
    const [cx, cz] = CURVED_PIER[Math.min(CURVED_PIER.length - 1, i + 1)] ?? [x, z];
    const long = Math.hypot(cx - ax, cz - az) || 1;
    return [x + ((cz - az) / long) * by, z - ((cx - ax) / long) * by];
  });
}
const EDGES: readonly (readonly Spot2[])[] = Object.freeze([
  edge(CURVED_HALF - 0.4),
  edge(0.4 - CURVED_HALF),
]);

/** A low wall of concrete with a pipe along it, and the square piles it all stands on. */
function curvedPier(b: PlaceBuilder, night: boolean): void {
  const y = CURVED_Y;
  for (const line of EDGES)
    line.forEach((p, i) => {
      const q = line[i + 1];
      if (q === undefined) return;
      const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
      b.at((p[0] + q[0]) / 2, y, (p[1] + q[1]) / 2, Math.atan2(q[0] - p[0], q[1] - p[1]), () => {
        b.box(0, -0.7, 0, 0.5, 1.5, long + 0.25, PARAPET);
        slat(b, [0, 1.06, -long / 2], [0, 1.06, long / 2], 0.09, IRON);
        for (let z = -long / 2 + 2; z < long / 2; z += 5.6) {
          b.box(0, 0.78, z, 0.08, 0.3, 0.08, IRON);
          b.box(0, WATER_Y - y - 1, z, 0.9, 3.6, 0.9, { hex: 0x57534a });
        }
      });
    });
  const [left = [], right = []] = EDGES;
  left.forEach((p, i) => {
    const [q, r, t] = [right[i], right[i + 1], left[i + 1]];
    if (q === undefined || r === undefined || t === undefined) return;
    const flat = ([x, z]: Spot2): Point => [x, y + 0.04, z];
    b.quad(flat(p), flat(q), flat(r), flat(t), i % 2 === 0 ? DECK : { hex: 0xb2ada1 });
  });
  CURVED_PIER.forEach(([x, z], i) => {
    if (i === 0 || i === CURVED_PIER.length - 1) return;
    const [ex, ez] = EDGES[i % 2]?.[i] ?? [x, z];
    globeLamp(b, ex + (x - ex) * 0.12, ez + (z - ez) * 0.12, y, 5);
  });
  // The round house at its end, where the wind blows through, and a bench all round it.
  b.at(PIER_END.x, y, PIER_END.z, 0.3, () => {
    lid(b, circle(PIER_END.r - 0.5, 24), 0.05, DECK);
    const ring = 6.4;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      b.box(Math.sin(a) * ring, 0, Math.cos(a) * ring, 0.7, 3.6, 0.7, PARAPET);
    }
    lathe(b, 0, 0, 0, [[7.6, 3.6], [7.6, 4.3], [6.6, 4.3], [6.6, 4.9], [0, 5.3]], { hex: 0xb3ada0 }, 16); // prettier-ignore
    lathe(
      b,
      0,
      3.6,
      0,
      [
        [0, 0],
        [7.6, 0],
      ],
      { hex: 0x8c877b },
      16,
    );
    lathe(
      b,
      0,
      0,
      0,
      [
        [2.9, 0],
        [2.9, 0.5],
        [1.6, 0.5],
        [1.6, 3.6],
      ],
      CONCRETE,
      12,
    );
    if (night) b.shining(() => { ball(b, 0, 3.2, 4.4, [0.3, 0.3, 0.3], { hex: 0xfff0c8 }, 7, 5); }); // prettier-ignore
    // The wall round the edge of the round place, open to the pier.
    const wall = PIER_END.r - 0.6;
    for (let i = 0; i < 20; i += 1) {
      const a = ((i + 0.5) / 20) * Math.PI * 2;
      if (!isWalled(a + 0.3)) continue;
      b.at(Math.sin(a) * wall, 0, Math.cos(a) * wall, a, () => {
        b.box(0, -0.7, 0, 5.4, 1.5, 0.5, PARAPET);
      });
    }
  });
}
const TO_PIER = Math.atan2(-503 - PIER_END.x, -3543 - PIER_END.z);
const isWalled = (turn: number): boolean => {
  const off = Math.atan2(Math.sin(turn - TO_PIER), Math.cos(turn - TO_PIER));
  return Math.abs(off) > 0.62;
};

// -- The table that turns the cars ----------------------------------------------------------------

export const APRON_R = 8.6;
/** The way the rails leave it. */
const [[cx0, cz0] = [0, 0], , [cx1, cz1] = [0, 1]] = CAR_TRACK;
export const HYDE_RAD = Math.atan2(cx1 - cx0, cz1 - cz0);
export const TABLE_Y = TURNTABLE.y + 0.12;
const circle = (r: number, count: number): readonly Spot2[] =>
  Array.from({ length: count }, (_, i): Spot2 => {
    const a = (i / count) * Math.PI * 2;
    return [Math.sin(a) * r, Math.cos(a) * r];
  });

/** Cobbles up to the street, with two rails and the slot of the cable between them. */
function carTrack(b: PlaceBuilder, ground: Ground): void {
  CAR_TRACK.slice(1).forEach((to, i) => {
    const from = CAR_TRACK[i] ?? to;
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [ux, uz] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
    const steps = Math.ceil(long / 3.8);
    const at = (t: number, off: number, up: number): Point => {
      const [x, z] = [from[0] + ux * long * t - uz * off, from[1] + uz * long * t + ux * off];
      return [x, Math.max(TABLE_Y, ground(x, z) + 0.07) + up, z];
    };
    for (let k = 0; k < steps; k += 1) {
      const strip = (l: number, r: number, up: number): [Point, Point, Point, Point] => [
        at(k / steps, l, up),
        at(k / steps, r, up),
        at((k + 1) / steps, r, up),
        at((k + 1) / steps, l, up),
      ];
      patch(b, strip(-1.9, 1.9, 0), 1, 1, painted(ART.cobbles));
      for (const off of [-0.54, 0, 0.54]) b.quad(...strip(off - 0.05, off + 0.05, 0.025), IRON);
    }
  });
}

function* tableYard(b: PlaceBuilder): Generator<void, void, void> {
  const { x, z } = TURNTABLE;
  yield* lay(b, circle(APRON_R, 24).map(([dx, dz]): Spot2 => [x + dx, z + dz]), 3, painted(ART.cobbles), () => TABLE_Y); // prettier-ignore
  b.at(x, TABLE_Y, z, HYDE_RAD, () => {
    circle(APRON_R, 24).forEach((p, i, ring) => {
      const q = ring[(i + 1) % ring.length] ?? p;
      patch(b, [[p[0], -2.4, p[1]], [q[0], -2.4, q[1]], [q[0], 0, q[1]], [p[0], 0, p[1]]], 1, 1, STONE); // prettier-ignore
      // An iron fence on the side to the park, for those who wait and those who only look.
      const a = ((i + 0.5) / 24) * Math.PI * 2;
      if (Math.cos(a) > -0.2) return;
      const [f, g] = [p, q].map(([px, pz]): Spot2 => [px * 0.96, pz * 0.96]) as [Spot2, Spot2];
      for (const up of [0.35, 1.02]) slat(b, [f[0], up, f[1]], [g[0], up, g[1]], 0.07, IRON);
      for (let k = 0; k < 5; k += 1) {
        const t = k / 5;
        b.box(f[0] + (g[0] - f[0]) * t, 0, f[1] + (g[1] - f[1]) * t, 0.05, k === 0 ? 1.2 : 1, 0.05, IRON); // prettier-ignore
      }
    });
    lathe(
      b,
      0,
      0.015,
      0,
      [
        [5.75, 0],
        [5.4, 0.01],
      ],
      DARK,
      28,
    );
    lampPost(b, -7.4, -3, 0, 5);
    lampPost(b, 7.2, 3.4, 0, 5);
    b.box(7.3, 0, -1.4, 0.16, 2.6, 0.16, { hex: 0x6d3a2a });
    b.box(7.3, 1.9, -1.4, 0.2, 0.7, 1.5, { hex: 0x7c1f2c });
    b.box(7.3, 2.6, -1.4, 0.28, 0.1, 1.7, { hex: 0xd8b04a });
  });
}

/** One of the little cars: open benches in front, a cabin behind, and a roof with windows in it. */
export function cableCar(b: PlaceBuilder): void {
  const [maroon, cream, trim, seat]: Paint[] = [
    { hex: 0x7c1f2c },
    { hex: 0xf0e3c2 },
    { hex: 0x2c5a7c },
    { hex: 0xa9713f },
  ];
  if (!maroon || !cream || !trim || !seat) return;
  b.box(0, 0.12, 0, 1.6, 0.4, 7.4, DARK);
  b.box(0, 0.5, 0, 2.3, 0.14, 8.3, { hex: 0x5a4030 });
  // The cabin.
  b.box(0, 0.64, -2.1, 2.24, 0.85, 3.7, maroon);
  b.box(0, 1.49, -2.1, 2.2, 0.94, 3.66, GLASS);
  for (const z of [-3.92, -3, -2.1, -1.2, -0.28])
    for (const s of [-1, 1]) b.box(s * 1.1, 1.45, z, 0.07, 1.02, 0.14, cream);
  b.box(0, 0.98, -2.1, 2.27, 0.1, 3.74, { hex: 0xd8b04a });
  // The open part: benches back to back, and poles to hang on by.
  for (const s of [-1, 1]) {
    b.box(s * 0.55, 0.64, 1.9, 0.5, 0.42, 3.4, seat);
    b.box(s * 0.32, 1.06, 1.9, 0.08, 0.62, 3.4, seat);
    for (const z of [0.2, 1.5, 2.8, 3.8])
      b.tin(s * 1.08, 0.6, z, 0.035, 0.035, 1.9, { hex: 0xd8b04a }, { sides: 4, top: null });
    b.box(s * 1.24, 0.34, 1.9, 0.3, 0.07, 3.7, { hex: 0x5a4030 });
  }
  b.box(0, 0.6, 3.95, 2.2, 0.95, 0.1, maroon);
  b.box(0, 1.55, 3.95, 0.5, 0.45, 0.14, trim);
  ball(b, 0, 1.2, 4.05, [0.17, 0.17, 0.1], { hex: 0xffe9b0, glow: 1.2 }, 8, 5);
  // The man's levers, in the middle of the front.
  for (const x of [-0.16, 0.1]) strut(b, [x, 0.64, 1.2], [x, 1.9, 0.9], 0.06, IRON, 3);
  b.box(0, 2.46, 0, 2.5, 0.13, 8.5, cream);
  b.box(0, 2.59, -0.1, 1.36, 0.34, 6.8, maroon);
  for (let z = -3; z <= 2.8; z += 0.97)
    for (const s of [-1, 1]) b.box(s * 0.68, 2.66, z, 0.05, 0.2, 0.7, { hex: 0xe9cf8f });
  b.box(0, 2.93, -0.1, 1.6, 0.1, 7.2, cream);
  for (const s of [-1, 1]) b.box(s * 1.22, 2.6, 0, 0.05, 0.28, 5, trim);
}

/** The table itself, with the car that stands on it. */
export function turningTable(b: PlaceBuilder): void {
  const boards = 13;
  for (let i = 0; i < boards; i += 1) {
    const [x0, x1] = [i, i + 1].map((k) => ((k / boards) * 2 - 1) * 5.36) as [number, number];
    const reach = (x: number): number => Math.sqrt(Math.max(0, 5.4 * 5.4 - x * x));
    const [p, q] = [reach(x0), reach(x1)];
    b.quad([x0, 0.03, p], [x1, 0.03, q], [x1, 0.03, -q], [x0, 0.03, -p], { hex: i % 2 === 0 ? 0x4c3c30 : 0x57463a }); // prettier-ignore
  }
  for (const off of [-0.54, 0, 0.54]) b.box(off, 0.02, 0, 0.09, 0.04, 10.6, { hex: 0x9ba1a3 });
  for (const s of [-1, 1]) strut(b, [s * 4.6, 0.5, -1.4], [s * 4.6, 0.5, 1.4], 0.12, IRON, 3);
  for (const s of [-1, 1]) for (const z of [-1.4, 1.4]) b.box(s * 4.6, 0, z, 0.1, 0.5, 0.1, IRON);
  b.at(0, 0.02, 0, 0, () => {
    cableCar(b);
  });
}

// -- Everything together --------------------------------------------------------------------------

/** From the axes of the bathhouse, x out over the sand and z to its bow, to the city. */
const [hs, hc] = [Math.sin(BATHHOUSE.yawRad), Math.cos(BATHHOUSE.yawRad)];
export const bathSpot = (x: number, z: number): Spot2 => [
  BATHHOUSE.x + x * hc + z * hs,
  BATHHOUSE.z - x * hs + z * hc,
];
/** The walk before it: from the wall of the house to the edge over the sand. */
const WALK = Object.freeze({ from: BATHHOUSE.wide / 2 - 1, to: 15.4, half: 60 });
const BATH_PALMS: readonly Spot2[] = Object.freeze([
  bathSpot(8, -47),
  bathSpot(3, -53),
  bathSpot(8, 47),
  bathSpot(3, 54),
]);

export function* raiseCove(
  b: PlaceBuilder,
  ground: Ground,
  night: boolean,
): Generator<void, void, void> {
  b.at(BATHHOUSE.x, BATH_Y, BATHHOUSE.z, BATHHOUSE.yawRad, () => {
    bathhouse(b, night);
  });
  yield;
  // The walk between it and the sand, with the wall one jumps down from.
  b.at(BATHHOUSE.x, BATH_Y, BATHHOUSE.z, BATHHOUSE.yawRad, () => {
    const { from, to, half } = WALK;
    b.quad([from, 0.04, half], [to, 0.04, half], [to, 0.04, -half], [from, 0.04, -half], { hex: 0xd6cfbd }); // prettier-ignore
    b.quad([to, -2.6, half], [to, -2.6, -half], [to, 0.04, -half], [to, 0.04, half], CONCRETE);
    for (const z of [-half, half]) b.box((from + to) / 2, -2.6, z, to - from, 2.62, 0.3, CONCRETE);
    for (let z = -56; z <= 56; z += 16) globeLamp(b, to - 0.8, z, 0, 4.2);
  });
  for (const [x, z] of BATH_PALMS) palm(b, x, BATH_Y - 0.4, z, 7);
  for (const [x, z] of TOWERS)
    b.at(x, 0, z, 0, () => {
      tower(b, ground(x, z), night);
    });
  bleachers(b);
  yield;
  // Towels, with what was brought along beside them.
  COVE_BEACH.slice(2).forEach(([x, z], i) => {
    for (let k = 0; k < 3; k += 1) {
      const [tx, tz] = [x + 6 + k * 13, z + 6 - k * 3.2 + (i % 2) * 2];
      const y = ground(tx, tz) + 0.07;
      if (y < WATER_Y + 0.5) continue;
      const hex = [0xe4574a, 0x2f8f86, 0xf0b53a, 0x4a5fa8][(i + k) % 4] ?? 0xe4574a;
      b.at(tx, y, tz, i + k * 1.3, () => {
        b.box(0, 0, 0, 1, 0.03, 1.9, { hex });
        b.box(0, 0.02, 0, 1.02, 0.02, 0.4, WHITE);
        if (k === 1) b.box(0.9, 0, 0.4, 0.5, 0.36, 0.34, { hex: 0xf4f1e6 });
      });
    }
  });
  yield;
  curvedPier(b, night);
  yield;
  yield* tableYard(b);
  carTrack(b, ground);
  // The buoys on their line, that say how far one is to swim.
  for (let i = 0; i < 26; i += 1) {
    const t = i / 25;
    const [x, z] = [-560 + 220 * t, -3165 - 60 * t + Math.sin(t * Math.PI) * -26];
    ball(b, x, WATER_Y + 0.05, z, [0.3, 0.24, 0.3], i % 4 === 0 ? { hex: 0xef7a2c } : WHITE, 6, 4);
  }
}

const NOUGHT: Origin = Object.freeze({ x: 0, y: 0, z: 0 });
export function coveSolids(ground: Ground): readonly Blocker[] {
  const [s, c] = [Math.sin(BATHHOUSE.yawRad), Math.cos(BATHHOUSE.yawRad)];
  const hull = stadium(BATHHOUSE.long, BATHHOUSE.wide, 5).map(([x, z]): Spot2 => [
    BATHHOUSE.x + x * c + z * s,
    BATHHOUSE.z - x * s + z * c,
  ]);
  return [
    outlined(facingOut(hull), BATH_Y + 4.5),
    ...EDGES.flatMap((line) => line.slice(1).map((q, i) => thin(line[i] ?? q, q, CURVED_Y + 0.8))),
    ...TOWERS.map(([x, z]) => solid(NOUGHT, x, z, 5, 5, ground(x, z) + 10)),
    ...BATH_PALMS.map(([x, z]) => solid(NOUGHT, x, z, 0.9, 0.9, 11)),
    solid(NOUGHT, PIER_END.x, PIER_END.z, 5.4, 5.4, CURVED_Y + 0.5),
  ];
}

const CAPS = [0xf7d23c, 0xf4f1e6, 0xef6b3a, 0x58b6d8, 0xf29bd0] as const;
/** Those who swim there every morning of the year: a cap, two arms and what they stir up. */
export const SWIMMERS: readonly Hung[] = Object.freeze(
  Array.from({ length: 14 }, (_, i): Hung => {
    const [cx, cz] = [-520 + (i % 7) * 34, -3150 - Math.floor(i / 7) * 34 - (i % 3) * 9];
    const [long, beat] = [13 + (i % 4) * 5, i * 2.7];
    const isEast = i % 2 === 0;
    return {
      farM: 260,
      build(b): void {
        const skin: Paint = { hex: [0xe8b48f, 0x9a6b4a, 0xc98d64][i % 3] ?? 0xe8b48f };
        const ahead = isEast ? 1 : -1;
        ball(b, 0, 0.1, 0, [0.15, 0.17, 0.15], { hex: CAPS[i % CAPS.length] ?? CAPS[0] }, 7, 5);
        ball(b, ahead * 0.09, 0.05, 0, [0.09, 0.1, 0.1], skin, 6, 4);
        // Goggles, and a mouth that wants air.
        for (const side of [-0.045, 0.045]) b.box(ahead * 0.165, 0.055, side, 0.05, 0.05, 0.07, { hex: 0x1f2a33 }); // prettier-ignore
        b.box(ahead * 0.165, -0.015, 0, 0.03, 0.03, 0.07, { hex: 0x7c3a30 });
        b.box(-ahead * 0.5, -0.06, 0, 0.7, 0.1, 0.36, skin);
        strut(b, [-ahead * 0.2, 0.02, 0.2], [ahead * 0.3, 0.32, 0.34], 0.09, skin, 3);
        strut(b, [ahead * 0.3, 0.32, 0.34], [ahead * 0.62, 0.02, 0.28], 0.08, skin, 3);
        for (const s of [-1, 1]) {
          const foam: readonly Point[] = [
            [-ahead * 0.9, 0.02, s * 0.1],
            [-ahead * 2, 0.02, s * 0.5],
            [-ahead * 1.5, 0.02, s * 0.12],
          ];
          const [p, q, r] = foam;
          if (p && q && r) {
            b.triangle(p, q, r, WHITE);
            b.triangle(r, q, p, WHITE);
          }
        }
      },
      place(out, t): void {
        // Up and down in the same water; nobody sees where they turn round, for they dive there.
        const way = ((t * 0.9 + beat * 9) % (long * 2.4)) / (long * 2);
        const under = way > 1 ? -1.2 : 0;
        out.x = cx + (isEast ? 1 : -1) * (Math.min(1, way) - 0.5) * long * 2;
        out.z = cz + Math.sin(t * 0.21 + beat) * 0.8;
        out.y = WATER_Y + Math.sin(t * 3.1 + beat) * 0.05 + under;
      },
    };
  }),
);
