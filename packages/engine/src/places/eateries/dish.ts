/**
 * Food as a list of parts. One list is both the dish on the table and its picture on the menu,
 * the board and the window, so the two always agree and a new dish is a line and not a drawing.
 *
 * Metres, from the middle of the plate: x to the right and z towards whoever eats. List what is
 * at the bottom and at the back first; what is listed last is eaten first.
 */

import type { BufferGeometry } from 'three';

import { strut } from '../../sights/shapes.js';
import { PlaceBuilder, type Paint, type Point } from '../place-builder.js';

export interface Part {
  /** How often it can be bitten into. The crockery has none, and stays. */
  readonly pieces: number;
  readonly hex: number;
  build(b: PlaceBuilder, piece: number): void;
  draw(pen: Pen): void;
}

export interface Dish {
  readonly name: string;
  /** What the menu says about it. One dry line. */
  readonly line: string;
  readonly price: number;
  readonly parts: readonly (Part | readonly Part[])[];
  /** From the middle to the edge, for the picture. A plate's 0.15 if left out. */
  readonly wide?: number;
  /** Out of a glass or a bowl, and not off a fork. */
  readonly sips?: true;
  readonly steams?: true;
  /** Sipped, and food all the same. */
  readonly isSoup?: true;
  /** Beer, wine and the like: all the other glasses and cups leave the head alone. */
  readonly isStrong?: true;
}

const PICTURE = 64;
const INK = '#1a2130';
const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;
const TURN = Math.PI * 2;

/** What a room is mostly made of. */
export const wood = (hex: number): Paint => ({ region: 'wood', hex });
export const tile = (hex: number): Paint => ({ region: 'tile', hex });

/** A colour nearer to black (`by` under 1) or to white. */
export function tone(hex: number, by: number): number {
  const part = (shift: number): number => {
    const c = (hex >> shift) & 255;
    return Math.round(by <= 1 ? c * by : c + (255 - c) * (by - 1));
  };
  return (part(16) << 16) | (part(8) << 8) | part(0);
}

export interface Stroke {
  readonly d: string;
  readonly fill: string;
  readonly line: string;
  readonly wide: number;
}

/** Draws in the dish's own metres, looked at from the chair. */
export class Pen {
  readonly strokes: Stroke[] = [];
  private readonly scale: number;

  constructor(wide: number) {
    this.scale = (PICTURE / 2 - 3) / wide;
  }

  private at([x, y, z]: Point): string {
    const { scale } = this;
    const [px, py] = [PICTURE / 2 + x * scale, 38 + z * scale * 0.62 - y * scale * 0.86];
    return `${px.toFixed(1)} ${py.toFixed(1)}`;
  }

  shape(points: readonly Point[], hex: number | null, line: number | null = -1, wide = 1.8): void {
    const [first, ...rest] = points.map((point) => this.at(point));
    const d = `M${first ?? '0 0'}L${rest.join(' ')}${hex === null ? '' : 'Z'}`;
    this.strokes.push({ d, fill: hex === null ? 'none' : css(hex), line: line === null ? 'none' : line < 0 ? INK : css(line), wide }); // prettier-ignore
  }

  oval(x: number, y: number, z: number, rx: number, rz: number, hex: number, line: number | null = -1): void {
    this.shape(ringOf(18, (sin, cos) => [x + sin * rx, y, z + cos * rz]), hex, line);
  } // prettier-ignore

  /** Something round and upright: as wide as it is, and `tall` instead of deep. */
  dome(x: number, y: number, z: number, rx: number, tall: number, hex: number): void {
    const rows = ringOf(16, (sin, cos) => [x + sin * rx, y + Math.max(0, cos) * tall, z + Math.max(0, -cos) * rx * 0.5]); // prettier-ignore
    this.shape(rows, hex);
    this.shape([[x - rx * 0.45, y + tall * 0.62, z], [x - rx * 0.1, y + tall * 0.8, z]], null, tone(hex, 1.55), 1.6); // prettier-ignore
  }
}

const ringOf = (count: number, at: (sin: number, cos: number) => Point): Point[] =>
  Array.from({ length: count }, (_, i) => at(Math.sin((i / count) * TURN), Math.cos((i / count) * TURN))); // prettier-ignore

