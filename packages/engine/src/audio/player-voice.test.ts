import { existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import type { Clip } from './mixer.js';
import { createPlayerVoice } from './player-voice.js';
import { VOICE_LINES, VOICES, voiceLineUrl, type Situation } from './voice-lines.js';
import { createVoiceSettings } from './voice-settings.js';

const SITUATIONS = Object.keys(VOICE_LINES) as Situation[];
const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

function rig(loadClip?: (url: string) => Promise<Clip | null>, random?: () => number) {
  const at = { s: 100 };
  const played: string[] = [];
  const stopped = vi.fn();
  const settings = createVoiceSettings(null);
  const clipOf = (url: string): Clip => ({
    durationS: 2,
    play: () => {
      played.push(url);
      return { setRate: vi.fn(), setGain: vi.fn(), stop: stopped };
    },
  });
  const load = vi.fn(loadClip ?? ((url: string) => Promise.resolve(clipOf(url))));
  const onSpeak = vi.fn();
  const voice = createPlayerVoice({
    mixer: { loadClip: load },
    settings,
    now: () => at.s,
    onSpeak,
    ...(random === undefined ? {} : { random }),
  });
  return { at, played, stopped, settings, load, voice, onSpeak, clipOf };
}

describe('createPlayerVoice', () => {
  it('fetches nothing until something is wanted', async () => {
    const { voice, load, played } = rig();
    expect(load).not.toHaveBeenCalled();
    voice.prepare(['hello']);
    expect(load).toHaveBeenCalledTimes(1);
    expect(voice.say('hello')).toBeGreaterThan(0.5);
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    expect(played).toHaveLength(1);
  });

  it('never says the same line twice running, and gets round to all of them', async () => {
    const { voice, at, played } = rig();
    for (let time = 0; time < 60; time += 1) {
      voice.say('hit');
      await settle();
      at.s += 30;
    }
    expect(played).toHaveLength(60);
    expect(played.some((url, index) => url === played[index - 1])).toBe(false);
    expect(new Set(played).size).toBe(VOICE_LINES.hit.length);
  });

  it('has a catchphrase for about three landings in ten, and an ow for every punch', () => {
    let seed = 7;
    const random = (): number => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
    const { voice, at } = rig(undefined, random);
    const share = (situation: Situation): number => {
      let said = 0;
      for (let time = 0; time < 1000; time += 1) {
        if (voice.say(situation) > 0) said += 1;
        at.s += 60;
      }
      return said / 1000;
    };
    for (const situation of ['landing', 'nearMiss', 'bump', 'crash', 'coffee', 'money'] as const) {
      expect(share(situation)).toBeGreaterThan(0.24);
      expect(share(situation)).toBeLessThan(0.36);
    }
    expect(share('hit')).toBe(1);
    expect(share('hello')).toBe(1);
  });

  it('finishes one line before another, unless the second matters more', async () => {
    const { voice, at, played, stopped } = rig();
    voice.say('hello');
    await settle();
    expect(voice.talking).toBe(true);
    expect(voice.say('cheeky')).toBe(0);
    expect(voice.say('hit')).toBeGreaterThan(0);
    await settle();
    expect(stopped).toHaveBeenCalledTimes(1);
    expect(played.at(-1)).toContain('/hit-');
    at.s += 3;
    expect(voice.talking).toBe(false);
  });

  it('does not remark on everything', async () => {
    const { voice, at } = rig(undefined, () => 0);
    expect(voice.say('crash')).toBeGreaterThan(0);
    await settle();
    at.s += 5;
    expect(voice.say('crash')).toBe(0);
    expect(voice.say('money')).toBeGreaterThan(0);
  });

  it('drops a recording that comes too late or not at all, and carries on', async () => {
    let arrive: (clip: Clip | null) => void = () => undefined;
    const slow = rig(() => new Promise((done) => (arrive = done)));
    slow.voice.say('hit');
    slow.at.s += 2;
    arrive(slow.clipOf('late'));
    await settle();
    expect(slow.played).toEqual([]);
    expect(slow.voice.talking).toBe(false);

    const missing = rig(() => Promise.resolve(null));
    missing.voice.say('hello');
    await settle();
    expect(missing.onSpeak).not.toHaveBeenCalled();
    expect(missing.voice.talking).toBe(false);
    // Asked for again, in case it was only the network. The words are there to be read.
    missing.settings.set({ captions: true });
    missing.voice.prepare(['hello']);
    await settle();
    missing.voice.prepare(['hello']);
    expect(missing.load).toHaveBeenCalledTimes(3);
    missing.voice.say('hello');
    await settle();
    expect(missing.onSpeak).toHaveBeenCalledTimes(1);
  });

  it('is silent when switched off, and still writes it out for whoever asked', async () => {
    const { voice, settings, load, onSpeak } = rig();
    settings.set({ voice: 'off' });
    expect(voice.say('hello')).toBe(0);
    settings.set({ captions: true });
    expect(voice.say('hello')).toBeGreaterThan(0);
    await settle();
    expect(load).not.toHaveBeenCalled();
    expect(onSpeak).toHaveBeenCalledTimes(1);
  });
});

describe('voice settings', () => {
  it('remembers a choice and survives nonsense under the key', () => {
    const kept = new Map<string, string>();
    const storage = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    };
    createVoiceSettings(storage).set({ voice: 'bright', captions: true });
    expect(createVoiceSettings(storage)).toMatchObject({ voice: 'bright', captions: true });
    for (const junk of ['{', '7', '{"voice":"nobody","captions":3}']) {
      kept.set('upstart.voice', junk);
      expect(createVoiceSettings(storage)).toMatchObject({ voice: 'mellow', captions: false });
    }
  });
});

describe('the recordings', () => {
  const root = fileURLToPath(new URL('../../../..', import.meta.url));

  it('there is one of every line in every voice, and nothing left over', () => {
    let bytes = 0;
    for (const voice of VOICES) {
      const wanted = SITUATIONS.flatMap((situation) =>
        VOICE_LINES[situation].map((_, index) => voiceLineUrl(voice, situation, index)),
      );
      expect(wanted.length).toBeGreaterThanOrEqual(40);
      for (const url of wanted) {
        expect(existsSync(root + url), url).toBe(true);
        bytes += statSync(root + url).size;
      }
      const files = readdirSync(`${root}/content/voice/${voice}`);
      expect(files.filter((file) => file.endsWith('.mp3'))).toHaveLength(wanted.length);
    }
    expect(bytes).toBeLessThan(3.2 * 1024 * 1024);
  });
});
