/** What the squares are built with: bronze people, water, courts, tables, all of it on the ground. */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { paint, round } from '../park/parts.js';
import { ball, facingOut, lathe, outlined, strut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import type { Spot2 } from './squares-plan.js';

export type Ground = (x: number, z: number) => number;

/** What a part of the squares is built with. */
export interface Site {
  readonly b: PlaceBuilder;
  readonly ground: Ground;
  readonly solids: Blocker[];
  readonly roll: () => number;
}

export const GRANITE = paint(0xcfcac0);
export const DARK_GRANITE = paint(0x8f8b84);
export const CONCRETE = paint(0xbdb8ac);
export const BRONZE = paint(0x4d5a49);
export const GREEN_BRONZE = paint(0x6f9a86);
export const STEEL = paint(0xaeb4b6);
export const LINE = paint(0xf2efe6);
export const POOL = paint(0x4f8f9c);
export const FOAM = paint(0xe6f2f2);
export const GLASS = paint(0x8fb4bf);
export const WOOD = paint(0x9a6b42);
export const TIN_RED = paint(0xc23b2c);

/** The lowest and the highest ground under something of that size. */
export function under(
  ground: Ground,
  x: number,
  z: number,
  radiusM: number,
): readonly [number, number] {
  const all = [ground(x, z)];
  round(8, radiusM, (dx, dz) => all.push(ground(x + dx, z + dz)));
  return [Math.min(...all), Math.max(...all)];
}

/** Something round that nobody walks through. */
export function pillar(site: Site, [x, z]: Spot2, radiusM: number, highM: number): void {
  const ring: Spot2[] = [];
  round(8, radiusM, (dx, dz) => ring.push([x + dx, z + dz]));
  site.solids.push(outlined(facingOut(ring), site.ground(x, z) + highM));
}

/** Something with four corners, turned. */
export function slab(
  site: Site,
  at: Spot2,
  yaw: number,
  w: number,
  d: number,
  highM: number,
): void {
  const ring = [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ].map(([x = 0, z = 0]) => turned(at, yaw, x, z));
  site.solids.push(outlined(facingOut(ring), site.ground(at[0], at[1]) + highM));
}

/** A point of a plan that lies turned round `at`, as `PlaceBuilder.at` turns it. */
export const turned = ([x, z]: Spot2, yaw: number, along: number, out: number): Spot2 => [
  x + along * Math.cos(yaw) + out * Math.sin(yaw),
  z - along * Math.sin(yaw) + out * Math.cos(yaw),
];

/** A sheet that follows the ground, a little over it. */
export function cloth(
  { b, ground }: Site,
  at: Spot2,
  yaw: number,
  [x0, z0, x1, z1]: readonly [number, number, number, number],
  wears: Paint,
  liftM = 0.04,
  everyM = 4,
): void {
  const [across, down] = [x1 - x0, z1 - z0].map((m) => Math.max(1, Math.ceil(m / everyM)));
  const point = (i: number, k: number): Point => {
    const [x, z] = turned(at, yaw, x0 + ((x1 - x0) * i) / across!, z0 + ((z1 - z0) * k) / down!);
    return [x, ground(x, z) + liftM, z];
  };
  for (let i = 0; i < across!; i += 1)
    for (let k = 0; k < down!; k += 1)
      b.quad(point(i, k + 1), point(i + 1, k + 1), point(i + 1, k), point(i, k), wears);
}

type Plot = readonly [x0: number, z0: number, x1: number, z1: number];

/**
 * The painted ground of a court. Of the colours the last one that covers a spot is seen. They all
 * lie in one sheet, cut along every edge of any of them: sheets over one another, each cut its own
 * way, would come through each other wherever the ground bends.
 */
export function court(
  { b, ground }: Site,
  at: Spot2,
  yaw: number,
  colours: readonly (readonly [Plot, Paint])[],
  liftM: number,
  everyM = 1.6,
): void {
  const cuts = (low: 0 | 1): readonly number[] => {
    const edges = colours.flatMap(([plot]) => [plot[low], plot[low + 2]!]);
    const sorted = [...new Set(edges)].sort((m, n) => m - n);
    return sorted.flatMap((from, i) => {
      const to = sorted[i + 1] ?? from;
      const steps = Math.max(1, Math.ceil((to - from) / everyM));
      return Array.from({ length: steps }, (_, step) => from + ((to - from) * step) / steps);
    });
  };
  const [xs, zs] = [cuts(0), cuts(1)];
  const point = (along: number, out: number): Point => {
    const [x, z] = turned(at, yaw, along, out);
    return [x, ground(x, z) + liftM, z];
  };
  for (const [i, x] of xs.slice(0, -1).entries())
    for (const [k, z] of zs.slice(0, -1).entries()) {
      const [xx, zz] = [xs[i + 1]!, zs[k + 1]!];
      const [mx, mz] = [(x + xx) / 2, (z + zz) / 2];
      let wears: Paint | null = null;
      for (const [[x0, z0, x1, z1], colour] of colours)
        if (mx > x0 && mx < x1 && mz > z0 && mz < z1) wears = colour;
      if (wears === null) continue;
      b.quad(point(x, zz), point(xx, zz), point(xx, z), point(x, z), wears);
    }
}

/** Steeper than any lawn or square is, as a rise over a run. */
const STEEPEST = 0.6;

/** The same for a shape of any corners, cut into squares no wider than `everyM`. */
export function carpet(
  { b, ground }: Site,
  isIn: (x: number, z: number) => boolean,
  [x0, z0, x1, z1]: readonly [number, number, number, number],
  wears: (x: number, z: number) => Paint,
  liftM: number,
  everyM: number,
): void {
  for (let x = x0; x < x1; x += everyM)
    for (let z = z0; z < z1; z += everyM) {
      if (!isIn(x + everyM / 2, z + everyM / 2)) continue;
      const point = (px: number, pz: number): Point => [px, ground(px, pz) + liftM, pz];
      const [xx, zz] = [x + everyM, z + everyM];
      const corners = [point(x, zz), point(xx, zz), point(xx, z), point(x, z)] as const;
      // One of them on a roof would have the paving climb the wall.
      const highs = corners.map(([, y]) => y);
      if (Math.max(...highs) - Math.min(...highs) > everyM * STEEPEST) continue;
      b.quad(...corners, wears(x, z));
    }
}

/** A disc on level ground. */
export function disc(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  wears: Paint,
  sides = 16,
): void {
  round(sides, r, (dx, dz, turn) => {
    const next = turn + (Math.PI * 2) / sides;
    b.triangle(
      [x, y, z],
      [x + dx, y, z + dz],
      [x + Math.sin(next) * r, y, z + Math.cos(next) * r],
      wears,
    );
  });
}

/** A square plinth of steps, its foot in the ground. Gives back how high its top is. */
export function plinth(
  site: Site,
  at: Spot2,
  yaw: number,
  steps: readonly (readonly [wideM: number, highM: number])[],
  wears: Paint,
): number {
  const { b, ground } = site;
  const widest = Math.max(...steps.map(([wide]) => wide));
  const [low, high] = under(ground, at[0], at[1], widest * 0.7);
  let y = high;
  steps.forEach(([wide, tall], i) => {
    const sunk = i === 0 ? high - low + 0.2 : 0;
    b.at(at[0], y - sunk, at[1], yaw, () => {
      b.box(0, 0, 0, wide, tall + sunk, wide, wears);
    });
    y += tall;
  });
  slab(site, at, yaw, widest, widest, y - ground(at[0], at[1]));
  return y;
}

export interface Pose {
  /** Where the hands are, seen from the front of whoever it is, as shares of the height. */
  readonly left: Point;
  readonly right: Point;
  /** A robe to the ground, or trousers and a coat. */
  readonly robed: boolean;
}

export const AT_REST: Pose = Object.freeze<Pose>({
  left: [0.17, 0.46, 0.04],
  right: [-0.17, 0.46, 0.04],
  robed: false,
});

/** Somebody of bronze, `tall` metres, with their feet at the point given, facing +z. */
export function bronze(
  b: PlaceBuilder,
  [x, y, z]: Point,
  yaw: number,
  tall: number,
  pose: Pose,
  wears: Paint = BRONZE,
): void {
  const m = tall;
  b.at(x, y, z, yaw, () => {
    if (pose.robed)
      lathe(b, 0, 0, 0, [[0.17 * m, 0], [0.13 * m, 0.2 * m], [0.105 * m, 0.45 * m], [0.085 * m, 0.6 * m]], wears, 8); // prettier-ignore
    else {
      for (const side of [-1, 1])
        strut(b, [side * 0.06 * m, 0, side * 0.02 * m], [side * 0.05 * m, 0.5 * m, 0], 0.095 * m, wears);
      lathe(b, 0, 0.4 * m, 0, [[0.13 * m, 0], [0.1 * m, 0.16 * m], [0.09 * m, 0.2 * m]], wears, 7);
    }
    lathe(b, 0, 0.58 * m, 0, [[0.085 * m, 0], [0.12 * m, 0.14 * m], [0.115 * m, 0.22 * m], [0.035 * m, 0.27 * m]], wears, 8); // prettier-ignore
    strut(b, [0, 0.83 * m, 0], [0, 0.9 * m, 0.01 * m], 0.06 * m, wears);
    ball(b, 0, 0.935 * m, 0.01 * m, [0.052 * m, 0.068 * m, 0.06 * m], wears, 7, 5);
    for (const [side, hand] of [[1, pose.left], [-1, pose.right]] as const) {
      const shoulder: Point = [side * 0.115 * m, 0.78 * m, 0];
      const to: Point = [hand[0] * m, hand[1] * m, hand[2] * m];
      const elbow: Point = [
        (shoulder[0] + to[0]) / 2 + side * 0.03 * m,
        (shoulder[1] + to[1]) / 2 - 0.02 * m,
        (shoulder[2] + to[2]) / 2 - 0.02 * m,
      ];
      strut(b, shoulder, elbow, 0.055 * m, wears);
      strut(b, elbow, to, 0.045 * m, wears);
      ball(b, to[0], to[1], to[2], [0.026 * m, 0.03 * m, 0.026 * m], wears, 5, 3);
    }
  }); // prettier-ignore
}

/** A bowl of water with a rim. `y` is where it stands. */
export function basin(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  rimM: number,
  wears: Paint,
  sides = 16,
): void {
  lathe(
    b,
    x,
    y,
    z,
    [
      [r, -0.6],
      [r, rimM],
      [r - 0.35, rimM],
    ],
    wears,
    sides,
  );
  lathe(
    b,
    x,
    y,
    z,
    [
      [r - 0.35, rimM - 0.2],
      [r - 0.35, rimM],
    ],
    wears,
    sides,
    true,
  );
  disc(b, x, y + rimM - 0.14, z, r - 0.34, POOL, sides);
}

/** Water that is thrown up from a point and falls to another. */
export function jet(b: PlaceBuilder, from: Point, to: Point, highM: number, thick = 0.06): void {
  const steps = 5;
  const at = (i: number): Point => {
    const t = i / steps;
    const up = from[1] + (to[1] - from[1]) * t + highM * 4 * t * (1 - t);
    return [from[0] + (to[0] - from[0]) * t, up, from[2] + (to[2] - from[2]) * t];
  };
  for (let i = 0; i < steps; i += 1) strut(b, at(i), at(i + 1), thick, FOAM, 3);
}

/** A round table with its chairs, under a parasol. */
export function cafeTable(
  { b, ground }: Site,
  [x, z]: Spot2,
  yaw: number,
  shade: Paint | null,
): void {
  b.at(x, ground(x, z), z, yaw, () => {
    b.tin(0, 0, 0, 0.05, 0.05, 0.72, STEEL, { sides: 5, top: null });
    b.tin(0, 0.72, 0, 0.42, 0.42, 0.04, LINE, { sides: 8 });
    for (const side of [-1, 1]) {
      b.box(side * 0.85, 0.42, 0, 0.4, 0.05, 0.4, STEEL);
      b.box(side * 1.03, 0.45, 0, 0.05, 0.42, 0.4, STEEL);
      for (const leg of [-0.15, 0.15]) b.box(side * 0.85, 0, leg, 0.34, 0.42, 0.04, STEEL);
    }
    if (shade === null) return;
    b.tin(0, 0.76, 0, 0.03, 0.03, 1.6, LINE, { sides: 4, top: null });
    lathe(b, 0, 2.2, 0, [[1.5, 0], [0.06, 0.62]], shade, 8);
    lathe(b, 0, 2.2, 0, [[1.5, 0], [0.06, 0.6]], shade, 8, true);
  }); // prettier-ignore
}

/** A table of planks with a bench on either side. */
export function picnic(site: Site, at: Spot2, yaw: number, wears: Paint = WOOD): void {
  const { b, ground } = site;
  b.at(at[0], ground(at[0], at[1]), at[1], yaw, () => {
    b.box(0, 0.72, 0, 1.9, 0.06, 0.8, wears);
    for (const side of [-1, 1]) {
      b.box(0, 0.43, side * 0.78, 1.9, 0.05, 0.28, wears);
      b.box(side * 0.7, 0, 0, 0.09, 0.72, 0.6, STEEL);
      b.box(side * 0.7, 0.33, 0, 0.07, 0.08, 1.7, STEEL);
    }
  });
  slab(site, at, yaw, 1.9, 1.7, 0.75);
}

/** A pole with a flag that hangs in a light wind. */
export function flagPole(
  site: Site,
  [x, z]: Spot2,
  highM: number,
  stripes: readonly Paint[],
): void {
  const { b, ground } = site;
  const y = ground(x, z);
  b.tin(x, y - 0.2, z, 0.45, 0.4, 0.55, GRANITE, { sides: 8 });
  b.tin(x, y, z, 0.1, 0.05, highM, LINE, { sides: 6, top: null });
  ball(b, x, y + highM + 0.08, z, [0.12, 0.12, 0.12], paint(0xd9a93c), 6, 4);
  const [long, tall] = [3, 1.7];
  const wave = (t: number): number => Math.sin(t * 5) * 0.22 * t;
  stripes.forEach((stripe, i) => {
    const [top, low] = [i, i + 1].map((n) => y + highM - 0.2 - (tall * n) / stripes.length);
    for (let k = 0; k < 3; k += 1) {
      const [s, t] = [k / 3, (k + 1) / 3];
      const p = (u: number, up: number): Point => [x + 0.08 + u * long, up - u * 0.35, z + wave(u)];
      b.quad(p(s, low!), p(t, low!), p(t, top!), p(s, top!), stripe);
      b.quad(p(t, low!), p(s, low!), p(s, top!), p(t, top!), stripe);
    }
  });
  pillar(site, [x, z], 0.45, highM);
}

/** A low wall that can be sat on, along a line, no higher over the ground than `highM`. */
export function seatWall(
  site: Site,
  points: readonly Spot2[],
  wears: Paint,
  highM = 0.45,
  thick = 0.45,
): void {
  const { b, ground, solids } = site;
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [a, c] = [points[i]!, points[i + 1]!];
    const long = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const yaw = Math.atan2(a[1] - c[1], c[0] - a[0]);
    const pieces = Math.max(1, Math.ceil(long / 4));
    for (let k = 0; k < pieces; k += 1) {
      const t = (k + 0.5) / pieces;
      const [x, z] = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
      const [low, high] = under(ground, x, z, long / pieces / 2);
      b.at(x, low - 0.1, z, yaw, () => {
        b.box(0, 0, 0, long / pieces + 0.02, high - low + highM + 0.1, thick, wears);
      });
    }
    const middle: Spot2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
    const ring =
      [[-long / 2, -thick / 2], [long / 2, -thick / 2], [long / 2, thick / 2], [-long / 2, thick / 2]] // prettier-ignore
        .map(([x = 0, z = 0]) => turned(middle, yaw, x, z));
    solids.push(outlined(facingOut(ring), Math.max(ground(...a), ground(...c)) + highM));
  }
}

