/**
 * Takes the old ground out of the city where the cutting is laid.
 *
 * Whatever lies wholly inside goes, and what reaches over the edge is cut along it, with the paint
 * of its corners carried over to the new ones. Houses are left alone: none stands in there.
 */

import {
  BufferAttribute,
  BufferGeometry,
  InterleavedBufferAttribute,
  type Matrix4,
  Vector3,
} from 'three';

import type { Building } from '../sights/scene.js';
import { markParts } from '../world/sf-parts.js';

/** Four corners east and south, clockwise or not, that bulge nowhere inwards. */
export type Hole = readonly number[];

/** One corner of a piece: how much it has of each of the three of its triangle. */
type Share = readonly [a: number, b: number, c: number];
interface Corner {
  readonly x: number;
  readonly z: number;
  readonly share: Share;
}

const THIN_M2 = 1e-5;
/** Corners looked at between two chances to stop. Divisible by three. */
const BREATH = 6000;

function areaOf(piece: readonly Corner[]): number {
  let sum = 0;
  piece.forEach((a, i) => {
    const b = piece[(i + 1) % piece.length] ?? a;
    sum += a.x * b.z - b.x * a.z;
  });
  return sum / 2;
}

/** The part of a piece on one side of a line, `sign` says which. */
function onSide(
  piece: readonly Corner[],
  line: readonly [ax: number, az: number, bx: number, bz: number],
  sign: number,
): Corner[] {
  const [ax, az, bx, bz] = line;
  const away = ({ x, z }: Corner): number => ((bx - ax) * (z - az) - (bz - az) * (x - ax)) * sign;
  const kept: Corner[] = [];
  piece.forEach((a, i) => {
    const b = piece[(i + 1) % piece.length] ?? a;
    const [da, db] = [away(a), away(b)];
    if (da >= 0) kept.push(a);
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
      const t = da / (da - db);
      const mix = (p: number, q: number): number => p + (q - p) * t;
      kept.push({
        x: mix(a.x, b.x),
        z: mix(a.z, b.z),
        share: [
          mix(a.share[0], b.share[0]),
          mix(a.share[1], b.share[1]),
          mix(a.share[2], b.share[2]),
        ],
      });
    }
  });
  return kept.length < 3 ? [] : kept;
}

/** What is left of a piece outside of a hole, in pieces. */
function outside(piece: readonly Corner[], hole: Hole): readonly (readonly Corner[])[] {
  const left: (readonly Corner[])[] = [];
  let inner = piece;
  const corners = hole.length / 2;
  let turn = 0;
  for (let i = 0; i < corners; i += 1) {
    const j = (i + 1) % corners;
    turn += (hole[i * 2] ?? 0) * (hole[j * 2 + 1] ?? 0) - (hole[j * 2] ?? 0) * (hole[i * 2 + 1] ?? 0); // prettier-ignore
  }
  const inward = turn > 0 ? 1 : -1;
  for (let i = 0; i < corners && inner.length > 0; i += 1) {
    const j = (i + 1) % corners;
    const line = [hole[i * 2] ?? 0, hole[i * 2 + 1] ?? 0, hole[j * 2] ?? 0, hole[j * 2 + 1] ?? 0] as const; // prettier-ignore
    const out = onSide(inner, line, -inward);
    // An upright face has no area from above, and is as much there as any other.
    if (out.length > 0) left.push(out);
    inner = onSide(inner, line, inward);
  }
  return inner.length === 0 ? [piece] : left;
}

/**
 * @param isKept By the number of a triangle's first corner: whether it stays whatever it covers.
 * @returns The same city with the holes in it, `null` where nothing was in them.
 */
