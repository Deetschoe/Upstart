import { describe, expect, it } from 'vitest';

import { PROJECTS, SHARED_CARDS, type Project } from './diff-cards.js';
import { createDiffRun, payFor, payParts, SHIP_AT, type DiffRun } from './diff-run.js';

/** Repeatable, so a failure is the same failure twice. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}

function project(index = 0): Project {
  const found = PROJECTS[index];
  if (found === undefined) throw new Error('no such project');
  return found;
}

/** Plays with a given eye for slop and a given thinking time, shipping when it is worth it. */
function play(run: DiffRun, careful: number, thinkS: number, random: () => number): void {
  while (run.result === null) {
    run.step(thinkS);
    if (run.result !== null) return;
    if (run.progress >= 100) run.ship();
    else run.decide(random() < careful ? run.card.good : !run.card.good);
  }
}

describe('a run at the laptop', () => {
  it('turns tests green for good diffs and takes them back for slop', () => {
    const run = createDiffRun(project(), { random: seeded(3) });
    while (!run.card.good) run.decide(false);
    const before = run.progress;
    run.decide(true);
    expect(run.progress).toBeGreaterThan(before);
    expect(run.ruling?.verdict).toBe('took-good');

    while (run.card.good) run.decide(true);
    const high = run.progress;
    run.decide(true);
    expect(run.progress).toBeLessThan(high);
    expect(run.debt).toBe(1);
    expect(run.streak).toBe(0);
  });

  it('merges by itself what nobody answered', () => {
    const run = createDiffRun(project(), { random: seeded(5) });
    const wasGood = run.card.good;
    run.step(project().cardS[0] + 0.1);
    expect(run.ruling?.verdict).toBe(wasGood ? 'drifted' : 'slipped');
    expect(run.debt).toBe(wasGood ? 0 : 1);
  });

  it('will not ship on red, and ships once', () => {
    const run = createDiffRun(project(), { random: seeded(8) });
    expect(run.ship()).toBe(false);
    while (run.progress < SHIP_AT) run.decide(run.card.good);
    expect(run.canShip).toBe(true);
    expect(run.ship()).toBe(true);
    expect(run.result?.end).toBe('shipped');
    const { dollars } = run.result ?? { dollars: -1 };
    run.decide(true);
    run.step(500);
    expect(run.ship()).toBe(false);
    expect(run.result?.dollars).toBe(dollars);
  });

  it('gives time back for coffee, one cup at a time', () => {
    const run = createDiffRun(project(), { random: seeded(2) });
    expect(run.sip()).toBe(true);
    expect(run.sip()).toBe(false);
    run.step(1);
    const calm = run.patience;
    const other = createDiffRun(project(), { random: seeded(2) });
    other.step(1);
    expect(calm).toBeGreaterThan(other.patience);
    const cups = other.sips;
    other.refill();
    expect(other.sips).toBe(cups + 1);
  });

  it('ends flat when the battery does, for a fifth of the money', () => {
    const run = createDiffRun(project(), { random: seeded(4) });
    while (run.progress < SHIP_AT) run.decide(run.card.good);
    run.step(1000);
    expect(run.result?.end).toBe('flat');
    const score = { progress: 100, debt: 0, bestStreak: 0 };
    expect(payFor(project(), { ...score, end: 'flat' })).toBeLessThan(
      payFor(project(), { ...score, end: 'shipped' }) / 4,
    );
  });

  it('never pays less than nothing', () => {
    expect(payFor(project(), { end: 'shipped', progress: 70, debt: 99, bestStreak: 0 })).toBe(0);
  });
});

describe('the deck', () => {
  it('never deals four of a kind in a row, nor the same card twice running', () => {
    for (let index = 0; index < PROJECTS.length; index += 1) {
      const run = createDiffRun(project(index), { random: seeded(index + 11) });
      let [alike, last] = [0, run.card];
      for (let i = 0; i < 26; i += 1) {
        run.decide(run.card.good);
        expect(run.card).not.toBe(last);
        alike = run.card.good === last.good ? alike + 1 : 0;
        expect(alike).toBeLessThan(3);
        last = run.card;
      }
    }
  });

  it('fits on the card and always says why', () => {
    for (const card of [...SHARED_CARDS, ...PROJECTS.flatMap(({ cards }) => cards)]) {
      expect(card.plus.length, card.plus).toBeLessThanOrEqual(36);
      expect(card.minus?.length ?? 0, card.minus).toBeLessThanOrEqual(40);
      expect(card.says.length, card.says).toBeLessThanOrEqual(48);
      expect(card.why.length).toBeGreaterThan(5);
    }
  });
});

describe('how it plays', () => {
  const average = (index: number, careful: number, thinkS: number): number => {
    let total = 0;
    for (let seed = 1; seed <= 60; seed += 1) {
      const random = seeded(seed * 97);
      const run = createDiffRun(project(index), { random });
      play(run, careful, thinkS, random);
      total += run.result?.dollars ?? 0;
    }
    return total / 60;
  };

  it('pays somebody who reads, and not somebody who mashes accept', () => {
    for (let index = 0; index < PROJECTS.length; index += 1) {
      // The player's own company pays nobody yet.
      if (project(index).payDollars === 0) continue;
      const reader = average(index, 0.95, 2.2);
      const guesser = average(index, 0.5, 0.6);
      expect(reader, project(index).name).toBeGreaterThan(project(index).payDollars * 0.7);
      expect(guesser, project(index).name).toBeLessThan(reader * 0.45);
    }
  });

  it('is over in somewhere between half a minute and a minute and a quarter', () => {
    for (let index = 0; index < PROJECTS.length; index += 1) {
      const random = seeded(31);
      const run = createDiffRun(project(index), { random });
      let elapsed = 0;
      while (run.result === null) {
        run.step(2.6);
        elapsed += 2.6;
        if (run.progress >= 100) run.ship();
        else run.decide(run.card.good);
      }
      expect(elapsed).toBeGreaterThan(24);
      expect(elapsed).toBeLessThan(75);
    }
  });

  it('says what the pay is made of, to the dollar', () => {
    for (const end of ['shipped', 'flat'] as const) {
      for (const progress of [0, 37, 71.5, 100]) {
        for (const debt of [0, 1, 4]) {
          for (const bestStreak of [0, 3, 25]) {
            const score = { end, progress, debt, bestStreak };
            const parts = payParts(project(), score);
            const { work, streak, clean, flat, debt: slop, total } = parts;
            expect(work + streak + clean + flat + slop).toBe(total);
            expect(total).toBe(payFor(project(), score));
            expect(Math.min(work, streak, clean, total)).toBeGreaterThanOrEqual(0);
          }
        }
      }
    }
  });
});
