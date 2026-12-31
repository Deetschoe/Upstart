/**
 * A station from the inside: the way down, the hall with its gates, and the platform with the
 * tunnels. Everything is in metres of the station, with nought on the floor of the hall.
 *
 * All of it shines by itself, so that it looks the same by day and by night, whatever the sky
 * does. How bright each corner is comes from {@link lamplight}.
 */

import { PlaceBuilder, type Bake, type Built, type Paint, type Point } from '../places/place-builder.js'; // prettier-ignore
import { BOARD, BOARDS } from './boards.js';
import { BOXES, paletteOf, partUv, pieceUv, type Palette, type PieceName } from './look.js';
import {
  BENCHES_Z, BOOTH, GATE, GATES_Z, HALL, hallCeil, HOLE_M, PARAPET_M, pieces, PLATFORM, PLATFORM_Y,
  POSTS_Z, ROOM_M, SOFFIT_M, shaftFloor, STAIR, TRACK_X, TRACK_Y, TUNNEL_X, WELL,
  type Opening, type Plan, type Shaft,
} from './plan.js'; // prettier-ignore

/** How far the tunnels go on past the middle of the platform. */
export const TUNNEL_M = 236;
/** Twelve to half a hop, so nobody can tell one tunnel from the next. */
export const LAMP_M = 12;

const clamp = (v: number, low = 0, high = 1): number => Math.min(high, Math.max(low, v));

export interface Inside {
  /** The ways down, seen from the street too. */
  readonly shafts: Built;
  /** All that lies deeper. */
  readonly deep: Built;
}

function lamplight(plan: Plan): Bake {
  const isWarm = plan.station.style === 'mission' || plan.station.style === 'glen';
  const [red, blue] = isWarm ? [1.04, 0.86] : [1, 0.97];
  return ([x, y, z], [nx, ny], out) => {
    let k: number;
    if (y < PLATFORM_Y - 0.05) {
      k = 0.3 + 0.12 * clamp(y - TRACK_Y);
    } else if (y < PLATFORM.ceil + 0.01 && Math.abs(x) < TUNNEL_X + 0.3) {
      // The lamps hang over the edges.
      const edge = clamp(1 - Math.abs(Math.abs(x) - 4.2) / 4);
      const wave = 0.5 + 0.5 * Math.cos((z / 4) * Math.PI);
      k = ny > 0.5 ? 0.62 + 0.4 * edge + 0.06 * wave : ny < -0.5 ? 0.5 + 0.2 * edge : 0.7 + 0.16 * clamp((y - PLATFORM_Y) / 4); // prettier-ignore
    } else {
      const wave = 0.5 + 0.5 * Math.cos((z / 2.8) * Math.PI);
      k = ny > 0.5 ? 0.8 + 0.1 * wave : ny < -0.5 ? 0.72 : 0.72 + 0.26 * clamp(y / 3) + 0.04 * wave; // prettier-ignore
      // Two walls that meet are not one.
      if (Math.abs(nx) > 0.7) k *= 0.95;
    }
    out.r = k * red;
    out.g = k;
    out.b = k * blue;
  };
}

const flat = (hex: number): Paint => ({ hex });
const glow = (hex: number, by: number): Paint => ({ hex, glow: by });
const art = (name: PieceName, by = 1): Paint => ({ uv: pieceUv(name), glow: by });

/** A face between two corners on the floor, turned towards a point. */
function board(
  b: PlaceBuilder,
  [ax, az]: readonly [number, number],
  [bx, bz]: readonly [number, number],
  low: number,
  high: number,
  toX: number,
  toZ: number,
  paint: Paint,
  window?: readonly [number, number, number, number],
): void {
  const isOver = -(bz - az) * (toX - ax) + (bx - ax) * (toZ - az) > 0;
  const [px, pz, qx, qz] = isOver ? [ax, az, bx, bz] : [bx, bz, ax, az];
  b.quad([px, low, pz], [qx, low, qz], [qx, high, qz], [px, high, pz], paint, window);
}

/** The tiles run on along a wall from one board to the next. */
const WALL_WIDE_M = 14.4;
const WALL_HIGH_M = 3.6;

function tiled(
  b: PlaceBuilder,
  [ax, az]: readonly [number, number],
  [bx, bz]: readonly [number, number],
  low: number,
  high: number,
  toX: number,
  toZ: number,
  from = 0,
): void {
  const isOver = -(bz - az) * (toX - ax) + (bx - ax) * (toZ - az) > 0;
  const [px, pz, qx, qz] = isOver ? [ax, az, bx, bz] : [bx, bz, ax, az];
  const long = Math.hypot(qx - px, qz - pz);
  if (long < 0.01 || high <= low) return;
  const [ux, uz] = [(qx - px) / long, (qz - pz) / long];
  const [v0, v1] = [clamp(1 - high / WALL_HIGH_M), clamp(1 - low / WALL_HIGH_M)];
  let at = 0;
  while (at < long - 1e-3) {
    // A hair before a seam counts as past it, or the next step would be no step at all.
    const run = from + at + 1e-6;
    const next = Math.min(long, at + Math.min(3.6, WALL_WIDE_M - (run % WALL_WIDE_M) + 2e-6));
    const u = (run % WALL_WIDE_M) / WALL_WIDE_M;
    const paint: Paint = { uv: partUv('wall', u, v0, (next - at) / WALL_WIDE_M, v1 - v0) };
    b.quad([px + ux * at, low, pz + uz * at], [px + ux * next, low, pz + uz * next], [px + ux * next, high, pz + uz * next], [px + ux * at, high, pz + uz * at], paint); // prettier-ignore
    at = next;
  }
}

/** A sign that hangs across a way, with something to read on both sides of it. */
function hanging(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  yaw: number,
  name: PieceName,
  back: PieceName | null,
  high = 0.42,
  roof = 0.6,
): void {
  const [, , w, h] = BOXES[name];
  const wide = (high * w) / h;
  b.at(x, y, z, yaw, () => {
    b.box(0, 0, 0, wide + 0.06, high + 0.06, 0.12, flat(0x1b1c1e));
    b.panel(0, 0.03, 0.07, wide, high, art(name, 1.15));
    b.at(0, 0, 0, Math.PI, () => {
      if (back !== null) b.panel(0, 0.03, 0.07, wide, high, art(back, 1.15));
    });
    for (const side of [-1, 1]) b.box(side * wide * 0.4, high, 0, 0.03, roof, 0.03, flat(0x8b9094)); // prettier-ignore
  });
}