export function* cutting(
  whole: BufferGeometry,
  toWorld: Matrix4,
  holes: readonly Hole[],
  isKept: (corner: number) => boolean,
): Building<BufferGeometry | null> {
  const position = whole.getAttribute('position');
  const index = whole.getIndex();
  const count = index?.count ?? position.count;
  const boxes = holes.map((hole) => {
    const xs = hole.filter((_, i) => i % 2 === 0);
    const zs = hole.filter((_, i) => i % 2 === 1);
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) }; // prettier-ignore
  });
  const all = {
    minX: Math.min(...boxes.map(({ minX }) => minX)),
    maxX: Math.max(...boxes.map(({ maxX }) => maxX)),
    minZ: Math.min(...boxes.map(({ minZ }) => minZ)),
    maxZ: Math.max(...boxes.map(({ maxZ }) => maxZ)),
  };
  const at = new Vector3();
  const placeX = new Float64Array(position.count);
  const placeZ = new Float64Array(position.count);
  for (let i = 0; i < position.count; i += 1) {
    at.fromBufferAttribute(position, i).applyMatrix4(toWorld);
    placeX[i] = at.x;
    placeZ[i] = at.z;
    if (i % BREATH === BREATH - 1) yield;
  }

  const kept: number[] = [];
  /** New corners: the three old ones each lies between, and its share of them. */
  const made: { readonly of: readonly [number, number, number]; readonly share: Share }[] = [];
  let isCut = false;
  for (let i = 0; i + 2 < count; i += 3) {
    if (i % BREATH === 0) yield;
    const of = [0, 1, 2].map((n) => index?.getX(i + n) ?? i + n) as [number, number, number];
    const xs = of.map((corner) => placeX[corner] ?? 0) as [number, number, number];
    const zs = of.map((corner) => placeZ[corner] ?? 0) as [number, number, number];
    const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
    const [minZ, maxZ] = [Math.min(...zs), Math.max(...zs)];
    const isOver = (box: typeof all): boolean =>
      maxX > box.minX && minX < box.maxX && maxZ > box.minZ && minZ < box.maxZ;
    if (!isOver(all) || isKept(of[0])) {
      kept.push(...of);
      continue;
    }
    let pieces: readonly (readonly Corner[])[] = [
      of.map((_, n) => ({
        x: xs[n] ?? 0,
        z: zs[n] ?? 0,
        share: [n === 0 ? 1 : 0, n === 1 ? 1 : 0, n === 2 ? 1 : 0] as const,
      })),
    ];
    const [uncut] = pieces;
    holes.forEach((hole, n) => {
      const box = boxes[n];
      if (box === undefined || !isOver(box)) return;
      pieces = pieces.flatMap((piece) => outside(piece, hole));
    });
    if (pieces.length === 1 && pieces[0] === uncut) {
      kept.push(...of);
      continue;
    }
    isCut = true;
    const isUpright = Math.abs(areaOf(uncut ?? [])) < THIN_M2;
    for (const piece of pieces) {
      if (!isUpright && Math.abs(areaOf(piece)) < THIN_M2) continue;
      const first = position.count + made.length;
      for (const { share } of piece) made.push({ of, share });
      for (let n = 2; n < piece.length; n += 1) kept.push(first, first + n - 1, first + n);
    }
  }
  if (!isCut) return null;
  yield;

  const cut = new BufferGeometry();
  const corners = position.count + made.length;
  for (const [name, old] of Object.entries(whole.attributes)) {
    const size = old.itemSize;
    const { array } = old;
    const Kind = array.constructor as new (length: number) => typeof array;
    const next = new BufferAttribute(new Kind(corners * size), size, old.normalized);
    if (old instanceof InterleavedBufferAttribute) {
      const { stride } = old.data;
      for (let i = 0, to = 0; i < position.count; i += 1) {
        const from = i * stride + old.offset;
        for (let n = 0; n < size; n += 1, to += 1) next.array[to] = array[from + n] ?? 0;
      }
    } else {
      next.array.set(array);
    }
    made.forEach(({ of, share }, i) => {
      for (let n = 0; n < size; n += 1) {
        const [a, b, c] = of.map((corner) => old.getComponent(corner, n)) as [number, number, number]; // prettier-ignore
        // What all three agree on is a number of something, and is not to come out a hair off it.
        const value = a === b && b === c ? a : a * share[0] + b * share[1] + c * share[2];
        next.setComponent(position.count + i, n, value);
      }
    });
    cut.setAttribute(name, next);
    yield;
  }
  cut.setIndex(
    new BufferAttribute(corners > 65535 ? new Uint32Array(kept) : new Uint16Array(kept), 1),
  );
  markParts(cut);
  cut.boundingBox = whole.boundingBox?.clone() ?? null;
  cut.boundingSphere = whole.boundingSphere?.clone() ?? null;
  return cut;
}

/** The same in one go. */
export function cutOut(...asked: Parameters<typeof cutting>): BufferGeometry | null {
  const job = cutting(...asked);
  for (;;) {
    const piece = job.next();
    if (piece.done === true) return piece.value;
  }
}
