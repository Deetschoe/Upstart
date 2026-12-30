/**
 * The founder stage: what a career turns into once there is a company of one's own.
 *
 * The rest of the rules know this stage only through {@link FounderStage}. Its state is
 * `founded` in the save: a day, a name, and `facts`, a flat record that `business.ts` gives
 * meaning to. A new fact needs no new version of the save, only a reading there that can do
 * without it.
 *
 * First it is asked what the company does, with whom and where. Then, each week, which two things
 * the week goes into. The week happens on Sunday night, after rent.
 */

import type {
  ActionLook,
  CareerPage,
  PageFact,
  PhoneAction,
  PhonePage,
  PhoneRow,
  PhoneRowLook,
} from '@upstart/engine';

import {
  canStaySmall,
  COLIN_DOLLARS,
  FOCUS_IDS,
  focusBlocked,
  HIRING_DOLLARS,
  MATE_IDS,
  MOST_HOURS,
  offerDollars,
  playWeek,
  PROBLEM_IDS,
  PROBLEMS,
  RAISE_DOLLARS,
  RAISE_PRODUCT,
  readBusiness,
  SELLABLE,
  SPACE_IDS,
  SPACES,
  WAGE_DOLLARS,
  weekCosts,
  weekIncome,
  weeksLeft,
  LAST_WEEK,
  writeBusiness,
  type Around,
  type Business,
  type Ending,
  type FocusId,
  type MateId,
  type ProblemId,
  type SpaceId,
  type Week,
} from './business.js';
import { dateOf, DAY_SPENT, slotOf } from './calendar.js';
import { pick, roll } from './chance.js';
import {
  COLIN_CAME,
  GAVE_EVENINGS,
  GAVE_PAY,
  GAVE_SPACE,
  HEARD,
  KEPT_THURSDAY,
  SAID_NOTHING,
  TOOK_CARD,
  WENT_WITH_GUS,
} from './flags.js';
import { FOUNDING_NEEDS } from './ladder.js';
import { isMet, lockedLook, missing, money } from './needs.js';
import type { Scene } from './scenes.js';
import { learned, levelOf, type Skill } from './skills.js';
import {
  hasFlag,
  spendSlot,
  withMoney,
  withNotice,
  type CareerState,
  type Founded,
} from './state.js';
import type { World } from './world.js';

export interface FounderStage {
  /** Played by the same machine as the rest of the story. Gate them with `founded: true`. */
  readonly scenes: readonly Scene[];
  /** The row under Jobs that leads here, or `null` while there is nothing to say yet. */
  offer(state: CareerState, world: World): PhoneRow | null;
  /** The company's page on the phone, or `null` without a company. */
  page(state: CareerState, world: World): PhonePage | null;
  /** What has to be decided before anything else, or `null`. Asked after notices and scenes. */
  ask(state: CareerState, world: World): CareerPage | null;
  /** An action of any of these. `null` when it is not one of them or cannot be done now. */
  act(state: CareerState, world: World, actionId: string): CareerState | null;
  /** Each night, before the day turns. */
  endDay(state: CareerState, world: World): CareerState;
  /** Each seventh night, after rent. */
  endWeek(state: CareerState, world: World): CareerState;
}

/** Of the savings a company needs, what goes into its own account. The rest stays rent. */
export const FOUNDING_CASH = 2000;
/** It is talked about from here on. On the first morning there are other things to worry about. */
const TALKED_ABOUT_FROM_GOOD_SHIFTS = 6;
/** What the house has to think of somebody before it lends them the garage. */
const GARAGE_HOME = 2;
const CORNER_REPUTATION = 1;
/** The other half of what somebody pays for the company goes to the cofounder. */
const OWN_HALF = 0.5;
/** What a week of it teaches. */
const WEEK_POINTS = 3;

/** What a company that goes on by itself pays its founder each week. */
const AFTERWARDS_DOLLARS: Readonly<Partial<Record<Ending, number>>> = Object.freeze({
  profitable: 900,
  small: 650,
});

const NAMES: readonly string[] = Object.freeze(['Nine Doors', 'Tuesday Works', 'Paper Canoe']);
const FOUND = 'found:';
const SET = 'company-set:';
const PLAN = 'company-plan:';
const SELL_IT = 'company-offer:yes';
const KEEP_IT = 'company-offer:no';
const STAY_SMALL = 'company-size:small';
const GROW = 'company-size:grow';
const HOUR = 'company-hour';
const REPLAN = 'company-replan';

