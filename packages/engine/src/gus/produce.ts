/** Fruit, crates and flowers, in as few flat faces as they can be told by. */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { toned } from '../places/eateries/food.js';
import { ball, strut } from '../sights/shapes.js';

export const WOOD = 0xc08a4e;
export const DARK_WOOD = 0x8a5a30;

/** What a heap is made of. */
export interface Fruit {
  readonly hex: number;
  readonly r: number;
  /** As high as this for one that is one wide. */
  readonly tall?: number;
  /** A stalk, or the green crown of something. */
  readonly top?: number;
}

export const FRUITS = Object.freeze({
  orange: { hex: 0xe8872a, r: 0.085 },
  lemon: { hex: 0xf0cd3a, r: 0.07, tall: 1.25 },
  apple: { hex: 0xb9302b, r: 0.08, top: 0x5a3a20 },
  pear: { hex: 0xa9b83e, r: 0.075, tall: 1.35, top: 0x5a3a20 },
  artichoke: { hex: 0x6d8f4e, r: 0.09, tall: 1.1, top: 0x9fbf6a },
  plum: { hex: 0x6a3568, r: 0.065 },
  pumpkin: { hex: 0xdf7a26, r: 0.17, tall: 0.72, top: 0x5f7a36 },
} as const satisfies Readonly<Record<string, Fruit>>);

function one(b: PlaceBuilder, at: Point, { hex, r, tall = 1, top }: Fruit, n: number): void {
  const [x, y, z] = at;
  const paint = { hex: toned(hex, 0.88 + ((n * 7) % 5) * 0.05) };
  b.at(x, y, z, n * 1.7, () => {
    ball(b, 0, 0, 0, [r, r * tall, r], paint, 6, 3);
    if (top === undefined) return;
    b.triangle([-r * 0.2, r * tall * 0.9, 0], [r * 0.2, r * tall * 0.9, 0], [0, r * tall * 1.3, 0.01], { hex: top }); // prettier-ignore
    b.triangle([r * 0.2, r * tall * 0.9, 0], [-r * 0.2, r * tall * 0.9, 0], [0, r * tall * 1.3, 0.01], { hex: top }); // prettier-ignore
  });
}

/**
 * A mountain of one fruit, `columns` by `rows` at its foot and a ridge or a peak at the top.
 * Only what can be seen of it is there.
 */
export function mountain(
  b: PlaceBuilder,
  fruit: Fruit,
  [x, y, z]: Point,
  columns: number,
  rows: number,
): void {
  const step = fruit.r * 1.86;
  const high = fruit.r * (fruit.tall ?? 1) * 1.32;
  let n = 0;
  for (let layer = 0; layer < Math.min(columns, rows); layer += 1) {
    const [wide, deep] = [columns - layer, rows - layer];
    for (let i = 0; i < wide; i += 1) {
      for (let j = 0; j < deep; j += 1) {
        n += 1;
        const isOutside = i === 0 || j === 0 || i === wide - 1 || j === deep - 1;
        if (!isOutside) continue;
        const at: Point = [
          x + (i - (wide - 1) / 2) * step,
          y + fruit.r * 0.8 + layer * high,
          z + (j - (deep - 1) / 2) * step,
        ];
        one(b, at, fruit, n + layer * 3);
      }
    }
  }
}

/** What a mountain stands on, so that no gap in it shows the floor. */
export function tray(b: PlaceBuilder, x: number, y: number, z: number, w: number, d: number): void {
  b.box(x, y, z, w, 0.07, d, { hex: DARK_WOOD });
}

/** Half of a fruit, for the ones that lie in a crate up to their middle. */
function half(b: PlaceBuilder, [x, y, z]: Point, r: number, tall: number, paint: Paint): void {
  const sides = 5;
  const [waist, up] = [r * 0.78, r * tall * 0.62];
  const peak: Point = [x, y + r * tall, z];
  const ring = (i: number, out: number, high: number): Point => {
    const turn = ((i - 0.5) / sides) * Math.PI * 2;
    return [x + Math.sin(turn) * out, y + high, z + Math.cos(turn) * out];
  };
  // The crate leans back against the shop: nobody sees the far side of one, only over it.
  for (const i of [-1, 0, 1]) {
    b.quad(ring(i, r, 0), ring(i + 1, r, 0), ring(i + 1, waist, up), ring(i, waist, up), paint);
    b.triangle(ring(i, waist, up), ring(i + 1, waist, up), peak, paint);
  }
  b.triangle(ring(2, waist, up), ring(4, waist, up), peak, paint);
}

