/**
 * What has to be true before something may happen: a job, a door, a scene, a company of one's own.
 *
 * There is one way to ask, and it answers in words. A lock is shut exactly when it has something
 * to say, so there is no lock that cannot explain itself.
 */

import type { DaySlot, PhoneRowLook } from '@upstart/engine';

import { isAtStage, isRenting, endingOf, type Ending, type Stage } from './business.js';
import { slotOf, weekdayOf, type Weekday } from './calendar.js';
import { isAtFront } from './cast.js';
import { COFOUNDER, INTERVIEWED, PROJECT, PROJECT_SHIFTS } from './ladder.js';
import { HIGHEST_REPUTATION, reputationIn, standingWith, VOUCHES_AT } from './reputation.js';
import { levelOf, SKILLS, skillName, type Skill } from './skills.js';
import { hasFlag, type CareerState } from './state.js';

export interface Need {
  /** From this day on, counted from one. */
  readonly fromDay?: number;
  readonly untilDay?: number;
  readonly slots?: readonly DaySlot[];
  readonly weekdays?: readonly Weekday[];
  /** At least this much in the bank. */
  readonly dollars?: number;
  /** Has debts, or has none. */
  readonly owes?: boolean;
  readonly shifts?: number;
  /** No more shifts than this: for what is only said to somebody new. */
  readonly untilShifts?: number;
  readonly goodShifts?: number;
  /** Levels, not points. */
  readonly skills?: Readonly<Partial<Record<Skill, number>>>;
  /** Everybody's good opinion, added up. */
  readonly reputation?: number;
  /** What one person or company must think, by its key or id. */
  readonly people?: Readonly<Record<string, number>>;
  readonly companies?: Readonly<Record<string, number>>;
  /** Works, or has worked, here. */
  readonly hiredAt?: string;
  /** Has any job at all. */
  readonly employed?: boolean;
  /** Somebody would put their name to the player. */
  readonly vouched?: boolean;
  readonly project?: boolean;
  readonly flags?: readonly string[];
  readonly without?: readonly string[];
  /** Scenes that must be behind the player. */
  readonly after?: readonly string[];
  readonly founded?: boolean;
  /** How far the player's own company is, and how it ended. */
  readonly stage?: Stage;
  readonly ending?: Ending;
  /** The company pays for the space it is in, or sits in a kitchen. */
  readonly renting?: boolean;
}

/** Turns a person's key or a company's id into what they are called. */
export type NameOf = (id: string) => string;

/** What a flag means to somebody who does not have it. Every flag a lock asks for is here. */
const FLAG_WORDS: Readonly<Record<string, string>> = Object.freeze({
  [INTERVIEWED]: 'Needs an interview. Ask at the desk; it takes part of a day.',
  [COFOUNDER]: 'Needs a cofounder. You have not met one yet.',
  [PROJECT]: 'Needs a finished project.',
});

/** Flags the story sets to say that somebody vouches: `vouch-` and who. */
export const VOUCH = 'vouch-';

const shifts = (count: number): string => (count === 1 ? '1 good shift' : `${count} good shifts`);