const HEARD_AS: Readonly<Record<ProblemId, string | null>> = Object.freeze({
  ...HEARD,
  arrow: null,
});
const PROBLEM_WORDS: Readonly<Record<ProblemId, { readonly name: string; readonly say: string }>> =
  Object.freeze({
    doors: { name: 'Doors', say: 'Whether it fits, before it is on the stairs. From Desmond.' },
    promises: { name: 'Promises', say: 'Who said "tomorrow", and to whom. From Colin.' },
    halves: { name: 'Halves', say: 'What it was for, before anybody builds it. From Priya.' },
    call: { name: 'The call', say: 'A person who picks up and says their name. From Gus.' },
    arrow: { name: 'The arrow', say: 'People who need something, people who have it. From Ines.' },
  });
const MATE_WORDS: Readonly<
  Record<MateId, { readonly name: string; readonly say: string; readonly no: string }>
> = Object.freeze({
  ines: { name: 'Ines', say: 'Finds out what people mean.', no: '' },
  priya: {
    name: 'Priya',
    say: 'Builds, after six. She keeps Friday Leftovers until this pays.',
    no: 'She says no. She remembers Thursday, and she would rather say it now.',
  },
  gus: {
    name: 'Gus',
    say: 'Never in a hurry. Can sell a bicycle to a fish, and has.',
    no: 'He says no, thank you. He would only be doing it to be polite.',
  },
});
const SPACE_WORDS: Readonly<Record<SpaceId, { readonly name: string; readonly say: string }>> =
  Object.freeze({
    kitchen: { name: 'The kitchen table', say: 'Free. Soup at seven, on the plans.' },
    garage: { name: "Dolores's garage", say: 'It has a car in it. The car stays.' },
    desk: { name: 'Two desks at Politely Busy', say: 'Quiet. The calendar there says no a lot.' },
    corner: { name: 'The corner at Friday Leftovers', say: 'Good light, and people to ask.' },
  });
const FOCUS_WORDS: Readonly<
  Record<
    FocusId,
    {
      readonly name: string;
      /** What it helps, and what it costs. */
      readonly say: string;
      readonly teaches: Skill | null;
      readonly went: readonly string[];
    }
  >
> = Object.freeze({
  build: {
    name: 'Build',
    say: 'A better product, and tired people.',
    teaches: 'builder',
    went: [
      'You built the part everybody asked for, and one part nobody did.',
      'It works. It worked on Wednesday as well, but nobody knew why.',
      'You took a button away. That took two days.',
    ],
  },
  talk: {
    name: 'Talk to customers',
    say: 'You learn what to build. Meanwhile nobody builds.',
    teaches: 'people',
    went: [
      'You asked one question and then said nothing for an hour. That was the trick.',
      'Somebody drew you their whole week on a napkin. You kept the napkin.',
      'They use it for something else. It is better at that.',
    ],
  },
  sell: {
    name: 'Sell',
    say: 'More customers, if somebody asked them first. More to look after.',
    teaches: 'people',
    went: [
      'Forty calls. You know the hold music of eleven companies.',
      'One of them said yes before you had finished. You finished anyway.',
      'You heard "maybe" in six ways. Two of them were yes.',
    ],
  },
  hire: {
    name: 'Hire',
    say: `One more pair of hands. ${money(HIRING_DOLLARS)} now, ${money(WAGE_DOLLARS)} a week.`,
    teaches: 'operations',
    went: [
      'Somebody new started. They asked where things are. Nobody knew.',
      'The new one has already fixed the door. Nobody had said it was broken.',
    ],
  },
  raise: {
    name: 'Raise money',
    say: `${money(RAISE_DOLLARS)}, for a share and somebody who asks how it is going.`,
    teaches: 'operations',
    went: [
      'Nine meetings, eight nice ones. The ninth paid.',
      'They liked the slide with nothing on it. You had forgotten to finish it.',
    ],
  },
  rest: {
    name: 'Rest',
    say: 'Everybody comes back. Nothing else moves.',
    teaches: null,
    went: [
      'Nobody wrote anything after six. It was very quiet, and then it was nice.',
      'You went to the beach in coats. Nobody said "while we are here".',
    ],
  },
});

function nameIn(actionId: string): string | null {
  return actionId.startsWith(FOUND)
    ? (NAMES.find((name) => name === actionId.slice(FOUND.length)) ?? null)
    : null;
}

