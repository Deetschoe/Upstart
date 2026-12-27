/**
 * Three people play sixty days, a few hundred times each, through the same buttons a player has.
 *
 * It exists so that the numbers in `ladder.ts` and `economy.ts` can be changed without guessing.
 * A player here sees only what the director says: pages, phone, doors, people and the shift on
 * the desk. How well they work is made up, and named by its seed like everything else.
 */

import type {
  CareerDirector,
  CareerPage,
  CareerPerson,
  PhoneAction,
  PhoneRow,
} from '@grandfun/engine';
import type { CompanyCatalogue } from '@grandfun/shared';

import type { Business, FocusId } from './business.js';
import { DAY_SPENT } from './calendar.js';
import { createCareer, type Career } from './career.js';
import { pick, roll } from './chance.js';

export interface Habits {
  readonly name: 'careful' | 'average' | 'careless';
  /** The middle of their scores, and how far either side they fall. */
  readonly score: number;
  readonly spread: number;
  /** How often a shift is walked out of. */
  readonly leaves: number;
  /** How often a part of the day goes by with nothing done. */
  readonly idles: number;
  /** Shifts in a day before they have had enough. */
  readonly shiftsADay: number;
  /** Does something about it when there is no work. */
  readonly practises: boolean;
  /** How often a morning or an afternoon begins with asking around. */
  readonly asks: number;
}

export const PLAYERS: readonly Habits[] = Object.freeze([
  {
    name: 'careful',
    score: 0.86,
    spread: 0.14,
    leaves: 0,
    idles: 0.1,
    shiftsADay: 2,
    practises: true,
    asks: 1,
  },
  {
    name: 'average',
    score: 0.68,
    spread: 0.24,
    leaves: 0.02,
    idles: 0.25,
    shiftsADay: 2,
    practises: false,
    asks: 0.5,
  },
  {
    name: 'careless',
    score: 0.42,
    spread: 0.3,
    leaves: 0.15,
    idles: 0.45,
    shiftsADay: 1,
    practises: false,
    asks: 0.2,
  },
]);

/** Two things for a week, from somebody who looks at the numbers first. */
export function sensiblePlan({
  morale,
  heard,
  product,
  cash,
}: Pick<Business, 'morale' | 'heard' | 'product' | 'cash'>): readonly [FocusId, FocusId] {
  const useful = heard >= 2 ? 'build' : 'talk';
  if (morale < 20) return ['rest', useful];
  if (product < 20) return ['talk', 'build'];
  if (cash < 700) return ['sell', useful];
  if (product < 45) return [useful, 'sell'];
  return ['sell', morale < 45 ? 'rest' : useful];
}

export interface Played60 {
  readonly dollars: number;
  readonly owed: number;
  readonly shifts: number;
  /** The first day the phone would have let them start a company, or `null`. */
  readonly couldFoundOn: number | null;
  /** Weeks that rent and food were not covered. */
  readonly missedWeeks: number;
  readonly mostOwed: number;
  /** Times that something was owed and then nothing was. */
  readonly recovered: number;
  /** The first day of each job, by its title. */
  readonly firstDay: Readonly<Record<string, number>>;
  /** What was in the bank each morning. */
  readonly mornings: readonly number[];
  /** The company on the phone at the end, in one line: what became of it. `null` without one. */
  readonly company: string | null;
  /** The day somebody was given a visitor badge, or `null`. */
  readonly badgeOn: number | null;
}

/** Nobody presses more than this for one part of a day. Running into it means a loop. */
const MOST_PRESSES = 60;

