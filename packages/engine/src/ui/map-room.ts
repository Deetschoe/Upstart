/**
 * Who gets a place on a small map, where there is not room for everybody.
 *
 * On a computer a sign steps aside a little and may lie half under another. On a phone that is a
 * heap of signs with the names of the city under it. So there a sign stands where nothing else
 * does, or it is not shown until the map is closer; the ones that matter most come first.
 */

import { deviceProfile } from '../render/device-profile.js';
import type { PinGroup } from './map-groups.js';
import { placesIn } from './map-groups.js';
import { boxAround, type Box, type MapPin } from './map-pins.js';
import { isOver, mapScreenX, mapScreenY, type MapView } from './map-view.js';

/** The short side of a map that is small, in CSS pixels. A small window on a computer is none. */
const SMALL_PX = 560;
export const isSmallMap = (wide: number, high: number, { isPhone } = deviceProfile()): boolean =>
  isPhone && Math.min(wide, high) < SMALL_PX;

/** CSS pixels between two signs of a kind before they are one, on such a map. */
export const SMALL_APART_PX = 54;

/** The arrow of the player, with the ring round it. */
const PLAYER_PX = 30;
/** What the player covers on it, or the goal, which is as large. */
export const arrowBox = (
  view: MapView,
  ratio: number,
  { x, z }: { readonly x: number; readonly z: number },
): Box => boxAround(mapScreenX(view, x), mapScreenY(view, z), PLAYER_PX * ratio, PLAYER_PX * ratio);

/** What everybody looks for counts for more than one more park. */
const WORTH: Readonly<Partial<Record<MapPin['kind'], number>>> = Object.freeze({
  company: 2,
  landmark: 1.5,
  cafe: 1,
  food: 1,
  shop: 1,
});

/** A sign of many places goes before that of one, and a place with a name before one of a crowd. */
export function worthOf({ pins }: PinGroup): number {
  const [first] = pins;
  if (first === undefined) return 0;
  return (
    (WORTH[first.kind] ?? 0) + Math.log2(placesIn(pins)) / 2 - (first.isMinor === true ? 1 : 0)
  );
}

/** A sign on its way to its place. Canvas pixels. */
export interface Standing {
  px: number;
  py: number;
  readonly half: number;
  /** It is shown whatever lies there. */
  readonly isKept: boolean;
}

/**
 * The signs that find a free place, at most their own height from where they belong, in the order
 * they are given. The ones that are kept stay where they belong if there is none.
 */
export function settle<T extends Standing>(
  signs: readonly T[],
  tall: number,
  blocked: readonly Box[],
): T[] {
  const taken = [...blocked];
  const stands: T[] = [];
  for (const each of signs) {
    const { px: fromX, py: fromY, half } = each;
    const boxAt = (px: number, py: number): Box => boxAround(px, py, half * 2, tall);
    const own = boxAt(fromX, fromY);
    // Beside or over whatever is in the way, and where two are, beside the one and over the other.
    const inTheWay = taken.filter((other) => isOver(own, other));
    const across = [fromX, ...inTheWay.flatMap(({ left, right }) => [left - half, right + half])];
    const down = [
      fromY,
      ...inTheWay.flatMap(({ top, bottom }) => [top - tall / 2, bottom + tall / 2]),
    ];
    const free = across
      .flatMap((px) => down.map((py) => ({ px, py, far: Math.hypot(px - fromX, py - fromY) })))
      .filter(({ far }) => far <= tall)
      .sort((a, b) => a.far - b.far)
      .find(({ px, py }) => !taken.some((other) => isOver(boxAt(px, py), other)));
    if (free === undefined && !each.isKept) continue;
    if (free !== undefined) [each.px, each.py] = [free.px, free.py];
    taken.push(boxAt(each.px, each.py));
    stands.push(each);
  }
  return stands;
}
