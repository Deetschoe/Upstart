/** What goes wrong between two rules that are each right on their own. */

import { describe, expect, it } from 'vitest';

import { readBusiness, writeBusiness } from './business.js';
import { careerCard } from './card.js';
import { createCareer } from './career.js';
import { CITY, memoryStorage } from './fixture.js';
import { COLIN_CAME, KEPT_BADGE, KEPT_JOB, QUIT, RENT_SHORT } from './flags.js';
import { FOUNDER } from './founder.js';
import { deskTalk } from './hiring.js';
import { settleShift, shiftAt, type WorkBook } from './jobs.js';
import { missing } from './needs.js';
import { BROKEN_CAREER_KEY, CAREER_SAVE_KEY, writeCareer } from './save.js';
import { deliverMessages, openScenes, playScene, type Scene } from './scenes.js';
import { newCareer, type CareerState } from './state.js';
import { STORY } from './story.js';
import { sleepOn } from './week.js';
import { courierShifts, reviewShifts, supportShifts } from './work/index.js';
import { createWorld } from './world.js';

const world = createWorld(CITY);
const book: WorkBook = { review: reviewShifts, support: supportShifts, courier: courierShifts };
const start = newCareer(1);

function companyOf(id: string) {
  const company = world.company(id);
  if (!company) throw new Error(`There is no ${id}.`);
  return company;
}
const founded = (facts: object, over: Partial<CareerState> = {}): CareerState => ({
  ...start,
  day: 30,
  founded: {
    day: 28,
    name: 'Nine Doors',
    facts: writeBusiness({
      ...readBusiness({ facts: { cash: 2000 } }),
      problem: 'arrow',
      mate: 'ines',
      space: 'kitchen',
      ...facts,
    }),
  },
  ...over,
});
const lastLines = (state: CareerState): string => state.notices.at(-1)?.lines.join(' ') ?? '';

describe('jobs', () => {
  it('are never taken away by a scene that gives one', () => {
    const scene: Scene = {
      id: 'offer',
      who: 'walt',
      where: { at: 'phone' },
      when: {},
      lines: ['Come up.'],
      effects: { hire: { companyId: 'tenor-grid', role: 'junior' } },
    };
    const senior: CareerState = { ...start, jobs: { 'tenor-grid': 'senior' } };
    expect(playScene(senior, world, scene, null)?.state.jobs['tenor-grid']).toBe('senior');
    expect(playScene(start, world, scene, null)?.state.jobs['tenor-grid']).toBe('junior');
  });

  it('give a beginner five different shifts, none more than a step too hard', () => {
    let state: CareerState = { ...start, jobs: { halfstack: 'trial' } };
    const levels: (number | undefined)[] = [];
    const titles = new Set<string>();
    for (let i = 0; i < 5; i += 1) {
      const job = shiftAt(state, world, book, companyOf('halfstack'));
      if (!job) throw new Error('No shift.');
      titles.add(job.title);
      levels.push(reviewShifts.find(({ title }) => title === job.title)?.level);
      const result = { shiftId: job.shiftId, finished: true, score: 0.9, detail: '' };
      state = { ...settleShift(state, world, job, result).state, slot: 0 };
    }
    expect(levels).toEqual([2, 2, 2, 3, 3]);
    expect(titles.size).toBe(5);
  });

  it('are offered before an interview for something no better', () => {
    const skilled: CareerState = {
      ...start,
      goodBy: { trial: 5 },
      good: 5,
      skills: { ...start.skills, builder: 400 },
    };
    expect(deskTalk(skilled, companyOf('halfstack'), world.nameOf).id).toMatch(/interview/);
    const vouched = { ...skilled, people: { priya: 10 }, flags: [] };
    const talk = deskTalk(vouched, companyOf('halfstack'), world.nameOf);
    expect(talk.id).toBe('desk:halfstack:senior');
  });

  it('taken back by a founder who had quit cost the company something', () => {
    const quit = founded({ morale: 60 }, { flags: [QUIT] });
    const take = deskTalk(quit, companyOf('parcel-theory'), world.nameOf).replies[0];
    const after = take?.then(quit);
    expect(after?.flags).toEqual([KEPT_JOB]);
    expect(after?.founded && readBusiness(after.founded).morale).toBe(48);
    expect(take?.then(founded({ morale: 60 })).flags).toEqual([]);
  });
});

describe('a lock', () => {
  it('says that one company is not enough for a name', () => {
    const known = { ...start, companies: { 'parcel-theory': 10 } };
    expect(missing(known, { reputation: 30 }, world.nameOf).join(' ')).toContain(
      'One company counts for 10 at most',
    );
  });

  it('names somebody who sees the player work, not the one who likes them best', () => {
    const state = { ...start, people: { dolores: 5, gus: 5, mara: 3 } };
    const words = missing(state, { vouched: true }, world.nameOf).join(' ');
    expect(words).toContain('Mara is closest');
    expect(missing({ ...state, people: { dolores: 5 } }, { vouched: true }, world.nameOf)).toEqual([
      'Needs somebody who vouches for you. Nobody knows you yet.',
    ]);
  });
});

