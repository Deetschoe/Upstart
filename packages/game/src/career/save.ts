/**
 * A career between visits: `upstart.career` in the storage that was handed in.
 *
 * Nothing in a save is believed. Every field is checked, and a save with one bad field is not a
 * career any more, because money, days and debts only make sense together. It is set aside whole
 * and a new one begins. An older version steps forward one version at a time.
 */

import { CAREER_SCHEMA_VERSION } from '@upstart/shared';

import { DAY_SPENT, whenOf } from './calendar.js';
import { BEDS } from './economy.js';
import { bestJob } from './hiring.js';
import { ROLE_IDS, ROLES, type RoleId } from './ladder.js';
import { SKILLS } from './skills.js';
import type { CareerState } from './state.js';

export const CAREER_SAVE_KEY = 'upstart.career';
export const BROKEN_CAREER_KEY = 'upstart.career.broken';
/** What the player has worked their way up to in Free Roam. Not a career, and never mixed with one. */
export const FREE_WORK_SAVE_KEY = 'upstart.freework';

export type CareerStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** The same drawer under another name, for Free Roam. */
export function freeWorkStorage(storage: CareerStorage): CareerStorage {
  const renamed = (key: string): string => key.replace(CAREER_SAVE_KEY, FREE_WORK_SAVE_KEY);
  return {
    getItem: (key) => storage.getItem(renamed(key)),
    setItem: (key, value) => {
      storage.setItem(renamed(key), value);
    },
  };
}

type Raw = Readonly<Record<string, unknown>>;
type Check = (value: unknown) => boolean;

/** From a version to the one after it. Version 1 is the first, so there are none yet. */
export type SaveSteps = Readonly<Record<number, (save: Raw) => Raw>>;
const STEPS: SaveSteps = Object.freeze({});

const isRecord = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText: Check = (value) => typeof value === 'string';
const isWhole: Check = (value) => Number.isSafeInteger(value);
const isCount: Check = (value) => Number.isSafeInteger(value) && Number(value) >= 0;
/** Practice in a loud room counts half, so skill points come in halves. */
const isPoints: Check = (value) => Number.isFinite(value) && Number(value) >= 0;
const isDay: Check = (value) => Number.isSafeInteger(value) && Number(value) >= 1;
const among =
  (options: readonly unknown[]): Check =>
  (value) =>
    options.includes(value);
const orNull =
  (check: Check): Check =>
  (value) =>
    value === null || check(value);
const listOf =
  (check: Check): Check =>
  (value) =>
    Array.isArray(value) && value.every(check);
const mapOf =
  (check: Check): Check =>
  (value) =>
    isRecord(value) && Object.values(value).every(check);
const shape =
  (fields: Readonly<Record<string, Check>>): Check =>
  (value) =>
    isRecord(value) && Object.entries(fields).every(([key, check]) => check(value[key]));

/** One check for every field there is: a new field without one does not compile. */
const FIELDS: Readonly<Record<keyof CareerState, Check>> = Object.freeze({
  seed: isWhole,
  day: isDay,
  slot: (value) => isCount(value) && Number(value) <= DAY_SPENT,
  // Below nothing after a fine nobody could pay.
  dollars: isWhole,
  owed: isCount,
  bed: among(BEDS),
  home: isWhole,
  skills: shape(Object.fromEntries(SKILLS.map((skill) => [skill, isPoints]))),
  people: mapOf(isWhole),
  companies: mapOf(isWhole),
  jobs: mapOf(among(ROLE_IDS)),
  shifts: isCount,
  good: isCount,
  goodBy: (value) =>
    mapOf(isCount)(value) && isRecord(value) && Object.keys(value).every(among(ROLE_IDS)),
  kinds: shape({ review: isCount, support: isCount, courier: isCount }),
  work: mapOf(isDay),
  flags: listOf(isText),
  visited: listOf(isText),
  scenes: mapOf(isDay),
  coming: mapOf(isDay),
  interview: orNull(
    shape({
      companyId: isText,
      role: among(ROLE_IDS),
      asked: isCount,
      well: isCount,
      questions: (value) => value === undefined || listOf(isText)(value),
    }),
  ),
  messages: listOf(
    shape({
      id: isText,
      from: isText,
      text: isText,
      day: isDay,
      read: among([true, false]),
      to: orNull(isText),
      scene: orNull(isText),
      answer: orNull(isCount),
    }),
  ),
  sent: isCount,
  ledger: listOf(shape({ day: isDay, text: isText, dollars: isWhole })),
  notices: listOf(shape({ id: isText, title: isText, lines: listOf(isText), button: isText })),
  founded: orNull(
    shape({
      day: isDay,
      name: isText,
      facts: mapOf((value) => isText(value) || Number.isFinite(value)),
    }),
  ),
});

