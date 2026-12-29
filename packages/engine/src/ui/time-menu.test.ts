import { describe, expect, it } from 'vitest';

import { createTimeOfDayState } from '../gameplay/time-of-day.js';
import { timeMenuRow } from './time-menu.js';

const NOON = Date.UTC(2026, 5, 1, 19);

function rig() {
  const time = createTimeOfDayState({ starts: 'clock' });
  const row = timeMenuRow(time, () => NOON);
  if (row.kind !== 'choice') throw new Error('not a choice');
  return { time, row };
}

describe('timeMenuRow', () => {
  it('starts on live time, freezes the sky on every other choice and lets it go again', () => {
    const { time, row } = rig();
    expect(row.get()).toBe('live');
    for (const { value } of row.options.slice(1)) {
      row.set(value);
      expect(time.overrideMs).not.toBeNull();
      expect(row.get()).toBe(value);
    }
    row.set('live');
    expect(time.overrideMs).toBeNull();
  });

  it('lights nothing for a minute the slider picked', () => {
    const { time, row } = rig();
    time.set(NOON + 7 * 60_000);
    expect(row.options.map(({ value }) => value)).not.toContain(row.get());
  });
});