/** Rings of `[share of the radius, height]`, round or oval. */
function turned(
  b: PlaceBuilder,
  [x, y, z]: Point,
  [rx, rz]: readonly [number, number],
  rings: readonly (readonly [number, number, number?])[],
  hex: number,
  sides = 14,
): void {
  const at = (share: number, up: number, side: number): Point => {
    const turn = (side / sides) * TURN;
    return [x + Math.sin(turn) * share * rx, y + up, z + Math.cos(turn) * share * rz];
  };
  rings.slice(1).forEach(([share, up, own], i) => {
    const [below, low] = rings[i] ?? [0, 0];
    for (let side = 0; side < sides; side += 1) {
      const paint = { hex: own ?? hex };
      b.quad(at(below, low, side), at(below, low, side + 1), at(share, up, side + 1), at(share, up, side), paint); // prettier-ignore
    }
  });
}

/** The colour of sticks, of bones, and of a fork. */
export const [WOOD, BONE, STEEL] = [0xc79a5e, 0xf3ead6, 0xc3cbd0];

type Ware = Partial<Readonly<{ x: number; z: number; y: number }>>;
const still = (hex: number, build: (b: PlaceBuilder) => void, draw: (pen: Pen) => void): Part => ({ pieces: 0, hex, build, draw }); // prettier-ignore

// -- What it comes on -----------------------------------------------------------------------------

export const plate = (r = 0.14, hex = 0xf6f1e6, rim = hex, rz = r): Part =>
  still(
    hex,
    (b) => {
      turned(b, [0, 0, 0], [r, rz], [[0.6, 0], [1, 0.02], [0.97, 0.024, rim], [0.72, 0.012, rim], [0, 0.011]], hex, 18); // prettier-ignore
    },
    (pen) => {
      pen.oval(0, 0, 0.006, r, rz, tone(rim, 0.8));
      pen.oval(0, 0.018, 0, r, rz, rim);
      pen.oval(0, 0.012, 0, r * 0.72, rz * 0.72, hex, tone(hex, 0.86));
    },
  );

/** Deep enough for soup. `soup` is there to stay; what is drunk is a {@link soup} of its own. */
export function bowl(
  r: number,
  h: number,
  hex: number,
  inside = tone(hex, 0.86),
  at: Ware = {},
): Part {
  // prettier-ignore
  const { x = 0, y = 0, z = 0 } = at;
  return still(
    hex,
    (b) => {
      turned(b, [x, y, z], [r, r], [[0.45, 0], [0.85, h * 0.45], [1, h], [0.93, h], [0.8, h * 0.66, inside], [0, h * 0.64, inside]], hex); // prettier-ignore
    },
    (pen) => {
      const under = ringOf(9, (sin, cos) => [x + sin * r, y + h, z + cos * r]);
      pen.oval(x, y + h * 0.4, z, r * 0.84, r * 0.8, tone(hex, 0.84));
      pen.shape([[x - r, y + h, z], [x - r * 0.8, y + h * 0.35, z + r * 0.4], [x - r * 0.4, y, z + r * 0.5], [x + r * 0.4, y, z + r * 0.5], [x + r * 0.8, y + h * 0.35, z + r * 0.4], [x + r, y + h, z]], hex); // prettier-ignore
      if (under.length > 0) pen.oval(x, y + h, z, r, r, hex);
      pen.oval(x, y + h * 0.9, z, r * 0.84, r * 0.84, inside, tone(inside, 0.8));
    },
  );
}

/** Something flat with a rim: a steel thali, a lined basket, a board with `lift` 0. */
export const tray = (
  w: number,
  d: number,
  hex: number,
  how: Readonly<{ lift?: number; lining?: number; wood?: true }> = {},
): Part => {
  // prettier-ignore
  const { lift = 0.02, lining = hex } = how;
  const paint: Paint = how.wood === true ? { region: 'wood', hex } : { hex };
  const flat = (y: number, by: number): Point[] =>
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x = 0, z = 0]) => [(x * w * by) / 2, y, (z * d * by) / 2]); // prettier-ignore
  return still(
    hex,
    (b) => {
      b.box(0, 0, 0, w, 0.012, d, paint);
      if (lining !== hex) b.box(0, 0.012, 0, w * 0.96, 0.002, d * 0.94, { hex: lining });
      for (const side of lift > 0 ? [-1, 1] : []) {
        b.box(side * (w / 2), 0, 0, 0.012, lift + 0.012, d, paint);
        b.box(0, 0, side * (d / 2), w, lift + 0.012, 0.012, paint);
      }
    },
    (pen) => {
      pen.shape(flat(0, 1), tone(hex, 0.78));
      pen.shape(flat(0.02, 1), hex);
      if (lining !== hex) pen.shape(flat(0.02, 0.9), lining, tone(lining, 0.85));
    },
  );
};

