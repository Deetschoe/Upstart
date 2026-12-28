/**
 * What the houses of Alamo Square are put together from: walls, boxes, mouldings and turned caps.
 *
 * Everything is laid down where the house stands, in engine metres, and handed over as one mesh.
 * How it looks close up (boards, shingles, sashes) is drawn by `render/victorian-shader.ts`, which
 * goes by the {@link Paint} of a face and by where on the face it is.
 */

import { BufferAttribute, BufferGeometry, Color } from 'three';

import { VICTORIAN, type VictorianSurface } from '../render/victorian-shader.js';

/** Red, green and blue as they are stored: the light's own terms, 0 to 255. */
export type Rgb = readonly [number, number, number];

export interface Paint {
  readonly kind: number;
  readonly rgb: Rgb;
  /** 0 to 255: which curtains, which blinds, which of a few patterns. */
  readonly seed: number;
  /** 0 to 255, for what the shader wants to know besides. */
  readonly pitch: number;
}

const mixer = new Color();

export function rgb(hex: number, shade = 1): Rgb {
  mixer.setHex(hex);
  const byte = (v: number): number => Math.round(Math.min(1, v * shade) * 255);
  return [byte(mixer.r), byte(mixer.g), byte(mixer.b)];
}

export function paint(surface: VictorianSurface, hex: number | Rgb, seed = 0, pitch = 0): Paint {
  return {
    kind: VICTORIAN[surface],
    rgb: typeof hex === 'number' ? rgb(hex) : hex,
    seed: Math.round(seed) & 255,
    pitch: Math.round(Math.min(255, Math.max(0, pitch))),
  };
}

/** A corner: along the front, up from sea level, out towards the street. */
export type Spot = readonly [u: number, y: number, w: number];
/** The same seen from above. */
export type Flat = readonly [u: number, w: number];

/** Where a kit is set up. A plot is one, and so is a lamp post. */
export interface Stand {
  /** The pavement there: how high a face is over it is how much the street lamps give it. */
  readonly y: number;
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
}

/** Which faces of a box are wanted besides its front. */
export type BoxFaces = 'all' | 'nothing under' | 'nothing over' | 'front and sides';

const cm = (metres: number): number => Math.min(65535, Math.max(0, Math.round(metres * 100)));

export class Kit {
  private readonly at: number[] = [];
  private readonly facing: number[] = [];
  private readonly colours: number[] = [];
  private readonly marks: number[] = [];
  private readonly surfaces: number[] = [];
  private readonly index: number[] = [];
  /** Where nought is just now and which way is out: the stand's own, or a face's of it. */
  private x: number;
  private z: number;
  private nx: number;
  private nz: number;
  private readonly baseY: number;
  /** Anything whose second longest side is shorter is left out: that is all a simpler copy is. */
  private readonly leastM: number;

  constructor(stand: Stand, leastM = 0) {
    this.x = stand.x;
    this.z = stand.z;
    this.baseY = stand.y;
    this.leastM = leastM;
    this.nx = Math.sin(stand.headingRad);
    this.nz = Math.cos(stand.headingRad);
  }

  get triangles(): number {
    return this.index.length / 3;
  }

  /** Whether this is the copy that is seen from close by. */
  get isFine(): boolean {
    return this.leastM === 0;
  }

  /** Works for a while as if one wall were the front: `u` along it, `w` out of it. */
  against([u0, w0]: Flat, [u1, w1]: Flat, draw: (longM: number) => void): void {
    const { x, z, nx, nz } = this;
    const long = Math.hypot(u1 - u0, w1 - w0);
    const [a, b] = [-(w1 - w0) / long, (u1 - u0) / long];
    this.x = x + nz * u0 + nx * w0;
    this.z = z - nx * u0 + nz * w0;
    this.nx = nz * a + nx * b;
    this.nz = nz * b - nx * a;
    draw(long);
    Object.assign(this, { x, z, nx, nz });
  }

  private corner(
    [u, y, w]: Spot,
    normal: Spot,
    { kind, rgb: colour, seed, pitch }: Paint,
    along: number,
    up: number,
    run: number,
    top: number,
  ): number {
    const { nx, nz } = this;
    this.at.push(this.x + nz * u + nx * w, y, this.z - nx * u + nz * w);
    const [a, b, c] = normal;
    this.facing.push(
      Math.round((nz * a + nx * c) * 127),
      Math.round(b * 127),
      Math.round((nz * c - nx * a) * 127),
      0,
    );
    this.colours.push(...colour, 255);
    // As the city's own walls have it: along, how long, down from the top, and how high it is.
    this.marks.push(cm(along), cm(run), cm(top - up), cm(top));
    this.surfaces.push(
      kind,
      seed,
      pitch,
      Math.min(255, Math.max(0, Math.round((y - this.baseY) * 10))),
    );
    return this.at.length / 3 - 1;
  }

