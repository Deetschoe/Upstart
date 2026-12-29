/** Trees and palms made of a few triangles each, for the streets and the park of the south Mission. */

import { SKIN, type Shape } from '../airport/shape.js';

import { TURN_RAD } from './plan.js';

const TRUNK = 0x5d4a38;
const LEAVES: readonly number[] = Object.freeze([0x4f7347, 0x5f8450, 0x6b8f55, 0x43653f]);

const PLANE_LEAVES: readonly number[] = Object.freeze([0x46683c, 0x5a7f45, 0x6b9250, 0x7ba05a]);

type Ring = readonly (readonly [number, number, number])[];

function ring(x: number, y: number, z: number, wide: number, sides: number, turn: number): Ring {
  return Array.from({ length: sides }, (_unused, n) => {
    const angle = turn + (n / sides) * Math.PI * 2;
    return [x + Math.sin(angle) * wide, y, z + Math.cos(angle) * wide] as const;
  });
}

/** Round-headed, the way the city clips them: a bowl, a band and a cap. */
export function streetTree(
  shape: Shape,
  x: number,
  y: number,
  z: number,
  size: number,
  seed: number,
): void {
  shape.box(x, y - 0.3, z, 0.24 * size, 2.7 * size, 0.24 * size, TRUNK);
  const sides = 6;
  const wide = (1.7 + seed * 0.9) * size;
  const turn = seed * 9;
  const low = ring(x, y + 2.9 * size, z, wide, sides, turn);
  const high = ring(x, y + 4.4 * size, z, wide * 0.82, sides, turn + 0.4);
  const foot = [x, y + 2.1 * size, z] as const;
  const crown = [x, y + 5.7 * size, z] as const;
  const dark = LEAVES[Math.floor(seed * 40) % LEAVES.length] ?? TRUNK;
  const light = LEAVES[(Math.floor(seed * 40) + 1) % LEAVES.length] ?? TRUNK;
  for (let n = 0; n < sides; n += 1) {
    const a = low[n];
    const b = low[(n + 1) % sides];
    const c = high[n];
    const d = high[(n + 1) % sides];
    if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
    shape.tri(b, a, foot, dark);
    shape.tri(a, b, d, dark);
    shape.tri(a, d, c, light);
    shape.tri(c, d, crown, light);
  }
}

/**
 * The plane trees of a shopping street: a trunk that forks over people's heads, and three crowns
 * grown into one another, clear of the boards of the shops and up to the third floor.
 */
export function planeTree(shape: Shape, x: number, y: number, z: number, seed: number): void {
  const high = 7.6 + seed * 2.4;
  const turn = seed * 11;
  const bark = 0x7b6f5d;
  shape.box(x, y - 0.3, z, 0.26, 3.5, 0.26, bark, SKIN.plain, turn);
  // The square of iron round its foot.
  shape.box(x, y - 0.1, z, 1.15, 0.115, 1.15, 0x4b4742, SKIN.plain, TURN_RAD);
  const crowns: readonly (readonly [number, number, number, number])[] = [
    // Out from the trunk, the turn, the height of the middle, and how wide.
    [0.75, 0, high * 0.56, 1.75 + seed * 0.35],
    [0.8, 2.2, high * 0.63, 1.6],
    [0.35, 4.4, high * 0.8, 1.45 + seed * 0.3],
  ];
  crowns.forEach(([out, by, up, wide], k) => {
    const cx = x + Math.sin(turn + by) * out;
    const cz = z + Math.cos(turn + by) * out;
    const n = Math.floor(seed * 40) + k;
    if (k < 2) {
      const [fx, fz] = [(cx - x) * 0.12, (cz - z) * 0.12];
      shape.quad([x - fz, y + 2.9, z + fx], [x + fz, y + 2.9, z - fx], [cx + fz, y + up, cz - fx], [cx - fz, y + up, cz + fx], bark); // prettier-ignore
      shape.quad([x + fz, y + 2.9, z - fx], [x - fz, y + 2.9, z + fx], [cx - fz, y + up, cz + fx], [cx + fz, y + up, cz - fx], bark); // prettier-ignore
    }
    crown(shape, cx, y + up, cz, wide, 1.35 + seed * 0.3, turn + k, n);
  });
}

