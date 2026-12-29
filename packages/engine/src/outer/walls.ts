/**
 * The measurements along every wall, which the painter needs for its windows and doors, are
 * 40 % of what a square weighs once it is packed. They follow from where the corners are, so the
 * bake leaves them out of the file and the game works them out again: 2 ms for a square of houses.
 */
import { SF_SURFACE } from '../render/sf-shader.js';

export interface WallMesh {
  readonly indices: ArrayLike<number>;
  /** Three to a vertex, up is the second, in whole steps of {@link stepM}. */
  readonly positions: ArrayLike<number>;
  readonly stepM: number;
  /** Four to a vertex, and the kind is the first. */
  readonly surface: ArrayLike<number>;
  /** Four to a vertex, in centimetres. This is what gets written. */
  readonly facade: Uint16Array;
}

const MAX_CM = 65_535;

const isWall = (surface: ArrayLike<number>, vertex: number): boolean =>
  surface[vertex * 4] === SF_SURFACE.home || surface[vertex * 4] === SF_SURFACE.shop;

/** A copy without what {@link measureWalls} can find out. Lawns and paving keep theirs. */
export function withoutWalls(facade: Uint16Array, surface: ArrayLike<number>): Uint16Array {
  return facade.map((value, at) => (isWall(surface, at >> 2) ? 0 : value));
}

/** Along the wall, its length, down from its top and its height, as `paintLayer` has them. */
export function measureWalls({ indices, positions, stepM, surface, facade }: WallMesh): void {
  const cm = stepM * 100;
  const foot = new Float32Array(facade.length / 4).fill(-Infinity);
  const height = (vertex: number): number => positions[vertex * 3 + 1]!;

  // One of a wall's two triangles touches the ground at one end only, and learns of the other
  // through the corners they share.
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]!;
    if (!isWall(surface, a)) {
      continue;
    }
    const b = indices[i + 1]!;
    const c = indices[i + 2]!;
    const top = Math.max(height(a), height(b), height(c));
    let ground = -Infinity;
    if (height(a) < top) ground = Math.max(ground, height(a));
    if (height(b) < top) ground = Math.max(ground, height(b));
    if (height(c) < top) ground = Math.max(ground, height(c));
    foot[a] = Math.max(foot[a]!, ground);
    foot[b] = Math.max(foot[b]!, ground);
    foot[c] = Math.max(foot[c]!, ground);
  }

  // The corner farthest west, then south, is where the wall starts for both its triangles.
  const before = (one: number, other: number): boolean => {
    const dx = positions[one * 3]! - positions[other * 3]!;
    return dx < 0 || (dx === 0 && positions[one * 3 + 2]! > positions[other * 3 + 2]!);
  };
  const between = (one: number, other: number): number =>
    Math.hypot(
      positions[one * 3]! - positions[other * 3]!,
      positions[one * 3 + 2]! - positions[other * 3 + 2]!,
    );
  const write = (at: number, steps: number): void => {
    facade[at] = Math.min(MAX_CM, Math.max(0, Math.round(steps * cm)));
  };
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]!;
    if (!isWall(surface, a)) {
      continue;
    }
    const b = indices[i + 1]!;
    const c = indices[i + 2]!;
    const top = Math.max(height(a), height(b), height(c));
    const ground = Math.max(foot[a]!, foot[b]!, foot[c]!);
    let from = before(b, a) ? b : a;
    from = before(c, from) ? c : from;
    let to = before(a, b) ? b : a;
    to = before(to, c) ? c : to;
    const run = between(from, to);
    for (let corner = i; corner < i + 3; corner += 1) {
      const vertex = indices[corner]!;
      write(vertex * 4, between(from, vertex));
      write(vertex * 4 + 1, run);
      write(vertex * 4 + 2, top - height(vertex));
      write(vertex * 4 + 3, top - ground);
    }
  }
}