// -- Stairs ----------------------------------------------------------------------------------------

/** Steps and two escalators, for the street and for the platform: `x` is to the left going down. */
function stairs(b: PlaceBuilder, at: Shaft, look: Palette): void {
  const { run, top } = at;
  const { half, belt, rail } = STAIR;
  const y = (s: number): number => shaftFloor(at, clamp(s, 0, run));
  const count = Math.round(run / 0.42);
  const wide = rail * 2 - 0.12;
  for (let n = 0; n < count; n += 1) {
    const [s0, s1] = [(n / count) * run, ((n + 1) / count) * run];
    const [h0, h1] = [n === 0 ? top : y(s0), y(s1)];
    const tone = n % 2 === 0 ? 1 : 0.96;
    b.quad([-wide / 2, h1, s1], [wide / 2, h1, s1], [wide / 2, h1, s0], [-wide / 2, h1, s0], { region: 'tile', hex: shade(look.floor, tone) }); // prettier-ignore
    b.quad([-wide / 2, h1, s0 + 0.002], [wide / 2, h1, s0 + 0.002], [wide / 2, h0, s0 + 0.002], [-wide / 2, h0, s0 + 0.002], flat(look.floorDark)); // prettier-ignore
    // The nose of each step, for whoever does not look.
    b.quad([-wide / 2, h1 + 0.004, s0 + 0.09], [wide / 2, h1 + 0.004, s0 + 0.09], [wide / 2, h1 + 0.004, s0 + 0.03], [-wide / 2, h1 + 0.004, s0 + 0.03], flat(0xe6b92e)); // prettier-ignore
  }
  /** A long face that goes down with the stairs. */
  const slope = (x0: number, up0: number, x1: number, up1: number, paint: Paint): void => {
    const ends: readonly [number, number][] = [[-0.7, 0], [0, run / 3], [run / 3, (run * 2) / 3], [(run * 2) / 3, run], [run, run + 0.8]]; // prettier-ignore
    for (const [s0, s1] of ends) {
      b.quad([x0, y(s0) + up0, s0], [x1, y(s0) + up1, s0], [x1, y(s1) + up1, s1], [x0, y(s1) + up0, s1], paint); // prettier-ignore
    }
  };
  const [steel, dark] = [flat(look.metal), flat(0x232528)];
  for (const side of [-1, 1] as const) {
    // Two balustrades to an escalator, steel to the knee and up to the hand.
    for (const x of [belt.from - 0.05, belt.to + 0.05]) {
      const at0 = side * x;
      slope(at0 - 0.03, 0.9, at0 - 0.03, -0.25, steel);
      slope(at0 + 0.03, -0.25, at0 + 0.03, 0.9, steel);
      slope(at0 + 0.05, 0.9, at0 + 0.05, 0.98, dark);
      slope(at0 - 0.05, 0.98, at0 - 0.05, 0.9, dark);
      slope(at0 + 0.05, 0.98, at0 - 0.05, 0.98, dark);
      for (const [s, turn] of [
        [-0.7, Math.PI],
        [run + 0.8, 0],
      ] as const) {
        b.at(at0, y(s), s, turn, () => { b.quad([-0.05, 0, 0], [0.05, 0, 0], [0.05, 0.98, 0], [-0.05, 0.98, 0], dark); }); // prettier-ignore
      }
    }
    // The combs at both ends.
    for (const [s0, s1] of [
      [-0.7, 0.05],
      [run - 0.05, run + 0.8],
    ] as const) {
      const [x0, x1] = [side * belt.from, side * belt.to].sort((p, q) => p - q);
      const h = y(s0) + 0.012;
      b.quad([x0 ?? 0, h, s1], [x1 ?? 0, h, s1], [x1 ?? 0, h, s0], [x0 ?? 0, h, s0], flat(0xa9adb0)); // prettier-ignore
      const s = s0 < 0 ? s1 : s0 + 0.06;
      b.quad([x0 ?? 0, h + 0.004, s], [x1 ?? 0, h + 0.004, s], [x1 ?? 0, h + 0.004, s - 0.06], [x0 ?? 0, h + 0.004, s - 0.06], flat(0xe6b92e)); // prettier-ignore
    }
    // Between the outer balustrade and the wall.
    slope(side > 0 ? belt.to + 0.05 : -half, 0.02, side > 0 ? half : -belt.to - 0.05, 0.02, steel);
  }
}