export function canFound(state: CareerState): boolean {
  return state.founded === null && isMet(state, FOUNDING_NEEDS);
}

/** What the company feels of the player: a job elsewhere, what was given up, what was learned. */
export function aroundOf(state: CareerState): Around {
  const luck = (which: number): number => roll(state.seed, 'company', state.day, which);
  return {
    fullTime: Object.keys(state.jobs).length === 0,
    colin: hasFlag(state, COLIN_CAME),
    gaveSpace: hasFlag(state, GAVE_SPACE),
    gavePay: hasFlag(state, GAVE_PAY),
    spareDollars: Math.max(0, state.dollars),
    gaveEvenings: hasFlag(state, GAVE_EVENINGS),
    builder: levelOf(state.skills.builder),
    people: levelOf(state.skills.people),
    operations: levelOf(state.skills.operations),
    luck: [luck(0), luck(1)],
  };
}

const withBusiness = (
  state: CareerState,
  founded: Founded,
  business: Partial<Business>,
): CareerState => ({
  ...state,
  founded: { ...founded, facts: writeBusiness({ ...readBusiness(founded), ...business }) },
});

/** Why no part of today can go into the company, or `null`. */
export function hoursBlocked({ founded, slot }: CareerState): string | null {
  if (!founded) return 'There is no company.';
  const { ended, space, hours } = readBusiness(founded);
  if (ended !== null) return 'It does not need you today.';
  if (space === null) return 'First it needs somewhere to be.';
  if (hours >= MOST_HOURS) return 'Enough for one week. The rest is for the others.';
  return slot >= DAY_SPENT ? 'The day is used up. Sleep first.' : null;
}

interface Option {
  readonly fact: 'problem' | 'mate' | 'space';
  readonly id: string;
  readonly label: string;
  readonly blocked: string | null;
}

function setupOptions(state: CareerState, business: Business): readonly Option[] {
  if (business.problem === null) {
    return PROBLEM_IDS.filter((id) => {
      const flag = HEARD_AS[id];
      return flag === null || hasFlag(state, flag);
    }).map((id) => ({
      fact: 'problem',
      id,
      label: `${PROBLEM_WORDS[id].name}. ${PROBLEM_WORDS[id].say} ${money(PROBLEMS[id].priceDollars)} a week each.`,
      blocked: null,
    }));
  }
  if (business.mate === null) {
    const askedOnThursday = [WENT_WITH_GUS, KEPT_THURSDAY, SAID_NOTHING].some((flag) =>
      hasFlag(state, flag),
    );
    const saysYes: Readonly<Record<MateId, boolean>> = {
      ines: true,
      priya: hasFlag(state, KEPT_THURSDAY),
      gus: hasFlag(state, WENT_WITH_GUS),
    };
    // Before that day there is nobody else who knows the player well enough to be asked.
    return MATE_IDS.filter((id) => id === 'ines' || askedOnThursday).map((id) => ({
      fact: 'mate',
      id,
      label: `${MATE_WORDS[id].name}. ${MATE_WORDS[id].say}`,
      blocked: saysYes[id] ? null : MATE_WORDS[id].no,
    }));
  }
  if (business.space === null) {
    const no: Readonly<Record<SpaceId, string | null>> = {
      kitchen: null,
      garage:
        state.home < GARAGE_HOME
          ? 'Dolores says: ask again after a few Sundays without a debt.'
          : null,
      desk: null,
      corner:
        (state.companies['halfstack'] ?? 0) < CORNER_REPUTATION
          ? 'Friday Leftovers does not know you well enough for a corner.'
          : null,
    };
    return SPACE_IDS.map((id) => {
      const { rentDollars } = SPACES[id];
      const rent = rentDollars > 0 ? ` ${money(rentDollars)} a week.` : '';
      return {
        fact: 'space',
        id,
        label: `${SPACE_WORDS[id].name}. ${SPACE_WORDS[id].say}${rent}`,
        blocked: no[id],
      };
    });
  }
  return [];
}

const SETUP_PAGES = Object.freeze({
  problem: {
    title: 'What does it do?',
    lines: ['The box on the form is small. Only things somebody told you about fit in it.'],
  },
  mate: {
    title: 'With whom?',
    lines: [
      'You asked properly: little money, long weeks, and "no" is a fine answer.',
      'Some of them took you at your word.',
    ],
  },
  space: {
    title: 'Where?',
    lines: ['Two people, two laptops and a box of pens. It has to go somewhere.'],
  },
});

