import { describe, expect, it } from 'vitest';

import { createWallet, STARTING_DOLLARS, STORY_WALLET_KEY, WALLET_KEY } from './wallet.js';

function memory(initial: Record<string, string> = {}): Pick<Storage, 'getItem' | 'setItem'> {
  const kept = new Map(Object.entries(initial));
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => {
      kept.set(key, value);
    },
  };
}

describe('the wallet', () => {
  it('starts with enough to play', () => {
    expect(createWallet(memory()).dollars).toBe(STARTING_DOLLARS);
  });

  it('refuses to go into debt and takes nothing', () => {
    const wallet = createWallet(memory({ [WALLET_KEY]: '5' }));
    expect(wallet.spend(6)).toBe(false);
    expect(wallet.dollars).toBe(5);
    expect(wallet.spend(5)).toBe(true);
    expect(wallet.dollars).toBe(0);
  });

  it('is still there on the next visit', () => {
    const storage = memory();
    createWallet(storage).earn(60);
    expect(createWallet(storage).dollars).toBe(STARTING_DOLLARS + 60);
  });

  it('ignores a balance nobody could have earned', () => {
    expect(createWallet(memory({ [WALLET_KEY]: '-3.5' })).dollars).toBe(STARTING_DOLLARS);
    expect(createWallet(memory({ [WALLET_KEY]: 'lots' })).dollars).toBe(STARTING_DOLLARS);
  });

  it('has a pocket for the story, empty to begin with, and leaves the other alone', () => {
    const storage = memory({ [WALLET_KEY]: '90' });
    const wallet = createWallet(storage);
    const heard: number[] = [];
    wallet.watch((dollars) => heard.push(dollars));
    wallet.use('story');
    expect(wallet.dollars).toBe(0);
    expect(wallet.spend(1)).toBe(false);
    wallet.earn(6);
    expect(storage.getItem(WALLET_KEY)).toBe('90');
    expect(storage.getItem(STORY_WALLET_KEY)).toBe('6');
    wallet.use('own');
    expect(wallet.dollars).toBe(90);
    expect(heard).toEqual([0, 6, 90]);
  });

  it('tops up without ever taking, unless told exactly how much', () => {
    const wallet = createWallet(memory({ [WALLET_KEY]: '30' }));
    wallet.topUp(20);
    expect(wallet.dollars).toBe(30);
    wallet.topUp(40);
    expect(wallet.dollars).toBe(40);
    wallet.topUp(0, true);
    expect(wallet.dollars).toBe(0);
  });

  it('takes a fine that is not there, and has the next income pay it', () => {
    const storage = memory({ [WALLET_KEY]: '20' });
    const wallet = createWallet(storage);
    wallet.fine(50);
    expect([wallet.dollars, wallet.fined]).toEqual([-30, 50]);
    expect(createWallet(storage).dollars).toBe(-30);
    expect(wallet.spend(1)).toBe(false);
    expect(wallet.spend(0)).toBe(true);
    wallet.earn(45);
    expect(wallet.dollars).toBe(15);
    expect(wallet.spend(15)).toBe(true);
  });

  it('counts what was given back, so that nobody takes it for earnings', () => {
    const wallet = createWallet(memory({ [WALLET_KEY]: '30' }));
    wallet.spend(20);
    wallet.refund(20);
    wallet.refund(-5);
    wallet.earn(5);
    expect([wallet.dollars, wallet.refunded]).toEqual([35, 20]);
  });
});