/** Posts and two rails along a line, over any ground. */
export function fence(
  site: Site,
  points: readonly Spot2[],
  highM: number,
  wears: Paint,
  everyM = 2.4,
): void {
  const { b, ground, solids } = site;
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [a, c] = [points[i]!, points[i + 1]!];
    const long = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const pieces = Math.max(1, Math.round(long / everyM));
    const at = (k: number, up: number): Point => {
      const [x, z] = [a[0] + ((c[0] - a[0]) * k) / pieces, a[1] + ((c[1] - a[1]) * k) / pieces];
      return [x, ground(x, z) + up, z];
    };
    for (let k = 0; k < pieces; k += 1) {
      strut(b, at(k, -0.1), at(k, highM), 0.07, wears, 3);
      for (const up of [highM, highM * 0.5, 0.12])
        strut(b, at(k, up), at(k + 1, up), 0.045, wears, 3);
    }
    const yaw = Math.atan2(a[1] - c[1], c[0] - a[0]);
    const middle: Spot2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
    const ring = [[-long / 2, -0.1], [long / 2, -0.1], [long / 2, 0.1], [-long / 2, 0.1]] // prettier-ignore
      .map(([x = 0, z = 0]) => turned(middle, yaw, x, z));
    solids.push(outlined(facingOut(ring), Math.max(ground(...a), ground(...c)) + highM));
  }
}

