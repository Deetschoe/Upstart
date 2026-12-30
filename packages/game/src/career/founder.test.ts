import { describe, expect, it } from 'vitest';

import {
  canStaySmall,
  FOCUS_IDS,
  focusBlocked,
  MATE_IDS,
  playWeek,
  PROBLEM_IDS,
  readBusiness,
  SPACE_IDS,
  writeBusiness,
  type Around,
  type Business,
  type Ending,
  type FocusId,
} from './business.js';
import { roll } from './chance.js';
import { CITY } from './fixture.js';
import { GAVE_PAY, HEARD, KEPT_THURSDAY, WENT_WITH_GUS } from './flags.js';
import { FOUNDER, FOUNDING_CASH } from './founder.js';
import { sensiblePlan } from './sim.js';
import { newCareer, type CareerState } from './state.js';
import { sleepOn } from './week.js';
import { createWorld } from './world.js';

const world = createWorld(CITY);
const SEEDS = 6;

const START: Business = {
  ...readBusiness({ facts: { cash: FOUNDING_CASH } }),
  problem: 'arrow',
  mate: 'ines',
  space: 'kitchen',
};
/** Somebody at the point where most people found. */
const AROUND: Around = {
  fullTime: true,
  colin: false,
  gaveSpace: false,
  gavePay: false,
  spareDollars: 500,
  gaveEvenings: false,
  builder: 3,
  people: 3,
  operations: 2,
  luck: [0.5, 0.5],
};
type GaveUp = Partial<Pick<Around, 'gaveSpace' | 'gavePay' | 'gaveEvenings'>>;
const GIVES: readonly GaveUp[] = [{ gaveSpace: true }, { gavePay: true }, { gaveEvenings: true }];

interface Setup {
  readonly name: string;
  readonly start: Business;
  readonly gives: GaveUp;
  readonly seed: number;
}
const SETUPS: readonly Setup[] = PROBLEM_IDS.flatMap((problem) =>
  MATE_IDS.flatMap((mate) =>
    SPACE_IDS.flatMap((space) =>
      GIVES.flatMap((gives) =>
        Array.from({ length: SEEDS }, (_, seed) => ({
          name: [problem, mate, space, Object.keys(gives)[0]].join(', '),
          start: { ...START, problem, mate, space },
          gives,
          seed,
        })),
      ),
    ),
  ),
);

type Plan = (business: Business) => readonly FocusId[];
type Answer = 'grow' | 'small' | 'sell';

/** A company from its first week to its end. A focus that is blocked gives way to the next. */
function runs(plan: Plan, { start, gives, seed }: Setup, answer: Answer = 'grow') {
  let business = start;
  while (business.ended === null) {
    if (business.offer === 'open') {
      if (answer === 'sell') return 'acquired';
      business = { ...business, offer: 'refused' };
    }
    if (canStaySmall(business) && !business.growing) {
      if (answer === 'small') return 'small';
      business = { ...business, growing: true };
    }
    let picked: Business = { ...business, hours: 3 };
    for (const focus of [...plan(business), 'talk', 'rest', 'build'] as const) {
      if (focusBlocked(picked, focus) !== null) continue;
      if (picked.first === null) picked = { ...picked, first: focus };
      else if (picked.second === null) picked = { ...picked, second: focus };
    }
    const luck = [roll(seed, business.weeks, 0), roll(seed, business.weeks, 1)] as const;
    business = playWeek(picked, { ...AROUND, ...(business.tight ? gives : {}), luck }).business;
  }
  return business.ended;
}

const PAIRS: readonly (readonly [FocusId, FocusId])[] = FOCUS_IDS.flatMap((first, index) =>
  FOCUS_IDS.slice(index + 1).map((second) => [first, second] as const),
);
const survived = (plan: Plan, setups: readonly Setup[]): number =>
  setups.filter((setup) => runs(plan, setup) !== 'shut').length / setups.length;

