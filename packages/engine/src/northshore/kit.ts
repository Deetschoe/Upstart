/** What the northern shore is put together from: walls in bays, tiled roofs, palms, lamps, cars. */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { ball, strut } from '../sights/shapes.js';
import type { Uv } from '../sights/scene.js';
import { DARK, IRON, lay, patch, slat, WARM, WHITE } from '../wharf/decking.js';
import type { Spot2 } from '../wharf/wharf-plan.js';
import { ART, LIT_PANES, TRUCKS } from './north-art.js';

export const TILES: Paint = Object.freeze({ uv: ART.tiles });
export const STUCCO: Paint = Object.freeze({ uv: ART.stucco });
export const MAROON: Paint = Object.freeze({ hex: 0x7b2b26 });
export const CONCRETE: Paint = Object.freeze({ hex: 0xb9b4a7 });
export const STONE: Paint = Object.freeze({ hex: 0x9c978b });
export const LEAF: Paint = Object.freeze({ hex: 0x4f6f3c });
export const LINE: Paint = Object.freeze({ hex: 0xf0ede2 });
const GUTTER: Paint = Object.freeze({ hex: 0x4a2a22 });
const EAVES: Paint = Object.freeze({ hex: 0xb8a98c });
const GLASS: Paint = Object.freeze({ hex: 0x2f4048 });

export const painted = (uv: Uv, hex?: number): Paint => (hex === undefined ? { uv } : { uv, hex });

/** Runs something to its end that would otherwise stop for breath. */
export function drain<T>(work: Generator<void, T, void>): T {
  for (;;) {
    const step = work.next();
    if (step.done === true) return step.value;
  }
}

/** One side of a roof: it falls towards `yaw`, from `rise` above nought down to its eaves. */
function slope(
  b: PlaceBuilder,
  y: number,
  yaw: number,
  half: number,
  out: number,
  top: { readonly half: number; readonly out: number },
  rise: number,
  tileM: number,
  paint: Paint,
): void {
  const ring: Spot2[] = [
    [-half, out],
    [half, out],
    [top.half, top.out],
    [-top.half, top.out],
  ];
  b.at(0, y, 0, yaw, () => {
    drain(lay(b, ring, tileM, paint, (_, z) => (rise * (out - z)) / (out - top.out)));
  });
}

/** The underside of a roof and the gutter round it. */
function eaves(b: PlaceBuilder, y: number, hx: number, hz: number): void {
  b.quad([-hx, y, -hz], [hx, y, -hz], [hx, y, hz], [-hx, y, hz], EAVES);
  for (let i = 0; i < 4; i += 1) {
    const [half, out] = i % 2 === 0 ? [hx, hz] : [hz, hx];
    b.at(0, 0, 0, (i * Math.PI) / 2, () => {
      b.panel(0, y - 0.05, out + 0.02, half * 2, 0.32, GUTTER);
    });
  }
}

/** A roof that falls to all four sides, over a house of so many metres by so many. */
export function hipRoof(
  b: PlaceBuilder,
  y: number,
  wide: number,
  deep: number,
  rise: number,
  over = 1,
  tileM = 4,
  paint = TILES,
): void {
  const [hx, hz] = [wide / 2 + over, deep / 2 + over];
  const run = Math.min(hx, hz);
  for (let i = 0; i < 4; i += 1) {
    const [half, out] = i % 2 === 0 ? [hx, hz] : [hz, hx];
    slope(b, y, (i * Math.PI) / 2, half, out, { half: half - run, out: out - run }, rise, tileM, paint); // prettier-ignore
  }
  eaves(b, y, hx, hz);
}

/** A roof whose ridge runs along z, and the two three-cornered walls under its ends. */
export function gableRoof(
  b: PlaceBuilder,
  y: number,
  wide: number,
  deep: number,
  rise: number,
  over: number,
  tileM: number,
  paint: Paint,
  wall: Paint | null,
): void {
  const [hx, hz] = [wide / 2 + over, deep / 2 + over];
  for (const yaw of [Math.PI / 2, -Math.PI / 2])
    slope(b, y, yaw, hz, hx, { half: hz, out: 0 }, rise, tileM, paint);
  eaves(b, y, hx, hz);
  if (wall === null) return;
  for (const s of [1, -1]) {
    b.at(0, 0, 0, s > 0 ? 0 : Math.PI, () => {
      b.triangle([-hx, y, deep / 2], [hx, y, deep / 2], [0, y + rise, deep / 2], wall);
    });
  }
}

