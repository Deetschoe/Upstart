/**
 * Builds one merged mesh out of boxes, walls and flat pieces, coloured per vertex and tagged
 * with the surface numbers `render/city-shader.ts` reads.
 *
 * Coordinates go in as world metres and are stored relative to an origin, so a chunk twenty
 * kilometres out keeps its millimetres.
 */

import { BufferGeometry, Color, Float32BufferAttribute, SRGBColorSpace } from 'three';

import { gridHeight, type HeightGrid } from './land.js';

/** What the shader draws on a face. Its own numbers, by name. */
export const SKIN = Object.freeze({
  plain: 0,
  side: 1,
  home: 2,
  shop: 3,
  roof: 4,
  road: 5,
  tar: 6,
  pavement: 7,
  ground: 9,
  /** Shines in its own colour after dark. */
  sign: 10,
});

type Point = readonly [number, number, number];
/** A corner on the ground: x, z. */
export type Plan = readonly (readonly [number, number])[];

/** Which way a road surface runs, so the shader can put the paint in the middle of it. */
export interface Lay {
  readonly x: number;
  readonly z: number;
  /** Unit vector along the road. */
  readonly dx: number;
  readonly dz: number;
  readonly half: number;
  /** Subtracted from the distance across, for a pavement measured from its kerb. */
  readonly kerb?: number;
}

const linear = new Map<number, readonly [number, number, number]>();
const scratch = new Color();

function toLinear(hex: number): readonly [number, number, number] {
  let rgb = linear.get(hex);
  if (rgb === undefined) {
    scratch.setHex(hex, SRGBColorSpace);
    rgb = [scratch.r, scratch.g, scratch.b];
    linear.set(hex, rgb);
  }
  return rgb;
}

export class Shape {
  private readonly position: number[] = [];
  private readonly colour: number[] = [];
  private readonly a: number[] = [];
  private readonly b: number[] = [];

  constructor(
    readonly ox: number,
    readonly oy: number,
    readonly oz: number,
  ) {}

  get vertices(): number {
    return this.position.length / 3;
  }

  /** Takes over everything in another shape with the same origin. */
  append(other: Shape): void {
    for (const [to, from] of [
      [this.position, other.position],
      [this.colour, other.colour],
      [this.a, other.a],
      [this.b, other.b],
    ] as const) {
      for (const value of from) to.push(value);
    }
  }

  /** One corner. Three in a row make a face, anticlockwise from outside. */
  corner(
    x: number,
    y: number,
    z: number,
    hex: number,
    skin: number,
    u = 0,
    v = 0,
    run = 0,
    top = 0,
    seed = 0.5,
    trade = 0,
  ): void {
    // prettier-ignore
    this.position.push(x - this.ox, y - this.oy, z - this.oz);
    const rgb = toLinear(hex);
    this.colour.push(rgb[0], rgb[1], rgb[2]);
    this.a.push(u, v, run, top);
    this.b.push(skin, seed, trade, 0);
  }

  tri(p: Point, q: Point, r: Point, hex: number, skin: number = SKIN.plain): void {
    this.corner(p[0], p[1], p[2], hex, skin);
    this.corner(q[0], q[1], q[2], hex, skin);
    this.corner(r[0], r[1], r[2], hex, skin);
  }

  quad(p: Point, q: Point, r: Point, s: Point, hex: number, skin: number = SKIN.plain): void {
    this.tri(p, q, r, hex, skin);
    this.tri(p, r, s, hex, skin);
  }

  /**
   * A box standing at y0. `turn` rotates it on the ground from facing +z towards +x, so its
   * local z runs along a heading.
   */
  box(
    x: number,
    y0: number,
    z: number,
    wide: number,
    high: number,
    deep: number,
    hex: number,
    skin: number = SKIN.plain,
    turn = 0,
    base = false,
  ): void {
    // prettier-ignore
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const at = (u: number, v: number, y: number): Point => [
      x + u * c + v * s,
      y,
      z - u * s + v * c,
    ];
    const w = wide / 2;
    const d = deep / 2;
    const y1 = y0 + high;
    this.quad(at(-w, d, y0), at(w, d, y0), at(w, d, y1), at(-w, d, y1), hex, skin);
    this.quad(at(w, -d, y0), at(-w, -d, y0), at(-w, -d, y1), at(w, -d, y1), hex, skin);
    this.quad(at(w, d, y0), at(w, -d, y0), at(w, -d, y1), at(w, d, y1), hex, skin);
    this.quad(at(-w, -d, y0), at(-w, d, y0), at(-w, d, y1), at(-w, -d, y1), hex, skin);
    this.quad(at(-w, d, y1), at(w, d, y1), at(w, -d, y1), at(-w, -d, y1), hex, skin);
    if (base) this.quad(at(-w, -d, y0), at(w, -d, y0), at(w, d, y0), at(-w, d, y0), hex, skin);
  }

  /** A long low wall whose foot follows the ground from one end to the other. */
  fence(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    thick: number,
    high: number,
    hex: number,
    skin: number = SKIN.plain,
  ): void {
    // prettier-ignore
    const long = Math.hypot(bx - ax, bz - az) || 1;
    const nx = (-(bz - az) / long) * (thick / 2);
    const nz = ((bx - ax) / long) * (thick / 2);
    const at = (end: 0 | 1, side: number, top: number): Point =>
      end === 0
        ? [ax + nx * side, ay + top, az + nz * side]
        : [bx + nx * side, by + top, bz + nz * side];
    const foot = -0.6;
    this.quad(at(0, 1, foot), at(1, 1, foot), at(1, 1, high), at(0, 1, high), hex, skin);
    this.quad(at(1, -1, foot), at(0, -1, foot), at(0, -1, high), at(1, -1, high), hex, skin);
    this.quad(at(0, 1, high), at(1, 1, high), at(1, -1, high), at(0, -1, high), hex, skin);
    this.quad(at(0, -1, foot), at(0, 1, foot), at(0, 1, high), at(0, -1, high), hex, skin);
    this.quad(at(1, 1, foot), at(1, -1, foot), at(1, -1, high), at(1, 1, high), hex, skin);
  }

