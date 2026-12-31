import { describe, expect, it } from 'vitest';

import { isTradingAt, opensAt } from './hours.js';

describe('the hours of a kitchen that cooks twice', () => {
  const twice = { hours: [690, 870], again: [1020, 1320] } as const;

  it('are lunch and dinner', () => {
    const open = [689, 690, 869, 870, 1019, 1020, 1319, 1320].map((now) => isTradingAt(twice, now));
    expect(open).toEqual([false, true, true, false, false, true, true, false]);
  });

  it('may run past midnight', () => {
    const late = { hours: [17 * 60, 27 * 60] } as const;
    const open = [0, 179, 180, 1019, 1020, 1439].map((now) => isTradingAt(late, now));
    expect(open).toEqual([true, true, false, false, true, true]);
  });

  it('say when to come back', () => {
    expect([600, 900, 1330].map((now) => opensAt(twice, now))).toEqual([690, 1020, 690]);
    expect(opensAt({ hours: [690, 870] }, 900)).toBe(690);
    expect(opensAt({}, 900)).toBeUndefined();
    expect(isTradingAt({}, 0)).toBe(true);
  });
});
