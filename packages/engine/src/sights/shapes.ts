/** Arches, columns and floors, for the halls of the famous places. */

import { Mesh, type BufferGeometry, type Material } from 'three';

import type { Built, Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';

export interface Origin {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** A solid thing standing at `(x, z)` of a hall. */
export function solid(at: Origin, x: number, z: number, w: number, d: number, high = 9): Blocker {
  return {
    minX: at.x + x - w / 2,
    maxX: at.x + x + w / 2,
    minZ: at.z + z - d / 2,
    maxZ: at.z + z + d / 2,
    maxY: at.y + high,
  };
}

/**
 * A wall of straight pieces that is solid from one side: the points run with the open side on
 * the right of the way they go, and the last joins the first.
 */
export function outlined(points: readonly (readonly [number, number])[], maxY: number): Blocker {
  const outline = new Float64Array(points.length * 4);
  points.forEach(([x, z], i) => {
    const [toX, toZ] = points[(i + 1) % points.length] ?? [x, z];
    outline.set([x, z, toX, toZ], i * 4);
  });
  const xs = points.map(([x]) => x);
  const zs = points.map(([, z]) => z);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
    maxY,
    outline,
  };
}

/** The same corners with the open side on the right of the way they go, as `outlined` wants. */
export function facingOut(
  points: readonly (readonly [number, number])[],
): readonly (readonly [number, number])[] {
  const area = points.reduce((sum, [x, z], i) => {
    const [nx, nz] = points[(i + 1) % points.length] ?? [x, z];
    return sum + x * nz - nx * z;
  }, 0);
  return area < 0 ? points : [...points].reverse();
}

/**
 * A wall that runs all round whoever is in it: solid between two rings, whose points both go
 * the same way round. They are one outline, so that no step is long enough to end up outside.
 */
export function ringWall(
  inner: readonly (readonly [number, number])[],
  outer: readonly (readonly [number, number])[],
  maxY: number,
): Blocker {
  const outside = outlined(outer, maxY);
  const inside = outlined(inner, maxY);
  return {
    ...outside,
    outline: Float64Array.from([...(outside.outline ?? []), ...(inside.outline ?? [])]),
  };
}

/** One mesh of a scene. The layer puts it in the world and takes it out again. */
export function meshOf(
  host: WorldHost,
  name: string,
  geometry: BufferGeometry,
  at: Origin,
  key: 'interiors' | 'sights' = 'interiors',
): Mesh {
  const mesh = new Mesh(geometry, materialOf(host, key));
  mesh.name = name;
  mesh.position.set(at.x, at.y, at.z);
  // The city's shadow map is drawn round the player, and would put the street in here.
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  return mesh;
}

const materialOf = (host: WorldHost, key: 'interiors' | 'sights'): Material =>
  host.materials.get(key);

/** What a builder made, as the one or two meshes it takes. */
export function meshesOf(host: WorldHost, name: string, built: Built, at: Origin): Mesh[] {
  const body = meshOf(host, name, built.body, at);
  return built.art === null ? [body] : [body, meshOf(host, `${name}-art`, built.art, at, 'sights')];
}

export interface Arch {
  /** How wide the wall is that it is cut out of, and how high. */
  readonly wall: number;
  readonly top: number;
  /** The hole: its width, where its curve begins, and how far that goes up. */
  readonly wide: number;
  readonly spring: number;
  readonly rise: number;
  /** How thick the wall is, away from the viewer. */
  readonly deep: number;
  readonly steps?: number;
}

/** The point `t` of the way over an arch, from its left foot to its right one. */
export function archPoint({ wide, spring, rise }: Arch, t: number): readonly [number, number] {
  const angle = Math.PI * (1 - t);
  return [(Math.cos(angle) * wide) / 2, spring + Math.sin(angle) * rise];
}

/**
 * A stretch of wall facing local +z with an arch through it, its foot at the point given. `trim`
 * runs round the hole, standing out a little.
 */
export function archedWall(
  b: PlaceBuilder,
  arch: Arch,
  paint: Paint,
  soffit: Paint = paint,
  trim?: { readonly paint: Paint; readonly wide: number; readonly out: number },
): void {
  const { wall, top, wide, spring, deep } = arch;
  const steps = arch.steps ?? 8;
  const [w, h] = [wall / 2, wide / 2];
  if (w > h) {
    b.quad([-w, 0, 0], [-h, 0, 0], [-h, top, 0], [-w, top, 0], paint);
    b.quad([h, 0, 0], [w, 0, 0], [w, top, 0], [h, top, 0], paint);
  }
  if (deep > 0 && spring > 0) {
    b.quad([-h, 0, 0], [-h, 0, -deep], [-h, spring, -deep], [-h, spring, 0], soffit);
    b.quad([h, 0, -deep], [h, 0, 0], [h, spring, 0], [h, spring, -deep], soffit);
  }
  for (let i = 0; i < steps; i += 1) {
    const [x0, y0] = archPoint(arch, i / steps);
    const [x1, y1] = archPoint(arch, (i + 1) / steps);
    if (top > spring) b.quad([x0, y0, 0], [x1, y1, 0], [x1, top, 0], [x0, top, 0], paint);
    if (deep > 0) b.quad([x0, y0, -deep], [x1, y1, -deep], [x1, y1, 0], [x0, y0, 0], soffit);
  }
  if (trim === undefined) return;
  const outer: Arch = { ...arch, wide: wide + trim.wide * 2, rise: arch.rise + trim.wide };
  for (let i = 0; i < steps; i += 1) {
    const [x0, y0] = archPoint(arch, i / steps);
    const [x1, y1] = archPoint(arch, (i + 1) / steps);
    const [x2, y2] = archPoint(outer, i / steps);
    const [x3, y3] = archPoint(outer, (i + 1) / steps);
    const z = trim.out;
    b.quad([x0, y0, z], [x1, y1, z], [x3, y3, z], [x2, y2, z], trim.paint);
    b.quad([x2, y2, z], [x3, y3, z], [x3, y3, 0], [x2, y2, 0], trim.paint);
    b.quad([x0, y0, 0], [x1, y1, 0], [x1, y1, z], [x0, y0, z], trim.paint);
  }
}

const SQUARE = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;
const THREE = [
  [-1, -0.7],
  [1, -0.7],
  [0, 1],
] as const;

/**
 * A bar with a square section from one point to another, for trusses, ropes and rails. Three
 * sides are enough for one too thin to tell.
 */
export function strut(
  b: PlaceBuilder,
  from: Point,
  to: Point,
  thick: number,
  paint: Paint,
  sides: 3 | 4 = 4,
): void {
  const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const long = Math.hypot(dx, dy, dz) || 1;
  // Any two directions square to it and to each other.
  const flat = Math.hypot(dx, dz);
  const side: Point = flat < 1e-3 ? [1, 0, 0] : [dz / flat, 0, -dx / flat];
  const [ux, uy, uz] = [dx / long, dy / long, dz / long];
  const up: Point = [
    side[1] * uz - side[2] * uy,
    side[2] * ux - side[0] * uz,
    side[0] * uy - side[1] * ux,
  ];
  const h = thick / 2;
  const corner = (at: Point, s: number, u: number): Point => [
    at[0] + (side[0] * s + up[0] * u) * h,
    at[1] + (side[1] * s + up[1] * u) * h,
    at[2] + (side[2] * s + up[2] * u) * h,
  ];
  const ring = sides === 3 ? THREE : SQUARE;
  for (let i = 0; i < sides; i += 1) {
    const [s0, u0] = ring[i] ?? [0, 0];
    const [s1, u1] = ring[(i + 1) % sides] ?? [0, 0];
    b.quad(
      corner(from, s1, u1),
      corner(from, s0, u0),
      corner(to, s0, u0),
      corner(to, s1, u1),
      paint,
    );
  }
}

/** A ball, or an egg: bread, fruit, heads of flowers. */
export function ball(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  r: readonly [number, number, number],
  paint: Paint,
  sides = 6,
  rows = 4,
): void {
  const at = (i: number, j: number): Point => {
    const down = (j / rows) * Math.PI;
    const turn = (i / sides) * Math.PI * 2;
    return [
      x + Math.sin(turn) * Math.sin(down) * r[0],
      y - Math.cos(down) * r[1],
      z + Math.cos(turn) * Math.sin(down) * r[2],
    ];
  };
  for (let i = 0; i < sides; i += 1) {
    b.triangle(at(i, 0), at(i + 1, 1), at(i, 1), paint);
    for (let j = 1; j < rows - 1; j += 1) {
      b.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), paint);
    }
    b.triangle(at(i, rows - 1), at(i + 1, rows - 1), at(i, rows), paint);
  }
}

