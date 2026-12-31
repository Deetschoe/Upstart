import { describe, expect, it } from 'vitest';

import type { StoryStorage } from '../gameplay/story-save.js';
import { createRust } from './rust.js';
import {
  askForBicycle,
  foundKitchen,
  kitchenBook,
  newBook,
  openBook,
  parseBook,
  saidHello,
  takeAsked,
  welcome,
  wornOut,
} from './state.js';

/** Rides until it gives up, and says after how many seconds of riding. */
function rideOut(random: () => number, speedMps = 5): { goneS: number; warnedS: number } {
  const rust = createRust(random);
  let warnedS = NaN;
  for (let s = 0; s < 1000; s += 0.1) {
    const what = rust.ride(0.1, speedMps);
    if (what === 'going') warnedS = s;
    if (what === 'gone') return { goneS: s, warnedS };
  }
  return { goneS: Infinity, warnedS };
}

describe('a free bicycle', () => {
  it('lasts three to five minutes, another time every time, and says so before it goes', () => {
    const ends = [0, 0.3, 0.6, 0.999].map((at) => rideOut(() => at));
    for (const { goneS, warnedS } of ends) {
      expect(goneS).toBeGreaterThan(179);
      expect(goneS).toBeLessThan(301);
      expect(goneS - warnedS).toBeGreaterThan(8);
    }
    expect(new Set(ends.map(({ goneS }) => Math.round(goneS))).size).toBe(4);
  });

  it('only wears while it is ridden, and stays dead', () => {
    const rust = createRust(() => 0);
    const { leftS } = rust;
    for (let i = 0; i < 100; i += 1) expect(rust.ride(10, 0)).toBeNull();
    expect(rust.leftS).toBe(leftS);
    while (!rust.isDead) rust.ride(1, 4);
    expect(rust.ride(1, 4)).toBeNull();
    expect(rust.failing).toBe(1);
  });
});

describe('what the workshop remembers', () => {
  const shelf = (): StoryStorage & { readonly kept: Map<string, string> } => {
    const kept = new Map<string, string>();
    return {
      kept,
      getItem: (key) => kept.get(key) ?? null,
      setItem: (key, value) => void kept.set(key, value),
    };
  };

  it('reads nonsense as a first visit', () => {
    for (const text of [null, '', '[]', 'null', '{"found":"yes","worn":"many"}', '{"worn":-3}']) {
      expect(parseBook(text)).toEqual({ found: false, worn: 0 });
    }
    expect(parseBook('{"found":true,"worn":2.7}')).toEqual({ found: true, worn: 2 });
  });

  it('keeps the two modes apart, and is on the map once found', () => {
    const storage = shelf();
    openBook(true, storage);
    foundKitchen();
    openBook(false, storage);
    expect(kitchenBook().found).toBe(false);
    openBook(true, storage);
    expect(kitchenBook().found).toBe(true);
  });

  it('forgets one of them when that story begins again', () => {
    const storage = shelf();
    for (const isStory of [false, true]) {
      openBook(isStory, storage);
      foundKitchen();
    }
    newBook();
    expect(kitchenBook().found).toBe(false);
    openBook(false, storage);
    expect(kitchenBook().found).toBe(true);
  });

  it('has one line for whoever walks back in, once', () => {
    openBook(false, shelf());
    const first = welcome();
    wornOut();
    const back = welcome();
    expect(back).toHaveLength(1);
    expect(back).not.toEqual(first);
    saidHello();
    expect(welcome()).not.toEqual(back);
  });

  it('hands over one bicycle for one question', () => {
    openBook(false, shelf());
    expect(takeAsked()).toBe(false);
    askForBicycle();
    expect(takeAsked()).toBe(true);
    expect(takeAsked()).toBe(false);
  });
});