/** The bronze stairs again, at a height over the hall. The way down is `z`. */
function shaft(b: PlaceBuilder, at: Shaft, look: Palette, plan: Plan): void {
  const { top, run, landing, entrance } = at;
  const { half } = STAIR;
  const end = run + landing;
  const via = entrance?.via ?? 'end';
  const roof = (s: number): number => Math.min(top - SOFFIT_M, shaftFloor(at, s) + ROOM_M + 1.2);
  b.at(at.x, 0, at.z, entrance?.turn ?? 0, () => {
    stairs(b, at, look);
    // Concrete with furrows down it: a light one and a dark one in turn.
    const pitch = 0.36;
    for (const side of [-1, 1] as const) {
      // `x` is the other way round from `u`.
      const isOpen = via === (side > 0 ? 'left' : 'right');
      const till = isOpen ? run : end;
      for (let s = 0; s < till - 1e-3; s += pitch) {
        const to = Math.min(till, s + pitch);
        const n = Math.round(s / pitch);
        const deep = n % 2 === 0 ? 0 : 0.02;
        const high = s < HOLE_M ? top + PARAPET_M : Math.max(roof(s), ROOM_M);
        const x = side * (half - deep);
        const paint = flat(n % 2 === 0 ? look.concrete : shade(look.concrete, 0.9));
        const [p, q] = side > 0 ? [s, to] : [to, s];
        const low = Math.min(shaftFloor(at, to), shaftFloor(at, s)) - 0.3;
        const cuts = s < HOLE_M ? [low, top - 1.6, high] : [low, (low + high) / 2, high];
        for (let c = 0; c < cuts.length - 1; c += 1) {
          const [l, h] = [cuts[c] ?? 0, cuts[c + 1] ?? 0];
          if (h > l) b.quad([x, l, p], [x, l, q], [x, h, q], [x, h, p], paint);
        }
      }
      // White shapes cast in it, as big as somebody's arms.
      if (plan.station.style === 'mission') {
        for (const [s, up, r] of [[3.2, -0.6, 0.55], [5.4, -1.9, 0.75], [7.4, -2.4, 0.5]] as const) {
          b.at(side * (half - 0.05), top + up, s, (-side * Math.PI) / 2, () => {
            for (const [size, hex] of [[r, 0xe9e4d6], [r * 0.62, shade(look.concrete, 0.94)], [r * 0.34, 0xe9e4d6]] as const) {
              const off = (r - size) * 0.03;
              for (let k = 0; k < 12; k += 1) {
                const [a, c] = [(k / 12) * Math.PI * 2, ((k + 1) / 12) * Math.PI * 2];
                b.triangle([0, 0, off], [Math.cos(a) * size, Math.sin(a) * size, off], [Math.cos(c) * size, Math.sin(c) * size, off], flat(hex));
              }
            }
          });
        } // prettier-ignore
      }
    }
    // The ceiling goes down with the stairs, with a lamp down both of its sides.
    const from = HOLE_M + 0.1;
    const steps = 6;
    for (let n = 0; n < steps; n += 1) {
      const [s0, s1] = [from + ((end - from) * n) / steps, from + ((end - from) * (n + 1)) / steps];
      const [h0, h1] = [Math.max(roof(s0), ROOM_M), Math.max(roof(s1), ROOM_M)];
      b.quad([-half, h0, s0], [half, h0, s0], [half, h1, s1], [-half, h1, s1], flat(shade(look.concrete, 0.94))); // prettier-ignore
      for (const x of [-half + 0.35, half - 0.35]) {
        b.quad([x - 0.09, h0 - 0.01, s0], [x + 0.09, h0 - 0.01, s0], [x + 0.09, h1 - 0.01, s1], [x - 0.09, h1 - 0.01, s1], glow(0xfff2d8, 1.5)); // prettier-ignore
      }
    }
    // Over the opening, where everybody going down looks: a picture in tiles.
    const [low, high] = [roof(from), top + PARAPET_M];
    b.at(0, 0, from, Math.PI, () => {
      b.panel(0, low, 0, half * 2, high - low, flat(shade(look.concrete, 0.96)));
      b.panel(0, low + 0.06, 0.012, 5.2, 1.42, { uv: pieceUv('mural') });
    });
    // The landing.
    b.tiledFloor(0, 0, run + landing / 2, half * 2, landing, 1.4, { region: 'tile', hex: look.floor }); // prettier-ignore
    const cap = Math.max(roof(end), ROOM_M);
    if (via === 'end') {
      if (cap > ROOM_M) b.at(0, ROOM_M, end, Math.PI, () => { b.panel(0, 0, 0, half * 2, cap - ROOM_M, flat(look.concrete)); }); // prettier-ignore
    } else {
      b.at(0, 0, end, Math.PI, () => {
        b.panel(0, 0, 0, half * 2, cap, flat(look.concrete));
        b.panel(0, 0.9, 0.02, 1.5, 2, art('poster2'));
        b.panel(1.75, 0.9, 0.02, 1.5, 2, art('poster0'));
      });
      const x = (via === 'left' ? 1 : -1) * half;
      if (cap > ROOM_M) board(b, [x, run], [x, end], ROOM_M, cap, 0, run, flat(look.concrete));
    }
    // An apron the pavement ends at, in dark stone with a yellow edge.
    b.quad([-half, top + 0.012, 0], [half, top + 0.012, 0], [half, top + 0.012, -0.62], [-half, top + 0.012, -0.62], { region: 'tile', hex: 0x6d6a66 }); // prettier-ignore
  });
}

function shade(hex: number, by: number): number {
  const part = (at: number): number => Math.min(255, Math.round(((hex >> at) & 255) * by)) << at;
  return part(16) | part(8) | part(0);
}

function corridor(
  b: PlaceBuilder,
  corners: readonly number[],
  look: Palette,
  sign: PieceName,
): void {
  // prettier-ignore
  const [ax = 0, az = 0, bx = 0, bz = 0, cx = 0, cz = 0, dx = 0, dz = 0] = corners;
  const [mx, mz] = [(ax + bx + cx + dx) / 4, (az + bz + cz + dz) / 4];
  const long = Math.max(1, Math.ceil(Math.hypot(cx - bx, cz - bz) / 2));
  const mix = (n: number, p: number, q: number): number => p + ((q - p) * n) / long;
  for (let n = 0; n < long; n += 1) {
    const l0: Point = [mix(n, ax, dx), 0, mix(n, az, dz)];
    const l1: Point = [mix(n + 1, ax, dx), 0, mix(n + 1, az, dz)];
    const r0: Point = [mix(n, bx, cx), 0, mix(n, bz, cz)];
    const r1: Point = [mix(n + 1, bx, cx), 0, mix(n + 1, bz, cz)];
    const isUp = (r0[2] - l0[2]) * (l1[0] - l0[0]) - (r0[0] - l0[0]) * (l1[2] - l0[2]) > 0;
    const ring = isUp ? ([l0, r0, r1, l1] as const) : ([r0, l0, l1, r1] as const);
    b.quad(...ring, { region: 'tile', hex: look.floor });
    const up = ([x, , z]: Point, y = ROOM_M): Point => [x, y, z];
    const [p, q, r, s] = ring;
    b.quad(up(q), up(p), up(s), up(r), flat(shade(look.ceiling, 1)));
    // A lamp down the middle of every second piece.
    const between = (u: Point, v: Point, k: number): Point => [u[0] + (v[0] - u[0]) * k, ROOM_M - 0.02, u[2] + (v[2] - u[2]) * k]; // prettier-ignore
    b.quad(between(q, p, 0.44), between(q, p, 0.56), between(r, s, 0.56), between(r, s, 0.44), glow(0xfff4dd, 1.5)); // prettier-ignore
  }
  tiled(b, [bx, bz], [cx, cz], 0, ROOM_M, mx, mz);
  tiled(b, [ax, az], [dx, dz], 0, ROOM_M, mx, mz, 5);
  // On the way out it says where that is.
  const yaw = Math.atan2((cx + dx - ax - bx) / 2, (cz + dz - az - bz) / 2);
  const k = 0.82;
  hanging(b, mx + ((cx + dx) / 2 - mx) * k, 2.32, mz + ((cz + dz) / 2 - mz) * k, yaw, sign, 'trains', 0.36, 0.2); // prettier-ignore
}

