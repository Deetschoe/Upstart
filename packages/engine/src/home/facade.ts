/**
 * The front of the player's house, drawn into the district's own mesh: two bay windows over a
 * shop, and the narrow door beside it that leads up to the flats.
 *
 * The windows are the wall shader's, so they are lit and curtained like everybody else's. What
 * is modelled is everything that throws a shadow. Every number is metres along the front from
 * its northern end, and metres out from the wall.
 */

import { SKIN, type Shape } from '../airport/shape.js';
import type { House } from '../district/place.js';
import { FRONT, KEYPAD } from './site.js';

type At = (along: number, out: number) => readonly [number, number];
type Point = readonly [number, number, number];

const CREAM = 0xf3ead6;
const SHADE = 0xd9ccb2;
const GOLD = 0xd9a441;
const TIMBER = 0x3a2a24;
const DOOR = 0xb4452f;
const STONE = 0xa8a297;
const STEEL = 0x8f979b;
const LIT = 0xffd9a0;
const KEYS = 0x9fe8d8;
const PAPER = 0xf9e06a;
const INK = 0x273a68;
const IRON = 0x25272b;
const LEAVES = 0x4f8a4c;

/** As the wall shader cuts a shop of three floors: `cityWall` in render/city-shader.ts. */
const GROUND_M = 4.1;
const PARAPET_M = 0.95;
const COLUMNS = 3;
/** 1234 in somebody's hand, as strokes from corner to corner: `u` over the note, `v` up it. */
const CODE_STROKES: readonly (readonly [number, number, number, number])[] = Object.freeze([
  [0.09, 0.66, 0.15, 0.82],
  [0.15, 0.82, 0.14, 0.18],
  [0.28, 0.68, 0.36, 0.82],
  [0.36, 0.82, 0.44, 0.66],
  [0.44, 0.66, 0.28, 0.2],
  [0.28, 0.2, 0.46, 0.22],
  [0.53, 0.8, 0.68, 0.78],
  [0.68, 0.78, 0.6, 0.54],
  [0.6, 0.54, 0.69, 0.36],
  [0.69, 0.36, 0.53, 0.2],
  [0.8, 0.82, 0.76, 0.44],
  [0.76, 0.44, 0.94, 0.46],
  [0.88, 0.72, 0.87, 0.16],
]);
/** Half of a bay at the wall and at its face, and how far that stands out. */
const BAY = Object.freeze({ half: 1.34, inner: 0.8, out: 0.86 });

