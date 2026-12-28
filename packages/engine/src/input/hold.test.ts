import { describe, expect, it } from 'vitest';

import { createHold } from './hold.js';

describe('a button that has to be held', () => {
  it('fires once, after long enough', () => {
    const hold = createHold(0.8);
    hold.step(true, false, 0.1);
    let fired = 0;
    for (let i = 0; i < 40; i += 1) if (hold.step(true, true, 0.1)) fired += 1;
    expect(fired).toBe(1);
  });

  it('forgets a press that was let go early', () => {
    const hold = createHold(0.8);
    hold.step(true, false, 0.1);
    for (let i = 0; i < 6; i += 1) hold.step(true, true, 0.1);
    expect(hold.share).toBeGreaterThan(0.5);
    hold.step(true, false, 0.1);
    expect(hold.share).toBe(0);
  });

  it('wants a new press when the button was down before there was anything to hold it for', () => {
    const hold = createHold(0.5);
    hold.step(false, true, 0.1);
    for (let i = 0; i < 20; i += 1) expect(hold.step(true, true, 0.1)).toBe(false);
    hold.step(true, false, 0.1);
    let fired = false;
    for (let i = 0; i < 6; i += 1) fired = hold.step(true, true, 0.1) || fired;
    expect(fired).toBe(true);
  });

  it('stops when the offer goes', () => {
    const hold = createHold(0.5);
    hold.step(true, false, 0.1);
    for (let i = 0; i < 4; i += 1) hold.step(true, true, 0.1);
    expect(hold.step(false, true, 0.1)).toBe(false);
    expect(hold.step(true, true, 0.4)).toBe(false);
  });
});
