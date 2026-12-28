import { describe, expect, it, vi } from 'vitest';

import { createChaseMusic } from './chase-music.js';
import { createChaseSettings } from './chase-settings.js';

/** As much of an audio context as the music touches. Levels jump instead of gliding. */
function fakeContext(): { context: AudioContext; running: () => string[]; clock: { now: number } } {
  const clock = { now: 0 };
  const live = new Set<{ name: string; at: number; gain: { value: number } }>();
  const param = (): object => {
    const it = {
      value: 0,
      cancelScheduledValues: vi.fn(),
      setValueAtTime: (value: number) => (it.value = value),
      linearRampToValueAtTime: (value: number) => (it.value = value),
    };
    return it;
  };
  const context = {
    get currentTime() {
      return clock.now;
    },
    createGain: () => ({ gain: param(), connect: vi.fn(), disconnect: vi.fn() }),
    createBufferSource: () => {
      const entry = { name: '', at: 0, gain: { value: 0 } };
      const source = {
        buffer: null as null | { name: string },
        connect: (to: { gain: { value: number } }) => (entry.gain = to.gain),
        disconnect: vi.fn(),
        start: (_when: number, offset: number) => {
          entry.name = source.buffer?.name ?? '';
          entry.at = offset;
          live.add(entry);
        },
        stop: () => live.delete(entry),
      };
      return source;
    },
  };
  return {
    context: context as unknown as AudioContext,
    running: () => [...live].map(({ name, at }) => `${name}@${at.toFixed(1)}`),
    clock,
  };
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 12; i += 1) await Promise.resolve();
};

function setUp(own: boolean, has = (_url: string): boolean => true) {
  const fake = fakeContext();
  const asked: string[] = [];
  const decode = (url: string): Promise<AudioBuffer | null> => {
    const name = /([a-z]+-\d)\.mp3$/.exec(url)?.[1] ?? '';
    asked.push(name);
    return Promise.resolve(has(url) ? ({ name, duration: 40.2 } as unknown as AudioBuffer) : null);
  };
  const music = createChaseMusic(fake.context, {} as AudioNode, {
    hasOwnTracks: () => own,
    decode,
  });
  return { ...fake, asked, music };
}

describe('the chase music', () => {
  it('asks for nothing before there is a star', async () => {
    const { asked, music } = setUp(false);
    music.play(0);
    music.setGain(0.5);
    await settle();
    expect(asked).toEqual([]);
  });

  it('adds a layer for every star, on the beat of those that are playing', async () => {
    const { asked, clock, music, running } = setUp(false);
    music.play(1);
    await settle();
    expect(running()).toEqual(['layer-1@0.1']);
    // The next one is there before it is needed.
    expect(asked).toEqual(['layer-1', 'layer-2']);
    clock.now = 43;
    music.play(2);
    await settle();
    expect(running()).toEqual(['layer-1@0.1', 'layer-2@3.1']);
  });

  it('is gone with the last star, and starts again from nothing', async () => {
    const { clock, music, running } = setUp(false);
    music.play(3);
    await settle();
    expect(running()).toHaveLength(3);
    music.play(0);
    await settle();
    expect(running()).toEqual([]);
    clock.now = 99;
    music.play(1);
    await settle();
    expect(running()).toEqual(['layer-1@0.1']);
  });

  it('plays one track a star where somebody has their own', async () => {
    const { asked, clock, music, running } = setUp(true);
    music.play(1);
    await settle();
    clock.now = 10;
    music.play(2);
    await settle();
    expect(running()).toEqual(['star-2@0.1']);
    expect(asked).toEqual(['star-1', 'star-2', 'star-3']);
  });

  it('falls back on its own when their folder is empty', async () => {
    const { music, running } = setUp(true, (url) => !url.includes('/local/'));
    music.play(2);
    await settle();
    expect(running()).toEqual(['layer-1@0.1', 'layer-2@0.1']);
  });

  it('keeps nothing in memory after a chase in which it was switched off', async () => {
    const { asked, music } = setUp(false);
    music.play(1);
    await settle();
    music.setGain(0);
    music.play(0);
    music.setGain(1);
    music.play(1);
    await settle();
    expect(asked.filter((name) => name === 'layer-1')).toHaveLength(2);
  });

  it('is off when it is off, and comes in when it is switched on', async () => {
    const { asked, music, running } = setUp(false);
    music.setGain(0);
    music.play(2);
    await settle();
    expect(asked).toEqual([]);
    music.setGain(0.6);
    await settle();
    expect(running()).toHaveLength(2);
    music.setGain(0);
    expect(running()).toEqual([]);
  });
});

describe('its settings', () => {
  function storage(): Pick<Storage, 'getItem' | 'setItem'> {
    const kept = new Map<string, string>();
    return {
      getItem: (key) => kept.get(key) ?? null,
      setItem: (key, to) => void kept.set(key, to),
    };
  }

  it('are on at first, and remembered', () => {
    const kept = storage();
    const first = createChaseSettings(kept);
    expect([first.isOn, first.level, first.gain]).toEqual([true, 1, 1]);
    const heard = vi.fn();
    first.watch(heard);
    first.set({ level: 0.4 });
    first.set({ isOn: false });
    expect(heard).toHaveBeenCalledTimes(2);
    const again = createChaseSettings(kept);
    expect([again.isOn, again.level, again.gain]).toEqual([false, 0.4, 0]);
  });

  it('do not mind nonsense or a blocked store', () => {
    expect(createChaseSettings({ getItem: () => 'loud', setItem: vi.fn() }).gain).toBe(1);
    const blocked = createChaseSettings({
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    blocked.set({ level: 0.5 });
    expect(blocked.gain).toBe(0.5);
  });
});
