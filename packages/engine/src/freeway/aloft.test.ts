import { describe, expect, it } from 'vitest';

import { levelAsked, onStreet } from './aloft.js';

describe('onStreet', () => {
  it('asks for the street under a deck, and leaves everything else of the host as it is', () => {
    let asked: (number | null)[] = [];
    const ask = (_x: number, _z: number): number => {
      asked.push(levelAsked());
      return 4;
    };
    const host = {
      name: 'world',
      groundAt: ask,
      streetAt: ask,
      get now() {
        return this.name;
      },
    };
    const street = onStreet<typeof host & { wheelAt?(x: number, z: number): number }>(host);
    expect(street.groundAt(1, 2) + street.streetAt(1, 2) + street.wheelAt!(1, 2)).toBe(12);
    expect(asked).toEqual([-Infinity, -Infinity, -Infinity]);
    asked = [];
    host.groundAt(1, 2);
    expect(asked).toEqual([null]);
    host.name = 'later';
    expect(street.now).toBe('later');
  });
});