/** A piece of wall at night, facing +z: the wall as it is by day, and the glass in it shining. */
export function litPanel(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  wide: number,
  high: number,
  [day, lit]: readonly [Paint, Paint],
): void {
  const [u0, v0, u1, v1] = lit.uv ?? [0, 0, 1, 1];
  const panes = LIT_PANES.filter(
    ([a, c, d, e]) => a >= u0 - 0.002 && d <= u1 + 0.002 && c >= v0 - 0.002 && e <= v1 + 0.002,
  );
  if (panes.length > 0) b.panel(x, y, z, wide, high, day);
  b.shining(() => {
    if (panes.length === 0) b.panel(x, y, z, wide, high, lit);
    for (const uv of panes) {
      const [left, right] = [(uv[0] - u0) / (u1 - u0), (uv[2] - u0) / (u1 - u0)];
      const [low, top] = [(uv[1] - v0) / (v1 - v0), (uv[3] - v0) / (v1 - v0)];
      const mid = x + ((left + right) / 2 - 0.5) * wide;
      b.panel(mid, y + low * high, z + 0.04, (right - left) * wide, (top - low) * high, { uv });
    }
  });
}

/** A wall of so many metres facing +z at its middle, in bays, some of which have a light on. */
export function bays(
  b: PlaceBuilder,
  y: number,
  z: number,
  [from, to]: Spot2,
  high: number,
  bayM: number,
  [day, lit]: readonly [Paint, Paint],
  isLit: (i: number) => boolean,
): void {
  const count = Math.max(1, Math.round((to - from) / bayM));
  const each = (to - from) / count;
  for (let i = 0; i < count; i += 1) {
    const x = from + (i + 0.5) * each;
    if (isLit(i)) litPanel(b, x, y, z, each, high, [day, lit]);
    else b.panel(x, y, z, each, high, day);
  }
}

/** Four walls and a flat top, papered with a picture of so many metres a side. */
export function block(
  b: PlaceBuilder,
  y: number,
  wide: number,
  high: number,
  deep: number,
  tileM: number,
  wall: Paint,
  top: Paint | null = null,
): void {
  for (let i = 0; i < 4; i += 1) {
    const [half, out] = i % 2 === 0 ? [wide / 2, deep / 2] : [deep / 2, wide / 2];
    b.at(0, y, 0, (i * Math.PI) / 2, () => {
      patch(b, [[-half, 0, out], [half, 0, out], [half, high, out], [-half, high, out]], (half * 2) / tileM, high / tileM, wall); // prettier-ignore
    });
  }
  if (top === null) return;
  const [x, z, up] = [wide / 2, deep / 2, y + high];
  b.quad([-x, up, z], [x, up, z], [x, up, -z], [-x, up, -z], top);
}

/** A tall date palm of the Canaries: a scarred trunk and a full round head. */
export function palm(b: PlaceBuilder, x: number, y: number, z: number, high: number): void {
  const trunk: Paint = { hex: 0x7a6248 };
  b.tin(x, y - 0.6, z, 0.8, 0.56, 1.4, trunk, { sides: 7, top: null });
  b.tin(x, y + 0.8, z, 0.56, 0.52, high - 0.8, trunk, { sides: 7, top: null });
  ball(b, x, y + high, z, [0.95, 0.9, 0.95], { hex: 0x8a6a35 }, 7, 4);
  const greens = [0x4f7038, 0x5f8142, 0x43622f] as const;
  for (let i = 0; i < 26; i += 1) {
    const ring = i % 3;
    const turn = i * 2.399 + x;
    const [up, reach, drop] = [[2.7, 2.8, 1.7], [1.5, 4.3, -0.1], [0.3, 3.9, -2.3]][ring] ?? [1, 3, 0]; // prettier-ignore
    b.at(x, y + high + 0.4, z, turn, () => {
      const paint: Paint = { hex: greens[i % 3] ?? greens[0] };
      const mid: Point = [0, up ?? 0, (reach ?? 3) * 0.55];
      const tip: Point = [0, drop ?? 0, reach ?? 3];
      // A frond is folded along its rib, which is what keeps it from being a flat leaf.
      for (const s of [-1, 1]) {
        const out: Point = [s * 0.7, mid[1] - 0.36, mid[2] + 0.1];
        b.triangle([0, 0.1, 0.2], s < 0 ? mid : out, s < 0 ? out : mid, paint);
        b.triangle(mid, s < 0 ? tip : out, s < 0 ? out : tip, paint);
        b.triangle([0, 0.1, 0.2], s < 0 ? out : mid, s < 0 ? mid : out, paint);
        b.triangle(mid, s < 0 ? out : tip, s < 0 ? tip : out, paint);
      }
    });
  }
}

