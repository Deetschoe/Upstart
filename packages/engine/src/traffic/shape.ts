/** Geometry by hand: faces, boxes, and letters, into one buffer of coloured triangles. */

import { BufferAttribute, BufferGeometry, type Color } from 'three';

export type Point = readonly [x: number, y: number, z: number];

const LETTERS: Readonly<Record<string, string>> = Object.freeze({
  // Strokes on a grid four wide and six high, each "x y x y".
  A: '0026 2640 1232',
  B: '0006 0636 3633 0343 4340 4000',
  C: '4606 0600 0040',
  D: '0006 0626 2644 4442 4220 2000',
  E: '0006 0646 0333 0040',
  F: '0006 0646 0333',
  G: '4606 0600 0040 4043 4323',
  H: '0006 4046 0343',
  I: '2026',
  J: '4641 4110 1001',
  K: '0006 0246 1340',
  L: '0600 0040',
  M: '0006 0623 2346 4640',
  N: '0006 0640 4046',
  O: '0006 0646 4640 4000',
  P: '0006 0646 4643 4303',
  Q: '0006 0646 4640 4000 2240',
  R: '0006 0646 4643 4303 2340',
  S: '4606 0603 0343 4340 4000',
  T: '0646 2620',
  U: '0600 0040 4046',
  V: '0620 2046',
  W: '0610 1024 2430 3046',
  X: '0046 0640',
  Y: '0623 2346 2320',
  Z: '0646 4600 0040',
  '0': '0006 0646 4640 4000',
  '1': '1626 2620',
  '2': '0646 4643 4303 0300 0040',
  '3': '0646 4640 4000 0343',
  '4': '0603 0343 4640',
  '5': '4606 0603 0343 4340 4000',
  '6': '4606 0600 0040 4043 4303',
  '7': '0646 4610',
  '8': '0006 0646 4640 4000 0343',
  '9': '4303 0306 0646 4640',
  "'": '2624',
  '-': '1333',
  '.': '2021',
  '?': '0646 4643 4323 2322 2021',
});

/** Plain lists while a shape grows, and a third of the memory once it has been built. */
type Numbers = number[] | Float32Array;
const LISTS = ['positions', 'normals', 'colours', 'lamps', 'finishes'] as const;

export class Shape {
  private positions: Numbers = [];
  private normals: Numbers = [];
  private colours: Numbers = [];
  private lamps: Numbers = [];
  private finishes: Numbers = [];

  /** @param finishOf What a face of a colour is made of, see `render/car-finish.ts`. */
  constructor(private readonly finishOf: (colour: Color) => number = () => 0) {}

  /** Faces are turned to point away from here, so nothing below has to mind its winding. */
  private heart: (x: number, y: number, z: number) => Point = () => [0, 0, 0];

  around(heart: Point | ((x: number, y: number, z: number) => Point)): this {
    this.heart = typeof heart === 'function' ? heart : (): Point => heart;
    return this;
  }

