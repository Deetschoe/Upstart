import { describe, expect, it, vi } from 'vitest';

import type { VibrationStrength } from './controller-settings.js';
import type { PadActuator, PadDevice } from './gamepad.js';
import {
  HAPTIC_BUZZ_MS,
  HAPTIC_EFFECTS,
  crashStrength,
  createHapticMixer,
  createHaptics,
  landingStrength,
  type HapticEffect,
  type HapticMixer,
  type HapticOutput,
  type HapticSources,
} from './haptics.js';

const FRAME_S = 1 / 60;
const STANDING: HapticSources = Object.freeze({ mode: 'onFoot' });
const EFFECTS = Object.keys(HAPTIC_EFFECTS) as HapticEffect[];

function run(mixer: HapticMixer, seconds: number, sources: HapticSources | null): HapticOutput[] {
  return Array.from({ length: Math.round(seconds / FRAME_S) }, () => mixer.step(FRAME_S, sources));
}

function peak(frames: readonly HapticOutput[], channel: keyof HapticOutput): number {
  return Math.max(...frames.map((frame) => frame[channel]));
}

function mean(frames: readonly HapticOutput[]): number {
  return frames.reduce((sum, frame) => sum + frame.strong + frame.weak, 0) / frames.length;
}

function loudness(frames: readonly HapticOutput[]): number {
  return Math.max(...frames.map((frame) => frame.strong + frame.weak));
}

