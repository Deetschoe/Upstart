import { afterEach, describe, expect, it } from 'vitest';

import { createSlowLook, RING_IN_S, RING_OUT_S, SLOW_LOOK, type SlowLook } from './slow-look.js';

const slow = SLOW_LOOK.slow.value;
const FRAME = { realS: 1 / 60, amount: 1, pace: 0.25, aspect: 1.6, still: false };

/** Runs it for a while. @returns Every width the ring had, and the strongest it was. */
function run(look: SlowLook, on: boolean, seconds: number, still = false) {
  const radii: number[] = [];
  let strongest = 0;
  for (let at = 0; at < seconds; at += FRAME.realS) {
    look.update({ ...FRAME, on, still });
    if (slow.z > 0) radii.push(slow.y);
    strongest = Math.max(strongest, slow.z);
  }
  return { radii, strongest };
}

describe('the look of slowed time', () => {
  afterEach(() => {
    createSlowLook().dispose();
  });

  it('has no ring until it is switched on', () => {
    expect(run(createSlowLook(), false, 1).strongest).toBe(0);
  });

  it('sends a ring out on the way in, and back on the way out', () => {
    const look = createSlowLook();
    const out = run(look, true, RING_IN_S + 0.1);
    expect(out.strongest).toBeGreaterThan(0.9);
    expect(out.radii).toEqual([...out.radii].sort((a, b) => a - b));
    expect(slow.z).toBe(0);
    const back = run(look, false, RING_OUT_S + 0.1);
    expect(back.radii).toEqual([...back.radii].sort((a, b) => b - a));
    expect(slow.z).toBe(0);
  });

  it('turns round from where it is when it is switched off half way', () => {
    const look = createSlowLook();
    run(look, true, RING_IN_S / 2);
    const reached = slow.y;
    look.update({ ...FRAME, on: false });
    expect(Math.abs(slow.y - reached)).toBeLessThan(0.1);
  });

  it('sends none under reduced motion, and still drains the colour', () => {
    expect(run(createSlowLook(), true, 1, true).strongest).toBe(0);
    expect(slow.x).toBe(1);
  });

  it('leaves the picture and the sky as they were', () => {
    const look = createSlowLook();
    run(look, true, 0.2);
    look.dispose();
    expect([slow.x, slow.z, SLOW_LOOK.pace]).toEqual([0, 0, 1]);
  });
});
