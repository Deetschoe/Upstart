import { describe, expect, it, vi } from 'vitest';

import { createCueBank } from './cue-bank.js';
import { createCuePicker, placeCue } from './cue-choice.js';
import { CUES } from './cues.js';

describe('createCuePicker', () => {
  it('never plays the same take twice running, and gets round to all of them', () => {
    const picker = createCuePicker();
    const seen = new Set<number>();
    let last = -1;
    for (let i = 0; i < 300; i += 1) {
      const choice = picker.pick('punch', i);
      expect(choice?.take).not.toBe(last);
      last = choice?.take ?? -1;
      seen.add(last);
    }
    expect(seen.size).toBe(CUES.punch.takes);
  });

  it('holds back one asked for again too soon', () => {
    const picker = createCuePicker(() => 0.5);
    expect(picker.pick('stepTar', 1)).not.toBeNull();
    expect(picker.pick('stepTar', 1.05)).toBeNull();
    expect(picker.pick('stepTar', 1.3)).not.toBeNull();
  });

  it('keeps bells in tune', () => {
    expect(createCuePicker(() => 0.99).pick('objectiveDone', 0)?.rate).toBe(1);
  });
});

describe('placeCue', () => {
  const south = { x: 0, z: 0, forwardX: 0, forwardZ: 1 };

  it('puts the west on the right of somebody facing south', () => {
    expect(placeCue('punch', { x: -8, z: 0 }, south).pan).toBeGreaterThan(0.5);
    expect(placeCue('punch', { x: 8, z: 0 }, south).pan).toBeLessThan(-0.5);
    expect(placeCue('punch', { x: 0, z: 8 }, south).pan).toBeCloseTo(0);
  });

  it('fades to nothing at the edge of its range', () => {
    const at = (z: number): number => placeCue('punch', { x: 0, z }, south).gain;
    expect(at(1)).toBe(1);
    expect(at(10)).toBeGreaterThan(at(20));
    expect(at(30)).toBe(0);
  });
});

describe('createCueBank', () => {
  const buffer = { duration: 2 } as AudioBuffer;

  it('fetches a group once, and lets a loop go again', async () => {
    const decode = vi.fn(() => Promise.resolve(buffer));
    const bank = createCueBank({ decode });
    expect(bank.ready('airport')).toBe(false);
    await Promise.all([bank.load('airport'), bank.load('airport')]);
    expect(bank.ready('airport')).toBe(true);
    const files = decode.mock.calls.length;
    expect(bank.heldS).toBe(files * 2);
    await bank.loadCue('ambWind');
    expect(bank.take('ambWind', 0)).toBe(buffer);
    bank.forget('ambWind');
    expect(bank.take('ambWind', 0)).toBeUndefined();
    await bank.loadCue('ambWind');
    expect(decode).toHaveBeenCalledTimes(files + 2);
  });

  it('gives up on a file that will not decode, once', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const bank = createCueBank({ decode: () => Promise.reject(new Error('no')) });
    await bank.load('airport');
    await bank.loadCue('scanner');
    expect(bank.ready('airport')).toBe(true);
    expect(new Set(bank.failed).size).toBe(bank.failed.length);
    warn.mockRestore();
  });
});
