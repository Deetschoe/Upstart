/** Story Mode and Online Mode in one browser: whatever is earned or lost in one stays there. */

import { describe, expect, it } from 'vitest';

import { createSharedMoney } from '../packages/engine/src/career/shared-money.js';
import {
  createWallet,
  STARTING_DOLLARS,
  STORY_WALLET_KEY,
  WALLET_KEY,
} from '../packages/engine/src/gameplay/wallet.js';
import { createCareer } from '../packages/game/src/career/career.js';
import { CITY, memoryStorage } from '../packages/game/src/career/fixture.js';
import { CAREER_SAVE_KEY, FREE_WORK_SAVE_KEY } from '../packages/game/src/career/save.js';

type Kept = ReturnType<typeof memoryStorage>;

/** One visit, joined up as `src/career.ts` and the career layer join it. */
function visit(storage: Kept, kind: 'career' | 'free') {
  const wallet = createWallet(storage);
  const director = createCareer({ storage, catalogue: CITY, seed: 3, freeWork: kind === 'free' });
  const money = createSharedMoney(wallet, director, kind);
  return {
    wallet,
    director,
    /** Earns a wage, buys something and gets part of it back, the three ways money moves. */
    play(): void {
      director.moved(70, 'A shift');
      money.share();
      wallet.spend(25);
      money.share();
      wallet.refund(5);
      wallet.earn(9);
      money.share();
    },
  };
}

const MADE = 70 - 25 + 5 + 9;

describe('the money of the two modes', () => {
  it('leaves the purse of Online Mode alone while Story Mode is played', () => {
    const storage = memoryStorage({ [WALLET_KEY]: '1840' });
    const story = visit(storage, 'career');
    const before = story.director.dollars;
    story.play();
    expect(story.director.dollars).toBe(before + MADE);
    expect(story.wallet.dollars).toBe(before + MADE);
    expect(storage.kept.get(WALLET_KEY)).toBe('1840');
    expect(storage.kept.has(FREE_WORK_SAVE_KEY)).toBe(false);
  });

  it('leaves the career alone, to the letter, while Online Mode is played', () => {
    const storage = memoryStorage();
    visit(storage, 'career').play();
    const career = storage.kept.get(CAREER_SAVE_KEY);
    expect(career).toBeDefined();
    visit(storage, 'free').play();
    expect(storage.kept.get(CAREER_SAVE_KEY)).toBe(career);
    expect(storage.kept.get(WALLET_KEY)).toBe(String(STARTING_DOLLARS + MADE));
  });

  it('finds both as they were left, however often a player changes over', () => {
    const storage = memoryStorage({ [STORY_WALLET_KEY]: '12' });
    const start = visit(storage, 'career').director.dollars;
    for (let turn = 1; turn <= 3; turn += 1) {
      visit(storage, 'career').play();
      visit(storage, 'free').play();
      expect(visit(storage, 'career').wallet.dollars).toBe(start + MADE * turn);
      expect(visit(storage, 'free').wallet.dollars).toBe(STARTING_DOLLARS + MADE * turn);
    }
    expect(storage.kept.get(STORY_WALLET_KEY)).toBe('12');
  });
});