/** A plantain leaf, cut square at one end, as the south of India lays a table. */
export const leaf = (w = 0.32, d = 0.2): Part => {
  const edge: Point[] = [[-1, -0.8], [-0.3, -1], [0.5, -0.92], [1, -0.3], [1, 0.3], [0.5, 0.92], [-0.3, 1], [-1, 0.8]].map(([x = 0, z = 0]) => [(x * w) / 2, 0.006, (z * d) / 2]); // prettier-ignore
  return still(
    0x4f9a4a,
    (b) => {
      edge.forEach((point, i) => {
        b.triangle([0, 0.004, 0], edge[(i + 1) % edge.length] ?? point, point, { hex: i % 2 === 0 ? 0x4f9a4a : 0x5fab52 }); // prettier-ignore
      });
      b.box(0, 0.005, 0, w * 0.96, 0.004, 0.006, { hex: 0xa9cf7c });
    },
    (pen) => {
      pen.shape(edge, 0x57a34f);
      pen.shape(
        [
          [-w / 2, 0.01, 0],
          [w / 2, 0.01, 0],
        ],
        null,
        0xa9cf7c,
        1.6,
      );
    },
  );
};

// -- What is on it --------------------------------------------------------------------------------

/** What is in a bowl or a small cup, down to the bottom in `n` goes. */
export const soup = (r: number, hex: number, at: Ware = {}, n = 1): Part => {
  const { x = 0, y = 0.05, z = 0 } = at;
  return {
    pieces: n,
    hex,
    build: (b, piece) => {
      turned(
        b,
        [x, y - (n - 1 - piece) * 0.012, z],
        [r, r],
        [
          [1, 0],
          [0, 0.002],
        ],
        hex,
        12,
      );
    },
    draw: (pen) => {
      pen.oval(x, y, z, r, r, hex, tone(hex, 0.8));
      pen.shape([[x - r * 0.5, y, z - r * 0.3], [x - r * 0.1, y, z - r * 0.45]], null, tone(hex, 1.5), 1.4); // prettier-ignore
    },
  };
};

/** A small steel cup of something: dal, sambar, chutney. */
export const cup = (x: number, z: number, hex: number, ware = STEEL, r = 0.034): Part[] => [
  bowl(r, 0.03, ware, tone(ware, 0.8), { x, z, y: 0.012 }),
  soup(r * 0.86, hex, { x, z, y: 0.038 }),
];

/** Rice, slaw, minced meat: a mound that gets smaller. */
export const heap = (
  x: number,
  z: number,
  r: number,
  hex: number,
  how: Readonly<{ h?: number; y?: number; fleck?: number; n?: number }> = {},
): Part => {
  // prettier-ignore
  const { h = r * 0.6, y = 0.012, fleck, n = 3 } = how;
  return {
    pieces: n,
    hex,
    build: (b, piece) => {
      const turn = piece * 2.4;
      const off = piece === 0 ? 0 : r * 0.42;
      const [cx, cz] = [x + Math.sin(turn) * off, z + Math.cos(turn) * off];
      const wide = r * (piece === 0 ? 0.92 : 0.66);
      const tall = h * (1 - piece * 0.06);
      turned(b, [cx, y, cz], [wide, wide], [[1, 0], [0.86, tall * 0.55], [0.45, tall * 0.92, tone(hex, 1.12)], [0, tall, tone(hex, 1.2)]], hex, 9); // prettier-ignore
      for (let k = 0; fleck !== undefined && k < 7; k += 1) {
        const [a, out] = [k * 2.4 + piece, wide * (0.25 + (k % 3) * 0.22)];
        b.box(cx + Math.sin(a) * out, y + tall * (1 - (out / wide) ** 2 * 0.62), cz + Math.cos(a) * out, 0.009, 0.006, 0.006, { hex: fleck }); // prettier-ignore
      }
    },
    draw: (pen) => {
      pen.dome(x, y, z, r, h * 1.15, hex);
      for (let k = 0; fleck !== undefined && k < 8; k += 1) {
        const across = (((k * 5) % 8) / 8 - 0.44) * r * 1.5;
        const at: Point = [x + across, y + h * (0.2 + (k % 3) * 0.24), z];
        pen.shape([at, [at[0] + r * 0.1, at[1], at[2]]], null, fleck, 2.2);
      }
    },
  };
};

