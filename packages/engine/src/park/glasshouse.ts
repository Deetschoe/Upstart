/**
 * The Conservatory of Flowers: a white wooden palace of glass from 1879. One walks in, and it is
 * warm, green and wet: palms under the dome, orchids to the west, and to the east the pond with
 * the lily pads that carry a child.
 */

import type { PlaceBuilder, Point } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Spot } from '../sights/scene.js';
import { ball, lathe, layOut, strut } from '../sights/shapes.js';
import { createMurmur, playSound, sound } from '../sights/sounds.js';
import type { Blocker } from '../world/blockers.js';
import type { Post } from './folk.js';
import { CONSERVATORY, outOf } from './park-plan.js';
import {
  parkBuilder,
  bench,
  DEEP_WATER,
  ease,
  LAMP,
  paint,
  PALE_STONE,
  putUp,
  round,
  sheetOf,
  STONE,
  WHITE,
  type ParkPlace,
  type ParkSite,
  type ParkTools,
} from './parts.js';
import { DARK_LEAF, flowerBed, FRESH_LEAF, LEAF, palm, shrub } from './plants.js';

const HALL_R = 9.6;
const HALL_WALL = 5;
const WING = Object.freeze({ from: 8.6, to: 27, half: 4.6, wall: 2.5, top: 6.1 });
const END = Object.freeze({ from: 27, to: 37, back: -5, front: 14, wall: 2.6, top: 6.9 });
const PORCH = Object.freeze({ half: 3.4, front: 15.2, wall: 3.4, top: 5.8 });
const FLOOR = 0.12;
const SIDES = 16;
const DOOR = 1.5;
/** How far down the lawn the two beds of flowers lie. */
const BEDS_Z = 70;

const GLASS = [paint(0xdbe8e4), paint(0xe6eeea), paint(0xcfe0de), paint(0xe2ebe4)] as const;
const LIT = [paint(0xdcecd8), paint(0xe9f2dd), paint(0xcfe4d2)] as const;
/** The same where the sun stands full on it, which would leave nothing of it but white. */
const SUNLIT = [paint(0x8fa58c), paint(0x9caf92), paint(0x869d8a)] as const;
const RIB = WHITE;
const TILE = [paint(0xb9654a), paint(0xd8c7a6)] as const;
const MOULD = paint(0x59402c);

type Profile = readonly (readonly [z: number, y: number])[];

/** Up one wall, over the round roof and down the other: half of it `half` wide. */
function vaultOf(half: number, wall: number, top: number, steps = 6): Profile {
  const out: [number, number][] = [[half, 0], [half, 0.8]]; // prettier-ignore
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * Math.PI;
    out.push([Math.cos(a) * half, wall + Math.sin(a) * (top - wall)]);
  }
  out.push([-half, 0.8], [-half, 0]);
  return out;
}

/** A long house of panes along x. From inside it is the light that comes through that one sees. */
function longHouse(
  b: PlaceBuilder,
  x0: number,
  x1: number,
  profile: Profile,
  bays: number,
  isInside: boolean,
): void {
  const at = (bay: number, i: number, out = 0): Point => {
    const [z, y] = profile[i]!;
    const swell = 1 + out / Math.max(1, Math.hypot(z, y));
    return [x0 + ((x1 - x0) * bay) / bays, y * swell, z * swell];
  };
  for (let bay = 0; bay < bays; bay += 1)
    for (let i = 0; i + 1 < profile.length; i += 1) {
      const isFoot = i === 0 || i === profile.length - 2;
      const wears = isFoot ? WHITE : isInside ? LIT[(bay * 5 + i * 3) % 3]! : GLASS[(bay * 5 + i * 3) % 4]!; // prettier-ignore
      if (isInside) b.quad(at(bay + 1, i), at(bay, i), at(bay, i + 1), at(bay + 1, i + 1), wears);
      else b.quad(at(bay, i), at(bay + 1, i), at(bay + 1, i + 1), at(bay, i + 1), wears);
    }
  const out = isInside ? -0.05 : 0.05;
  for (let i = 1; i + 1 < profile.length; i += 1)
    strut(b, at(0, i, out), at(bays, i, out), i === 1 ? 0.2 : 0.1, RIB, 3);
  for (let bay = 0; bay <= bays; bay += 1)
    for (let i = 0; i + 1 < profile.length; i += 1)
      strut(b, at(bay, i, out), at(bay, i + 1, out), bay % 3 === 0 ? 0.2 : 0.09, RIB, 3);
}