/** A crate leaning towards whoever looks at it, which is local +z, `across` by `down` full. */
export function crate(
  b: PlaceBuilder,
  fruit: Fruit,
  w: number,
  across: number,
  down: number,
  n: number,
): void {
  const [d, lean, side] = [0.42, 0.2, 0.17];
  const wood = { hex: n % 2 === 0 ? WOOD : 0xb27c42 };
  b.box(0, 0, d / 2, w, side, 0.02, wood);
  for (const x of [-w / 2, w / 2]) {
    b.quad([x, 0, d / 2], [x, 0, -d / 2], [x, side + lean, -d / 2], [x, side, d / 2], wood);
    b.quad([x, 0, -d / 2], [x, 0, d / 2], [x, side, d / 2], [x, side + lean, -d / 2], wood);
  }
  const under = side - 0.05;
  const at = (x: number, z: number): Point => [x, under + ((d / 2 - z) / d) * lean, z];
  b.quad(at(-w / 2, d / 2), at(w / 2, d / 2), at(w / 2, -d / 2), at(-w / 2, -d / 2), {
    hex: toned(fruit.hex, 0.55),
  });
  for (let i = 0; i < across; i += 1) {
    for (let j = 0; j < down; j += 1) {
      const x = ((i + 0.5 + (j % 2 === 0 ? 0.14 : -0.14)) / across - 0.5) * (w - 0.04);
      const z = ((j + 0.5) / down - 0.5) * (d - 0.03);
      const paint = { hex: toned(fruit.hex, 0.92 + (((i * 3 + j * 5 + n) * 7) % 5) * 0.05) };
      half(
        b,
        at(x, z),
        Math.min(fruit.r * 1.3, (w / across) * 0.52),
        (fruit.tall ?? 1) * 1.1,
        paint,
      );
    }
  }
}

const PETALS = [0xe4573d, 0xf2b632, 0xe87aa8, 0xf7f0df, 0x8f62b5] as const;

/** One flower: five petals in a cup and what is in the middle of them. */
function bloom(b: PlaceBuilder, [x, y, z]: Point, petal: number, middle: number): void {
  const rim = (i: number): Point => {
    const turn = (i / 5) * Math.PI * 2;
    return [x + Math.sin(turn) * 0.08, y + 0.04, z + Math.cos(turn) * 0.08];
  };
  for (let i = 0; i < 5; i += 1) b.triangle([x, y - 0.03, z], rim(i + 1), rim(i), { hex: petal });
  b.triangle(rim(0), rim(1), rim(2), { hex: petal });
  b.quad(rim(0), rim(2), rim(3), rim(4), { hex: middle });
}

/** A bucket of cut flowers, one kind to a bucket. */
export function bucket(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  n: number,
  many = 6,
): void {
  b.at(x, y, z, n * 0.8, () => {
    b.tin(0, 0, 0, 0.12, 0.16, 0.3, { hex: 0x9aa7a8 }, { sides: 6, top: { hex: 0x2f4a2c } });
    const petal = PETALS[n % PETALS.length] ?? 0xe4573d;
    for (let i = 0; i < many; i += 1) {
      const turn = i * 2.4;
      const out = i === 0 ? 0 : 0.1 + (i % 3) * 0.045;
      const up = 0.62 + ((i * 5) % 4) * 0.055 - out * 0.4;
      const [px, pz] = [Math.sin(turn) * out, Math.cos(turn) * out];
      const green = { hex: i % 2 === 0 ? 0x4f8a45 : 0x3c6f3a };
      strut(b, [px * 0.4, 0.28, pz * 0.4], [px, up, pz], 0.022, green, 3);
      bloom(b, [px, up, pz], toned(petal, 0.9 + (i % 3) * 0.07), n % 5 === 3 ? 0xf0c040 : toned(petal, 0.7)); // prettier-ignore
    }
  });
}
