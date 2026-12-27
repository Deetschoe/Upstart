import { describe, expect, it } from 'vitest';

import { createLookBack } from './look-back.js';

describe('createLookBack', () => {
  it('lasts exactly as long as the button', () => {
    const look = createLookBack();
    expect([false, true, true, false].map((wanted) => look.step(wanted, true))).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });

  it('ends at a menu, and wants a new press after it', () => {
    const look = createLookBack();
    expect(look.step(true, true)).toBe(true);
    expect(look.step(true, false)).toBe(false);
    expect(look.step(true, true)).toBe(false);
    look.step(false, true);
    expect(look.step(true, true)).toBe(true);
  });
});
