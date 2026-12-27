/**
 * A conversation, as rules: which line comes next, what can be answered, what is remembered.
 *
 * No screen and no clock, so all of it can be tested. `dialogue-panel.ts` shows it.
 */

import type { PersonId } from './cast-ids.js';
import type { Person, Reply, Topic } from './person.js';

export type Injury = 'punch' | 'car' | 'bike';

/** What one person remembers of the player. */
export interface Acquaintance {
  /** Conversations of their own, past the first line. What a story or a counter had them say is not one. */
  met: number;
  /** Topics heard, by id. Emptied once there is nothing new, so nobody runs dry. */
  told: string[];
  /** Things the player has said that they have not forgotten. */
  knows: string[];
  grudge: Injury | null;
}

export interface Memory {
  of(id: PersonId): Acquaintance;
  /** Call after changing anything. */
  save(): void;
}

const STORAGE_KEY = 'grandfun.people';

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : [];
}

function parseAcquaintance(value: unknown): Acquaintance {
  const raw: Partial<Record<keyof Acquaintance, unknown>> =
    typeof value === 'object' && value !== null ? value : {};
  const { met, grudge } = raw;
  return {
    met: typeof met === 'number' && Number.isFinite(met) && met > 0 ? Math.floor(met) : 0,
    told: strings(raw.told),
    knows: strings(raw.knows),
    grudge: grudge === 'punch' || grudge === 'car' || grudge === 'bike' ? grudge : null,
  };
}

/** `storage` may refuse (private windows do). Then people remember until the page is closed. */
export function createMemory(storage: Pick<Storage, 'getItem' | 'setItem'> | null): Memory {
  let saved: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null');
    if (typeof parsed === 'object' && parsed !== null && 'people' in parsed) {
      const { people } = parsed;
      if (typeof people === 'object' && people !== null) saved = { ...people };
    }
  } catch {
    // Unreadable is the same as empty: they have simply not met you.
  }
  const known = new Map<PersonId, Acquaintance>();
  return {
    of(id) {
      const already = known.get(id);
      if (already !== undefined) return already;
      const fresh = parseAcquaintance(saved[id]);
      known.set(id, fresh);
      return fresh;
    },
    save() {
      for (const [id, one] of known) {
        // Everybody who was only walked past is in here too, and there is nothing to keep of them.
        const blank =
          one.met === 0 && one.grudge === null && one.told.length + one.knows.length === 0;
        if (!blank || id in saved) saved[id] = one;
      }
      try {
        storage?.setItem(STORAGE_KEY, JSON.stringify({ version: 1, people: saved }));
      } catch {
        // Full or forbidden. Nothing to be done about it in the middle of a sentence.
      }
    },
  };
}

export interface TalkMoment {
  readonly text: string;
  /** What the player can answer. Empty when there is only "go on". */
  readonly choices: readonly string[];
  /** How the speaker feels about it, for the face. */
  readonly cross: boolean;
}

export interface Talk {
  readonly moment: TalkMoment;
  /** Which of the story's own answers was picked, or `null` while none has been. */
  readonly chosen: number | null;
  /** `choice` is an index into the moment's choices. False when that was the last line. */
  next(choice?: number): boolean;
}

export interface TalkSetting {
  readonly drunk: boolean;
  readonly night: boolean;
  /** Lines from the story or a shop, said in order instead of small talk. */
  readonly says?: readonly string[] | undefined;
  /** What can be answered to the last of them. */
  readonly replies?: readonly Reply[] | undefined;
  readonly random: () => number;
}

/** Enough to get to know somebody, short enough that nobody is trapped. */
export const MAX_TOPICS = 3;
const MORE = Object.freeze([
  'What else is new?',
  'Go on, tell me more.',
  "I've got time. What else?",
]);
const LEAVE = "I'll let you get on.";

