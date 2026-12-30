/** Walks the story the way different players would, until nothing in it is left unseen. */

import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { DAY_SPENT } from './calendar.js';
import { payDebt, type Purse } from './economy.js';
import { CITY } from './fixture.js';
import { endingOf, readBusiness } from './business.js';
import { roll } from './chance.js';
import * as flags from './flags.js';
import { aroundOf, canFound, FOUNDER } from './founder.js';
import { doorOf } from './hiring.js';
import { FOUNDING_NEEDS, ROLE_IDS, ROLES } from './ladder.js';
import {
  deliverMessages,
  openScenes,
  playScene,
  replyBlocked,
  type Effects,
  type Scene,
} from './scenes.js';
import { sensiblePlan } from './sim.js';
import { newCareer, spendSlot, withMoney, type CareerState } from './state.js';
import { STORY } from './story.js';
import { sleepOn } from './week.js';
import { createWorld } from './world.js';

const world = createWorld(CITY);
const LAST = ['hana-badge', 'hana-paper'];
const WALKERS = 240;
/** Far more than anybody needs. Running into it is a dead end. */
const MOST_DAYS = 400;

interface Walk {
  readonly end: CareerState;
  /** `scene` and `scene:reply`, for everything that was seen and said. */
  readonly seen: ReadonlySet<string>;
}

/** Somebody who answers whatever comes to mind, works, saves and founds as soon as they can. */
function walk(seed: number): Walk {
  const seen = new Set<string>();
  const luck = (...what: readonly (string | number)[]): number => roll(seed, 'walker', ...what);
  let state = newCareer(seed);
  /** Half of them read the numbers of their company. The others go by feeling. */
  const looks = luck('looks') < 0.5;
  /** And some spend the first week looking at bridges, and money on the way there. */
  const pay = (): number => (state.day < 8 && luck('bridges') < 0.2 ? -20 : 110);

  /** Pages and people, until nobody has anything to say. `false` once the day is used up. */
  function settle(): void {
    for (let i = 0; i < 80; i += 1) {
      state = { ...deliverMessages(state, world, STORY), notices: [] };
      const open = openScenes(state, STORY).filter(canGoTo);
      const [scene] = open;
      if (scene) {
        const free = (scene.replies ?? []).flatMap((reply, index) =>
          replyBlocked(state, reply) === null ? [index] : [],
        );
        const choice = free[Math.floor(luck(scene.id, state.day) * free.length)] ?? null;
        const played = playScene(state, world, scene, choice);
        if (!played) throw new Error(`${scene.id} cannot be played.`);
        seen.add(scene.id);
        if (choice !== null) seen.add(`${scene.id}:${choice}`);
        state = played.state;
        continue;
      }
      const page = FOUNDER.ask(state, world);
      if (!page) return;
      const buttons = page.choices.filter(
        ({ id, blocked }) => blocked === null && id !== 'company-replan',
      );
      const plan = state.founded && looks ? sensiblePlan(readBusiness(state.founded)) : [];
      const button =
        plan
          .map((focus) => buttons.find(({ id }) => id === `company-plan:${focus}`))
          .find((one) => one !== undefined) ??
        buttons[Math.floor(luck(page.id, i) * buttons.length)];
      const next = button && FOUNDER.act(state, world, button.id);
      if (!next) throw new Error(`Nobody can leave the page ${page.id}.`);
      state = next;
    }
    throw new Error('It never stops talking.');
  }
  function canGoTo({ where }: Scene): boolean {
    if (where.at !== 'company') return true;
    const company = world.company(where.companyId);
    return company !== null && company !== undefined && doorOf(state, company, world.nameOf).open;
  }

  while (state.day < MOST_DAYS && !LAST.some((id) => seen.has(id))) {
    for (let part = 0; part < DAY_SPENT; part += 1) {
      settle();
      if (state.slot >= DAY_SPENT) break;
      if (Object.keys(state.jobs).length === 0) {
        if (state.founded && endingOf(state.founded) === null) {
          state = FOUNDER.act(state, world, 'company-hour') ?? spendSlot(state);
          continue;
        }
        const first = luck('first') < 0.5 ? 'parcel-theory' : 'second-ticket';
        state = { ...state, jobs: { [first]: 'errands' } };
        settle();
      }
      state = spendSlot(withMoney(state, pay(), 'A shift'));
      state = {
        ...state,
        shifts: state.shifts + 1,
        good: state.good + 1,
        skills: { ...state.skills, builder: state.skills.builder + 1 },
      };
      if (canFound(state)) {
        state = FOUNDER.act(state, world, 'found:Nine Doors') ?? state;
      }
    }
    settle();
    // The phone has a button for it. From the second Friday on they find it.
    if (state.day > 11 && state.owed > 0) state = { ...state, ...purseOf(payDebt(state)) };
    state = sleepOn(state, world, FOUNDER);
  }
  // What only arrives on the phone is over before anybody could be asked about it.
  for (const id of Object.keys(state.scenes)) seen.add(id);
  return { end: state, seen };
}

const purseOf = ({ bed, dollars, owed }: ReturnType<typeof payDebt>): Purse => ({
  bed,
  dollars,
  owed,
});

let walked: readonly Walk[] | null = null;
const walks = (): readonly Walk[] =>
  (walked ??= Array.from({ length: WALKERS }, (_, seed) => walk(seed + 1)));

const everyEffect = (scene: Scene): readonly Effects[] =>
  [scene.effects, ...(scene.replies ?? []).map(({ effects }) => effects)].filter(
    (effects) => effects !== undefined,
  );
