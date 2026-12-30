/** Where the real shops of Valencia Street stand, in the city's metres. */

import type { House, Place } from '../district/place.js';
import { outlined, facingOut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';

import { CORNER, CORNER_WIDE_M, cornerWall, isCorner } from './corner.js';
import { shopLots } from './fronts.js';
import { OUT_M } from './shopfront.js';
import { CREAMERY, type Shop } from './shops.js';

export interface Frontage {
  readonly shop: Shop;
  readonly wide: number;
  /** The middle of the wall at the height of the floor, and the way it looks: 0 is +z. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yawRad: number;
  /** Along the street, in the plan's metres. */
  readonly v: number;
  /** How high the house is over that floor. */
  readonly high: number;
}

export function frontageOf({ lot, corners, floorY, topY }: House, shop: Shop): Frontage | null {
  const [a, b] = corners;
  const [p, q] = lot.corners;
  if (a === undefined || b === undefined || p === undefined || q === undefined) return null;
  return Object.freeze({
    shop,
    wide: lot.wide,
    x: (a[0] + b[0]) / 2,
    y: floorY,
    z: (a[1] + b[1]) / 2,
    yawRad: Math.atan2(b[1] - a[1], a[0] - b[0]),
    v: (p[1] + q[1]) / 2,
    high: topY - floorY,
  });
}

/** The one shop that is not on Valencia Street. */
function onTheCorner(house: House): Frontage | null {
  const wall = isCorner(house.lot) ? cornerWall(house) : null;
  if (wall === null) return null;
  const { floorY, topY } = house;
  return Object.freeze({
    shop: CREAMERY, wide: CORNER_WIDE_M, ...wall, y: floorY, v: CORNER.v, high: topY - floorY,
  }); // prettier-ignore
}

/** From north to south. */
export function frontagesOf(place: Place): readonly Frontage[] {
  const found: Frontage[] = [];
  for (const house of place.houses) {
    const shop = shopLots().get(house.lot);
    const one = shop === undefined ? onTheCorner(house) : frontageOf(house, shop);
    if (one !== null) found.push(one);
  }
  return Object.freeze(found.sort((p, q) => p.v - q.v));
}

/** The windows that stand out over the pavement, for whoever walks along it. */
export function frontSolid({ x, y, z, yawRad, wide }: Frontage): Blocker {
  const [s, c] = [Math.sin(yawRad), Math.cos(yawRad)];
  const at = (along: number, out: number): readonly [number, number] => [
    x + along * c + out * s,
    z - along * s + out * c,
  ];
  const half = wide / 2;
  return outlined(
    facingOut([at(-half, -0.2), at(-half, OUT_M), at(half, OUT_M), at(half, -0.2)]),
    y + 3.6,
  );
}