/** Anything rolled: a dosa, a burrito, a kebab, a baguette. `x`, `z` is its middle. */
export const roll = (
  x: number,
  z: number,
  long: number,
  r: number,
  hex: number,
  how: Readonly<{
    yaw?: number;
    y?: number;
    n?: number;
    end?: number;
    flat?: number;
    stripe?: number;
  }> = {},
): Part => {
  // prettier-ignore
  const { yaw = 0, n = 4, end = tone(hex, 0.8), flat = 1, stripe } = how;
  const y = how.y ?? 0.012 + r * flat;
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
  const spot = (along: number): Point => [x + cos * along, y, z - sin * along];
  return {
    pieces: n,
    hex,
    build: (b, piece) => {
      const [from, to] = [-long / 2 + (long * piece) / n, -long / 2 + (long * (piece + 1)) / n];
      b.at(x, y, z, yaw, () => {
        const ring = (along: number, i: number): Point => {
          const tight = Math.abs(along) > long / 2 - 0.001 ? 0.86 : 1;
          return [along, Math.cos((i / 8) * TURN) * r * flat * tight, Math.sin((i / 8) * TURN) * r * tight]; // prettier-ignore
        };
        for (let i = 0; i < 8; i += 1) {
          const paint = { hex: stripe !== undefined && i % 3 === 0 ? stripe : i > 1 && i < 6 ? tone(hex, 0.9) : hex }; // prettier-ignore
          b.quad(ring(from, i), ring(from, i + 1), ring(to, i + 1), ring(to, i), paint);
          b.triangle([to, 0, 0], ring(to, i), ring(to, i + 1), { hex: end });
          b.triangle([from, 0, 0], ring(from, i + 1), ring(from, i), { hex: end });
        }
      });
    },
    draw: (pen) => {
      const [[ax, , az], [bx, , bz]] = [spot(-long / 2), spot(long / 2)];
      const up = r * 1.1;
      pen.shape([[ax, y - up, az], [ax - cos * r * 0.5, y, az + sin * r * 0.5], [ax, y + up, az], [bx, y + up, bz], [bx + cos * r * 0.5, y, bz - sin * r * 0.5], [bx, y - up, bz]], hex); // prettier-ignore
      const marks = stripe ?? tone(hex, 0.72);
      for (let k = 1; k < 5; k += 1) {
        const [mx, , mz] = spot(-long / 2 + (long * k) / 5);
        pen.shape([[mx - r * 0.3, y + up * 0.5, mz], [mx + r * 0.3, y - up * 0.4, mz]], null, marks, 1.5); // prettier-ignore
      }
      pen.oval(bx, y, bz, r * 0.55, r * 1.2, end);
    },
  };
};

