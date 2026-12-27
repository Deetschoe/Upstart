import { describe, expect, it } from 'vitest';
import type { SpeechPlace, SpeechSound } from './mixer.js';
import { createVoices, EARSHOT_M, heardFrom, MOST_VOICES, type Ear } from './voices.js';

const EAR: Ear = { x: 0, z: 0, forwardX: 0, forwardZ: -1 };
const LINE = 'Dear neighbor. This is how I talk in person as well.';

function bench(level = 1) {
  const playing: { at: SpeechPlace; stopped: boolean }[] = [];
  const voices = createVoices({
    speechLevel: level,
    speech: (_samples, _rate, at): SpeechSound => {
      const one = { at, stopped: false };
      playing.push(one);
      return {
        place: (gain, pan) => {
          one.at = { gain, pan };
        },
        stop: () => {
          one.stopped = true;
        },
      };
    },
  });
  voices.update(0, EAR);
  return { voices, playing, live: () => playing.filter(({ stopped }) => !stopped).length };
}

describe('people talking', () => {
  it('gets quieter with distance and sits on the side they stand on', () => {
    const near = heardFrom({ x: 2, z: 0 }, EAR);
    const far = heardFrom({ x: 15, z: 0 }, EAR);
    expect(near.gain).toBe(1);
    expect(far.gain).toBeLessThan(0.3);
    expect(far.pan).toBeGreaterThan(0.3);
    expect(heardFrom({ x: -15, z: 0 }, EAR).pan).toBeCloseTo(-far.pan);
    expect(heardFrom({ x: EARSHOT_M, z: 0 }, EAR).gain).toBe(0);
  });

  it('is never more than a few at once, and those are the nearest', () => {
    const { voices, live } = bench();
    const crowd = [20, 4, 8, 12, 25].map((x) => ({ x, z: 0 }));
    crowd.forEach((who, index) => {
      voices.say(who, String(index), LINE);
    });
    expect(live()).toBe(MOST_VOICES);
    expect(crowd.map((who) => voices.isTalking(who))).toEqual([false, true, true, true, false]);
  });

  it('stops at once when told, when it is over and when the player has gone', () => {
    const { voices, live } = bench();
    const gus = { x: 2, z: 0 };
    voices.say(gus, 'gus', LINE);
    voices.hush(gus);
    expect(live()).toBe(0);
    voices.say(gus, 'gus', LINE);
    voices.update(1, { ...EAR, x: 90 });
    expect(live()).toBe(0);
    voices.update(0, EAR);
    voices.say(gus, 'gus', LINE);
    let opened = 0;
    let shut = 0;
    for (let t = 0; t < 20; t += 0.02) {
      voices.update(0.02, EAR);
      if (!voices.isTalking(gus)) continue;
      if (voices.isOpen(gus)) opened += 1;
      else shut += 1;
    }
    expect(voices.isTalking(gus)).toBe(false);
    expect(opened).toBeGreaterThan(20);
    expect(shut).toBeGreaterThan(10);
  });

  it('makes nothing at all with the voices off, or out of earshot', () => {
    const off = bench(0);
    off.voices.say({ x: 1, z: 0 }, 'gus', LINE);
    const { voices, playing } = bench();
    voices.say({ x: 80, z: 0 }, 'gus', LINE);
    expect([off.playing.length, playing.length]).toEqual([0, 0]);
  });
});
