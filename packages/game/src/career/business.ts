/**
 * The numbers of the player's own company, and what a week does to them.
 *
 * Everything here is a rule about numbers. The words around them are in `founder.ts`. The idea
 * behind the numbers: every one of the six things a week can go into helps something and costs
 * something else, and what a company is short of changes from week to week.
 *
 *   - Building without having listened makes a product nobody asked for.
 *   - Selling needs a product, brings in money and tires people out.
 *   - Customers who are not looked after leave, and more of them are more to look after.
 *   - Hiring makes each hour go further and costs the same every week, good or bad.
 *   - Raising is a lot of money once. Afterwards somebody else has a say, and asks how it goes.
 *   - Resting brings people back. The product and the account stand still.
 *
 * It is all kept in `facts`, flat, so an older save without one of them still opens.
 */

import type { Founded } from './state.js';

export const PROBLEM_IDS = Object.freeze(['doors', 'promises', 'halves', 'call', 'arrow'] as const);
export type ProblemId = (typeof PROBLEM_IDS)[number];
export const MATE_IDS = Object.freeze(['ines', 'priya', 'gus'] as const);
export type MateId = (typeof MATE_IDS)[number];
export const SPACE_IDS = Object.freeze(['kitchen', 'garage', 'desk', 'corner'] as const);
export type SpaceId = (typeof SPACE_IDS)[number];
export const FOCUS_IDS = Object.freeze(['build', 'talk', 'sell', 'hire', 'raise', 'rest'] as const);
export type FocusId = (typeof FOCUS_IDS)[number];
export type Ending = 'profitable' | 'acquired' | 'small' | 'shut';
/** `running` from the first planned week to the end, `tight` once money is short in it. */
export type Stage = 'running' | 'tight' | 'over';

interface Traits {
  readonly build: number;
  readonly talk: number;
  readonly sell: number;
}

/** What a customer pays a week, and what comes easily with this problem and what does not. */
export const PROBLEMS: Readonly<
  Record<ProblemId, Traits & { readonly priceDollars: number; readonly leave: number }>
> = Object.freeze({
  // Few people, who pay well and tell nobody.
  doors: { priceDollars: 95, build: 1, talk: 1.15, sell: 0.75, leave: 0.8 },
  // Everybody wants it, and everybody writes in.
  promises: { priceDollars: 52, build: 1.1, talk: 1, sell: 1.35, leave: 1.1 },
  // Hard to make, hard to do without.
  halves: { priceDollars: 105, build: 0.75, talk: 1, sell: 0.85, leave: 0.6 },
  // A person picks up. That person gets tired.
  call: { priceDollars: 60, build: 1.3, talk: 1.3, sell: 1, leave: 0.7 },
  arrow: { priceDollars: 70, build: 1, talk: 0.9, sell: 1, leave: 1 },
});

export const MATES: Readonly<Record<MateId, Traits & { readonly calm: number }>> = Object.freeze({
  ines: { build: 1, talk: 1.4, sell: 1, calm: 1 },
  priya: { build: 1.4, talk: 0.9, sell: 0.85, calm: 0.95 },
  gus: { build: 0.8, talk: 1.15, sell: 1.2, calm: 0.7 },
});

export const SPACES: Readonly<
  Record<SpaceId, { readonly rentDollars: number; readonly morale: number; readonly build: number }>
> = Object.freeze({
  kitchen: { rentDollars: 0, morale: -3, build: 0.9 },
  garage: { rentDollars: 60, morale: 0, build: 0.95 },
  desk: { rentDollars: 140, morale: 1, build: 1 },
  corner: { rentDollars: 280, morale: 2, build: 1.2 },
});

export const TOOLS_DOLLARS = 60;
export const WAGE_DOLLARS = 450;
export const HIRING_DOLLARS = 500;
/** Colin comes for less, and knows it. */
export const COLIN_DOLLARS = 250;
export const OWN_PAY_DOLLARS = 400;
export const PUT_IN_DOLLARS = 150;
export const RAISE_DOLLARS = 5000;
export const MOST_HANDS = 3;
export const MOST_HOURS = 5;
export const MOST_RAISES = 2;
/** Below this there is nothing to show anybody. */
export const SELLABLE = 20;
/** Below this nobody gives money for a share either. */
export const RAISE_PRODUCT = 25;
/** Weeks in a row that a company has to pay for itself before anybody calls it one that does. */
export const STEADY_WEEKS = 4;
/** Fewer than this are friends. */
const SOME_CUSTOMERS = 6;
/** By then it stands or it does not. Nobody is kept in here for good. */
export const LAST_WEEK = 16;
export const HAPPY_MORALE = 50;
/** What has to be left over each week to be called profitable. */
export const PROFIT_DOLLARS = 900;
/** Fewer weeks of money than this, and something has to go. */
const TIGHT_WEEKS = 4;
/** Sooner or later every company gets there. */
const TIGHT_BY_WEEK = 4;

