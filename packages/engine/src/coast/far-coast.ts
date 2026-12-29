/** The point at the end of the city from farther off: its rock, the house on it, and what stands in the sea. */

import { FAR, FarShape, type Point } from '../bay/far-shape.js';
import { CLIFF_HOUSE, MILE_ROCK, SEA_ROCKS, type Box, type SeaRock } from './coast-plan.js';
import { blend, chance, shade } from './part.js';

const STONE = 0x6f6353;
const LIME = 0xd9d5c6;
const OCHRE = 0x8f7a55;
const CREAM = 0xe6dfcd;
const GLASS = 0x7fa3b4;

/** Every twelve metres of the rock over the tunnel, in metres, from north to south. */
const ROCK: readonly (readonly number[])[] = Object.freeze([
  [-1, -1, -1, 3, 9, 10, 12, 16, 21, 27, 30],
  [-1, 2, 4, 9, 13, 15, 17, 18, 23, 28, 30],
  [-1, 3, 6, 11, 15, 18, 19, 23, 27, 30, 31],
  [-1, 3, 8, 12, 15, 18, 20, 23, 26, 28, 28],
  [-1, -1, 5, 7, 10, 13, 15, 17, 19, 21, 22],
  [-1, -1, -1, 1, 2, 2, 2, 2, 2, 5, 12],
]);

export function farCoast(): FarShape {
  const shape = new FarShape();
  const corner = (at: Point, hex: number): number => shape.corner(at, hex, FAR.land, 1);
  const face = (a: Point, b: Point, c: Point, hex: number): void =>
    shape.tri(corner(a, hex), corner(b, hex), corner(c, hex));
  const crate = (
    { x0, z0, x1, z1 }: Box,
    low: number,
    high: number,
    hex: number,
    top = hex,
  ): void => {
    // prettier-ignore
    const ring: readonly (readonly [number, number])[] = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]]; // prettier-ignore
    ring.forEach(([x, z], n) => {
      const [u, v] = ring[(n + 1) % 4]!;
      const ink = shade(hex, n % 2 === 0 ? 1 : 0.86);
      face([x, low, z], [u, low, v], [u, high, v], ink);
      face([x, low, z], [u, high, v], [x, high, z], ink);
    });
    face([x0, high, z1], [x1, high, z1], [x1, high, z0], top);
    face([x0, high, z1], [x1, high, z0], [x0, high, z0], top);
  };
  const heap = ({ x, z, rx, rz, high, white }: SeaRock, seed: number): void => {
    const SIDES = 7;
    const ring = (y: number, k: number): Point[] =>
      Array.from({ length: SIDES }, (_, n) => {
        const turn = (-n / SIDES) * Math.PI * 2;
        const r = k * (0.78 + 0.4 * chance(seed + n));
        return [x + Math.cos(turn) * rx * r, y, z + Math.sin(turn) * rz * r];
      });
    const [foot, waist] = [ring(-1, 1), ring(high * 0.62, 0.72)];
    foot.forEach((a, n) => {
      const next = (n + 1) % SIDES;
      const ink = shade(STONE, 0.75 + 0.3 * chance(seed + n * 3));
      face(a, foot[next]!, waist[next]!, ink);
      face(a, waist[next]!, waist[n]!, ink);
      face(waist[n]!, waist[next]!, [x, high, z], blend(ink, LIME, white));
    });
  };

  ROCK.forEach((row, r) => {
    const below = ROCK[r + 1];
    if (below === undefined) return;
    row.forEach((_, c) => {
      if (row[c + 1] === undefined) return;
      const at = (i: number, j: number): Point => [-8412 + i * 12, (j === r ? row : below)[i]!, -276 + j * 13.6]; // prettier-ignore
      const ink = shade(OCHRE, 0.8 + 0.3 * chance(r * 13 + c));
      face(at(c, r), at(c, r + 1), at(c + 1, r + 1), ink);
      face(at(c, r), at(c + 1, r + 1), at(c + 1, r), shade(ink, 0.93));
    });
  });
  SEA_ROCKS.forEach(heap);
  heap({ ...MILE_ROCK, rx: 15, rz: 13, high: 6, white: 0.1 }, 77);
  crate({ x0: MILE_ROCK.x - 6, z0: MILE_ROCK.z - 6, x1: MILE_ROCK.x + 6, z1: MILE_ROCK.z + 6 }, 5, 12, CREAM); // prettier-ignore
  const { body, wing, terrace, floorY, terraceY } = CLIFF_HOUSE;
  crate(body, 14, floorY + 9.6, CREAM, 0xb9b3a4);
  crate(wing, 14, floorY + 8.6, GLASS, 0xb9b3a4);
  crate(terrace, 8, terraceY, 0xbdb09a);
  return shape;
}
