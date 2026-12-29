/** What time the sky shows, as a row of the Settings page of the pause menu. */

import {
  clockMinutesToUtcMs,
  utcMsToClockMinutes,
  type TimeOfDayState,
} from '../gameplay/time-of-day.js';
import type { MenuSetting } from './menu-view.js';

const LIVE = 'live';
/** One of each kind of light. `F4` has the slider for everything between. */
const TIMES = Object.freeze([
  Object.freeze({ label: 'Morning', minutes: 8 * 60 }),
  Object.freeze({ label: 'Day', minutes: 13 * 60 }),
  Object.freeze({ label: 'Evening', minutes: 18 * 60 + 30 }),
  Object.freeze({ label: 'Night', minutes: 22 * 60 }),
]);

export function timeMenuRow(
  time: Pick<TimeOfDayState, 'overrideMs' | 'follows' | 'set'>,
  now: () => number = Date.now,
): MenuSetting {
  return {
    kind: 'choice',
    label: 'Time of day',
    hint: time.follows === 'story' ? 'Live follows your day' : 'Live follows San Francisco',
    options: [
      { value: LIVE, label: 'Live' },
      ...TIMES.map(({ label, minutes }) => ({ value: String(minutes), label })),
    ],
    // A minute the slider picked is none of these, and then none of them is lit.
    get: () => (time.overrideMs === null ? LIVE : String(utcMsToClockMinutes(time.overrideMs))),
    set: (value) => {
      const minutes = Number(value);
      time.set(Number.isInteger(minutes) ? clockMinutesToUtcMs(minutes, now()) : null);
    },
  };
}