/** Closes the end of a long house. `hole` leaves a doorway in the middle of it. */
function gable(
  b: PlaceBuilder,
  x: number,
  profile: Profile,
  /** Which way it is seen from: 1 is from the east. */
  side: 1 | -1,
  isInside: boolean,
  hole = 0,
): void {
  const pane = !isInside ? GLASS : side > 0 ? SUNLIT : LIT;
  for (let i = 0; i + 1 < profile.length; i += 1) {
    const [za, ya] = profile[i]!;
    const [zb, yb] = profile[i + 1]!;
    if (Math.abs(za - zb) < 1e-6) continue;
    const parts = hole > 0 && Math.min(Math.abs(za), Math.abs(zb)) < hole ? 2.7 : 0;
    const quad = [[x, parts, za], [x, parts, zb], [x, yb, zb], [x, ya, za]] as const satisfies readonly Point[]; // prettier-ignore
    if (side > 0) b.quad(quad[0], quad[1], quad[2], quad[3], pane[i % 3]!);
    else b.quad(quad[1], quad[0], quad[3], quad[2], pane[i % 3]!);
    strut(b, [x + side * 0.04, parts, za], [x + side * 0.04, ya, za], 0.12, RIB, 3);
    // Halfway along each pane, and across them.
    const [zm, ym] = [(za + zb) / 2, (ya + yb) / 2];
    strut(b, [x + side * 0.04, parts, zm], [x + side * 0.04, ym, zm], 0.06, RIB, 3);
    for (const y of [0.9, 2.7, 4.3])
      if (y >= parts && y < Math.min(ya, yb)) strut(b, [x + side * 0.05, y, za], [x + side * 0.05, y, zb], 0.09, RIB, 3); // prettier-ignore
  }
}

/** The hall in the middle: a skirt of glass, a drum of small windows, and the dome. */
// prettier-ignore
const DOME: readonly (readonly [number, number])[] = Object.freeze([
  [HALL_R, 0], [HALL_R, 0.9], [HALL_R, HALL_WALL], [9.3, 5.4], [8.3, 7], [6.9, 8.1], [6.9, 10.4], [7.15, 10.7],
  [6.9, 12.2], [6.1, 13.7], [4.7, 15], [2.8, 16], [1.1, 16.6], [0.55, 17.6], [0, 18.2],
]);

function dome(b: PlaceBuilder, isInside: boolean): void {
  const isOpen = (side: number, ring: number): boolean => {
    // Where the wings and the porch come out of it.
    const turn = ((side + 0.5) / SIDES) * 4;
    const quarter = Math.round(turn) % 4;
    return ring < 3 && quarter !== 2 && Math.abs(turn - Math.round(turn)) < 0.3;
  };
  const at = (ring: number, side: number, out = 0): Point => {
    const [r, y] = DOME[ring]!;
    const a = (side / SIDES) * Math.PI * 2;
    return [Math.sin(a) * (r + out), y, Math.cos(a) * (r + out)];
  };
  const last = isInside ? 11 : DOME.length - 1;
  for (let ring = 0; ring < last; ring += 1)
    for (let side = 0; side < SIDES; side += 1) {
      if (isOpen(side, ring)) continue;
      const wears = ring === 0 || ring === 6 || ring > 11 ? WHITE : isInside ? LIT[(side * 3 + ring) % 3]! : GLASS[(side * 3 + ring) % 4]!; // prettier-ignore
      if (isInside) b.quad(at(ring, side + 1), at(ring, side), at(ring + 1, side), at(ring + 1, side + 1), wears); // prettier-ignore
      else b.quad(at(ring, side), at(ring, side + 1), at(ring + 1, side + 1), at(ring + 1, side), wears); // prettier-ignore
      const out = isInside ? -0.06 : 0.06;
      strut(b, at(ring, side, out), at(ring + 1, side, out), ring < 6 ? 0.22 : 0.15, RIB, 3);
      if (ring < 12) strut(b, at(ring + 1, side, out), at(ring + 1, side + 1, out), 0.12, RIB, 3);
      if (ring < 12 && ring > 0) {
        const [p, q, r, s] = [at(ring, side, out), at(ring, side + 1, out), at(ring + 1, side, out), at(ring + 1, side + 1, out)]; // prettier-ignore
        const half = (one: Point, two: Point): Point => [(one[0] + two[0]) / 2, (one[1] + two[1]) / 2, (one[2] + two[2]) / 2]; // prettier-ignore
        strut(b, half(p, q), half(r, s), 0.07, RIB, 3);
      }
    }
  if (!isInside) ball(b, 0, 18.4, 0, [0.22, 0.34, 0.22], paint(0xd8b25a), 6, 4);
}