export function playCareer(
  catalogue: CompanyCatalogue,
  habits: Habits,
  seed: number,
  days = 60,
  /** Starts a company as soon as the phone allows it, and answers everybody from then on. */
  founds = false,
): Played60 {
  const career = createCareer({ storage: null, catalogue, seed });
  const luck = (...what: readonly (string | number)[]): number =>
    roll(seed, 'player', habits.name, ...what);
  const firstDay: Record<string, number> = {};
  const mornings: number[] = [];
  let couldFoundOn: number | null = null;
  let badgeOn: number | null = null;
  let [shifts, missedWeeks, mostOwed, recovered, owedBefore] = [0, 0, 0, 0, 0];

  for (let day = 1; day <= days; day += 1) {
    readAll(career);
    mornings.push(career.dollars);
    payWhatThereIs(career);
    let worked = 0;
    for (let slot = 0; slot < DAY_SPENT; slot += 1) {
      if (luck('idle', day, slot) < habits.idles && day > 1) continue;
      // Nobody goes looking for work in the evening.
      if (slot < 2 && (day < 4 || luck('ask', day, slot) < habits.asks)) askAbout(career, luck);
      const { role } = career.summary();
      firstDay[role] ??= day;
      if (worked < habits.shiftsADay && work(career, habits, luck, shifts)) {
        shifts += 1;
        worked += 1;
      } else if (habits.practises) {
        press(career, ({ id }) => id === 'practise');
      }
      readAll(career);
    }
    if (couldFoundOn === null && isFree(career, 'found')) couldFoundOn = day;
    if (founds) {
      if (press(career, ({ id }) => id === 'found')) readAll(career);
      putHoursIn(career);
      if (answerEverybody(career)) badgeOn ??= day;
    }
    career.sleep();
    const { owed } = career.summary();
    if (day % 7 === 0 && owed > owedBefore) missedWeeks += 1;
    if (owedBefore > 0 && owed === 0) recovered += 1;
    mostOwed = Math.max(mostOwed, owed);
    owedBefore = owed;
    readAll(career);
  }
  const { dollars, owed } = career.summary();
  return {
    dollars,
    owed,
    shifts,
    couldFoundOn,
    missedWeeks,
    mostOwed,
    recovered,
    firstDay,
    mornings,
    company: career.phone().find(({ app }) => app === 'company')?.summary ?? null,
    badgeOn,
  };
}

type Luck = (...what: readonly (string | number)[]) => number;

/** Pages first: nothing else can be done while one is open. */
function readAll(career: Career): void {
  for (let i = 0; i < MOST_PRESSES; i += 1) {
    const page = career.page();
    if (!page) return;
    const choice = planned(career, page) ?? page.choices.find(({ blocked }) => blocked === null);
    if (!choice) throw new Error(`Nobody can leave the page ${page.id}.`);
    career.act(choice.id);
  }
  throw new Error('The pages do not end.');
}

/** What a week goes into is worth a thought. The first button would be the same one each week. */
function planned(career: Career, page: CareerPage): PhoneAction | undefined {
  if (!page.id.startsWith('company-week-')) return undefined;
  const number = (row: string, from: 'meta' | 'text'): number => {
    const words = rowsOf(career, 'company').find(({ id }) => id === `company-${row}`)?.[from];
    return Number(/\d+/.exec((words ?? '').replaceAll(',', ''))?.[0] ?? 0);
  };
  const plan = sensiblePlan({
    cash: number('cash', 'meta'),
    product: number('product', 'meta'),
    morale: number('people', 'meta'),
    // All a player can see of it is whether there is a list on the wall.
    heard: page.lines.some((line) => line.includes('list on the wall')) ? 2 : 0,
  });
  const free = page.choices.filter(({ blocked }) => blocked === null);
  for (const focus of [...plan, 'talk', 'rest']) {
    const choice = free.find(({ id }) => id === `company-plan:${focus}`);
    if (choice) return choice;
  }
  return undefined;
}

function putHoursIn(career: Career): void {
  for (let i = 0; i < DAY_SPENT; i += 1) {
    const action = rowsOf(career, 'company')
      .flatMap(({ actions }) => actions)
      .find(({ id, blocked }) => id === 'company-hour' && blocked === null);
    if (!action) return;
    career.act(action.id);
    readAll(career);
  }
}

