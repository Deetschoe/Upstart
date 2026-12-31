import { existsSync, readFileSync } from 'node:fs';

import type { SupportTicket } from '@upstart/engine';
import { COMPANY_TRADES, isCompanyCatalogue, tradeOf, type CompanyTrade } from '@upstart/shared';
import { describe, expect, it } from 'vitest';

import {
  courierShifts,
  labCourierShifts,
  labReviewShifts,
  labSupportShifts,
  reviewShifts,
  supportShifts,
} from './index.js';
import { readTradeText } from './trade-text.js';

/*
 * What is served for each trade is held to the rules of the shifts in the bundle, and nothing in
 * it may be said anywhere else. The rules have their reasons in `content.test.ts`.
 */

const content = new URL('../../../../../content/companies/', import.meta.url);
const read = (name: string): string => readFileSync(new URL(name, content), 'utf8');
const catalogue: unknown = JSON.parse(read('companies.json'));
if (!isCompanyCatalogue(catalogue)) throw new Error('There is no list of companies');
const { companies } = catalogue;

const texts = COMPANY_TRADES.filter((trade) =>
  existsSync(new URL(`work/${trade}.txt`, content)),
).map((trade) => ({ trade, ...readTradeText(trade, read(`work/${trade}.txt`)) }));
/** Ten companies or more that hand out this work. Benches have work of their own. */
const isBig = (trade: CompanyTrade): boolean =>
  companies.filter((one) => one.template !== 'wet-lab' && tradeOf(one) === trade).length >= 10;

const review = texts.flatMap((text) => text.review);
const support = texts.flatMap((text) => text.support);
const courier = texts.flatMap((text) => text.courier);
const all = [...review, ...support, ...courier];
const tickets = support.flatMap((shift) => shift.tickets);
const cards = review.flatMap((shift) => shift.cards);
const drops = courier.flatMap((shift) => shift.drops);

const known = {
  review: [...reviewShifts, ...labReviewShifts],
  support: [...supportShifts, ...labSupportShifts],
  courier: [...courierShifts, ...labCourierShifts],
};
/** What is in the first list twice, or in the second at all. */
const repeated = (values: readonly string[], elsewhere: readonly string[] = []): string[] =>
  values.filter((value, i) => values.indexOf(value) !== i || elsewhere.includes(value));
const longerThan = (most: number, values: readonly string[]): string[] =>
  values.filter((value) => value.length > most);

describe('the work of a trade', () => {
  it('is there for every trade, and more of it where there are more companies', () => {
    expect(texts.map(({ trade }) => trade)).toEqual([...COMPANY_TRADES]);
    for (const text of texts) {
      const least = isBig(text.trade) ? 3 : 1;
      expect(text.review.length, text.trade).toBeGreaterThanOrEqual(least);
      expect(text.support.length, text.trade).toBeGreaterThanOrEqual(least);
      expect(text.courier.length, text.trade).toBeGreaterThanOrEqual(least);
      // Or somebody on their first errand, or first mail, would get none of it.
      expect(Math.min(...text.courier.map(({ level }) => level)), text.trade).toBe(1);
      expect(Math.min(...text.support.map(({ level }) => level)), text.trade).toBe(2);
      expect(Math.min(...text.review.map(({ level }) => level)), text.trade).toBe(2);
    }
  });

  it('has a word for whoever comes back, asks for work, or did well', () => {
    for (const { trade, works, again, offers, questions, after } of texts) {
      expect(works.length, trade).toBeGreaterThanOrEqual(3);
      expect(again.length, trade).toBeGreaterThanOrEqual(2);
      expect(Object.keys(offers).sort(), trade).toEqual(['build', 'errands', 'support']);
      expect(questions.length, trade).toBeGreaterThanOrEqual(1);
      for (const lines of Object.values(after)) expect(lines.length, trade).toBeGreaterThan(0);
    }
    const lines = texts.flatMap((text) => [
      ...text.works,
      ...text.again,
      ...Object.values(text.offers),
      ...text.questions.flatMap(({ asks, well, poorly }) => [asks, well.answer, poorly.answer]),
      ...Object.values(text.after).flat(),
      ...text.needs.values(),
    ]);
    expect(repeated(lines)).toEqual([]);
    expect(longerThan(120, lines)).toEqual([]);
    expect(
      longerThan(
        60,
        texts.flatMap(({ questions }) =>
          questions.flatMap(({ well, poorly }) => [well.say, poorly.say]),
        ),
      ),
    ).toEqual([]);
  });

  it('says what for by the name of every company that is on the front page', () => {
    for (const { trade, needs } of texts) {
      const own = companies.filter((one) => tradeOf(one) === trade && one.template !== 'wet-lab');
      expect(
        [...needs.keys()].filter((id) => !own.some((one) => one.id === id)),
        trade,
      ).toEqual([]);
      expect(
        own.filter((one) => one.kind === 'invented' && !needs.has(one.id)).map(({ id }) => id),
      ).toEqual([]);
      expect(longerThan(95, [...needs.values()])).toEqual([]);
    }
  });

  it('uses no id, title or brief twice, and keeps them short', () => {
    const others = Object.values(known).flat();
    const own = <T>(of: (shift: (typeof others)[number]) => T): [T[], T[]] => [
      all.map(of),
      others.map(of),
    ];
    expect(repeated(...own(({ id }) => id))).toEqual([]);
    expect(repeated(...own(({ title }) => title))).toEqual([]);
    expect(repeated(...own(({ brief }) => brief))).toEqual([]);
    expect(all.filter(({ id }) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))).toEqual([]);
    expect(
      longerThan(
        32,
        all.map(({ title }) => title),
      ),
    ).toEqual([]);
    // What the company needs it for comes after it.
    expect(
      longerThan(
        130,
        all.map(({ brief }) => brief),
      ),
    ).toEqual([]);
  });
});