export interface Business {
  readonly problem: ProblemId | null;
  readonly mate: MateId | null;
  readonly space: SpaceId | null;
  readonly cash: number;
  /** `0`-`100`: how much of it there is, and how well it works. */
  readonly product: number;
  readonly customers: number;
  /** `0`-`100`. */
  readonly morale: number;
  /** What customers said that nobody has done anything about yet. */
  readonly heard: number;
  readonly hands: number;
  /** Parts of the player's own days that went into it this week. */
  readonly hours: number;
  /** Rounds of money taken. */
  readonly sold: number;
  /** Finished weeks. */
  readonly weeks: number;
  /** Weeks in a row that paid for themselves. */
  readonly steady: number;
  readonly first: FocusId | null;
  readonly second: FocusId | null;
  readonly tight: boolean;
  /** Decided to go on growing when it could have stayed small. */
  readonly growing: boolean;
  /** An offer to buy it: none yet, on the table, or turned down. */
  readonly offer: 'none' | 'open' | 'refused';
  readonly ended: Ending | null;
}

/** What is so about the player that the company feels. */
export interface Around {
  /** Has no other job. */
  readonly fullTime: boolean;
  readonly colin: boolean;
  readonly gaveSpace: boolean;
  readonly gavePay: boolean;
  /** What the player could put in out of a job's pay, having given up the company's. */
  readonly spareDollars: number;
  readonly gaveEvenings: boolean;
  /** Skill levels. */
  readonly builder: number;
  readonly people: number;
  readonly operations: number;
  /** `0`-`1`, one for each focus of the week. */
  readonly luck: readonly [number, number];
}

type Facts = Founded['facts'];

const within = (value: number, least: number, most: number): number =>
  Math.min(most, Math.max(least, value));
const oneOf = <T extends string>(
  options: readonly T[],
  value: string | number | undefined,
): T | null => options.find((option) => option === value) ?? null;

export const START_MORALE = 70;

export function readBusiness({ facts }: Pick<Founded, 'facts'>): Business {
  const count = (key: string, otherwise = 0): number => {
    const value = facts[key];
    return typeof value === 'number' ? value : otherwise;
  };
  return {
    problem: oneOf(PROBLEM_IDS, facts['problem']),
    mate: oneOf(MATE_IDS, facts['mate']),
    space: oneOf(SPACE_IDS, facts['space']),
    cash: count('cash'),
    product: count('product'),
    customers: count('customers'),
    morale: count('morale', START_MORALE),
    heard: count('heard'),
    hands: count('hands'),
    hours: count('hours'),
    sold: count('sold'),
    weeks: count('weeks'),
    steady: count('steady'),
    first: oneOf(FOCUS_IDS, facts['first']),
    second: oneOf(FOCUS_IDS, facts['second']),
    tight: count('tight') > 0,
    growing: count('growing') > 0,
    offer: oneOf(['none', 'open', 'refused'] as const, facts['offer']) ?? 'none',
    ended: endingOf({ facts }),
  };
}

export function writeBusiness(business: Business): Facts {
  const facts: Record<string, number | string> = {};
  for (const [key, value] of Object.entries(business) as readonly [
    string,
    string | number | boolean | null,
  ][]) {
    // Nothing decided yet is simply not there.
    if (value === null) continue;
    facts[key] = typeof value === 'boolean' ? Number(value) : value;
  }
  return facts;
}

export function endingOf(founded: Pick<Founded, 'facts'> | null): Ending | null {
  return oneOf(['profitable', 'acquired', 'small', 'shut'] as const, founded?.facts['ended']);
}

/** A company is running once it knows what it does, with whom and where. */
export function isAtStage(founded: Founded | null, stage: Stage): boolean {
  if (!founded) return false;
  const { ended, space, tight } = readBusiness(founded);
  if (stage === 'over') return ended !== null;
  return ended === null && space !== null && (stage === 'running' || tight);
}

export function isRenting(founded: Founded | null): boolean {
  const space = founded && readBusiness(founded).space;
  return space !== null && SPACES[space].rentDollars > 0;
}

/** What a scene does to the company. */
export type Nudge = Partial<
  Readonly<Record<'cash' | 'product' | 'customers' | 'morale' | 'heard', number>>
>;

