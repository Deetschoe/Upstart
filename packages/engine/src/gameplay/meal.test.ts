import { describe, expect, it } from 'vitest';

import { DRINK_HEALTH, mealHealth } from './meal.js';

describe('mealHealth', () => {
  const plate = (dollars: number): number => mealHealth({ item: 'food', name: 'Dal', dollars });

  it('is more for a dearer plate, up to a feast', () => {
    expect(plate(3)).toBeLessThan(plate(9));
    expect(plate(9)).toBeLessThan(plate(21));
    expect(plate(60)).toBe(50);
    expect(plate(0)).toBe(20);
  });

  it('is the same small thing for every drink', () => {
    expect(mealHealth({ item: 'coffee', name: 'Buna', dollars: 4 })).toBe(DRINK_HEALTH);
    expect(mealHealth({ item: 'drink', name: 'Tej', dollars: 9 })).toBe(DRINK_HEALTH);
  });
});
