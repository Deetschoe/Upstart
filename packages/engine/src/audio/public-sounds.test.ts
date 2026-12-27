import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import { createCueBank } from './cue-bank.js';
import { cueFile, CUE_NAMES, CUES, type CueName } from './cues.js';
import { publicRecording, STAND_INS, WITHHELD } from './public-sounds.js';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

type Cut = string | readonly [string, ...unknown[]];
const RECIPE = JSON.parse(readFileSync(join(ROOT, 'scripts/sound-pack/recipe.json'), 'utf8')) as {
  libraries: Record<string, { from: string }>;
  cues: Record<string, { takes: Cut[] }>;
};

function marked(name: CueName): number[] {
  return (RECIPE.cues[name]?.takes ?? []).flatMap((cut, take) => {
    const source = typeof cut === 'string' ? cut : cut[0];
    return RECIPE.libraries[source.split(':')[0] ?? '']?.from === 'library' ? [] : [take + 1];
  });
}

describe('the sounds of a public copy', () => {
  it('leave out exactly what the recipe does not mark as library', () => {
    for (const name of CUE_NAMES) {
      const kept = WITHHELD[name] ?? [];
      const every = Array.from({ length: CUES[name].takes }, (_, take) => take + 1);
      expect(kept === 'all' ? every : kept, name).toEqual(marked(name));
    }
  });

  it('never ask for a file that is not there', () => {
    for (const name of CUE_NAMES) {
      for (let take = 0; take < CUES[name].takes; take += 1) {
        const played = publicRecording(name, take);
        if (played === null) continue;
        expect(marked(played.name), name).not.toContain(played.take + 1);
        expect(existsSync(join(ROOT, 'content/sounds', cueFile(played.name, played.take)))).toBe(
          true,
        );
      }
    }
  });

  it('are silent only for the background', () => {
    const silent = CUE_NAMES.filter((name) => publicRecording(name, 0) === null);
    expect(silent.filter((name) => CUES[name].group !== 'ambience').sort()).toEqual(
      ['airBrake', 'applause', 'birdCall', 'skateboard', 'taxiHum', 'windChime'].sort(),
    );
  });

  it('stand in for one-shots with one-shots', () => {
    for (const [name, other] of Object.entries(STAND_INS)) {
      expect(CUES[name as CueName].loop, name).toBeUndefined();
      expect(CUES[other].loop, name).toBeUndefined();
    }
  });

  it('come through the bank, each fetched once', async () => {
    const buffer = { duration: 1 } as AudioBuffer;
    const decode = vi.fn((_url: string) => Promise.resolve(buffer));
    const bank = createCueBank({ decode });
    bank.publishedOnly();
    await bank.load('body');
    await bank.loadCue('ambWind');
    const urls = decode.mock.calls.map(([url]) => url);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls).not.toContain('/content/sounds/step-pavement-1.mp3');
    expect(urls).not.toContain('/content/sounds/amb-wind-1.mp3');
    expect(bank.take('stepPavement', 3)).toBe(buffer);
    expect(bank.take('ambWind', 0)).toBeUndefined();
    expect(bank.failed).toEqual([]);
  });
});
