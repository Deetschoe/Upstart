/** The small rules, each on its own: days, luck, money, skills, trust and what a lock says. */

import { describe, expect, it } from 'vitest';

import {
  dateOf,
  nextFoodDay,
  nextRentDay,
  shortDateOf,
  weekdayOf,
  weekOf,
  whenOf,
} from './calendar.js';
import { pick, roll, shuffled } from './chance.js';
import {
  BED_FACTS,
  BEDS,
  betterBed,
  LIVING_DOLLARS,
  moveUpDollars,
  payDebt,
  payFor,
  settleWeek,
  STARTING_CASH,
  takePay,
} from './economy.js';
import { CITY } from './fixture.js';
import { doorOf } from './hiring.js';
import { doorNeeds, FOUNDING_NEEDS, ROLE_IDS, ROLES, rolesAt } from './ladder.js';
import { isMet, missing, money, progressOf, type Need } from './needs.js';
import { afterShift, changed, reputationFor, reputationIn } from './reputation.js';
import { learned, levelOf, NO_SKILL, pointsFor, skillChanges } from './skills.js';
import { newCareer, withMoney } from './state.js';
import { createWorld } from './world.js';

const world = createWorld(CITY);
const start = newCareer(1);

describe('the calendar', () => {
  it('begins on Monday 4 January 2027 and gets the months right', () => {
    expect(whenOf(1, 0)).toBe('Monday 4 January, morning');
    expect(whenOf(2, 2)).toBe('Tuesday 5 January, evening');
    expect(whenOf(2, 3)).toBe('Tuesday 5 January, night');
    expect(dateOf(29)).toBe('Monday 1 February');
    expect(dateOf(57)).toBe('Monday 1 March');
    expect(shortDateOf(2)).toBe('Tue 5');
  });

  it('has weeks of seven days, with food on Sunday and rent on every fourth', () => {
    expect([1, 7, 8, 14].map(weekOf)).toEqual([1, 1, 2, 2]);
    expect([1, 7, 8].map(nextFoodDay)).toEqual([7, 7, 14]);
    expect([1, 28, 29].map(nextRentDay)).toEqual([28, 28, 56]);
    expect(dateOf(nextRentDay(1))).toBe('Sunday 31 January');
    expect(weekdayOf(nextRentDay(30))).toBe('Sunday');
  });
});

describe('luck', () => {
  it('is the same for the same name and spread over others', () => {
    expect(roll(7, 'a', 1)).toBe(roll(7, 'a', 1));
    const rolls = Array.from({ length: 1000 }, (_, i) => roll(7, 'a', i));
    expect(rolls.every((value) => value >= 0 && value < 1)).toBe(true);
    const mean = rolls.reduce((sum, value) => sum + value, 0) / rolls.length;
    expect(mean).toBeGreaterThan(0.45);
    expect(mean).toBeLessThan(0.55);
  });

  it('shuffles without losing anything and picks nothing from nothing', () => {
    expect([...shuffled([1, 2, 3, 4], 3, 'x')].sort()).toEqual([1, 2, 3, 4]);
    expect(pick([], 3, 'x')).toBeUndefined();
  });
});