/** A cake of it: naan, injera, a pupusa, a pancake, a focaccia, a pie. */
export const round = (
  x: number,
  z: number,
  r: number,
  hex: number,
  how: Readonly<{
    t?: number;
    y?: number;
    n?: number;
    top?: number;
    dots?: number;
    long?: number;
  }> = {},
): Part => {
  // prettier-ignore
  const { t = 0.012, y = 0.012, n = 4, top = tone(hex, 1.12), dots, long = 1 } = how;
  const spots = [[0.1, 0.3], [0.55, -0.2], [-0.5, 0.25], [-0.2, -0.55], [0.35, 0.62], [-0.7, -0.3], [0.2, -0.72], [-0.35, 0.72]] as const; // prettier-ignore
  return {
    pieces: n,
    hex,
    build: (b, piece) => {
      const sides = Math.max(2, Math.round(16 / n));
      const at = (share: number, up: number, k: number): Point => {
        const turn = ((piece + k / sides) / n) * TURN;
        return [x + Math.sin(turn) * share * r * long, y + up, z + Math.cos(turn) * share * r];
      };
      for (let k = 0; k < sides; k += 1) {
        b.quad(at(1, 0, k), at(1, 0, k + 1), at(0.95, t, k + 1), at(0.95, t, k), { hex });
        b.triangle([x, y + t, z], at(0.95, t, k), at(0.95, t, k + 1), { hex: top });
      }
      b.quad([x, y, z], at(1, 0, 0), at(0.95, t, 0), [x, y + t, z], { hex });
      b.quad(at(1, 0, sides), [x, y, z], [x, y + t, z], at(0.95, t, sides), { hex });
      for (const [sx, sz] of dots === undefined ? [] : spots) {
        const turn = ((Math.atan2(sx, sz) / TURN + 1) % 1) * n;
        if (Math.floor(turn) !== piece) continue;
        b.box(x + sx * r * 0.86 * long, y + t - 0.002, z + sz * r * 0.86, r * 0.18, 0.004, r * 0.14, { hex: dots ?? hex }); // prettier-ignore
      }
    },
    draw: (pen) => {
      pen.oval(x, y, z, r * long, r, tone(hex, 0.8));
      pen.oval(x, y + t, z, r * long, r, top);
      for (const [sx, sz] of dots === undefined ? [] : spots) {
        pen.oval(x + sx * r * 0.86 * long, y + t, z + sz * r * 0.86, r * 0.1, r * 0.09, dots ?? hex, null); // prettier-ignore
      }
    },
  };
};

/** So many of a thing, on a ring or in a row: meatballs, momos, gulab jamun, scallops. */
export const balls = (
  x: number,
  z: number,
  n: number,
  r: number,
  hex: number,
  how: Readonly<{
    ring?: number;
    row?: number;
    y?: number;
    flat?: number;
    long?: number;
    tip?: number;
  }> = {},
): Part => {
  // prettier-ignore
  const { ring = n === 1 ? 0 : r * 1.25, row, y = 0.012, flat = 1, long = 1, tip } = how;
  const spots = Array.from({ length: n }, (_, i): readonly [number, number] =>
    row === undefined
      ? [x + Math.sin((i / n) * TURN + 2.6) * ring, z + Math.cos((i / n) * TURN + 2.6) * ring]
      : [x + (i - (n - 1) / 2) * row, z],
  );
  return {
    pieces: n,
    hex,
    build: (b, piece) => {
      const [cx, cz] = spots[piece] ?? [x, z];
      turned(b, [cx, y, cz], [r, r * long], [[0.6, 0], [1, r * 0.8 * flat], [0.72, r * 1.6 * flat, tone(hex, 1.1)], [0, r * 1.95 * flat, tip ?? tone(hex, 1.25)]], hex, 8); // prettier-ignore
    },
    draw: (pen) => {
      for (const [cx, cz] of [...spots].sort((one, two) => one[1] - two[1])) {
        const tall = r * 1.9 * flat;
        pen.shape(ringOf(12, (sin, cos) => [cx + sin * r, y + tall * (0.5 + cos * 0.55), cz]), hex); // prettier-ignore
        if (tip !== undefined) pen.shape([[cx - r * 0.3, y + tall * 0.86, cz], [cx + r * 0.3, y + tall * 0.86, cz]], null, tip, 2.4); // prettier-ignore
        else pen.shape([[cx - r * 0.45, y + tall * 0.62, cz], [cx - r * 0.1, y + tall * 0.8, cz]], null, tone(hex, 1.55), 1.5); // prettier-ignore
      }
    },
  };
};

/** Cut with a knife: ribs, brisket, cornbread, tofu, a slab of focaccia. */
export const slab = (
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  hex: number,
  how: Readonly<{ y?: number; top?: number; n?: number; yaw?: number; gap?: number }> = {},
): Part => {
  // prettier-ignore
  const { y = 0.012, top = hex, n = 1, yaw = 0, gap = n === 1 ? 0 : 0.006 } = how;
  const each = w / n;
  return {
    pieces: n,
    hex,
    build: (b, piece) => {
      b.at(x, y, z, yaw, () => {
        const at = -w / 2 + each * (piece + 0.5);
        b.box(at, 0, 0, each - gap, h * 0.82, d, { hex });
        b.box(at, h * 0.82, 0, each - gap, h * 0.18, d, { hex: top });
      });
    },
    draw: (pen) => {
      const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
      const at = (u: number, up: number, v: number): Point => [x + cos * u + sin * v, y + up, z - sin * u + cos * v]; // prettier-ignore
      for (let k = 0; k < n; k += 1) {
        const [u0, u1] = [-w / 2 + each * k + gap / 2, -w / 2 + each * (k + 1) - gap / 2];
        pen.shape([at(u0, 0, d / 2), at(u1, 0, d / 2), at(u1, h, d / 2), at(u0, h, d / 2)], tone(hex, 0.9)); // prettier-ignore
        pen.shape([at(u1, 0, d / 2), at(u1, 0, -d / 2), at(u1, h, -d / 2), at(u1, h, d / 2)], tone(hex, 0.76)); // prettier-ignore
        pen.shape([at(u0, h, d / 2), at(u1, h, d / 2), at(u1, h, -d / 2), at(u0, h, -d / 2)], top);
      }
    },
  };
};

