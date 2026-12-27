import { describe, expect, it } from 'vitest';

import { canUseLaptop } from './laptop-rule.js';

describe('when the laptop opens', () => {
  it.each([
    [false, false, 'needs-seat'],
    [false, true, 'needs-seat'],
    [true, false, 'needs-latte'],
    [true, true, 'open'],
  ] as const)('seated %s, latte %s: %s', (seatedIndoors, latteBoughtThisVisit, answer) => {
    expect(canUseLaptop({ seatedIndoors, latteBoughtThisVisit })).toBe(answer);
  });
});