export function nudged(
  founded: Founded,
  by: Nudge,
): { readonly founded: Founded; readonly words: readonly string[] } {
  const before = readBusiness(founded);
  const after = settled({
    ...before,
    cash: before.cash + (by.cash ?? 0),
    product: before.product + (by.product ?? 0),
    customers: before.customers + (by.customers ?? 0),
    morale: before.morale + (by.morale ?? 0),
    heard: before.heard + (by.heard ?? 0),
  });
  const words: string[] = [];
  const won = after.customers - before.customers;
  if (won > 0) words.push(won === 1 ? 'One more customer' : `${won} more customers`);
  if (won < 0) words.push(won === -1 ? 'One customer fewer' : `${-won} customers fewer`);
  if (after.morale > before.morale) words.push('Morale is up');
  if (after.morale < before.morale) words.push('Morale is down');
  if (after.product > before.product) words.push('The product is better');
  if (after.heard > before.heard) words.push('You know more about what people need');
  return { founded: { ...founded, facts: writeBusiness(after) }, words };
}

/** Keeps every number inside its scale. A scene never ends a company: morale stops at one. */
function settled(business: Business): Business {
  return {
    ...business,
    cash: Math.max(0, Math.round(business.cash)),
    product: Math.round(within(business.product, 0, 100)),
    customers: Math.max(0, Math.round(business.customers)),
    morale: Math.round(within(business.morale, 1, 100)),
    heard: Math.round(within(business.heard, 0, 10) * 10) / 10,
  };
}

/** What a week costs, line by line. */
export function weekCosts(business: Business, around: Around) {
  const { space, hands } = business;
  const rent = around.gaveSpace || !space ? 0 : SPACES[space].rentDollars;
  const wages = hands * WAGE_DOLLARS + (around.colin ? COLIN_DOLLARS : 0);
  // Without a job there is only the company's pay to give up. With one, it goes the other way.
  const own = around.fullTime
    ? around.gavePay
      ? 0
      : OWN_PAY_DOLLARS
    : around.gavePay
      ? -Math.min(PUT_IN_DOLLARS, around.spareDollars)
      : 0;
  return { rent, wages, own, all: TOOLS_DOLLARS + rent + wages + own };
}

export const weekIncome = ({ problem, customers }: Business): number =>
  customers * (problem ? PROBLEMS[problem].priceDollars : 0);

/** How many weeks of money are left as things are, or `null` when it pays for itself. */
export function weeksLeft(business: Business, around: Around): number | null {
  const burns = weekCosts(business, around).all - weekIncome(business);
  return burns > 0 ? Math.floor(business.cash / burns) : null;
}

/** Why a week cannot go into this, ready to read, or `null`. */
export function focusBlocked(business: Business, focus: FocusId): string | null {
  if (business.first === focus) return 'That is already the first thing.';
  if (focus === 'sell' && business.product < SELLABLE) {
    return `There is nothing to show yet. The product is at ${business.product} of ${SELLABLE}.`;
  }
  if (focus === 'hire') {
    if (business.hands >= MOST_HANDS) return 'There is no chair left.';
    if (business.cash < HIRING_DOLLARS + WAGE_DOLLARS) {
      return `Needs $${HIRING_DOLLARS + WAGE_DOLLARS} in the account.`;
    }
  }
  if (focus === 'raise') {
    if (business.sold >= MOST_RAISES) return 'There is not enough of it left to sell.';
    if (business.product < RAISE_PRODUCT) {
      return `Nobody pays for an idea. The product is at ${business.product} of ${RAISE_PRODUCT}.`;
    }
  }
  return null;
}

export interface Week {
  readonly business: Business;
  readonly won: number;
  readonly lost: number;
  readonly income: number;
  readonly costs: ReturnType<typeof weekCosts>;
  /** The player's pay, out of the company's account, or below zero into it. */
  readonly own: number;
}