/** Noodles, spaghetti, pulled anything: loops of it lying over one another. */
export const strands = (
  x: number,
  z: number,
  r: number,
  hex: number,
  how: Readonly<{ y?: number; n?: number }> = {},
): Part => {
  // prettier-ignore
  const { y = 0.02, n = 3 } = how;
  const loop = (k: number, t: number): Point => {
    const turn = t * TURN * 0.7 + k * 2.1;
    const out = r * (0.35 + ((k * 3) % 5) * 0.13);
    return [x + Math.sin(turn) * out + Math.sin(k * 1.7) * r * 0.22, y + (1 - out / r) * r * 0.4 + 0.008 * Math.sin(t * 9 + k), z + Math.cos(turn) * out]; // prettier-ignore
  };
  return {
    pieces: n,
    hex,
    build: (b, piece) => {
      if (piece === 0) turned(b, [x, y - 0.006, z], [r * 0.95, r * 0.95], [[1, 0], [0.6, r * 0.24], [0, r * 0.34]], tone(hex, 0.84), 10); // prettier-ignore
      for (let k = piece; k < 9; k += n) {
        for (let t = 0; t < 6; t += 1) strut(b, loop(k, t / 6), loop(k, (t + 1) / 6), 0.007, { hex: k % 2 === 0 ? hex : tone(hex, 1.2) }, 3); // prettier-ignore
      }
    },
    draw: (pen) => {
      pen.dome(x, y, z, r, r * 0.55, tone(hex, 0.88));
      for (let k = 0; k < 7; k += 1) {
        const line = Array.from({ length: 7 }, (_, t) => loop(k, t / 6));
        pen.shape(line, null, k % 2 === 0 ? tone(hex, 1.25) : tone(hex, 0.7), 1.7);
      }
    },
  };
};

/** Coriander, spring onion, sesame, chilli: something small strewn over it all. */
export const strewn = (x: number, z: number, r: number, hex: number, y = 0.05, count = 8): Part => {
  const spots = Array.from({ length: count }, (_, k): readonly [number, number] => {
    const [turn, out] = [k * 2.4, r * Math.sqrt((k + 0.5) / count)];
    return [x + Math.sin(turn) * out, z + Math.cos(turn) * out];
  });
  return {
    pieces: 1,
    hex,
    build: (b) => {
      spots.forEach(([sx, sz], k) => {
        b.at(sx, y, sz, k * 1.3, () => {
          b.box(0, 0, 0, 0.012, 0.004, 0.007, { hex: k % 2 === 0 ? hex : tone(hex, 1.25) });
        });
      });
    },
    draw: (pen) => {
      spots.forEach(([sx, sz], k) => {
        const lean = k % 2 === 0 ? 0.008 : -0.006;
        pen.shape(
          [
            [sx - 0.007, y, sz],
            [sx + 0.007, y, sz + lean],
          ],
          null,
          hex,
          2.4,
        );
      });
    },
  };
};

