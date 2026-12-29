/** The two yacht harbours on either side of the Marina Green, which float like the one at the wharf. */

import { dockAt, type Harbour } from '../wharf/marina.js';
import { EAST_DOCKS, type Mooring, WEST_DOCKS } from './shore-plan.js';

const harbourOf = (docks: readonly Mooring[], seed: number): Harbour =>
  Object.freeze({
    docks,
    cutOff: new Set(docks.flatMap(({ top }, i) => (top === null ? [i] : []))),
    topOf: (i: number) => docks[i]?.top ?? 0,
    shareOf: () => 0.72,
    isForCrab: () => false,
    walls: [],
    seed,
  });

export const EAST_HARBOUR = harbourOf(EAST_DOCKS, 1963);
export const WEST_HARBOUR = harbourOf(WEST_DOCKS, 1935);

/** The boards of either of them under a point. */
export const harbourFloor = (x: number, z: number): number | null =>
  x < -1700 ? dockAt(x, z, WEST_HARBOUR) : dockAt(x, z, EAST_HARBOUR);