describe('the numbers of a company', () => {
  it('know no two things that always work', () => {
    const everywhere = PAIRS.map((pair) => ({ pair, share: survived(() => pair, SETUPS) }));
    for (const { pair, share } of everywhere) expect(share, pair.join(' and ')).toBeLessThan(0.5);
    // Nor does any one of them do for one kind of company, wherever it is and whatever goes.
    for (const problem of PROBLEM_IDS) {
      const these = SETUPS.filter(({ start }) => start.problem === problem);
      for (const pair of PAIRS) {
        expect(
          survived(() => pair, these),
          `${problem}: ${pair.join(' and ')}`,
        ).toBeLessThan(0.6);
      }
    }
  });

  it('know no such two either once there is something to sell', () => {
    const looking = survived(sensiblePlan, SETUPS);
    let best = 0;
    for (const from of [25, 45]) {
      for (const pair of PAIRS) {
        const plan: Plan = ({ product }) => (product < from ? ['talk', 'build'] : pair);
        const share = survived(plan, SETUPS);
        best = Math.max(best, share);
        // Looking at the numbers each week does clearly better, and even that is no promise.
        expect(share, `${pair.join(' and ')} from ${from}`).toBeLessThan(looking - 0.1);
      }
    }
    // Some of them do work in some places: a habit is a strategy, only not the best one.
    expect(best).toBeGreaterThan(0.3);
    expect(looking).toBeGreaterThan(0.7);
    expect(looking).toBeLessThan(1);
  });

  it('can end in all four ways', () => {
    const seen = new Set<Ending>();
    for (const answer of ['grow', 'small', 'sell'] as const) {
      for (const setup of SETUPS) seen.add(runs(sensiblePlan, setup, answer));
    }
    expect([...seen].sort()).toEqual(['acquired', 'profitable', 'shut', 'small']);
  });

  it('take something for everything they give', () => {
    const running: Business = { ...START, product: 50, customers: 12, heard: 4, morale: 60 };
    const after = (focus: FocusId): Business =>
      playWeek({ ...running, first: focus }, AROUND).business;
    const nothing = playWeek(running, AROUND).business;
    const better = (one: Business): readonly string[] =>
      (['cash', 'product', 'customers', 'morale', 'heard', 'hands'] as const).filter(
        (key) => one[key] > nothing[key],
      );
    const worse = (one: Business): readonly string[] => [
      ...(['cash', 'product', 'customers', 'morale', 'heard'] as const).filter(
        (key) => one[key] < nothing[key],
      ),
      ...(one.sold > nothing.sold ? ['share'] : []),
    ];
    for (const focus of FOCUS_IDS) {
      expect(better(after(focus)).length, `${focus} helps`).toBeGreaterThan(0);
      // Rest costs the half of the week that something else would have had.
      if (focus !== 'rest') {
        expect(worse(after(focus)).length, `${focus} costs`).toBeGreaterThan(0);
      }
    }
  });

  it('survive being written down', () => {
    const business: Business = { ...START, product: 40, first: 'sell', tight: true, offer: 'open' };
    expect(readBusiness({ facts: writeBusiness(business) })).toEqual(business);
    // What an earlier version kept.
    expect(readBusiness({ facts: { cash: 2000 } })).toMatchObject({ cash: 2000, problem: null });
  });
});