// -- The hall --------------------------------------------------------------------------------------

const onSide = (openings: readonly Opening[], side: Opening['side']): Opening[] =>
  openings.filter((each) => each.side === side);

function* hall(b: PlaceBuilder, plan: Plan, look: Palette): Generator<undefined, void> {
  const { station, openings, machines } = plan;
  const { x: X, z: Z } = HALL;
  const floor: Paint = { region: 'tile', hex: look.floor };
  const [head, foot] = [WELL.head, WELL.head + plan.well.run];
  const w = X * 2;
  b.tiledFloor(0, 0, (-Z + head) / 2, w, head + Z, 2.8, floor);
  b.tiledFloor(0, 0, (Z + foot) / 2, w, Z - foot, 2.8, floor);
  for (const side of [-1, 1]) {
    b.tiledFloor((side * (X + WELL.x)) / 2, 0, (head + foot) / 2, X - WELL.x, foot - head, 2.8, floor); // prettier-ignore
  }
  yield;
  for (const side of [-1, 1] as const) {
    const high = hallCeil(station, X);
    const gaps = onSide(openings, side > 0 ? 'x+' : 'x-');
    for (const [from, to] of pieces(-Z, Z, gaps)) {
      tiled(b, [side * X, from], [side * X, to], 0, high, 0, 0, side > 0 ? from + Z : Z - to);
    }
    for (const { from, to } of gaps) board(b, [side * X, from], [side * X, to], ROOM_M, high, 0, 0, flat(look.concrete)); // prettier-ignore
    // The ends go up to wherever the ceiling is.
    const ends = onSide(openings, side > 0 ? 'z+' : 'z-');
    for (const [from, to] of pieces(-X, X, ends)) {
      const steps = Math.max(1, Math.ceil((to - from) / 1.2));
      for (let n = 0; n < steps; n += 1) {
        const [p, q] = [from + ((to - from) * n) / steps, from + ((to - from) * (n + 1)) / steps];
        const [hp, hq] = [hallCeil(station, p), hallCeil(station, q)];
        const [l, r, hl, hr] = side < 0 ? [p, q, hp, hq] : [q, p, hq, hp];
        b.quad([l, 0, side * Z], [r, 0, side * Z], [r, hr, side * Z], [l, hl, side * Z], flat(look.concrete)); // prettier-ignore
      }
    }
    for (const { from, to } of ends) board(b, [from, side * Z], [to, side * Z], ROOM_M, HALL.high, 0, 0, flat(look.concrete)); // prettier-ignore
    // A skirting, and a rail where one would lean.
    for (const [from, to] of pieces(-Z, Z, gaps)) {
      b.box(side * (X - 0.03), 0, (from + to) / 2, 0.06, 0.14, to - from, flat(shade(look.floorDark, 0.8))); // prettier-ignore
    }
  }
  yield;
  yield* ceiling(b, plan, look);
  // What is on the walls.
  const isEnd = plan.hasDoor;
  b.at(0, 0, Z - 0.03, Math.PI, () => {
    if (onSide(openings, 'z+').length > 0) return;
    b.panel(0, 0.62, 0, 8.4, 2.45, { uv: pieceUv('mural'), glow: 1 });
    b.box(0, 0.5, 0.02, 8.7, 0.1, 0.08, flat(look.metal));
  });
  for (const end of [-1, 1] as const) {
    const side = machines.find(({ z }) => Math.sign(z) === end)?.side ?? 1;
    b.at(side * (X - 0.03), 0, end * 20.6, (-side * Math.PI) / 2, () => {
      b.box(0, 0.62, 0, 3.7, 2.24, 0.06, flat(0x2a2c2f));
      b.panel(0, 0.7, 0.045, 3.52, 2.07, art('map', 1.1));
    });
    b.at(side * (X - 0.32), 2.02, end * 14.3, (-side * Math.PI) / 2, () => {
      b.box(0, 0.12, 0, 3.7, 0.42, 0.62, flat(0x2c5f9a));
      b.panel(0, 0.14, 0.32, 2.3, 0.38, art('tickets', 1.2));
    });
    [24.6, 26.2].forEach((z, n) => {
      b.at(side * (X - 0.03), 0, end * z, (-side * Math.PI) / 2, () => {
        b.panel(0, 0.75, 0.02, 1.2, 1.6, art(`poster${String((n + (end > 0 ? 2 : 0)) % 4)}` as PieceName)); // prettier-ignore
      });
    });
    gates(b, end, look);
    // Over the gates, from outside and from inside.
    hanging(b, -4, 2.45, end * (GATES_Z + 1), end > 0 ? 0 : Math.PI, 'trains', end > 0 ? 'exitB' : 'exitA', 0.4, 0.7); // prettier-ignore
  }
  for (const { side, z } of machines) machine(b, side, z);
  if (isEnd) door(b, look);
  yield;
  // Round the well.
  for (const side of [-1, 1] as const) {
    railing(b, side * (WELL.x + 0.12), head, side * (WELL.x + 0.12), foot, look);
  }
  railing(b, -WELL.x - 0.12, foot + 0.12, WELL.x + 0.12, foot + 0.12, look);
  // A bench and a bin on the paid side, against each wall.
  for (const [x, z] of [
    [X - 0.4, 2],
    [-X + 0.4, -3],
  ] as const) {
    b.box(x, 0.38, z, 0.46, 0.07, 2.4, { region: 'wood', hex: 0xb98a5a });
    for (const dz of [-0.9, 0.9]) b.box(x, 0, z + dz, 0.4, 0.38, 0.1, flat(0x55585c));
    b.tin(x, 0, z + 2, 0.24, 0.27, 0.8, flat(0x4a4e52), { sides: 10, top: flat(0x1f2022) });
  }
}

