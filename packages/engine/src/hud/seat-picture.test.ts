import { describe, expect, it } from 'vitest';

import { seatsDrawn } from './seat-picture.js';

describe('the seats of the car', () => {
  it('shows who sits where, and the key on the seat it goes to', () => {
    const drawn = seatsDrawn({ seats: ['ada', 'me', null, null], mine: 1, next: 2 }, 'V');
    expect(drawn.map(({ who }) => who)).toEqual(['friend', 'me', 'nobody', 'nobody']);
    expect(drawn.map(({ letter }) => letter)).toEqual(['A', '', '', '']);
    expect(drawn.map(({ isNext }) => isNext)).toEqual([false, false, true, false]);
    expect(drawn.map(({ says }) => says).join(', ')).toBe(
      'ada at the wheel, You in front, V to the free seat behind left, free behind right',
    );
  });

  it('has a letter for whoever has no name yet', () => {
    expect(seatsDrawn({ seats: ['', 'me'], mine: 1, next: null }, 'V')[0]?.letter).toBe('?');
  });
});
