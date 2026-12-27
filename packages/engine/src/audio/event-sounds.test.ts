import { describe, expect, it, vi } from 'vitest';

import { createHaptics } from '../input/haptics.js';
import type { StoryView } from '../gameplay/story.js';
import type { CueLoop, CueOptions } from './cue-player.js';
import { CUES, type CueName } from './cues.js';
import { crashCues, EFFECT_CUES, withEventSounds } from './event-sounds.js';
import { createSilentMixer, type Mixer } from './mixer.js';
import { createStateSounds } from './state-sounds.js';
import { createStorySounds } from './story-sounds.js';

function listening(): { mixer: Mixer; heard: CueName[]; running: Set<CueName> } {
  const heard: CueName[] = [];
  const running = new Set<CueName>();
  const mixer: Mixer = {
    ...createSilentMixer(),
    cue(name: CueName): boolean {
      heard.push(name);
      return true;
    },
    cueLoop(name: CueName, _options?: CueOptions): CueLoop {
      running.add(name);
      return {
        setRate: () => undefined,
        setGain: () => undefined,
        setAt: () => undefined,
        stop: () => void running.delete(name),
      };
    },
  };
  return { mixer, heard, running };
}
const still = { mode: 'driving', speedMps: 0 } as const;

describe('crashCues', () => {
  it('has three sizes, and debris off the bigger two', () => {
    expect(crashCues(0)).toEqual([]);
    expect(crashCues(0.3).map((cue) => cue.name)).toEqual(['crashSoft']);
    expect(crashCues(0.6).map((cue) => cue.name)).toEqual(['crashMid', 'crashDebris']);
    expect(crashCues(1).map((cue) => cue.name)).toEqual(['crashHard', 'crashDebris']);
  });
});

describe('withEventSounds', () => {
  const setUp = (): ReturnType<typeof listening> & {
    haptics: ReturnType<typeof withEventSounds>;
    wait: (seconds: number) => void;
  } => {
    const ears = listening();
    let now = 0;
    const haptics = withEventSounds(
      createHaptics({ device: () => null, strength: () => 'full' }),
      ears.mixer,
      () => now,
    );
    return { ...ears, haptics, wait: (seconds) => (now += seconds) };
  };

  it('passes the vibration on', () => {
    const inner = createHaptics({ device: () => null, strength: () => 'full' });
    const play = vi.spyOn(inner, 'play');
    withEventSounds(inner, listening().mixer).play('punchHit');
    expect(play).toHaveBeenCalledWith('punchHit', {});
  });

  it('plays what goes with each effect', () => {
    for (const [effect, cues] of Object.entries(EFFECT_CUES)) {
      const { haptics, heard } = setUp();
      haptics.play(effect as keyof typeof EFFECT_CUES);
      expect(heard, effect).toEqual(cues.map((cue) => cue.name));
      for (const name of heard) expect(CUES[name].loop, name).toBeUndefined();
    }
  });

  it('lands softly from a hop and hard from a roof', () => {
    const { haptics, heard } = setUp();
    haptics.land(4);
    haptics.land(6.2);
    haptics.land(15);
    expect(heard).toEqual(['landSoft', 'landHard']);
  });

  it('scrapes along the wall it has already hit', () => {
    const { haptics, heard, wait } = setUp();
    haptics.crash(30);
    const first = heard.length;
    wait(0.2);
    haptics.crash(30);
    expect(heard.slice(first)).toEqual(['scrape']);
  });

  it('sets off an alarm after a bad one, and not for ever', () => {
    const { haptics, running, wait } = setUp();
    haptics.crash(60);
    expect(running).toContain('carAlarm');
    wait(20);
    haptics.update(still);
    expect(running).not.toContain('carAlarm');
  });

  it('is quiet when stopped', () => {
    const { haptics, running } = setUp();
    haptics.update({ mode: 'driving', speedMps: 20, slipRad: 0.6 });
    expect([...running].sort()).toEqual(['burnout', 'tyreRoll']);
    haptics.stop();
    expect(running.size).toBe(0);
  });
});

describe('createStateSounds', () => {
  const names = (cues: readonly { name: CueName }[]): CueName[] => cues.map((cue) => cue.name);

  it('says nothing about how the game began, and gives a car its door', () => {
    const state = createStateSounds();
    expect(state.step(0.016, { mode: 'onFoot' })).toEqual([]);
    expect(names(state.step(0.016, still))).toEqual(['carDoorPull', 'carDoorClose', 'engineStart']);
    expect(names(state.step(0.016, { mode: 'onFoot' }))).toEqual(['carDoorOpen', 'carDoorClose']);
    expect(names(state.step(0.016, { mode: 'cycling' }))).toEqual(['bikeMount']);
  });

  it('changes up once on the way past a gear', () => {
    const state = createStateSounds();
    let shifts = 0;
    for (const speedMps of [0, 6.9, 7.1, 6.9, 7.1, 6.8, 7.2]) {
      shifts += state.step(0.1, { mode: 'driving', speedMps, throttle: 1 }).length;
    }
    expect(shifts).toBe(1);
  });

  it('beats when health is low, and not when it is gone', () => {
    const state = createStateSounds();
    expect(names(state.step(0.1, { mode: 'onFoot', health: 0.2 }))).toEqual(['healthLow']);
    expect(state.step(0.1, { mode: 'onFoot', health: 0.2 })).toEqual([]);
    expect(state.step(5, { mode: 'onFoot', health: 0 })).toEqual([]);
  });

  it('stops beating once it has been heard, and starts again after getting better', () => {
    const state = createStateSounds();
    const beatsAt = (health: number): number => {
      let beats = 0;
      for (let i = 0; i < 40; i += 1) beats += state.step(1.2, { mode: 'onFoot', health }).length;
      return beats;
    };
    expect(beatsAt(0.2)).toBe(8);
    expect(beatsAt(1)).toBe(0);
    expect(beatsAt(0.2)).toBe(8);
  });
});

describe('createStorySounds', () => {
  const view = (chapter: number, x: number, distanceM: number): StoryView =>
    ({
      active: true,
      finished: false,
      chapter: { number: chapter, count: 5, title: '' },
      marker: { x, z: 0 },
      distanceM,
    }) as StoryView;

  it('marks a chapter, a new place and getting there, once each', () => {
    const { mixer, heard } = listening();
    const step = createStorySounds(mixer);
    step(null, true);
    step(view(1, 0, 40), true);
    step(view(1, 0, 40), true);
    step(view(1, 0, 3), true);
    step(view(1, 0, 3), true);
    step(view(1, 90, 90), true);
    step(view(1, 90, 90), false);
    step(view(1, 90, 90), false);
    expect(heard).toEqual(['chapterStart', 'arrived', 'waypoint', 'storyFail']);
  });
});
