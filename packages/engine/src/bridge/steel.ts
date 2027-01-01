/**
 * Puts the parts of the bridge together: painted faces in one buffer, for the plain paint of
 * `render/materials.ts` ('landmarks').
 *
 * A face can shine at night. How much is written beside its paint, and both are mixed again
 * whenever the evening has moved on ({@link SteelWork.light}): one buffer, one draw, no lamps.
 */

import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage } from 'three';

export type Point = readonly [x: number, y: number, z: number];

/** How brightly a place on the bridge is lit from below at night, `0`–`1`. */
export type Shine = (x: number, y: number, z: number) => number;

/** What a face is made of at a place, as a number for the shader. See `render/coast-shader.ts`. */
export type Stuff = number | ((x: number, y: number, z: number) => number);

/** One colour for a whole face, or one for each of its corners. */
export type Paint = number | readonly number[];

export interface SteelWork {
  readonly geometry: BufferGeometry;
  readonly triangles: number;
  /** `glow` is how much of the night light shows, over one where the scene itself is dark. */
  light(glow: number): void;
}

type Ink = readonly [number, number, number];
const scratch = new Color();
const inks = new Map<number, Ink>();
function inkOf(hex: number): Ink {
  const known = inks.get(hex);
  if (known !== undefined) return known;
  scratch.setHex(hex);
  const made = [scratch.r, scratch.g, scratch.b] as const;
  inks.set(hex, made);
  return made;
}
const inkAt = (paint: Paint, corner: number): Ink =>
  inkOf(typeof paint === 'number' ? paint : (paint[corner] ?? 0));

export class Steel {
  private readonly at: number[] = [];
  private readonly paint: number[] = [];
  private readonly night: number[] = [];
  private readonly index: number[] = [];
  private shine: Shine | null = null;
  private shineInk: Ink = [1, 1, 1];
  private readonly made: number[] = [];
  private stuff: Stuff | null = null;
  private isPlain = true;

  constructor(private readonly origin: Point = [0, 0, 0]) {}

  /** Everything built in here is seen at night by a light of this colour. */
  lit<T>(shine: Shine, hex: number, build: () => T): T {
    const [before, inkBefore] = [this.shine, this.shineInk];
    this.shine = shine;
    this.shineInk = inkOf(hex);
    const made = build();
    this.shine = before;
    this.shineInk = inkBefore;
    return made;
  }

  /**
   * Everything built in here is made of something, and that goes with each corner as a fourth
   * number beside its colour. Without it there are three, and the paint is plain.
   */
  of<T>(stuff: Stuff, build: () => T): T {
    const before = this.stuff;
    this.stuff = stuff;
    this.isPlain = false;
    const made = build();
    this.stuff = before;
    return made;
  }

  private corner(at: Point, ink: Ink, glow: number): number {
    const [x, y, z] = at;
    this.made.push(typeof this.stuff === 'function' ? this.stuff(x, y, z) : (this.stuff ?? 0));
    this.at.push(x - this.origin[0], y - this.origin[1], z - this.origin[2]);
    this.paint.push(ink[0], ink[1], ink[2]);
    const k = glow > 0 ? glow : (this.shine?.(x, y, z) ?? 0);
    const [r, g, b] = glow > 0 ? [1, 1, 1] : this.shineInk;
    this.night.push(ink[0] * k * r, ink[1] * k * g, ink[2] * k * b);
    return this.at.length / 3 - 1;
  }

