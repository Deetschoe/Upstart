/** What is solid on the shores: the pylons, the fort, the block the cables hold on to, the booths. */

import type { Blocker } from '../world/blockers.js';
import {
  ARCH,
  DECK,
  PASSAGE,
  SOUTH_LAND_S,
  SPAN,
  TOLL_S,
  apronAt,
  deckY,
  onBridge,
  wall,
} from './bridge-plan.js';
import { FORT_WALL } from './fort.js';
import { BOOTHS, CAFE } from './site.js';

/** One walks on the fort's roof, inside of its parapet. */
export const FORT_ROOF_Y = 17;

/** From here on north the ground lies lower than a step under the road. */
const BANK_FROM_S = -686;
/** Its top is this far under the road, so that nobody on it is held up by what they stand on. */
const BANK_TOP_M = 0.5;

const box = (s0: number, s1: number, o0: number, o1: number, top: number): Blocker =>
  wall([[s0, o0], [s0, o1], [s1, o1], [s1, o0]], top); // prettier-ignore

export function shoreSolids(): readonly Blocker[] {
  const all: Blocker[] = [wall(FORT_WALL, FORT_ROOF_Y - 0.4), box(-561, -461, -21.8, 17.6, 32.5)];
  for (const s of [ARCH.to + 5, ARCH.from - 6.5, SPAN.northEnd + 5]) {
    all.push(box(s - 5.1, s + 5.1, 14.1, 19.6, deckY(s) + 11));
    all.push(box(s - 5.1, s + 5.1, -19.6, -14.1, deckY(s) + 11));
  }
  // The bank under the road, on both sides of the way through it. One walks over the top of it.
  const low = BANK_FROM_S;
  all.push(
    wall(
      [
        [low, -(apronAt(low, -1) ?? DECK.side)],
        [low, apronAt(low, 1) ?? DECK.side],
        [PASSAGE.from, DECK.side],
        [PASSAGE.from, -DECK.side],
      ],
      deckY(low) - BANK_TOP_M,
    ),
    box(PASSAGE.to, SOUTH_LAND_S, -DECK.side, DECK.side, deckY(PASSAGE.to) - BANK_TOP_M),
  );
  for (const off of BOOTHS) {
    all.push(box(TOLL_S - 4, TOLL_S + 4, off - 1.1, off + 1.1, deckY(TOLL_S) + 4));
  }
  const cafe = onBridge(CAFE.x, CAFE.z);
  if (cafe !== null) {
    const { s, off } = cafe;
    all.push(
      wall(
        Array.from({ length: 12 }, (_, n) => {
          const turn = (n / 12) * Math.PI * 2;
          return [s + Math.sin(turn) * CAFE.r, off + Math.cos(turn) * CAFE.r] as const;
        }),
        62,
      ),
    );
  }
  return Object.freeze(all);
}

/** Whether a place is over the fort, by the rule of the even and the odd wall. */
export function isOnFort(x: number, z: number): boolean {
  const at = onBridge(x, z);
  if (at === null) return false;
  let isIn = false;
  FORT_WALL.forEach(([s0, o0], i) => {
    const [s1, o1] = FORT_WALL[(i + 1) % FORT_WALL.length] ?? [s0, o0];
    if (o0 > at.off !== o1 > at.off && at.s < ((s1 - s0) * (at.off - o0)) / (o1 - o0) + s0) {
      isIn = !isIn;
    }
  });
  return isIn;
}