const countOf = (customers: number): string =>
  customers === 1 ? 'one customer' : `${customers === 0 ? 'no' : customers} customers`;

/** The last weeks are said out loud: a company that never pays for itself does not go on for good. */
const LAST_CALL_WEEKS = 4;

function lastCall({ steady, weeks }: Business): string | null {
  const left = LAST_WEEK - weeks;
  if (steady > 0 || left > LAST_CALL_WEEKS || left < 1) return null;
  return left === 1
    ? 'This is the last week you both agreed on. It has to pay for itself.'
    : `You both agreed: if it does not pay for itself within ${left} weeks, that is that.`;
}

function runwayOf(business: Business, around: Around): string {
  const call = lastCall(business);
  if (call !== null) return call;
  const left = weeksLeft(business, around);
  if (left === null) return 'It pays for itself just now.';
  if (left === 0) return 'As things are, there is no money for the end of the week.';
  return left === 1 ? 'As things are, that is one week.' : `As things are, that is ${left} weeks.`;
}

/** What each of them moves, as `playWeek` does it. The pictures are the ones of the facts above. */
const FOCUS_LOOKS: Readonly<Record<FocusId, ActionLook>> = Object.freeze({
  build: {
    icon: 'laptop',
    short: 'Build',
    marks: [
      { icon: 'laptop', way: 'up' },
      { icon: 'heart', way: 'down' },
    ],
  },
  talk: {
    icon: 'message',
    short: 'Talk to customers',
    marks: [
      { icon: 'message', way: 'up' },
      { icon: 'heart', way: 'down' },
    ],
  },
  sell: {
    icon: 'phone',
    short: 'Sell',
    marks: [
      { icon: 'person', way: 'up' },
      { icon: 'heart', way: 'down' },
    ],
  },
  hire: {
    icon: 'work',
    short: 'Hire',
    marks: [{ icon: 'coin', text: `${money(HIRING_DOLLARS)} + ${money(WAGE_DOLLARS)}/week` }],
  },
  raise: {
    icon: 'bank',
    short: 'Raise money',
    marks: [
      { icon: 'coin', text: `${money(RAISE_DOLLARS)} for a share` },
      { icon: 'heart', way: 'down' },
    ],
  },
  rest: { icon: 'bed', short: 'Rest', marks: [{ icon: 'heart', way: 'up' }] },
});

/** A blocked one shows what is missing instead, where that is a number. */
function focusLook(business: Business, id: FocusId): ActionLook {
  const look = FOCUS_LOOKS[id];
  const needs: Readonly<Partial<Record<FocusId, number>>> = {
    sell: SELLABLE,
    raise: RAISE_PRODUCT,
  };
  const needed = needs[id];
  if (needed === undefined || business.product >= needed) return look;
  return { ...look, marks: [{ icon: 'laptop', text: `${business.product}/${needed}` }] };
}

/** As much as anybody can remember of what customers said. */
const MOST_HEARD = 10;

function planFacts(business: Business, around: Around): readonly PageFact[] {
  const { cash, product, customers, morale, heard } = business;
  const left = weeksLeft(business, around);
  const weeks = left === null ? 'pays its way' : `${left} ${left === 1 ? 'week' : 'weeks'}`;
  return [
    { icon: 'coin', says: `${money(cash)} in the account.`, text: money(cash) },
    { icon: 'clock', says: runwayOf(business, around), text: weeks },
    { icon: 'person', says: `${countOf(customers)}.`, text: String(customers) },
    {
      icon: 'laptop',
      says: `Product ${product} of 100.`,
      bar: { has: product, of: 100 },
    },
    {
      icon: 'message',
      says:
        heard < 1
          ? 'Nobody has told you lately what to build.'
          : 'There is a list on the wall of what people asked for.',
      bar: { has: heard, of: MOST_HEARD },
    },
    { icon: 'heart', says: `Morale ${morale}.`, bar: { has: morale, of: 100 } },
  ];
}

/** A reason without a number has no picture, so that one is still written out. */
function planned(business: Business, id: FocusId): Pick<PhoneAction, 'blocked' | 'look'> {
  const blocked = focusBlocked(business, id);
  const look = focusLook(business, id);
  return blocked !== null && look === FOCUS_LOOKS[id] ? { blocked } : { blocked, look };
}