  /**
   * A flat piece of three or four corners, against the clock as seen from outside. The first two
   * are its foot; `up` is how high that is on what it is a part of, `top` how high the whole is.
   */
  piece(corners: readonly Spot[], look: Paint, up = 0, top?: number): void {
    const [a, b, c] = corners;
    if (a === undefined || b === undefined || c === undefined) return;
    const ab: Spot = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const last = corners.at(-1) ?? c;
    const ac: Spot = [last[0] - a[0], last[1] - a[1], last[2] - a[2]];
    const run = Math.hypot(...ab);
    const n = cross(ab, corners.length > 3 ? [c[0] - a[0], c[1] - a[1], c[2] - a[2]] : ac);
    const long = Math.hypot(...n);
    if (long < 1e-6 || run < 1e-4) return;
    const normal: Spot = [n[0] / long, n[1] / long, n[2] / long];
    const e: Spot = [ab[0] / run, ab[1] / run, ab[2] / run];
    const f = cross(normal, e);
    const spots = corners.map((p) => {
      const d: Spot = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
      return [dot(d, e), dot(d, f)] as const;
    });
    const high = Math.max(...spots.map(([, v]) => v));
    const least = Math.min(0, ...spots.map(([s]) => s));
    const first = spots.map(([s, v], i) =>
      this.corner(corners[i] ?? a, normal, look, s - least, up + v, run, top ?? up + high),
    );
    for (let i = 1; i + 1 < first.length; i += 1) {
      this.index.push(first[0] ?? 0, first[i] ?? 0, first[i + 1] ?? 0);
    }
  }

  /** An upright wall from one spot to the next, left to right as seen from outside. */
  wall(
    [u0, w0]: Flat,
    [u1, w1]: Flat,
    y0: number,
    y1: number,
    look: Paint,
    up = 0,
    top?: number,
  ): void {
    if (y1 - y0 < 1e-3) return;
    this.piece(
      [
        [u0, y0, w0],
        [u1, y0, w1],
        [u1, y1, w1],
        [u0, y1, w0],
      ],
      look,
      up,
      top,
    );
  }

  /** A row of walls, and a lid on it if it is to have one. */
  walls(line: readonly Flat[], y0: number, y1: number, look: Paint, lid?: Paint, base = y0): void {
    line.forEach((to, i) => {
      const from = line[i - 1];
      if (from !== undefined) this.wall(from, to, y0, y1, look, y0 - base, y1 - base);
    });
    if (lid !== undefined) this.level(line, y1, lid);
  }

  /** A level piece that looks up, or down if it is `under`. */
  level(line: readonly Flat[], y: number, look: Paint, under = false): void {
    const spots = line.map(([u, w]): Spot => [u, y, w]);
    this.fan(under ? spots.reverse() : spots, look, under ? -1 : 1);
  }

  /** Pavement, which follows the ground: `height` says how high that is. */
  slab(
    [u0, u1]: Flat,
    [w0, w1]: Flat,
    height: (u: number, w: number) => number,
    look: Paint,
  ): void {
    const across = Math.max(1, Math.round((u1 - u0) / 4));
    for (let i = 0; i < across; i += 1) {
      const [a, b] = [u0 + ((u1 - u0) * i) / across, u0 + ((u1 - u0) * (i + 1)) / across];
      const spots = [
        [a, w1],
        [b, w1],
        [b, w0],
        [a, w0],
      ] as const;
      this.fan(
        spots.map(([u, w]): Spot => [u, height(u, w), w]),
        look,
        1,
      );
    }
  }

  /** Marked by where it lies in the plot, so that boards and slabs run on from one to the next. */
  private fan(spots: readonly Spot[], look: Paint, y: number): void {
    const ids = spots.map((p) => this.corner(p, [0, y, 0], look, p[0] + 40, p[2] + 40, 80, 80));
    for (let i = 1; i + 1 < ids.length; i += 1) {
      this.index.push(ids[0] ?? 0, ids[i] ?? 0, ids[i + 1] ?? 0);
    }
  }

  /** A block that stands against something: there is never a back to it. */
  box(
    [u0, u1]: Flat,
    [y0, y1]: Flat,
    [w0, w1]: Flat,
    look: Paint,
    faces: BoxFaces = 'nothing over',
  ): void {
    const [short, second = 0] = [u1 - u0, y1 - y0, w1 - w0].sort((a, b) => a - b);
    if (short === undefined || second < this.leastM) return;
    this.wall([u0, w1], [u1, w1], y0, y1, look);
    this.wall([u1, w1], [u1, w0], y0, y1, look);
    this.wall([u0, w0], [u0, w1], y0, y1, look);
    if (faces === 'all' || faces === 'nothing under') {
      this.level(
        [
          [u0, w1],
          [u1, w1],
          [u1, w0],
          [u0, w0],
        ],
        y1,
        look,
      );
    }
    if (faces === 'all' || faces === 'nothing over') {
      this.level(
        [
          [u0, w1],
          [u1, w1],
          [u1, w0],
          [u0, w0],
        ],
        y0,
        look,
        true,
      );
    }
  }

