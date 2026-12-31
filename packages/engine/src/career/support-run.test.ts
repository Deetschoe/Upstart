import { describe, expect, it } from 'vitest';

import type { SupportJob, SupportTicket } from './contract.js';
import { createSupportRun, QUEUE_MOST, replySeconds, type SupportRun } from './support-run.js';

const ticket = (id: string): SupportTicket => ({
  id,
  from: `Customer ${id}`,
  text: 'The button does nothing.',
  answers: [
    { say: 'It does now. Try again.', quality: 'best', after: 'Oh. It does.' },
    { say: 'I will pass it on.', quality: 'fine', after: 'To whom?' },
    { say: 'Which button?', quality: 'bad', after: 'The button.' },
  ],
});

const job = (count: number, over: Partial<SupportJob> = {}): SupportJob => ({
  kind: 'support',
  shiftId: 'shift-1',
  companyId: 'second-ticket',
  title: 'The queue',
  brief: 'Answer it.',
  payDollars: 130,
  timeS: 100,
  patienceS: 30,
  tickets: Array.from({ length: count }, (_, i) => ticket(String(i))),
  ...over,
});

function give(run: SupportRun, quality: 'best' | 'fine' | 'bad'): void {
  const index = run.open?.answers.findIndex((answer) => answer.quality === quality) ?? -1;
  expect(run.answer(index)).toBe(true);
}

describe('the support queue', () => {
  it('is a perfect shift when everybody gets the best answer', () => {
    const run = createSupportRun(job(6));
    while (run.result === null) {
      give(run, 'best');
      run.goOn();
    }
    expect(run.result).toEqual({
      shiftId: 'shift-1',
      finished: true,
      score: 1,
      detail: 'helped 6 of 6 customers',
    });
    expect(run.streak).toBe(6);
  });

  it('lets a wrong answer be put right, for half', () => {
    const run = createSupportRun(job(1));
    const before = run.open?.patience ?? 0;
    give(run, 'bad');
    expect(run.reply).toMatchObject({ tone: 'wrong', text: 'The button.' });
    run.goOn();
    expect(run.open?.patience).toBeLessThan(before);
    // The same wrong answer is not on offer twice.
    const wrong = run.open?.answers.findIndex(({ quality }) => quality === 'bad') ?? -1;
    expect(run.answer(wrong)).toBe(false);
    give(run, 'best');
    run.goOn();
    expect(run.result?.score).toBe(0.5);
    expect(run.tally.rescued).toBe(1);
  });

  it('stops the clock while a customer answers back', () => {
    const run = createSupportRun(job(3));
    run.step(1);
    give(run, 'fine');
    const { leftS } = run;
    const others = run.waiting.map(({ patience }) => patience);
    const readS = run.reply === null ? 0 : replySeconds(run.reply);
    run.step(readS / 2);
    expect(run.leftS).toBe(leftS);
    expect(run.waiting.map(({ patience }) => patience)).toEqual(others);
    run.step(readS);
    expect(run.reply).toBeNull();
    expect(run.open?.ticket.id).toBe('1');
  });

  it('leaves a reply up for as long as it takes to read, but not for ever', () => {
    const said = 'Cross the long ones first.';
    const short = replySeconds({ said, text: 'It stands.' });
    const long = replySeconds({
      said,
      text: 'She sends a photo of a tent. It is very nearly a tent, and there are nine of them in it.',
    });
    // Nobody reads more than five words a second and takes them in.
    expect(short).toBeGreaterThan(7 / 5);
    expect(long).toBeGreaterThan(25 / 5);
    expect(replySeconds({ said, text: 'word '.repeat(200) })).toBeLessThan(10);
  });

  it('wears out whoever is not being looked at first', () => {
    const run = createSupportRun(job(2));
    run.step(10);
    const [open, other] = run.waiting;
    expect(open).toBe(run.open);
    expect(other?.patience).toBeLessThan(open?.patience ?? 0);
    expect(run.change(1)).toBe(true);
    expect(run.open).toBe(other);
    expect(run.look('0')).toBe(true);
    expect(run.look('nobody')).toBe(false);
    expect(run.open).toBe(open);
  });

  it('loses people who are left waiting, and says so', () => {
    const run = createSupportRun(job(2));
    for (let s = 0; s < 80 && run.result === null; s += 0.5) run.step(0.5);
    expect(run.result).toMatchObject({
      finished: true,
      score: 0,
      detail: 'helped 0 of 2 customers, 2 gave up waiting',
    });
    expect(run.takeEvents().filter(({ kind }) => kind === 'left')).toHaveLength(2);
    expect(run.takeEvents()).toEqual([]);
  });

  it('never keeps more waiting than fit, nor nobody while there is anybody to come', () => {
    const run = createSupportRun(job(12, { patienceS: 1000 }));
    let most = 0;
    while (run.result === null) {
      run.step(0.5);
      most = Math.max(most, run.waiting.length);
      if (run.result === null) expect(run.waiting.length).toBeGreaterThan(0);
    }
    expect(most).toBe(QUEUE_MOST);
    expect(run.result.finished).toBe(true);
  });

  it('closes when the time is up, with whatever was done by then', () => {
    const run = createSupportRun(job(4, { patienceS: 1000 }));
    give(run, 'best');
    run.goOn();
    while (run.result === null) run.step(1);
    expect(run.leftS).toBe(0);
    expect(run.result.score).toBe(0.25);
  });

  it('is unfinished when walked out of, and stays that way', () => {
    const run = createSupportRun(job(4));
    give(run, 'best');
    const left = run.leave();
    expect(left.finished).toBe(false);
    expect(run.leave()).toBe(left);
    expect(run.answer(0)).toBe(false);
  });

  it('does not give the best answer away by its place', () => {
    const places = new Set<number>();
    for (let i = 0; i < 40; i += 1) {
      const run = createSupportRun(job(1));
      places.add(run.open?.answers.findIndex(({ quality }) => quality === 'best') ?? -1);
    }
    expect([...places].sort()).toEqual([0, 1, 2]);
  });
});
