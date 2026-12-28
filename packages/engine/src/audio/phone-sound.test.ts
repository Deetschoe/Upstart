import { describe, expect, it } from 'vitest';

import {
  PHONE_NOTES,
  PHONE_RINGS,
  PHONE_SOUNDS,
  playPhoneSound,
  RING_NOTES,
  type PhoneNote,
} from './phone-sound.js';

const lasts = (notes: readonly PhoneNote[]): number =>
  Math.max(0, ...notes.map(({ atS, longS }) => atS + longS));

describe('what the phone sounds like', () => {
  it('answers a press before the next one can come', () => {
    for (const name of PHONE_SOUNDS) {
      expect(PHONE_NOTES[name].length).toBeGreaterThan(0);
      expect(lasts(PHONE_NOTES[name])).toBeLessThan(0.5);
    }
  });

  it('stays under the voices and the street', () => {
    for (const notes of [...Object.values(PHONE_NOTES), ...Object.values(RING_NOTES)]) {
      for (const { gain } of notes) expect(gain).toBeLessThanOrEqual(0.2);
    }
  });

  it('has a quiet ring and rings that are over soon', () => {
    expect(RING_NOTES.none).toEqual([]);
    for (const ring of PHONE_RINGS) expect(lasts(RING_NOTES[ring])).toBeLessThan(1.5);
  });

  it('is silence where there is no sound to be had', () => {
    expect(() => {
      playPhoneSound('tap');
    }).not.toThrow();
  });
});