function planPage(founded: Founded, business: Business, around: Around): CareerPage {
  const { first, weeks } = business;
  const call = lastCall(business);
  const choices: PhoneAction[] = FOCUS_IDS.filter((id) => id !== first).map((id) => ({
    id: `${PLAN}${id}`,
    label: `${FOCUS_WORDS[id].name}. ${FOCUS_WORDS[id].say}`,
    ...planned(business, id),
  }));
  if (first !== null) choices.push({ id: REPLAN, label: 'Go back', blocked: null });
  return {
    id: `company-week-${weeks + 1}-${first === null ? 1 : 2}`,
    title: `${founded.name}, week ${weeks + 1}`,
    facts: planFacts(business, around),
    lines: [
      ...(call === null ? [] : [call]),
      first === null ? 'Pick two for this week.' : `${FOCUS_LOOKS[first].short}, and one more.`,
    ],
    choices,
  };
}

function decisionPage(state: CareerState, founded: Founded, business: Business): CareerPage | null {
  if (business.offer === 'open') {
    const whole = offerDollars(business, hasFlag(state, TOOK_CARD));
    return {
      id: 'company-offer',
      title: 'A letter from Tenor Grid',
      lines: [
        `They would like to buy ${founded.name} for ${money(whole)}. Half of that is yours.`,
        'They write that nothing will change. They have written it twice.',
      ],
      choices: [
        { id: SELL_IT, label: 'Sell it.', blocked: null },
        { id: KEEP_IT, label: 'It is not for sale.', blocked: null },
      ],
    };
  }
  if (canStaySmall(business) && !business.growing) {
    return {
      id: 'company-size',
      title: 'Is this enough?',
      lines: [
        `${founded.name} has paid for itself for ${business.steady} weeks. It belongs to the two of you.`,
        'It could stay like this. It could also be bigger. It could not do both.',
      ],
      choices: [
        { id: STAY_SMALL, label: 'This is the right size.', blocked: null },
        { id: GROW, label: 'Bigger. Let us see.', blocked: null },
      ],
    };
  }
  return null;
}

const ENDINGS: Readonly<Record<Ending, (name: string) => readonly string[]>> = Object.freeze({
  profitable: (name: string) => [
    `${name} makes more than it spends. You checked, and then somebody else checked.`,
    'It does not need you every evening. On the first free one you stood around in the kitchen.',
  ],
  acquired: (name: string) => [
    `${name} is a floor at Tenor Grid now. The sign came along. It hangs next to the lift.`,
    'You handed over the keys. There were only two, and one was for a bicycle.',
  ],
  small: (name: string) => [
    `${name} stays the size it is. You wrote that on the form, where it says "Goals".`,
    'It closes at six. Everybody who works there can sit at one table, and does.',
  ],
  shut: (name: string) => [
    `${name} is closed. You wrote to every customer yourself. Most of them wrote back.`,
    'You know how to do things now that you did not know in January, and who to call.',
  ],
});

function ended(state: CareerState, ending: Ending, before: readonly string[] = []): CareerState {
  const { founded } = state;
  if (!founded) return state;
  return withNotice(withBusiness(state, founded, { ended: ending, offer: 'none' }), {
    title: founded.name,
    lines: [...before, ...ENDINGS[ending](founded.name)],
  });
}

function weekLines(state: CareerState, before: Business, week: Week): readonly string[] {
  const { business, won, lost, income, costs } = week;
  const went = [before.first, before.second].flatMap((focus) =>
    focus ? [pick(FOCUS_WORDS[focus].went, state.seed, 'went', focus, business.weeks) ?? ''] : [],
  );
  const moved = [won > 0 ? `${won} new` : null, lost > 0 ? `${lost} gone` : null].filter(
    (part) => part !== null,
  );
  return [
    ...went,
    `Customers: ${business.customers}${moved.length > 0 ? ` (${moved.join(', ')})` : ''}. ${money(income)} came in, ${money(costs.all)} went out.`,
  ];
}