  /**
   * A moulding along a line of walls: `profile` is how far out it stands and how high that is, from
   * the bottom up. The corners are mitred.
   */
  moulding(line: readonly Flat[], y: number, profile: readonly Flat[], look: Paint): void {
    const high = (profile.at(-1)?.[1] ?? 0) - (profile[0]?.[1] ?? 0);
    if (Math.max(high, ...profile.map(([out]) => out)) < this.leastM) return;
    const used = this.isFine
      ? profile
      : profile.filter((_, i) => i === 0 || i >= profile.length - 2);
    const mitres = line.map((_, i) => mitre(line, i));
    for (let k = 1; k < used.length; k += 1) {
      const [out0, y0] = used[k - 1] ?? [0, 0];
      const [out1, y1] = used[k] ?? [0, 0];
      for (let i = 1; i < line.length; i += 1) {
        const at = (j: number, out: number, up: number): Spot => {
          const [u, w] = line[j] ?? [0, 0];
          const [mu, mw] = mitres[j] ?? [0, 0];
          return [u + mu * out, y + up, w + mw * out];
        };
        this.piece(
          [at(i - 1, out0, y0), at(i, out0, y0), at(i, out1, y1), at(i - 1, out1, y1)],
          look,
        );
      }
    }
    // Sawn off at both ends, where the next house begins.
    const end = (i: number, left: boolean): void => {
      const [u, w] = line[i] ?? [0, 0];
      const [mu, mw] = mitres[i] ?? [0, 0];
      const spots = used.map(([out, up]): Spot => [u + mu * out, y + up, w + mw * out]);
      const wall = [used.at(-1), used[0]].map((p): Spot => [u, y + (p?.[1] ?? 0), w]);
      const outline = [...spots, ...wall];
      this.piece(left ? outline.reverse() : outline, look);
    };
    end(0, false);
    end(line.length - 1, true);
  }

  /** Turned on a lathe: how wide it is at each height, from the bottom up. */
  turned(
    [cu, cw]: Flat,
    profile: readonly (readonly [r: number, y: number])[],
    sides: number,
    look: Paint | readonly Paint[],
    [from, to]: Flat = [0, 2 * Math.PI],
  ): void {
    const widest = 2 * Math.max(...profile.map(([r]) => r));
    if (widest < this.leastM) return;
    const count = this.isFine ? sides : Math.max(4, Math.ceil(sides / 2));
    const base = profile[0]?.[1] ?? 0;
    const spot = (i: number, r: number, y: number): Spot => {
      const turn = from + ((to - from) * i) / count;
      return [cu + Math.sin(turn) * r, y, cw + Math.cos(turn) * r];
    };
    for (let k = 1; k < profile.length; k += 1) {
      const [r0, y0] = profile[k - 1] ?? [0, 0];
      const [r1, y1] = profile[k] ?? [0, 0];
      const own = 'kind' in look ? look : (look[(k - 1) % look.length] ?? look[0]);
      if (own === undefined) continue;
      for (let i = 0; i < count; i += 1) {
        const foot = [spot(i, r0, y0), spot(i + 1, r0, y0)];
        const head = [spot(i + 1, r1, y1), spot(i, r1, y1)];
        const corners =
          r0 < 1e-3 ? [foot[0], ...head] : r1 < 1e-3 ? [...foot, head[0]] : [...foot, ...head];
        this.piece(
          corners.filter((p) => p !== undefined),
          own,
          y0 - base,
        );
      }
    }
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.at), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Int8Array(this.facing), 4, true));
    geometry.setAttribute('color', new BufferAttribute(new Uint8Array(this.colours), 4, true));
    geometry.setAttribute('facade', new BufferAttribute(new Uint16Array(this.marks), 4));
    geometry.setAttribute('surface', new BufferAttribute(new Uint8Array(this.surfaces), 4));
    geometry.setIndex(this.index);
    return geometry;
  }
}

function cross(a: Spot, b: Spot): Spot {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a: Spot, b: Spot): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** Which way a corner of a line moves when both its walls move out by one. */
function mitre(line: readonly Flat[], i: number): Flat {
  const here = line[i] ?? [0, 0];
  const outOf = (a: Flat | undefined, b: Flat | undefined): Flat | null => {
    if (a === undefined || b === undefined) return null;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return long < 1e-6 ? null : [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
  };
  const before = outOf(line[i - 1], here);
  const after = outOf(here, line[i + 1]);
  const a = before ?? after ?? [0, 1];
  const b = after ?? a;
  const [su, sw] = [a[0] + b[0], a[1] + b[1]];
  const k = Math.max(0.35, (su * su + sw * sw) / 2);
  return [su / k, sw / k];
}
