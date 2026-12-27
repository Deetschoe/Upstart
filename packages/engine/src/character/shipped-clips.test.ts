import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { canonicalClipName, DRUNK_CLIPS, OPTIONAL_CLIPS, REQUIRED_CLIPS } from './clips.js';

interface Glb {
  readonly animations: readonly { readonly name: string }[];
  readonly skins: readonly { readonly joints: readonly number[] }[];
}

/** The JSON at the front of a GLB, which is all that is asked about here. */
function shipped(name: string): Glb {
  const file = readFileSync(new URL(`../../../../public/models/${name}`, import.meta.url));
  return JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))) as Glb;
}

const clipsIn = ({ animations }: Glb): Set<string | null> =>
  new Set(animations.map(({ name }) => canonicalClipName(name)));

/**
 * `scripts/optimise-characters.mjs` leaves out clips that have no name in `clips.ts`. A name added
 * there without running it again would be a clip that silently never plays.
 */
describe('the character files the game downloads', () => {
  const drunk: readonly string[] = DRUNK_CLIPS;

  it('hold every clip the runtime can ask for', () => {
    const sober = OPTIONAL_CLIPS.filter((name) => !drunk.includes(name));
    const male = clipsIn(shipped('character-male.glb'));
    expect([...REQUIRED_CLIPS, ...sober].filter((name) => !male.has(name))).toEqual([]);
    const female = clipsIn(shipped('character-female.glb'));
    expect(REQUIRED_CLIPS.filter((name) => !female.has(name))).toEqual([]);
    const set = clipsIn(shipped('clips-drunk.glb'));
    expect(DRUNK_CLIPS.filter((name) => !set.has(name))).toEqual([]);
  });

  it('keep all 41 joints, which the clothes are cut to', () => {
    for (const name of ['character-male.glb', 'character-female.glb', 'clips-drunk.glb']) {
      expect(shipped(name).skins[0]?.joints).toHaveLength(41);
    }
  });
});
