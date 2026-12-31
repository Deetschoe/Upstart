import { describe, expect, it, vi } from 'vitest';

import { createGates, isPaid, laneZ } from './gates.js';
import { GATE, laneX } from './plan.js';

const walk = (from: number, to: number, mayPass: boolean) => {
  const gates = createGates();
  const tap = vi.fn(() => mayPass);
  const passed = vi.fn();
  const jumped = vi.fn();
  const shut: number[] = [];
  const x = laneX(2);
  for (let n = 0; n <= 100; n += 1) {
    gates.step(0.03, x, from + ((to - from) * n) / 100, tap, passed, jumped);
    shut.push(gates.walls.length);
  }
  return { gates, tap, passed, jumped, shut };
};

describe('the gates', () => {
  it('open for a card before one runs into them, and shut again', () => {
    const { gates, tap, passed, jumped, shut } = walk(-14, -6, true);
    expect(tap).toHaveBeenCalledExactlyOnceWith(2, true);
    expect(passed).toHaveBeenCalledExactlyOnceWith(2, true);
    expect(jumped).not.toHaveBeenCalled();
    expect(Math.min(...shut)).toBe(GATE.lanes * 2 - 1);
    for (let n = 0; n < 60; n += 1) gates.step(0.05, 0, 0, tap, passed, jumped);
    expect(gates.walls).toHaveLength(GATE.lanes * 2);
  });

  it('know the way in from the way out at both ends', () => {
    expect(walk(-6, -14, true).tap).toHaveBeenCalledWith(2, false);
    expect(walk(14, 6, true).tap).toHaveBeenCalledWith(9, true);
    expect([isPaid(0), isPaid(-12), isPaid(12)]).toEqual([true, false, false]);
  });

  it('notice who goes over the top', () => {
    const { passed, jumped, shut } = walk(-14, -6, false);
    expect(jumped).toHaveBeenCalledExactlyOnceWith(2, true);
    expect(passed).not.toHaveBeenCalled();
    expect(Math.min(...shut)).toBe(GATE.lanes * 2);
  });

  /** Along the front of the gates at an angle, and through the last one. */
  const slant = (mayPass: boolean) => {
    const gates = createGates();
    const tap = vi.fn(() => mayPass);
    const passed = vi.fn();
    const jumped = vi.fn();
    for (let n = 0; n <= 200; n += 1) {
      const t = n / 100;
      const x = laneX(5) + (laneX(3) - laneX(5)) * Math.min(1, t);
      const z = t <= 1 ? laneZ(3) - 1.5 + t : laneZ(3) - 0.5 + (t - 1) * 4;
      gates.step(0.015, x, z, tap, passed, jumped);
    }
    return { tap, passed, jumped };
  };

  it('let somebody through once who walks past the ones beside', () => {
    const { tap, passed, jumped } = slant(true);
    expect(tap.mock.calls.length).toBeGreaterThan(1);
    expect(passed).toHaveBeenCalledExactlyOnceWith(3, true);
    expect(jumped).not.toHaveBeenCalled();
  });

  it('say no only once on the way along them', () => {
    expect(slant(false).tap).toHaveBeenCalledOnce();
  });

  it('do not mind somebody who is put down elsewhere', () => {
    const gates = createGates();
    const jumped = vi.fn();
    gates.step(0.03, laneX(1), -20, () => true, jumped, jumped);
    gates.forget();
    gates.step(0.03, laneX(1), 0, () => true, jumped, jumped);
    expect(jumped).not.toHaveBeenCalled();
  });
});
