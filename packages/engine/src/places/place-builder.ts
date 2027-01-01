/**
 * Builds one merged mesh out of boxes, panels and tins, all cut from the shop sheet.
 *
 * A room is a few hundred little shapes and has to be one draw, so nothing here is ever a mesh
 * of its own: every call only adds triangles. Light is worked out per corner as they are added
 * and kept in the vertex colours, which is why big surfaces are laid as many small ones.
 */

import { BufferAttribute, BufferGeometry, Color } from 'three';

import { artUv, type ArtName } from './cafe-art.js';
import { regionUv, type RegionName } from './sheet.js';

export type Point = readonly [number, number, number];

/** Brightness and tint of a surface at a point, written into `out` as linear rgb factors. */
export type Bake = (at: Point, normal: Point, out: { r: number; g: number; b: number }) => void;

export interface Paint {
  readonly region?: RegionName;
  /** One of the café's own pictures, in place of a region of the shop sheet. */
  readonly art?: ArtName;
  /** A piece of some other picture: left, low, right and high, as fractions of it. */
  readonly uv?: readonly [u0: number, v0: number, u1: number, v1: number];
  /** Multiplies the picture, or is the whole colour where there is none. */
  readonly hex?: number;
  /** Shines by itself: skips the baked light and is this many times brighter than paint. */
  readonly glow?: number;
}

/** Corners of one mesh. Which ones shine is kept, so a front can be turned up after dark. */
interface Corners {
  readonly positions: number[];
  readonly normals: number[];
  readonly colours: number[];
  readonly uvs: number[];
  readonly lit: { readonly from: number; readonly to: number }[];
}

const noCorners = (): Corners => ({ positions: [], normals: [], colours: [], uvs: [], lit: [] });

/** What a builder made: colour and shop sheet in one mesh, the café's own pictures in another. */
export interface Built {
  readonly body: BufferGeometry;
  readonly art: BufferGeometry | null;
  /** Multiplies the colour of everything added inside {@link PlaceBuilder.shining}: `warmth` is the share more of red and less of blue. */
  light(boost: number, warmth?: number): void;
}

interface Placement {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly sin: number;
  readonly cos: number;
}

/** The corners of a triangle on its picture, when nobody says: half of it. */
const HALF = Object.freeze([
  [0, 0],
  [1, 0],
  [1, 1],
] as const);
const HOME: Placement = Object.freeze({ x: 0, y: 0, z: 0, sin: 0, cos: 1 });
/** Longest edge a baked surface is allowed before the lamp pools on it turn into triangles. */
const BAKE_STEP_M = 1.05;

export class PlaceBuilder {
  /** Boxes are against a wall that is only drawn from the front, so their backs are not either. */
  flush = false;
  /** Only the face of a box: for the front wall, whose trim would hang in the air from outside. */
  faceOnly = false;
  private readonly plain = noCorners();
  private readonly pictures = noCorners();
  private placement: Placement = HOME;
  private readonly colour = new Color(1, 1, 1);
  /** The hex that is in it. */
  private mixed = 0xffffff;
  private readonly light = { r: 1, g: 1, b: 1 };
  /** Of what has been built and let go of. */
  private built = 0;

  /** @param page Where the café's own pictures are, see `cafe-art.ts`. */
  constructor(
    private readonly bake: Bake | null = null,
    private readonly page = 0,
  ) {}

  get triangles(): number {
    return this.built + (this.plain.positions.length + this.pictures.positions.length) / 9;
  }

  /** What `build` adds are lamps, windows and signs: {@link Built.light} turns them up. */
  shining(build: () => void): void {
    const from = [this.plain, this.pictures].map((to) => to.positions.length);
    build();
    [this.plain, this.pictures].forEach((to, i) => {
      to.lit.push({ from: from[i] ?? 0, to: to.positions.length });
    });
  }

  private uvOf(paint: Paint): ReturnType<typeof regionUv> {
    if (paint.uv !== undefined) {
      const [u0, v0, u1, v1] = paint.uv;
      return { u0, v0, u1, v1 };
    }
    return paint.art === undefined
      ? regionUv(paint.region ?? 'white')
      : artUv(paint.art, this.page);
  }

  /** Everything added inside `build` is moved and turned as one. Nests. */
  at(x: number, y: number, z: number, yawRad: number, build: () => void): void {
    const outer = this.placement;
    const [px, py, pz] = this.toWorld([x, y, z]);
    const sin = Math.sin(yawRad);
    const cos = Math.cos(yawRad);
    this.placement = {
      x: px,
      y: py,
      z: pz,
      sin: outer.sin * cos + outer.cos * sin,
      cos: outer.cos * cos - outer.sin * sin,
    };
    build();
    this.placement = outer;
  }

  toWorld([x, y, z]: Point): Point {
    const { sin, cos } = this.placement;
    return [
      this.placement.x + x * cos + z * sin,
      this.placement.y + y,
      this.placement.z - x * sin + z * cos,
    ];
  }

