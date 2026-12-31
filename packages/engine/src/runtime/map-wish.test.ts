import { describe, expect, it } from 'vitest';
import { createMapWish } from './map-wish.js';

describe('the map asked for in the dark', () => {
  it('opens at once when there is light', () => {
    const wish = createMapWish();
    expect(wish.step(true, false)).toBe(true);
    expect(wish.step(false, false)).toBe(false);
  });

  it('opens once, as soon as it is light again', () => {
    const wish = createMapWish();
    expect(wish.step(true, true)).toBe(false);
    expect(wish.step(false, true)).toBe(false);
    expect(wish.step(false, false)).toBe(true);
    expect(wish.step(false, false)).toBe(false);
  });

  it('is no longer asked for after a second press', () => {
    const wish = createMapWish();
    wish.step(true, true);
    wish.step(true, true);
    expect(wish.step(false, false)).toBe(false);
  });

  it('comes back when it was open before', () => {
    const wish = createMapWish();
    wish.keep();
    expect(wish.step(false, true)).toBe(false);
    expect(wish.step(false, false)).toBe(true);
  });
});
