import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  FETCHED_LATE,
  IMPACTS,
  SFX,
  SOUND_NAMES,
  TRASH_HITS,
  pickVariant,
  type SoundName,
} from './sfx.js';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

describe('the sound catalogue', () => {
  it('gives every sound a distinct file', () => {
    const urls = SOUND_NAMES.map((name) => SFX[name].url);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it('serves the first load from public/sfx, and the long loop from outside it', () => {
    for (const name of SOUND_NAMES) {
      const { url } = SFX[name];
      const isLate = name === FETCHED_LATE;
      expect(url.startsWith(isLate ? '/content/sounds/' : '/sfx/'), name).toBe(true);
      const path = join(ROOT, isLate ? '.' : 'public', url);
      expect(existsSync(path), name).toBe(true);
      if (!isLate) expect(statSync(path).size, name).toBeLessThan(100_000);
    }
  });

  it('keeps every level inside unity, so nothing can clip the master on its own', () => {
    for (const name of SOUND_NAMES) {
      expect(SFX[name].gain).toBeGreaterThan(0);
      expect(SFX[name].gain).toBeLessThanOrEqual(1);
    }
  });

  it('names only sounds that exist', () => {
    for (const name of [...IMPACTS, ...TRASH_HITS]) {
      expect(SOUND_NAMES).toContain(name);
    }
  });
});

describe('pickVariant', () => {
  const three: readonly SoundName[] = IMPACTS;

  it('picks by the roll on the first call, when there is no history', () => {
    expect(pickVariant(three, null, 0)).toBe('impact1');
    expect(pickVariant(three, null, 0.5)).toBe('impact2');
    expect(pickVariant(three, null, 0.99)).toBe('impact3');
  });

  it('never repeats the last one, which is the entire reason it exists', () => {
    for (const last of three) {
      for (const roll of [0, 0.34, 0.5, 0.99]) {
        expect(pickVariant(three, last, roll)).not.toBe(last);
      }
    }
  });

  it('can still reach both survivors after excluding the last', () => {
    expect(pickVariant(three, 'impact2', 0)).toBe('impact1');
    expect(pickVariant(three, 'impact2', 0.99)).toBe('impact3');
  });

  it('handles a roll of exactly 1, which Math.random never returns and a test will', () => {
    // `Math.floor(1 * 3)` is 3, one past the end. Clamped rather than undefined.
    expect(pickVariant(three, null, 1)).toBe('impact3');
  });

  it('returns the only entry when there is one, last or not', () => {
    expect(pickVariant(['impact1'], 'impact1', 0.5)).toBe('impact1');
  });

  it('returns null for an empty set rather than pretending', () => {
    expect(pickVariant([], null, 0.5)).toBeNull();
  });
});