/** One week, from the plan to the account. The plan is used up. */
export function playWeek(before: Business, around: Around): Week {
  const problem = PROBLEMS[before.problem ?? 'arrow'];
  const mate = MATES[before.mate ?? 'ines'];
  const space = SPACES[around.gaveSpace ? 'kitchen' : (before.space ?? 'kitchen')];
  const hands = before.hands + (around.colin ? 1 : 0);
  const power =
    1 +
    0.35 * hands +
    (around.fullTime ? 0.1 : 0) +
    0.05 * Math.min(MOST_HOURS, before.hours) +
    (around.gaveEvenings ? 0.4 : 0);
  const skill = (level: number): number => 1 + 0.06 * (level - 1);
  /** Order at the desk means the same work tires people less. */
  const calm = mate.calm * (1 - 0.04 * (around.operations - 1));

  let { cash, product, customers, morale, heard, sold } = before;
  let hired = before.hands;
  let won = 0;
  for (const [index, focus] of [before.first, before.second].entries()) {
    const luck = 0.8 + 0.4 * (around.luck[index] ?? 0.5);
    switch (focus) {
      case 'build': {
        const asked = Math.min(1, heard / 4);
        product +=
          11 *
          power *
          problem.build *
          mate.build *
          space.build *
          skill(around.builder) *
          (0.35 + 0.65 * asked) *
          luck;
        heard = Math.max(0, heard - 2);
        morale -= 7 * calm;
        break;
      }
      case 'talk':
        heard = Math.min(10, heard + 3.2 * problem.talk * mate.talk * luck);
        // Whoever is asked tends to stay for the answer.
        won += product >= SELLABLE ? 1 : 0;
        cash -= 40;
        morale -= 3 * calm;
        break;
      case 'sell':
        won += Math.round(
          (Math.min(100, product) / 100) *
            // Selling without having asked anybody lately is guessing.
            (0.3 + 0.7 * Math.min(1, heard / 2)) *
            9 *
            (0.6 + 0.4 * power) *
            problem.sell *
            mate.sell *
            skill(around.people) *
            luck,
        );
        morale -= 9 * calm;
        break;
      case 'hire':
        hired += 1;
        cash -= HIRING_DOLLARS;
        morale += 3;
        break;
      case 'raise':
        sold += 1;
        cash += RAISE_DOLLARS;
        morale -= 10;
        break;
      case 'rest':
        morale += around.gaveEvenings ? 14 : 18;
        break;
      case null:
        break;
    }
  }
  // Looking after people: the more there are for each pair of hands, the more it takes.
  const load = customers / (14 * (1 + hands));
  morale -= 9 * Math.max(0, load - 0.5) * calm;
  morale += space.morale - 2 * sold - (around.gaveEvenings ? 1 : 0) - hired;
  // A good product ages faster than a poor one, and what people said is about last month.
  product -= 1.5 + 0.04 * product;
  heard = Math.max(0, heard - 1);
  const good = within(product, 0, 100) / 100;
  const share = (0.04 + 0.2 * (1 - good) * within(0.5 + load / 2, 0.5, 1.5)) * problem.leave;
  const lost = Math.min(customers, Math.round(customers * share));
  customers += won - lost;

  const costs = weekCosts({ ...before, hands: hired }, around);
  const income = weekIncome({ ...before, customers });
  cash += income - costs.all;
  const weeks = before.weeks + 1;
  // What the player puts in from elsewhere is a kindness, not an income.
  const over = income - costs.all + Math.min(0, costs.own);
  const steady = over >= 0 && customers >= SOME_CUSTOMERS ? before.steady + 1 : 0;
  const broke = cash < 0;
  const spent = morale <= 0;
  const next: Business = {
    ...settled({ ...before, cash, product, customers, morale, heard }),
    hands: hired,
    sold,
    weeks,
    steady,
    hours: 0,
    first: null,
    second: null,
    ended: broke || spent ? 'shut' : null,
  };
  // What is not in the account cannot be paid out of it.
  const own = broke && costs.own > 0 ? Math.max(0, costs.own + Math.floor(cash)) : costs.own;
  const left = weeksLeft(next, around);
  const tight = before.tight || (left !== null && left < TIGHT_WEEKS) || weeks >= TIGHT_BY_WEEK;
  return {
    business: verdict({ ...next, tight }, over),
    won,
    lost,
    income,
    costs,
    own,
  };
}

/** Whether that was the week in which it became one thing or the other. */
function verdict(business: Business, over: number): Business {
  if (business.ended) return business;
  const { steady, weeks, growing, hands, sold, morale, offer, product, customers } = business;
  if (steady >= STEADY_WEEKS && over >= PROFIT_DOLLARS && (growing || !canStaySmall(business))) {
    return { ...business, ended: 'profitable' };
  }
  if (weeks >= LAST_WEEK) {
    if (steady === 0) return { ...business, ended: 'shut' };
    return {
      ...business,
      ended: sold === 0 && hands <= 1 && morale >= HAPPY_MORALE ? 'small' : 'profitable',
    };
  }
  return offer === 'none' && product >= 55 && customers >= 12
    ? { ...business, offer: 'open' }
    : business;
}

/** Pays for itself, belongs to the people in it, and they still like each other. */
export function canStaySmall({ steady, sold, hands, morale }: Business): boolean {
  return steady >= STEADY_WEEKS && sold === 0 && hands <= 1 && morale >= HAPPY_MORALE;
}

/** What somebody would pay for it. A part of that belongs to whoever put money in. */
export function offerDollars(business: Business, known: boolean): number {
  const whole = 2500 + weekIncome(business) * 6 + business.product * 50 + (known ? 2500 : 0);
  return Math.round((whole * (1 - 0.3 * business.sold)) / 100) * 100;
}