/** Everything still missing, ready to read. Empty means open. */
export function missing(state: CareerState, need: Need, nameOf: NameOf): readonly string[] {
  const words: string[] = [];
  const { day } = state;
  if (need.fromDay !== undefined && day < need.fromDay) words.push('Not yet. Give it a few days.');
  if (need.untilDay !== undefined && day > need.untilDay) words.push('That was a while ago.');
  if (need.weekdays && !need.weekdays.includes(weekdayOf(day))) {
    words.push(`Only on ${need.weekdays.join(', ')}.`);
  }
  if (need.slots) {
    const now = slotOf(state.slot);
    if (now === null || !need.slots.includes(now)) {
      words.push(`Only in the ${need.slots.join(' or ')}.`);
    }
  }
  if (need.goodShifts !== undefined && state.good < need.goodShifts) {
    words.push(`Needs ${shifts(need.goodShifts)}. You have ${state.good}.`);
  }
  if (need.shifts !== undefined && state.shifts < need.shifts) {
    words.push(`Needs ${need.shifts} shifts of any kind. You have ${state.shifts}.`);
  }
  if (need.untilShifts !== undefined && state.shifts > need.untilShifts) {
    words.push('That was for somebody new.');
  }
  for (const skill of SKILLS) {
    const wanted = need.skills?.[skill];
    if (wanted === undefined) continue;
    const level = levelOf(state.skills[skill]);
    if (level < wanted) {
      words.push(`Needs ${skillName(skill).toLowerCase()} ${wanted}. You have ${level}.`);
    }
  }
  if (need.reputation !== undefined) {
    const known = reputationIn(state.companies);
    if (known < need.reputation) {
      words.push(`Needs reputation ${need.reputation} around town. You have ${known}.`);
      if (Object.values(state.companies).some((standing) => standing >= HIGHEST_REPUTATION)) {
        words.push(
          `One company counts for ${HIGHEST_REPUTATION} at most. Work somewhere else too.`,
        );
      }
    }
  }
  for (const [standing, wanted] of [
    [state.people, need.people],
    [state.companies, need.companies],
  ] as const) {
    for (const [id, least] of Object.entries(wanted ?? {})) {
      const has = standingWith(standing, id);
      if (has < least) words.push(`${nameOf(id)} has to trust you ${least}. It is ${has} now.`);
    }
  }
  if (need.hiredAt !== undefined && !Object.hasOwn(state.jobs, need.hiredAt)) {
    words.push(`Needs a job at ${nameOf(need.hiredAt)}.`);
  }
  if (need.employed !== undefined && need.employed !== Object.keys(state.jobs).length > 0) {
    words.push(need.employed ? 'Needs a job.' : 'You have a job.');
  }
  if (need.vouched && !isVouchedFor(state)) words.push(vouchWords(state, nameOf));
  if (need.project && !hasProject(state)) {
    words.push(
      `Needs a finished project: ${shifts(PROJECT_SHIFTS)} as a senior builder. ` +
        `You have ${state.goodBy.senior ?? 0}.`,
    );
  }
  for (const flag of need.flags ?? []) {
    if (!hasFlag(state, flag))
      words.push(FLAG_WORDS[flag] ?? 'Something else has to happen first.');
  }
  if ((need.without ?? []).some((flag) => hasFlag(state, flag))) {
    words.push('It went another way.');
  }
  if ((need.after ?? []).some((scene) => state.scenes[scene] === undefined)) {
    words.push('Something else has to happen first.');
  }
  if (need.dollars !== undefined && state.dollars < need.dollars) {
    words.push(`Needs ${money(need.dollars)} saved. You have ${money(state.dollars)}.`);
  }
  if (need.owes === false && state.owed > 0) {
    words.push(`Needs a clean slate. You owe ${money(state.owed)}.`);
  }
  if (need.owes === true && state.owed === 0) words.push('Nothing is owed.');
  if (need.founded !== undefined && need.founded !== (state.founded !== null)) {
    words.push(need.founded ? 'Needs a company of your own.' : 'You have a company of your own.');
  }
  if (need.stage !== undefined && !isAtStage(state.founded, need.stage)) {
    words.push('Your company is not there yet.');
  }
  if (need.renting !== undefined && need.renting !== isRenting(state.founded)) {
    words.push(need.renting ? 'Needs a space of its own.' : 'Your company has a space.');
  }
  if (need.ending !== undefined && endingOf(state.founded) !== need.ending) {
    words.push('Your company went another way.');
  }
  return words;
}

/**
 * How far along the first of these is, for a bar beside the padlock: "Needs 3 good shifts. You
 * have 0." is none of three. `null` when what is missing has no number to it.
 */
export function progressOf(
  words: readonly string[],
): { readonly has: number; readonly of: number } | null {
  for (const line of words) {
    const [, wanted, has] = /(\d[\d,]*)[^.]*\. (?:You have|It is) \$?(\d[\d,]*)/.exec(line) ?? [];
    if (wanted === undefined || has === undefined) continue;
    const of = Number(wanted.replaceAll(',', ''));
    if (of > 0) return { has: Number(has.replaceAll(',', '')), of };
  }
  return null;
}

/** A padlock, and how near it is to opening. */
export function lockedLook(short: string, missing: readonly string[]): PhoneRowLook {
  const bar = progressOf(missing);
  return { icon: 'lock', short, ...(bar === null ? {} : { bar }) };
}

export function isMet(state: CareerState, need: Need): boolean {
  // Asked for every scene after every change, and most of them are for another day or another life.
  if (need.fromDay !== undefined && state.day < need.fromDay) return false;
  if (need.stage !== undefined && !state.founded) return false;
  if (need.flags?.some((flag) => !hasFlag(state, flag))) return false;
  return missing(state, need, (id) => id).length === 0;
}

export function isVouchedFor(state: CareerState): boolean {
  return (
    state.flags.some((flag) => flag.startsWith(VOUCH)) ||
    Object.values(state.people).some((standing) => standing >= VOUCHES_AT)
  );
}

export function hasProject(state: CareerState): boolean {
  return hasFlag(state, PROJECT) || (state.goodBy.senior ?? 0) >= PROJECT_SHIFTS;
}

/** Whoever is nearest to vouching, and how far that is in shifts. */
function vouchWords(state: CareerState, nameOf: NameOf): string {
  // Only whoever sees the player work. No shift changes what the neighbors think.
  const [closest] = Object.entries(state.people)
    .filter(([key, standing]) => standing > 0 && isAtFront(key))
    .sort(([, a], [, b]) => b - a);
  if (!closest) return 'Needs somebody who vouches for you. Nobody knows you yet.';
  const [key, standing] = closest;
  return (
    `Needs somebody who vouches for you. ${nameOf(key)} is closest: ` +
    `${shifts(VOUCHES_AT - standing)} more.`
  );
}

/** "$3,000". */
export function money(dollars: number): string {
  const digits = String(Math.abs(Math.round(dollars))).replace(/\B(?=(?:\d{3})+$)/g, ',');
  return `${dollars < 0 ? '-' : ''}$${digits}`;
}
