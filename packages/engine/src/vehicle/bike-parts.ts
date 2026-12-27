/**
 * Which corners of a bicycle's one geometry turn with the cranks.
 *
 * Locked to a post it is a prop among a thousand others and drawn whole. Ridden, its cranks go
 * round under the rider's feet, so they are drawn from the same buffers as pieces of their own.
 */

import { BufferGeometry } from 'three';

export interface BikeParts {
  /** The first corner of the cranks. Everything before it stays where it is. */
  readonly cranks: number;
  /** The first corner of the pedals: the right one, then as many again for the left. */
  readonly pedals: number;
}

const KEY = 'bikeParts';

export function markBikeParts(geometry: BufferGeometry, parts: BikeParts): BufferGeometry {
  geometry.userData[KEY] = parts;
  return geometry;
}

export function bikePartsOf(geometry: BufferGeometry): BikeParts | null {
  const parts: unknown = geometry.userData[KEY];
  if (typeof parts !== 'object' || parts === null) return null;
  if (!('cranks' in parts) || !('pedals' in parts)) return null;
  const { cranks, pedals } = parts;
  return typeof cranks === 'number' && typeof pedals === 'number' ? { cranks, pedals } : null;
}

/** Part of a geometry, sharing its buffers. */
export function sliceOf(geometry: BufferGeometry, from: number, count: number): BufferGeometry {
  const slice = new BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    slice.setAttribute(name, attribute);
  }
  slice.setDrawRange(from, count);
  return slice;
}
