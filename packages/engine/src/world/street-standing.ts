/**
 * What of the city's furniture is still standing, for the two layers that share it.
 *
 * `sf-furniture-layer.ts` draws everything that stands and is what a car runs up against. The
 * street layer knocks things down, and draws whatever is down. This is all either knows of the
 * other: the furniture there is, and which of it is lying about somewhere else.
 */

import type { KnockKind } from '../gameplay/knock.js';
import { askFreeways, isByFreeway } from '../outer/freeways.js';
import { SF_FURNITURE, slotOf, type SfFurniture } from './sf-furniture.js';

/** What breaks, by the kind it has in the file. Trees do not. */
export const BREAKABLE: Readonly<Record<number, KnockKind>> = Object.freeze({
  [SF_FURNITURE.lamp]: 'lamp',
  [SF_FURNITURE.bench]: 'bench',
  [SF_FURNITURE.bin]: 'bin',
  [SF_FURNITURE.shelter]: 'shelter',
  [SF_FURNITURE.planter]: 'planter',
});

/** Trees, benches and a bin that the walls of a newer place were built over: x and z. */
const BUILT_OVER = [
  [-2413.5, -1694.75], [-2412.25, -1678], [-2419.25, -1693.25],
  [1475.25, -1826.75], [1475.25, -1808],
  [-161, 1768.75], [-131, 1771.5], [-113, 1765.5],
] as const; // prettier-ignore
const OVER_M = 0.4;

let furniture: SfFurniture | null = null;
/** By place in the file, and whether it is still in its place all the same: shaking, not gone. */
const away = new Map<number, boolean>();
let version = 0;

/** Said by the layer that has loaded it, and `null` when that goes. */
export function reportFurniture(loaded: SfFurniture | null): void {
  furniture = loaded;
  away.clear();
  version += 1;
  loaded?.x.forEach((x, index) => {
    const z = loaded.z[index] ?? 0;
    const isOver = BUILT_OVER.some(([ox, oz]) => Math.abs(ox - x) < OVER_M && Math.abs(oz - z) < OVER_M); // prettier-ignore
    if (isOver) away.set(index, false);
  });
  // Both halves of the city are in it: the first alone has no freeway on the ground.
  if (loaded !== null && loaded.minZ + loaded.rows * loaded.squareM > 5000)
    void clearFreeways(loaded);
}

/** Nobody plants a street tree beside a freeway, or waits for a bus there. Its lamps stay. */
async function clearFreeways(loaded: SfFurniture): Promise<void> {
  await askFreeways();
  if (furniture !== loaded) return;
  const { first, x, z } = loaded;
  const lamps = first[slotOf(loaded, SF_FURNITURE.lamp, 0, 0)] ?? 0;
  const benches = first[slotOf(loaded, SF_FURNITURE.bench, 0, 0)] ?? 0;
  x.forEach((at, index) => {
    if ((index < lamps || index >= benches) && isByFreeway(at, z[index] ?? 0)) takeAway(index);
  });
}

export function streetFurniture(): SfFurniture | null {
  return furniture;
}

/** Moves whenever something is knocked over, shaken loose or put back. */
export function standingVersion(): number {
  return version;
}

/** Whether the street layer is drawing a thing, by its place in the file. */
export function isAway(index: number): boolean {
  return away.has(index);
}

/** Whether nothing stands there now for anybody to walk into. */
export function isDown(index: number): boolean {
  return away.get(index) === false;
}

/** The street layer draws it from here on: knocked over, or only shaking where it stands. */
export function takeAway(index: number, isInPlace = false): void {
  if (away.get(index) === isInPlace) return;
  away.set(index, isInPlace);
  version += 1;
}

export function putBack(index: number): void {
  if (away.delete(index)) version += 1;
}