/** Something turned on a lathe: rings of `[radius, height]` from the bottom up. */
export function lathe(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  rings: readonly (readonly [radius: number, up: number])[],
  paint: Paint | ((ring: number, side: number) => Paint),
  sides = 12,
  /** Seen from inside: a dome from under it. */
  inward = false,
  fromTurn = 0,
  toTurn = 1,
): void {
  const at = (ring: number, side: number): Point => {
    const [radius, up] = rings[ring] ?? [0, 0];
    const turn = (fromTurn + (toTurn - fromTurn) * (side / sides)) * Math.PI * 2;
    return [x + Math.sin(turn) * radius, y + up, z + Math.cos(turn) * radius];
  };
  for (let ring = 0; ring + 1 < rings.length; ring += 1) {
    for (let side = 0; side < sides; side += 1) {
      const [p, q] = inward ? [side + 1, side] : [side, side + 1];
      const wears = typeof paint === 'function' ? paint(ring, side) : paint;
      b.quad(at(ring, p), at(ring, q), at(ring + 1, q), at(ring + 1, p), wears);
    }
  }
}

const ARM_STEPS = 14;

/** How much of the camera's arm stays where `isOpen` says there is only air. */
export function armThrough(
  from: Origin,
  to: Origin,
  isOpen: (x: number, y: number, z: number) => boolean,
): number {
  const [dx, dy, dz] = [to.x - from.x, to.y - from.y, to.z - from.z];
  const isFree = (t: number): boolean => isOpen(from.x + dx * t, from.y + dy * t, from.z + dz * t);
  let clear = 0;
  for (let i = 1; i <= ARM_STEPS; i += 1) {
    if (isFree(i / ARM_STEPS)) {
      clear = i / ARM_STEPS;
      continue;
    }
    // Closer than a step, or the camera twitches as the player walks along a wall.
    let blocked = i / ARM_STEPS;
    for (let k = 0; k < 5; k += 1) {
      const half = (clear + blocked) / 2;
      if (isFree(half)) clear = half;
      else blocked = half;
    }
    return clear;
  }
  return 1;
}

