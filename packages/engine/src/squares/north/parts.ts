/** What the northern places have in common: steps down a hill, hedges, and things that move. */

import type { Mesh } from 'three';

import { paint } from '../../park/parts.js';
import { PlaceBuilder, type Paint, type Point } from '../../places/place-builder.js';
import type { WorldHost } from '../../runtime/world-layer.js';
import type { Step } from '../../sights/scene.js';
import { ball, facingOut, meshOf, outlined, strut } from '../../sights/shapes.js';
import { turned, type Ground, type Site } from '../kit.js';
import type { SquareLife } from '../near-squares.js';
import type { Spot2 } from '../squares-plan.js';

export const HEDGE = paint(0x3f6b39);
export const LEAF = paint(0x5b8a45);
export const BRICK = paint(0xa9553f);
export const DARK_BRICK = paint(0x8f4534);

/** What a place does, of which most do only a part. */
export function livesOn(parts: Partial<SquareLife>): SquareLife {
  return {
    above: { solids: [], fromY: Infinity },
    inSeat: false,
    landAt: () => null,
    step: () => undefined,
    offer: () => null,
    leave: () => undefined,
    ...parts,
  };
}

export const isBy = (now: Readonly<Step>, [x, z]: Spot2, withinM: number): boolean =>
  now.onFoot && Math.hypot(now.x - x, now.z - z) < withinM;

export interface Prop {
  readonly name: string;
  readonly at: Point;
  readonly yaw?: number;
  /** It is all over the place, and never where it was built. */
  readonly roams?: boolean;
  build(b: PlaceBuilder): void;
}

/**
 * Things with a mesh of their own, for they move. They are made when the place is first stepped
 * and not while it is put up: a job that is given up half way would leave them behind.
 */
export function props(
  host: WorldHost,
  note: string,
  all: readonly Prop[],
): { up(): readonly Mesh[]; down(): void } {
  let meshes: Mesh[] | null = null;
  return {
    up(): readonly Mesh[] {
      meshes ??= all.map(({ name, at: [x, y, z], yaw = 0, roams = false, build }) => {
        const b = new PlaceBuilder();
        build(b);
        const mesh = meshOf(host, name, b.build(), { x, y, z });
        mesh.rotation.set(0, yaw, 0, 'YXZ');
        mesh.castShadow = !roams;
        mesh.receiveShadow = true;
        mesh.frustumCulled = !roams;
        return host.budget.addMergedStatic(name, mesh, note);
      });
      return meshes;
    },
    down(): void {
      for (const mesh of meshes ?? []) {
        host.budget.remove(mesh.name);
        mesh.geometry.dispose();
      }
      meshes = null;
    },
  };
}

/** A point every so many metres of a line, and which way the line goes there. */
export function along(
  points: readonly Spot2[],
  everyM: number,
  each: (x: number, z: number, yaw: number, i: number) => void,
): void {
  let count = 0;
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [[ax, az], [bx, bz]] = [points[i]!, points[i + 1]!];
    const long = Math.hypot(bx - ax, bz - az);
    const pieces = Math.max(1, Math.round(long / everyM));
    for (let k = 0; k < pieces; k += 1) {
      const t = (k + 0.5) / pieces;
      each(ax + (bx - ax) * t, az + (bz - az) * t, Math.atan2(bx - ax, bz - az), count);
      count += 1;
    }
  }
}

export const lengthOf = (points: readonly Spot2[]): number =>
  points.reduce((sum, [x, z], i) => {
    const [px, pz] = points[Math.max(0, i - 1)]!;
    return sum + Math.hypot(x - px, z - pz);
  }, 0);

/** Treads down a slope. The hill itself is what is walked on, so none is far from it. */
export function treads(
  { b, ground }: Site,
  points: readonly Spot2[],
  wideM: number,
  everyM: number,
  wears: readonly Paint[],
): void {
  along(points, everyM, (x, z, yaw, i) => {
    b.at(x, ground(x, z) - 0.36, z, yaw, () => {
      b.box(0, 0, 0, wideM, 0.42, everyM * 1.04, wears[i % wears.length]!);
    });
  });
}

