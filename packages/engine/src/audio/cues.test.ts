import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { cueFile, cueUrl, CUE_NAMES, CUES } from './cues.js';
import { WITHHELD } from './public-sounds.js';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const SOUNDS = join(ROOT, 'content/sounds');
const FILES = CUE_NAMES.flatMap((name) =>
  Array.from({ length: CUES[name].takes }, (_, take) => cueFile(name, take)),
);
// The recordings with unclear rights are not in the repository, so a fresh copy of it, such as
// the one CI tests, has none of them. No other file may be missing.
const LEFT_OUT = new Set(
  CUE_NAMES.flatMap((name) => {
    const withheld = WITHHELD[name] ?? [];
    return Array.from({ length: CUES[name].takes }, (_, take) => take)
      .filter((take) => withheld === 'all' || withheld.includes(take + 1))
      .map((take) => cueFile(name, take));
  }),
);
const HERE = FILES.filter((file) => !LEFT_OUT.has(file) || existsSync(join(SOUNDS, file)));

function sourceOf(folder: string): string {
  return readdirSync(folder, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
    .filter((entry) => !entry.name.endsWith('.test.ts') && entry.name !== 'cues.ts')
    .map((entry) => readFileSync(join(entry.parentPath, entry.name), 'utf8'))
    .join('\n');
}

describe('the sound pack', () => {
  it('has a file for every take, and no file nobody plays', () => {
    expect(readdirSync(SOUNDS).filter((name) => name.endsWith('.mp3'))).toEqual(
      expect.arrayContaining(HERE),
    );
    expect(
      readdirSync(SOUNDS)
        // `early/` is the one of the first dozen that is too long for the first load, and `chase/`
        // is music, which `chase-music.ts` plays.
        .filter((name) => !name.startsWith('.') && !['early', 'chase'].includes(name))
        .sort(),
    ).toEqual([...HERE].sort());
  });

  it('is at least 150 different recordings', () => {
    const contents = HERE.map((file) =>
      createHash('sha256')
        .update(readFileSync(join(SOUNDS, file)))
        .digest('hex'),
    );
    expect(new Set(contents).size).toBe(HERE.length);
    expect(HERE.length).toBeGreaterThanOrEqual(150);
  });

  it('is under six megabytes', () => {
    const bytes = HERE.reduce((sum, file) => sum + statSync(join(SOUNDS, file)).size, 0);
    expect(bytes).toBeLessThan(6 * 1024 * 1024);
  });

  it('carries no tags, which is where names and folders would be', () => {
    for (const file of HERE) {
      const bytes = readFileSync(join(SOUNDS, file));
      expect(bytes.subarray(0, 3).toString('latin1'), file).not.toBe('ID3');
      expect(bytes.subarray(-128, -125).toString('latin1'), file).not.toBe('TAG');
    }
  });

  it('is set off by something, every one of them', () => {
    const source = sourceOf(join(ROOT, 'packages/engine/src'));
    const silent = CUE_NAMES.filter((name) => !source.includes(`'${name}'`));
    expect(silent).toEqual([]);
    for (const name of CUE_NAMES) expect(CUES[name].when.length, name).toBeGreaterThan(3);
  });

  it('is cut to the same list it is played from', () => {
    const recipe = JSON.parse(
      readFileSync(join(ROOT, 'scripts/sound-pack/recipe.json'), 'utf8'),
    ) as { cues: Record<string, { takes: unknown[]; loop?: unknown }> };
    expect(Object.keys(recipe.cues).sort()).toEqual([...CUE_NAMES].sort());
    for (const name of CUE_NAMES) {
      const cut = recipe.cues[name];
      expect(cut?.takes.length, name).toBe(CUES[name].takes);
      expect(cut?.loop !== undefined, name).toBe(CUES[name].loop === true);
    }
  });

  it('names files after cues and nothing else', () => {
    expect(cueUrl('stepTar', 0)).toBe('/content/sounds/step-tar-1.mp3');
  });
});
