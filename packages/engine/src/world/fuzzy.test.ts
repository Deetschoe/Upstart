import { describe, expect, it } from 'vitest';

import { mistakes, nameFit, plainWords, wordFit } from './fuzzy.js';

const fit = (typed: string, name: string): number => nameFit(plainWords(typed), plainWords(name));

describe('fitting what was typed to a name', () => {
  it('drops case, accents and signs', () => {
    expect(plainWords("  O'Farrell St., Café-Réveille ")).toEqual([
      'ofarrell',
      'st',
      'cafe',
      'reveille',
    ]);
  });

  it('counts letters that are wrong, missing or the wrong way round', () => {
    expect(mistakes('steiner', 'steiner', 2)).toBe(0);
    expect(mistakes('stiener', 'steiner', 2)).toBe(1);
    expect(mistakes('stener', 'steiner', 2)).toBe(1);
    expect(mistakes('valncai', 'valencia', 2)).toBe(2);
    expect(mistakes('market', 'steiner', 2)).toBe(3);
  });

  it('puts the word before its beginning before a mistake before nothing', () => {
    const order = ['steiner', 'stein', 'stiener', 'market'].map((typed) =>
      wordFit(typed, 'steiner'),
    );
    expect(order).toEqual([...order].sort((a, b) => b - a));
    expect(order[2]).toBeGreaterThan(0.5);
    expect(order[3]).toBe(0);
  });

  it('never takes one number for another', () => {
    expect(wordFit('16th', '15th')).toBe(0);
    expect(wordFit('1067', '1057')).toBe(0);
  });

  it('finds words in any order and with the gap elsewhere', () => {
    expect(fit('park dolores', 'Dolores Park')).toBeGreaterThan(0.8);
    expect(fit('vanness', 'Van Ness')).toBeGreaterThan(0.8);
    expect(fit('sales force', 'Salesforce')).toBeGreaterThan(0.8);
    expect(fit('dolores beach', 'Dolores Park')).toBe(0);
  });

  it('likes the whole name better than a part of a longer one', () => {
    expect(fit('mission', 'Mission')).toBeGreaterThan(fit('mission', 'Mission Dolores Park'));
  });
});