const everyText = ({ lines, goal, where, replies = [], effects }: Scene): readonly string[] => [
  ...lines,
  goal ?? '',
  where.at === 'page' ? where.title : '',
  ...replies.flatMap((reply) => [
    reply.say,
    ...reply.answer,
    reply.effects?.dollarsFor ?? '',
    ...(reply.effects?.page?.lines ?? []),
  ]),
  effects?.dollarsFor ?? '',
];

describe('walking the story', { timeout: 30_000 }, () => {
  it('ends in front of Piano By Noon, whoever walks and whatever they say', () => {
    for (const { end, seen } of walks()) {
      expect(
        LAST.filter((id) => seen.has(id)),
        `day ${end.day}`,
      ).toHaveLength(1);
      expect(end.notices).not.toBeNull();
      expect(endingOf(end.founded)).not.toBeNull();
    }
  });

  it('comes past every scene and every answer', () => {
    const all = STORY.flatMap(({ id, replies = [] }) => [
      id,
      ...replies.map((_, index) => `${id}:${index}`),
    ]);
    const seen = new Set(walks().flatMap((one) => [...one.seen]));
    expect(all.filter((one) => !seen.has(one))).toEqual([]);
  });

  it('starts at all three of the first employers', () => {
    for (const id of ['first-parcel', 'first-ticket', 'first-half']) {
      expect(
        walks().some(({ seen }) => seen.has(id)),
        id,
      ).toBe(true);
      const both = walks().filter(
        ({ seen }) =>
          ['first-parcel', 'first-ticket', 'first-half'].filter((x) => seen.has(x)).length > 1,
      );
      expect(both).toHaveLength(0);
    }
  });
});

describe('an answer', () => {
  /** What leaves a trace in a number or in what can happen next. */
  const TRACES = [
    'dollars',
    'skills',
    'people',
    'companies',
    'home',
    'flags',
    'hire',
    'leaveAll',
    'business',
    'next',
  ] as const;

  it('always changes something, and never the same as the one beside it', () => {
    for (const { id, replies = [] } of STORY) {
      if (LAST.includes(id)) continue;
      const kinds = replies.map(({ effects }) => JSON.stringify(effects));
      expect(new Set(kinds).size, id).toBe(kinds.length);
      for (const { say, effects } of replies) {
        expect(
          TRACES.some((trace) => effects?.[trace] !== undefined),
          `${id}: ${say}`,
        ).toBe(true);
      }
    }
  });

  it('is remembered only where something asks for it', () => {
    const asked = new Set(
      [
        ...STORY.map(({ when }) => when),
        FOUNDING_NEEDS,
        ...ROLE_IDS.map((role) => ROLES[role].needs),
      ].flatMap((need) => [...(need.flags ?? []), ...(need.without ?? [])]),
    );
    const founded = (facts: Record<string, string | number>): CareerState => ({
      ...newCareer(1),
      founded: { day: 1, name: 'Nine Doors', facts },
    });
    const running = { problem: 'arrow', mate: 'ines', space: 'desk', product: 60, customers: 12 };
    const probes = [
      founded({}),
      founded({ problem: 'arrow' }),
      founded({ ...running, offer: 'open' }),
      founded(running),
    ];
    const feels = (state: CareerState): string =>
      JSON.stringify([FOUNDER.ask(state, world), aroundOf(state)]);
    const unread = new Set(STORY.flatMap(everyEffect).flatMap((effects) => effects.flags ?? []));
    for (const flag of [...unread]) {
      const felt = probes.some((state) => feels(state) !== feels({ ...state, flags: [flag] }));
      if (asked.has(flag) || felt) unread.delete(flag);
    }
    expect([...unread]).toEqual([]);
  });

  it('about the Thursday is known to both of them later', () => {
    const readers = (flag: string): readonly string[] =>
      STORY.filter(({ when }) => when.flags?.includes(flag) || when.without?.includes(flag)).map(
        ({ id }) => id,
      );
    expect(readers(flags.WENT_WITH_GUS)).toEqual(['gus-sign', 'gus-invoice']);
    const state = newCareer(1);
    const mates = (flag: string) =>
      FOUNDER.ask(
        {
          ...state,
          flags: [flag],
          founded: { day: 1, name: 'Nine Doors', facts: { problem: 'arrow' } },
        },
        world,
      )?.choices.filter(({ blocked }) => blocked === null).length;
    expect(mates(flags.WENT_WITH_GUS)).toBe(2);
    expect(mates(flags.KEPT_THURSDAY)).toBe(2);
    expect(mates(flags.SAID_NOTHING)).toBe(1);
  });
});

describe('the words', () => {
  it('name no company that exists', () => {
    const file = new URL('../../../../content/companies/companies.json', import.meta.url);
    const { companies } = JSON.parse(readFileSync(file, 'utf8')) as {
      companies: readonly { name: string; kind: string }[];
    };
    const real = companies.filter(({ kind }) => kind === 'real').map(({ name }) => name);
    expect(real.length).toBeGreaterThan(50);
    const source = (name: string): string => readFileSync(new URL(name, import.meta.url), 'utf8');
    const texts = [
      ...STORY.map((scene) => ({ id: scene.id, text: everyText(scene).join('\n') })),
      // The pages of the company are put together there, so all of it is read.
      ...['./founder.ts', './business.ts', './cast.ts'].map((id) => ({ id, text: source(id) })),
    ];
    for (const { id, text } of texts) {
      for (const name of real) {
        const word = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\w)`);
        expect(word.test(text), `${id} says ${name}`).toBe(false);
      }
    }
  });

  it('are short', () => {
    for (const scene of STORY) {
      expect(scene.lines.length, scene.id).toBeLessThanOrEqual(3);
      for (const text of everyText(scene)) expect(text.length, text).toBeLessThanOrEqual(270);
      for (const { say } of scene.replies ?? []) expect(say.length, say).toBeLessThanOrEqual(60);
    }
  });
});