function shell(b: PlaceBuilder, isInside: boolean): void {
  dome(b, isInside);
  const wing = vaultOf(WING.half, WING.wall, WING.top);
  const wideEnd = vaultOf((END.to - END.from) / 2, END.wall, END.top);
  const porch = vaultOf(PORCH.half, PORCH.wall, PORCH.top);
  for (const side of [1, -1] as const) {
    longHouse(b, side * WING.from, side * WING.to, wing, 12, side > 0 ? isInside : !isInside);
    // The end houses lie across, their gables to the front and the back.
    b.at(side * ((END.from + END.to) / 2), 0, (END.front + END.back) / 2, -Math.PI / 2, () => {
      const half = (END.front - END.back) / 2;
      longHouse(b, -half, half, wideEnd, 11, isInside);
      for (const face of [1, -1] as const)
        gable(b, face * half, wideEnd, isInside ? (face > 0 ? -1 : 1) : face, isInside);
      if (!isInside)
        for (const x of [-half + 1.4, half - 1.4])
          lathe(b, x, END.top - 0.3, 0, [[1.2, 0], [1.2, 1], [0.9, 1.7], [0, 2.4]], WHITE, 8); // prettier-ignore
    });
  }
  b.at(0, 0, (HALL_R + PORCH.front) / 2 - 0.4, -Math.PI / 2, () => {
    const half = (PORCH.front - HALL_R) / 2 + 0.4;
    longHouse(b, -half, half, porch, 4, isInside);
    gable(b, half, porch, isInside ? -1 : 1, isInside, DOOR + 0.6);
  });
}

function floors(b: PlaceBuilder): void {
  const y = FLOOR;
  const disc = Array.from({ length: 24 }, (_, i): [number, number] => {
    const a = (i / 24) * Math.PI * 2;
    return [Math.sin(a) * 9.55, Math.cos(a) * 9.55];
  });
  sheetOf(b, disc, y, TILE[1]);
  for (const s of [1, -1]) {
    sheetOf(b, [[s * 8.6, -4.5], [s * 27, -4.5], [s * 27, 4.5], [s * 8.6, 4.5]], y, MOULD); // prettier-ignore
    sheetOf(b, [[s * 27, -4.9], [s * 36.9, -4.9], [s * 36.9, 13.9], [s * 27, 13.9]], y, MOULD); // prettier-ignore
    // The path of tiles, along the wing and round the end house.
    for (let x = 9; x < 34; x += 1)
      for (const z of [-0.5, 0.5])
        b.quad([s * x - 0.5, y + 0.02, z + 0.5], [s * x + 0.5, y + 0.02, z + 0.5], [s * x + 0.5, y + 0.02, z - 0.5], [s * x - 0.5, y + 0.02, z - 0.5], TILE[(x + (z > 0 ? 1 : 0)) % 2]!); // prettier-ignore
    for (let z = 1; z < 11; z += 1)
      for (const x of [31.5, 32.5])
        b.quad([s * x - 0.5, y + 0.02, z + 0.5], [s * x + 0.5, y + 0.02, z + 0.5], [s * x + 0.5, y + 0.02, z - 0.5], [s * x - 0.5, y + 0.02, z - 0.5], TILE[(z + (x > 32 ? 1 : 0)) % 2]!); // prettier-ignore
  }
  sheetOf(b, [[-3.3, 9], [3.3, 9], [3.3, PORCH.front + 0.4], [-3.3, PORCH.front + 0.4]], y, TILE[0]); // prettier-ignore
}