export function drawHome(shape: Shape, house: House, at: At, facing: number): void {
  const { lot, floorY, topY } = house;
  const { wide, colour, seed } = lot;
  const top = topY - floorY;
  const roof = top - PARAPET_M;
  const storey = (roof - GROUND_M) / 2;
  const pitch = wide / COLUMNS;

  const point = (along: number, y: number, out: number): Point => {
    const [x, z] = at(along, out);
    return [x, floorY + y, z];
  };
  /** Standing on `y`, from `out` metres off the wall outwards. */
  const box = (
    along: number,
    y: number,
    out: number,
    w: number,
    h: number,
    d: number,
    hex: number,
    skin: number = SKIN.plain,
  ): void => {
    const [x, z] = at(along, out + d / 2);
    shape.box(x, floorY + y, z, w, h, d, hex, skin, facing, y > 1.6);
  };

  /** Two rounds of corners, one over the other, from left to right as the street sees them. */
  const skirt = (
    middle: number,
    y0: number,
    grow0: number,
    y1: number,
    grow1: number,
    hex: number,
  ): void => {
    const ring = (y: number, grow: number): readonly Point[] => [
      point(middle - BAY.half - grow, y, 0),
      point(middle - BAY.inner - grow * 0.6, y, BAY.out + grow),
      point(middle + BAY.inner + grow * 0.6, y, BAY.out + grow),
      point(middle + BAY.half + grow, y, 0),
    ];
    const [low, high] = [ring(y0, grow0), ring(y1, grow1)];
    for (let n = 0; n < 3; n += 1) {
      const [a, b, c, d] = [low[n], low[n + 1], high[n + 1], high[n]];
      if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
      shape.quad(a, b, c, d, hex);
    }
    const lid = ([a, b, c, d]: readonly Point[], up: boolean): void => {
      if (a === undefined || b === undefined || c === undefined || d === undefined) return;
      if (up) shape.quad(a, b, c, d, hex);
      else shape.quad(a, d, c, b, hex);
    };
    lid(low, false);
    lid(high, true);
  };

  /** One face of a bay, with the wall shader's window in it: `u` runs over a column of the wall. */
  const pane = (from: Point, to: Point, u0: number, u1: number): void => {
    const put = (p: Point, u: number, y: number): void => {
      shape.corner(p[0], floorY + y, p[2], colour, SKIN.shop, u, y, wide, top, seed);
    };
    put(from, u0, GROUND_M);
    put(to, u1, GROUND_M);
    put(to, u1, roof);
    put(from, u0, GROUND_M);
    put(to, u1, roof);
    put(from, u0, roof);
  };

  for (const column of [0, COLUMNS - 1]) {
    const middle = (column + 0.5) * pitch;
    const corners = [
      point(middle - BAY.half, 0, 0),
      point(middle - BAY.inner, 0, BAY.out),
      point(middle + BAY.inner, 0, BAY.out),
      point(middle + BAY.half, 0, 0),
    ] as const;
    pane(corners[0], corners[1], column * pitch, (column + 1) * pitch);
    pane(corners[1], corners[2], middle - BAY.inner, middle + BAY.inner);
    pane(corners[2], corners[3], column * pitch, (column + 1) * pitch);
    // The corbel it rests on, a sill under each floor's windows, and a little roof of its own.
    skirt(middle, GROUND_M - 0.55, -0.42, GROUND_M - 0.1, 0.02, SHADE);
    skirt(middle, GROUND_M - 0.1, 0.1, GROUND_M + 0.08, 0.1, CREAM);
    for (const floor of [0, 1]) {
      const y = GROUND_M + storey * floor;
      if (floor > 0) skirt(middle, y - 0.06, 0.08, y + 0.1, 0.08, CREAM);
      for (const side of [-1, 1]) {
        const along = middle + side * (BAY.inner - 0.02);
        box(along, y + 0.1, BAY.out - 0.03, 0.13, storey - 0.16, 0.1, CREAM);
        // A raised panel and its rosette, under the glass.
        box(middle + side * 0.36, y + 0.2, BAY.out, 0.5, 0.3, 0.05, CREAM);
        box(middle + side * 0.36, y + 0.27, BAY.out + 0.05, 0.16, 0.16, 0.025, GOLD);
      }
    }
    skirt(middle, roof - 0.32, 0.05, roof - 0.12, 0.05, GOLD);
    skirt(middle, roof - 0.12, 0.12, roof + 0.08, 0.3, CREAM);
    skirt(middle, roof + 0.08, 0.3, roof + 0.2, 0.3, SHADE);
  }

  fireEscape();

  /** In the middle, between the bays: a balcony on each floor and ladders, all of black iron. */
  function fireEscape(): void {
    const middle = wide / 2;
    const [half, deep] = [1.08, 0.82];
    for (const floor of [0, 1]) {
      const y = GROUND_M + storey * floor + 0.16;
      for (let n = 0; n < 5; n += 1) box(middle, y, 0.04 + n * 0.17, half * 2, 0.04, 0.1, IRON);
      for (const rail of [0.4, 0.88]) {
        box(middle, y + rail, deep, half * 2, 0.045, 0.045, IRON);
        for (const side of [-1, 1]) {
          box(middle + side * half, y + rail, 0.02, 0.045, 0.045, deep, IRON);
        }
      }
      for (let n = 0; n <= 8; n += 1) {
        const isPost = n % 8 === 0;
        const w = isPost ? 0.055 : 0.026;
        box(middle + (n / 4 - 1) * half, y, deep, w, 0.9, w, IRON);
      }
      // What holds it up, and a pot that somebody waters.
      for (const side of [-1, 1]) box(middle + side * 0.9, y - 0.3, 0, 0.05, 0.3, 0.42, IRON);
      box(middle - 0.74, y + 0.04, 0.5, 0.26, 0.22, 0.26, 0xb7643f);
      box(middle - 0.74, y + 0.26, 0.47, 0.34, 0.26, 0.32, LEAVES);
    }
    // From the upper one to the lower, and what hangs under that until it is needed.
    const ladder = (from: number, to: number): void => {
      for (const side of [-0.17, 0.17]) box(middle + 0.72 + side, from, 0.56, 0.035, to - from, 0.035, IRON); // prettier-ignore
      for (let y = from + 0.15; y < to; y += 0.3) box(middle + 0.72, y, 0.56, 0.34, 0.028, 0.028, IRON); // prettier-ignore
    };
    ladder(GROUND_M + 0.2, GROUND_M + storey + 1.06);
  }

  // The cornice: a frieze, a row of teeth, brackets, and the shelf they carry.
  box(wide / 2, roof + 0.2, 0, wide, 0.32, 0.16, colour);
  for (let along = 0.24; along < wide; along += 0.34) {
    box(along, roof + 0.38, 0.16, 0.17, 0.14, 0.14, CREAM);
  }
  for (const along of [0.16, pitch, pitch * 2, wide - 0.16]) {
    box(along, roof + 0.12, 0.1, 0.2, 0.42, 0.42, CREAM);
  }
  box(wide / 2, roof + 0.52, 0, wide, 0.14, 0.62, CREAM);
  box(wide / 2, roof + 0.66, 0, wide, 0.1, 0.72, GOLD);
  box(wide / 2, roof + 0.76, 0, wide, 0.34, 0.2, SHADE);
  sunrise(roof + 1.1);

  /** Over the middle of it, half a sun. It is what one looks for from the other end of the block. */
  function sunrise(y: number): void {
    const middle = wide / 2;
    box(middle, y, 0, 3, 0.12, 0.34, CREAM);
    const rim = (n: number, r: number, out: number): Point => {
      const angle = Math.PI * (1 - n / 12);
      return point(middle + Math.cos(angle) * r, y + 0.12 + Math.sin(angle) * r, out);
    };
    const middleOf = (out: number): Point => point(middle, y + 0.12, out);
    for (let n = 0; n < 12; n += 1) {
      const ray = n % 2 === 0 ? GOLD : CREAM;
      shape.tri(middleOf(0.2), rim(n + 1, 1.12, 0.2), rim(n, 1.12, 0.2), ray);
      shape.tri(middleOf(0.05), rim(n, 1.12, 0.05), rim(n + 1, 1.12, 0.05), SHADE);
      shape.quad(rim(n, 1.12, 0.05), rim(n, 1.12, 0.26), rim(n + 1, 1.12, 0.26), rim(n + 1, 1.12, 0.05), CREAM); // prettier-ignore
      shape.tri(middleOf(0.27), rim(n + 1, 0.4, 0.23), rim(n, 0.4, 0.23), GOLD);
    }
    for (const side of [-1, 1]) {
      box(middle + side * (wide / 2 - 0.2), y - 0.34, 0, 0.36, 0.7, 0.3, CREAM);
      box(middle + side * (wide / 2 - 0.2), y + 0.36, 0.03, 0.24, 0.22, 0.24, GOLD);
    }
  }

  // Over the shop and the door, one beam of dark wood; under it three posts.
  box(wide / 2, 3.46, 0, wide, 0.16, 0.44, TIMBER);
  box(wide / 2, 3.62, 0, wide, 0.4, 0.2, colour);
  box(wide / 2, 3.62, 0.2, wide, 0.05, 0.08, GOLD);
  const leftOfDoor = (FRONT.shop + FRONT.shopWide / 2 + FRONT.door - 0.6) / 2;
  box(0.11, -0.9, 0, 0.22, 4.4, 0.3, colour);
  box(leftOfDoor, -0.9, 0, 0.5, 4.4, 0.34, colour);
  box(leftOfDoor, 0, 0.34, 0.34, 0.5, 0.04, CREAM);
  const right = FRONT.door + 0.6;
  box((right + wide) / 2, -0.9, 0, wide - right, 4.4, 0.34, colour);

  entrance();

  /** Deep between its posts: a red door with a pane in it, a fanlight, a step and a lamp. */
  function entrance(): void {
    const middle = FRONT.door;
    box(middle, -0.9, 0, 1.3, 0.92, 0.72, STONE);
    box(middle, 0.02, 0.02, 1.2, 3.44, 0.05, TIMBER);
    for (const side of [-1, 1]) box(middle + side * 0.56, 0.02, 0.07, 0.09, 3.4, 0.2, CREAM);
    box(middle, 2.36, 0.07, 1.1, 0.12, 0.2, CREAM);
    box(middle, 3.2, 0.07, 1.1, 0.26, 0.2, CREAM);
    for (const along of [-0.34, 0, 0.34]) {
      box(middle + along, 2.52, 0.07, 0.3, 0.64, 0.03, LIT, SKIN.sign);
    }
    // A little house on the lit glass over the door: this one is somebody's, and not a shop's.
    shape.quad(
      point(middle - 0.33, 2.84, 0.115),
      point(middle + 0.33, 2.84, 0.115),
      point(middle + 0.02, 3.12, 0.115),
      point(middle - 0.02, 3.12, 0.115),
      TIMBER,
    );
    box(middle, 2.58, 0.1, 0.46, 0.27, 0.015, TIMBER);
    box(middle, 2.58, 0.115, 0.11, 0.17, 0.006, LIT, SKIN.sign);
    box(middle, 0.04, 0.07, 1, 2.3, 0.05, DOOR);
    box(middle, 1.2, 0.12, 0.56, 0.9, 0.02, LIT, SKIN.sign);
    for (const y of [1.18, 1.64, 2.08]) box(middle, y, 0.12, 0.6, 0.04, 0.04, DOOR);
    for (const along of [-0.29, 0, 0.29]) box(middle + along, 1.2, 0.12, 0.04, 0.9, 0.04, DOOR);
    box(middle, 0.2, 0.12, 0.62, 0.74, 0.02, 0x9a3826);
    box(middle, 0.06, 0.12, 0.9, 0.12, 0.02, GOLD);
    box(middle + 0.4, 0.98, 0.12, 0.05, 0.3, 0.07, GOLD);
    box(middle, 0.86, 0.12, 0.34, 0.08, 0.03, GOLD);
    // The lamp, on the post.
    box(middle + 0.8, 2.34, 0.34, 0.07, 0.07, 0.2, TIMBER);
    box(middle + 0.8, 1.98, 0.42, 0.2, 0.32, 0.2, LIT, SKIN.sign);
    box(middle + 0.8, 2.3, 0.4, 0.26, 0.07, 0.26, TIMBER);
    box(middle + 0.8, 1.94, 0.4, 0.24, 0.05, 0.24, TIMBER);
    keypad(middle + KEYPAD.along);
    note(middle + KEYPAD.along);
  }

  /** Over the keys, so that the code is read from the pavement before anybody asks for it. */
  function note(along: number): void {
    const [w, h, y] = [0.4, 0.22, KEYPAD.y + 0.25];
    box(along, y, 0.34, w, h, 0.02, PAPER, SKIN.sign);
    const pen = 0.011;
    for (const [u0, v0, u1, v1] of CODE_STROKES) {
      const [x0, y0] = [along + (u0 - 0.5) * w, y + v0 * h];
      const [x1, y1] = [along + (u1 - 0.5) * w, y + v1 * h];
      const long = Math.hypot(x1 - x0, y1 - y0);
      const [dx, dy] = [((x1 - x0) / long) * pen, ((y1 - y0) / long) * pen];
      shape.quad(
        point(x0 - dx + dy, y0 - dy - dx, 0.368),
        point(x1 + dx + dy, y1 + dy - dx, 0.368),
        point(x1 + dx - dy, y1 + dy + dx, 0.368),
        point(x0 - dx - dy, y0 - dy + dx, 0.368),
        INK,
      );
    }
  }

  function keypad(along: number): void {
    const y = KEYPAD.y;
    box(along, y - 0.2, 0.34, 0.26, 0.4, 0.05, STEEL);
    box(along, y + 0.09, 0.39, 0.2, 0.06, 0.012, 0x1f3a34, SKIN.sign);
    for (let n = 0; n < 12; n += 1) {
      const [column, row] = [n % 3, Math.floor(n / 3)];
      box(along + (column - 1) * 0.068, y + 0.02 - row * 0.056, 0.39, 0.05, 0.042, 0.016, KEYS, SKIN.sign); // prettier-ignore
    }
  }
}
