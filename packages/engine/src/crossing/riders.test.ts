import { describe, expect, it } from 'vitest';

import { mustWait } from './riders.js';

const car = { s: 80, off: 0, halfLongM: 2.3, halfWideM: 1 };
const person = { s: 80, off: 0.9, halfLongM: 0.4, halfWideM: 0.4 };

describe('the cyclists on the bridge', () => {
  it('stop before a car that was left there, from either side', () => {
    expect(mustWait(74, 1, 0.32, [car])).toBe(true);
    expect(mustWait(86, -1, -0.32, [car])).toBe(true);
    expect(mustWait(86, 1, 0.32, [car])).toBe(false);
    expect(mustWait(60, 1, 0.32, [car])).toBe(false);
  });

  it('stop for whoever stands in their half, and pass whoever stands in the other', () => {
    expect(mustWait(76, 1, 0.32, [person])).toBe(true);
    expect(mustWait(84, -1, -0.32, [person])).toBe(false);
    expect(mustWait(76, 1, 0.32, [])).toBe(false);
  });
});
