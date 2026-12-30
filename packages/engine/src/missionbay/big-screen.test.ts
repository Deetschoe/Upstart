import { describe, expect, it } from 'vitest';

import { LAMPS_HIGH, LAMPS_WIDE, LAMP_COLOURS, LOOP_S, lamps, showOn } from './big-screen.js';

describe('the big screen of the arena', () => {
  it('lights every lamp in one of its colours, whatever the hour', () => {
    const out = lamps();
    for (let t = -3; t < LOOP_S + 3; t += 0.37) {
      showOn(out, t);
      expect(Math.max(...out)).toBeLessThan(LAMP_COLOURS.length);
      // Never one flat colour: something is always on.
      expect(new Set(out).size).toBeGreaterThan(1);
    }
    expect(out).toHaveLength(LAMPS_WIDE * LAMPS_HIGH);
  });

  it('comes round again', () => {
    const [a, b] = [lamps(), lamps()];
    showOn(a, 11.25);
    showOn(b, 11.25 + LOOP_S);
    expect(b).toEqual(a);
  });

  it('says so when a ball goes in, and when it does not', () => {
    const [good, bad] = [lamps(), lamps()];
    showOn(good, 1, 'in');
    showOn(bad, 1, 'out');
    expect(good).not.toEqual(bad);
  });
});