export function startTalk(person: Person, known: Acquaintance, setting: TalkSetting): Talk {
  const { voice } = person;
  const { random, says } = setting;
  const any = (list: readonly string[]): string =>
    list[Math.min(list.length - 1, Math.floor(random() * list.length))] ?? '';
  // A topic waits for something said in an earlier talk, so what is said in this one is held back.
  const knewBefore = new Set(known.knows);

  /** Still to be said. The last of them may ask something. */
  const queue: { text: string; cross: boolean }[] = [];
  let ask:
    { readonly kind: 'replies'; readonly replies: readonly Reply[] } | { kind: 'more' } | null =
    null;
  let topics = 0;
  let begun = false;
  /** Put up but not yet heard to its end. Walk off before that and it is still news next time. */
  let telling: string | null = null;
  let leaving = false;
  let chosen: number | null = null;

  const push = (lines: readonly string[], cross = false): void => {
    for (const text of lines) queue.push({ text, cross });
  };

  const nextTopic = (): Topic | null => {
    const open = voice.topics.filter((one) => one.needs === undefined || knewBefore.has(one.needs));
    const fresh = open.filter((one) => !known.told.includes(one.id));
    // What they remember about you is the best thing they can say, so it comes first.
    const remembered = fresh.find((one) => one.needs !== undefined);
    if (remembered !== undefined) return remembered;
    return fresh[Math.floor(random() * fresh.length)] ?? null;
  };

  const tellTopic = (): void => {
    let one = nextTopic();
    if (one === null) {
      known.told.length = 0;
      one = nextTopic();
    }
    if (one === null) return;
    topics += 1;
    telling = one.id;
    push(one.lines);
    ask = one.replies === undefined ? { kind: 'more' } : { kind: 'replies', replies: one.replies };
  };

  const leave = (): void => {
    leaving = true;
    ask = null;
    push([any(voice.bye)]);
  };

  const staged = says !== undefined && says.length > 0;
  if (staged) {
    push(says);
    leaving = true;
    const { replies } = setting;
    if (replies !== undefined && replies.length > 0) ask = { kind: 'replies', replies };
  } else {
    if (known.grudge !== null) {
      const punched = known.grudge === 'punch' ? voice.grudgePunch : undefined;
      push([any(punched ?? voice.grudge)], true);
      known.grudge = null;
    }
    if (known.met === 0) push(voice.first);
    else if (queue.length === 0) {
      if (setting.drunk) push([any(voice.drunk)]);
      else if (setting.night && random() < 0.5) push([any(voice.night)]);
      else if (random() < 0.18) push([any(voice.fog)]);
      else push([any(voice.again)]);
    }
    tellTopic();
  }

  const answers = (): readonly string[] => {
    if (queue.length !== 1 || ask === null) return [];
    if (ask.kind === 'replies') return ask.replies.map((one) => one.say);
    if (topics >= MAX_TOPICS) return [];
    return [MORE[topics % MORE.length] ?? LEAVE, LEAVE];
  };

  let moment: TalkMoment = { text: '', choices: [], cross: false };
  const show = (): void => {
    const line = queue[0];
    if (line !== undefined) moment = { ...line, choices: answers() };
    if (queue.length === 1 && telling !== null) {
      known.told.push(telling);
      telling = null;
    }
  };
  show();

  return {
    get moment() {
      return moment;
    },
    get chosen() {
      return chosen;
    },
    next(choice = 0) {
      if (!begun && !staged) known.met += 1;
      begun = true;
      const { choices } = moment;
      queue.shift();
      if (choices.length > 0 && ask !== null) {
        const asked = ask;
        ask = null;
        if (asked.kind === 'replies') {
          const picked = asked.replies[choice] ?? asked.replies[0];
          if (picked !== undefined) {
            if (staged) chosen = asked.replies.indexOf(picked);
            push(picked.answer);
            if (picked.sets !== undefined && !known.knows.includes(picked.sets)) {
              known.knows.push(picked.sets);
            }
          }
          // The story asks one thing. Only somebody with time on their hands has more to say.
          if (!staged) ask = { kind: 'more' };
        } else if (choice === 0) {
          tellTopic();
        } else {
          leave();
        }
      }
      if (queue.length === 0) {
        if (leaving) return false;
        leave();
      }
      show();
      return true;
    },
  };
}
