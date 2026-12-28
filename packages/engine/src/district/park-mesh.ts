/**
 * Draws Dolores Park: lawns come with the ground, and this lays everything else on them.
 *
 * Paths, courts and the playground are cut to the ground they lie on. People sit on blankets as a
 * few boxes each: from a path they read as a crowd, and a crowd of real ones would cost a character
 * apiece.
 */

import { Shape, SKIN, type Lay, type Plan } from '../airport/shape.js';

import {
  BENCHES, BLANKETS, COURTS, DOGS, PATHS, PLAYGROUND, PLAZAS, POSTS, SLIDE, SWINGS, TENTS, THROWERS,
  TREES, VENDORS, VIEW_TURN, WALL_HIGH_M, wallPieces, type Disc, type Standing,
} from './park-plan.js'; // prettier-ignore
import type { TileGeometry } from './mesh.js';
import { CHURCH_U, PARK, toWorld, TURN_RAD } from './plan.js';
import type { Place } from './place.js';
import { streetTree } from './planting.js';

const STONE = 0xb9b2a3;
const PATH = 0xc2bba9;
const WOOD = 0x8a6239;
const STEEL = 0x4b5054;
const WHITE = 0xf1eee4;
const CLOTHS: readonly number[] = Object.freeze([
  0xc8493a, 0x3b6ea5, 0xe5c04f, 0x4f8f6b, 0xe9e2d0, 0x9a5b8f, 0xd98148, 0x4a4f78,
]);
const SHIRTS: readonly number[] = Object.freeze([
  0xe9e4d8, 0x31507d, 0xd8574a, 0x2f3338, 0xe2b64c, 0x5e8f7a, 0xb06fa0, 0x86a7c4,
]);
const SKINS: readonly number[] = Object.freeze([0xf0c9a4, 0xc98f63, 0x8c5a3b, 0xe0ab80, 0x5f3d2a]);
const HAIR: readonly number[] = Object.freeze([0x2a2018, 0x5b3a20, 0xb98b4a, 0x151515, 0x7a3b22]);
const FUR: readonly number[] = Object.freeze([0xb9824a, 0x3a2f28, 0xe6dcc8, 0x6f5238]);
const pick = (list: readonly number[], n: number): number => list[n % list.length] ?? WHITE;

/** Where in the world the mesh is measured from. */
export const PARK_ORIGIN = toWorld((PARK.minU + PARK.maxU) / 2, (PARK.minV + PARK.maxV) / 2);

