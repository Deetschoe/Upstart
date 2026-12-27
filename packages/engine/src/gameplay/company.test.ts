import { describe, expect, it } from 'vitest';
import {
  CHOICE_VALUES,
  companyOf,
  fillCompany,
  formatWorth,
  isChoice,
  shareOf,
  trustOf,
  withChoice,
  worthOf,
  type ChoiceKey,
  type Choices,
} from './company.js';

/** Every way the story can go. */
function everyPath(): Choices[] {
  let paths: Choices[] = [{}];
  for (const key of Object.keys(CHOICE_VALUES) as ChoiceKey[]) {
    paths = paths.flatMap((path) =>
      CHOICE_VALUES[key].map((value) => withChoice(path, key, value)),
    );
  }
  return paths;
}

describe('the company', () => {
  const paths = everyPath();

  it('is worth a hundred million at the end, whatever was decided', () => {
    expect(paths.length).toBe(3 * 2 * 2 * 3 * 2 * 3 * 3 * 4);
    for (const path of paths) {
      const worth = worthOf(100_000_000, path);
      expect(worth).toBeGreaterThanOrEqual(100_000_000);
      expect(worth).toBeLessThan(150_000_000);
      expect(formatWorth(worth)).toMatch(/^\$1\d\dM$/);
    }
  });

  it('leaves the player a part of it on every path', () => {
    for (const path of paths) {
      expect(shareOf(path)).toBeGreaterThanOrEqual(25);
      expect(shareOf(path)).toBeLessThanOrEqual(80);
    }
    expect(shareOf({ split: 'mine' })).toBeGreaterThan(shareOf({ split: 'equal' }));
    expect(shareOf({ money: 'graham' })).toBeLessThan(shareOf({ money: 'nobody' }));
  });

  it('remembers how the co-founder was treated', () => {
    expect(trustOf({ split: 'equal', ship: 'careful', blame: 'own' })).toBe('warm');
    expect(trustOf({ split: 'mine', ship: 'fast', blame: 'ingrid' })).toBe('cold');
    // An equal half does not make up for being blamed in public.
    expect(trustOf({ split: 'equal', ship: 'fast', blame: 'ingrid' })).toBe('cold');
  });

  it('has a name once there is something to name', () => {
    const names = CHOICE_VALUES.product.map((product) => companyOf({ product }).name);
    expect(new Set([companyOf({}).name, ...names]).size).toBe(4);
    const line = fillCompany('{company}: {worth}. Press {jump}.', { product: 'openish' }, 25_000);
    expect(line).toBe('Openish: $25,000. Press {jump}.');
  });

  it('writes amounts the way people say them', () => {
    expect([0, 40, 25_000, 2_000_000, 2_240_000, 112_900_000].map(formatWorth)).toEqual([
      '$0',
      '$40',
      '$25,000',
      '$2M',
      '$2.2M',
      '$112M',
    ]);
  });

  it('takes no decision that is not on offer', () => {
    expect(isChoice('money', 'graham')).toBe(true);
    expect(isChoice('money', 'dash')).toBe(false);
    expect(withChoice({ hire: 'dash' }, 'hire', 'nobody')).toEqual({ hire: 'dash' });
  });
});