/** A rail on posts, on one side of a line: `off` metres to its left where it is above nought. */
export function handrail(
  { b, ground }: Site,
  points: readonly Spot2[],
  off: number,
  wears: Paint,
  highM = 0.95,
  everyM = 2.6,
  thick = 0.07,
): void {
  const feet: Point[] = [];
  const put = (x: number, z: number, yaw: number): void => {
    const [px, pz] = turned([x, z], yaw, off, 0);
    feet.push([px, ground(px, pz), pz]);
  };
  along(points, everyM, put);
  feet.forEach(([x, y, z], i) => {
    strut(b, [x, y - 0.1, z], [x, y + highM, z], thick, wears, 3);
    const next = feet[i + 1];
    if (next === undefined) return;
    for (const up of [highM, highM * 0.52])
      strut(b, [x, y + up, z], [next[0], next[1] + up, next[2]], thick, wears, 3);
  });
}

/** A clipped hedge along a line. It cannot be walked through. */
export function hedge(
  site: Site,
  points: readonly Spot2[],
  wideM: number,
  highM: number,
  wears: Paint = HEDGE,
): void {
  const { b, ground, solids } = site;
  along(points, 1.5, (x, z, yaw, i) => {
    const [px, pz] = [x + Math.sin(yaw) * 0.75, z + Math.cos(yaw) * 0.75];
    const [qx, qz] = [x - Math.sin(yaw) * 0.75, z - Math.cos(yaw) * 0.75];
    const low = Math.min(ground(px, pz), ground(qx, qz));
    b.at(x, low - 0.1, z, yaw, () => {
      const high = ground(x, z) - low + highM + 0.1 + (i % 3) * 0.02;
      b.box(0, 0, 0, wideM, high, 1.56, wears);
    });
  });
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [[ax, az], [bx, bz]] = [points[i]!, points[i + 1]!];
    const long = Math.hypot(bx - ax, bz - az);
    const middle: Spot2 = [(ax + bx) / 2, (az + bz) / 2];
    const yaw = Math.atan2(bx - ax, bz - az);
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(
      ([s = 0, t = 0]) => turned(middle, yaw, (s * wideM) / 2, (t * long) / 2),
    ); // prettier-ignore
    solids.push(outlined(facingOut(ring), Math.max(ground(ax, az), ground(bx, bz)) + highM));
  }
}

/** A round bush, in bloom where there are `blossoms`. */
export function shrub(
  { b, ground, roll }: Site,
  x: number,
  z: number,
  r: number,
  leaf: Paint,
  blossoms: readonly Paint[] = [],
): void {
  const y = ground(x, z);
  ball(b, x, y + r * 0.55, z, [r, r * 0.85, r], leaf, 6, 4);
  for (const [i, wears] of blossoms.entries()) {
    const turn = roll() * 6.3 + i * 2.1;
    const out = r * (0.35 + roll() * 0.4);
    ball(b, x + Math.sin(turn) * out, y + r * (1.05 + roll() * 0.25), z + Math.cos(turn) * out, [r * 0.34, r * 0.26, r * 0.34], wears, 5, 3); // prettier-ignore
  }
}

/** Seven strokes to a figure, the way a scoreboard has them. */
const STROKES = [
  [0, 1, 1, 0.16], [0.5, 0.5, 0.16, 1], [0.5, -0.5, 0.16, 1], [0, -1, 1, 0.16], [-0.5, -0.5, 0.16, 1], [-0.5, 0.5, 0.16, 1], [0, 0, 1, 0.16],
] as const; // prettier-ignore
const FIGURES = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f] as const;

/** A number, its middle at nought, facing +z. */
export function figures(b: PlaceBuilder, value: number, highM: number, wears: Paint): void {
  const text = String(Math.max(0, Math.round(value)));
  const [w, h] = [highM * 0.42, highM / 2];
  [...text].forEach((digit, i) => {
    const middle = (i - (text.length - 1) / 2) * w * 1.7;
    STROKES.forEach(([x, y, wide, high], k) => {
      if (((FIGURES[Number(digit)] ?? 0) & (1 << k)) === 0) return;
      const [cx, cy] = [middle + x * w, y * h * 0.92];
      const across = Math.max(0.18 * w, wide * w * 0.94);
      const up = Math.max(0.18 * w, high === 1 ? h * 0.9 : 0);
      b.panel(cx, cy - up / 2, 0, across, up, wears);
    });
  });
}

/** The highest ground under a ring, for a floor that is to be level. */
export const highest = (ground: Ground, ring: readonly Spot2[]): number =>
  Math.max(...ring.map(([x, z]) => ground(x, z)));
