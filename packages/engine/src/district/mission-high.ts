/**
 * Mission High School, which looks down on Dolores Park from across 18th Street: a long front of
 * four floors under red tiles, three wings behind it round two yards, and a tower in each.
 *
 * In the plan's own metres like the streets, and the same numbers say where its walls stop you.
 */

import { Shape, SKIN, type Lay, type Plan } from '../airport/shape.js';
import { hash2 } from '../airport/hash.js';
import type { Blocker } from '../world/blockers.js';

import type { TileGeometry } from './mesh.js';
import type { Place } from './place.js';
import { palmTree, streetTree } from './planting.js';
import { SCHOOL, toWorld, TURN_RAD } from './plan.js';
import { solid } from './solids.js';

interface Box {
  readonly minU: number;
  readonly maxU: number;
  readonly minV: number;
  readonly maxV: number;
}
const box = (minU: number, maxU: number, minV: number, maxV: number): Box =>
  Object.freeze({ minU, maxU, minV, maxV });

/** The floor at the top of the steps, which the uphill corner on Church is just under. */
const FLOOR_Y = 25;
const EAVES_Y = 42.2;
const FOOT_Y = 20.6;
const STOREYS: readonly number[] = Object.freeze([FLOOR_Y, 29.2, 33.4, 37.6]);

const FRONT = box(-580, -420, 10.5, 27.5);
const WINGS: readonly Box[] = Object.freeze([
  box(-580, -564, -24, 10.5),
  box(-511, -495, -24, 10.5),
  box(-436, -420, -24, 10.5),
]);
const DOORS = box(-511.5, -494.5, 27.5, 28.9);
const DOORS_U = (DOORS.minU + DOORS.maxU) / 2;
/** The great one stands in the yard to the east. The boys got the small one. */
const TOWERS = Object.freeze([
  { u: -465, v: 6, half: 3.9, neckY: 47.4, topY: 53.6, tall: true },
  { u: -538, v: 7.4, half: 2.9, neckY: 44.6, topY: 48.6, tall: false },
]);

/** The flight up to the doors: how far out it comes and how it climbs. */
const STEPS = Object.freeze({ half: 7.4, minV: DOORS.maxV, maxV: 33.9, count: 14, footY: 22.7 });
const CHEEK_M = 0.6;

const cornersOf = ({ minU, maxU, minV, maxV }: Box): Plan => [
  toWorld(minU, minV),
  toWorld(maxU, minV),
  toWorld(maxU, maxV),
  toWorld(minU, maxV),
];

/** Every wall of it. The steps are no wall: {@link stepHeightAt}. */
export function schoolSolids(): readonly Blocker[] {
  const found = [FRONT, ...WINGS, DOORS].map((each) => solid(cornersOf(each), EAVES_Y));
  for (const { u, v, half, topY } of TOWERS) {
    found.push(solid(cornersOf(box(u - half, u + half, v - half, v + half)), topY));
  }
  for (const side of [-1, 1]) {
    const u = DOORS_U + side * (STEPS.half + CHEEK_M / 2);
    const cheek = box(u - CHEEK_M / 2, u + CHEEK_M / 2, STEPS.minV, STEPS.maxV);
    found.push(solid(cornersOf(cheek), FLOOR_Y + 0.7));
  }
  return found;
}

/** How high the flight is under a place in the plan, or `null` beside it. */
export function stepHeightAt(u: number, v: number): number | null {
  if (Math.abs(u - DOORS_U) > STEPS.half || v < STEPS.minV - 0.1 || v > STEPS.maxV) return null;
  const { count, footY, minV, maxV } = STEPS;
  const step = Math.min(count, Math.floor(((maxV - v) / (maxV - minV)) * count) + 1);
  return footY + ((FLOOR_Y - footY) * step) / count;
}

