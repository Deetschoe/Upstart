import { describe, expect, it, vi } from 'vitest';

import { createGates, isPaid } from './gates.js';
import { GATE, laneX } from './plan.js';

const walk = (from: number, to: number, mayPass: boolean) => {
  const gates = createGates();
  const tap = vi.fn(() => mayPass);
  const jumped = vi.fn();
  const shut: number[] = [];
  const x = laneX(2);
  for (let n = 0; n <= 100; n += 1) {
    gates.step(0.03, x, from + ((to - from) * n) / 100, tap, jumped);
    shut.push(gates.walls.length);
  }
  return { gates, tap, jumped, shut };
};

describe('the gates', () => {
  it('open for a card before one runs into them, and shut again', () => {
    const { gates, tap, jumped, shut } = walk(-14, -6, true);
    expect(tap).toHaveBeenCalledExactlyOnceWith(2, true);
    expect(jumped).not.toHaveBeenCalled();
    expect(Math.min(...shut)).toBe(GATE.lanes * 2 - 1);
    for (let n = 0; n < 60; n += 1) gates.step(0.05, 0, 0, tap, jumped);
    expect(gates.walls).toHaveLength(GATE.lanes * 2);
  });

  it('know the way in from the way out at both ends', () => {
    expect(walk(-6, -14, true).tap).toHaveBeenCalledWith(2, false);
    expect(walk(14, 6, true).tap).toHaveBeenCalledWith(9, true);
    expect([isPaid(0), isPaid(-12), isPaid(12)]).toEqual([true, false, false]);
  });

  it('notice who goes over the top', () => {
    const { jumped, shut } = walk(-14, -6, false);
    expect(jumped).toHaveBeenCalledExactlyOnceWith(2, true);
    expect(Math.min(...shut)).toBe(GATE.lanes * 2);
  });

  it('do not mind somebody who is put down elsewhere', () => {
    const gates = createGates();
    const jumped = vi.fn();
    gates.step(0.03, laneX(1), -20, () => true, jumped);
    gates.forget();
    gates.step(0.03, laneX(1), 0, () => true, jumped);
    expect(jumped).not.toHaveBeenCalled();
  });
});
