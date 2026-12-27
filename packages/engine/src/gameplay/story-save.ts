/**
 * Where the player got to, kept between visits.
 *
 * Saved by chapter rather than by step. A chapter is two or three minutes, starts from a known
 * spot with known supplies, and so can always be started again; a half-finished step would
 * need the bag, the bike and the bins put back the way they were. Decisions are the exception:
 * they are written down as they are made, because later chapters are built on them.
 */

import { CHOICE_VALUES, withChoice, type ChoiceKey, type Choices } from './company.js';

export const STORY_SAVE_KEY = 'grandfun.story';

/**
 * Version 3 is the story of the company, with its decisions. Version 2 named the chapters of the
 * story before it, and version 1 numbered them.
 */
export const STORY_SAVE_VERSION = 3;

/** What the numbers in a version 1 save meant. Never changes: the story it lists is history. */
const VERSION_1_IDS: readonly string[] = Object.freeze([
  'morning',
  'dining',
  'blueprint',
  'gus',
  'tamales',
  'tasting',
  'planning',
  'party',
]);

/** Where somebody in the old story carries on in this one: about as far along, never further. */
const OLD_CHAPTERS: Readonly<Record<string, string>> = Object.freeze({
  morning: 'six-dollars',
  shopping: 'six-dollars',
  shipping: 'first-site',
  dining: 'first-site',
  blueprint: 'co-founder',
  gus: 'co-founder',
  tamales: 'server',
  invites: 'customers',
  waymore: 'copycat',
  tasting: 'money',
  planning: 'hiring',
  party: 'party',
  flight: 'hundred',
});

export interface StorySave {
  /** Index of the chapter to resume. Zero when nothing has been finished. */
  readonly chapter: number;
  /** True once the last chapter there was at the time has been finished at least once. */
  readonly finished: boolean;
  /** Best time in seconds, by chapter id. */
  readonly best: Readonly<Record<string, number>>;
  readonly choices: Choices;
  /** Every ending seen so far. Starting over keeps them. */
  readonly endings: readonly string[];
  /** Read from an older story. Its player has no money yet and is owed some. Never written. */
  readonly migrated?: boolean;
}

export const EMPTY_STORY_SAVE: StorySave = Object.freeze({
  chapter: 0,
  finished: false,
  best: Object.freeze({}),
  choices: Object.freeze({}),
  endings: Object.freeze([]),
});

export type StoryStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function defaultStoryStorage(): StoryStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Storage blocked by the browser: the story still plays, it just does not remember.
    return null;
  }
}

/** Which chapter a save stands at, by id, or `null` for none or nonsense. */
function chapterIdIn(parsed: Record<string, unknown>): string | null {
  const chapter = parsed['chapter'];
  if (parsed['version'] === STORY_SAVE_VERSION) {
    return typeof chapter === 'string' ? chapter : null;
  }
  // Through the old story means there is a new one to see from the start, not from the end.
  if (parsed['finished'] === true && (chapter === 0 || chapter === 'morning')) return null;
  const old = typeof chapter === 'number' ? VERSION_1_IDS[chapter] : chapter;
  return typeof old === 'string' && Object.hasOwn(OLD_CHAPTERS, old)
    ? (OLD_CHAPTERS[old] ?? null)
    : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function choicesIn(value: unknown): Choices {
  let choices: Choices = {};
  if (isRecord(value)) {
    for (const key of Object.keys(CHOICE_VALUES) as ChoiceKey[]) {
      choices = withChoice(choices, key, value[key]);
    }
  }
  return choices;
}

/** Reads a save, trusting nothing in it. Anything malformed costs only the malformed part. */
export function parseStorySave(text: string | null, chapterIds: readonly string[]): StorySave {
  if (text === null) {
    return EMPTY_STORY_SAVE;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return EMPTY_STORY_SAVE;
  }
  if (!isRecord(parsed)) {
    return EMPTY_STORY_SAVE;
  }
  const { version } = parsed;
  if (version !== 1 && version !== 2 && version !== STORY_SAVE_VERSION) {
    return EMPTY_STORY_SAVE;
  }
  const saved = parsed['best'];
  const best: Record<string, number> = {};
  // A time from the old story is a time for something else, even where the name is the same.
  if (version === STORY_SAVE_VERSION && isRecord(saved)) {
    for (const id of chapterIds) {
      const seconds = saved[id];
      if (typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0) {
        best[id] = seconds;
      }
    }
  }
  const { endings } = parsed;
  const known: readonly string[] = CHOICE_VALUES.ending;
  return {
    // A chapter that is not there any more starts the story over, and keeps the times.
    chapter: Math.max(0, chapterIds.indexOf(chapterIdIn(parsed) ?? '')),
    finished: parsed['finished'] === true,
    best,
    choices: choicesIn(parsed['choices']),
    endings: Array.isArray(endings) ? known.filter((id) => endings.includes(id)) : [],
    ...(version === STORY_SAVE_VERSION ? {} : { migrated: true }),
  };
}

export function loadStorySave(
  storage: StoryStorage | null,
  chapterIds: readonly string[],
): StorySave {
  try {
    return parseStorySave(storage?.getItem(STORY_SAVE_KEY) ?? null, chapterIds);
  } catch {
    return EMPTY_STORY_SAVE;
  }
}

/** How many chapters have been behind the player at some time. Starting over does not undo any. */
export function chaptersFinished(save: StorySave, chapterIds: readonly string[]): number {
  if (save.finished) {
    return chapterIds.length;
  }
  return chapterIds.reduce(
    (most, id, index) => (save.best[id] === undefined ? most : Math.max(most, index + 1)),
    save.chapter,
  );
}

export function writeStorySave(
  storage: StoryStorage | null,
  save: StorySave,
  chapterIds: readonly string[],
): void {
  const { chapter, finished, best, choices, endings } = save;
  try {
    storage?.setItem(
      STORY_SAVE_KEY,
      JSON.stringify({
        version: STORY_SAVE_VERSION,
        chapter: chapterIds[chapter] ?? null,
        finished,
        best,
        choices,
        endings,
      }),
    );
  } catch {
    // Private browsing or a full disk. Progress holds for this visit.
  }
}
