/**
 * The marinas on both sides of the pier and the lagoon of the fishing boats: floating docks with
 * a slip for everybody, a gangway down to them from the planks, and the walls of rock outside.
 * All of the boats are one mesh, and those near enough to be seen moving do.
 */

import { type BufferAttribute, DynamicDrawUsage, type Mesh } from 'three';

import { PlaceBuilder, type Paint, type Point } from '../places/place-builder.js';
import { choose, dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Step } from '../sights/scene.js';
import { ball, meshOf, strut, type Origin } from '../sights/shapes.js';
import { DARK, PILE, railing, WHITE } from './decking.js';
import {
  BREAKWATERS,
  DECK_Y,
  DOCKS,
  SHORE_Y,
  WATER_Y,
  type Dock,
  type Spot2,
} from './wharf-plan.js';

export const DOCK_Y = 0.2;
const GANG_M = 10;
const GANG_HALF = 0.85;
const WALK_HALF = 1.2;
const FINGER_HALF = 0.42;
/** This many of them rock at a time, the nearest, and only this near. */
const ROCKING = 16;
const ROCKS_M = 95;

/** Where the fishermen tie up: floats along the lagoon, and one gangway down from the street. */
const LAGOON_DOCKS: readonly Dock[] = Object.freeze([
  { from: [254, -3271], to: [140, -3274], everyM: 9, left: 0, right: 13 },
  { from: [259.6, -3312], to: [150, -3316], everyM: 9, left: 12, right: 12 },
]);
const ALL_DOCKS: readonly Dock[] = Object.freeze([...DOCKS, ...LAGOON_DOCKS]);
/** Docks nobody can get down to except from the water. */
const CUT_OFF: ReadonlySet<number> = new Set([4, 7]);

/** A harbour of any place: its docks, and what is moored at them. */
export interface Harbour {
  readonly docks: readonly Dock[];
  readonly cutOff: ReadonlySet<number>;
  /** How high the street is where the gangway of a dock begins. */
  topOf(index: number): number;
  /** How many berths of a dock are taken, out of one. */
  shareOf(index: number): number;
  /** Whether those are the old boats that go out for crab. */
  isForCrab(index: number): boolean;
  readonly walls: readonly (readonly Spot2[])[];
  readonly seed: number;
}
const WHARF_HARBOUR: Harbour = Object.freeze({
  docks: ALL_DOCKS,
  cutOff: CUT_OFF,
  topOf: (index: number) => (index >= DOCKS.length ? SHORE_Y : DECK_Y),
  shareOf: (index: number) => (index >= DOCKS.length ? 0.7 : 0.42),
  isForCrab: (index: number) => index >= DOCKS.length,
  walls: BREAKWATERS,
  seed: 1978,
});

interface Way {
  readonly long: number;
  /** Along it, and to the left of that. */
  readonly ux: number;
  readonly uz: number;
}
function wayOf({ from, to }: Dock): Way {
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const long = Math.hypot(dx, dz);
  return { long, ux: dx / long, uz: dz / long };
}

/** Where rails open for a gangway, in metres of the city. */
export const GANGWAYS: readonly Spot2[] = Object.freeze(
  ALL_DOCKS.filter((_, i) => !CUT_OFF.has(i)).map(({ from }) => from),
);

/** The boards of a dock or a gangway under a point, or null. */
export function dockAt(x: number, z: number, harbour = WHARF_HARBOUR): number | null {
  for (let i = 0; i < harbour.docks.length; i += 1) {
    const one = harbour.docks[i];
    if (one === undefined) continue;
    const { long, ux, uz } = wayOf(one);
    const [dx, dz] = [x - one.from[0], z - one.from[1]];
    const along = dx * ux + dz * uz;
    if (along < -0.6 || along > long) continue;
    const off = dx * uz - dz * ux;
    const isCut = harbour.cutOff.has(i);
    if (!isCut && along < GANG_M && Math.abs(off) <= GANG_HALF) {
      const top = harbour.topOf(i);
      return top + (DOCK_Y - top) * Math.min(1, Math.max(0, along / GANG_M));
    }
    if (along < GANG_M - 0.8) continue;
    if (Math.abs(off) <= WALK_HALF) return DOCK_Y;
    const near = Math.abs(((along + one.everyM / 2) % one.everyM) - one.everyM / 2);
    if (along > GANG_M + 2 && near <= FINGER_HALF && off < one.left && off > -one.right)
      return DOCK_Y;
  }
  return null;
}

