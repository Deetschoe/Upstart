/**
 * What is in the telescope: Saturn as it looks in a good one on a still night. Small, gold and
 * very sharp, with the gap in its rings, its shadow across them and three of its moons.
 *
 * Flat, in units of the round picture's radius, and painted from the back to the front: the
 * material draws triangles in the order they come. No atmosphere, no nebula, no glow: what makes
 * people step back is how plain it is.
 */

import { BufferAttribute, BufferGeometry, Color } from 'three';

import { hash2 } from '../airport/hash.js';

/** The night in the tube is not quite black, which is how the round edge can be seen at all. */
export const NIGHT = 0x070a12;
const PLANET_R = 0.112;
const FLAT = 0.905;
/** How far the rings are open: the short way of their oval by the long one. */
const OPEN = 0.36;
const LEANS = -0.27;

/** Ring edges in planet radii, and what each is like. */
const RINGS: readonly (readonly [from: number, to: number, hex: number])[] = Object.freeze([
  [1.24, 1.52, 0x4a4030],
  [1.525, 1.62, 0x9d8a66],
  [1.62, 1.8, 0xd3bf94],
  [1.8, 1.94, 0xe6d6ae],
  [2.03, 2.15, 0xa99775],
  [2.15, 2.21, 0x9a8a6a],
  [2.225, 2.27, 0x8d7d60],
]);
/** From the south pole to the north one, by the sine of the latitude. */
const BELTS: readonly (readonly [at: number, hex: number])[] = Object.freeze([
  [-1, 0x8a7448],
  [-0.8, 0xa88f5c],
  [-0.62, 0xc9ad72],
  [-0.45, 0xb08f56],
  [-0.32, 0xd9bd82],
  [-0.12, 0xf0dca8],
  [0.1, 0xf6e6b8],
  [0.24, 0xd2ae6c],
  [0.36, 0xe6cb8f],
  [0.55, 0xbf9f62],
  [0.75, 0xa58a55],
  [1, 0x7d6c48],
]);
const MOONS: readonly (readonly [x: number, y: number, r: number, hex: number])[] = Object.freeze([
  [-0.66, 0.13, 0.0085, 0xe8c78c],
  [0.4, -0.13, 0.0058, 0xd9d6cc],
  [0.31, 0.105, 0.0046, 0xb9b8b4],
]);

export function saturnGeometry(): BufferGeometry {
  const at: number[] = [];
  const paint: number[] = [];
  const colour = new Color();
  const corner = (x: number, y: number, hex: number, by = 1): void => {
    at.push(x, y, 0);
    colour.setHex(hex);
    paint.push(colour.r * by, colour.g * by, colour.b * by);
  };
  const [cos, sin] = [Math.cos(LEANS), Math.sin(LEANS)];
  /** From Saturn's own upright, in its radii, to the picture. */
  const put = (x: number, y: number, hex: number, by = 1): void => {
    corner((x * cos - y * sin) * PLANET_R, (x * sin + y * cos) * PLANET_R, hex, by);
  };
  const disc = (x: number, y: number, r: number, hex: number, by: number, sides: number): void => {
    for (let n = 0; n < sides; n += 1) {
      const [a, b] = [(n / sides) * Math.PI * 2, ((n + 1) / sides) * Math.PI * 2];
      corner(x, y, hex, by);
      corner(x + Math.cos(a) * r, y + Math.sin(a) * r, hex, by);
      corner(x + Math.cos(b) * r, y + Math.sin(b) * r, hex, by);
    }
  };

  // The night, wide enough to stay behind everything while Saturn goes by, and faint stars in it.
  disc(0, 0, 6, NIGHT, 1, 24);
  for (let n = 0; n < 34; n += 1) {
    const [x, y] = [(hash2(n, 1) - 0.5) * 4.4, (hash2(n, 2) - 0.5) * 3.4];
    if (Math.hypot(x, y) < 0.34) continue;
    const bright = 0.12 + hash2(n, 3) ** 3 * 0.75;
    disc(x, y, 0.0022 + bright * 0.0035, hash2(n, 4) < 0.3 ? 0xffd9b0 : 0xdfe8ff, bright, 6);
  }
  for (const [x, y, r, hex] of MOONS) disc(x, y, r, hex, 1, 14);

  const STEPS = 144;
  const half = (side: 1 | -1): void => {
    for (const [from, to, hex] of RINGS) {
      for (let n = 0; n < STEPS; n += 1) {
        const point = (r: number, k: number): readonly [number, number] => {
          const turn = (k / STEPS) * Math.PI;
          return [Math.cos(turn) * r, side * Math.sin(turn) * r * OPEN];
        };
        // The planet's shadow lies over the far side, a little to the left of straight behind.
        const middle = point((from + to) / 2, n + 0.5);
        const isDark = side > 0 && middle[0] < 0.62 && middle[0] > -1.13;
        const by = isDark ? 0.035 : 1;
        const [a, b, c, d] = [point(from, n), point(to, n), point(to, n + 1), point(from, n + 1)];
        // The near half runs the other way round, and would be seen from behind.
        for (const one of side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) put(...one, hex, by);
      }
    }
  };
  half(1);

  const beltAt = (s: number): number => {
    let hex = BELTS[0]?.[1] ?? 0xffffff;
    for (const [from, next] of BELTS) if (s >= from - 0.04) hex = next;
    return hex;
  };
  const [ROWS, COLUMNS] = [40, 22];
  for (let row = 0; row < ROWS; row += 1) {
    const [s0, s1] = [(row / ROWS) * 2 - 1, ((row + 1) / ROWS) * 2 - 1];
    for (let k = 0; k < COLUMNS; k += 1) {
      const point = (s: number, n: number): readonly [number, number, number, number] => {
        const t = (n / COLUMNS) * 2 - 1;
        const wide = Math.sqrt(Math.max(0, 1 - s * s));
        const x = Math.sin((t * Math.PI) / 2) * wide;
        // Darker towards its edge, more so on the side the sun is not on.
        const deep = Math.sqrt(Math.max(0, 1 - x * x - s * s));
        // The belts bend, because we look at it from a little above.
        const y = (s - (deep - 0.6) * 0.13) * FLAT;
        const inside = Math.min(1, Math.hypot(x, y / FLAT));
        const edge = 0.3 + 0.7 * Math.pow(1 - inside ** 6, 0.6);
        return [x, y, beltAt((s0 + s1) / 2), edge * (1 + x * 0.1)];
      };
      const [a, b, c, d] = [point(s0, k), point(s0, k + 1), point(s1, k + 1), point(s1, k)];
      for (const one of [a, b, c, a, c, d]) put(...one);
    }
  }
  // The shadow of the rings on it, just above where they cross.
  for (let n = 0; n < 24; n += 1) {
    const band = (k: number, r: number): readonly [number, number] => {
      const x = (k / 24) * 1.9 - 0.95;
      return [x, -Math.sqrt(Math.max(0, r * r - x * x)) * OPEN * 0.62 + 0.1];
    };
    const [a, b, c, d] = [band(n, 1.5), band(n + 1, 1.5), band(n + 1, 1.32), band(n, 1.32)];
    for (const one of [a, b, c, a, c, d]) put(...one, 0x4d3c22, 0.8);
  }
  half(-1);

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(paint), 3));
  const normals = new Float32Array(at.length);
  for (let n = 2; n < normals.length; n += 3) normals[n] = 1;
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  return geometry;
}