describe('the reviews of a trade', () => {
  it('are a question, and a new one every time', () => {
    for (const { id, cards: own } of review) {
      expect(own.length, id).toBeGreaterThanOrEqual(14);
      const share = own.filter(({ good }) => good).length / own.length;
      expect(share, id).toBeGreaterThanOrEqual(0.4);
      expect(share, id).toBeLessThanOrEqual(0.6);
    }
    const others = known.review.flatMap((shift) => shift.cards);
    const line = (card: (typeof cards)[number]): string =>
      `${card.file} ${card.minus ?? ''} ${card.plus}`;
    expect(repeated(cards.map(line), others.map(line))).toEqual([]);
    for (const part of ['says', 'why'] as const) {
      const [own, elsewhere] = [cards, others].map((list) => list.map((card) => card[part]));
      expect(repeated(own ?? [], elsewhere)).toEqual([]);
    }
  });

  it('can be read in the time there is', () => {
    const over = cards.flatMap(({ file, plus, minus = '', says, why }) => [
      ...longerThan(16, [file]),
      ...longerThan(36, [plus, minus]),
      ...longerThan(56, [says, why]),
    ]);
    expect(over).toEqual([]);
    for (const { batteryS, cardS, cards: own } of review) {
      expect(cardS[0]).toBeGreaterThan(cardS[1]);
      expect(cardS[1]).toBeGreaterThanOrEqual(3);
      expect(batteryS).toBeGreaterThanOrEqual(own.length * 4);
    }
  });
});

describe('the mail of a trade', () => {
  it('has 8 tickets or more a shift, and time for each of them', () => {
    for (const { id, tickets: own, timeS, patienceS } of support) {
      expect(own.length, id).toBeGreaterThanOrEqual(8);
      expect(timeS, id).toBeGreaterThanOrEqual(own.length * 22);
      expect(timeS, id).toBeGreaterThan(patienceS * 4);
    }
  });

  it('never repeats itself, and fits the panel', () => {
    const others = known.support.flatMap((shift) => shift.tickets);
    const answers = tickets.flatMap((ticket) => ticket.answers);
    const elsewhere = others.flatMap((ticket) => ticket.answers);
    const texts = (list: readonly SupportTicket[]): string[] => list.map(({ text }) => text);
    expect(repeated(texts(tickets), texts(others))).toEqual([]);
    for (const part of ['say', 'after'] as const) {
      expect(
        repeated(
          answers.map((one) => one[part]),
          elsewhere.map((one) => one[part]),
        ),
      ).toEqual([]);
    }
    const over = [
      ...tickets.flatMap(({ from, text }) => [
        ...longerThan(36, [from]),
        ...longerThan(180, [text]),
      ]),
      ...answers.flatMap(({ say, after }) => [
        ...longerThan(90, [say]),
        ...longerThan(110, [after]),
      ]),
    ];
    expect(over).toEqual([]);
  });

  it('cannot be won by the place or the length of an answer', () => {
    const best = ({ answers }: SupportTicket): number =>
      answers.findIndex(({ quality }) => quality === 'best');
    const won = (own: readonly SupportTicket[], of: (...lengths: number[]) => number): number =>
      own.filter(
        (ticket) =>
          ticket.answers[best(ticket)]?.say.length ===
          of(...ticket.answers.map(({ say }) => say.length)),
      ).length / own.length;
    for (const { id, tickets: own } of support) {
      for (const place of [0, 1, 2]) {
        const here = own.filter((ticket) => best(ticket) === place).length;
        expect(here, id).toBeGreaterThan(0);
        expect(here, id).toBeLessThanOrEqual(own.length / 2);
      }
      expect(won(own, Math.max), `longest in ${id}`).toBeLessThan(0.7);
      expect(won(own, Math.min), `shortest in ${id}`).toBeLessThan(0.7);
    }
    expect(won(tickets, Math.max)).toBeLessThan(0.4);
    expect(won(tickets, Math.min)).toBeLessThan(0.4);
  });
});

describe('the errands of a trade', () => {
  it('have two to four drops, and carry every thing once', () => {
    for (const { id, drops: own, timeS } of courier) {
      expect(own.length, id).toBeGreaterThanOrEqual(2);
      expect(own.length, id).toBeLessThanOrEqual(4);
      expect(timeS, id).toBeGreaterThanOrEqual(own.length * 150);
      expect(
        own.findIndex(({ to }) => to === 'home-office'),
        id,
      ).not.toBe(0);
    }
    const others = known.courier.flatMap((shift) => shift.drops);
    for (const [part, most] of [
      ['item', 50],
      ['todo', 90],
    ] as const) {
      const own = drops.map((drop) => drop[part]);
      expect(
        repeated(
          own,
          others.map((drop) => drop[part]),
        ),
      ).toEqual([]);
      expect(longerThan(most, own)).toEqual([]);
    }
  });
});