function railing(
  b: PlaceBuilder,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  look: Palette,
): void {
  // prettier-ignore
  const long = Math.hypot(bx - ax, bz - az);
  b.at(ax, 0, az, Math.atan2(bx - ax, bz - az), () => {
    b.box(0, 0, long / 2, 0.12, 0.62, long, flat(look.concrete));
    b.box(0, 0.98, long / 2, 0.08, 0.07, long, flat(look.metal));
    for (let z = 0; z <= long + 0.01; z += long / Math.max(1, Math.round(long / 1.6))) {
      b.box(0, 0.6, z, 0.05, 0.4, 0.05, flat(look.metal));
    }
    b.box(0, 0.79, long / 2, 0.03, 0.03, long, flat(look.metal));
  });
}

function* ceiling(b: PlaceBuilder, { station }: Plan, look: Palette): Generator<undefined, void> {
  const { x: X, z: Z } = HALL;
  if (station.style === 'mission') {
    // A barrel, with an arch of concrete every so often to hold the street up.
    const rows = 20;
    const columns = 12;
    const h = (x: number): number => hallCeil(station, x);
    for (let row = 0; row < rows; row += 1) {
      const [z0, z1] = [-Z + (row * 2 * Z) / rows, -Z + ((row + 1) * 2 * Z) / rows];
      for (let n = 0; n < columns; n += 1) {
        const [x0, x1] = [-X + (n * 2 * X) / columns, -X + ((n + 1) * 2 * X) / columns];
        b.quad([x0, h(x0), z0], [x1, h(x1), z0], [x1, h(x1), z1], [x0, h(x0), z1], flat(look.concrete)); // prettier-ignore
      }
      if (row % 2 === 0) continue;
      const z = z0;
      for (let n = 0; n < columns; n += 1) {
        const [x0, x1] = [-X + (n * 2 * X) / columns, -X + ((n + 1) * 2 * X) / columns];
        const [l0, l1] = [h(x0) - 0.3, h(x1) - 0.3];
        const paint = flat(shade(look.concrete, 0.88));
        b.quad([x0, l0, z - 0.35], [x1, l1, z - 0.35], [x1, l1, z + 0.35], [x0, l0, z + 0.35], paint);
        b.quad([x0, l0, z + 0.35], [x1, l1, z + 0.35], [x1, h(x1), z + 0.35], [x0, h(x0), z + 0.35], paint);
        b.quad([x1, l1, z - 0.35], [x0, l0, z - 0.35], [x0, h(x0), z - 0.35], [x1, h(x1), z - 0.35], paint);
      } // prettier-ignore
    }
    yield;
    // Redwood hangs under it, and light comes out from behind.
    for (let row = 1; row < rows; row += 2) {
      const from = -Z + (row * 2 * Z) / rows + 0.45;
      const long = (4 * Z) / rows - 0.9;
      if (from + long > Z) continue;
      for (let n = -6; n <= 6; n += 1) {
        const x = n * 0.42;
        b.box(x, h(x) - 0.92, from + long / 2, 0.1, 0.34, long, { region: 'wood', hex: 0x9c5836 });
      }
      for (const x of [-3.1, 3.1]) {
        b.box(x, h(x) - 0.5, from + long / 2, 0.26, 0.1, long, flat(0x4a2b1c));
        b.box(x, h(x) - 0.42, from + long / 2, 0.2, 0.05, long, glow(0xffe9c4, 1.7));
        b.quad([x - 0.1, h(x) - 0.51, from], [x + 0.1, h(x) - 0.51, from], [x + 0.1, h(x) - 0.51, from + long], [x - 0.1, h(x) - 0.51, from + long], glow(0xffe9c4, 1.5)); // prettier-ignore
      }
    }
    return;
  }
  b.tiledFloor(0, HALL.high, 0, 2 * X, 2 * Z, 2.8, flat(look.ceiling), 'down');
  yield;
  // Square lamps downtown; long ones where it is all concrete.
  const isGrid = station.style === 'embarcadero' || station.style === 'powell' || station.style === 'airport'; // prettier-ignore
  for (let z = -Z + 1.4; z < Z; z += 2.8) {
    if (isGrid) {
      for (const x of [-6.2, -3.1, 0, 3.1, 6.2]) {
        b.box(x, HALL.high - 0.09, z, 1.7, 0.1, 1.7, flat(look.metal));
        b.quad([x - 0.75, HALL.high - 0.1, z - 0.75], [x + 0.75, HALL.high - 0.1, z - 0.75], [x + 0.75, HALL.high - 0.1, z + 0.75], [x - 0.75, HALL.high - 0.1, z + 0.75], glow(0xfffaf0, 1.35)); // prettier-ignore
      }
    } else {
      b.box(0, HALL.high - 0.34, z + 1.4, 2 * X, 0.36, 0.34, flat(shade(look.ceiling, 0.9)));
      for (const x of [-4.6, 0, 4.6]) {
        b.box(x, HALL.high - 0.12, z, 3.2, 0.1, 0.26, flat(look.metal));
        b.quad([x - 1.5, HALL.high - 0.13, z - 0.09], [x + 1.5, HALL.high - 0.13, z - 0.09], [x + 1.5, HALL.high - 0.13, z + 0.09], [x - 1.5, HALL.high - 0.13, z + 0.09], glow(0xfff6e4, 1.6)); // prettier-ignore
      }
    }
  }
}

