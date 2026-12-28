/** Trees and palms made of a few triangles each, for the streets and the park of the south Mission. */

import type { Shape } from '../airport/shape.js';

const TRUNK = 0x5d4a38;
const LEAVES: readonly number[] = Object.freeze([0x4f7347, 0x5f8450, 0x6b8f55, 0x43653f]);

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