  /** One wall from a to b, for somebody on the left-hand side of the way from a to b. */
  wall(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    y0: number,
    y1: number,
    hex: number,
    skin: number,
    seed: number,
    floorY = y0,
    trade = 1,
  ): void {
    // prettier-ignore
    const run = Math.hypot(bx - ax, bz - az);
    const top = y1 - floorY;
    const put = (x: number, y: number, z: number, u: number): void => {
      this.corner(x, y, z, hex, skin, u, y - floorY, run, top, seed, trade);
    };
    put(bx, y0, bz, 0);
    put(ax, y0, az, run);
    put(ax, y1, az, run);
    put(bx, y0, bz, 0);
    put(ax, y1, az, run);
    put(bx, y1, bz, 0);
  }

  /** A flat piece at one height. */
  slab(
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    y: number,
    hex: number,
    skin: number = SKIN.plain,
    lay?: Lay,
  ): void {
    const { x, z, dx, dz, half } = lay ?? { x: 0, z: 0, dx: 0, dz: 1, half: 5 };
    const put = (px: number, pz: number): void => {
      const across = (px - x) * -dz + (pz - z) * dx;
      this.corner(px, y, pz, hex, skin, across, (px - x) * dx + (pz - z) * dz, half);
    };
    put(minX, maxZ);
    put(maxX, maxZ);
    put(maxX, minZ);
    put(minX, maxZ);
    put(maxX, minZ);
    put(minX, minZ);
  }

  /**
   * Lays a flat convex piece over the ground, cut along the edges of the triangles under it so
   * that it follows them exactly.
   */
  drape(
    grid: HeightGrid,
    plan: Plan,
    lift: (z: number) => number,
    hex: number,
    skin: number,
    lay: Lay,
    seed = 0.5,
  ): void {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, z] of plan) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    const fromI = Math.max(0, Math.floor((minX - grid.x0) / grid.dx));
    const toI = Math.min(grid.cols - 1, Math.floor((maxX - grid.x0) / grid.dx));
    const fromJ = Math.max(0, Math.floor((minZ - grid.z0) / grid.dz));
    const toJ = Math.min(grid.rows - 1, Math.floor((maxZ - grid.z0) / grid.dz));
    for (let j = fromJ; j <= toJ; j += 1) {
      for (let i = fromI; i <= toI; i += 1) {
        const x0 = grid.x0 + i * grid.dx;
        const z0 = grid.z0 + j * grid.dz;
        const x1 = x0 + grid.dx;
        const z1 = z0 + grid.dz;
        this.patch(grid, clip(plan, [[x0, z0], [x1, z1], [x1, z0]]), lift, hex, skin, lay, seed); // prettier-ignore
        this.patch(grid, clip(plan, [[x0, z0], [x0, z1], [x1, z1]]), lift, hex, skin, lay, seed); // prettier-ignore
      }
    }
  }

  private patch(
    grid: HeightGrid,
    plan: Plan,
    lift: (z: number) => number,
    hex: number,
    skin: number,
    lay: Lay,
    seed: number,
  ): void {
    const put = ([x, z]: readonly [number, number]): void => {
      // Signed on a road: with both edges at +half, everything between them reads as kerb too.
      const across = (x - lay.x) * -lay.dz + (z - lay.z) * lay.dx;
      const u = lay.kerb === undefined ? across : Math.abs(across) - lay.kerb;
      const v = (x - lay.x) * lay.dx + (z - lay.z) * lay.dz;
      this.corner(x, gridHeight(grid, x, z) + lift(z), z, hex, skin, u, v, lay.half, 0, seed);
    };
    const first = plan[0];
    if (first === undefined) return;
    for (let n = 1; n + 1 < plan.length; n += 1) {
      const p = plan[n];
      const q = plan[n + 1];
      if (p === undefined || q === undefined) continue;
      put(first);
      put(p);
      put(q);
    }
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colour, 3));
    geometry.setAttribute('surfaceA', new Float32BufferAttribute(this.a, 4));
    geometry.setAttribute('surfaceB', new Float32BufferAttribute(this.b, 4));
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/** Twice the area, positive when the corners run the way an upward face needs. */
function turning(
  a: readonly [number, number],
  b: readonly [number, number],
  c: readonly [number, number],
): number {
  return (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
}

/** The part of a convex plan inside a triangle, both with upward-facing corner order. */
export function clip(plan: Plan, triangle: Plan): Plan {
  let kept: (readonly [number, number])[] = [...plan];
  for (let side = 0; side < 3 && kept.length > 0; side += 1) {
    const a = triangle[side];
    const b = triangle[(side + 1) % 3];
    if (a === undefined || b === undefined) return [];
    const next: (readonly [number, number])[] = [];
    for (let n = 0; n < kept.length; n += 1) {
      const p = kept[n];
      const q = kept[(n + 1) % kept.length];
      if (p === undefined || q === undefined) continue;
      const inP = turning(a, b, p);
      const inQ = turning(a, b, q);
      if (inP >= 0) next.push(p);
      if ((inP > 1e-9 && inQ < -1e-9) || (inP < -1e-9 && inQ > 1e-9)) {
        const t = inP / (inP - inQ);
        next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    kept = next;
  }
  return kept.length >= 3 ? kept : [];
}