function gates(b: PlaceBuilder, end: -1 | 1, look: Palette): void {
  const z = end * GATES_Z;
  const steel = flat(0xc9cdd0);
  for (let n = 0; n <= GATE.lanes; n += 1) {
    const x = GATE.x + n * GATE.pitch;
    b.box(x, 0, z, GATE.half * 2, GATE.high - 0.05, GATE.long, steel);
    b.box(x, GATE.high - 0.05, z, GATE.half * 2 + 0.03, 0.05, GATE.long + 0.04, flat(0x34373b));
    // Where the card goes, on the right hand of whoever comes: one for each way.
    for (const way of [-1, 1] as const) {
      b.box(x, GATE.high, z + way * 0.5, 0.17, 0.03, 0.24, flat(0x2c5f9a));
      b.quad([x - 0.06, GATE.high + 0.034, z + way * 0.5 + 0.06], [x + 0.06, GATE.high + 0.034, z + way * 0.5 + 0.06], [x + 0.06, GATE.high + 0.034, z + way * 0.5 - 0.06], [x - 0.06, GATE.high + 0.034, z + way * 0.5 - 0.06], art('round', 1.3)); // prettier-ignore
      b.at(x, 0, z + (way * GATE.long) / 2, way > 0 ? 0 : Math.PI, () => {
        b.panel(0, 0.7, 0.025, 0.2, 0.2, art(n === GATE.lanes || n === 0 ? 'stop' : 'gate', 1.5));
      });
    }
  }
  for (const [from, to] of [[-HALL.x, GATE.x], [GATE.x + GATE.lanes * GATE.pitch, BOOTH.from], [BOOTH.to, HALL.x]] as const) {
    const [mid, wide] = [(from + to) / 2, to - from - 0.1];
    b.box(mid, 1.2, z, wide, 0.06, 0.06, steel);
    b.box(mid, 0.1, z, wide, 0.06, 0.05, steel);
    for (let x = from + 0.1; x < to; x += 0.16) b.box(x, 0.1, z, 0.03, 1.12, 0.03, steel);
  } // prettier-ignore
  // The booth: brushed metal to the elbow, glass one looks through, a lid and a lamp.
  const [mid, wide] = [(BOOTH.from + BOOTH.to) / 2, BOOTH.to - BOOTH.from];
  const { half, high } = BOOTH;
  const clad = flat(look.metal);
  const [t, s] = [0.08, 0.95];
  for (const side of [-1, 1]) {
    b.box(mid, 0, z + side * (half - t / 2), wide, s, t, clad);
    b.box(mid + side * (wide / 2 - t / 2), 0, z, t, s, half * 2, clad);
    b.box(mid, s, z + side * (half - 0.14), wide, 0.05, 0.36, flat(0x34373b));
    for (const x of [-1, 1]) b.box(mid + (x * (wide - 0.1)) / 2, s, z + side * (half - 0.05), 0.09, high - s, 0.09, clad); // prettier-ignore
  }
  b.box(mid, high - 0.32, z, wide + 0.3, 0.34, half * 2 + 0.3, clad);
  b.quad([mid - 1, high - 0.33, z - 0.5], [mid + 1, high - 0.33, z - 0.5], [mid + 1, high - 0.33, z + 0.5], [mid - 1, high - 0.33, z + 0.5], glow(0xfff4dd, 1.6)); // prettier-ignore
  b.box(mid - 0.6, 1, z + end * 0.85, 0.5, 0.36, 0.06, flat(0x202225));
  for (const way of [0, 1]) {
    b.at(mid, 0, z, way === 0 ? 0 : Math.PI, () => {
      b.panel(0, high - 0.29, half + 0.16, 1.2, 0.3, art('booth', 1.2));
      b.panel(-0.95, 0.3, half + 0.012, 1.1, 0.183, art('fine', 1));
      if (end > 0) b.panel(0.55, 1.12, half - 0.01, 1, 0.25, art('back', 1.05));
    });
  }
}

function machine(b: PlaceBuilder, side: number, z: number): void {
  b.at(side * (HALL.x - 0.32), 0, z, (-side * Math.PI) / 2, () => {
    b.box(0, 0, 0, 1, 2.02, 0.62, flat(0x274f86));
    b.panel(0, 0.42, 0.318, 0.96, 1.44, art('machine', 1.05));
    b.box(0, 0.12, 0.2, 0.7, 0.2, 0.3, flat(0x17181a));
  });
}

/** Up to a house over the station: glass doors with the day behind them. */
function door(b: PlaceBuilder, look: Palette): void {
  b.at(0, 0, -HALL.z + 0.02, 0, () => {
    b.panel(0, 0, 0, 5, 2.9, glow(0xdff0f6, 1.15));
    for (const x of [-2.5, -1.25, 0, 1.25, 2.5]) b.box(x, 0, 0.04, 0.09, 2.9, 0.09, flat(look.metal)); // prettier-ignore
    for (const y of [0, 1, 2.2, 2.86]) b.box(0, y, 0.04, 5, 0.08, 0.08, flat(look.metal));
    b.box(0, 2.98, 0.08, 2.6, 0.46, 0.1, flat(0x1b1c1e));
    b.panel(0, 3, 0.14, 2.5, 0.417, art('exitA', 1.2));
  });
}

// -- The platform ----------------------------------------------------------------------------------