/** In the middle of the dome, `high` metres of it. */
function* jungle(b: PlaceBuilder, roll: () => number): Building<void> {
  round(20, 5.3, (x, z, turn) => {
    b.at(x, FLOOR, z, turn, () => { b.box(0, 0, 0, 1.68, 0.5, 0.3, STONE); }); // prettier-ignore
  });
  lathe(b, 0, FLOOR, 0, [[5.2, 0.38], [0, 0.55]], MOULD, 14); // prettier-ignore
  palm(b, 0.4, FLOOR, -0.4, 9.6, 13, 4.2, roll);
  palm(b, -2.2, FLOOR, 1.4, 6.4, 10, 3, roll);
  palm(b, 2.6, FLOOR, 1.7, 5.2, 10, 2.8, roll, FRESH_LEAF);
  palm(b, 0.2, FLOOR, -3.3, 4.4, 9, 2.4, roll);
  yield;
  round(
    15,
    4.2,
    (x, z) => {
      shrub(b, x, FLOOR + 0.4, z, 1.1 + roll() * 1.1, 7, roll, [LEAF, FRESH_LEAF, DARK_LEAF][Math.floor(roll() * 3)]); // prettier-ignore
    },
    0.4,
  );
  yield;
  // Baskets on long wires under the ring of the dome.
  round(6, 5.6, (x, z, _turn, i) => {
    const y = 5.6 + (i % 2) * 0.7;
    strut(b, [x, y, z], [x, 10, z], 0.02, DARK_LEAF, 3);
    ball(b, x, y, z, [0.35, 0.28, 0.35], MOULD, 6, 3);
    shrub(b, x, y, z, 0.7, 6, roll, FRESH_LEAF);
    shrub(b, x, y - 0.5, z, 0.6, 4, roll, LEAF);
  });
  // Against the wall, between the doors, and no nearer than the longest blade is long.
  round(16, 7.7, (x, z, _turn, i) => {
    if (i % 4 === 0) return;
    if (i === 8) return;
    shrub(b, x, FLOOR, z, 1.2 + roll() * 0.8, 6, roll, i % 2 === 0 ? LEAF : DARK_LEAF);
  });
}

const PETALS = [paint(0xe25f9c), paint(0xf2c4dc), paint(0xf4f0fa), paint(0xe88a2f), paint(0xb35fc4), paint(0xf0d23c)] as const; // prettier-ignore

/** Beds of flowers either side of the path, and orchids on stems in the west. */
function* flowers(b: PlaceBuilder, roll: () => number, side: 1 | -1): Building<void> {
  for (let x = 10.5; x < 27; x += 1.5) {
    for (const z of [-2.9, 2.9]) {
      shrub(b, side * x, FLOOR, z + (roll() - 0.5) * 0.5, 0.9 + roll() * 0.8, 6, roll, roll() < 0.5 ? LEAF : FRESH_LEAF); // prettier-ignore
      for (let k = 0; k < 4; k += 1) {
        const [px, pz] = [side * x + (roll() - 0.5) * 1.4, z + (roll() - 0.5) * 2 - Math.sign(z) * 0.7]; // prettier-ignore
        const high = 0.5 + roll() * 0.7;
        strut(b, [px, FLOOR, pz], [px, FLOOR + high, pz], 0.025, LEAF, 3);
        ball(b, px, FLOOR + high, pz, [0.13, 0.1, 0.13], PETALS[Math.floor(roll() * 6)]!, 5, 3);
      }
    }
    yield;
  }
}