  /** A flat polygon with its corners in order either way round. */
  face(points: readonly Point[], colour: Color, lamp = 0): this {
    const a = points[0];
    const b = points[1];
    const c = points[2];
    if (a === undefined || b === undefined || c === undefined) return this;
    let mx = 0;
    let my = 0;
    let mz = 0;
    for (const [x, y, z] of points) {
      mx += x / points.length;
      my += y / points.length;
      mz += z / points.length;
    }
    // Newell's sum, which stays right when two corners meet.
    let nx = 0;
    let ny = 0;
    let nz = 0;
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length] ?? p;
      nx += (p[1] - q[1]) * (p[2] + q[2]);
      ny += (p[2] - q[2]) * (p[0] + q[0]);
      nz += (p[0] - q[0]) * (p[1] + q[1]);
    });
    const size = Math.hypot(nx, ny, nz);
    if (size < 1e-9) return this;
    const heart = this.heart(mx, my, mz);
    const outward = nx * (mx - heart[0]) + ny * (my - heart[1]) + nz * (mz - heart[2]) >= 0;
    const sign = outward ? 1 / size : -1 / size;
    const order = outward ? points : [...points].reverse();
    const finish = this.finishOf(colour);
    const { positions, normals, colours, lamps, finishes } = this.growing();
    for (let i = 1; i + 1 < order.length; i += 1) {
      for (const point of [order[0], order[i], order[i + 1]]) {
        if (point === undefined) continue;
        positions.push(...point);
        normals.push(nx * sign, ny * sign, nz * sign);
        colours.push(colour.r, colour.g, colour.b);
        lamps.push(lamp);
        finishes.push(finish);
      }
    }
    return this;
  }

  /** A box by its middle and size, narrower at the top if asked. */
  box(middle: Point, size: Point, colour: Color, lamp = 0, topScale = 1): this {
    const [x, y, z] = middle;
    const [w, h, d] = [size[0] / 2, size[1] / 2, size[2] / 2];
    const at = (sx: number, sy: number, sz: number): Point => {
      const k = sy > 0 ? topScale : 1;
      return [x + sx * w * k, y + sy * h, z + sz * d * k];
    };
    const before = this.heart;
    this.around(middle);
    for (const s of [-1, 1]) {
      this.face([at(s, -1, -1), at(s, 1, -1), at(s, 1, 1), at(s, -1, 1)], colour, lamp);
      this.face([at(-1, s, -1), at(1, s, -1), at(1, s, 1), at(-1, s, 1)], colour, lamp);
      this.face([at(-1, -1, s), at(1, -1, s), at(1, 1, s), at(-1, 1, s)], colour, lamp);
    }
    this.heart = before;
    return this;
  }

  /** A bar between two points, square in section. */
  bar(from: Point, to: Point, thick: number, colour: Color, lamp = 0): this {
    const d: Point = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const up: Point = Math.abs(d[1]) > Math.hypot(d[0], d[2]) ? [1, 0, 0] : [0, 1, 0];
    const side = scaled(cross(d, up), thick / 2);
    const lift = scaled(cross(side, d), thick / 2);
    const corner = (p: Point, a: number, b: number): Point => [
      p[0] + side[0] * a + lift[0] * b,
      p[1] + side[1] * a + lift[1] * b,
      p[2] + side[2] * a + lift[2] * b,
    ];
    const before = this.heart;
    this.around([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2]);
    const ring = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const;
    ring.forEach(([a, b], i) => {
      const [c, e] = ring[(i + 1) % 4] ?? [a, b];
      this.face(
        [corner(from, a, b), corner(to, a, b), corner(to, c, e), corner(from, c, e)],
        colour,
        lamp,
      );
    });
    for (const end of [from, to])
      this.face(
        ring.map(([a, b]) => corner(end, a, b)),
        colour,
        lamp,
      );
    this.heart = before;
    return this;
  }

  /** A round slab standing on `axis`, `segments` sided. */
  drum(
    middle: Point,
    axis: 'x' | 'y' | 'z',
    radius: number,
    depth: number,
    segments: number,
    colour: Color,
    cap: Color = colour,
    lamp = 0,
    topRadius = radius,
  ): this {
    const at = (i: number, end: number): Point => {
      const angle = (i / segments) * Math.PI * 2;
      const r = end > 0 ? topRadius : radius;
      const u = Math.cos(angle) * r;
      const v = Math.sin(angle) * r;
      const w = (end * depth) / 2;
      const [x, y, z] = middle;
      if (axis === 'x') return [x + w, y + u, z + v];
      if (axis === 'y') return [x + u, y + w, z + v];
      return [x + u, y + v, z + w];
    };
    const before = this.heart;
    this.around(middle);
    const rim = [...Array(segments).keys()];
    for (const i of rim)
      this.face([at(i, -1), at(i + 1, -1), at(i + 1, 1), at(i, 1)], colour, lamp);
    for (const end of [-1, 1])
      this.face(
        rim.map((i) => at(i, end)),
        cap,
        lamp,
      );
    this.heart = before;
    return this;
  }

  /**
   * Words, `height` tall, centred on `middle`, reading along `along`. The letters are flat
   * strokes, so they face `facing` and nothing else.
   */
  text(
    words: string,
    middle: Point,
    along: Point,
    facing: Point,
    height: number,
    colour: Color,
    lamp = 0,
  ): this {
    const unit = height / 6;
    const thick = unit * 0.95;
    const up: Point = cross(facing, along);
    const wide = widthOf(words) * unit;
    const before = this.heart;
    this.around((x, y, z) => [x - facing[0], y - facing[1], z - facing[2]]);
    const put = (u: number, v: number): Point => [
      middle[0] + along[0] * u + up[0] * v,
      middle[1] + along[1] * u + up[1] * v,
      middle[2] + along[2] * u + up[2] * v,
    ];
    let left = -wide / 2;
    for (const letter of words) {
      for (const stroke of (LETTERS[letter] ?? '').split(' ')) {
        if (stroke === '') continue;
        const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = [...stroke].map(Number);
        const ax = left + x0 * unit;
        const ay = (y0 - 3) * unit;
        const bx = left + x1 * unit;
        const by = (y1 - 3) * unit;
        const run = Math.hypot(bx - ax, by - ay) || 1;
        const ex = (((bx - ax) / run) * thick) / 2;
        const ey = (((by - ay) / run) * thick) / 2;
        this.face(
          [
            put(ax - ex - ey, ay - ey + ex),
            put(bx + ex - ey, by + ey + ex),
            put(bx + ex + ey, by + ey - ex),
            put(ax - ex + ey, ay - ey - ex),
          ],
          colour,
          lamp,
        );
      }
      left += (letter === ' ' ? 3.5 : letter === "'" || letter === '.' ? 3.5 : 5.8) * unit;
    }
    this.heart = before;
    return this;
  }

  /** Everything in another shape, moved along. */
  add(other: Shape, by: Point): this {
    const { positions, normals, colours, lamps, finishes } = this.growing();
    let axis = 0;
    for (const at of other.positions) {
      positions.push(at + (by[axis] ?? 0));
      axis = (axis + 1) % 3;
    }
    for (const [from, to] of [
      [other.normals, normals],
      [other.colours, colours],
      [other.lamps, lamps],
      [other.finishes, finishes],
    ] as const) {
      for (const value of from) to.push(value);
    }
    return this;
  }

  private growing(): Record<(typeof LISTS)[number], number[]> {
    const list = (name: (typeof LISTS)[number]): number[] => {
      const now = this[name];
      if (Array.isArray(now)) return now;
      return (this[name] = Array.from(now));
    };
    return {
      positions: list('positions'),
      normals: list('normals'),
      colours: list('colours'),
      lamps: list('lamps'),
      finishes: list('finishes'),
    };
  }

  get triangles(): number {
    return this.positions.length / 9;
  }

  /** @param hasFinish Only what is drawn next to a car needs the number that says what it is made of. */
  build(hasFinish = false): BufferGeometry {
    // The shapes stay for as long as the cars do, and are hardly ever added to again.
    for (const name of LISTS) this[name] = Float32Array.from(this[name]);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.colours), 3));
    geometry.setAttribute('lamp', new BufferAttribute(new Float32Array(this.lamps), 1));
    if (hasFinish)
      geometry.setAttribute('finish', new BufferAttribute(new Float32Array(this.finishes), 1));
    return geometry;
  }
}

function widthOf(words: string): number {
  let wide = -1.8;
  for (const letter of words)
    wide += letter === ' ' || letter === "'" || letter === '.' ? 3.5 : 5.8;
  return wide;
}

function cross(a: Point, b: Point): Point {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/** Along `v`, but this long. */
function scaled(v: Point, length: number): Point {
  const size = Math.hypot(...v) || 1;
  return [(v[0] / size) * length, (v[1] / size) * length, (v[2] / size) * length];
}