/** The messages that want an answer, and whoever stands outside. `true` after the last scene. */
function answerEverybody(career: Career): boolean {
  let last = false;
  for (let i = 0; i < MOST_PRESSES; i += 1) {
    const action = rowsOf(career, 'messages')
      .flatMap(({ actions }) => actions)
      .find(({ blocked }) => blocked === null);
    const [person] = career.outdoors();
    if (action) career.act(action.id);
    else if (person) {
      last ||= person.talkId.startsWith('scene:hana-');
      const { revision } = career;
      // Later in the day they are still there, and there is no time left for them.
      career.heard(person.talkId, person.replies.length > 0 ? person.replies.length - 1 : null);
      if (career.revision === revision) return last;
    } else return last;
    readAll(career);
  }
  throw new Error('They do not stop writing.');
}

const rowsOf = (career: Career, app: string): readonly PhoneRow[] =>
  career.phone().find((page) => page.app === app)?.rows ?? [];

function press(career: Career, which: (row: PhoneRow) => boolean): boolean {
  for (const app of ['jobs', 'bank']) {
    const action = rowsOf(career, app)
      .find(which)
      ?.actions.find(({ blocked }) => blocked === null);
    if (!action) continue;
    career.act(action.id);
    return true;
  }
  return false;
}

function isFree(career: Career, rowId: string): boolean {
  return rowsOf(career, 'jobs').some(
    ({ id, actions }) => id === rowId && actions.some(({ blocked }) => blocked === null),
  );
}

/** Debts first, then the room, as far as there is a week's money left afterwards. */
function payWhatThereIs(career: Career): void {
  const { dollars, owed } = career.summary();
  if (owed > 0) {
    if (dollars >= owed + 100) career.act('pay-all');
  } else if (dollars > 900) {
    const bed = rowsOf(career, 'bank').find(({ id }) => id === 'bank-bed');
    // The bay window is a luxury. These three are saving, or ought to be.
    if (bed && !bed.title.includes('bay')) career.act('move-up');
  }
}

/** Goes where the card or the phone points and says yes to whatever is offered there. */
function askAbout(career: Career, luck: Luck): void {
  const target = career.card()?.target;
  const places = [target, ...rowsOf(career, 'jobs').map((row) => row.target)];
  const ids = new Set(places.flatMap((one) => (one?.kind === 'company' ? [one.companyId] : [])));
  for (const id of ids) {
    if (!career.door(id).open) continue;
    career.visited(id);
    for (let i = 0; i < MOST_PRESSES; i += 1) {
      const person = career.office(id).people.find((one) => one.replies.length > 0);
      if (!person) break;
      const { revision } = career;
      career.heard(person.talkId, answerOf(career, person, luck));
      if (career.revision === revision) break;
      readAll(career);
    }
  }
}

/** Questions get an answer either way. Anything else gets the first, which is always yes. */
function answerOf(career: CareerDirector, person: CareerPerson, luck: Luck): number {
  return person.talkId.startsWith('ask:')
    ? (pick(
        person.replies.map((_, index) => index),
        Math.floor(luck(career.revision) * 1000),
      ) ?? 0)
    : 0;
}

function work(career: Career, habits: Habits, luck: Luck, done: number): boolean {
  const jobs = rowsOf(career, 'jobs').flatMap(({ id, target }) => {
    if (!id.startsWith('job-')) return [];
    const job = target?.kind === 'company' ? career.office(target.companyId).work : null;
    return job ? [job] : [];
  });
  // The best paid, and among equals whatever they feel like today.
  const [best] = jobs
    .map((job) => ({ job, at: job.payDollars + luck('likes', done, job.companyId) }))
    .sort((a, b) => b.at - a.at)
    .map(({ job }) => job);
  if (!best) return false;
  const finished = luck('leaves', done) >= habits.leaves;
  const score = Math.min(1, habits.score + (luck('score', done) * 2 - 1) * habits.spread);
  career.begin(best.shiftId);
  career.finish({ shiftId: best.shiftId, finished, score: finished ? score : 0, detail: 'played' });
  return true;
}

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)] ?? 0;
}
