import { describe, expect, it } from 'vitest';

import { BAR_S, barOf } from './lofi.js';

describe('the record', () => {
  it('is slow, and every note of it is one that can be played', () => {
    expect(BAR_S).toBeGreaterThan(2.8);
    for (let bar = 0; bar < 64; bar += 1) {
      const notes = barOf(bar);
      expect(notes.length).toBeLessThan(40);
      for (const { of, beat, long, key, gain } of notes) {
        expect(beat).toBeGreaterThanOrEqual(0);
        expect(beat).toBeLessThan(4);
        expect(long).toBeGreaterThan(0);
        expect(gain).toBeGreaterThan(0);
        expect(gain).toBeLessThan(0.5);
        if (of === 'keys' || of === 'bass' || of === 'bell') {
          expect(key).toBeGreaterThan(30);
          expect(key).toBeLessThan(90);
        }
      }
    }
  });

  it('begins without drums, and does not say the same thing every time round', () => {
    expect(barOf(0).some(({ of }) => of === 'kick')).toBe(false);
    expect(barOf(2).some(({ of }) => of === 'kick')).toBe(true);
    expect(barOf(12)).toEqual(barOf(12));
    expect(barOf(4)).not.toEqual(barOf(12));
  });
});