/** A ball of leaves: dark underneath, light where the sky is on it. */
function crown(shape: Shape, x: number, y: number, z: number, wide: number, tall: number, turn: number, n: number): void {
  const SIDES = 6;
  const under = PLANE_LEAVES[n % 3] ?? TRUNK;
  const over = PLANE_LEAVES[(n % 3) + 1] ?? TRUNK;
  const low = ring(x, y - tall * 0.35, z, wide * 0.9, SIDES, turn);
  const high = ring(x, y + tall * 0.42, z, wide * 0.78, SIDES, turn + 0.5);
  for (let k = 0; k < SIDES; k += 1) {
    const [a, b] = [low[k], low[(k + 1) % SIDES]];
    const [c, d] = [high[k], high[(k + 1) % SIDES]];
    if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
    shape.tri(b, a, [x, y - tall * 0.85, z], under);
    shape.tri(a, b, d, k % 2 === 0 ? under : over);
    shape.tri(a, d, c, over);
    shape.tri(c, d, [x, y + tall, z], over);
  }
} // prettier-ignore

/** Long grass in a planter: a few blades that lean apart, seen from both sides. */
export function tuft(shape: Shape, x: number, y: number, z: number, high: number, hex: number, turn: number): void {
  for (let k = 0; k < 5; k += 1) {
    const angle = turn + (k / 5) * Math.PI * 2;
    const [s, c] = [Math.sin(angle), Math.cos(angle)];
    const tip = [x + s * high * 0.55, y + high * (0.8 + (k % 2) * 0.35), z + c * high * 0.55] as const;
    const [a, b] = [[x - c * 0.13, y, z + s * 0.13] as const, [x + c * 0.13, y, z - s * 0.13] as const];
    shape.tri(a, b, tip, hex);
    shape.tri(b, a, tip, hex);
  }
} // prettier-ignore

/** A tall fan palm: a thin trunk, a skirt of dead leaves, and fronds that hang at their ends. */
export function palmTree(shape: Shape, x: number, y: number, z: number, seed: number): void {
  const high = 9.5 + seed * 3.5;
  const lean = (seed - 0.5) * 0.5;
  const foot = ring(x, y - 0.3, z, 0.3, 4, seed);
  const neck = ring(x + lean, y + high, z, 0.2, 4, seed);
  for (let n = 0; n < 4; n += 1) {
    const a = foot[n];
    const b = foot[(n + 1) % 4];
    const c = neck[(n + 1) % 4];
    const d = neck[n];
    if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
    shape.quad(a, b, c, d, 0x8a7a63);
  }
  const cx = x + lean;
  const top = y + high;
  const skirt = ring(cx, top - 1.5, z, 0.5, 5, seed * 3);
  for (let n = 0; n < 5; n += 1) {
    const a = skirt[n];
    const b = skirt[(n + 1) % 5];
    if (a !== undefined && b !== undefined) shape.tri(a, b, [cx, top + 0.1, z], 0x9b8455);
  }
  const FRONDS = 11;
  for (let n = 0; n < FRONDS; n += 1) {
    const angle = seed * 7 + (n / FRONDS) * Math.PI * 2;
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    const rise = n % 2 === 0 ? 0.95 : 0.25;
    const at = (out: number, side: number, up: number): readonly [number, number, number] => [
      cx + s * out + c * side,
      top + up,
      z + c * out - s * side,
    ];
    const green = n % 3 === 0 ? 0x6f8a45 : 0x567a42;
    const root = at(0, 0, 0.05);
    const left = at(1.5, 0.42, rise);
    const right = at(1.5, -0.42, rise);
    const tip = at(2.9, 0, rise - 1.25);
    // Both sides of each, since half of them are always seen from underneath.
    shape.tri(root, left, right, green);
    shape.tri(root, right, left, green);
    shape.tri(left, tip, right, green);
    shape.tri(left, right, tip, green);
  }
}
