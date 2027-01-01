/**
 * The city as one plain shape, for the map to show until it has looked at the ground itself.
 *
 * That takes a second or more on a phone, and longer where the ground has yet to be downloaded.
 * Until then there is land where there is land, and nothing that looks like more than is known.
 */

import { readRound } from '../bay/round-land.js';
import { FOOT_Z } from '../outer/ground.js';
import { COAST } from './map-coast.js';
import { LAND } from './map-look.js';
import { isInRing, mapScreenX, mapScreenY, type MapView } from './map-view.js';

/** Of the steps the other shapes are kept in: it is rougher than they are, and shorter for it. */
export const COAST_STEPS = 2;

let known: readonly (readonly number[])[] | null = null;
const rings = (): readonly (readonly number[])[] =>
  (known ??= Object.freeze(
    readRound(COAST).map(({ points }) => points.map((m) => m * COAST_STEPS)),
  ));

/** Whether the plain shape has land there. A ring inside another is a lake. */
export const isOnCoast = (x: number, z: number): boolean =>
  rings().filter((ring) => isInRing(ring, x, z)).length % 2 === 1;

export const cssColour = (packed: number): string => `#${packed.toString(16).padStart(6, '0')}`;

/** To be cut to where one can go, like the pictures that come over it: south of it is all land. */
export function paintCoast(ctx: CanvasRenderingContext2D, view: MapView): void {
  const { width, height } = ctx.canvas;
  const footY = mapScreenY(view, FOOT_Z);
  ctx.fillStyle = cssColour(LAND.sea);
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = cssColour(LAND.yard);
  // A little over the shape, or there is a hair of water between the two.
  if (footY < height) ctx.fillRect(0, footY - 1, width, height - footY + 1);
  ctx.beginPath();
  for (const ring of rings()) {
    for (let at = 0; at < ring.length; at += 2) {
      const [px, py] = [mapScreenX(view, ring[at] ?? 0), mapScreenY(view, ring[at + 1] ?? 0)];
      if (at === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
  ctx.fill('evenodd');
}