const WALL = 0xe6d6b4;
const SHADE = 0xd2bf98;
const STONE = 0xf2e8cf;
const PLINTH = 0xb7a685;
const GLASS = 0x35474f;
/** A blind that is down: by day a pale window, and by night one with somebody behind it. */
const BLIND = 0xd8c48e;
const TILES: readonly number[] = Object.freeze([0xb4553a, 0xa94c34, 0xbd6042]);
const DOME: readonly number[] = Object.freeze([0x2f7f86, 0xe2b34a, 0xe9dfc4, 0xb8573d]);
const WOOD = 0x5a3a26;
const IRON = 0x33383a;

type Point = readonly [number, number, number];
type Spot = readonly [number, number];

/** Where the mesh is measured from. */
export const SCHOOL_ORIGIN = toWorld((SCHOOL.minU + SCHOOL.maxU) / 2, 4);

export function* buildSchool(place: Place): Generator<void, TileGeometry> {
  const [x0, z0] = SCHOOL_ORIGIN;
  const far = new Shape(x0, 0, z0);
  const near = new Shape(x0, 0, z0);
  const point = (u: number, v: number, y: number): Point => {
    const [x, z] = toWorld(u, v);
    return [x, y, z];
  };

  /** An upright sheet between two places, seen from the left of the way from one to the other. */
  type Sheet = (shape: Shape, t0: number, t1: number, y0: number, y1: number, hex: number, out?: number, skin?: number) => void; // prettier-ignore
  function sheet(a: Spot, b: Spot): { readonly long: number; readonly put: Sheet; readonly at: (t: number, y: number, out?: number) => Point } {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [du, dv] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    const at = (t: number, y: number, out = 0): Point =>
      point(a[0] + du * t + dv * out, a[1] + dv * t - du * out, y);
    return {
      long,
      at,
      put: (shape, t0, t1, y0, y1, hex, out = 0, skin = SKIN.plain) => {
        shape.quad(at(t1, y0, out), at(t0, y0, out), at(t0, y1, out), at(t1, y1, out), hex, skin);
      },
    };
  } // prettier-ignore

  /** One side of the building: piers from the ground to the eaves, and windows between them. */
  function side(a: Spot, b: Spot, bays: number, salt: number, isFine: boolean): void {
    const { long, put } = sheet(a, b);
    const bay = long / bays;
    const pier = bay * 0.34;
    put(far, 0, long, FOOT_Y, FLOOR_Y - 0.3, PLINTH, 0.12);
    put(far, 0, long, FLOOR_Y - 0.3, FLOOR_Y + 0.9, SHADE);
    put(far, 0, long, EAVES_Y - 1.3, EAVES_Y, STONE);
    for (let n = 0; n <= bays; n += 1) {
      const [t0, t1] = [Math.max(0, n * bay - pier / 2), Math.min(long, n * bay + pier / 2)];
      put(far, t0, t1, FLOOR_Y + 0.9, EAVES_Y - 1.3, WALL);
    }
    for (let n = 0; n < bays; n += 1) {
      const [t0, t1] = [n * bay + pier / 2, (n + 1) * bay - pier / 2];
      STOREYS.forEach((floor, k) => {
        const [sill, head] = [floor + 0.9, floor + 3.3];
        const isDown = hash2(n * 7 + k, salt) < 0.17;
        put(far, t0, t1, sill, head, isDown ? BLIND : GLASS, 0, isDown ? SKIN.sign : SKIN.plain);
        const next = STOREYS[k + 1];
        put(far, t0, t1, head, next === undefined ? EAVES_Y - 1.3 : next + 0.9, SHADE);
        if (!isFine) return;
        const mid = (t0 + t1) / 2;
        put(near, mid - 0.06, mid + 0.06, sill, head, STONE, 0.05);
        put(near, t0, t1, sill + 1.55, sill + 1.65, STONE, 0.05);
        // The cast stone round every window, and the sill that throws a shadow.
        put(near, t0 - 0.2, t0 + 0.06, sill, head + 0.24, STONE, 0.1);
        put(near, t1 - 0.06, t1 + 0.2, sill, head + 0.24, STONE, 0.1);
        put(near, t0 - 0.2, t1 + 0.2, head, head + 0.24, STONE, 0.12);
        put(near, t0 - 0.3, t1 + 0.3, sill - 0.24, sill, STONE, 0.16);
        put(near, t0 - 0.2, t1 + 0.2, sill - 0.42, sill - 0.24, 0xa8946c, 0.04);
      });
    }
    // The blind gallery that runs round under the eaves.
    const arches = Math.round(long / 1.5);
    for (let n = 0; n < arches; n += 1) {
      const t = ((n + 0.5) * long) / arches;
      put(near, t - 0.42, t + 0.42, EAVES_Y - 1.05, EAVES_Y - 0.25, 0xa8946c, 0.05);
    }
  }

  const round = ({ minU, maxU, minV, maxV }: Box): readonly (readonly [Spot, Spot])[] => [
    [[maxU, maxV], [minU, maxV]],
    [[minU, maxV], [minU, minV]],
    [[minU, minV], [maxU, minV]],
    [[maxU, minV], [maxU, maxV]],
  ]; // prettier-ignore

  /** Red tiles on four slopes, a shade darker in every other course. */
  function roof({ minU, maxU, minV, maxV }: Box, high: number, into = 0): void {
    const over = 0.8;
    const [a, b, c, d] = [minU - over, maxU + over, minV - over, maxV + over];
    const isLong = b - a > d - c;
    const inset = Math.min(b - a, d - c) / 2;
    const COURSES = 4;
    // Each course is a ring that has come in and up from the last.
    const edge = (t: number): readonly [number, number, number, number, number] => {
      const s = inset * t;
      return [
        a + (isLong ? s * 0.8 : s),
        b - (isLong ? s * 0.8 : s),
        c + (isLong ? s : s * 0.8),
        into > 0 ? d + into : d - (isLong ? s : s * 0.8),
        EAVES_Y + high * t,
      ];
    };
    for (let n = 0; n < COURSES; n += 1) {
      const [a0, b0, c0, d0, y0] = edge(n / COURSES);
      const [a1, b1, c1, d1, y1] = edge((n + 1) / COURSES);
      const hex = TILES[n % TILES.length] ?? WALL;
      const lap = y0 - (n > 0 ? 0.12 : 0);
      far.quad(point(b0, c0, lap), point(a0, c0, lap), point(a1, c1, y1), point(b1, c1, y1), hex);
      far.quad(point(a0, c0, lap), point(a0, d0, lap), point(a1, d1, y1), point(a1, c1, y1), hex);
      far.quad(point(b0, d0, lap), point(b0, c0, lap), point(b1, c1, y1), point(b1, d1, y1), hex);
      if (into === 0) {
        far.quad(point(a0, d0, lap), point(b0, d0, lap), point(b1, d1, y1), point(a1, d1, y1), hex);
      }
    }
    // What the eaves look like from the pavement.
    const soffit = [point(a, c, EAVES_Y), point(b, c, EAVES_Y), point(b, d, EAVES_Y), point(a, d, EAVES_Y)] as const; // prettier-ignore
    near.quad(...soffit, 0x8a5a3c);
  }

  // --- Walls and tiles ---------------------------------------------------------------------------
  for (const [n, [a, b]] of round(FRONT).entries()) {
    if (n === 2) continue;
    side(a, b, n === 0 ? 38 : 4, 11 + n, true);
  }
  yield;
  // Between the wings the back of the long bar looks into its two yards.
  side([-564, 10.5], [-511, 10.5], 12, 21, false);
  side([-495, 10.5], [-436, 10.5], 14, 22, false);
  for (const [n, wing] of WINGS.entries()) {
    const [, west, north, east] = round(wing);
    if (west !== undefined) side(west[0], west[1], 8, 31 + n, n === 0);
    if (north !== undefined) side(north[0], north[1], 4, 41 + n, false);
    if (east !== undefined) side(east[0], east[1], 8, 51 + n, n === 2);
    yield;
  }
  roof(FRONT, 4.6);
  for (const wing of WINGS) roof(wing, 4.2, 7.6);
  yield;

  // --- The doors ---------------------------------------------------------------------------------
  /** A round-headed opening: what is behind it, and the ring of stone round it. */
  function arch(face: ReturnType<typeof sheet>, t: number, half: number, y0: number, spring: number, hex: number, out: number, skin: number = SKIN.plain, shape = far, ring = 0.34): void {
    face.put(shape, t - half, t + half, y0, spring, hex, out, skin);
    const SIDES = 8;
    for (let n = 0; n < SIDES; n += 1) {
      const on = (k: number, r: number, o: number): Point => {
        const angle = (k / SIDES) * Math.PI;
        return face.at(t + Math.cos(angle) * r, spring + Math.sin(angle) * r, o);
      };
      shape.tri(face.at(t, spring, out), on(n + 1, half, out), on(n, half, out), hex, skin);
      if (ring === 0) continue;
      const o = out + 0.14;
      near.quad(on(n, half - 0.03, o), on(n + 1, half - 0.03, o), on(n + 1, half + ring, o), on(n, half + ring, o), STONE); // prettier-ignore
    }
    if (ring === 0) return;
    for (const s of [-1, 1]) {
      const [p, q] = [t + s * (half - 0.03), t + s * (half + ring)];
      face.put(near, Math.min(p, q), Math.max(p, q), y0, spring, STONE, out + 0.14);
    }
  } // prettier-ignore

  const door = sheet([DOORS.maxU, DOORS.maxV], [DOORS.minU, DOORS.maxV]);
  const ends = round(DOORS);
  for (const n of [1, 3]) {
    const end = ends[n];
    if (end !== undefined) sheet(...end).put(far, 0, 1.4, FOOT_Y, EAVES_Y + 1.2, STONE);
  }
  door.put(far, 0, door.long, FOOT_Y, EAVES_Y + 1.2, STONE);
  // The gable: a stair of stone that narrows to a shell at the top.
  const middle = door.long / 2;
  const gable: readonly (readonly [number, number, number])[] = [
    [7, 0, 1.2],
    [5.2, 1.2, 2.5],
    [3.4, 2.5, 3.7],
    [1.7, 3.7, 4.9],
  ];
  for (const [half, y0, y1] of gable) {
    const [bottom, top] = [EAVES_Y + 1.2 + y0, EAVES_Y + 1.2 + y1];
    const [u0, u1] = [DOORS_U - half, DOORS_U + half];
    const [p, q, r, s] = [point(u0, DOORS.maxV - 1, bottom), point(u1, DOORS.maxV - 1, bottom), point(u1, DOORS.maxV - 1, top), point(u0, DOORS.maxV - 1, top)]; // prettier-ignore
    door.put(far, middle - half, middle + half, bottom, top, STONE);
    far.quad(q, p, s, r, SHADE);
    for (const [u, turn] of [
      [u0, 1],
      [u1, -1],
    ] as const) {
      const [f0, b0, b1, f1] = [point(u, DOORS.maxV, bottom), point(u, DOORS.maxV - 1, bottom), point(u, DOORS.maxV - 1, top), point(u, DOORS.maxV, top)]; // prettier-ignore
      if (turn > 0) far.quad(b0, f0, f1, b1, SHADE);
      else far.quad(f0, b0, b1, f1, SHADE);
    }
    far.quad(point(u0, DOORS.maxV, top), point(u1, DOORS.maxV, top), point(u1, DOORS.maxV - 1, top), point(u0, DOORS.maxV - 1, top), STONE); // prettier-ignore
  }
  for (const t of [middle - 3.5, middle + 3.5]) {
    arch(door, t, 1.9, FLOOR_Y, FLOOR_Y + 3.4, WOOD, 0.05, SKIN.plain, far, 0.55);
    // Two leaves, and the light over them that is on in the evening.
    door.put(near, t - 0.05, t + 0.05, FLOOR_Y, FLOOR_Y + 3.3, 0x2c1b11, 0.09);
    door.put(near, t - 1.8, t + 1.8, FLOOR_Y + 3.3, FLOOR_Y + 3.46, STONE, 0.12);
    arch(near2(door), t, 1.6, FLOOR_Y + 3.5, FLOOR_Y + 3.52, 0xe9c46a, 0.1, SKIN.sign, near, 0);
    arch(door, t, 1.25, FLOOR_Y + 8, FLOOR_Y + 10.4, GLASS, 0.05, SKIN.plain, far, 0.4);
    door.put(far, t - 1.1, t + 1.1, FLOOR_Y + 13, FLOOR_Y + 15.4, GLASS, 0.05);
    door.put(near, t - 1.7, t + 1.7, FLOOR_Y + 6.9, FLOOR_Y + 7.2, SHADE, 0.3);
    // The shield over each door, on a scroll.
    lozenge(t, FLOOR_Y + 6.4, 0.55, 0xc9a65a);
    lozenge(t, FLOOR_Y + 12.3, 0.5, 0xc9a65a);
  }
  arch(door, middle, 0.8, FLOOR_Y + 8.2, FLOOR_Y + 11, SHADE, 0.05, SKIN.plain, far, 0.3);
  lozenge(middle, EAVES_Y + 3.4, 1.2, 0xc9a65a);
  lozenge(middle, EAVES_Y + 3.4, 0.62, 0x2f7f86, 0.32);
  // Twisted columns, a pair on either side of each door and lighter ones over them.
  for (const t of [0.7, 1.9, middle - 0.55, middle + 0.55, door.long - 1.9, door.long - 0.7]) {
    const u = DOORS.maxU - t;
    for (const [foot, high, thick] of [
      [FLOOR_Y, 6.4, 0.5],
      [FLOOR_Y + 7.4, 8.2, 0.38],
    ] as const) {
      const drums = 7;
      for (let n = 0; n < drums; n += 1) {
        const [x, z] = toWorld(u, DOORS.maxV + 0.3);
        near.box(x, foot + (high * n) / drums, z, thick, high / drums, thick, n % 2 === 0 ? STONE : SHADE, SKIN.plain, TURN_RAD + n * 0.4); // prettier-ignore
      }
      const [x, z] = toWorld(u, DOORS.maxV + 0.3);
      near.box(x, foot + high, z, thick * 1.7, 0.4, thick * 1.7, STONE, SKIN.plain, TURN_RAD);
    }
    vase(u, DOORS.maxV - 0.4, EAVES_Y + 1.2 + (Math.abs(t - middle) < 1 ? 4.9 : Math.abs(t - middle) < 7 ? 1.2 : 0)); // prettier-ignore
  }
  door.put(near, 0, door.long, FLOOR_Y + 7, FLOOR_Y + 7.35, STONE, 0.5);
  door.put(near, 0, door.long, EAVES_Y + 0.7, EAVES_Y + 1.2, STONE, 0.4);
  yield;

  /** The same wall a little further out, for what is set into something else. */
  function near2(face: ReturnType<typeof sheet>): ReturnType<typeof sheet> {
    return { ...face, at: (t, y, out = 0) => face.at(t, y, out + 0.02) };
  }

  function lozenge(t: number, y: number, r: number, hex: number, out = 0.26): void {
    const SIDES = 8;
    for (let n = 0; n < SIDES; n += 1) {
      const on = (k: number): Point => {
        const angle = (k / SIDES) * Math.PI * 2;
        return door.at(t + Math.cos(angle) * r, y + Math.sin(angle) * r * 1.25, 0.08);
      };
      near.tri(door.at(t, y, out), on(n + 1), on(n), n % 2 === 0 ? hex : STONE);
    }
  }

  /** An urn with a point on it, as stands on every corner of the style. */
  function vase(u: number, v: number, y: number, size = 1, shape = near): void {
    const [x, z] = toWorld(u, v);
    shape.box(x, y, z, 0.5 * size, 0.5 * size, 0.5 * size, STONE, SKIN.plain, TURN_RAD);
    spike(shape, x, y + 0.5 * size, z, 0.42 * size, 1.5 * size, STONE);
  }

  function spike(
    shape: Shape,
    x: number,
    y: number,
    z: number,
    wide: number,
    high: number,
    hex: number,
  ): void {
    // prettier-ignore
    for (let n = 0; n < 4; n += 1) {
      const on = (k: number): Point => {
        const angle = TURN_RAD + (k / 4) * Math.PI * 2;
        return [x + Math.sin(angle) * wide, y, z + Math.cos(angle) * wide];
      };
      shape.tri(on(n), on(n + 1), [x, y + high, z], hex);
    }
  }

  // --- The steps ---------------------------------------------------------------------------------
  const deep = (STEPS.maxV - STEPS.minV) / STEPS.count;
  const rise = (FLOOR_Y - STEPS.footY) / STEPS.count;
  const flight = sheet([DOORS_U + STEPS.half, STEPS.minV], [DOORS_U - STEPS.half, STEPS.minV]);
  for (let n = 0; n < STEPS.count; n += 1) {
    const out = STEPS.maxV - STEPS.minV - n * deep;
    const y = STEPS.footY + n * rise;
    flight.put(far, 0, flight.long, n === 0 ? y - 1 : y, y + rise, 0xc6b792, out);
    far.quad(flight.at(flight.long, y + rise, out), flight.at(0, y + rise, out), flight.at(0, y + rise, out - deep), flight.at(flight.long, y + rise, out - deep), 0xdccfae); // prettier-ignore
  }
  for (const s of [-1, 1]) {
    const u = DOORS_U + s * (STEPS.half + CHEEK_M / 2);
    const [x, z] = toWorld(u, (STEPS.minV + STEPS.maxV) / 2);
    far.box(x, FOOT_Y, z, CHEEK_M, FLOOR_Y + 0.7 - FOOT_Y, STEPS.maxV - STEPS.minV, STONE, SKIN.plain, TURN_RAD); // prettier-ignore
    const [lx, lz] = toWorld(u, STEPS.maxV - 0.4);
    near.box(lx, FLOOR_Y + 0.7, lz, 0.14, 2.3, 0.14, IRON, SKIN.plain, TURN_RAD);
    near.box(lx, FLOOR_Y + 3, lz, 0.44, 0.56, 0.44, 0xf2d58a, SKIN.sign, TURN_RAD, true);
  }
  yield;

  // --- The towers --------------------------------------------------------------------------------
  for (const { u, v, half, neckY, topY, tall } of TOWERS) {
    const shaft = box(u - half, u + half, v - half, v + half);
    const inner = half * 0.86;
    const bell = box(u - inner, u + inner, v - inner, v + inner);
    for (const [a, b] of round(shaft)) {
      const face = sheet(a, b);
      face.put(far, 0, face.long, FOOT_Y, neckY, WALL);
      face.put(far, 0, 0.8, FOOT_Y, neckY, STONE, 0.1);
      face.put(far, face.long - 0.8, face.long, FOOT_Y, neckY, STONE, 0.1);
      face.put(far, -0.35, face.long + 0.35, neckY - 0.9, neckY, STONE, 0.35);
      face.put(near, half - 0.45, half + 0.45, neckY - 5, neckY - 2.6, GLASS, 0.05);
      face.put(near, half - 0.75, half + 0.75, neckY - 5.4, neckY - 5, STONE, 0.2);
    }
    // A walk round the bells, with an urn at each corner of it.
    const rim = half + 0.35;
    far.quad(point(u - rim, v + rim, neckY), point(u + rim, v + rim, neckY), point(u + rim, v - rim, neckY), point(u - rim, v - rim, neckY), SHADE); // prettier-ignore
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) {
        vase(u + a * half * 0.98, v + b * half * 0.98, neckY, tall ? 1.3 : 1, far);
        const [x, z] = toWorld(u + a * inner * 0.9, v + b * inner * 0.9);
        near.box(x, neckY, z, 0.5, topY - neckY, 0.5, STONE, SKIN.plain, TURN_RAD);
      }
    }
    const spring = neckY + (topY - neckY) * 0.62;
    for (const [a, b] of round(bell)) {
      const face = sheet(a, b);
      face.put(far, 0, face.long, neckY, topY, WALL);
      face.put(far, -0.3, face.long + 0.3, topY - 0.7, topY, STONE, 0.3);
      arch(face, face.long / 2, inner * 0.42, neckY + 0.9, spring, 0x2b2f33, 0.06, SKIN.plain, far, 0.3); // prettier-ignore
    }
    const lid = inner + 0.3;
    far.quad(point(u - lid, v + lid, topY), point(u + lid, v + lid, topY), point(u + lid, v - lid, topY), point(u - lid, v - lid, topY), SHADE); // prettier-ignore
    if (tall) {
      for (const a of [-1, 1]) for (const b of [-1, 1]) vase(u + a * inner * 0.9, v + b * inner * 0.9, topY, 1, far); // prettier-ignore
    }
    dome(u, v, topY, inner * 0.86, tall ? 1.5 : 0.7, tall ? 3.9 : 2.7);
  }
  yield;

  /** Eight sides, a drum under them, and coloured tiles in zigzags up to the lantern. */
  function dome(u: number, v: number, y: number, r: number, drum: number, high: number): void {
    const SIDES = 12;
    const RINGS = 5;
    const on = (k: number, t: number): Point => {
      const angle = (k / SIDES) * Math.PI * 2;
      const out = t < 0 ? r : r * Math.cos((t * Math.PI) / 2.12);
      const up = t < 0 ? y : y + drum + high * Math.sin((t * Math.PI) / 2.12);
      return point(u + Math.sin(angle) * out, v + Math.cos(angle) * out, up);
    };
    for (let k = 0; k < SIDES; k += 1) {
      far.quad(on(k, -1), on(k + 1, -1), on(k + 1, 0), on(k, 0), k % 2 === 0 ? STONE : GLASS);
      for (let n = 0; n < RINGS; n += 1) {
        const [low, top] = [n / RINGS, (n + 1) / RINGS];
        const one = DOME[(n + (k % 2)) % DOME.length] ?? STONE;
        const two = DOME[(n + (k % 2) + 1) % DOME.length] ?? STONE;
        far.tri(on(k, low), on(k + 1, low), on(k + 1, top), one);
        far.tri(on(k, low), on(k + 1, top), on(k, top), two);
      }
    }
    const [x, z] = toWorld(u, v);
    far.box(x, y + drum + high * 0.96, z, r * 0.34, high * 0.32, r * 0.34, STONE, SKIN.plain, TURN_RAD); // prettier-ignore
    spike(far, x, y + drum + high * 1.28, z, r * 0.24, high * 0.4, 0xe2b34a);
  }

  // --- Round it ----------------------------------------------------------------------------------
  const flat: Lay = { x: x0, z: z0, dx: Math.sin(TURN_RAD), dz: Math.cos(TURN_RAD), half: 2, kerb: -400 }; // prettier-ignore
  const lay = (b: Box, over: number, hex: number, skin: number): void => {
    const plan = [toWorld(b.minU, b.maxV), toWorld(b.maxU, b.maxV), toWorld(b.maxU, b.minV), toWorld(b.minU, b.minV)]; // prettier-ignore
    for (const piece of place.cut(plan)) far.drape(place.grid, piece, () => over, hex, skin, flat);
  };
  lay(box(SCHOOL.minU, SCHOOL.maxU, SCHOOL.minV, 29.4), 0.07, 0xa9a598, SKIN.pavement);
  for (const [from, to] of [
    [SCHOOL.minU, DOORS_U - 8.2],
    [DOORS_U + 8.2, SCHOOL.maxU],
  ] as const) {
    lay(box(from, to, 29.4, SCHOOL.maxV), 0.07, 0x6f9148, SKIN.ground);
  }
  for (const u of [-572, -551, -530, -476, -455, -434]) {
    const [x, z] = toWorld(u, 31.8);
    streetTree(near, x, place.groundAt(x, z), z, 0.62, hash2(Math.round(-u), 3));
  }
  for (const u of [-517, -489]) {
    const [x, z] = toWorld(u, 31.8);
    palmTree(near, x, place.groundAt(x, z), z, hash2(Math.round(-u), 5));
  }
  yield;
  const farCount = far.vertices;
  far.append(near);
  return { shape: far, farCount };
}
