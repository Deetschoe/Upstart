/** Which house of the district belongs to which real shop of Valencia Street. */

import { CROSS_V, lotsOf, REGION, toWorld, VALENCIA_U, type Lot } from '../district/plan.js';

import { SHOPS, type Shop } from './shops.js';

/** From the middle of a cross street to the first house after it. */
const CORNER_M = 9.6;
/** Where the last block stops: 24th Street is the lattice's. */
const LAST_V = 1104;
/** The block that ends at 18th begins this far north, outside our ground. */
const FIRST_V = -140;
/** A frontage on the east side that is somebody else's to draw, and enough room round it. */
const KEPT = Object.freeze({ v: 671, halfM: 13 });

/** Where a number of the street is, in the plan's own metres. They go up a hundred a block. */
export function numberAt(number: number): number {
  const block = Math.floor(number / 100) - 7;
  const north = block < 0 ? FIRST_V : (CROSS_V[block] ?? FIRST_V);
  const south = CROSS_V[block + 1] ?? LAST_V;
  const t = (number % 100) / 100;
  return north + CORNER_M + (south - north - 2 * CORNER_M) * t;
}

const middleOf = (lot: Lot): number =>
  ((lot.corners[0]?.[1] ?? 0) + (lot.corners[1]?.[1] ?? 0)) / 2;

/** The last house may reach over the edge of our ground, and then nobody builds it. */
const isBuilt = ({ corners }: Lot): boolean =>
  corners.every(([u, v]) => toWorld(u, v)[1] <= REGION.maxZ);

function deal(): ReadonlyMap<Lot, Shop> {
  const taken = new Map<Lot, Shop>();
  for (const side of [0, 1]) {
    const lots = lotsOf()
      .filter((lot) => {
        const { street, use, corners } = lot;
        const isEast = (corners[0]?.[0] ?? 0) > VALENCIA_U;
        return street === 'Valencia' && use === 'shop' && isEast === (side === 1) && isBuilt(lot);
      })
      .filter((lot) => side === 0 || Math.abs(middleOf(lot) - KEPT.v) > KEPT.halfM)
      .sort((a, b) => middleOf(a) - middleOf(b));
    const shops = SHOPS.filter(({ at }) => at % 2 === side).sort((a, b) => a.at - b.at);
    // In the order of their numbers, each as near its own as its neighbours leave it.
    let next = 0;
    shops.forEach((shop, n) => {
      const v = numberAt(shop.at);
      let best = -1;
      const last = lots.length - (shops.length - n);
      for (let i = next; i <= last; i += 1) {
        const lot = lots[i];
        const now = lots[best];
        if (lot === undefined) break;
        if (now === undefined || Math.abs(middleOf(lot) - v) < Math.abs(middleOf(now) - v))
          best = i;
      }
      const lot = lots[best];
      if (lot === undefined) return;
      taken.set(lot, shop);
      next = best + 1;
    });
  }
  return taken;
}

let dealt: ReadonlyMap<Lot, Shop> | null = null;
/** Worked out once, for whoever asks first. */
export const shopLots = (): ReadonlyMap<Lot, Shop> => (dealt ??= deal());

/** Whether a house has a real shop in it, which then brings its own awning and its own sign. */
export const isTaken = (lot: Lot): boolean => shopLots().has(lot);

/** Clear pavement either side of the middle of a shop that can be walked into. */
const CLEAR_M = 4;
/** Whether something on the kerb here would stand between the street and such a shop's door. */
export const isBeforeDoor = (side: number, v: number): boolean =>
  [...shopLots()].some(
    ([lot, { room }]) =>
      room !== undefined &&
      (lot.corners[0]?.[0] ?? 0) > VALENCIA_U === side > 0 &&
      Math.abs(middleOf(lot) - v) < CLEAR_M,
  );
