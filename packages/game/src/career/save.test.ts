import { CAREER_SCHEMA_VERSION } from '@upstart/shared';
import { describe, expect, it } from 'vitest';

import { createCareer } from './career.js';
import { CITY, cityWithout, memoryStorage } from './fixture.js';
import {
  BROKEN_CAREER_KEY,
  CAREER_SAVE_KEY,
  hasAnyCareer,
  loadCareer,
  loadCareerSummary,
  parseCareer,
  writeCareer,
} from './save.js';
import { newCareer, withMessage, withNotice, type CareerState } from './state.js';

/** One with something in every field. */
const full: CareerState = withNotice(
  withMessage(
    {
      ...newCareer(77),
      day: 12,
      owed: 30,
      bed: 'bunk',
      skills: { builder: 2.5, people: 1, operations: 9 },
      people: { mara: 3 },
      companies: { 'parcel-theory': -1 },
      jobs: { 'parcel-theory': 'errands' },
      goodBy: { errands: 2 },
      work: { bikes: 1 },
      flags: ['a'],
      visited: ['halfstack'],
      scenes: { arrival: 1 },
      coming: { 'ines-idea': 14 },
      interview: { companyId: 'halfstack', role: 'junior', asked: 1, well: 0 },
      ledger: [{ day: 1, text: 'Pay', dollars: 90 }],
      founded: { day: 11, name: 'Nine Doors', facts: { cash: 2000, mood: 'fine' } },
    },
    { from: 'Mara', text: 'Come by.', scene: 'x' },
  ),
  { title: 'A page', lines: ['One line.'] },
);
const saved = (state: object): string =>
  JSON.stringify({ version: CAREER_SCHEMA_VERSION, ...state });

const BLOCKED = {
  getItem(): never {
    throw new Error('blocked');
  },
  setItem(): never {
    throw new Error('blocked');
  },
};

describe('a save', () => {
  it('comes back as it was', () => {
    const storage = memoryStorage();
    expect(writeCareer(storage, full)).toBe(true);
    expect(loadCareer(storage)).toEqual({ state: full, found: 'career' });
  });

  it('is checked in every field', () => {
    for (const key of Object.keys(full)) {
      for (const bad of [undefined, 'nonsense', -1.5, [3], { a: [] }]) {
        expect(parseCareer(saved({ ...full, [key]: bad })), `${key}: ${String(bad)}`).toBeNull();
      }
    }
  });

  it('is checked inside its fields', () => {
    for (const bad of [
      { slot: 4 },
      { dollars: -1.5 },
      { dollars: 1e300 },
      { day: 0 },
      { bed: 'palace' },
      { jobs: { a: 'king' } },
      { goodBy: { king: 1 } },
      { skills: { builder: 1, people: 1 } },
      { messages: [{ id: 'a' }] },
      { ledger: [{ day: 1, text: 'Pay', dollars: '90' }] },
      { founded: { day: 1, name: 'X', facts: { a: null } } },
    ]) {
      expect(parseCareer(saved({ ...full, ...bad })), JSON.stringify(bad)).toBeNull();
    }
  });

  it('keeps a debt to the police', () => {
    expect(parseCareer(saved({ ...full, dollars: -50 }))?.dollars).toBe(-50);
  });

  it('does not carry along what it does not know', () => {
    expect(parseCareer(saved({ ...full, cheat: true }))).toEqual(full);
  });

  it('steps forward one version at a time, and never back', () => {
    const { dollars, ...rest } = full;
    const old = JSON.stringify({ ...rest, version: CAREER_SCHEMA_VERSION - 1, cash: dollars });
    const steps = {
      [CAREER_SCHEMA_VERSION - 1]: (save: Readonly<Record<string, unknown>>) => ({
        ...save,
        dollars: save['cash'],
      }),
    };
    expect(parseCareer(old, steps)).toEqual(full);
    expect(parseCareer(old, {})).toBeNull();
    expect(parseCareer(JSON.stringify({ ...full, version: CAREER_SCHEMA_VERSION + 1 }))).toBeNull();
    expect(parseCareer(JSON.stringify(full))).toBeNull();
  });
});

describe('a career and its storage', () => {
  it.each(['{"version":1', 'null', '[]', '"hello"', saved({ day: 3 })])(
    'puts %s aside, begins anew and says so',
    (text) => {
      const storage = memoryStorage({ [CAREER_SAVE_KEY]: text });
      expect(hasAnyCareer(storage)).toBe(false);
      expect(storage.kept.has(BROKEN_CAREER_KEY)).toBe(false);
      const career = createCareer({ storage, catalogue: CITY });
      expect(storage.kept.get(BROKEN_CAREER_KEY)).toBe(text);
      expect(career.page()?.title).toBe('A new start');
      expect(career.summary().day).toBe(1);
      expect(hasAnyCareer(storage)).toBe(true);
    },
  );

  it.each([
    ['is blocked', BLOCKED],
    ['is not there', null],
    ['is full', { getItem: () => null, setItem: BLOCKED.setItem }],
  ])('plays on in memory when it %s, and says so once', (_, storage) => {
    const career = createCareer({ storage, catalogue: CITY });
    const page = career.page();
    expect(page?.title).toBe('Nothing is being saved');
    career.act(page?.choices[0]?.id ?? '');
    expect(career.page()?.title).toBe('San Francisco');
    career.act(career.page()?.choices[0]?.id ?? '');
    career.sleep();
    expect(career.page()?.title).toBe('Monday is over');
    expect(career.summary().day).toBe(2);
    expect(hasAnyCareer(storage)).toBe(false);
    expect(loadCareerSummary(storage)).toBeNull();
  });

  it('goes on where it was', () => {
    const storage = memoryStorage({ [CAREER_SAVE_KEY]: saved(full) });
    expect(loadCareerSummary(storage)).toEqual({
      day: 12,
      hasBeenPaid: false,
      when: 'Friday 15 January, morning',
      dollars: 240,
      owed: 30,
      role: 'Errands and ops',
      company: 'Nine Doors',
    });
    const career = createCareer({ storage, catalogue: CITY, seed: 5 });
    expect(career.summary()).toEqual(loadCareerSummary(storage));
  });

  it('moves a job from a company that left the map, and says so once', () => {
    const jobs = { 'example-two': 'junior' } as const;
    const state: CareerState = { ...newCareer(1), scenes: { arrival: 1 }, jobs };
    const storage = memoryStorage({ [CAREER_SAVE_KEY]: saved(state) });
    const catalogue = cityWithout('example-two');
    const career = createCareer({ storage, catalogue });
    const page = career.page();
    expect(page?.lines[0]).toBe('Example Two is no longer on this map.');
    expect(career.office('parcel-theory').work?.payDollars).toBe(190);
    career.act(page?.choices[0]?.id ?? '');
    expect(career.page()).toBeNull();
    expect(createCareer({ storage, catalogue }).page()).toBeNull();
    expect(career.door('example-two').open).toBe(false);
    expect(career.office('example-two').people).toEqual([]);
  });
});