/** A slide, a tower and swings on the soft ground that the model of the city has there, `w` metres along. */
export function playground(
  site: Site,
  at: Spot2,
  yaw: number,
  w: number,
  colours: readonly [Paint, Paint],
): void {
  const { b, ground } = site;
  const [main, other] = colours;
  const [tx, tz] = turned(at, yaw, -w * 0.22, 0);
  b.at(tx, ground(tx, tz), tz, yaw, () => {
    for (const x of [-0.9, 0.9]) for (const z of [-0.9, 0.9]) b.box(x, 0, z, 0.12, 2.9, 0.12, main);
    b.box(0, 1.35, 0, 2, 0.1, 2, WOOD);
    lathe(b, 0, 2.9, 0, [[1.7, 0], [0, 0.95]], other, 4, false, 0.125, 1.125);
    b.quad([0.95, 1.4, -0.35], [0.95, 1.4, 0.35], [3.4, 0.15, 0.35], [3.4, 0.15, -0.35], other);
    b.quad([0.95, 1.4, 0.35], [0.95, 1.4, -0.35], [3.4, 0.15, -0.35], [3.4, 0.15, 0.35], other);
    for (const z of [-0.38, 0.38]) strut(b, [0.95, 1.55, z], [3.4, 0.3, z], 0.12, main);
    for (const up of [0.35, 0.7, 1.05]) strut(b, [-1.25, up, -0.5], [-1.25, up, 0.5], 0.07, main, 3);
    for (const z of [-0.5, 0.5]) strut(b, [-1.4, 0, z], [-1, 1.4, z], 0.07, main, 3);
  }); // prettier-ignore
  slab(site, [tx, tz], yaw, 2, 2, 3);
  const swings = turned(at, yaw, w * 0.25, 0);
  b.at(swings[0], ground(...swings), swings[1], yaw, () => {
    for (const z of [-1.9, 1.9]) for (const x of [-0.9, 0.9]) strut(b, [x, 0, z], [0, 2.4, z], 0.09, main, 3); // prettier-ignore
    strut(b, [0, 2.4, -2], [0, 2.4, 2], 0.1, main, 3);
    for (const z of [-0.8, 0.8]) {
      b.box(0.15, 0.5, z, 0.2, 0.05, 0.48, other);
      for (const e of [-0.22, 0.22]) strut(b, [0.15, 0.52, z + e], [0, 2.4, z + e], 0.03, STEEL, 3);
    }
  });
}