/** A cypress bent by the wind off the ocean: flat clouds of dark green on leaning limbs. */
export function cypress(b: PlaceBuilder, x: number, y: number, z: number, high: number): void {
  const bark: Paint = { hex: 0x5d5046 };
  b.at(x, y, z, 0.6 + Math.sin(x * 3.1) * 0.5, () => {
    const lean = high * 0.22;
    strut(b, [0, -0.5, 0], [lean * 0.4, high * 0.55, 0], high * 0.055, bark);
    strut(b, [lean * 0.3, high * 0.42, 0], [lean * 1.9, high * 0.74, high * 0.1], high * 0.03, bark, 3); // prettier-ignore
    const clouds = [
      [0.5, 0.86, 0, 0.3],
      [1.9, 0.76, 0.12, 0.25],
      [-0.5, 0.68, -0.14, 0.24],
      [1, 0.62, -0.2, 0.2],
    ] as const;
    clouds.forEach(([cx, cy, cz, r], i) => {
      ball(b, cx * lean, cy * high, cz * high, [r * high, r * high * 0.42, r * high * 0.86], { hex: i % 2 === 0 ? 0x3c5636 : 0x476342 }, 7, 4); // prettier-ignore
    });
  });
}

/** The white ball on a tall post that lights the piers of the cove. */
export function globeLamp(b: PlaceBuilder, x: number, z: number, y = 0, high = 4.6): void {
  b.tin(x, y, z, 0.24, 0.16, 0.5, CONCRETE, { sides: 6 });
  b.tin(x, y + 0.5, z, 0.09, 0.06, high - 0.9, CONCRETE, { sides: 5, top: null });
  b.shining(() => {
    ball(b, x, y + high - 0.1, z, [0.34, 0.34, 0.34], { hex: 0xfff4d8 }, 7, 5);
  });
}

/** A tall lamp over a road or a lot, its arm towards +z. */
export function roadLamp(b: PlaceBuilder, x: number, z: number, yaw: number, y = 0): void {
  b.at(x, y, z, yaw, () => {
    b.tin(0, 0, 0, 0.14, 0.07, 7.6, { hex: 0x8d9394 }, { sides: 5, top: null });
    strut(b, [0, 7.5, 0], [0, 8, 1.9], 0.09, { hex: 0x8d9394 }, 3);
    b.box(0, 7.9, 2.1, 0.32, 0.14, 0.8, { hex: 0x8d9394 });
    b.shining(() => {
      b.quad([-0.13, 7.88, 1.8], [0.13, 7.88, 1.8], [0.13, 7.88, 2.45], [-0.13, 7.88, 2.45], WARM);
    });
  });
}

/** Bulbs on a wire that hangs between two hooks. */
export function stringLights(b: PlaceBuilder, from: Point, to: Point, sag: number): void {
  const long = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const count = Math.max(4, Math.round(long / 1.5));
  const at = (t: number): Point => [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t),
    from[2] + (to[2] - from[2]) * t,
  ];
  for (let i = 0; i < 6; i += 1) slat(b, at(i / 6), at((i + 1) / 6), 0.03, DARK);
  b.shining(() => {
    for (let i = 1; i < count; i += 1) {
      const [x, y, z] = at(i / count);
      b.tin(x, y - 0.2, z, 0.05, 0.09, 0.17, WARM, { sides: 4 });
    }
  });
}

/** A table with its two benches, as they stand in every park. */
export function picnicTable(b: PlaceBuilder, x: number, z: number, yaw: number, y = 0): void {
  const wood: Paint = { hex: 0x9a6b45 };
  b.at(x, y, z, yaw, () => {
    b.box(0, 0.7, 0, 1.9, 0.07, 0.8, wood);
    for (const s of [-1, 1]) {
      b.box(0, 0.42, s * 0.72, 1.9, 0.06, 0.28, wood);
      strut(b, [s * 0.7, 0, -0.75], [s * 0.7, 0.7, 0.2], 0.09, wood, 3);
      strut(b, [s * 0.7, 0, 0.75], [s * 0.7, 0.7, -0.2], 0.09, wood, 3);
    }
  });
}

