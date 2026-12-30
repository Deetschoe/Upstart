import type { SupportTicket } from '@upstart/engine';
import { describe, expect, it } from 'vitest';

import {
  courierShifts as officeCourier,
  labCourierShifts,
  labReviewShifts,
  labSupportShifts,
  reviewShifts as officeReview,
  supportShifts as officeSupport,
} from './index.js';

// A lab's shifts are held to the same rules, and nothing in them may be said anywhere else.
const courierShifts = [...officeCourier, ...labCourierShifts];
const reviewShifts = [...officeReview, ...labReviewShifts];
const supportShifts = [...officeSupport, ...labSupportShifts];
const all = [...reviewShifts, ...supportShifts, ...courierShifts];
const tickets = supportShifts.flatMap((shift) => shift.tickets);
const cards = reviewShifts.flatMap((shift) => shift.cards);
const drops = courierShifts.flatMap((shift) => shift.drops);

const repeated = (values: readonly string[]): string[] =>
  values.filter((value, i) => values.indexOf(value) !== i);
const longerThan = (most: number, values: readonly string[]): string[] =>
  values.filter((value) => value.length > most);
const bestAt = ({ answers }: SupportTicket): number =>
  answers.findIndex(({ quality }) => quality === 'best');

describe('the shifts there are', () => {
  it('has enough of each kind, at the levels that kind is for', () => {
    for (const [shifts, least, most] of [
      [officeReview, 2, 5],
      [officeSupport, 2, 4],
      [officeCourier, 1, 2],
    ] as const) {
      expect(shifts.length).toBeGreaterThanOrEqual(10);
      const levels = new Set<number>(shifts.map(({ level }) => level));
      expect(Math.min(...levels)).toBe(least);
      expect(Math.max(...levels)).toBe(most);
      // Two at the very least, or a level would be the same day over and over.
      for (const level of levels) {
        expect(shifts.filter((shift) => shift.level === level).length).toBeGreaterThan(1);
      }
    }
  });

  it('has five of each kind for a lab before one comes round again', () => {
    for (const shifts of [labReviewShifts, labSupportShifts, labCourierShifts]) {
      expect(shifts.length).toBeGreaterThanOrEqual(5);
    }
  });

  it('uses no id, title or brief twice, and keeps them short', () => {
    expect(repeated(all.map(({ id }) => id))).toEqual([]);
    expect(repeated(all.map(({ title }) => title))).toEqual([]);
    expect(repeated(all.map(({ brief }) => brief))).toEqual([]);
    expect(all.filter(({ id }) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))).toEqual([]);
    expect(
      longerThan(
        32,
        all.map(({ title }) => title),
      ),
    ).toEqual([]);
    expect(
      longerThan(
        180,
        all.map(({ brief }) => brief),
      ),
    ).toEqual([]);
  });
});

describe('reviews', () => {
  it('have 14 cards or more, with enough of both kinds to be a question', () => {
    for (const { cards: own } of reviewShifts) {
      expect(own.length).toBeGreaterThanOrEqual(14);
      const share = own.filter(({ good }) => good).length / own.length;
      expect(share).toBeGreaterThanOrEqual(0.4);
      expect(share).toBeLessThanOrEqual(0.6);
    }
  });

  it('never repeat a card, an excuse or a punchline', () => {
    expect(repeated(cards.map((card) => `${card.file} ${card.minus ?? ''} ${card.plus}`))).toEqual(
      [],
    );
    expect(repeated(cards.map(({ says }) => says))).toEqual([]);
    expect(repeated(cards.map(({ why }) => why))).toEqual([]);
  });

  it('can be read in the time that a card waits', () => {
    expect(
      longerThan(
        16,
        cards.map(({ file }) => file),
      ),
    ).toEqual([]);
    expect(
      longerThan(
        36,
        cards.flatMap(({ plus, minus }) => [plus, minus ?? '']),
      ),
    ).toEqual([]);
    expect(
      longerThan(
        56,
        cards.map(({ says }) => says),
      ),
    ).toEqual([]);
    expect(
      longerThan(
        56,
        cards.map(({ why }) => why),
      ),
    ).toEqual([]);
  });

  it('last long enough to see every card once at an unhurried pace', () => {
    for (const { batteryS, cardS, cards: own } of reviewShifts) {
      expect(cardS[0]).toBeGreaterThan(cardS[1]);
      expect(cardS[1]).toBeGreaterThanOrEqual(3);
      expect(batteryS).toBeGreaterThanOrEqual(own.length * 4);
    }
  });
});

