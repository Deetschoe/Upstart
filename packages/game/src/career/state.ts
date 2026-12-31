/**
 * Everything a career is, as plain data. It is never changed in place: each rule takes one and
 * hands back the next, so what is saved is always whole.
 */

import type { WorkKind } from '@upstart/engine';

import { DAY_SPENT, weekdayOf, type Weekday } from './calendar.js';
import { STARTING_CASH, type Bed } from './economy.js';
import type { RoleId } from './ladder.js';
import type { Standing } from './reputation.js';
import { NO_SKILL, type SkillPoints } from './skills.js';

export interface Message {
  readonly id: string;
  readonly from: string;
  readonly text: string;
  readonly day: number;
  readonly read: boolean;
  /** Where "show me" leads: a company's id, `home`, or nowhere. */
  readonly to: string | null;
  /** The scene it is, when it wants an answer, and which answer it got. */
  readonly scene: string | null;
  readonly answer: number | null;
}

export interface LedgerLine {
  readonly day: number;
  readonly text: string;
  readonly dollars: number;
}

/** Something to read before going on. Kept in the save, so closing the tab does not skip it. */
export interface Notice {
  readonly id: string;
  readonly title: string;
  readonly lines: readonly string[];
  /** What the one button says. */
  readonly button: string;
}

/** A company of one's own. `facts` belong to `founder.ts`, which says what they mean. */
export interface Founded {
  readonly day: number;
  readonly name: string;
  readonly facts: Readonly<Record<string, number | string>>;
}

export interface Interview {
  readonly companyId: string;
  readonly role: RoleId;
  /** How many questions have been answered, and how many of those well. */
  readonly asked: number;
  readonly well: number;
  /** What was asked for at the start, by the question itself. Older saves do not say. */
  readonly questions?: readonly string[];
}

export interface CareerState {
  readonly seed: number;
  /** From one. */
  readonly day: number;
  /** `0`-`3`: morning, afternoon, evening, and all used up. */
  readonly slot: number;
  readonly dollars: number;
  readonly owed: number;
  readonly bed: Bed;
  /** What the house thinks. Same scale as everybody else. */
  readonly home: number;
  readonly skills: SkillPoints;
  readonly people: Standing;
  readonly companies: Standing;
  /** What the player does where. */
  readonly jobs: Readonly<Record<string, RoleId>>;
  /** Shifts so far, of any kind, good or bad. Numbers the next one. */
  readonly shifts: number;
  readonly good: number;
  /** Good shifts by role, for what asks for a finished project. */
  readonly goodBy: Readonly<Partial<Record<RoleId, number>>>;
  readonly kinds: Readonly<Record<WorkKind, number>>;
  /** When each piece of work was last done, by its id, as a shift's number. */
  readonly work: Readonly<Record<string, number>>;
  readonly flags: readonly string[];
  readonly visited: readonly string[];
  /** Scenes behind the player, with the day. */
  readonly scenes: Readonly<Record<string, number>>;
  /** Scenes on their way, with the day they may begin. */
  readonly coming: Readonly<Record<string, number>>;
  readonly interview: Interview | null;
  readonly messages: readonly Message[];
  /** Messages and notices so far. Numbers the next one. */
  readonly sent: number;
  readonly ledger: readonly LedgerLine[];
  readonly notices: readonly Notice[];
  readonly founded: Founded | null;
}

/**
 * Says that this is not a career but work in Free Roam: the same jobs and the same locks, with
 * no days to get through, no rent and no story. It is in the state so that every rule can ask.
 */
export const FREE_WORK = 'free-work';

const KEPT_MESSAGES = 40;
const KEPT_LINES = 60;
const WEEKEND: readonly Weekday[] = Object.freeze(['Saturday', 'Sunday']);

export function newCareer(seed: number, freeWork = false): CareerState {
  return {
    seed,
    day: 1,
    slot: 0,
    dollars: STARTING_CASH,
    owed: 0,
    bed: 'room',
    home: 0,
    skills: NO_SKILL,
    people: {},
    companies: {},
    jobs: {},
    shifts: 0,
    good: 0,
    goodBy: {},
    kinds: { review: 0, support: 0, courier: 0 },
    work: {},
    flags: freeWork ? [FREE_WORK] : [],
    visited: [],
    scenes: {},
    coming: {},
    interview: null,
    messages: [],
    sent: 0,
    ledger: [],
    notices: [],
    founded: null,
  };
}

export function hasFlag(state: CareerState, flag: string): boolean {
  return state.flags.includes(flag);
}

export function withFlag(state: CareerState, flag: string): CareerState {
  return hasFlag(state, flag) ? state : { ...state, flags: [...state.flags, flag] };
}

export const isFreeWork = (state: CareerState): boolean => hasFlag(state, FREE_WORK);

/** Uses up a part of the day. Without days to live through, it is the next working morning. */
export function spendSlot(state: CareerState): CareerState {
  if (isFreeWork(state)) {
    let day = state.day + 1;
    while (WEEKEND.includes(weekdayOf(day))) day += 1;
    return { ...state, day, slot: 0 };
  }
  return { ...state, slot: Math.min(DAY_SPENT, state.slot + 1) };
}

/**
 * Moves money and writes it down. It never goes below nothing, except for what is taken whether or
 * not it is there: a fine.
 */
export function withMoney(
  state: CareerState,
  dollars: number,
  text: string,
  mayOwe = false,
): CareerState {
  const least = mayOwe ? -Infinity : Math.min(0, -state.dollars);
  const moved = Math.max(least, Math.round(dollars));
  if (moved === 0) return state;
  return {
    ...state,
    dollars: state.dollars + moved,
    ledger: [...state.ledger, { day: state.day, text, dollars: moved }].slice(-KEPT_LINES),
  };
}

export function withMessage(
  state: CareerState,
  message: Pick<Message, 'from' | 'text'> & Partial<Pick<Message, 'to' | 'scene'>>,
): CareerState {
  const sent = state.sent + 1;
  const added: Message = {
    id: `message-${sent}`,
    from: message.from,
    text: message.text,
    day: state.day,
    read: false,
    to: message.to ?? null,
    scene: message.scene ?? null,
    answer: null,
  };
  const all = [...state.messages, added];
  // One that still wants an answer is never the one thrown away.
  const spare = all.length > KEPT_MESSAGES ? all.findIndex((one) => !waits(one)) : -1;
  return { ...state, sent, messages: all.filter((_, index) => index !== spare) };
}

/** Whether a message wants an answer and has none. */
export function waits(message: Message): boolean {
  return message.scene !== null && message.answer === null;
}

export function withNotice(
  state: CareerState,
  notice: Pick<Notice, 'title' | 'lines'> & Partial<Pick<Notice, 'button'>>,
): CareerState {
  const sent = state.sent + 1;
  const added: Notice = { id: `notice-${sent}`, button: 'Go on', ...notice };
  return { ...state, sent, notices: [...state.notices, added] };
}
