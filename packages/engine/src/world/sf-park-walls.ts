/**
 * No shop windows on the houses in the middle of a park.
 *
 * `sf-surface.ts` picks what a house of the model looks like by the height of its roof, and gives
 * every fifth one a shop front. In a street that is right. The natural history museum on Corona
 * Heights had awnings and window displays all along the hillside, with no street to sell to.
 */
import type { BufferGeometry } from 'three';

import { isInAPark } from '../outer/parks.js';
import { isInRing } from '../ui/map-view.js';
import { ROOF_STEPS, paintOf } from './sf-surface.js';
import { roofsOf, type Roof } from './sf-tidy.js';

/** The museum's own ground, which the map leaves out of the park round it. */
const MUSEUM = [-1779, 1627, -1649, 1566, -1620, 1613, -1728, 1656, -1756, 1704] as const;

/** Whether a house stands where nobody walks past to shop, in metres of the game. */
export const isOffTheStreet = (x: number, z: number): boolean =>
  isInAPark(x, z) || isInRing(MUSEUM, x, z);

/** Steps of two centimetres. Nobody misses twenty. */
const REACH = 10;

/**
 * The nearest height to this one that is painted as a plain house, or the same if there is none.
 * What is over seventeen metres stays a block with a shop front, whatever its height is moved to.
 */
export function plainRoof(top: number): number {
  const step = Math.round(top * ROOF_STEPS);
  for (let n = 0; n <= REACH * 2; n += 1) {
    const to = step + (n % 2 === 0 ? n / 2 : -(n + 1) / 2);
    const { isShop, isShed } = paintOf(to, 0);
    if (!isShop && !isShed) return n === 0 ? top : to / ROOF_STEPS;
  }
  return top;
}

/** Changes the geometry it is given, and says how many roofs it moved. */
export function closeParkShops(
  buildings: readonly BufferGeometry[],
  horizontalScale: number,
  isInPark: (x: number, y: number) => boolean,
): number {
  // For all of them together: the walls of a house can be in another mesh than its roof.
  const corners = new Map<string, number>();
  let count = 0;
  for (const roof of roofsOf(buildings, horizontalScale)) {
    if (!isInPark(...middleOf(roof))) continue;
    const to = plainRoof(roof.top);
    if (to === roof.top) continue;
    count += 1;
    for (const [ax, ay, bx, by, cx, cy] of roof.faces) {
      corners.set(cornerOf(ax, ay, roof.top), to);
      corners.set(cornerOf(bx, by, roof.top), to);
      corners.set(cornerOf(cx, cy, roof.top), to);
    }
  }
  for (const building of buildings) {
    const position = building.getAttribute('position');
    for (let i = 0; i < position.count; i += 1) {
      const [x, y] = [position.getX(i) * horizontalScale, position.getY(i) * horizontalScale];
      const to = corners.get(cornerOf(x, y, position.getZ(i)));
      if (to !== undefined) position.setZ(i, to);
    }
  }
  return count;
}

function middleOf({ faces }: Roof): [x: number, y: number] {
  let [x, y] = [0, 0];
  for (const [ax, ay, bx, by, cx, cy] of faces) {
    x += (ax + bx + cx) / (3 * faces.length);
    y += (ay + by + cy) / (3 * faces.length);
  }
  return [x, y];
}

const cornerOf = (x: number, y: number, z: number): string =>
  `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`;