/** A round or flat tube along a curve that lies in the plane of `x` and `y`: `half` is what it measures there and across. */
export function tube(
  b: PlaceBuilder,
  curve: readonly Spot2[],
  half: (t: number) => readonly [inPlane: number, across: number],
  wears: (side: number) => Paint,
  sides = 8,
): void {
  const rings = curve.map(([x, y], i): readonly Point[] => {
    const [ax, ay] = curve[Math.max(0, i - 1)] ?? [x, y];
    const [cx, cy] = curve[Math.min(curve.length - 1, i + 1)] ?? [x, y];
    const long = Math.hypot(cx - ax, cy - ay) || 1;
    const [nx, ny] = [-(cy - ay) / long, (cx - ax) / long];
    const [inPlane, across] = half(i / (curve.length - 1));
    return Array.from({ length: sides }, (_, k): Point => {
      const a = (k / sides) * Math.PI * 2;
      const [n, s] = [Math.cos(a) * inPlane, Math.sin(a) * across];
      return [x + nx * n, y + ny * n, s];
    });
  });
  for (let i = 0; i + 1 < rings.length; i += 1)
    for (let k = 0; k < sides; k += 1) {
      const next = (k + 1) % sides;
      b.quad(rings[i]![k]!, rings[i]![next]!, rings[i + 1]![next]!, rings[i + 1]![k]!, wears(k));
    }
}

/** A cage of thin bars round a body of rings, as a drawing on the computer has it. */
export function cage(
  b: PlaceBuilder,
  rings: readonly (readonly [x: number, y: number, z: number, wide: number, deep: number])[],
  sides: number,
  thick: number,
  wears: Paint,
): void {
  const point = (i: number, k: number): Point => {
    const [x, y, z, wide, deep] = rings[i]!;
    const a = (k / sides) * Math.PI * 2;
    return [x + Math.sin(a) * wide, y, z + Math.cos(a) * deep];
  };
  rings.forEach((_, i) => {
    for (let k = 0; k < sides; k += 1) {
      strut(b, point(i, k), point(i, k + 1), thick, wears, 3);
      if (i + 1 < rings.length) strut(b, point(i, k), point(i + 1, k), thick, wears, 3);
    }
  });
}
