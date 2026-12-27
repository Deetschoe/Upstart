import { AnimationClip } from 'three';
import { describe, expect, it } from 'vitest';

import type { ClipName } from './clips.js';
import { clipsToBorrow } from './loader.js';

const set = (...names: readonly ClipName[]): Map<ClipName, AnimationClip> =>
  new Map(names.map((name) => [name, new AnimationClip(name, 1, [])]));

describe('clipsToBorrow', () => {
  it('fills in sitting and flying and leaves her own walk alone', () => {
    const own = set('idle', 'walking', 'running');
    const other = set('idle', 'walking', 'loopedInPlaceWalking', 'driving', 'flying');
    expect([...clipsToBorrow(own, other).keys()]).toEqual(['driving', 'flying']);
  });
});
