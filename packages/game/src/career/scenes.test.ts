import { describe, expect, it } from 'vitest';

import { CITY } from './fixture.js';
import { FOUNDER } from './founder.js';
import {
  deliverMessages,
  openScenes,
  playScene,
  replyBlocked,
  replyLabel,
  sceneProblems,
  type Scene,
} from './scenes.js';
import { newCareer } from './state.js';
import { STORY } from './story.js';
import { createWorld } from './world.js';

const world = createWorld(CITY);
const start = newCareer(1);

const LUNCH: Scene = {
  id: 'lunch',
  who: 'ines',
  where: { at: 'company', companyId: 'halfstack', place: 'lounge' },
  when: { fromDay: 2 },
  lines: ['Lunch?'],
  replies: [
    {
      say: 'I will pay.',
      answer: ['Generous.'],
      effects: {
        dollars: -40,
        dollarsFor: 'Lunch with Ines',
        people: { ines: 2 },
        companies: { halfstack: 1 },
        skills: { people: 8 },
        flags: ['had-lunch'],
        takesSlot: true,
        next: [{ scene: 'after-lunch', inDays: 2 }],
      },
    },
    {
      say: 'No time.',
      answer: ['It is a sandwich.'],
      effects: { next: [{ scene: 'lunch', inDays: 1 }] },
    },
  ],
};
const AFTER: Scene = {
  id: 'after-lunch',
  who: 'ines',
  where: { at: 'phone' },
  when: { flags: ['had-lunch'] },
  follows: true,
  lines: ['That was a good sandwich.'],
};
const SCENES = [LUNCH, AFTER];
const day2 = { ...start, day: 2 };
const open = (state: typeof start): readonly string[] =>
  openScenes(state, SCENES).map(({ id }) => id);

describe('a scene', () => {
  it('waits until it may happen, and until something leads to it', () => {
    expect(open(start)).toEqual([]);
    expect(open(day2)).toEqual(['lunch']);
  });

  it('does everything it says, once', () => {
    const played = playScene(day2, world, LUNCH, 0);
    if (!played) throw new Error('Nobody had lunch.');
    const { state, changes } = played;
    expect(state).toMatchObject({ dollars: 200, slot: 1, flags: ['had-lunch'] });
    expect(state.ledger.at(-1)).toEqual({ day: 2, text: 'Lunch with Ines', dollars: -40 });
    expect(changes).toEqual([
      'People 1 → 2',
      'Ines thinks better of you',
      'Friday Leftovers trusts you more',
    ]);
    expect(open(state)).toEqual([]);
    expect(playScene(state, world, LUNCH, 0)).toBeNull();
    expect(open({ ...state, day: 3 })).toEqual([]);
    expect(open({ ...state, day: 4 })).toEqual(['after-lunch']);
  });

  it('can ask again another day', () => {
    const state = playScene(day2, world, LUNCH, 1)?.state ?? day2;
    expect(open(state)).toEqual([]);
    expect(open({ ...state, day: 3 })).toEqual(['lunch']);
  });

  it('needs an answer that exists and can be given', () => {
    const [reply] = LUNCH.replies ?? [];
    if (!reply) throw new Error('No reply.');
    expect(playScene(day2, world, LUNCH, null)).toBeNull();
    expect(playScene(day2, world, LUNCH, 7)).toBeNull();
    const broke = { ...day2, dollars: 10 };
    expect(replyBlocked(broke, reply)).toBe('Costs $40. You have $10.');
    expect(playScene(broke, world, LUNCH, 0)).toBeNull();
    expect(replyLabel(day2, reply)).toBe('I will pay. (takes the morning)');
    // Nobody waits in an office at night for an answer that takes an afternoon.
    expect(open({ ...day2, slot: 3 })).toEqual([]);
  });

  it('arrives on the phone once', () => {
    const state = { ...day2, flags: ['had-lunch'], coming: { 'after-lunch': 2 } };
    const told = deliverMessages(state, world, SCENES);
    expect(told.messages.map(({ from, text }) => [from, text])).toEqual([
      ['Ines', 'That was a good sandwich.'],
    ]);
    expect(deliverMessages(told, world, SCENES).messages).toHaveLength(1);
  });

  it('hires at somebody else when the company is gone', () => {
    const scene: Scene = {
      ...AFTER,
      id: 'offer',
      effects: { hire: { companyId: 'example-gone', role: 'errands' } },
    };
    expect(playScene(day2, world, scene, null)?.state.jobs).toEqual({ 'parcel-theory': 'errands' });
  });
});

describe('the story', () => {
  it('has no mistakes in it', () => {
    expect(sceneProblems([...STORY, ...FOUNDER.scenes])).toEqual([]);
  });

  it('only happens at invented companies, with invented people', () => {
    const invented = CITY.companies.filter(({ kind }) => kind === 'invented').map(({ id }) => id);
    for (const { where } of STORY)
      if ('companyId' in where) expect(invented).toContain(where.companyId);
  });

  it('would be caught making them', () => {
    const [yes] = LUNCH.replies ?? [];
    if (!yes) throw new Error('No reply.');
    const problems = sceneProblems([
      { ...LUNCH, replies: [yes] },
      {
        ...LUNCH,
        id: 'Bad Id',
        lines: [],
        when: { after: ['nothing'], flags: ['nobody-sets-it'] },
      },
      { ...AFTER, id: 'lost', follows: true, effects: { people: { nobody: 1 }, takesSlot: true } },
    ]);
    for (const part of [
      'One has to be free',
      'Nobody wrote the scene after-lunch',
      'lower case',
      'nothing to say',
      'unknown nothing',
      'nothing sets nobody-sets-it',
      'nothing leads to it',
      'nobody called nobody',
      'takes time without saying so',
    ]) {
      expect(
        problems.some((problem) => problem.includes(part)),
        part,
      ).toBe(true);
    }
  });
});