  /** Corners anticlockwise as seen from outside. `glow` over nought is a lamp. */
  quad(a: Point, b: Point, c: Point, d: Point, paint: Paint, glow = 0): void {
    const first = this.corner(a, inkAt(paint, 0), glow);
    this.corner(b, inkAt(paint, 1), glow);
    this.corner(c, inkAt(paint, 2), glow);
    this.corner(d, inkAt(paint, 3), glow);
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  tri(a: Point, b: Point, c: Point, paint: Paint, glow = 0): void {
    const first = this.corner(a, inkAt(paint, 0), glow);
    this.corner(b, inkAt(paint, 1), glow);
    this.corner(c, inkAt(paint, 2), glow);
    this.index.push(first, first + 1, first + 2);
  }

  /** A bar without ends. Three `sides` pass for a round or a rolled one from any distance. */
  bar(from: Point, to: Point, thick: number, hex: number, sides = 3, tall = thick, glow = 0): void {
    const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const long = Math.hypot(dx, dy, dz) || 1;
    const flat = Math.hypot(dx, dz);
    const side: Point = flat < 1e-3 ? [1, 0, 0] : [-dz / flat, 0, dx / flat];
    const [fx, fy, fz] = [dx / long, dy / long, dz / long];
    const up: Point = [
      side[1] * fz - side[2] * fy,
      side[2] * fx - side[0] * fz,
      side[0] * fy - side[1] * fx,
    ];
    const reach = sides === 4 ? Math.SQRT1_2 : 0.5;
    const corner = (at: Point, n: number): Point => {
      const turn = ((n + 0.5) / sides) * Math.PI * 2;
      const a = Math.cos(turn) * thick * reach;
      const b = Math.sin(turn) * tall * reach;
      return [
        at[0] + side[0] * a + up[0] * b,
        at[1] + side[1] * a + up[1] * b,
        at[2] + side[2] * a + up[2] * b,
      ];
    };
    for (let n = 0; n < sides; n += 1) {
      this.quad(corner(from, n + 1), corner(from, n), corner(to, n), corner(to, n + 1), hex, glow);
    }
  }

  /** Straight walls over an outline that runs anticlockwise from above, seen from outside. */
  walls(foot: readonly Point[], head: readonly Point[], hex: number | readonly number[]): void {
    foot.forEach((a, i) => {
      const b = foot[(i + 1) % foot.length];
      const c = head[(i + 1) % head.length];
      const d = head[i];
      if (b === undefined || c === undefined || d === undefined) return;
      this.quad(a, b, c, d, typeof hex === 'number' ? hex : (hex[i] ?? 0));
    });
  }

  /** A lid over an outline every corner of which its middle sees. */
  lid(ring: readonly Point[], hex: number): void {
    const n = Math.max(1, ring.length);
    const mid = ring.reduce<[number, number, number]>(
      (sum, p) => [sum[0] + p[0] / n, sum[1] + p[1] / n, sum[2] + p[2] / n],
      [0, 0, 0],
    );
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      if (b !== undefined) this.tri(mid, a, b, hex);
    });
  }

  get triangles(): number {
    return this.index.length / 3;
  }

  /** How many corners there are so far, for whoever moves some of them later. */
  get corners(): number {
    return this.at.length / 3;
  }

  build(): SteelWork {
    const { triangles } = this;
    const wide = this.isPlain ? 3 : 4;
    const spread = (from: readonly number[], fourth: (n: number) => number): Float32Array =>
      wide === 3
        ? Float32Array.from(from)
        : Float32Array.from({ length: (from.length / 3) * 4 }, (_, i) =>
            i % 4 === 3 ? fourth((i - 3) / 4) : (from[i - Math.floor(i / 4)] ?? 0),
          );
    const day = spread(this.paint, (n) => this.made[n] ?? 0);
    const night = spread(this.night, () => 0);
    const shown = new BufferAttribute(Float32Array.from(day), wide).setUsage(DynamicDrawUsage);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(Float32Array.from(this.at), 3));
    geometry.setAttribute('color', shown);
    geometry.setIndex(this.index);
    geometry.computeBoundingSphere();
    return { geometry, triangles, light: lamps(shown, day, night) };
  }
}

/** Apart from the builder, whose lists would otherwise stay for as long as the lamps do. */
function lamps(shown: BufferAttribute, day: Float32Array, night: Float32Array) {
  const lit: number[] = [];
  night.forEach((value, i) => {
    if (value > 0) lit.push(i);
  });
  const places = Uint32Array.from(lit);
  const plain = Float32Array.from(places, (i) => day[i] ?? 0);
  const added = Float32Array.from(places, (i) => night[i] ?? 0);
  return (glow: number): void => {
    const { array } = shown;
    places.forEach((i, n) => {
      array[i] = (plain[n] ?? 0) + (added[n] ?? 0) * glow;
    });
    shown.needsUpdate = true;
  };
}