export const FOUNDER: FounderStage = Object.freeze<FounderStage>({
  scenes: [],

  offer(state, world) {
    if (state.founded || (state.good < TALKED_ABOUT_FROM_GOOD_SHIFTS && !canFound(state))) {
      return null;
    }
    const words = missing(state, FOUNDING_NEEDS, world.nameOf);
    const blocked = words.length > 0 ? words.join(' ') : null;
    return {
      id: 'found',
      title: 'Start a company',
      text:
        blocked ??
        `${money(FOUNDING_CASH)} goes into its account. You keep the rest, and your jobs. It needs a name.`,
      meta: null,
      unread: false,
      target: null,
      look: blocked === null ? { icon: 'company' } : lockedLook('Your own company', words),
      actions: NAMES.map((name) => ({ id: `${FOUND}${name}`, label: `Call it ${name}`, blocked })),
    };
  },

  page(state) {
    const { founded } = state;
    if (!founded) return null;
    const business = readBusiness(founded);
    const around = aroundOf(state);
    const { problem, mate, space, ended: ending, first, second } = business;
    const row = (
      id: string,
      title: string,
      text: string,
      meta: string | null,
      look: PhoneRowLook,
      actions: PhoneRow['actions'] = [],
    ): PhoneRow => ({
      id: `company-${id}`,
      title,
      text,
      meta,
      unread: false,
      target: null,
      actions,
      look,
    });
    const running = ending === null && space !== null;
    const costs = weekCosts(business, around);
    const others = [
      mate ? MATE_WORDS[mate].name : 'a cofounder',
      ...(around.colin ? ['Colin'] : []),
      ...(business.hands > 0 ? [business.hands === 1 ? 'one more' : `${business.hands} more`] : []),
    ];
    const rows = [
      row(
        'cash',
        'Account',
        running
          ? `${money(weekIncome(business))} comes in a week, ${money(costs.all)} goes out. ${runwayOf(business, around)}`
          : 'Separate from yours. Keep it that way.',
        money(business.cash),
        { icon: 'coin' },
      ),
    ];
    if (running) {
      const slot = slotOf(state.slot) ?? 'day';
      rows.push(
        row(
          'week',
          'This week',
          first && second
            ? `${FOCUS_WORDS[first].name}, and ${FOCUS_WORDS[second].name.toLowerCase()}.`
            : 'Not decided.',
          null,
          { icon: 'calendar' },
          first ? [{ id: REPLAN, label: 'Change the plan', blocked: null }] : [],
        ),
        row(
          'hours',
          'Your own hours',
          'Whatever the week is for, it goes better with you in the room.',
          `${business.hours} of ${MOST_HOURS}`,
          { icon: 'clock', bar: { has: business.hours, of: MOST_HOURS } },
          [{ id: HOUR, label: `Spend the ${slot} on it`, blocked: hoursBlocked(state) }],
        ),
      );
    }
    if (problem) {
      const { name, say } = PROBLEM_WORDS[problem];
      rows.push(
        row('product', name, say, `${business.product} of 100`, {
          icon: 'laptop',
          bar: { has: business.product, of: 100 },
        }),
      );
      rows.push(
        row(
          'customers',
          'Customers',
          `${money(PROBLEMS[problem].priceDollars)} a week each.`,
          String(business.customers),
          { icon: 'person' },
        ),
      );
    }
    rows.push(
      row(
        'people',
        'People',
        `You, ${others.join(', ')}.${around.colin ? ` Colin works for ${money(COLIN_DOLLARS)} a week.` : ''}`,
        `morale ${business.morale}`,
        { icon: 'heart' },
      ),
    );
    if (space) {
      const at = around.gaveSpace ? 'kitchen' : space;
      rows.push(
        row('space', SPACE_WORDS[at].name, SPACE_WORDS[at].say, money(costs.rent), {
          icon: 'company',
        }),
      );
    }
    return {
      app: 'company',
      title: founded.name,
      summary: ending ? ENDED_WORDS[ending] : `Founded on ${dateOf(founded.day)}`,
      empty: 'Nothing here yet.',
      unread: 0,
      rows,
    };
  },

  ask(state) {
    const { founded } = state;
    if (!founded) return null;
    const business = readBusiness(founded);
    if (business.ended !== null) return null;
    const options = setupOptions(state, business);
    const [option] = options;
    if (option) {
      return {
        id: `company-${option.fact}`,
        ...SETUP_PAGES[option.fact],
        choices: options.map(({ fact, id, label, blocked }) => ({
          id: `${SET}${fact}:${id}`,
          label,
          blocked,
        })),
      };
    }
    if (business.first !== null && business.second !== null) return null;
    return decisionPage(state, founded, business) ?? planPage(founded, business, aroundOf(state));
  },

  act(state, world, actionId) {
    const { founded } = state;
    if (!founded) {
      const name = nameIn(actionId);
      if (name === null || !canFound(state)) return null;
      const paid = withMoney(state, -FOUNDING_CASH, `Into the account of ${name}`);
      return withNotice(
        { ...paid, founded: { day: state.day, name, facts: { cash: FOUNDING_CASH } } },
        {
          title: name,
          lines: [
            `${dateOf(state.day)}. Two people, one form and ${money(FOUNDING_CASH)}.`,
            'The form asks what the company does. The box is quite small.',
          ],
        },
      );
    }
    const business = readBusiness(founded);
    if (business.ended !== null) return null;
    if (actionId === HOUR) {
      if (hoursBlocked(state) !== null) return null;
      return withBusiness(spendSlot(state), founded, { hours: business.hours + 1 });
    }
    if (actionId === REPLAN) {
      return business.first ? withBusiness(state, founded, { first: null, second: null }) : null;
    }
    // Everything else is a button on the page that is open.
    const choice = FOUNDER.ask(state, world)?.choices.find(({ id }) => id === actionId);
    if (!choice || choice.blocked !== null) return null;
    if (actionId.startsWith(SET)) {
      const [fact = '', id = ''] = actionId.slice(SET.length).split(':');
      return { ...state, founded: { ...founded, facts: { ...founded.facts, [fact]: id } } };
    }
    if (actionId.startsWith(PLAN)) {
      const focus = FOCUS_IDS.find((id) => id === actionId.slice(PLAN.length));
      if (!focus) return null;
      return withBusiness(
        state,
        founded,
        business.first === null ? { first: focus } : { second: focus },
      );
    }
    switch (actionId) {
      case SELL_IT: {
        const own = Math.round(offerDollars(business, hasFlag(state, TOOK_CARD)) * OWN_HALF);
        return ended(withMoney(state, own, `Your half of ${founded.name}`), 'acquired', [
          `${money(own)} is in your account. The bank rang to ask if that was right.`,
        ]);
      }
      case KEEP_IT:
        return withBusiness(state, founded, { offer: 'refused' });
      case STAY_SMALL:
        return ended(state, 'small');
      case GROW:
        return withBusiness(state, founded, { growing: true });
      default:
        return null;
    }
  },

  endDay: (state) => state,

  endWeek(state) {
    const { founded } = state;
    if (!founded) return state;
    const before = readBusiness(founded);
    if (before.ended !== null) {
      return withMoney(
        state,
        AFTERWARDS_DOLLARS[before.ended] ?? 0,
        `Your part of ${founded.name}`,
      );
    }
    // Founded a moment ago, and nothing decided yet: the first week has not begun.
    if (before.first === null || before.second === null) return state;
    const week = playWeek(before, aroundOf(state));
    const { business, own } = week;
    let next = withMoney(
      state,
      own,
      own > 0 ? `Pay from ${founded.name}` : `Your pay, into ${founded.name}`,
    );
    for (const focus of [before.first, before.second]) {
      const { teaches } = FOCUS_WORDS[focus];
      if (teaches) next = { ...next, skills: learned(next.skills, teaches, WEEK_POINTS) };
    }
    const lines = weekLines(state, before, week);
    if (business.ended !== null) {
      const why =
        business.ended !== 'shut'
          ? []
          : business.morale <= 1 && business.cash > 0
            ? ['On Friday nobody came in. Nobody had agreed on it.']
            : business.cash > 0
              ? [`${business.weeks} weeks, and the last one did not pay for itself either.`]
              : ['The account said no before you did.'];
      return ended(withBusiness(next, founded, business), business.ended, [
        ...lines.slice(-1),
        ...why,
      ]);
    }
    return withNotice(withBusiness(next, founded, business), {
      title: `${founded.name}, end of week ${business.weeks}`,
      lines: [
        ...lines,
        `${money(business.cash)} in the account. Product ${changeOf(before.product, business.product)}, morale ${changeOf(before.morale, business.morale)}.`,
      ],
    });
  },
});

const ENDED_WORDS: Readonly<Record<Ending, string>> = Object.freeze({
  profitable: 'Makes more than it spends',
  acquired: 'Part of Tenor Grid',
  small: 'The size it is',
  shut: 'Closed',
});

const changeOf = (from: number, to: number): string => (from === to ? `${to}` : `${from} → ${to}`);