describe('money', () => {
  it('takes food at the end of a week, and the rent with it at the end of a month', () => {
    const purse = { dollars: 1270, owed: 0, bed: 'room' } as const;
    expect(settleWeek(purse, false)).toMatchObject({
      rent: 0,
      living: 150,
      paid: 150,
      short: 0,
      dollars: 1120,
      owed: 0,
      bed: 'room',
    });
    expect(settleWeek(purse, true)).toMatchObject({
      rent: 1000,
      living: 150,
      paid: 1150,
      short: 0,
      dollars: 120,
      owed: 0,
      bed: 'room',
      isPutOut: false,
    });
  });

  it('writes down what is missing and puts whoever is short of the rent out onto the couch', () => {
    for (const bed of ['bay', 'room', 'bunk', 'couch'] as const) {
      const rent = BED_FACTS[bed].rentDollars;
      expect(settleWeek({ dollars: rent - 1, owed: 0, bed }, true)).toMatchObject({
        dollars: 0,
        owed: 151,
        short: 151,
        bed: 'couch',
        isPutOut: true,
      });
    }
  });

  it('puts nobody out for food, neither between the rents nor when there is just enough for one', () => {
    expect(settleWeek({ dollars: 100, owed: 0, bed: 'room' }, false)).toMatchObject({
      owed: 50,
      bed: 'room',
      isPutOut: false,
    });
    expect(settleWeek({ dollars: 1000, owed: 0, bed: 'room' }, true)).toMatchObject({
      owed: 150,
      bed: 'room',
      isPutOut: false,
    });
  });

  it('takes a quarter of every pay while something is owed, and no more than is owed', () => {
    expect(takePay({ dollars: 0, owed: 200, bed: 'bunk' }, 100)).toMatchObject({
      dollars: 75,
      owed: 175,
      toDebt: 25,
    });
    expect(takePay({ dollars: 0, owed: 5, bed: 'bunk' }, 100)).toMatchObject({
      dollars: 95,
      owed: 0,
    });
  });

  it('never pays back more than there is, or more than is owed', () => {
    expect(payDebt({ dollars: 30, owed: 200, bed: 'bunk' }, 50).paid).toBe(30);
    expect(payDebt({ dollars: 300, owed: 20, bed: 'bunk' }, 50).paid).toBe(20);
  });

  it('has a way back up from every bed but the best', () => {
    for (const bed of BEDS.slice(1)) {
      const better = betterBed(bed);
      expect(better && BED_FACTS[better].rentDollars).toBeGreaterThan(BED_FACTS[bed].rentDollars);
      expect(moveUpDollars(bed)).toBeGreaterThan(0);
    }
    expect(betterBed('bay')).toBeNull();
  });

  it('leaves a bed that three bad shifts a week can pay for', () => {
    expect(3 * payFor(ROLES.errands.payDollars, 0.6, true)).toBeGreaterThan(0);
    const aWeek = BED_FACTS.couch.rentDollars / 4 + LIVING_DOLLARS;
    expect(aWeek).toBeLessThan(4 * payFor(ROLES.errands.payDollars, 0.5, true));
  });

  it('pays more for better, all of it for perfect, and little for walking out', () => {
    expect(payFor(90, 1, true)).toBe(90);
    expect(payFor(90, 0.5, true)).toBeGreaterThan(payFor(90, 0.2, true));
    expect(payFor(90, 0, true)).toBeGreaterThan(0);
    expect(payFor(90, 0.5, false)).toBeLessThan(payFor(90, 0, true));
  });

  it('never goes below nothing', () => {
    expect(withMoney(start, -10_000, 'A boat').dollars).toBe(0);
    expect(start.dollars).toBe(STARTING_CASH);
  });

  it('is written the way people write it', () => {
    expect([90, 3000, 1234567, -350].map(money)).toEqual(['$90', '$3,000', '$1,234,567', '-$350']);
  });
});

describe('skill and trust', () => {
  it('goes up by points and says so by levels', () => {
    expect(levelOf(0)).toBe(1);
    const before = learned(NO_SKILL, 'builder', 7);
    const after = learned(before, 'builder', 1);
    expect(skillChanges(NO_SKILL, before)).toEqual([]);
    expect(skillChanges(before, after)).toEqual(['Builder 1 → 2']);
  });

  it('teaches a little even when it went badly, and nothing when walked out of', () => {
    expect([pointsFor(0.9, true), pointsFor(0.7, true), pointsFor(0.1, true)]).toEqual([3, 2, 1]);
    expect(pointsFor(0.9, false)).toBe(0);
    expect(reputationFor(0.9, false)).toBeLessThan(reputationFor(0, true));
  });

  it('stays inside its scale', () => {
    expect(changed({ a: 9 }, 'a', 5)['a']).toBe(10);
    expect(changed({ a: -4 }, 'a', -5)['a']).toBe(-5);
  });

  it('has nobody fall out with a real company', () => {
    expect(afterShift({ a: 1 }, 'a', -2, true)['a']).toBe(0);
    expect(afterShift({ a: 1 }, 'a', -2, false)['a']).toBe(-1);
    expect(reputationIn({ a: 4, b: -3 })).toBe(4);
  });
});

