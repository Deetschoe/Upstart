import { describe, expect, it } from 'vitest';

import { changeOver, createStateSounds } from './state-sounds.js';

describe('tyres that spin on the spot', () => {
  it('howl at a standstill, and squeal once as they let go', () => {
    const sounds = createStateSounds();
    sounds.step(1 / 60, { mode: 'driving' });
    const cues = [0.2, 0.5, 1, 1, 0.6, 1].flatMap((wheelspin) =>
      sounds.step(1 / 60, { mode: 'driving', speedMps: 0, wheelspin }),
    );
    expect(cues.filter(({ name }) => name === 'tyreSqueal')).toHaveLength(1);
    expect(sounds.loops.burnout.level).toBeGreaterThan(0.8);
    expect(sounds.loops.tyreRoll.level).toBe(0);
  });

  it('are quiet in a parked car, on foot, and while the world is stopped', () => {
    const sounds = createStateSounds();
    sounds.step(1 / 60, { mode: 'driving', slipRad: 0.5 });
    expect(sounds.loops.burnout.level).toBe(0);
    sounds.step(1 / 60, { mode: 'onFoot', wheelspin: 1 });
    expect(sounds.loops.burnout.level).toBe(0);
    sounds.step(1 / 60, { mode: 'driving', wheelspin: 1 });
    sounds.step(1 / 60, null);
    expect(sounds.loops.burnout.level).toBe(0);
  });
});

describe('getting in', () => {
  it('pulls the handle and starts the engine, unless somebody was just pulled out of there', () => {
    const own = changeOver('onFoot', 'driving').map(({ name }) => name);
    expect(own).toEqual(['carDoorPull', 'carDoorClose', 'engineStart']);
    const taken = changeOver('onFoot', 'driving', true).map(({ name }) => name);
    expect(taken).toEqual(['carDoorClose']);
  });
});