export function* buildPark(place: Place): Generator<void, TileGeometry> {
  const [x0, z0] = PARK_ORIGIN;
  const far = new Shape(x0, 0, z0);
  const near = new Shape(x0, 0, z0);
  const flat: Lay = { x: x0, z: z0, dx: 0, dz: 1, half: 2 };

  const lay = (
    shape: Shape,
    points: Plan,
    over: number,
    hex: number,
    skin: number,
    how = flat,
  ): void => {
    for (const piece of place.cut(points.map(([u, v]) => toWorld(u, v)))) {
      shape.drape(place.grid, piece, () => over, hex, skin, how);
    }
  };
  const spot = (u: number, v: number): readonly [number, number, number] | null => {
    const [x, z] = toWorld(u, v);
    return place.isHere(x, z) ? [x, place.groundAt(x, z), z] : null;
  };
  const disc = (shape: Shape, { u, v, r }: Disc, over: number, hex: number, skin: number): void => {
    const sides = Math.max(8, Math.round(r));
    const round = Array.from({ length: sides }, (_unused, n): readonly [number, number] => {
      const angle = (n / sides) * Math.PI * 2;
      return [u + Math.sin(angle) * r, v + Math.cos(angle) * r];
    });
    lay(shape, round, over, hex, skin);
  };

  // --- Paths -------------------------------------------------------------------------------------
  // Each a finger's breadth over the last, so that where two cross one of them is on top.
  let layer = 0.03;
  for (const { half, points } of PATHS) {
    layer += 0.0015;
    for (let n = 0; n + 1 < points.length; n += 1) {
      const a = points[n];
      const b = points[n + 1];
      if (a === undefined || b === undefined) continue;
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const du = ((b[0] - a[0]) / long) * half;
      const dv = ((b[1] - a[1]) / long) * half;
      const [ax, az] = toWorld(...a);
      const [bx, bz] = toWorld(...b);
      const how: Lay = { x: ax, z: az, dx: (bx - ax) / long, dz: (bz - az) / long, half };
      const plan: Plan = [
        [a[0] - dv, a[1] + du],
        [b[0] - dv, b[1] + du],
        [b[0] + dv, b[1] - du],
        [a[0] + dv, a[1] - du],
      ];
      lay(far, plan, layer, PATH, SKIN.pavement + 1, how);
      if (n + 2 < points.length) {
        disc(far, { u: b[0], v: b[1], r: half }, layer + 0.004, PATH, SKIN.pavement + 1);
      }
    }
    yield;
  }
  for (const plaza of PLAZAS) {
    disc(far, plaza, 0.055, PATH, SKIN.pavement + 1);
    disc(near, { ...plaza, r: plaza.r * 0.36 }, 0.075, 0x8f9a6a, SKIN.ground);
  }
  yield;

  // --- Courts ------------------------------------------------------------------------------------
  for (const { u, v, wide, long } of COURTS) {
    const area = (
      shape: Shape,
      minU: number,
      maxU: number,
      minV: number,
      maxV: number,
      over: number,
      hex: number,
    ): void => {
      lay(shape, [[u + minU, v + maxV], [u + maxU, v + maxV], [u + maxU, v + minV], [u + minU, v + minV]], over, hex, SKIN.plain); // prettier-ignore
    };
    area(far, -wide / 2, wide / 2, -long / 2, long / 2, 0.05, 0x3e7d5a);
    area(far, -5.5, 5.5, -11.9, 11.9, 0.065, 0x3b6a9c);
    for (const side of [-1, 1]) {
      area(near, side * 5.45 - 0.05, side * 5.45 + 0.05, -11.9, 11.9, 0.08, WHITE);
      area(near, side * 4.1 - 0.05, side * 4.1 + 0.05, -11.9, 11.9, 0.08, WHITE);
      area(near, -5.5, 5.5, side * 11.85 - 0.05, side * 11.85 + 0.05, 0.08, WHITE);
      area(near, -4.1, 4.1, side * 6.4 - 0.05, side * 6.4 + 0.05, 0.08, WHITE);
    }
    area(near, -0.05, 0.05, -6.4, 6.4, 0.08, WHITE);
    line(near, [u - 6, v], [u + 6, v], 0.04, 0.84, 0x7d8a88);
    line(near, [u - 6, v], [u + 6, v], 0.06, 0.94, WHITE, 0.84);
    // The cage: posts and two rails, which is as much of a wire fence as can be seen through.
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(
      ([a, b]) => [u + ((a ?? 0) * wide) / 2, v + ((b ?? 0) * long) / 2] as const,
    ); // prettier-ignore
    corners.forEach((from, n) => {
      const to = corners[(n + 1) % 4] ?? from;
      for (let k = 0; k < 5; k += 1) {
        const at = spot(
          from[0] + ((to[0] - from[0]) * k) / 5,
          from[1] + ((to[1] - from[1]) * k) / 5,
        );
        if (at !== null) near.box(at[0], at[1], at[2], 0.08, 3, 0.08, 0x3c5a4a);
      }
      line(near, from, to, 0.05, 3, 0x3c5a4a, 2.92);
      line(near, from, to, 0.05, 1.1, 0x3c5a4a, 1.04);
    });
    yield;
  }

  /** An upright band between two places, from `foot` to `high` over the ground at either end. */
  function line(
    shape: Shape,
    from: readonly [number, number],
    to: readonly [number, number],
    thick: number,
    high: number,
    hex: number,
    foot = 0,
  ): void {
    const a = spot(...from);
    const b = spot(...to);
    if (a === null || b === null) return;
    const long = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const nx = (-(b[2] - a[2]) / long) * (thick / 2);
    const nz = ((b[0] - a[0]) / long) * (thick / 2);
    for (const side of [1, -1]) {
      const [p, q] = side > 0 ? [a, b] : [b, a];
      shape.quad(
        [p[0] + nx * side, p[1] + foot, p[2] + nz * side],
        [q[0] + nx * side, q[1] + foot, q[2] + nz * side],
        [q[0] + nx * side, q[1] + high, q[2] + nz * side],
        [p[0] + nx * side, p[1] + high, p[2] + nz * side],
        hex,
      );
    }
    if (thick > 0.1) {
      shape.quad(
        [a[0] + nx, a[1] + high, a[2] + nz],
        [b[0] + nx, b[1] + high, b[2] + nz],
        [b[0] - nx, b[1] + high, b[2] - nz],
        [a[0] - nx, a[1] + high, a[2] - nz],
        hex,
      );
    }
  }

  // --- The wall round it, and the rails of the J ---------------------------------------------------
  for (const { from, to } of wallPieces()) line(far, from, to, 0.4, WALL_HIGH_M, STONE, -0.4);
  for (const [u, v] of POSTS) {
    const at = spot(u, v);
    if (at !== null) near.box(at[0], at[1], at[2], 0.2, 0.95, 0.2, STEEL, SKIN.plain, TURN_RAD);
  }
  // Both tracks run down the park's side of Church, in the road, as the J does to the south of here.
  for (const track of [-1.9, 1.9]) {
    for (const rail of [-0.72, 0.72]) {
      const u = CHURCH_U + track + rail;
      lay(near, [[u - 0.05, 1080], [u + 0.05, 1080], [u + 0.05, 52], [u - 0.05, 52]], 0.122, 0x8d9499, SKIN.plain); // prettier-ignore
    }
    yield;
  }
  for (let v = 60; v < 1080; v += 34) {
    const [left, right] = [spot(CHURCH_U - 6.9, v), spot(CHURCH_U + 6.9, v)];
    if (left === null || right === null) continue;
    for (const at of [left, right]) near.box(at[0], at[1], at[2], 0.16, 6.4, 0.16, STEEL);
    line(near, [CHURCH_U - 6.9, v], [CHURCH_U + 6.9, v], 0.03, 6.16, 0x25282b, 6.12);
  }
  for (const track of [-1.9, 1.9]) {
    for (let v = 60; v < 1060; v += 34) {
      line(near, [CHURCH_U + track, v], [CHURCH_U + track, v + 34], 0.03, 6.1, 0x25282b, 6.06);
    }
  }
  yield;

  // --- The playground ------------------------------------------------------------------------------
  disc(far, PLAYGROUND, 0.05, 0xcfa56b, SKIN.plain);
  disc(far, { u: PLAYGROUND.u + 8, v: PLAYGROUND.v - 6, r: 9 }, 0.065, 0x4c8fa8, SKIN.plain);
  disc(far, { u: PLAYGROUND.u - 9, v: PLAYGROUND.v + 7, r: 8 }, 0.065, 0xd97b4a, SKIN.plain);
  playground();
  yield;

  function playground(): void {
    const at = spot(...SLIDE);
    if (at !== null) {
      const [x, y, z] = at;
      const put = (a: number, y0: number, b: number, w: number, h: number, d: number, hex: number): void => {
        const [ox, oz] = toWorld(SLIDE[0] + a, SLIDE[1] + b);
        near.box(ox, y0, oz, w, h, d, hex, SKIN.plain, TURN_RAD, true);
      }; // prettier-ignore
      for (const a of [-1, 1])
        for (const b of [-1, 1]) put(a, y - 0.4, b, 0.16, 3.6, 0.16, 0xe0b13c);
      put(0, y + 1.7, 0, 2.2, 0.14, 2.2, WOOD);
      const peak = [x, y + 4.4, z] as const;
      const eaves = [[-1.4, -1.4], [-1.4, 1.4], [1.4, 1.4], [1.4, -1.4]].map(([a, b]) => {
        const [px, pz] = toWorld(SLIDE[0] + (a ?? 0), SLIDE[1] + (b ?? 0));
        return [px, y + 3.2, pz] as const;
      }); // prettier-ignore
      eaves.forEach((from, n) => near.tri(from, eaves[(n + 1) % 4] ?? from, peak, 0xc8493a));
      // Down the slope towards Dolores.
      const foot = spot(SLIDE[0] + 6, SLIDE[1]);
      if (foot !== null) {
        const edge = (a: number, b: number, up: number): readonly [number, number, number] => {
          const [px, pz] = toWorld(SLIDE[0] + a, SLIDE[1] + b);
          return [px, up, pz];
        };
        const [hi, lo] = [y + 1.8, foot[1] + 0.35];
        near.quad(edge(1.1, 0.4, hi), edge(5.4, 0.4, lo), edge(5.4, -0.4, lo), edge(1.1, -0.4, hi), 0x3b6ea5); // prettier-ignore
        near.quad(edge(1.1, -0.4, hi), edge(5.4, -0.4, lo), edge(5.4, 0.4, lo), edge(1.1, 0.4, hi), 0x2c5480); // prettier-ignore
      }
    }
    for (const side of [-3.4, 3.4]) {
      const post = spot(SWINGS[0] + side, SWINGS[1]);
      if (post !== null) near.box(post[0], post[1], post[2], 0.16, 3, 0.16, 0x3b6ea5);
    }
    line(near, [SWINGS[0] - 3.4, SWINGS[1]], [SWINGS[0] + 3.4, SWINGS[1]], 0.14, 3, 0x3b6ea5, 2.86);
    for (const seat of [-2, 0, 2]) {
      const hung = spot(SWINGS[0] + seat, SWINGS[1]);
      if (hung === null) continue;
      near.box(hung[0], hung[1] + 0.5, hung[2], 0.5, 0.06, 0.24, 0x2f3338, SKIN.plain, TURN_RAD, true); // prettier-ignore
      for (const off of [-0.22, 0.22]) {
        line(near, [SWINGS[0] + seat + off, SWINGS[1]], [SWINGS[0] + seat + off + 0.02, SWINGS[1]], 0.02, 2.9, 0x6d7276, 0.5); // prettier-ignore
      }
    }
  }

  // --- What people brought ---------------------------------------------------------------------------
  /** Boxes in the frame of something standing on the ground and turned. */
  const kit = (
    { u, v, turn }: Standing,
  ): ((a: number, up: number, b: number, w: number, h: number, d: number, hex: number, twist?: number) => void) | null => {
    const at = spot(u, v);
    if (at === null) return null;
    const heading = turn + TURN_RAD;
    const c = Math.cos(heading);
    const s = Math.sin(heading);
    return (a, up, b, w, h, d, hex, twist = 0) => {
      const x = at[0] + a * c + b * s;
      const z = at[2] - a * s + b * c;
      near.box(x, place.groundAt(x, z) + up, z, w, h, d, hex, SKIN.plain, heading + twist, true);
    };
  }; // prettier-ignore

  for (const blanket of BLANKETS) {
    const n = Math.floor(blanket.seed * 9973);
    const facing = VIEW_TURN + (blanket.seed - 0.5) * 0.9;
    const c = Math.cos(facing);
    const s = Math.sin(facing);
    const corner = (a: number, b: number): readonly [number, number] => [
      blanket.u + a * c + b * s,
      blanket.v - a * s + b * c,
    ];
    lay(near, [corner(-1.15, 0.9), corner(1.15, 0.9), corner(1.15, -0.9), corner(-1.15, -0.9)], 0.05, pick(CLOTHS, n), SKIN.plain); // prettier-ignore
    lay(near, [corner(-1.15, 0.5), corner(1.15, 0.5), corner(1.15, 0.3), corner(-1.15, 0.3)], 0.06, pick(CLOTHS, n + 3), SKIN.plain); // prettier-ignore
    const put = kit({ ...blanket, turn: facing });
    if (put === null) continue;
    const people = 1 + (n % 3);
    for (let k = 0; k < people; k += 1) {
      sitter(put, (k - (people - 1) / 2) * 0.78, -0.25, n + k * 37, (k - (people - 1) / 2) * -0.35);
    }
    if (n % 3 === 0) {
      // A cooler: the lid is what says so.
      put(1.45, 0, 0.1, 0.62, 0.34, 0.38, pick(CLOTHS, n >> 1));
      put(1.45, 0.34, 0.1, 0.66, 0.08, 0.42, WHITE);
    } else {
      put(0.9, 0.05, 0.55, 0.34, 0.24, 0.24, n % 2 === 0 ? 0x3b6ea5 : WOOD);
    }
    put(-0.4, 0.05, 0.62, 0.08, 0.26, 0.08, 0x2f6b45);
    if (n % 4 === 0) umbrella(blanket, facing, pick(CLOTHS, n + 5));
    yield;
  }

  function umbrella({ u, v }: Standing, turn: number, hex: number): void {
    const cu = u - Math.cos(turn) * 1.2;
    const cv = v + Math.sin(turn) * 1.2;
    const at = spot(cu, cv);
    if (at === null) return;
    const [x, y, z] = at;
    near.box(x, y, z, 0.05, 2.2, 0.05, WHITE);
    for (let n = 0; n < 8; n += 1) {
      const a = (n / 8) * Math.PI * 2;
      const b = ((n + 1) / 8) * Math.PI * 2;
      const from = [x + Math.sin(a) * 1.3, y + 1.85, z + Math.cos(a) * 1.3] as const;
      const to = [x + Math.sin(b) * 1.3, y + 1.85, z + Math.cos(b) * 1.3] as const;
      const shade = n % 2 === 0 ? hex : WHITE;
      near.tri(from, to, [x, y + 2.35, z], shade);
      near.tri(to, from, [x, y + 2.3, z], shade);
    }
  }

  /** A shade of two cloths over a pole, open towards the view. */
  function tent({ u, v, seed }: Standing): void {
    const at = spot(u, v);
    if (at === null) return;
    const n = Math.floor(seed * 7919);
    const turn = VIEW_TURN + (seed - 0.5) * 0.5 + TURN_RAD;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const point = (a: number, up: number, b: number): readonly [number, number, number] => {
      const x = at[0] + a * c + b * s;
      const z = at[2] - a * s + b * c;
      return [x, up > 0 ? at[1] + up : place.groundAt(x, z), z];
    };
    const cloth = pick(CLOTHS, n);
    const other = n % 2 === 0 ? WHITE : pick(CLOTHS, n + 4);
    const ridge = [point(0, 1.45, 0.9), point(0, 1.05, -1.1)] as const;
    for (const side of [-1, 1]) {
      const [front, back] = [point(side * 1.3, 0, 1.05), point(side * 1.1, 0, -1.2)];
      const hex = side < 0 ? cloth : other;
      near.quad(front, ridge[0], ridge[1], back, hex);
      near.quad(back, ridge[1], ridge[0], front, hex);
    }
    const [left, right] = [point(-1.1, 0, -1.2), point(1.1, 0, -1.2)];
    near.tri(left, right, ridge[1], cloth);
    near.tri(right, left, ridge[1], cloth);
    const put = kit({ u, v, turn: turn - TURN_RAD, seed });
    if (put === null) return;
    put(0, 0, 1.2, 1.9, 0.05, 1.5, pick(CLOTHS, n + 2));
    sitter(put, n % 2 === 0 ? 0.3 : -0.35, 0.75, n + 11, 0);
  }
  for (const each of TENTS) tent(each);
  yield;

  // The two with the frisbee, each with an arm out to the other. What flies is ./park-game.ts.
  THROWERS.forEach(([u, v], n) => {
    const [ou, ov] = THROWERS[1 - n] ?? [u, v];
    const put = kit({ u, v, turn: Math.atan2(ou - u, ov - v), seed: 0 });
    if (put === null) return;
    const skin = pick(SKINS, n * 3 + 1);
    for (const a of [-0.13, 0.13]) put(a, 0, a * 1.6, 0.17, 0.84, 0.2, pick(SHIRTS, n * 2 + 1));
    put(0, 0.82, 0, 0.46, 0.6, 0.27, pick(SHIRTS, n * 2 + 2));
    put(0, 1.46, 0.02, 0.22, 0.25, 0.23, skin);
    put(0, 1.64, -0.02, 0.26, 0.12, 0.27, pick(HAIR, n + 1));
    put(0.29, 1.2, 0.32, 0.11, 0.12, 0.72, skin);
    put(-0.29, 0.84, -0.04, 0.11, 0.52, 0.13, skin, -0.2);
  });

  type Put = NonNullable<ReturnType<typeof kit>>;
  /** Legs out in front, leaning back on nothing in particular. */
  function sitter(put: Put, a: number, b: number, n: number, twist: number): void {
    const shirt = pick(SHIRTS, n);
    const skin = pick(SKINS, n >> 2);
    const legs = pick(SHIRTS, n + 3);
    put(a, 0.06, b, 0.42, 0.52, 0.26, shirt, twist);
    put(a, 0.62, b + 0.02, 0.22, 0.25, 0.23, skin, twist);
    put(a, 0.8, b - 0.03, 0.26, 0.12, 0.27, pick(HAIR, n >> 1), twist);
    put(a - 0.11, 0.06, b + 0.5, 0.15, 0.16, 0.82, legs, twist);
    put(a + 0.11, 0.06, b + 0.5, 0.15, 0.16, 0.82, legs, twist);
    put(a - 0.27, 0.16, b + 0.12, 0.1, 0.38, 0.12, skin, twist);
    put(a + 0.27, 0.16, b + 0.12, 0.1, 0.38, 0.12, skin, twist);
  }

  for (const dog of DOGS) {
    const put = kit(dog);
    if (put === null) continue;
    const fur = pick(FUR, Math.floor(dog.seed * 991));
    put(0, 0.3, 0, 0.24, 0.26, 0.62, fur);
    put(0, 0.46, 0.42, 0.2, 0.22, 0.26, fur);
    put(0, 0.46, 0.6, 0.1, 0.1, 0.16, 0x2a2018);
    put(0, 0.52, -0.38, 0.06, 0.26, 0.06, fur);
    for (const a of [-0.08, 0.08])
      for (const b of [-0.23, 0.23]) put(a, 0, b, 0.07, 0.32, 0.07, fur);
  }
  yield;

  for (const bench of BENCHES) {
    const put = kit(bench);
    if (put === null) continue;
    put(0, 0.42, 0, 1.8, 0.07, 0.44, WOOD);
    put(0, 0.62, -0.24, 1.8, 0.34, 0.06, WOOD);
    for (const a of [-0.75, 0.75]) put(a, -0.1, -0.05, 0.08, 0.94, 0.42, 0x2f3338);
    if (bench.seed < 0.45) sitterOnBench(put, Math.floor(bench.seed * 997));
  }
  function sitterOnBench(put: Put, n: number): void {
    const skin = pick(SKINS, n >> 2);
    const legs = pick(SHIRTS, n + 3);
    put(0.3, 0.49, -0.04, 0.42, 0.56, 0.26, pick(SHIRTS, n));
    put(0.3, 1.09, -0.02, 0.22, 0.25, 0.23, skin);
    put(0.3, 1.27, -0.06, 0.26, 0.12, 0.27, pick(HAIR, n >> 1));
    for (const a of [0.19, 0.41]) {
      put(a, 0.49, 0.22, 0.15, 0.15, 0.46, legs);
      put(a, 0.02, 0.4, 0.14, 0.5, 0.15, legs);
    }
  }

  for (const [n, cart] of VENDORS.entries()) {
    const put = kit(cart);
    if (put === null) continue;
    const hex = pick(CLOTHS, n * 2);
    put(0, 0.35, 0, 1.7, 0.75, 0.9, hex);
    put(0, 1.1, 0, 1.8, 0.07, 1, WHITE);
    for (const a of [-0.6, 0.6]) put(a, 0, 0, 0.1, 0.5, 1, 0x26282b);
    for (const a of [-0.8, 0.8]) put(a, 1.1, 0, 0.06, 1.1, 0.06, STEEL);
    put(0, 2.2, 0, 2, 0.1, 1.3, pick(CLOTHS, n * 2 + 1));
    // Whoever is selling, standing behind it.
    put(0, 0, -0.9, 0.34, 0.86, 0.24, 0x37404f);
    put(0, 0.86, -0.9, 0.44, 0.58, 0.27, pick(SHIRTS, n + 2));
    put(0, 1.5, -0.88, 0.22, 0.25, 0.23, pick(SKINS, n + 1));
    put(0, 1.68, -0.9, 0.3, 0.12, 0.3, WHITE);
  }
  yield;

  for (const { u, v, seed } of TREES) {
    const at = spot(u, v);
    if (at !== null) streetTree(near, at[0], at[1], at[2], 1.1 + seed * 0.6, seed);
  }
  yield;
  const farCount = far.vertices;
  far.append(near);
  return { shape: far, farCount };
}
