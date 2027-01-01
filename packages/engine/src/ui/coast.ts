/**
 * The city as one plain shape, for the map to show until it has looked at the ground itself.
 *
 * That takes a second or more on a phone, and longer where the ground has yet to be downloaded.
 * Until then there is land where there is land, and nothing that looks like more than is known.
 */

import { readRound } from '../bay/round-land.js';
import { FOOT_Z, OUTER_BOX } from '../outer/ground.js';
import { COAST } from './map-coast.js';
import { LAND } from './map-look.js';
import { isInRing, mapScreenX, mapScreenY, type MapView } from './map-view.js';

let known: readonly (readonly number[])[] | null = null;
const rings = (): readonly (readonly number[])[] =>
  (known ??= Object.freeze(readRound(COAST).map(({ points }) => points)));

/** Whether the plain shape has land there. A ring inside another is a lake. */
export const isOnCoast = (x: number, z: number): boolean =>
  rings().filter((ring) => isInRing(ring, x, z)).length % 2 === 1;

const css = (packed: number): string => `#${packed.toString(16).padStart(6, '0')}`;

/** To be cut to where one can go, like the pictures that come over it: south of it is all land. */
export function paintCoast(ctx: CanvasRenderingContext2D, view: MapView): void {
  const { width, height } = ctx.canvas;
  const footY = mapScreenY(view, FOOT_Z);
  ctx.fillStyle = css(LAND.sea);
  ctx.fillRect(0, 0, width, Math.max(0, Math.min(height, footY)));
  ctx.fillStyle = css(LAND.yard);
  // A little over the shape, or there is a hair of water between the two.
  const southY = Math.max(0, footY - 1);
  if (southY < height) ctx.fillRect(0, southY, width, height - southY);
  ctx.save();
  ctx.beginPath();
  ctx.rect(
    mapScreenX(view, OUTER_BOX.minX),
    mapScreenY(view, OUTER_BOX.minZ),
    (OUTER_BOX.maxX - OUTER_BOX.minX) * view.scale,
    (FOOT_Z - OUTER_BOX.minZ) * view.scale,
  );
  ctx.clip();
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
  ctx.restore();
}