const POND = Object.freeze({ x0: 28, x1: 36, z0: 1.8, z1: 13 });
/** Of the biggest leaf: they are up to two metres across, with a rim that stands up. */
const PADS = Object.freeze([
  [29.5, 4.2, 0.95],
  [31.9, 3.3, 0.7],
  [34.2, 4.6, 1.05],
  [31.6, 6, 1.1],
  [29.4, 7.4, 0.8],
  [34.4, 7.6, 0.85],
  [32.1, 8.9, 0.95],
  [29.6, 10.4, 1.05],
  [34.1, 10.7, 1],
  [31.9, 11.7, 0.65],
] as const);

function pond(b: PlaceBuilder, roll: () => number): void {
  const { x0, x1, z0, z1 } = POND;
  const y = FLOOR + 0.5;
  for (const [ax, az, w, d] of [
    [(x0 + x1) / 2, z0, x1 - x0 + 0.4, 0.4],
    [(x0 + x1) / 2, z1, x1 - x0 + 0.4, 0.4],
    [x0, (z0 + z1) / 2, 0.4, z1 - z0],
    [x1, (z0 + z1) / 2, 0.4, z1 - z0],
  ] as const)
    // prettier-ignore
    b.box(ax, FLOOR, az, w, 0.66, d, STONE);
  sheetOf(b, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y, DEEP_WATER); // prettier-ignore
  for (const [x, z, r] of PADS) {
    const wears = paint(0x6f9a45);
    lathe(b, x, y + 0.02, z, [[r, 0], [r * 1.03, 0.13], [r * 0.98, 0.13], [r * 0.95, 0.03], [0, 0.03]], (ring) => (ring === 0 ? paint(0xa4574a) : ring === 1 ? FRESH_LEAF : wears), 14); // prettier-ignore
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      strut(b, [x, y + 0.055, z], [x + Math.sin(a) * r * 0.93, y + 0.055, z + Math.cos(a) * r * 0.93], 0.018, FRESH_LEAF, 3); // prettier-ignore
    }
    if (roll() < 0.6) {
      const [fx, fz] = [x + r + 0.2, z + 0.3];
      round(8, 0.16, (px, pz) => { b.triangle([fx, y + 0.05, fz], [fx + px - pz * 0.4, y + 0.24, fz + pz + px * 0.4], [fx + px * 1.5, y + 0.2, fz + pz * 1.5], PETALS[1]); }); // prettier-ignore
      ball(b, fx, y + 0.12, fz, [0.12, 0.13, 0.12], PETALS[2], 6, 3);
    }
  }
}

const drip = (): Float32Array =>
  sound('park-drip', 0.5, () => (t) => {
    const at = (from: number, pitch: number): number =>
      t < from ? 0 : Math.sin((t - from) * Math.PI * 2 * (pitch + (t - from) * 900)) * Math.exp(-(t - from) * 34); // prettier-ignore
    return at(0, 900) * 0.6 + at(0.16, 1250) * 0.35;
  });

/** Visitors, inside and on the steps. */
export const GLASSHOUSE_POSTS: readonly Post[] = Object.freeze(
  (
    [
      [6.9, 1.2, -1.5, 'look'],
      [-6.6, 2.9, 1.7, 'look'],
      [30.4, 0.6, 0.2, 'look'],
      [33, 0.4, -0.1, 'stand'],
      [-22, 0.6, 0.3, 'look'],
      [4.6, 24, 0, 'look'],
      [-5.4, 27, 0.4, 'stand'],
      [-6.6, 27.4, -0.9, 'stand'],
    ] as const
  ).map(([x, z, yaw, doing]) => {
    const [wx, wz] = outOf(CONSERVATORY, x, z);
    const isIn = z < 16;
    return { x: wx, z: wz, yaw: yaw + CONSERVATORY.yawRad, doing, when: 'day' as const, ...(isIn ? { y: CONSERVATORY.y + FLOOR } : {}) }; // prettier-ignore
  }),
);

function isIndoors(x: number, z: number): boolean {
  const side = Math.abs(x);
  if (Math.hypot(x, z) < HALL_R) return true;
  if (side < PORCH.half && z > 0 && z < PORCH.front) return true;
  if (side < END.from + 0.5 && Math.abs(z) < WING.half) return true;
  return side > END.from && side < END.to && z > END.back && z < END.front;
}