  /**
   * Four corners seen from the front: bottom left, bottom right, top right, top left.
   *
   * @param window Part of the region to show, as fractions, for a tile cut off by an edge.
   */
  quad(
    a: Point,
    b: Point,
    c: Point,
    d: Point,
    paint: Paint,
    window: readonly [number, number, number, number] = [0, 0, 1, 1],
  ): void {
    const { u0, v0, u1, v1 } = this.uvOf(paint);
    const [left, low, right, high] = window;
    const [ul, ur] = [u0 + (u1 - u0) * left, u0 + (u1 - u0) * right];
    const [vl, vh] = [v0 + (v1 - v0) * low, v0 + (v1 - v0) * high];
    const [pa, pb, pc, pd] = [this.toWorld(a), this.toWorld(b), this.toWorld(c), this.toWorld(d)];
    const normal = normalOf(pa, pb, pd);
    this.pick(paint);
    this.corner(pa, normal, ul, vl, paint);
    this.corner(pb, normal, ur, vl, paint);
    this.corner(pc, normal, ur, vh, paint);
    // The second triangle shares two of them, and light is dear to work out twice.
    const to = this.cornersFor(paint);
    this.again(to, 3);
    this.again(to, 2);
    this.corner(pd, normal, ul, vh, paint);
  }

  private cornersFor(paint: Paint): Corners {
    return paint.art === undefined && paint.uv === undefined ? this.plain : this.pictures;
  }

  /** Mixes the paint once for a whole face: from a hex to light is most of the work. */
  private pick(paint: Paint): void {
    const hex = paint.hex ?? 0xffffff;
    if (hex !== this.mixed) {
      this.mixed = hex;
      this.colour.set(hex);
    }
  }

  /** The corner added `back` ago, once more. */
  private again({ positions, normals, colours, uvs }: Corners, back: number): void {
    for (const list of [positions, normals, colours]) {
      const from = list.length - back * 3;
      list.push(list[from] ?? 0, list[from + 1] ?? 0, list[from + 2] ?? 0);
    }
    const from = uvs.length - back * 2;
    uvs.push(uvs[from] ?? 0, uvs[from + 1] ?? 0);
  }

  /** In the colour that {@link pick} mixed. */
  private corner(at: Point, normal: Point, u: number, v: number, paint: Paint): void {
    const to = this.cornersFor(paint);
    to.positions.push(at[0], at[1], at[2]);
    to.normals.push(normal[0], normal[1], normal[2]);
    to.uvs.push(u, v);
    let { r, g, b } = this.colour;
    if (paint.glow !== undefined) {
      r *= paint.glow;
      g *= paint.glow;
      b *= paint.glow;
    } else if (this.bake !== null) {
      this.bake(at, normal, this.light);
      r *= this.light.r;
      g *= this.light.g;
      b *= this.light.b;
    }
    to.colours.push(r, g, b);
  }

  /** A picture standing up, facing local +z, its bottom edge centred on the point given. */
  panel(x: number, y: number, z: number, w: number, h: number, paint: Paint): void {
    this.quad(
      [x - w / 2, y, z],
      [x + w / 2, y, z],
      [x + w / 2, y + h, z],
      [x - w / 2, y + h, z],
      paint,
    );
  }

  /** The same picture over and over: a wall. `tileM` is how much wall one copy covers. */
  tiledPanel(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    tileM: number,
    paint: Paint,
  ): void {
    this.tiles(w, h, tileM, (left, low, right, high, window) => {
      this.quad(
        [x - w / 2 + left, y + low, z],
        [x - w / 2 + right, y + low, z],
        [x - w / 2 + right, y + high, z],
        [x - w / 2 + left, y + high, z],
        paint,
        window,
      );
    });
  }