const HULLS = [0xf4f3ee, 0xf4f3ee, 0xe9ecec, 0x24476b, 0xf7f0da, 0x8b2f2a, 0x2f6d6a] as const;
const COVERS = [0x2a5a92, 0x2a5a92, 0x1f3f63, 0x8c2f33, 0x2f6d6a, 0xd8cfb8] as const;
const GLASS: Paint = Object.freeze({ hex: 0x2b3f4b });
const TEAK: Paint = Object.freeze({ hex: 0xb08a5c });

/** The outline of a hull from the stern to the bow, as shares of its half width, and its sheer. */
const STATIONS = [
  [-0.5, 0.72, 1],
  [-0.2, 1, 0.96],
  [0.12, 0.96, 1],
  [0.34, 0.62, 1.12],
  [0.5, 0.03, 1.32],
] as const;

function hull(
  b: PlaceBuilder,
  long: number,
  wide: number,
  high: number,
  side: Paint,
  deck: Paint,
): void {
  const at = (i: number, s: number, isLow: boolean): Point => {
    const [z, w, up] = STATIONS[i] ?? STATIONS[0];
    return isLow
      ? [s * w * wide * 0.42, -0.25, z * long * 0.93]
      : [(s * w * wide) / 2, up * high, z * long];
  };
  for (let i = 0; i + 1 < STATIONS.length; i += 1) {
    b.quad(at(i, -1, true), at(i + 1, -1, true), at(i + 1, -1, false), at(i, -1, false), side);
    b.quad(at(i + 1, 1, true), at(i, 1, true), at(i, 1, false), at(i + 1, 1, false), side);
    b.quad(at(i + 1, -1, false), at(i + 1, 1, false), at(i, 1, false), at(i, -1, false), deck);
  }
  b.quad(at(0, 1, true), at(0, -1, true), at(0, -1, false), at(0, 1, false), side);
}

/** A cabin with a band of glass, narrower at the top. */
function cabin(
  b: PlaceBuilder,
  y: number,
  z0: number,
  z1: number,
  wide: number,
  high: number,
  paint: Paint,
): void {
  const ring = (w: number, near: number, far: number, up: number): readonly Point[] => [
    [-w / 2, up, far],
    [w / 2, up, far],
    [w / 2, up, near],
    [-w / 2, up, near],
  ];
  const levels = [
    ring(wide, z0, z1, y),
    ring(wide * 0.97, z0 + 0.05, z1 - 0.12, y + high * 0.4),
    ring(wide * 0.9, z0 + 0.12, z1 - 0.4, y + high * 0.82),
    ring(wide * 0.92, z0 + 0.05, z1 - 0.3, y + high),
  ];
  for (let k = 0; k < 3; k += 1) {
    for (let i = 0; i < 4; i += 1) {
      const [low, up] = [levels[k] ?? [], levels[k + 1] ?? []];
      const [p, q, r, s] = [low[i], low[(i + 1) % 4], up[(i + 1) % 4], up[i]];
      if (p !== undefined && q !== undefined && r !== undefined && s !== undefined)
        b.quad(p, q, r, s, k === 1 ? GLASS : paint);
    }
  }
  const [p, q, r, s] = levels[3] ?? [];
  if (p !== undefined && q !== undefined && r !== undefined && s !== undefined)
    b.quad(p, q, r, s, paint);
}

/** A wire: a ribbon on edge, seen from either side. From above there is nothing of it to see. */
function stay(b: PlaceBuilder, p: Point, q: Point, thick: number, paint: Paint): void {
  const h = thick / 2;
  const [p0, q0]: Point[] = [
    [p[0], p[1] - h, p[2] - h],
    [q[0], q[1] - h, q[2] - h],
  ];
  const [p1, q1]: Point[] = [
    [p[0], p[1] + h, p[2] + h],
    [q[0], q[1] + h, q[2] + h],
  ];
  if (p0 === undefined || q0 === undefined || p1 === undefined || q1 === undefined) return;
  b.quad(p0, q0, q1, p1, paint);
  b.quad(q0, p0, p1, q1, paint);
}