function* build(host: WorldHost, tools: ParkTools): Building<ParkPlace> {
  const at = CONSERVATORY;
  const laid = layOut(at, at.yawRad);
  const roll = dice(1879);
  const out = parkBuilder();
  out.shining(() => {
    shell(out, false);
  });
  // The steps up to it, and the two white urns beside them.
  for (let i = 0; i < 2; i += 1)
    out.box(0, 0, PORCH.front + 0.5 - i * 0.3, 5 - i * 0.6, 0.06 * (i + 1), 0.9, PALE_STONE);
  for (const s of [1, -1])
    lathe(out, s * 3.2, 0, PORCH.front + 1.4, [[0.45, 0], [0.45, 0.5], [0.2, 0.7], [0.55, 1.3], [0.6, 1.35], [0, 1.3]], WHITE, 10); // prettier-ignore
  const outside = putUp(host, 'glasshouse', out.finish(), at);
  outside.mesh.rotation.y = at.yawRad;
  yield;

  const b = parkBuilder();
  // Seen against the sky, so it is never darker than what is under it.
  b.shining(() => {
    shell(b, true);
  });
  yield;
  floors(b);
  yield* jungle(b, roll);
  yield* flowers(b, roll, -1);
  yield* flowers(b, roll, 1);
  pond(b, roll);
  for (const x of [-34.5, -29.5]) for (let z = 2; z < 13; z += 1.6) shrub(b, x, FLOOR, z, 1.5 + roll(), 6, roll, PETALS[Math.floor(roll() * 6)]!); // prettier-ignore
  // Along the back of both end houses, higher than whoever stands before them.
  for (const s of [1, -1]) {
    for (let x = 28.7; x < 35.5; x += 1.1)
      shrub(b, s * x, FLOOR, -2.9 - roll() * 0.3, 1.2 + roll() * 0.8, 6, roll, roll() < 0.5 ? LEAF : FRESH_LEAF); // prettier-ignore
    palm(b, s * 30, FLOOR, -2.4, 3.6, 8, 1.9, roll, FRESH_LEAF);
    palm(b, s * 34.2, FLOOR, -2.3, 4.2, 8, 2, roll);
  }
  bench(b, -35.6, FLOOR, 0.5, Math.PI / 2);
  b.shining(() => {
    round(8, 6.4, (x, z) => { ball(b, x, 8.6, z, [0.14, 0.14, 0.14], LAMP, 5, 3); }); // prettier-ignore
    for (const s of [1, -1]) for (const x of [14, 20, 30]) ball(b, s * x, 5, 0, [0.14, 0.14, 0.14], LAMP, 5, 3); // prettier-ignore
  });
  const inside = putUp(host, 'glasshouse-in', b.finish(), at, false);
  inside.mesh.rotation.y = at.yawRad;
  inside.mesh.receiveShadow = false;
  yield;

  // The lawn before it: two round beds with a star each, and a long one along the drive.
  const beds = parkBuilder();
  const groundY = (x: number, z: number): number => host.groundAt(x + at.x, z + at.z) - at.y;
  const middles = [outOf(at, -27, BEDS_Z), outOf(at, 24, BEDS_Z - 1)] as const;
  for (const [mx, mz] of middles) {
    const [cx, cz] = [mx - at.x, mz - at.z];
    flowerBed(beds, groundY, (x, z) => {
      const [dx, dz] = [x - cx, z - cz];
      const r = Math.hypot(dx, dz);
      const point = 3.1 + 2.7 * Math.abs(Math.cos(Math.atan2(dx, dz) * 3));
      if (r < 1.3) return PETALS[5];
      if (r < point) return PETALS[r < point - 1 ? 0 : 2]!;
      return r > 6.6 && r < 7.6 ? PETALS[3] : null;
    }, [cx - 8, cz - 8, cx + 8, cz + 8], 0.62, roll); // prettier-ignore
    yield;
  }
  const garden = putUp(host, 'glasshouse-beds', beds.finish(), at, false);

  const solids: Blocker[] = [];
  const wall = (x0: number, z0: number, x1: number, z1: number): void => {
    solids.push(laid.fence(x0, z0, x1, z1, 5, 0.4));
  };
  for (const s of [1, -1]) {
    wall(s * 8.4, WING.half, s * END.from, WING.half);
    wall(s * 8.4, -WING.half, s * END.from, -WING.half);
    wall(s * END.from, WING.half, s * END.from, END.front);
    wall(s * END.from, END.back, s * END.from, -WING.half);
    wall(s * END.to, END.back, s * END.to, END.front);
    wall(s * END.from, END.front, s * END.to, END.front);
    wall(s * END.from, END.back, s * END.to, END.back);
    // From the wing to the porch, and from the wing round the back.
    wall(s * 8.4, WING.half, s * 6, 7.4);
    wall(s * 6, 7.4, s * PORCH.half, 9);
    wall(s * PORCH.half, 9, s * PORCH.half, PORCH.front);
    wall(s * PORCH.half, PORCH.front, s * (DOOR + 0.6), PORCH.front);
    wall(s * 8.4, -WING.half, s * 5.4, -7.9);
    wall(s * 5.4, -7.9, 0, -9.6);
  }
  const { x0, x1, z0, z1 } = POND;
  solids.push(laid.solid(x0, z0, x1, z1, 1.4));
  // The round bed under the dome, as six sides: a fence is as much longer at each end as half its thickness.
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI;
    const [s, c] = [Math.sin(a) * 2.35, Math.cos(a) * 2.35];
    solids.push(laid.fence(-s, -c, s, c, 3, 6));
  }

  const murmur = createMurmur(host.mixer, [['ambWater', 0.12]]);
  let dripS = 0;
  let isIn = false;
  let glow = 1;
  const coin: Spot = {
    prompt: 'to toss a coin',
    run: () => {
      // Onto one of the big leaves if it is a lucky one, and otherwise past it.
      const [px, pz, r] = PADS[Math.floor(roll() * PADS.length)]!;
      const [x, z] = laid.out(px + (roll() < 0.4 ? 0 : r + 0.25), pz);
      tools.toss('coin', { x, y: at.y + FLOOR + 0.56, z });
    },
  };
  return {
    meshes: [outside.mesh, inside.mesh, garden.mesh],
    solids,
    surface: 'pavement',
    landAt(x, z): number | null {
      const [lx, lz] = laid.into(x, z);
      if (isIndoors(lx, lz)) return at.y + FLOOR;
      return null;
    },
    step(now): void {
      const [lx, lz] = laid.into(now.x, now.z);
      const wasIn = isIn;
      // Counted from the beds, not from the house: they lie as far from it as the drive does.
      garden.mesh.visible = Math.hypot(lx, lz - BEDS_Z) < 110;
      isIn = isIndoors(lx, lz) && now.y < at.y + 6;
      // From inside only the light through the panes is seen, and whatever is before the camera.
      outside.mesh.visible = !isIn;
      const eye = now.camera.position;
      inside.mesh.visible = isIn || Math.hypot(eye.x - at.x, eye.z - at.z) < 60;
      if (isIn && !wasIn) murmur.start();
      if (!isIn && wasIn) murmur.stop();
      glow = ease(glow, now.night ? Math.max(1, now.boost * 0.42) : 1, 2, now.deltaS);
      outside.light(glow);
      inside.light(now.night ? now.boost * 0.7 : 1.75);
      if (!isIn) return;
      dripS -= now.deltaS;
      if (dripS > 0) return;
      dripS = 1.5 + ((now.elapsedS * 7.3) % 3);
      playSound(host.mixer, drip(), 0.12, Math.sin(now.elapsedS * 5) * 0.7);
    },
    offer(now): Spot | null {
      if (!isIn || !now.onFoot) return null;
      const [lx, lz] = laid.into(now.x, now.z);
      return lx > POND.x0 - 1.6 && lx < POND.x1 + 1 && lz > -1.5 ? coin : null;
    },
    leave(): void {
      murmur.stop();
      isIn = false;
    },
  };
}

export const GLASSHOUSE: ParkSite = Object.freeze({
  name: 'glasshouse',
  x: CONSERVATORY.x,
  z: CONSERVATORY.z,
  seenM: 620,
  build,
});
