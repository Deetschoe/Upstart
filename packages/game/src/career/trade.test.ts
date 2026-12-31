/** What a company's own line of business changes about its work and its front desk. */

import { tradeOf, type CompanyTrade } from '@upstart/shared';
import { describe, expect, it, vi } from 'vitest';

import { createCareer } from './career.js';
import { CITY, memoryStorage } from './fixture.js';
import { deskTalk } from './hiring.js';
import { settleShift, shiftAt, type WorkBook } from './jobs.js';
import type { RoleId } from './ladder.js';
import { newCareer, type CareerState } from './state.js';
import { courierShifts, reviewShifts, supportShifts } from './work/index.js';
import { readTradeText, type TradeText } from './work/trade-text.js';
import { createWorld } from './world.js';

const COMPANY = 'parcel-theory';
const world = createWorld(CITY);
const found = world.company(COMPANY);
if (!found) throw new Error('The city of the tests has lost a company.');
const company = found;
const trade = tradeOf(company);

const shiftOf = (id: string, level: number): string[] => [
  `courier ${id} ${String(level)} | Title of ${id} | Brief of ${id}.`,
  `client | a ${id}, wrapped | Carry it.`,
];
const textOf = (of: CompanyTrade): TradeText =>
  readTradeText(
    of,
    [
      `trade ${of}`,
      'works | Works one.',
      'works | Works two.',
      'again | Again one.',
      'again | Again two.',
      'offer errands | Carry our things.',
      'ask | Ours? | Well. | Good. | Poorly. | Bad.',
      'after courier | {what} arrived.',
      `need ${COMPANY} | It is a piano.`,
      ...shiftOf('own-easy', 1),
      ...shiftOf('own-hard', 2),
    ].join('\n'),
  );
const text = textOf(trade);
const book: WorkBook = {
  review: reviewShifts,
  support: supportShifts,
  courier: courierShifts,
  trade: (one) => (tradeOf(one) === trade ? text : null),
};
const hired = (seed = 1, role: RoleId = 'errands'): CareerState => ({
  ...newCareer(seed),
  jobs: { [COMPANY]: role },
});

describe('a shift at a company', () => {
  it('is of its trade first, and nothing comes twice before everything was there once', () => {
    for (let seed = 1; seed <= 6; seed += 1) {
      let state = hired(seed);
      const ids: string[] = [];
      const easy = courierShifts.filter(({ level }) => level === 1).length;
      for (let i = 0; i < easy + 2; i += 1) {
        const job = shiftAt(state, world, book, company);
        if (!job) throw new Error('There is no shift.');
        ids.push(job.title);
        const result = { shiftId: job.shiftId, finished: true, score: 0.9, detail: '' };
        state = { ...settleShift(state, world, job, result, text).state, slot: 0 };
      }
      expect(ids[0]).toBe('Title of own-easy');
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('says what this company needs it for', () => {
    expect(shiftAt(hired(), world, book, company)?.brief).toBe('Brief of own-easy. It is a piano.');
  });

  it('is remembered in the words of the trade', () => {
    const job = shiftAt(hired(), world, book, company);
    if (!job) throw new Error('There is no shift.');
    const result = { shiftId: job.shiftId, finished: true, score: 0.9, detail: '' };
    expect(settleShift(hired(), world, job, result, text).feedback.says).toBe(
      'A own-easy arrived.',
    );
    const poor = settleShift(hired(), world, job, { ...result, score: 0.2 }, text);
    expect(poor.feedback.says).not.toContain('arrived.');
  });
});

describe('the front desk of a trade', () => {
  it('offers the job in its own words and says at the end what it is for', () => {
    const talk = deskTalk(newCareer(1), company, world.nameOf, { trade: text });
    expect(talk.says).toContain('Carry our things.');
    expect(talk.replies[0]?.answer).toContain('It is a piano.');
  });

  it('says something else to whoever comes back, and never the same twice in a row', () => {
    const career = createCareer({ storage: memoryStorage(), catalogue: CITY, seed: 2 });
    const says = (): string => {
      const person = career.office(COMPANY).people.find(({ place }) => place === 'reception');
      if (!person) throw new Error('Nobody is at the desk.');
      career.heard(person.talkId, person.replies.length - 1);
      return person.says[0] ?? '';
    };
    says();
    // Nothing was fetched, so there is only the one ordinary line.
    expect(says()).toBe('You again. Good.');

    const said = new Map([['Again one.', 1]]);
    const known = { ...newCareer(1), people: { [COMPANY]: 0 } };
    const state = { ...known, people: { ...known.people, mara: 0 } };
    const first = deskTalk(state, company, world.nameOf, { trade: text, said });
    expect(first.says[0]).toBe('Again two.');
    said.set('Again two.', 2);
    const second = deskTalk(state, company, world.nameOf, { trade: text, said });
    expect(second.says[0]).toBe('Again one.');
  });
});

describe('the text of a trade', () => {
  const working = () => createCareerWith(vi.fn((of: CompanyTrade) => Promise.resolve(textOf(of))));
  function createCareerWith(tradeText: (of: CompanyTrade) => Promise<TradeText>) {
    const career = createCareer({ storage: memoryStorage(), catalogue: CITY, seed: 3, tradeText });
    const hire = (): void => {
      const person = career.office(COMPANY).people.find(({ place }) => place === 'reception');
      if (person) career.heard(person.talkId, 0);
    };
    return { career, tradeText, hire };
  }

  it('is not asked for before somebody walks in, and then once', async () => {
    const { career, tradeText, hire } = working();
    expect(tradeText).not.toHaveBeenCalled();
    career.visited(COMPANY);
    career.visited(COMPANY);
    expect(tradeText).toHaveBeenCalledExactlyOnceWith(trade);
    await Promise.resolve();
    await Promise.resolve();
    hire();
    expect(career.office(COMPANY).work?.title).toBe('Title of own-easy');
  });

  it('keeps the desk waiting while it is on its way, and tells it when it is there', async () => {
    const { career, hire } = working();
    hire();
    const before = career.revision;
    expect(career.office(COMPANY)).toMatchObject({
      work: null,
      noWork: expect.stringContaining('printer') as unknown,
      standing: 'works',
    });
    await vi.waitFor(() => {
      expect(career.revision).toBeGreaterThan(before);
    });
    expect(career.office(COMPANY).work?.title).toBe('Title of own-easy');
  });

  it('gives way to ordinary work when it does not come, and is asked for again', async () => {
    const { career, tradeText, hire } = createCareerWith(
      vi.fn(() => Promise.reject(new Error('The line is down.'))),
    );
    hire();
    await vi.waitFor(() => {
      expect(career.office(COMPANY).work).not.toBeNull();
    });
    career.visited(COMPANY);
    expect(tradeText).toHaveBeenCalledTimes(2);
  });
});
