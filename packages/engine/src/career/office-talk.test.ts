import { COMPANY_TRADES, isCompanyCatalogue, tradeOf, type CompanyRecord } from '@upstart/shared';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { companyReplies, createOfficeTalk, type OfficeTalk } from './office-talk.js';
import { staffOffice } from './office-people.js';
import { buildOffice } from './offices.js';
import { TRADE_TALKS, type TradeTalk } from './talk/trade-talk.js';

const read = (): readonly CompanyRecord[] => {
  const url = new URL('../../../../content/companies/companies.json', import.meta.url);
  const catalogue: unknown = JSON.parse(readFileSync(url, 'utf8'));
  if (!isCompanyCatalogue(catalogue)) throw new Error('These are not the companies.');
  return catalogue.companies.filter(({ withdrawn }) => !withdrawn);
};
const companies = read();
const talks = new Map<string, TradeTalk>();
const NOON = 12 * 60;

beforeAll(async () => {
  for (const trade of COMPANY_TRADES) talks.set(trade, (await TRADE_TALKS[trade]()).TALK);
});

const theOne = (id: string): CompanyRecord => {
  const company = companies.find((one) => one.id === id);
  if (company === undefined) throw new Error(`There is no ${id}.`);
  return company;
};
async function ready(minutes = NOON): Promise<OfficeTalk> {
  const talk = createOfficeTalk(() => minutes);
  for (const company of companies) talk.prepare(company);
  // Every file has been loaded once already, so this is only a matter of turns.
  await vi.waitFor(() => {
    for (const company of companies) {
      if (talk.sitter(company, 0).role === 'At work') throw new Error('Not there yet.');
    }
  });
  return talk;
}

describe('what is said in a trade', () => {
  it.each(COMPANY_TRADES)('is enough for a few visits: %s', (trade) => {
    const talk = talks.get(trade);
    expect(new Set(talk?.greets).size).toBeGreaterThanOrEqual(6);
    expect(new Set(talk?.asks.map(([ask]) => ask)).size).toBeGreaterThanOrEqual(8);
    expect(new Set(talk?.desks.map(([role]) => role)).size).toBeGreaterThanOrEqual(5);
  });

  it('fits in a bubble, has an answer to everything, and is nowhere said twice', () => {
    const seen = new Set<string>();
    for (const { greets, asks, desks, own } of talks.values()) {
      const lines = [
        greets,
        asks,
        desks,
        Object.values(own).flatMap(([greet, ...more]) => [[greet], ...more]),
      ]
        .flat(2)
        .filter((line) => line !== '');
      for (const line of lines) {
        expect(line.length, line).toBeLessThanOrEqual(150);
        expect(seen.has(line), line).toBe(false);
        seen.add(line);
      }
      for (const [ask, ...answer] of asks) {
        expect(ask.length, ask).toBeLessThanOrEqual(56);
        expect(answer.length).toBeGreaterThan(0);
      }
    }
  });

  it('has lines of its own for every company that is known for something', () => {
    for (const company of companies.filter(({ tier }) => tier !== 'standard')) {
      const own = talks.get(tradeOf(company))?.own[company.id];
      expect(own?.length, company.id).toBeGreaterThanOrEqual(2);
    }
    const ids = new Set(companies.map(({ id }) => id));
    for (const talk of talks.values()) {
      expect(Object.keys(talk.own).filter((id) => !ids.has(id))).toEqual([]);
    }
  });
});