function* platform(b: PlaceBuilder, plan: Plan, look: Palette): Generator<undefined, void> {
  const { x: X, z: Z, ceil } = PLATFORM;
  const [head, foot] = [WELL.head, WELL.head + plan.well.run];
  const floor: Paint = { region: 'tile', hex: look.floor };
  const y = PLATFORM_Y;
  const inner = X - 0.8;
  b.tiledFloor(0, y, (-Z + head) / 2, inner * 2, head + Z, 2.8, floor);
  b.tiledFloor(0, y, (Z + foot) / 2, inner * 2, Z - foot, 2.8, floor);
  for (const side of [-1, 1] as const) {
    b.tiledFloor((side * (inner + WELL.x)) / 2, y, (head + foot) / 2, inner - WELL.x, foot - head, 2.8, floor); // prettier-ignore
    // The knobs one feels through a shoe, and black where the doors stop.
    for (let z = -Z; z < Z; z += 2) {
      const isDoor = [-7, 0, 7].some((d) => Math.abs((((z + 1) % 21) + 21) % 21 - 10.5 - d) < 1.4); // prettier-ignore
      b.tiledFloor(side * (X - 0.4), y + 0.003, z + 1, 0.8, 2, 1, { region: 'tile', hex: isDoor ? 0x2c2d30 : 0xf0c02c }); // prettier-ignore
      b.quad([side * X, TRACK_Y, side > 0 ? z + 2 : z], [side * X, TRACK_Y, side > 0 ? z : z + 2], [side * X, y, side > 0 ? z : z + 2], [side * X, y, side > 0 ? z + 2 : z], flat(0x8a857b)); // prettier-ignore
    }
    // Rails, and the third one under its board: that one bites.
    b.tiledFloor((side * (X + TUNNEL_X)) / 2, TRACK_Y, 0, TUNNEL_X - X, 2 * Z, 4, flat(0x57534d));
    for (const r of [-0.84, 0.84]) b.box(side * TRACK_X + r, TRACK_Y, 0, 0.08, 0.14, 2 * Z, flat(0xa5a29b)); // prettier-ignore
    b.box(side * (TUNNEL_X - 0.45), TRACK_Y + 0.12, 0, 0.3, 0.12, 2 * Z, flat(0xb9a35a));
    yield;
    // The wall across the track, in the station's own tiles, with its name along it.
    const from = PLATFORM_Y - 0.1;
    const wx = side * TUNNEL_X;
    b.at(0, from, 0, 0, () => {
      tiled(b, [wx, -Z], [wx, Z], 0, 3.6, 0, 0);
    });
    board(b, [wx, -Z], [wx, Z], from + 3.6, ceil, 0, 0, flat(look.concrete));
    board(b, [wx, -Z], [wx, Z], TRACK_Y, from, 0, 0, flat(0x6a655d));
    for (let z = -Z + 2; z + 9 < Z + 1; z += 16) {
      board(b, [wx - side * 0.03, z], [wx - side * 0.03, z + 10], y + 1.55, y + 2.1, 0, 0, art('name', 1.15)); // prettier-ignore
      for (const n of [0, 1]) {
        board(b, [wx - side * 0.03, z + 11.2 + n * 1.8], [wx - side * 0.03, z + 12.7 + n * 1.8], y + 0.6, y + 2.6, 0, 0, art(`poster${String((n + Math.round((z + Z) / 16)) % 4)}` as PieceName)); // prettier-ignore
      }
    }
    yield;
  }
  // The end walls, but for the tunnels.
  for (const end of [-1, 1] as const) {
    b.at(0, y, end * Z, end > 0 ? Math.PI : 0, () => {
      b.panel(0, 0, 0, X * 2 - 0.4, ceil - y, flat(look.concrete));
      b.panel(0, 0.5, 0.02, 6.4, 1.87, { uv: pieceUv('mural') });
      for (const side of [-1, 1]) b.panel(side * TRACK_X, 3.3, 0, TUNNEL_X - 4.4, 1.7, flat(shade(look.concrete, 0.6))); // prettier-ignore
    });
  }
  // Over it the floor of the hall, on beams that have not been painted.
  const lid = (z0: number, z1: number, x0: number, x1: number): void => {
    b.tiledFloor((x0 + x1) / 2, ceil, (z0 + z1) / 2, x1 - x0, z1 - z0, 4, flat(shade(look.concrete, 0.86)), 'down'); // prettier-ignore
  };
  lid(-Z, head, -TUNNEL_X, TUNNEL_X);
  lid(foot, Z, -TUNNEL_X, TUNNEL_X);
  lid(head, foot, -TUNNEL_X, -WELL.x);
  lid(head, foot, WELL.x, TUNNEL_X);
  yield;
  // Born's beams at Glen Park are the only ones with paint on.
  const beams = plan.station.style === 'glen' ? [0x2f62a8, 0x5b8fd0, 0x1c1c1e, 0xc23b32, 0xe2b23a] : [shade(look.concrete, 0.78)]; // prettier-ignore
  for (const [n, z] of [-40, -31, -21, -11, 9.5, 19, 29, 40].entries()) {
    b.box(0, ceil - 0.42, z, TUNNEL_X * 2, 0.44, 0.7, flat(beams[n % beams.length] ?? 0));
  }
  for (const side of [-1, 1] as const) {
    b.box(side * 4.3, ceil - 0.62, 0, 0.34, 0.12, 2 * Z - 2, flat(look.metal));
    const [x, h] = [side * 4.3, ceil - 0.63];
    for (let z = -Z + 1; z < Z - 1; z += 4) {
      b.quad([x - 0.11, h, z + 0.15], [x + 0.11, h, z + 0.15], [x + 0.11, h, z + 3.85], [x - 0.11, h, z + 3.85], glow(0xfff6e4, 1.9)); // prettier-ignore
    }
  }
  for (const z of POSTS_Z) {
    b.box(0, y, z, 0.9, ceil - y, 0.9, flat(look.concrete));
    b.box(0, y, z, 0.96, 0.16, 0.96, flat(shade(look.floorDark, 0.8)));
    for (const way of [0, 1, 2, 3]) {
      b.at(0, y, z, (way * Math.PI) / 2, () => {
        if (way % 2 === 0) b.panel(0, 1.5, 0.465, 0.84, 0.63, art('platform', 1.1));
        else b.panel(0, 0.95, 0.465, 0.8, 1.07, art(`poster${String((way + Math.abs(z)) % 4)}` as PieceName)); // prettier-ignore
      });
    }
  }
  for (const z of BENCHES_Z) {
    b.box(0, y + 0.38, z, 0.6, 0.08, 2.6, { region: 'wood', hex: 0xb98a5a });
    for (const dz of [-0.9, 0.9]) b.box(0, y, z + dz, 0.5, 0.38, 0.14, flat(shade(look.concrete, 0.8))); // prettier-ignore
  }
  // The walls under the stairs, and round the well to the ceiling.
  for (const side of [-1, 1] as const) {
    const at = side * (WELL.x + 0.02);
    const out = side * (WELL.x + 0.24);
    const steps = 6;
    for (let n = 0; n < steps; n += 1) {
      const [z0, z1] = [
        head + ((foot - head) * n) / steps,
        head + ((foot - head) * (n + 1)) / steps,
      ];
      board(b, [out, z0], [out, z1], y, 0, side * 9, z0, flat(shade(look.concrete, 0.95)));
      board(b, [at, z0], [at, z1], shaftFloor(plan.well, z0 - head) - 1.2, 0, 0, z0, flat(look.concrete)); // prettier-ignore
    }
    board(
      b,
      [side * WELL.x, foot],
      [out, foot],
      y,
      0,
      side * WELL.x,
      foot + 1,
      flat(look.concrete),
    );
  }
  board(b, [-WELL.x - 0.24, head], [WELL.x + 0.24, head], y, 0, 0, head - 1, flat(shade(look.concrete, 0.95))); // prettier-ignore
  b.at(0, y, head - 0.02, Math.PI, () => {
    b.panel(-0.9, 0.7, 0, 2.6, 1.53, art('map', 1.1));
    b.panel(1.5, 0.7, 0, 1.15, 1.53, art('poster3'));
  });
  hanging(b, 0, y + 2.75, foot + 1.6, 0, 'exitA', 'exitB', 0.42, 1.8);
}