function sailingBoat(b: PlaceBuilder, long: number, roll: () => number): void {
  const wide = long * 0.29;
  hull(b, long, wide, 0.95, { hex: choose(roll, HULLS, HULLS[0]) }, { hex: 0xe5dcc6 });
  cabin(b, 0.92, -0.1 * long, 0.24 * long, wide * 0.6, 0.62, WHITE);
  const mast = long * 1.22;
  strut(b, [0, 0.9, 0.08 * long], [0, mast, 0.08 * long], 0.13, { hex: 0xd6dadb }, 3);
  const boom = 1.75;
  strut(b, [0, boom, 0.07 * long], [0, boom, -0.4 * long], 0.3, {
    hex: choose(roll, COVERS, COVERS[0]),
  });
  stay(b, [0, mast * 0.97, 0.08 * long], [0, 1.25, 0.49 * long], 0.05, roll() < 0.5 ? WHITE : DARK);
  stay(b, [-0.75, mast * 0.62, 0.08 * long], [0.75, mast * 0.62, 0.08 * long], 0.06, {
    hex: 0xd6dadb,
  });
}

function motorBoat(b: PlaceBuilder, long: number, roll: () => number): void {
  const wide = long * 0.33;
  hull(b, long, wide, 1.2, { hex: choose(roll, HULLS, HULLS[0]) }, WHITE);
  cabin(b, 1.18, -0.24 * long, 0.24 * long, wide * 0.76, 1.35, WHITE);
  if (long > 9.5) cabin(b, 2.5, -0.2 * long, 0.08 * long, wide * 0.62, 1, WHITE);
  strut(b, [0, 2.4, -0.16 * long], [0, 4.6, -0.2 * long], 0.06, WHITE, 3);
}

/** One of the old boats that go out for crab: a high bow, the house forward, gear on the stern. */
function crabBoat(b: PlaceBuilder, long: number, roll: () => number): void {
  const wide = long * 0.34;
  const trim: Paint = { hex: choose(roll, [0x2c5f9e, 0x2f7a5c, 0xb43a2c, 0xe0a52c], 0x2c5f9e) };
  hull(b, long, wide, 1.25, WHITE, TEAK);
  hull(b, long * 1.02, wide * 1.05, 0.55, trim, trim);
  cabin(
    b,
    1.25,
    0.02 * long,
    0.27 * long,
    wide * 0.62,
    1.95,
    roll() < 0.6 ? WHITE : { hex: 0xf1d98f },
  );
  b.box(0, 3.2, 0.13 * long, wide * 0.72, 0.1, long * 0.3, trim);
  strut(b, [0, 1.2, -0.04 * long], [0, 7.4, -0.04 * long], 0.16, TEAK, 3);
  for (const s of [-1, 1]) {
    strut(b, [0, 2, -0.04 * long], [s * 1.1, 6.6, -0.2 * long], 0.09, TEAK, 3);
    stay(b, [0, 7.2, -0.04 * long], [(s * wide) / 2, 1.3, 0.1 * long], 0.03, DARK);
  }
  stay(b, [0, 7.2, -0.04 * long], [0, 1.6, 0.48 * long], 0.03, DARK);
  for (let i = 0; i < 2; i += 1)
    ball(
      b,
      ((i % 2) - 0.5) * wide * 0.5,
      1.5,
      -0.2 * long - Math.floor(i / 2) * 0.62,
      [0.3, 0.3, 0.3],
      { hex: 0xef7a2c },
      5,
      3,
    );
  b.box(0, 1.25, -0.4 * long, wide * 0.6, 0.55, 0.9, { hex: 0x6b6f70 });
}

interface Berth {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly from: number;
  readonly to: number;
  readonly beat: number;
}

export interface Marina {
  readonly docks: PlaceBuilder;
  readonly boats: Mesh;
  step(now: Readonly<Step>): void;
}