describe('the front desk', () => {
  it('goes by the record until the trade is there, and for good when it does not come', async () => {
    const failing = vi.fn(() => Promise.reject(new Error('The line is down.')));
    const talk = createOfficeTalk(() => NOON, { ...TRADE_TALKS, games: failing });
    const unity = theOne('unity');
    talk.prepare(unity);
    talk.prepare(unity);
    expect(failing).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    await Promise.resolve();
    const guide = talk.guide(unity);
    expect(guide.says[0]).toContain('Unity');
    expect(guide.replies).toEqual(companyReplies(unity));
    talk.prepare(unity);
    expect(failing).toHaveBeenCalledTimes(2);
  });

  it('says the name and its own line first, and what the company does when asked', async () => {
    const talk = await ready();
    const guide = talk.guide(theOne('gap'));
    expect(guide.says[0]).toContain('Gap Inc.');
    expect(guide.says[0]).not.toContain('..');
    expect(guide.says[1]).toContain('folding');
    expect(guide.replies).toHaveLength(4);
    expect(guide.replies[0]?.answer.join(' ')).toContain('four clothing brands');
    // The same objects for as long as it is one conversation.
    expect(guide.says).toBe(guide.says);
  });

  it('never repeats a line or offers the same questions twice in a row', async () => {
    const talk = await ready();
    for (const id of ['unity', 'rosebud-ai', 'tenor-grid', 'benchling']) {
      const guide = talk.guide(theOne(id));
      let before: readonly string[] = [];
      let asked: readonly string[] = [];
      for (let visit = 0; visit < 20; visit += 1) {
        const { says } = guide;
        const questions = guide.replies.map(({ say }) => say);
        expect(new Set(questions).size).toBe(4);
        expect(says.filter((line) => before.includes(line))).toEqual([]);
        expect(questions.filter((say) => asked.includes(say))).toEqual([]);
        before = says;
        asked = questions;
        guide.onHeard();
      }
    }
  });

  it('opens differently next door, whichever way one goes through the building', async () => {
    const inOrder = [...companies].sort(
      (a, b) => a.buildingId.localeCompare(b.buildingId) || a.floor - b.floor,
    );
    for (const order of [inOrder, [...inOrder].reverse()]) {
      const talk = await ready();
      let before: readonly string[] = [];
      for (const company of order) {
        const guide = talk.guide(company);
        const plain = guide.says.map((line) =>
          line.replace(company.name, '').replace(String(company.floor), ''),
        );
        expect(plain.filter((line) => before.includes(line))).toEqual([]);
        before = plain;
        guide.onHeard();
      }
    }
  });

  it('knows who works there, who was turned down and what time it is', async () => {
    const talk = await ready(23 * 60);
    const unity = theOne('unity');
    const first = (standing: 'new' | 'works' | 'turned-down') =>
      talk.guide(unity, standing).says[0];
    expect(new Set([first('new'), first('works'), first('turned-down')]).size).toBe(3);
    const guide = talk.guide(unity);
    const said: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      said.push(...guide.says);
      guide.onHeard();
    }
    expect(said.join(' ')).toMatch(/It is late|at this hour/);
  });
});

describe('whoever sits at a desk', () => {
  it('is somebody else at every desk, and says two things about it before the weather', async () => {
    const talk = await ready();
    for (const company of companies) {
      const people = [0, 1, 2, 3, 4].map((index) => talk.sitter(company, index));
      expect(new Set(people.map(({ role }) => role)).size, company.id).toBe(5);
      for (const person of people) expect(person.says).toHaveLength(1);
    }
    const tester = talk.sitter(theOne('unity'), 0);
    const [first] = tester.says;
    tester.onHeard();
    const [second] = tester.says;
    expect(second).not.toBe(first);
    tester.onHeard();
    expect(tester.says).toEqual([]);
    tester.onHeard();
    expect(tester.says).toEqual([first]);
  });

  it('is dealt a job of no trade in particular once an office, and another one next door', async () => {
    const talk = await ready();
    const trades = new Set([...talks.values()].flatMap(({ desks }) => desks.map(([role]) => role)));
    let before: string | null = null;
    for (const company of companies) {
      const loose = [0, 1, 2, 3, 4]
        .map((index) => talk.sitter(company, index).role)
        .filter((role) => !trades.has(role));
      expect(loose, company.id).toHaveLength(1);
      expect(loose[0]).not.toBe(before);
      before = loose[0] ?? null;
      // The same one for as long as the game runs.
      expect(talk.sitter(company, 4).role).toBe(before);
    }
  });

  it('is in one place only', async () => {
    const talk = await ready();
    // Building all of them takes ten seconds.
    for (const company of companies.filter((_, index) => index % 6 === 0)) {
      const office = buildOffice(company, { x: 0, y: 0, z: 0 }, false);
      const ids = staffOffice(company, office, { x: 0, y: 0, z: 0 }, null, talk).map(
        ({ id }) => id,
      );
      expect(new Set(ids).size, company.id).toBe(ids.length);
    }
  });
});

describe('whoever is busy with something in the room', () => {
  it('speaks of the trade first, and then as they always do', async () => {
    const talk = await ready();
    const one = talk.poster(theOne('unity'), 0);
    const [first] = one.says;
    expect(talks.get('games')?.desks.flat()).toContain(first);
    one.onHeard();
    expect(one.says).toEqual([]);
    one.onHeard();
    expect(one.says[0]).not.toBe(first);
  });

  it('says once what everybody has just seen', async () => {
    const talk = await ready();
    const one = talk.poster(theOne('discord'), 0);
    talk.passOn('That was the cup.');
    const again = talk.poster(theOne('discord'), 1);
    expect(again.says).toEqual(['That was the cup.']);
    again.onHeard();
    expect(one.says).not.toEqual(['That was the cup.']);
  });
});

describe('the porter', () => {
  it('has something else to say in the next building, and knows who is upstairs', async () => {
    const talk = await ready();
    const [gap, unity, discord] = [theOne('gap'), theOne('unity'), theOne('discord')];
    const said = [[gap], [unity, discord], [gap]].map((upstairs) => {
      const porter = talk.porter(upstairs);
      const { says, replies } = porter;
      const names = replies[0]?.answer.join(' ') ?? '';
      expect(upstairs.some(({ name }) => names.includes(name))).toBe(true);
      porter.onHeard();
      return says[0];
    });
    expect(new Set(said).size).toBe(3);
  });
});
