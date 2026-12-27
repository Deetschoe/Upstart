import { describe, expect, it } from 'vitest';

import { DEFAULT_LOOK } from '../character/look.js';
import { GARMENTS, isWorn, putOn, type Garment } from './catalogue.js';
import { createWardrobe, WARDROBE_KEY } from './wardrobe.js';

function shelf(): Pick<Storage, 'getItem' | 'setItem'> & { readonly kept: Map<string, string> } {
  const kept = new Map<string, string>();
  return {
    kept,
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => {
      kept.set(key, value);
    },
  };
}

function garment(id: string): Garment {
  const found = GARMENTS.find((one) => one.id === id);
  if (found === undefined) throw new Error(`no ${id}`);
  return found;
}

describe('the wardrobe', () => {
  it('remembers what was paid for on the next visit', () => {
    const storage = shelf();
    const first = createWardrobe({ dress: () => undefined, storage });
    expect(first.owns(garment('beanie'))).toBe(false);
    first.keep(garment('beanie'));
    const next = createWardrobe({ dress: () => undefined, storage });
    expect(next.owns(garment('beanie'))).toBe(true);
    expect(next.owns(garment('cap'))).toBe(false);
  });

  it('gives back the top the player came in with, whatever they bought since', () => {
    const storage = shelf();
    const wardrobe = createWardrobe({ dress: () => undefined, storage });
    expect(wardrobe.own).toBeNull();
    wardrobe.wear(putOn(wardrobe.look(), garment('beanie')));
    expect(wardrobe.own).toBeNull();
    wardrobe.wear(putOn(wardrobe.look(), garment('series-a')));
    wardrobe.wear(putOn(wardrobe.look(), garment('stealth')));

    const { own } = createWardrobe({ dress: () => undefined, storage });
    if (own === null) throw new Error('lost the shirt');
    expect(own.wear.top).toBe(DEFAULT_LOOK.top);
    expect(own.wear.topColour).toBe(DEFAULT_LOOK.topColour);
    wardrobe.wear(putOn(wardrobe.look(), own));
    expect(isWorn(wardrobe.look(), own)).toBe(true);
    expect(wardrobe.look().hat).toBe('beanie');
  });

  it('starts empty when what was saved is nonsense', () => {
    const storage = shelf();
    storage.kept.set(WARDROBE_KEY, '{"owned":[4,"nope"],"top":7');
    const wardrobe = createWardrobe({ dress: () => undefined, storage });
    expect(wardrobe.own).toBeNull();
    expect(GARMENTS.some((one) => wardrobe.owns(one))).toBe(false);
  });
});
