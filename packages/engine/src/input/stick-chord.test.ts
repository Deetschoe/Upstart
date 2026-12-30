import { describe, expect, it } from 'vitest';

import { CHORD_MS, createStickChord, LEFT_WAIT_MS, STICK_TAP_MS } from './stick-chord.js';

const NOTHING = { both: false, left: false, right: 'none' };

/** `L`, `R`, `LR` or nothing, at a time. */
function sticks() {
  const chord = createStickChord();
  const at = (ms: number, down = '') => chord.step(ms, down.includes('L'), down.includes('R'));
  return { chord, at };
}

describe('L3 by itself', () => {
  it('counts for as long as it is down, once the other thumb had its chance', () => {
    const { at } = sticks();
    expect(at(0, 'L')).toEqual(NOTHING);
    expect(at(LEFT_WAIT_MS - 1, 'L')).toEqual(NOTHING);
    expect(at(LEFT_WAIT_MS, 'L').left).toBe(true);
    expect(at(5000, 'L').left).toBe(true);
    expect(at(5016)).toEqual(NOTHING);
  });

  it('does not lose the shortest tap, and tells it once', () => {
    const { at } = sticks();
    at(0, 'L');
    expect(at(16).left).toBe(true);
    expect(at(32)).toEqual(NOTHING);
  });
});

describe('R3 by itself', () => {
  it('is a tap when it comes up in time, and held after that', () => {
    const { at } = sticks();
    expect(at(0, 'R')).toEqual(NOTHING);
    expect(at(STICK_TAP_MS - 1).right).toBe('tap');
    expect(at(300)).toEqual(NOTHING);
    at(1000, 'R');
    expect(at(1000 + STICK_TAP_MS, 'R').right).toBe('hold');
    expect(at(1600)).toEqual(NOTHING);
  });
});

describe('both at once', () => {
  it.each([
    ['L', 'R'],
    ['R', 'L'],
  ])('is told once, %s first, and leaves nothing of either', (first, second) => {
    const { at } = sticks();
    at(0, first);
    expect(at(60, 'LR')).toEqual({ both: true, left: false, right: 'none' });
    expect(at(76, 'LR')).toEqual(NOTHING);
    expect(at(3000, 'LR')).toEqual(NOTHING);
    // One thumb is always up before the other.
    expect(at(3016, second)).toEqual(NOTHING);
    expect(at(6000, second)).toEqual(NOTHING);
    expect(at(6016)).toEqual(NOTHING);
    at(7000, first);
    expect(at(7016, 'LR').both).toBe(true);
  });

  it('cuts off an L3 that had begun to count', () => {
    const { at } = sticks();
    at(0, 'L');
    expect(at(LEFT_WAIT_MS, 'L').left).toBe(true);
    expect(at(CHORD_MS, 'LR')).toEqual({ both: true, left: false, right: 'none' });
    expect(at(1000, 'L')).toEqual(NOTHING);
  });

  it('is two buttons when they are further apart, and each keeps its meaning', () => {
    const { at } = sticks();
    at(0, 'L');
    expect(at(CHORD_MS + 1, 'LR')).toEqual({ both: false, left: true, right: 'none' });
    expect(at(CHORD_MS + 1 + STICK_TAP_MS, 'LR')).toEqual({
      both: false,
      left: true,
      right: 'hold',
    });
    const { at: behind } = sticks();
    behind(0, 'R');
    behind(1000, 'LR');
    expect(behind(1000 + LEFT_WAIT_MS, 'LR')).toEqual({ both: false, left: true, right: 'hold' });
  });

  it('is not one when the first was already up', () => {
    const { at } = sticks();
    at(0, 'L');
    at(40);
    expect(at(80, 'R').both).toBe(false);
  });
});

it('makes nothing of what was down before a reset, until it is pressed again', () => {
  const { chord, at } = sticks();
  at(0, 'L');
  chord.reset();
  expect(at(100, 'L')).toEqual(NOTHING);
  expect(at(120, 'LR').both).toBe(false);
  expect(at(140)).toEqual({ ...NOTHING, right: 'tap' });
  at(200, 'L');
  expect(at(200 + LEFT_WAIT_MS, 'L').left).toBe(true);
});