/** A plan drawn on its own axes and laid into the world turned: from its metres to the world's. */
export interface Laid {
  readonly at: Origin;
  readonly yawRad: number;
  /** World metres of a point of the plan. */
  out(x: number, z: number): readonly [x: number, z: number];
  /** And back. */
  into(x: number, z: number): readonly [x: number, z: number];
  /** Something solid with four corners. `high` is over the plan's own nought. */
  solid(x0: number, z0: number, x1: number, z1: number, high: number): Blocker;
  /** A railing or a low wall along a line. */
  fence(x0: number, z0: number, x1: number, z1: number, high: number, thick?: number): Blocker;
}

export function layOut(at: Origin, yawRad: number): Laid {
  const [s, c] = [Math.sin(yawRad), Math.cos(yawRad)];
  const out = (x: number, z: number): readonly [number, number] => [
    at.x + x * c + z * s,
    at.z - x * s + z * c,
  ];
  return {
    at,
    yawRad,
    out,
    into(x, z) {
      const [dx, dz] = [x - at.x, z - at.z];
      return [dx * c - dz * s, dx * s + dz * c];
    },
    solid: (x0, z0, x1, z1, high) =>
      outlined([out(x0, z1), out(x1, z1), out(x1, z0), out(x0, z0)], at.y + high),
    fence(x0, z0, x1, z1, high, thick = 0.2) {
      const long = Math.hypot(x1 - x0, z1 - z0) || 1;
      const [ux, uz] = [((x1 - x0) / long) * thick * 0.5, ((z1 - z0) / long) * thick * 0.5];
      return outlined(
        [
          out(x0 - ux - uz, z0 - uz + ux),
          out(x1 + ux - uz, z1 + uz + ux),
          out(x1 + ux + uz, z1 + uz - ux),
          out(x0 - ux + uz, z0 - uz - ux),
        ],
        at.y + high,
      );
    },
  };
}
