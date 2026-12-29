import { describe, expect, it, vi } from 'vitest';

import { createTape, runS } from './tape.js';

function rig(canBend = true) {
  const offset = {
    value: 0,
    cancelScheduledValues: vi.fn(),
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
  };
  const node = {
    offset,
    start: vi.fn(),
    stop: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
  const context = { currentTime: 0, createConstantSource: () => node };
  const tape = createTape(context as unknown as AudioContext, canBend);
  return { context, node, offset, tape };
}

describe('the tape the world is on', () => {
  it('runs with the clock until somebody slows it', () => {
    const { context, tape } = rig();
    context.currentTime = 7.5;
    expect(tape.rate).toBe(1);
    expect(tape.playedS).toBeCloseTo(7.5, 9);
  });

  it('falls straight in pitch, and counts the tape that ran', () => {
    const { context, tape } = rig();
    tape.slide(0.25, 2);
    context.currentTime = 1;
    expect(tape.rate).toBeCloseTo(0.5, 9);
    context.currentTime = 6;
    expect(tape.rate).toBeCloseTo(0.25, 9);
    let sum = 0;
    const steps = 20_000;
    for (let i = 0; i < steps; i += 1) sum += (2 * 0.25 ** ((i + 0.5) / steps)) / steps;
    expect(tape.playedS).toBeCloseTo(sum + 4 * 0.25, 6);
    expect(runS(0, 0, 3)).toBe(3);
  });

  it('turns round half way from where it is, so that nothing clicks', () => {
    const { context, offset, tape } = rig();
    tape.slide(0.25, 1);
    context.currentTime = 0.5;
    const before = tape.playedS;
    tape.slide(1, 1);
    expect(tape.playedS).toBeCloseTo(before, 9);
    expect(offset.setValueAtTime.mock.lastCall?.[0]).toBeCloseTo(-1200, 9);
    expect(offset.linearRampToValueAtTime.mock.lastCall).toEqual([0, 1.5]);
  });

  it('holds a sound until it has ended, and then lets go of it', () => {
    const { node, tape } = rig();
    const ended: (() => void)[] = [];
    const detune = {} as AudioParam;
    tape.hold({ detune, addEventListener: (_, listener) => ended.push(listener) });
    expect(node.connect).toHaveBeenCalledWith(detune);
    expect(node.disconnect).not.toHaveBeenCalled();
    ended[0]?.();
    expect(node.disconnect).toHaveBeenCalledWith(detune);
  });

  it('stays at full speed in a browser that cannot bend a recording', () => {
    const { context, node, tape } = rig(false);
    tape.hold({ detune: {} as AudioParam, addEventListener: vi.fn() });
    tape.slide(0.4, 0.3);
    context.currentTime = 2;
    expect(node.connect).not.toHaveBeenCalled();
    expect([tape.rate, tape.playedS]).toEqual([1, 2]);
  });
});