const RUBBER: Paint = Object.freeze({ hex: 0x1d1f21 });
/** A wheel on its side of a car: a dark disc with a lighter one on it. */
function wheel(b: PlaceBuilder, x: number, z: number, r: number): void {
  const s = Math.sign(x);
  const ring = (radius: number, out: number, paint: Paint): void => {
    for (let i = 0; i < 6; i += 1) {
      const [p, q] = [(i / 6) * Math.PI * 2, ((i + 1) / 6) * Math.PI * 2];
      const on = (a: number): Point => [x + out * s, r + Math.sin(a) * radius, z + Math.cos(a) * radius]; // prettier-ignore
      if (s > 0) b.triangle([x + out * s, r, z], on(q), on(p), paint);
      else b.triangle([x + out * s, r, z], on(p), on(q), paint);
    }
  };
  ring(r, 0.02, RUBBER);
  ring(r * 0.55, 0.04, { hex: 0xb9bec0 });
}

/** Somebody's car, left standing with its nose towards +z. */
export function parkedCar(
  b: PlaceBuilder,
  x: number,
  z: number,
  yaw: number,
  hex: number,
  isTall: boolean,
  y = 0,
): void {
  b.at(x, y, z, yaw, () => {
    const [hw, long, waist, high] = isTall ? [0.95, 2.35, 1.02, 1.72] : [0.9, 2.3, 0.86, 1.42];
    const body: Paint = { hex };
    const ring = (w: number, near: number, far: number, up: number): readonly Point[] => [
      [-w, up, far],
      [w, up, far],
      [w, up, near],
      [-w, up, near],
    ];
    const belt = (low: readonly Point[], up: readonly Point[], paint: Paint): void => {
      for (let i = 0; i < 4; i += 1) {
        const [p, q, r, s] = [low[i], low[(i + 1) % 4], up[(i + 1) % 4], up[i]];
        if (p && q && r && s) b.quad(p, q, r, s, paint);
      }
    };
    const lid = ([p, q, r, s]: readonly Point[], paint: Paint): void => {
      if (p && q && r && s) b.quad(p, q, r, s, paint);
    };
    const foot = ring(hw * 0.96, -long, long, 0.24);
    const side = ring(hw, -long, long * 0.99, waist);
    belt(foot, side, body);
    lid(side, body);
    const roof = ring(hw * 0.78, isTall ? -long * 0.84 : -long * 0.55, long * 0.16, high);
    belt(ring(hw * 0.94, isTall ? -long * 0.95 : -long * 0.82, long * 0.44, waist), roof, GLASS);
    lid(roof, body);
    for (const s of [-1, 1])
      for (const at of [-long * 0.62, long * 0.62]) wheel(b, s * hw, at, 0.33);
    for (const s of [-1, 1]) {
      b.panel(s * hw * 0.68, 0.56, long + 0.02, 0.36, 0.17, { hex: 0xf5f1e2 });
      b.at(0, 0, 0, Math.PI, () => {
        b.panel(s * hw * 0.72, 0.6, long + 0.02, 0.3, 0.16, { hex: 0xa62a22 });
      });
    }
  });
}

/** A truck that sells food out of its +z side, with a shelf, a flap, a menu and a warm window. */
export function foodTruck(b: PlaceBuilder, x: number, z: number, yaw: number, kind: number): void {
  const hexes = [0xe4574a, 0x2f8f86, 0xf0b53a, 0x4a5fa8] as const;
  const paint: Paint = { hex: hexes[kind % 4] ?? hexes[0] };
  const side = TRUCKS[kind % TRUCKS.length] ?? ART.stucco;
  b.at(x, 0, z, yaw, () => {
    b.box(-0.5, 0.55, 0, 5.4, 2.6, 2.2, paint);
    b.shining(() => {
      b.panel(-0.5, 0.56, 1.13, 5.4, 2.58, { uv: side });
    });
    // The nose, with a windscreen that leans back.
    const [n, f, w] = [2.2, 3.5, 1.02];
    b.quad([n, 0.55, w], [f, 0.55, w], [f, 1.4, w], [n, 2.5, w], paint);
    b.quad([f, 0.55, -w], [n, 0.55, -w], [n, 2.5, -w], [f, 1.4, -w], paint);
    b.quad([f, 0.55, w], [f, 0.55, -w], [f, 1.4, -w], [f, 1.4, w], paint);
    b.quad([f, 1.4, w], [f, 1.4, -w], [n, 2.5, -w], [n, 2.5, w], GLASS);
    b.box(-0.9, 1.5, 1.32, 3.2, 0.07, 0.42, { hex: 0xd7d2c4 });
    const flap: Paint = { hex: 0xf2f0e6 };
    b.quad([-2.5, 3.0, 2.1], [0.7, 3.0, 2.1], [0.7, 2.75, 1.12], [-2.5, 2.75, 1.12], flap);
    b.quad([-2.5, 2.75, 1.12], [0.7, 2.75, 1.12], [0.7, 3.0, 2.1], [-2.5, 3.0, 2.1], flap);
    b.box(-1.4, 3.15, -0.3, 0.8, 0.4, 0.8, { hex: 0xc3c7c6 });
    b.at(0, 0, 0, Math.PI / 2, () => {
      for (const s of [-1.08, 1.08]) for (const at of [-2.2, 2.4]) wheel(b, s, at, 0.42);
    });
  });
}