function isCareerState(value: unknown): value is CareerState {
  return shape(FIELDS)(value);
}

/** Reads a save of this or any earlier version. `null` when it is not one. */
export function parseCareer(text: string, steps: SaveSteps = STEPS): CareerState | null {
  let save: unknown;
  try {
    save = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(save)) return null;
  let version = save['version'];
  while (version !== CAREER_SCHEMA_VERSION) {
    // Covers a version from the future as well: there is no step from there to here.
    const step = typeof version === 'number' ? steps[version] : undefined;
    if (!step || typeof version !== 'number' || !isRecord(save)) return null;
    save = { ...step(save), version: version + 1 };
    version += 1;
  }
  if (!isCareerState(save)) return null;
  // Only the fields there are. Whatever else is in the save does not travel on.
  const known = Object.keys(FIELDS).map((key) => [key, (save as unknown as Raw)[key]]);
  const career: unknown = Object.fromEntries(known);
  return isCareerState(career) ? career : null;
}

export interface Loaded {
  readonly state: CareerState | null;
  /** `stuck` is one that could be neither read nor moved, and must not be written over. */
  readonly found: 'none' | 'career' | 'broken' | 'stuck' | 'blocked';
}

/** One key each, so that a second one does not cost the first. */
const BROKEN_KEYS: readonly string[] = Object.freeze([
  BROKEN_CAREER_KEY,
  `${BROKEN_CAREER_KEY}.2`,
  `${BROKEN_CAREER_KEY}.3`,
]);

function putAside(storage: CareerStorage, text: string): boolean {
  const key = BROKEN_KEYS.find((one) => (storage.getItem(one) ?? text) === text);
  if (key === undefined) return false;
  try {
    storage.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}

/** Looks for a career. One that cannot be read is moved out of the way, not thrown away. */
export function loadCareer(storage: CareerStorage | null): Loaded {
  try {
    if (!storage) return { state: null, found: 'blocked' };
    const text = storage.getItem(CAREER_SAVE_KEY);
    if (text === null) return { state: null, found: 'none' };
    const state = parseCareer(text);
    if (state) return { state, found: 'career' };
    return { state: null, found: putAside(storage, text) ? 'broken' : 'stuck' };
  } catch {
    return { state: null, found: 'blocked' };
  }
}

/** False when it could not be kept. */
export function writeCareer(storage: CareerStorage | null, state: CareerState): boolean {
  if (!storage) return false;
  try {
    storage.setItem(CAREER_SAVE_KEY, JSON.stringify({ version: CAREER_SCHEMA_VERSION, ...state }));
    return true;
  } catch {
    return false;
  }
}

/** For a menu: where the career stands, in few words. */
export interface CareerSummary {
  readonly day: number;
  /** "Tuesday 12 January, afternoon". */
  readonly when: string;
  readonly dollars: number;
  readonly owed: number;
  /** Whether any shift has been worked, and so paid. It opens Online Mode. */
  readonly hasBeenPaid: boolean;
  /** "Support". "No job yet" before the first. */
  readonly role: string;
  /** The player's own company, once there is one. */
  readonly company: string | null;
}

export function summaryOf(state: CareerState): CareerSummary {
  const role: RoleId | undefined = bestJob(state)?.role;
  return {
    day: state.day,
    when: whenOf(state.day, state.slot),
    dollars: state.dollars,
    owed: state.owed,
    hasBeenPaid: state.shifts > 0,
    role: role ? ROLES[role].title : 'No job yet',
    company: state.founded?.name ?? null,
  };
}

function peek(storage: CareerStorage | null): CareerState | null {
  try {
    const text = storage?.getItem(CAREER_SAVE_KEY) ?? null;
    return text === null ? null : parseCareer(text);
  } catch {
    return null;
  }
}

/** Reads only. A broken save is left where it is until somebody starts to play. */
export function loadCareerSummary(storage: CareerStorage | null): CareerSummary | null {
  const state = peek(storage);
  return state && summaryOf(state);
}

export function hasAnyCareer(storage: CareerStorage | null): boolean {
  return peek(storage) !== null;
}
