/**
 * Puts the far shore together: land, strokes, lamps and sheets of fog in one buffer, so that all of
 * it is one draw.
 *
 * `far` says what a corner is, see {@link FAR}. A stroke is a line in the air that is always turned
 * to the camera and never thinner than about a pixel: a cable a metre thick, ten kilometres off.
 */

import { BufferAttribute, BufferGeometry, Color } from 'three';

/** The first number of `far`. */
export const FAR = Object.freeze({ land: 0, sea: 1, stroke: 2, lamp: 3, fog: 4, beacon: 5 });

/** Added to it for what stands in the world, among the houses and the water. */
const IN_WORLD = 10;
/** Added instead for the city itself, seen from across the water: see `../bridge/city-view.ts`. */
export const FAR_CITY = 20;

export type Point = readonly [number, number, number];

const scratch = new Color();

export class FarShape {
  private readonly at: number[] = [];
  private readonly paint: number[] = [];
  /** What it is, and up to three numbers that go with it. */
  private readonly kind: number[] = [];
  /** Which way a stroke runs, or along a sheet of fog. */
  private readonly run: number[] = [];
  private readonly index: number[] = [];

  corner(
    at: Point,
    hex: number,
    kind: number,
    a = 0,
    b = 0,
    c = 0,
    run: Point = [0, 0, 0],
  ): number {
    this.at.push(...at);
    scratch.setHex(hex);
    this.paint.push(scratch.r, scratch.g, scratch.b);
    this.kind.push(kind, a, b, c);
    this.run.push(...run);
    return this.at.length / 3 - 1;
  }

  tri(a: number, b: number, c: number): void {
    this.index.push(a, b, c);
  }

  /**
   * A line from one place to another, `wideM` thick. `fromM` keeps it down until somebody is that far
   * off, for what the city has a better one of.
   */
  stroke(from: Point, to: Point, wideM: number, hex: number, fromM = 0): void {
    const run: Point = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const [a, b, c, d] = [
      this.corner(from, hex, FAR.stroke, -wideM / 2, fromM, 0, run),
      this.corner(from, hex, FAR.stroke, wideM / 2, fromM, 0, run),
      this.corner(to, hex, FAR.stroke, -wideM / 2, fromM, 0, run),
      this.corner(to, hex, FAR.stroke, wideM / 2, fromM, 0, run),
    ];
    this.index.push(a, b, c, b, d, c);
  }

  path(points: readonly Point[], wideM: number, hex: number): void {
    points.forEach((point, i) => {
      const before = points[i - 1];
      if (before !== undefined) this.stroke(before, point, wideM, hex);
    });
  }

  /** One lamp: a single triangle, a pixel or two across. `beat` over 0 blinks. */
  lamp(at: Point, hex: number, sizePx: number, beat = 0): void {
    const kind = beat > 0 ? FAR.beacon : FAR.lamp;
    const [a, b, c] = [0, 1, 2].map((n) => this.corner(at, hex, kind, n, sizePx, beat));
    this.index.push(a ?? 0, b ?? 0, c ?? 0);
  }

  /** A lamp again in the water under it: a dash, `long` times as wide as a lamp of that size. */
  glint(at: Point, hex: number, sizePx: number, long: number): void {
    const [a, b, c] = [0, 1, 2].map((n) => this.corner(at, hex, FAR.lamp, n, sizePx, long));
    this.index.push(a ?? 0, b ?? 0, c ?? 0);
  }

  /** A sheet of fog that stands on a line, its top rising and falling between two heights. */
  fog(line: readonly Point[], topM: number, swellM: number, stepM: number): void {
    const whole = line.reduce((sum, to, i) => {
      const from = line[i - 1];
      return from === undefined ? 0 : sum + Math.hypot(to[0] - from[0], to[2] - from[2]);
    }, 0);
    let along = 0;
    let before: readonly [number, number] | null = null;
    line.forEach((to, i) => {
      const from = line[i - 1];
      if (from === undefined) return;
      const long = Math.hypot(to[0] - from[0], to[2] - from[2]);
      const steps = Math.ceil(long / stepM);
      for (let n = i === 1 ? 0 : 1; n <= steps; n += 1) {
        const t = n / steps;
        const x = from[0] + (to[0] - from[0]) * t;
        const z = from[2] + (to[2] - from[2]) * t;
        const s = along + long * t;
        const foot = this.corner([x, -20, z], 0xffffff, FAR.fog, 0, 0, s);
        // It comes up out of the ground at both ends, or it would end in a cut.
        const rise = Math.min(1, Math.min(s, whole - s) / Math.min(1100, whole * 0.3));
        const high = rise * rise * (3 - 2 * rise);
        const top = this.corner(
          [x, topM * high - 20 * (1 - high), z],
          0xffffff,
          FAR.fog,
          1,
          swellM * high,
          s,
        );
        if (before !== null) this.index.push(before[0], foot, before[1], foot, top, before[1]);
        before = [foot, top];
      }
      along += long;
    });
  }

  get triangles(): number {
    return this.index.length / 3;
  }

  /** `isBehind` is all that is drawn before the world, and never in front of it. */
  geometry(isBehind: boolean, inWorld = IN_WORLD): BufferGeometry {
    const out = new BufferGeometry();
    const floats = (name: string, values: number[], size: number): void => {
      out.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
    };
    floats('position', this.at, 3);
    floats(
      'far',
      this.kind.map((value, i) => (i % 4 === 0 && !isBehind ? value + inWorld : value)),
      4,
    );
    floats('run', this.run, 3);
    out.setAttribute(
      'color',
      new BufferAttribute(
        Uint8Array.from(this.paint, (v) => Math.round(v * 255)),
        3,
        true,
      ),
    );
    out.setIndex(this.index);
    return out;
  }
}