describe('support', () => {
  it('has 8 tickets or more a shift, and time for each of them', () => {
    for (const { tickets: own, timeS, patienceS } of supportShifts) {
      expect(own.length).toBeGreaterThanOrEqual(8);
      expect(timeS).toBeGreaterThanOrEqual(own.length * 22);
      expect(timeS).toBeGreaterThan(patienceS * 4);
    }
  });

  it('gives three answers, one best, one fine and one bad', () => {
    for (const { answers } of tickets) {
      expect(answers.map(({ quality }) => quality).sort()).toEqual(['bad', 'best', 'fine']);
    }
  });

  it('never repeats a ticket, an answer or what came of it', () => {
    const answers = tickets.flatMap((ticket) => ticket.answers);
    expect(repeated(tickets.map(({ id }) => id))).toEqual([]);
    expect(repeated(tickets.map(({ text }) => text))).toEqual([]);
    expect(repeated(answers.map(({ say }) => say))).toEqual([]);
    expect(repeated(answers.map(({ after }) => after))).toEqual([]);
  });

  it('fits the panel', () => {
    const answers = tickets.flatMap((ticket) => ticket.answers);
    expect(
      longerThan(
        36,
        tickets.map(({ from }) => from),
      ),
    ).toEqual([]);
    expect(
      longerThan(
        180,
        tickets.map(({ text }) => text),
      ),
    ).toEqual([]);
    expect(
      longerThan(
        90,
        answers.map(({ say }) => say),
      ),
    ).toEqual([]);
    expect(
      longerThan(
        110,
        answers.map(({ after }) => after),
      ),
    ).toEqual([]);
  });

  it('cannot be won by always pressing the same button', () => {
    for (const { tickets: own } of supportShifts) {
      for (const place of [0, 1, 2]) {
        const here = own.filter((ticket) => bestAt(ticket) === place).length;
        expect(here).toBeGreaterThan(0);
        expect(here).toBeLessThanOrEqual(own.length / 2);
      }
    }
  });

  // A third would be chance. In no shift may it be the way to do well, either.
  it('cannot be won by always picking the longest answer, or the shortest', () => {
    const won = (own: readonly SupportTicket[], pick: (...lengths: number[]) => number): number =>
      own.filter(({ answers }) => {
        const best = answers.find(({ quality }) => quality === 'best');
        return best?.say.length === pick(...answers.map(({ say }) => say.length));
      }).length / own.length;
    for (const pick of [Math.max, Math.min]) {
      expect(won(tickets, pick)).toBeLessThan(0.4);
      for (const { tickets: own } of supportShifts) expect(won(own, pick)).toBeLessThan(0.7);
    }
  });
});

describe('errands', () => {
  it('have two to four drops, and minutes to make each', () => {
    for (const { drops: own, timeS } of courierShifts) {
      expect(own.length).toBeGreaterThanOrEqual(2);
      expect(own.length).toBeLessThanOrEqual(4);
      expect(timeS).toBeGreaterThanOrEqual(own.length * 150);
      // Going back to the office is how a day ends, never where it begins.
      expect(own.findIndex(({ to }) => to === 'home-office')).not.toBe(0);
    }
  });

  it('carry every thing once', () => {
    expect(repeated(drops.map(({ item }) => item))).toEqual([]);
    expect(repeated(drops.map(({ todo }) => todo))).toEqual([]);
    expect(
      longerThan(
        50,
        drops.map(({ item }) => item),
      ),
    ).toEqual([]);
    expect(
      longerThan(
        90,
        drops.map(({ todo }) => todo),
      ),
    ).toEqual([]);
  });
});