describe('the ladder', () => {
  it('pays what the design says', () => {
    expect(ROLE_IDS.map((id) => ROLES[id].payDollars)).toEqual([90, 130, 130, 190, 320, 500]);
  });

  it('has somebody hiring for every job', () => {
    for (const id of ROLE_IDS) {
      expect(world.companies.some((company) => rolesAt(company).includes(id))).toBe(true);
    }
  });

  it('opens errands to anybody and nothing else', () => {
    expect(ROLE_IDS.filter((id) => isMet(start, ROLES[id].needs))).toEqual(['errands']);
  });

  it('says in words what is missing, with where the player stands', () => {
    const say = (need: Need): readonly string[] => missing(start, need, world.nameOf);
    expect(say(ROLES.support.needs)).toEqual(['Needs 3 good shifts. You have 0.']);
    expect(say(ROLES.junior.needs)).toEqual([
      'Needs builder 2. You have 1.',
      'Needs an interview. Ask at the desk; it takes part of a day.',
    ]);
    expect(say(ROLES.senior.needs).at(-1)).toMatch(/vouches for you/);
    expect(say(ROLES.lead.needs)).toHaveLength(2);
    expect(say(FOUNDING_NEEDS)).toEqual([
      'Needs a cofounder. You have not met one yet.',
      'Needs $3,000 saved. You have $240.',
    ]);
  });

  it('has words for every kind of need there is', () => {
    const shut: readonly Need[] = [
      { fromDay: 9 },
      { untilDay: 0 },
      { slots: ['evening'] },
      { weekdays: ['Friday'] },
      { dollars: 999 },
      { owes: true },
      { shifts: 1 },
      { goodShifts: 1 },
      { skills: { people: 2 } },
      { reputation: 1 },
      { people: { ines: 1 } },
      { companies: { halfstack: 1 } },
      { hiredAt: 'halfstack' },
      { vouched: true },
      { project: true },
      { flags: ['never'] },
      { after: ['never'] },
      { founded: true },
      { untilShifts: -1 },
      { employed: true },
      { stage: 'over' },
      { ending: 'acquired' },
      { renting: true },
    ];
    for (const need of shut) {
      const words = missing(start, need, world.nameOf);
      expect(words, JSON.stringify(need)).toHaveLength(1);
      expect(words[0]).toMatch(/^[A-Z].*\.$/);
    }
    const owing = { ...start, owed: 40, flags: ['x'] };
    expect(missing(owing, { owes: false }, world.nameOf)).toEqual([
      'Needs a clean slate. You owe $40.',
    ]);
    expect(isMet(owing, { without: ['x'] })).toBe(false);
  });

  it('shuts places as well as pay', () => {
    const tower = CITY.companies.find(({ id }) => id === 'tenor-grid');
    const landmark = CITY.companies.find(({ id }) => id === 'example-tower');
    if (!tower || !landmark) throw new Error('The city is missing its towers.');
    expect(doorOf(start, tower, world.nameOf)).toEqual({
      open: false,
      missing: ['Needs 3 good shifts. You have 0.'],
    });
    const known = { ...start, good: 3 };
    expect(doorOf(known, tower, world.nameOf).open).toBe(true);
    expect(doorOf(known, landmark, world.nameOf).open).toBe(false);
    expect(isMet({ ...known, companies: { halfstack: 4 } }, doorNeeds(landmark))).toBe(true);
    // Whoever works there has a key.
    expect(doorOf({ ...start, jobs: { 'tenor-grid': 'support' } }, tower, world.nameOf).open).toBe(
      true,
    );
  });
});

describe('progressOf', () => {
  it('reads how far along a lock is from what the lock says', () => {
    const nameOf = (id: string): string => id;
    expect(progressOf(missing(start, { goodShifts: 3 }, nameOf))).toEqual({ has: 0, of: 3 });
    expect(progressOf(missing(start, { dollars: 3000 }, nameOf))).toEqual({ has: 240, of: 3000 });
    expect(progressOf(missing(start, { skills: { people: 3 } }, nameOf))).toEqual({
      has: 1,
      of: 3,
    });
    expect(progressOf(missing(start, { people: { mara: 2 } }, nameOf))).toEqual({ has: 0, of: 2 });
    expect(progressOf(missing(start, { employed: true }, nameOf))).toBeNull();
    expect(progressOf([])).toBeNull();
  });
});