describe('the story', () => {
  it('does not praise a rent that was short, however soon the rest was paid', () => {
    const monday: CareerState = { ...start, day: 8, shifts: 2 };
    const phoned = (state: CareerState): readonly string[] =>
      openScenes(state, STORY)
        .map(({ id }) => id)
        .filter((id) => id.startsWith('rent-'));
    expect(phoned(monday)).toEqual(['rent-paid']);
    const short = deliverMessages({ ...monday, owed: 40 }, world, STORY);
    expect(short.flags).toContain(RENT_SHORT);
    expect(phoned({ ...short, owed: 0, day: 9 })).toEqual([]);
  });

  it('sends the player to its last scene before anything left lying', () => {
    const over = founded({ ended: 'shut' }, { day: 60, shifts: 20, good: 20, flags: [KEPT_BADGE] });
    const card = careerCard({ state: over, world, book, scenes: STORY, founder: FOUNDER }, null);
    const lasts = STORY.filter(({ when }) => when.stage === 'over').map(({ goal }) => goal);
    expect(lasts).toContain(card?.goal);
  });

  it('does not leave Colin at a desk he has walked away from', () => {
    const seen = (flags: readonly string[]): boolean => {
      const storage = memoryStorage();
      writeCareer(storage, { ...start, jobs: { 'second-ticket': 'support' }, flags });
      const { people } = createCareer({ storage, catalogue: CITY }).office('second-ticket');
      return people.some(({ place, name }) => place === 'desk' && name === 'Colin');
    };
    expect(seen([])).toBe(true);
    expect(seen([COLIN_CAME])).toBe(false);
  });
});

describe('money given back', () => {
  it('is not called earnings', () => {
    const career = createCareer({ storage: memoryStorage(), catalogue: CITY });
    career.moved(-30, 'A ride');
    career.moved(30, 'A ride', true);
    expect(career.dollars).toBe(240);
    const day: CareerState = {
      ...start,
      ledger: [
        { day: 1, text: 'Pay', dollars: 90 },
        { day: 1, text: 'Given back', dollars: 30 },
      ],
    };
    expect(lastLines(sleepOn(day, world, FOUNDER))).toContain('$90');
  });
});

describe('a company that never pays for itself', () => {
  const poor = { cash: 90000, morale: 90, steady: 0, customers: 0, first: 'rest', second: 'talk' };

  it('hears it coming for a month, and then why it closed', () => {
    const page = (weeks: number): string =>
      FOUNDER.ask(founded({ ...poor, first: null, second: null, weeks }), world)?.lines.join(' ') ??
      '';
    expect(page(11)).not.toContain('You both agreed');
    expect(page(13)).toContain('within 3 weeks');
    expect(page(15)).toContain('last week you both agreed on');
    const closed = FOUNDER.endWeek(founded({ ...poor, weeks: 15 }), world);
    expect(lastLines(closed)).toContain('16 weeks, and the last one did not pay for itself');
  });
});

describe('the save', () => {
  it('is not touched by a career that is only being looked at', () => {
    const storage = memoryStorage();
    writeCareer(storage, { ...start, day: 5 });
    const before = storage.kept.get(CAREER_SAVE_KEY);
    const career = createCareer({ storage, catalogue: CITY, held: true });
    career.moved(-10, 'Coffee');
    expect(storage.kept.get(CAREER_SAVE_KEY)).toBe(before);
    career.keep();
    expect(storage.kept.get(CAREER_SAVE_KEY)).not.toBe(before);
  });

  it('puts a second broken one beside the first, and leaves a fourth alone', () => {
    const storage = memoryStorage();
    for (const text of ['one', 'two', 'three']) {
      storage.setItem(CAREER_SAVE_KEY, text);
      createCareer({ storage, catalogue: CITY });
    }
    const keys = [BROKEN_CAREER_KEY, `${BROKEN_CAREER_KEY}.2`, `${BROKEN_CAREER_KEY}.3`];
    expect(keys.map((key) => storage.getItem(key))).toEqual(['one', 'two', 'three']);
    storage.setItem(CAREER_SAVE_KEY, 'four');
    const career = createCareer({ storage, catalogue: CITY });
    career.moved(-10, 'Coffee');
    expect(storage.getItem(CAREER_SAVE_KEY)).toBe('four');
    expect(career.page()?.title).toBe('Nothing is being saved');
  });
});
