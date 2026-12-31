/** When a place trades. Kitchens that cook lunch and then dinner are shut in between. */

import type { RoomPlan } from './room-kit.js';

type Hours = Pick<RoomPlan, 'hours' | 'again'>;

/** Whoever shuts at 27:00 is still at it at three in the morning. */
const within = (span: RoomPlan['hours'], now: number): boolean =>
  span !== undefined && ((now >= span[0] && now < span[1]) || now + 24 * 60 < span[1]);

/** @param now Minutes after midnight. */
export const isTradingAt = ({ hours, again }: Hours, now: number): boolean =>
  hours === undefined || within(hours, now) || within(again, now);

/** When a door that is shut will next be otherwise, or `undefined` for one that never shuts. */
export function opensAt({ hours, again }: Hours, now: number): number | undefined {
  return hours !== undefined && again !== undefined && now >= hours[1] && now < again[0]
    ? again[0]
    : hours?.[0];
}