  /** As {@link tiledPanel}, lying down and facing up. Centred on the point given. */
  tiledFloor(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    tileM: number,
    paint: Paint,
    facing: 'up' | 'down' = 'up',
  ): void {
    this.tiles(w, d, tileM, (left, low, right, high, window) => {
      const [x0, x1] = [x - w / 2 + left, x - w / 2 + right];
      const [z0, z1] =
        facing === 'up' ? [z + d / 2 - low, z + d / 2 - high] : [z - d / 2 + low, z - d / 2 + high];
      this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], paint, window);
    });
  }

  private tiles(
    w: number,
    h: number,
    tileM: number,
    lay: (
      left: number,
      low: number,
      right: number,
      high: number,
      window: readonly [number, number, number, number],
    ) => void,
  ): void {
    // Cut each copy again where it is bigger than the light can be sampled at.
    const cuts = Math.max(1, Math.ceil(tileM / BAKE_STEP_M));
    const step = tileM / cuts;
    for (let row = 0; row * step < h - 1e-4; row += 1) {
      for (let column = 0; column * step < w - 1e-4; column += 1) {
        const [left, low] = [column * step, row * step];
        const [right, high] = [Math.min(w, left + step), Math.min(h, low + step)];
        const u = (column % cuts) / cuts;
        const v = (row % cuts) / cuts;
        lay(left, low, right, high, [u, v, u + (right - left) / tileM, v + (high - low) / tileM]);
      }
    }
  }

  /**
   * A box standing on `y`, centred in x and z.
   *
   * @param front Paint for the face towards local +z, when it is not the same as the rest.
   */
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    paint: Paint,
    front: Paint = paint,
  ): void {
    const [x0, x1] = [x - w / 2, x + w / 2];
    const [y0, y1] = [y, y + h];
    const [z0, z1] = [z - d / 2, z + d / 2];
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], front);
    if (this.faceOnly) return;
    if (!this.flush) {
      this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], paint);
    }
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], paint);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], paint);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], paint);
    // Undersides are on show only above eye level: a lintel, a shelf, a hanging sign.
    if (this.placement.y + y0 > 1.2) {
      this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], paint);
    }
  }

  /** A round thing: a cup, a stool, a lampshade. Radii at the bottom and the top. */
  tin(
    x: number,
    y: number,
    z: number,
    low: number,
    high: number,
    h: number,
    paint: Paint,
    how: { readonly sides?: number; readonly top?: Paint | null; readonly under?: Paint } = {},
  ): void {
    const sides = how.sides ?? 8;
    const ring = (index: number, radius: number, up: number): Point => {
      const angle = (index / sides) * Math.PI * 2;
      return [x + Math.sin(angle) * radius, y + up, z + Math.cos(angle) * radius];
    };
    const top = how.top === undefined ? paint : how.top;
    for (let i = 0; i < sides; i += 1) {
      this.quad(
        ring(i, low, 0),
        ring(i + 1, low, 0),
        ring(i + 1, high, h),
        ring(i, high, h),
        paint,
      );
      if (top !== null && high > 0) {
        this.triangle([x, y + h, z], ring(i, high, h), ring(i + 1, high, h), top);
      }
      if (how.under !== undefined) {
        this.triangle([x, y, z], ring(i + 1, low, 0), ring(i, low, 0), how.under);
      }
    }
  }

  /** @param cut Where the three corners are on the picture, as fractions of it: a piece of a tile. */
  triangle(
    a: Point,
    b: Point,
    c: Point,
    paint: Paint,
    cut: readonly (readonly [number, number])[] = HALF,
  ): void {
    const { u0, v0, u1, v1 } = this.uvOf(paint);
    const corners = [this.toWorld(a), this.toWorld(b), this.toWorld(c)] as const;
    const normal = normalOf(corners[0], corners[1], corners[2]);
    this.pick(paint);
    for (const index of [0, 1, 2] as const) {
      const [u, v] = cut[index] ?? [0, 0];
      this.corner(corners[index], normal, u0 + (u1 - u0) * u, v0 + (v1 - v0) * v, paint);
    }
  }

  /** Everything but the café's own pictures, and the last that is asked of this builder. */
  build(): BufferGeometry {
    const geometry = geometryOf(this.plain);
    this.letGo(this.plain);
    return geometry;
  }

  /** Whatever moves in a place holds on to its builder, and with that to lists twice its size. */
  private letGo({ positions, normals, colours, uvs, lit }: Corners): void {
    this.built += positions.length / 9;
    for (const list of [positions, normals, colours, uvs, lit]) list.length = 0;
  }

  finish(): Built {
    const body = geometryOf(this.plain);
    const art = this.pictures.positions.length === 0 ? null : geometryOf(this.pictures);
    const dims = [dimmer(body, this.plain), ...(art === null ? [] : [dimmer(art, this.pictures)])];
    this.letGo(this.plain);
    this.letGo(this.pictures);
    return {
      body,
      art,
      light(boost, warmth = 0): void {
        for (const dim of dims) dim(boost, warmth);
      },
    };
  }
}

function geometryOf({ positions, normals, colours, uvs }: Corners): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colours), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.computeBoundingSphere();
  return geometry;
}

function dimmer(
  geometry: BufferGeometry,
  { colours, lit }: Corners,
): (boost: number, warmth: number) => void {
  const colour = geometry.getAttribute('color');
  // Only what can be dimmed: the lists of the whole room would stay for as long as it does.
  const parts = lit.map(({ from, to }) => ({
    from,
    own: Float32Array.from(colours.slice(from, to)),
  }));
  return (boost, warmth) => {
    const by = [boost * (1 + warmth), boost, boost * (1 - warmth)];
    for (const { from, own } of parts) {
      own.forEach((value, n) => {
        colour.array[from + n] = value * (by[(from + n) % 3] ?? boost);
      });
    }
    colour.needsUpdate = true;
  };
}

function normalOf(a: Point, b: Point, c: Point): Point {
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}