describe('one-shot effects', () => {
  it.each(EFFECTS)('%s can be felt, stays in range and ends', (effect) => {
    const mixer = createHapticMixer();
    mixer.play(effect);
    const frames = run(mixer, 2, STANDING);
    expect(loudness(frames)).toBeGreaterThan(0.1);
    // The one-channel pads add the motors together and clip, which would flatten the shape.
    expect(loudness(frames)).toBeLessThanOrEqual(1.15);
    expect(frames.at(-1)).toEqual({ strong: 0, weak: 0, leftTrigger: 0, rightTrigger: 0 });
  });

  it('is not skipped by a frame longer than the effect', () => {
    const mixer = createHapticMixer();
    mixer.play('slotTick');
    expect(mixer.step(0.1, STANDING).weak).toBeGreaterThan(0.1);
  });

  it('ranks what happened: swing, hit, finisher', () => {
    const felt = (effect: HapticEffect): number => {
      const mixer = createHapticMixer();
      mixer.play(effect);
      return mean(run(mixer, 0.5, STANDING));
    };
    expect(felt('punchSwing')).toBeLessThan(felt('punchHit') / 3);
    expect(felt('punchHit')).toBeLessThan(felt('comboFinisher'));
    expect(felt('menuMove')).toBeLessThan(felt('menuConfirm'));
  });

  it('waits for the moment it belongs to', () => {
    const mixer = createHapticMixer();
    mixer.play('punchHit', { delayS: 0.3 });
    expect(peak(run(mixer, 0.28, STANDING), 'strong')).toBe(0);
    expect(peak(run(mixer, 0.1, STANDING), 'strong')).toBeGreaterThan(0.6);
  });

  it('waits longer for a fist in slowed time, and buzzes as long as ever', () => {
    const slowed = createHapticMixer(() => 0.4);
    slowed.play('punchHit', { delayS: 0.3 });
    expect(peak(run(slowed, 0.7, STANDING), 'strong')).toBe(0);
    const late = run(slowed, 1, STANDING);
    const usual = createHapticMixer();
    usual.play('punchHit');
    const now = run(usual, 1, STANDING);
    const felt = (all: typeof now): number => all.filter((one) => one.strong > 0).length;
    expect(peak(late, 'strong')).toBeCloseTo(peak(now, 'strong'), 1);
    expect(Math.abs(felt(late) - felt(now))).toBeLessThanOrEqual(1);
  });

  it('does not let a scrape cut off the crash it follows', () => {
    const mixer = createHapticMixer();
    mixer.play('crash', { strength: 1 });
    mixer.step(FRAME_S, STANDING);
    mixer.play('crash', { strength: 0.25 });
    expect(mixer.step(FRAME_S, STANDING).strong).toBeGreaterThan(0.9);
  });

  it('never leaves the range, however much happens at once', () => {
    const mixer = createHapticMixer();
    for (let round = 0; round < 3; round += 1) {
      for (const effect of EFFECTS) mixer.play(effect, { delayS: round * 0.01 });
    }
    for (const frame of run(mixer, 1, { mode: 'driving', speedMps: 40, boosting: true })) {
      for (const level of Object.values(frame) as number[]) {
        expect(level).toBeGreaterThanOrEqual(0);
        expect(level).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('scaled impacts', () => {
  it('ignores a kerb, taps for a hop and thumps for a roof', () => {
    expect(landingStrength(2)).toBe(0);
    expect(landingStrength(6.2)).toBeGreaterThan(0.2);
    expect(landingStrength(6.2)).toBeLessThan(0.3);
    expect(landingStrength(-20)).toBe(1);
  });

  it('grows with the speed a wall took', () => {
    expect(crashStrength(1)).toBe(0);
    expect(crashStrength(4)).toBeLessThan(crashStrength(9));
    expect(crashStrength(60)).toBe(1);
    expect(crashStrength(Number.NaN)).not.toBeGreaterThan(0);
  });
});

describe('continuous sources', () => {
  const felt = (sources: HapticSources, seconds = 3): HapticOutput[] =>
    run(createHapticMixer(), seconds, sources);

  it('says nothing about walking or running', () => {
    expect(loudness(felt({ mode: 'onFoot', speedMps: 6.4, throttle: 1 }))).toBe(0);
  });

  it('idles, pulls and boosts, in that order, and stays under an impact', () => {
    const idle = mean(felt({ mode: 'driving' }));
    const cruise = mean(felt({ mode: 'driving', speedMps: 20 }));
    const pull = mean(felt({ mode: 'driving', speedMps: 20, throttle: 1 }));
    const boost = felt({ mode: 'driving', speedMps: 40, throttle: 1, boosting: true });
    expect(idle).toBeGreaterThan(0);
    expect(cruise).toBeGreaterThan(idle);
    expect(pull).toBeGreaterThan(cruise);
    expect(mean(boost)).toBeGreaterThan(pull * 1.5);
    expect(loudness(boost)).toBeLessThan(0.65);
  });

  it('shakes with the back tyres spinning, standing still', () => {
    const idle = mean(felt({ mode: 'driving' }));
    const spinning = felt({ mode: 'driving', throttle: 1, wheelspin: 1 });
    expect(mean(spinning)).toBeGreaterThan(idle + 0.15);
    expect(loudness(spinning)).toBeLessThan(1);
  });

  it('feels a slide on the light motor, and not in a parked car', () => {
    const straight = mean(felt({ mode: 'driving', speedMps: 15 }));
    expect(mean(felt({ mode: 'driving', speedMps: 15, slipRad: -0.5 }))).toBeGreaterThan(
      straight + 0.2,
    );
    expect(mean(felt({ mode: 'driving', slipRad: 0.5 }))).toBeCloseTo(
      mean(felt({ mode: 'driving' })),
    );
  });

  it('gives a bicycle a road and no engine', () => {
    expect(loudness(felt({ mode: 'cycling', throttle: 1 }))).toBe(0);
    const riding = felt({ mode: 'cycling', speedMps: 8 });
    expect(peak(riding, 'weak')).toBeGreaterThan(0.1);
    expect(peak(riding, 'strong')).toBe(0);
  });

  it('raises the wind with speed', () => {
    expect(mean(felt({ mode: 'flying', speedMps: 8 }))).toBeLessThan(0.04);
    expect(mean(felt({ mode: 'flying', speedMps: 40 }))).toBeGreaterThan(0.15);
  });

  it('beats faster as health runs out, and stops when it has', () => {
    const beats = (health: number): number => {
      const frames = felt({ mode: 'onFoot', health }, 10).map((frame) => frame.strong);
      const top = Math.max(...frames);
      // Every lub reaches the top; the dub does not.
      return frames.filter((level, i) => level > top * 0.95 && (frames[i - 1] ?? 0) <= top * 0.95)
        .length;
    };
    expect(loudness(felt({ mode: 'onFoot', health: 0.5 }))).toBe(0);
    expect(beats(0.28)).toBeGreaterThan(9);
    expect(beats(0.05)).toBeGreaterThan(beats(0.28) + 4);
    expect(loudness(felt({ mode: 'onFoot', health: 0 }))).toBe(0);
  });

  it('steps back for an impact', () => {
    const mixer = createHapticMixer();
    mixer.play('punchHit');
    const { strong } = mixer.step(FRAME_S, { mode: 'driving', throttle: 1, speedMps: 27 });
    expect(strong).toBeLessThan(0.8);
  });

  it('survives a simulation that hands it nonsense', () => {
    const [frame] = felt(
      { mode: 'driving', speedMps: Number.NaN, slipRad: Number.NaN, health: Number.NaN },
      FRAME_S,
    );
    expect(Object.values(frame ?? {}).every(Number.isFinite)).toBe(true);
  });
});

describe('a stopped simulation', () => {
  it('drops the world at once and lets a menu tick through', () => {
    const mixer = createHapticMixer();
    mixer.play('crash');
    run(mixer, 0.05, { mode: 'driving', speedMps: 20 });
    mixer.play('menuMove');
    const paused = mixer.step(FRAME_S, null);
    expect(paused.strong).toBe(0);
    expect(paused.weak).toBeCloseTo(0.12);
    expect(peak(run(mixer, 1, STANDING), 'strong')).toBe(0);
  });
});

describe('createHaptics', () => {
  function rig(actuatorParts: Partial<PadActuator> = {}) {
    let timeMs = 0;
    const playEffect = vi.fn<PadActuator['playEffect']>(() => Promise.resolve('complete'));
    const reset = vi.fn(() => Promise.resolve('complete'));
    const listeners = new Set<() => void>();
    const page = {
      hidden: false,
      addEventListener: (_: 'visibilitychange', listener: () => void) => listeners.add(listener),
      removeEventListener: (_: 'visibilitychange', listener: () => void) =>
        listeners.delete(listener),
    };
    const pad = (index: number, actuator: PadActuator | null): PadDevice => ({
      index,
      id: 'DualSense',
      mapping: 'standard',
      connected: true,
      axes: [],
      buttons: [],
      vibrationActuator: actuator,
    });
    const at = {
      device: pad(0, { playEffect, reset, ...actuatorParts }) as PadDevice | null,
      strength: 'full' as VibrationStrength,
    };
    const haptics = createHaptics({
      device: () => at.device,
      strength: () => at.strength,
      now: () => timeMs,
      page,
    });
    const frames = (count: number, sources: HapticSources | null, inHand = true): void => {
      for (let i = 0; i < count; i += 1) {
        timeMs += 1000 / 60;
        haptics.update(sources, inHand);
      }
    };
    const hide = (): void => {
      page.hidden = true;
      for (const listener of listeners) listener();
    };
    return { at, haptics, playEffect, reset, frames, hide, pad, listeners };
  }

  it('sends nothing while there is nothing to feel', () => {
    const { frames, playEffect, reset } = rig();
    frames(120, STANDING);
    expect(playEffect).not.toHaveBeenCalled();
    expect(reset).not.toHaveBeenCalled();
  });

  it('plays a hit on the next frame and stops the motors once, when it is over', () => {
    const { frames, haptics, playEffect, reset } = rig();
    frames(1, STANDING);
    haptics.play('punchHit');
    frames(1, STANDING);
    expect(playEffect).toHaveBeenCalledTimes(1);
    expect(playEffect.mock.calls[0]?.[0]).toBe('dual-rumble');
    expect(playEffect.mock.calls[0]?.[1].strongMagnitude).toBeCloseTo(0.72);
    frames(60, STANDING);
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('refreshes a steady engine before the last buzz runs out, and not every frame', () => {
    const { frames, playEffect } = rig();
    frames(600, { mode: 'driving' });
    expect(playEffect.mock.calls.length).toBeGreaterThanOrEqual(10_000 / HAPTIC_BUZZ_MS);
    expect(playEffect.mock.calls.length).toBeLessThan(80);
  });

  it('keeps to about thirty messages a second in the busiest drive', () => {
    const { frames, playEffect } = rig();
    frames(600, { mode: 'driving', speedMps: 40, throttle: 1, boosting: true, slipRad: 0.4 });
    expect(playEffect.mock.calls.length).toBeLessThanOrEqual(330);
  });

  it.each([
    ['a menu', (r: ReturnType<typeof rig>) => r.frames(1, null)],
    ['a hidden tab', (r: ReturnType<typeof rig>) => r.hide()],
    ['the keyboard', (r: ReturnType<typeof rig>) => r.frames(1, STANDING, false)],
    [
      'the switch',
      (r: ReturnType<typeof rig>) => {
        r.at.strength = 'off';
        r.frames(1, STANDING);
      },
    ],
    [
      'unplugging',
      (r: ReturnType<typeof rig>) => {
        r.at.device = null;
        r.frames(1, STANDING);
      },
    ],
    [
      'another pad',
      (r: ReturnType<typeof rig>) => {
        r.at.device = r.pad(1, null);
        r.frames(1, STANDING);
      },
    ],
    ['dispose', (r: ReturnType<typeof rig>) => r.haptics.dispose()],
  ])('is stopped at once by %s', (_, act) => {
    const r = rig();
    r.haptics.play('crash');
    r.frames(3, { mode: 'driving', speedMps: 20 });
    expect(r.reset).not.toHaveBeenCalled();
    const sends = r.playEffect.mock.calls.length;
    act(r);
    expect(r.reset).toHaveBeenCalledTimes(1);
    expect(r.playEffect.mock.calls.length).toBe(sends);
  });

  it('is gentler on light', () => {
    const { at, frames, haptics, playEffect } = rig();
    at.strength = 'light';
    haptics.play('punchHit');
    frames(1, STANDING);
    expect(playEffect.mock.calls[0]?.[1].strongMagnitude).toBeCloseTo(0.72 * 0.45);
  });

  it('uses the trigger motors where there are some, and gives up on a pad that lied', async () => {
    const refusal = new Error('no triggers');
    refusal.name = 'NotSupportedError';
    const playEffect = vi.fn<PadActuator['playEffect']>((type) =>
      type === 'trigger-rumble' ? Promise.reject(refusal) : Promise.resolve('complete'),
    );
    const { frames, haptics } = rig({ effects: ['dual-rumble', 'trigger-rumble'], playEffect });
    haptics.play('punchHit');
    frames(1, STANDING);
    expect(playEffect.mock.calls[0]?.[0]).toBe('trigger-rumble');
    expect(playEffect.mock.calls[0]?.[1].rightTrigger).toBeCloseTo(0.5);
    await Promise.resolve();
    await Promise.resolve();
    haptics.play('comboFinisher');
    frames(1, STANDING);
    expect(playEffect.mock.calls.at(-1)?.[0]).toBe('dual-rumble');
  });

  it('is silent, not broken, without an actuator or with one that throws', () => {
    const bare = rig();
    bare.at.device = bare.pad(0, null);
    const angry = rig({
      playEffect: () => {
        throw new Error('no');
      },
    });
    for (const { haptics, frames } of [bare, angry]) {
      haptics.play('crash');
      expect(() => {
        frames(60, { mode: 'driving', speedMps: 20 });
        haptics.dispose();
      }).not.toThrow();
    }
  });

  it('stops an old browser with a silent buzz, having no reset', () => {
    const { haptics, frames, playEffect } = (() => {
      const r = rig();
      r.at.device = r.pad(0, { playEffect: r.playEffect });
      return r;
    })();
    haptics.play('punchHit');
    frames(1, STANDING);
    haptics.stop();
    expect(playEffect.mock.calls.at(-1)?.[1]).toMatchObject({
      strongMagnitude: 0,
      weakMagnitude: 0,
    });
  });

  it('lets go of the page when disposed', () => {
    const { haptics, listeners } = rig();
    haptics.dispose();
    haptics.dispose();
    expect(listeners.size).toBe(0);
  });
});
