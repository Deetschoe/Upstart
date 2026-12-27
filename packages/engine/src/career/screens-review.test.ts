import { describe, expect, it } from 'vitest';

import { createReviewRun, reviewResult, type DiffRun } from '../places/diff-run.js';
import type { ReviewCard, ReviewJob } from './contract.js';

const card = (id: number, good: boolean): ReviewCard => ({
  file: `src/own-${String(id)}.ts`,
  plus: 'return true',
  says: 'Returns true',
  good,
  why: 'It says so.',
});
const job = (good: number, bad: number, batteryS = 600): ReviewJob => ({
  kind: 'review',
  shiftId: 'review-1',
  companyId: 'halfstack',
  title: 'Review',
  brief: 'Read it.',
  payDollars: 200,
  client: 'Friday Leftovers',
  batteryS,
  cardS: [9, 7],
  cards: Array.from({ length: good + bad }, (_, i) => card(i, i < good)),
  shipped: 'The invoice page is out.',
});

function play(run: DiffRun, judge: (good: boolean) => boolean): void {
  for (let i = 0; i < 400 && run.result === null; i += 1) {
    if (!run.ship()) run.decide(judge(run.card.good));
  }
}

describe('a review shift on the laptop', () => {
  it('is worth nearly everything when every change is judged right', () => {
    const run = createReviewRun(job(5, 5));
    play(run, (good) => good);
    const result = reviewResult('review-1', run);
    expect(run.result?.end).toBe('shipped');
    expect(result).toMatchObject({ shiftId: 'review-1', finished: true });
    expect(result.score).toBeGreaterThan(0.85);
    expect(result.score).toBeLessThanOrEqual(1);
    expect(result.detail).toMatch(/^caught (\d+) of \1 bad changes$/);
  });

  it('deals only its own cards, if it has enough of both kinds', () => {
    const own = createReviewRun(job(4, 4));
    const seen = new Set<string>();
    for (let i = 0; i < 60 && own.result === null; i += 1) {
      seen.add(own.card.file);
      own.decide(own.card.good);
    }
    expect([...seen].every((file) => file.startsWith('src/own-'))).toBe(true);

    const few = createReviewRun(job(1, 1));
    const files = new Set<string>();
    for (let i = 0; i < 60 && few.result === null; i += 1) {
      files.add(few.card.file);
      few.decide(few.card.good);
    }
    expect([...files].some((file) => !file.startsWith('src/own-'))).toBe(true);
  });

  it('is played through, badly, when the battery dies', () => {
    const run = createReviewRun(job(5, 5, 5));
    while (run.result === null) run.step(0.5);
    const result = reviewResult('review-1', run);
    expect(result.finished).toBe(true);
    expect(result.score).toBeLessThan(0.3);
    expect(result.detail).toContain('the battery died');
  });

  it('is unfinished, and worth nothing, when left before the first card', () => {
    const run = createReviewRun(job(5, 5));
    expect(reviewResult('review-1', run)).toMatchObject({ finished: false, score: 0 });
  });
});