/**
 * Black, with a pipe, a walkway and a lamp now and then. The same for every station, and too long
 * for {@link lamplight}: each piece of it is as bright as the lamp is near.
 */
export function raiseTunnels(): Built {
  const b = new PlaceBuilder();
  const [x0, x1, top] = [4.4, TUNNEL_X, PLATFORM_Y + 3.3];
  const piece = LAMP_M / 4;
  b.shining(() => {
    for (const side of [-1, 1] as const) {
      for (const end of [-1, 1] as const) {
        for (let from = PLATFORM.z - 1; from < TUNNEL_M; from += piece) {
          const at = Math.max(PLATFORM.z, from);
          const to = from + piece;
          const [z0, z1] = [Math.min(end * at, end * to), Math.max(end * at, end * to)];
          const mid = (z0 + z1) / 2;
          const off = Math.abs((((mid % LAMP_M) + LAMP_M) % LAMP_M) - LAMP_M / 2);
          const k = off < 2.2 ? 0.44 : 0.15;
          const [l, r] = [Math.min(side * x0, side * x1), Math.max(side * x0, side * x1)];
          const wall = flat(shade(0x8d877c, k));
          board(b, [l, z0], [l, z1], TRACK_Y, top, side * TRACK_X, mid, wall);
          board(b, [r, z0], [r, z1], TRACK_Y, top, side * TRACK_X, mid, wall);
          const floor = flat(shade(0x5b5750, k));
          b.quad([l, TRACK_Y, z1], [r, TRACK_Y, z1], [r, TRACK_Y, z0], [l, TRACK_Y, z0], floor);
          b.quad([l, top, z0], [r, top, z0], [r, top, z1], [l, top, z1], wall);
        }
        // Dark at the end of it, or the sky would stand there.
        const [near, far] = [Math.min(side * x0, side * x1), Math.max(side * x0, side * x1)];
        const [p, q] = end > 0 ? [far, near] : [near, far];
        b.quad([p, TRACK_Y, end * TUNNEL_M], [q, TRACK_Y, end * TUNNEL_M], [q, top, end * TUNNEL_M], [p, top, end * TUNNEL_M], flat(0x050505)); // prettier-ignore
        const reach = TUNNEL_M - PLATFORM.z;
        const middle = end * (PLATFORM.z + reach / 2);
        for (const r of [-0.84, 0.84]) b.box(side * TRACK_X + r, TRACK_Y, middle, 0.08, 0.14, reach, flat(0x55534f)); // prettier-ignore
        b.box(side * (x1 - 0.12), PLATFORM_Y + 0.6, middle, 0.14, 0.14, reach, flat(0x4a2e1d));
        for (let n = 0; n * LAMP_M + LAMP_M / 2 < TUNNEL_M; n += 1) {
          const at = end * (n * LAMP_M + LAMP_M / 2);
          if (Math.abs(at) < PLATFORM.z + 0.6) continue;
          for (const x of [x0 + 0.05, x1 - 0.05]) b.box(side * x, PLATFORM_Y + 2.1, at, 0.08, 0.16, 1.1, glow(0xffdf9e, 1.6)); // prettier-ignore
        }
      }
    }
    for (const { x, y, z } of BOARDS) {
      b.box(x, y, z, BOARD.wide, BOARD.high, BOARD.deep, flat(0x15171a));
      for (const off of [-1, 1]) b.box(x + off * 1.2, y + BOARD.high, z, 0.05, PLATFORM.ceil - y - BOARD.high, 0.05, flat(0x55595d)); // prettier-ignore
    }
  });
  return b.finish();
}

/** Raises it, a piece at a time. */
export function* raiseInside(plan: Plan): Generator<undefined, Inside> {
  const look = paletteOf(plan.station);
  const bake = lamplight(plan);
  const above = new PlaceBuilder(bake);
  const below = new PlaceBuilder(bake);
  for (const [n, at] of plan.shafts.entries()) {
    above.shining(() => {
      shaft(above, at, look, plan);
      corridor(above, plan.corridors[n]?.corners ?? [], look, n === 0 ? 'exitA' : 'exitB');
    });
    yield;
  }
  const from = { job: hall(below, plan, look) };
  for (const next of [null, platform(below, plan, look)]) {
    if (next !== null) from.job = next;
    for (;;) {
      let isDone = false;
      below.shining(() => {
        isDone = from.job.next().done === true;
      });
      if (isDone) break;
      yield;
    }
  }
  below.shining(() => {
    below.at(plan.well.x, 0, plan.well.z, 0, () => { stairs(below, plan.well, look); }); // prettier-ignore
  });
  yield;
  return { shafts: above.finish(), deep: below.finish() };
}
