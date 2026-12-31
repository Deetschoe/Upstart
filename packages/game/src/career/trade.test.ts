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
  it('is of its trade every other time, and ordinary ones do not come twice', () => {
    for (let seed = 1; seed <= 6; seed += 1) {
      let state = hired(seed);
      const ids: string[] = [];
      const easy = courierShifts.filter(({ level }) => level === 1).length;
      for (let i = 0; i < easy + 3; i += 1) {
        const job = shiftAt(state, world, book, company);
        if (!job) throw new Error('There is no shift.');
        ids.push(job.title);
        const result = { shiftId: job.shiftId, finished: true, score: 0.9, detail: '' };
        state = { ...settleShift(state, world, job, result, text).state, slot: 0 };
      }
      const own = ids.flatMap((title, at) => (title.startsWith('Title of own') ? [at] : []));
      expect(own[0]).toBe(0);
      // The only one that is easy enough rests for three others.
      expect(own.length).toBeGreaterThanOrEqual(2);
      own.slice(1).forEach((at, i) => expect(at - (own[i] ?? 0)).toBeGreaterThanOrEqual(2));
      const ordinary = ids.filter((title) => !title.startsWith('Title of own'));
      expect(new Set(ordinary).size).toBe(ordinary.length);
    }
  });

  it('stays half of what there is to do for as long as somebody works there', () => {
    const three = readTradeText(
      trade,
      [`trade ${trade}`, ...['one', 'two', 'three'].flatMap((id) => shiftOf(`own-${id}`, 1))].join(
        '\n',
      ),
    );
    const full: WorkBook = { ...book, trade: () => three };
    let state = hired();
    const titles: string[] = [];
    for (let i = 0; i < 20; i += 1) {
      const job = shiftAt(state, world, full, company);
      if (!job) throw new Error('There is no shift.');
      titles.push(job.title);
      const result = { shiftId: job.shiftId, finished: true, score: 0.9, detail: '' };
      state = { ...settleShift(state, world, job, result, three).state, slot: 0 };
    }
    expect(titles.filter((title) => title.startsWith('Title of own'))).toHaveLength(10);
    titles.forEach((title, i) => {
      expect(titles.slice(Math.max(0, i - 4), i)).not.toContain(title);
    });
  });

  it('says so when the work is for somebody else', () => {
    const { shifts } = hired();
    const state = { ...hired(1, 'support'), shifts };
    expect(shiftAt(state, world, book, company)?.brief).toMatch(
      /^(A favor for|This one is not ours|You are lent out)/,
    );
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
  it('offers the job in its own words, and says once what it is for', () => {
    const talk = deskTalk(newCareer(1), company, world.nameOf, { trade: text });
    expect(talk.says).toContain('Carry our things.');
    // The brief says it, and that is the next thing to be read.
    expect(talk.replies[0]?.answer.join(' ')).not.toContain('It is a piano.');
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

describe('an interview at a trade', () => {
  const loft = world.company('halfstack') ?? company;
  const own = (asks: string) => `ask | ${asks} | Well. | Good. | Poorly. | Bad.`;
  const asking = readTradeText(trade, [`trade ${trade}`, own('One?'), own('Two?')].join('\n'));
  const start = (said: ReadonlyMap<string, number>, seed = 1): CareerState => {
    const state = newCareer(seed);
    const ready = { ...state, skills: { ...state.skills, builder: 99 }, good: 9 };
    const talk = deskTalk(ready, loft, world.nameOf, { trade: asking, said });
    expect(talk.id).toContain(':interview');
    return talk.replies[0]?.then(ready) ?? ready;
  };

  it('asks what nobody else asked lately', () => {
    for (let seed = 1; seed <= 8; seed += 1) {
      const [first] = start(new Map(), seed).interview?.questions ?? [];
      expect(['One?', 'Two?']).toContain(first);
      const next = start(new Map([[first ?? '', 1]]), seed).interview?.questions ?? [];
      expect(next[0]).not.toBe(first);
      expect(next).toHaveLength(2);
    }
  });

  it('keeps its questions when the text of the trade comes in the middle', () => {
    const state = start(new Map());
    const without = deskTalk(state, loft, world.nameOf, { trade: null });
    // Not the trade's own, which is not here yet, but not one that is still to come either.
    expect(state.interview?.questions).not.toContain(without.says[0]);
    const there = deskTalk(state, loft, world.nameOf, { trade: asking });
    expect(there.says).toEqual([state.interview?.questions?.[0]]);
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
