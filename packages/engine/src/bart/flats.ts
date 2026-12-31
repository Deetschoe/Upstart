/** Paints and flat pieces that the station and the train are both put together from. */

import type { Paint, PlaceBuilder } from '../places/place-builder.js';

export const flat = (hex: number): Paint => ({ hex });
export const glow = (hex: number, by: number): Paint => ({ hex, glow: by });

/** A piece as wide at its far edge as at its near one: a step, a slab, a slope or a lamp. */
export function strip(
  b: PlaceBuilder,
  x0: number,
  x1: number,
  y0: number,
  z0: number,
  y1: number,
  z1: number,
  paint: Paint,
): void {
  b.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1], paint);
}
