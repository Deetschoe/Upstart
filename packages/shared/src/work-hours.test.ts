import { describe, expect, it } from 'vitest';

import { CLOSED_AT_NIGHT, isWorkHour } from './work-hours.js';

describe('the hours of work', () => {
  it('opens at eight on the minute and closes at midnight', () => {
    expect(isWorkHour(7 * 60 + 59)).toBe(false);
    expect(isWorkHour(8 * 60)).toBe(true);
    expect(isWorkHour(13 * 60)).toBe(true);
    expect(isWorkHour(23 * 60 + 59)).toBe(true);
    expect(isWorkHour(0)).toBe(false);
    expect(isWorkHour(3 * 60)).toBe(false);
  });

  it('takes whole days off, forwards and backwards', () => {
    expect(isWorkHour(1440 + 9 * 60)).toBe(true);
    expect(isWorkHour(1440)).toBe(false);
    expect(isWorkHour(-30)).toBe(true);
  });

  it('says when it opens again', () => {
    expect(CLOSED_AT_NIGHT).toContain('8');
  });
});
