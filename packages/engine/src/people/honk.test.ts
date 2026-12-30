import { describe, expect, it } from 'vitest';
import type { Honk } from '../vehicle/horn.js';
import {
  annoyedBy,
  createSayings,
  heedingOf,
  HONK_ANNOYS_S,
  HORN_M,
  SAYS,
  type Bystander,
  type Heeding,
} from './honk.js';

const honk: Honk = { x: 0, z: 0, headingRad: 0, speedMps: 0, noseM: 2.2, isBell: false, nth: 0 };
const passerBy: Bystander = {
  aheadM: 4,
  acrossM: 5,
  apartM: 7,
  isOnRoad: false,
  isTimid: false,
  isHot: false,
  mood: 'neutral',
  isChild: false,
  isOfficer: false,
  isBound: false,
  keepsPost: false,
  isNeeded: false,
  annoyedS: HONK_ANNOYS_S,
  last: null,
};
const ROLLS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.999];
const all = (changes: Partial<Bystander>, by: Partial<Honk> = {}): Set<Heeding | null> =>
  new Set(ROLLS.map((roll) => heedingOf({ ...passerBy, ...changes }, { ...honk, ...by }, roll)));

describe('being honked at', () => {
  it('is nobody’s business out of earshot, and always that of whoever is in the way', () => {
    expect(all({ apartM: HORN_M + 1 })).toEqual(new Set([null]));
    expect(all({ aheadM: 5, acrossM: 0.4, apartM: 7 })).toEqual(new Set(['aside']));
    expect(all({ aheadM: -9, acrossM: 0.4, apartM: 7 })).not.toContain('aside');
  });

  it('hurries people off a crossing', () => {
    expect(all({ aheadM: 9, acrossM: 3, isOnRoad: true })).toContain('hurry');
    expect(all({ aheadM: 9, acrossM: 3, isOnRoad: true, isTimid: true })).toEqual(
      new Set(['hurry']),
    );
  });

  it('gets several answers, and never the same from one person twice running', () => {
    expect(all({}).size).toBeGreaterThanOrEqual(4);
    for (const annoyedS of [7, 14, 21, 40]) {
      for (const mood of ['happy', 'neutral', 'angry'] as const) {
        let last: Heeding | null = null;
        for (const roll of [...ROLLS, ...ROLLS]) {
          const act = heedingOf({ ...passerBy, mood, annoyedS, last }, honk, roll);
          if (act === null) continue;
          if (last !== null) expect(act).not.toBe(last);
          last = act;
        }
      }
    }
  });

  it('brings only the hot-tempered to the window, and only after a few', () => {
    expect(all({ isHot: true })).not.toContain('comeUp');
    expect(all({ isHot: true, annoyedS: 25 })).toEqual(new Set(['comeUp']));
    expect(all({ annoyedS: 25 })).not.toContain('comeUp');
    expect(all({ isHot: true, isTimid: true, annoyedS: 25 })).not.toContain('comeUp');
    expect(all({ isHot: true, isNeeded: true, annoyedS: 25 })).not.toContain('comeUp');
    expect(all({ isHot: true, isChild: true, annoyedS: 25 })).not.toContain('comeUp');
  });

  it('gets somebody off their post by the second time at the latest', () => {
    const post = { keepsPost: true, apartM: 14, aheadM: 11, acrossM: 8 };
    expect(all(post)).toContain('inspect');
    for (const last of ['jump', 'look'] as const) {
      expect(all({ ...post, last, annoyedS: 14 })).toEqual(new Set(['inspect']));
    }
  });

  it('leaves whoever is sitting, serving or led where they are', () => {
    const bound = all({ isBound: true, keepsPost: true, isHot: true, aheadM: 3, acrossM: 0 });
    for (const annoyedS of [7, 40]) {
      for (const act of all({ isBound: true, keepsPost: true, isHot: true, annoyedS }))
        bound.add(act);
    }
    for (const act of ['aside', 'inspect', 'comeUp', 'hurry', 'jump'] as const) {
      expect(bound).not.toContain(act);
    }
  });

  it('is one look from an officer, and a word when it goes on', () => {
    expect(all({ isOfficer: true })).toEqual(new Set(['look']));
    expect(all({ isOfficer: true, annoyedS: 21 })).toEqual(new Set(['warn']));
    expect(all({ isOfficer: true, annoyedS: 40 }, { isBell: true })).toEqual(new Set([null]));
  });

  it('annoys less by bell, and never without end', () => {
    expect(annoyedBy({ isBell: true, nth: 0 }, 0)).toBeLessThan(
      annoyedBy({ isBell: false, nth: 0 }, 0),
    );
    let annoyedS = -30;
    for (let nth = 0; nth < 100; nth += 1) annoyedS = annoyedBy({ isBell: false, nth }, annoyedS);
    expect(annoyedS).toBeLessThanOrEqual(45);
  });

  it('never says a thing again straight after it was said', () => {
    for (const roll of [() => 0, () => 0.999, Math.random]) {
      const saying = createSayings(roll);
      for (const of of Object.keys(SAYS) as (keyof typeof SAYS)[]) {
        const said = Array.from({ length: 12 }, () => saying(of));
        said.forEach((line, index) => {
          expect(line).not.toBe('');
          expect(line).not.toBe(said[index - 1]);
        });
      }
    }
  });
});