describe('the founder stage', () => {
  const founded: CareerState = {
    ...newCareer(4),
    day: 25,
    dollars: 1000,
    home: 3,
    founded: { day: 25, name: 'Nine Doors', facts: { cash: 2000 } },
  };
  const press = (state: CareerState, part: string): CareerState => {
    const choice = FOUNDER.ask(state, world)?.choices.find(({ id }) => id.includes(part));
    const next = choice && FOUNDER.act(state, world, choice.id);
    if (!next) throw new Error(`There is no button ${part}.`);
    return next;
  };
  const labels = (state: CareerState): string =>
    (FOUNDER.ask(state, world)?.choices ?? []).map(({ label }) => label).join('\n');

  it('offers only what somebody talked about', () => {
    expect(FOUNDER.ask(founded, world)?.choices).toHaveLength(1);
    const heard = { ...founded, flags: [HEARD.doors] };
    expect(labels(heard)).toContain('Desmond');
    expect(labels(heard)).not.toContain('Colin');
    expect(FOUNDER.act(founded, world, 'company-set:problem:doors')).toBeNull();
  });

  it('asks nobody to join out of politeness', () => {
    const asked = (flag: string) => {
      const state = press({ ...founded, flags: [flag] }, 'arrow');
      return Object.fromEntries(
        (FOUNDER.ask(state, world)?.choices ?? []).map(({ id, blocked }) => [
          id.split(':').at(-1),
          blocked,
        ]),
      );
    };
    expect(asked(KEPT_THURSDAY)).toMatchObject({ ines: null, priya: null });
    expect(asked(KEPT_THURSDAY)['gus']).toContain('polite');
    expect(asked(WENT_WITH_GUS)).toMatchObject({ ines: null, gus: null });
    expect(asked(WENT_WITH_GUS)['priya']).toContain('Thursday');
  });

  it('goes from a name to a finished week', () => {
    let state = press(press(press({ ...founded, dollars: 2000 }, 'arrow'), 'ines'), 'garage');
    const plan = FOUNDER.ask(state, world);
    expect(plan?.title).toBe('Nine Doors, week 1');
    expect(plan?.facts?.map(({ says }) => says).join(' ')).toContain('Product 0 of 100.');
    // What is missing is a number in the picture, and still a sentence for whoever hears it.
    const sell = plan?.choices.find(({ id }) => id.endsWith('sell'));
    expect(sell?.look?.marks).toEqual([{ icon: 'laptop', text: '0/20' }]);
    expect(sell?.blocked).toContain('nothing to show yet');
    state = press(state, 'talk');
    expect(labels(state)).not.toContain('Talk to customers');
    state = press(press(state, 'replan'), 'build');
    state = press(state, 'talk');
    expect(FOUNDER.ask(state, world)).toBeNull();
    expect(FOUNDER.page(state, world)?.rows[1]?.text).toBe('Build, and talk to customers.');

    const worked = FOUNDER.act(state, world, 'company-hour');
    expect(worked).toMatchObject({ slot: 1 });
    state = worked ?? state;
    for (let night = 0; night < 4; night += 1) state = sleepOn(state, world, FOUNDER);
    expect(state.day).toBe(29);
    expect(state.notices.map(({ title }) => title)).toEqual([
      'Week 4',
      'Nine Doors, end of week 1',
    ]);
    // Rent and food went out and pay came in.
    expect(state.dollars).toBe(2000 - 1150 + 400);
    const rows = FOUNDER.page(state, world)?.rows ?? [];
    expect(rows.find(({ id }) => id === 'company-product')?.meta).not.toBe('0 of 100');
    expect(FOUNDER.ask(state, world)?.title).toBe('Nine Doors, week 2');
  });

  const at = (facts: Record<string, string | number>, more: Partial<CareerState> = {}) => ({
    ...founded,
    ...more,
    founded: {
      day: 25,
      name: 'Nine Doors',
      facts: { cash: 3000, problem: 'arrow', mate: 'ines', space: 'desk', weeks: 6, ...facts },
    },
  });

  it('pays the player for a company that is sold', () => {
    const state = at({ offer: 'open', product: 60, customers: 20 });
    const sold = press(state, 'yes');
    expect(sold.dollars).toBeGreaterThan(state.dollars + 5000);
    expect(FOUNDER.page(sold, world)?.summary).toBe('Part of Tenor Grid');
    expect(FOUNDER.ask(sold, world)).toBeNull();
    const kept = press(state, 'no');
    expect(FOUNDER.ask(kept, world)?.title).toBe('Nine Doors, week 7');
    // Whoever put money in is paid first.
    const shared = press(at({ offer: 'open', product: 60, customers: 20, sold: 1 }), 'yes');
    expect(shared.dollars).toBeLessThan(sold.dollars);
  });

  it('lets a company stay small, and keeps paying', () => {
    const small = press(at({ steady: 4, customers: 14, morale: 70 }), 'small');
    expect(FOUNDER.endWeek(small, world).dollars).toBeGreaterThan(small.dollars);
    expect(press(at({ steady: 4, customers: 14 }), 'grow').founded?.facts['growing']).toBe(1);
  });

  it('shuts down without ending the career', () => {
    const broke = at({ cash: 100, first: 'rest', second: 'talk' });
    const next = FOUNDER.endWeek(broke, world);
    expect(FOUNDER.page(next, world)?.summary).toBe('Closed');
    expect(next.notices.at(-1)?.lines.join(' ')).toContain('The account said no');
    expect(next.skills.people).toBeGreaterThan(broke.skills.people);
    expect(FOUNDER.endWeek(next, world)).toEqual(next);
    const tired = at({ morale: 2, first: 'build', second: 'sell', product: 40 });
    expect(FOUNDER.endWeek(tired, world).notices.at(-1)?.lines.join(' ')).toContain('nobody came');
  });

  it('takes the pay that was given up seriously', () => {
    const facts = { first: 'rest', second: 'talk' };
    const cash = (state: CareerState) => FOUNDER.endWeek(state, world).founded?.facts['cash'];
    const paid = at(facts);
    const unpaid = at(facts, { flags: [GAVE_PAY] });
    expect(Number(cash(unpaid)) - Number(cash(paid))).toBe(400);
    expect(FOUNDER.endWeek(unpaid, world).dollars).toBe(1000);
    // With a job on the side it goes the other way: out of one pocket into the other.
    const jobs = { 'parcel-theory': 'errands' } as const;
    expect(FOUNDER.endWeek(at(facts, { flags: [GAVE_PAY], jobs }), world).dollars).toBe(850);
  });
});