function dock(
  b: PlaceBuilder,
  one: Dock,
  { cutOff, topOf }: Harbour,
  index: number,
  at: Origin,
): void {
  const { long, ux, uz } = wayOf(one);
  const boards: Paint = { hex: 0xa9a294 };
  b.at(one.from[0] - at.x, -at.y, one.from[1] - at.z, Math.atan2(ux, uz), () => {
    const isCut = cutOff.has(index);
    const pieces = Math.ceil((long - GANG_M) / 14);
    for (let i = 0; i < pieces; i += 1) {
      const [n, f] = [0, 1].map((k) => GANG_M + ((long - GANG_M) * (i + k)) / pieces) as [
        number,
        number,
      ];
      b.box(
        0,
        WATER_Y - 0.3,
        (n + f) / 2,
        WALK_HALF * 2,
        DOCK_Y - WATER_Y + 0.3,
        f - n - 0.06,
        boards,
      );
    }
    for (
      let along = Math.ceil((GANG_M + 2) / one.everyM) * one.everyM;
      along < long;
      along += one.everyM
    ) {
      for (const [s, reach] of [
        [1, one.left],
        [-1, one.right],
      ] as const) {
        if (reach <= 0) continue;
        const mid = (s * (reach + WALK_HALF)) / 2;
        const [near, far] = [along - FINGER_HALF, along + FINGER_HALF];
        const [l, r] = [mid - (reach - WALK_HALF) / 2, mid + (reach - WALK_HALF) / 2];
        const [foot, top] = [WATER_Y - 0.2, DOCK_Y - 0.01];
        b.quad([l, top, far], [r, top, far], [r, top, near], [l, top, near], boards);
        b.quad([l, foot, far], [r, foot, far], [r, top, far], [l, top, far], boards);
        b.quad([r, foot, near], [l, foot, near], [l, top, near], [r, top, near], boards);
        // One holds three of them.
        if (Math.round(along / one.everyM) % 3 === 0)
          b.tin(s * reach, WATER_Y - 1, along, 0.2, 0.18, 4.2, PILE, { sides: 4, top: WHITE });
      }
    }
    if (isCut) return;
    const top = topOf(index);
    const [h, z1] = [GANG_HALF, GANG_M + 0.4];
    b.quad(
      [-h, DOCK_Y + 0.04, z1],
      [h, DOCK_Y + 0.04, z1],
      [h, top + 0.02, -0.5],
      [-h, top + 0.02, -0.5],
      { hex: 0xb9bdba },
    );
    b.quad(
      [-h, top - 0.2, -0.5],
      [h, top - 0.2, -0.5],
      [h, DOCK_Y - 0.16, z1],
      [-h, DOCK_Y - 0.16, z1],
      DARK,
    );
    for (const s of [-h, h]) railing(b, [s, 0], [s, GANG_M], top, DOCK_Y, WHITE);
  });
}

/** A wall of boulders with a flat top. */
function breakwater(
  b: PlaceBuilder,
  corners: readonly Spot2[],
  at: Origin,
  roll: () => number,
): void {
  for (let i = 0; i + 1 < corners.length; i += 1) {
    const [p, q] = [corners[i] ?? [0, 0], corners[i + 1] ?? [0, 0]];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    b.at(p[0] - at.x, -at.y, p[1] - at.z, Math.atan2(q[0] - p[0], q[1] - p[1]), () => {
      const each = 5.5;
      const foot = WATER_Y - 0.4;
      let [w0, up0] = [3.2, 1.8];
      for (let z = 0; z < long; z += each) {
        const deep = Math.min(each, long - z);
        const tone = choose(roll, [0x8c8a83, 0x7d7b75, 0x9a978f], 0x8c8a83);
        const [w1, up1] = [2.8 + roll() * 1.5, 1.5 + roll() * 0.7];
        const next = z + deep;
        b.quad([-1.1, up1, next], [1.1, up1, next], [1.1, up0, z], [-1.1, up0, z], {
          hex: 0xb1aea5,
        });
        b.quad([-w0, foot, z], [-w1, foot, next], [-1.1, up1, next], [-1.1, up0, z], {
          hex: tone,
        });
        b.quad([w1, foot, next], [w0, foot, z], [1.1, up0, z], [1.1, up1, next], {
          hex: tone,
        });
        [w0, up0] = [w1, up1];
      }
    });
  }
}

