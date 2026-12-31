import { afterEach, describe, expect, it, vi } from 'vitest';

import { cardKey, type Purse } from '../bart/card-key.js';
import { createLayerStack, type WorldHost } from '../runtime/world-layer.js';
import { createWantedStore } from '../wanted/store.js';
import { createBartLayer } from './bart-layer.js';

const shelf = (): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> => {
  const held = new Map<string, string>();
  return {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, value) => void held.set(key, value),
    removeItem: (key) => void held.delete(key),
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a story that begins again', () => {
  it("takes its own card for the trains with it, and nobody else's", () => {
    const localStorage = shelf();
    vi.stubGlobal('window', { localStorage });
    const purses: readonly Purse[] = ['own', 'story', 'career'];
    for (const purse of purses) localStorage.setItem(cardKey(purse), '20@');
    const layers = createLayerStack({} as unknown as WorldHost, [createBartLayer]);
    layers.startOver('career');
    expect(purses.filter((purse) => localStorage.getItem(cardKey(purse)) !== null)).toEqual([
      'own',
      'story',
    ]);
  });

  it('is not wanted by anybody, while the open city still is', () => {
    const storage = shelf();
    createWantedStore(storage, 'free').save({ stars: 2, sinceS: 1 }, 1000);
    const career = createWantedStore(storage, 'career');
    expect(career.load(1000)).toBeNull();
    career.save(null, 1000);
    expect(createWantedStore(storage, 'free').load(1000)?.stars).toBe(2);
  });
});