/** A drink: down in `n` goes, with whatever floats on it on the first. */
export const glass = (
  x: number,
  z: number,
  r: number,
  h: number,
  hex: number,
  how: Readonly<{ n?: number; foam?: number; ware?: number; straw?: number }> = {},
): Part[] => {
  // prettier-ignore
  const { n = 3, foam, ware = 0xdcebf0, straw } = how;
  const wide = (t: number): number => r * (0.76 + t * 0.24);
  return [
    still(
      ware,
      (b) => {
        turned(
          b,
          [x, 0, z],
          [r, r],
          [
            [0.78, 0],
            [0.8, h * 0.1],
            [0, h * 0.1],
          ],
          ware,
          10,
        );
        if (straw !== undefined) strut(b, [x, h * 0.1, z], [x + r * 0.9, h * 1.35, z - r * 0.3], 0.008, { hex: straw }, 3); // prettier-ignore
      },
      (pen) => {
        if (straw !== undefined) pen.shape([[x, h * 0.6, z], [x + r * 0.9, h * 1.4, z]], null, straw, 3); // prettier-ignore
      },
    ),
    {
      pieces: n,
      hex,
      build: (b, piece) => {
        const [low, high] = [piece / n, (piece + 1) / n];
        const cap = piece === n - 1 && foam !== undefined ? foam : tone(hex, 1.1);
        turned(b, [x, h * 0.1, z], [1, 1], [[wide(low), low * h * 0.85], [wide(high), high * h * 0.85], [0, high * h * 0.85, cap]], hex, 10); // prettier-ignore
      },
      draw: (pen) => {
        const side = (t: number, s: number): Point => [x + wide(t) * s, h * t, z];
        pen.shape([side(0, -1), side(0, 1), side(1, 1), side(1, -1)], ware);
        pen.shape([side(0.06, -0.86), side(0.06, 0.86), side(0.86, 0.88), side(0.86, -0.88)], hex, tone(hex, 0.75)); // prettier-ignore
        pen.oval(x, h * 0.88, z, wide(1) * 0.86, wide(1) * 0.7, foam ?? tone(hex, 1.2), null);
        pen.shape([side(0.2, -0.55), side(0.7, -0.6)], null, tone(hex, 1.55), 1.8);
      },
    },
  ];
};

/** Lies beside it and is left there: a lime, a bone, chopsticks, a lemon in its cloth. */
export const wedge = (x: number, z: number, hex: number, r = 0.022): Part =>
  still(
    hex,
    (b) => {
      turned(
        b,
        [x, 0.012, z],
        [r, r * 0.5],
        [
          [1, 0],
          [0.7, r * 0.8],
          [0, r],
        ],
        hex,
        6,
      );
    },
    (pen) => {
      pen.shape([[x - r, 0.012, z], [x + r, 0.012, z], [x + r * 0.5, 0.012 + r, z], [x - r * 0.5, 0.012 + r, z]], hex); // prettier-ignore
    },
  );

/** From here to there: a skewer, a bone, a spoon. Eaten with the rest if `pieces` is 1. */
export const stick = (from: Point, to: Point, hex: number, thick = 0.007, pieces = 0): Part => ({
  pieces,
  hex,
  build: (b) => {
    strut(b, from, to, thick, { hex });
  },
  draw: (pen) => {
    pen.shape([from, to], null, -1, 1.8 + thick * 330);
    pen.shape([from, to], null, hex, thick * 330);
  },
});

/** Folded in half and pinched: gyoza, empanadas, samosas, a croissant, a taco. */
export const fold = (
  x: number,
  z: number,
  long: number,
  hex: number,
  how: Readonly<{ y?: number; yaw?: number; filling?: number; tall?: number }> = {},
): Part => {
  // prettier-ignore
  const { y = 0.012, yaw = 0, filling, tall = long * 0.42 } = how;
  const arc = (t: number): readonly [number, number] => [Math.cos(Math.PI * t) * -long / 2, Math.sin(Math.PI * t) * tall]; // prettier-ignore
  return {
    pieces: 1,
    hex,
    build: (b) => {
      b.at(x, y, z, yaw, () => {
        const thick = long * 0.2;
        for (let k = 0; k < 6; k += 1) {
          const [[ax, ay], [bx, by]] = [arc(k / 6), arc((k + 1) / 6)];
          const edge = { hex: k % 2 === 0 ? hex : tone(hex, 0.88) };
          const inner = filling === undefined ? 0 : thick * 0.4;
          for (const side of [-1, 1]) {
            const [p, q]: [Point, Point] = [[ax, ay, side * inner], [bx, by, side * inner]]; // prettier-ignore
            const [m, n]: [Point, Point] = [[bx * 0.7, 0, side * thick], [ax * 0.7, 0, side * thick]]; // prettier-ignore
            if (side > 0) b.quad(p, n, m, q, edge);
            else b.quad(q, m, n, p, edge);
          }
          if (filling !== undefined) b.quad([ax, ay * 1.06, inner], [bx, by * 1.06, inner], [bx, by * 1.06, -inner], [ax, ay * 1.06, -inner], { hex: filling }); // prettier-ignore
        }
      });
    },
    draw: (pen) => {
      const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
      const at = (t: number, by: number): Point => {
        const [u, up] = arc(t);
        return [x + cos * u * by, y + up * by, z - sin * u * by];
      };
      const curve = (by: number): Point[] => Array.from({ length: 11 }, (_, k) => at(k / 10, by));
      if (filling !== undefined) pen.shape(curve(1.16), filling);
      pen.shape(curve(1), hex);
      for (const t of [0.25, 0.5, 0.75]) pen.shape([at(t, 0.95), at(t, 0.68)], null, tone(hex, 0.68), 1.5); // prettier-ignore
    },
  };
};