export function* buildMarina(
  host: WorldHost,
  name: string,
  at: Origin,
  harbour = WHARF_HARBOUR,
): Building<Marina> {
  const docks = new PlaceBuilder();
  const roll = dice(harbour.seed);
  for (const [i, one] of harbour.docks.entries()) {
    dock(docks, one, harbour, i, at);
    yield;
  }
  for (const one of harbour.walls) breakwater(docks, one, at, roll);
  yield;

  const b = new PlaceBuilder();
  const berths: Berth[] = [];
  const moor = (x: number, z: number, yaw: number, build: () => void): void => {
    const from = b.triangles * 3;
    b.at(x - at.x, WATER_Y - at.y, z - at.z, yaw, build);
    berths.push({ x: x - at.x, z: z - at.z, yaw, from, to: b.triangles * 3, beat: roll() * 9 });
  };
  for (const [index, one] of harbour.docks.entries()) {
    const isLagoon = harbour.isForCrab(index);
    const { long, ux, uz } = wayOf(one);
    for (
      let along = Math.ceil((GANG_M + 2) / one.everyM) * one.everyM;
      along + 2 < long;
      along += one.everyM
    ) {
      for (const [s, reach] of [
        [1, one.left],
        [-1, one.right],
      ] as const) {
        if (reach <= 0 || roll() > harbour.shareOf(index)) continue;
        const size = Math.min(reach - 2, 7.4 + roll() * 5.4);
        const off = s * (WALK_HALF + 0.7 + size / 2);
        const mid = along + one.everyM / 2;
        const yaw = Math.atan2(uz * s, -ux * s) + (roll() < 0.3 ? Math.PI : 0);
        moor(one.from[0] + ux * mid + uz * off, one.from[1] + uz * mid - ux * off, yaw, () => {
          if (isLagoon) crabBoat(b, size, roll);
          else if (roll() < 0.68) sailingBoat(b, size, roll);
          else motorBoat(b, size, roll);
        });
      }
    }
    yield;
  }
  const geometry = b.build();
  yield;
  const position = geometry.getAttribute('position') as BufferAttribute;
  position.setUsage(DynamicDrawUsage);
  const flat = Float32Array.from(position.array);
  const mesh = meshOf(host, name, geometry, at);
  const near: { berth: Berth; away: number }[] = [];
  let sortS = 0;

  return {
    docks,
    boats: mesh,
    step(now): void {
      sortS -= now.deltaS;
      const [px, pz] = [now.x - at.x, now.z - at.z];
      if (sortS <= 0) {
        sortS = 0.7;
        near.length = 0;
        for (const berth of berths) {
          const away = Math.hypot(berth.x - px, berth.z - pz);
          if (away < ROCKS_M) near.push({ berth, away });
        }
        near.sort((one, two) => one.away - two.away);
        near.length = Math.min(near.length, ROCKING);
      }
      if (near.length === 0) return;
      const out = position.array;
      position.clearUpdateRanges();
      for (const { berth, away } of near) {
        // Those at the edge hardly move, so that none of them stops with a jerk.
        const much = Math.min(1, (ROCKS_M - away) / 30);
        const t = now.elapsedS + berth.beat;
        const rolled = Math.sin(t * 1.25) * 0.05 * much;
        const pitched = Math.sin(t * 0.83 + 1) * 0.016 * much;
        const heaved = Math.sin(t * 0.7) * 0.055 * much;
        const [s, c] = [Math.sin(berth.yaw), Math.cos(berth.yaw)];
        for (let k = berth.from * 3; k < berth.to * 3; k += 3) {
          const [dx, y, dz] = [
            (flat[k] ?? 0) - berth.x,
            flat[k + 1] ?? 0,
            (flat[k + 2] ?? 0) - berth.z,
          ];
          const across = dx * c - dz * s;
          const along = dx * s + dz * c;
          const over = y - (WATER_Y - at.y);
          out[k] = berth.x + (across - over * rolled) * c + along * s;
          out[k + 1] = y + across * rolled + along * pitched + heaved;
          out[k + 2] = berth.z - (across - over * rolled) * s + along * c;
        }
        position.addUpdateRange(berth.from * 3, (berth.to - berth.from) * 3);
      }
      position.needsUpdate = true;
    },
  };
}