/** A board with words on it and a frame behind, facing +z. */
export function board(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  wide: number,
  high: number,
  uv: Uv,
  isLit = false,
): void {
  b.box(x, y - 0.06, z - 0.05, wide + 0.12, high + 0.12, 0.08, IRON);
  const face = (): void => {
    b.panel(x, y, z + 0.01, wide, high, { uv });
  };
  if (isLit) b.shining(face);
  else face();
}

/** A low rail of one pipe on short posts, with a red cap here and there, along the quay. */
export function quayRail(b: PlaceBuilder, [x0, z0]: Spot2, [x1, z1]: Spot2, y = 0): void {
  const rust: Paint = { hex: 0x8a5a44 };
  const long = Math.hypot(x1 - x0, z1 - z0);
  const posts = Math.max(1, Math.round(long / 4));
  for (let i = 0; i <= posts; i += 1) {
    const t = i / posts;
    const [x, z] = [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
    b.tin(x, y, z, 0.09, 0.08, 0.95, rust, { sides: 4, top: i % 3 === 0 ? MAROON : rust });
  }
  for (const up of [0.5, 0.88]) strut(b, [x0, y + up, z0], [x1, y + up, z1], 0.07, rust, 3);
}

/** The line between two places to park, and so on along a row. */
export function parkingRow(
  b: PlaceBuilder,
  x: number,
  z: number,
  yaw: number,
  count: number,
  y: number,
  rise: (x: number, z: number) => number,
): void {
  b.at(x, y, z, yaw, () => {
    const [s, c] = [Math.sin(yaw) * 2.5, Math.cos(yaw) * 2.5];
    for (let i = 0; i <= count; i += 1) {
      const at = (i - count / 2) * 2.7;
      const [mx, mz] = [x + at * Math.cos(yaw), z - at * Math.sin(yaw)];
      const [f, r] = [rise(mx + s, mz + c), rise(mx - s, mz - c)];
      b.quad([at - 0.06, f, 2.5], [at + 0.06, f, 2.5], [at + 0.06, r, -2.5], [at - 0.06, r, -2.5], LINE); // prettier-ignore
    }
  });
}

/** A flag pole; the flag itself moves, and is hung on it by whoever builds the yard. */
export function pole(b: PlaceBuilder, x: number, y: number, z: number, high: number): void {
  b.tin(x, y, z, 0.12, 0.05, high, WHITE, { sides: 5, top: null });
  ball(b, x, y + high, z, [0.13, 0.13, 0.13], { hex: 0xd8b04a }, 5, 3);
}

/** Heights along a line of corners: how far up somebody is who stands on it, or `null` beside it. */
export function onRun(
  run: readonly (readonly [x: number, y: number, z: number])[],
  half: number,
  x: number,
  z: number,
): number | null {
  for (let i = 0; i + 1 < run.length; i += 1) {
    const [p, q] = [run[i], run[i + 1]];
    if (p === undefined || q === undefined) continue;
    const [dx, dz] = [q[0] - p[0], q[2] - p[2]];
    const long = Math.hypot(dx, dz) || 1;
    const along = ((x - p[0]) * dx + (z - p[2]) * dz) / long;
    const off = ((x - p[0]) * dz - (z - p[2]) * dx) / long;
    if (along < -half * 0.6 || along > long + half * 0.6 || Math.abs(off) > half) continue;
    return p[1] + (q[1] - p[1]) * Math.min(1, Math.max(0, along / long));
  }
  return null;
}