// -- The whole of it ------------------------------------------------------------------------------

const partsOf = ({ parts }: Dish): Part[] => parts.flat();
const cornersOf = (geometry: BufferGeometry): number =>
  geometry.index?.count ?? geometry.getAttribute('position').count;

export interface Served {
  readonly geometry: BufferGeometry;
  /** How much of the geometry is still there after so many bites. The last is the crockery. */
  readonly left: readonly number[];
  /** What each bite is the colour of. */
  readonly hexes: readonly number[];
}

/** Nobody wants to press a button nine times for one bowl of rice. */
const MOST_BITES = 5;

export function serve(dish: Dish): Served {
  const parts = partsOf(dish);
  const b = new PlaceBuilder();
  const counts: { readonly upTo: number; readonly hex: number }[] = [];
  let corners = 0;
  const add = (build: (into: PlaceBuilder) => void): void => {
    // Built once on its own to be counted: the whole is one mesh, and has no seams to find.
    const one = new PlaceBuilder();
    build(one);
    const geometry = one.build();
    corners += cornersOf(geometry);
    geometry.dispose();
    build(b);
  };
  for (const part of parts) if (part.pieces === 0) add((into) => { part.build(into, 0); }); // prettier-ignore
  const crockery = corners;
  for (const part of parts) {
    for (let piece = 0; piece < part.pieces; piece += 1) {
      add((into) => {
        part.build(into, piece);
      });
      counts.push({ upTo: corners, hex: part.hex });
    }
  }
  const bites = Math.min(MOST_BITES, counts.length);
  const at = (bite: number): number => Math.round((counts.length * (bites - bite)) / bites);
  return {
    geometry: b.build(),
    left: Array.from({ length: bites + 1 }, (_, bite) => counts[at(bite) - 1]?.upTo ?? crockery),
    hexes: Array.from({ length: bites }, (_, bite) => counts[at(bite) - 1]?.hex ?? 0xffffff),
  };
}

const drawn = new WeakMap<Dish, readonly Stroke[]>();

export function strokesOf(dish: Dish): readonly Stroke[] {
  const known = drawn.get(dish);
  if (known !== undefined) return known;
  const pen = new Pen(dish.wide ?? 0.15);
  for (const part of partsOf(dish)) part.draw(pen);
  drawn.set(dish, pen.strokes);
  return pen.strokes;
}

/** As a CSS `background-image`. */
export function pictureOf(dish: Dish): string {
  const paths = strokesOf(dish).map(({ d, fill, line, wide }) => `<path d="${d}" fill="${fill}" stroke="${line}" stroke-width="${String(Math.round(wide * 10) / 10)}"/>`); // prettier-ignore
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(PICTURE)} ${String(PICTURE)}" stroke-linejoin="round" stroke-linecap="round">${paths.join('')}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** The same picture on a canvas, `size` across, from its top left corner. */
export function paintDish(
  c: CanvasRenderingContext2D,
  dish: Dish,
  x: number,
  y: number,
  size: number,
): void {
  c.save();
  c.translate(x, y);
  c.scale(size / PICTURE, size / PICTURE);
  c.lineJoin = c.lineCap = 'round';
  for (const { d, fill, line, wide } of strokesOf(dish)) {
    const path = new Path2D(d);
    if (fill !== 'none') {
      c.fillStyle = fill;
      c.fill(path);
    }
    if (line === 'none') continue;
    c.strokeStyle = line;
    c.lineWidth = wide;
    c.stroke(path);
  }
  c.restore();
}
