/**
 * What the people of one trade have to say and to give away: `content/companies/work/<trade>.txt`.
 *
 * Plain lines, so that whoever writes them sees nothing else, and one file a trade, so that a day
 * at a delivery company does not load the refunds of a bank. The first word of a line says what it
 * is, and ` | ` parts what belongs to it. A file with one line that does not fit is not used at all:
 * half a shift is worse than an ordinary one.
 *
 *   trade food
 *   works | Said to somebody who works there.
 *   again | Said to somebody who has been there before.
 *   offer errands | What the job is for. Also `support` and `build`.
 *   ask | A question | the good answer | what they say to it | the poor one | what they say to that
 *   after courier | What came of a good shift. {who}, {what} and {count} are filled in.
 *   need some-company | What this company in particular needs it for.
 *
 *   review food-menu 2 | Title | Client | Brief. | Shipped.
 *   + file | what is new | what the agent says | what comes of it | what was there before
 *   - the same, for a change that had better not go in
 *   support food-soup 2 | Title | Brief.
 *   ? Who writes | What they write
 *   = the best answer | what comes of it
 *   ~ a fine one | what comes of it
 *   x a bad one | what comes of it
 *   courier food-lids 1 | Title | Brief.
 *   client | what is carried | what to do there
 *   building | ...
 *   home | ...
 */

import type { ReviewCard, SupportTicket, WorkKind } from '@upstart/engine';

import { roll } from '../chance.js';
import type {
  CourierDropTemplate,
  CourierTemplate,
  DropPlace,
  ReviewTemplate,
  SupportTemplate,
  WorkLevel,
} from './types.js';

/** One of the answers shows how somebody works. The other one shows that they would like the job. */
export interface Question {
  readonly asks: string;
  readonly well: { readonly say: string; readonly answer: string };
  readonly poorly: { readonly say: string; readonly answer: string };
}

export type OfferedWork = 'errands' | 'support' | 'build';

export interface TradeText {
  readonly works: readonly string[];
  readonly again: readonly string[];
  readonly offers: Readonly<Partial<Record<OfferedWork, string>>>;
  readonly questions: readonly Question[];
  readonly after: Readonly<Record<WorkKind, readonly string[]>>;
  /** By the id of the company. */
  readonly needs: ReadonlyMap<string, string>;
  readonly review: readonly ReviewTemplate[];
  readonly support: readonly SupportTemplate[];
  readonly courier: readonly CourierTemplate[];
}

/** How long a card waits at each level, from the first to the last. */
const CARD_S: Readonly<Record<WorkLevel, readonly [number, number]>> = Object.freeze({
  1: [6.8, 5.2],
  2: [6.4, 4.8],
  3: [6, 4.4],
  4: [5.4, 3.8],
  5: [5, 3.5],
});
const BATTERY_S_A_CARD = 6;
const TICKET_S: Readonly<Record<WorkLevel, number>> = Object.freeze({
  1: 32,
  2: 31,
  3: 29,
  4: 27,
  5: 26,
});
const PATIENCE_S: Readonly<Record<WorkLevel, number>> = Object.freeze({
  1: 44,
  2: 42,
  3: 36,
  4: 30,
  5: 28,
});
const DROP_S = 180;
/** Every order of three answers, with the best one never twice in the same place. */
const ORDERS: readonly (readonly [number, number, number])[] = Object.freeze([
  [1, 0, 2],
  [0, 2, 1],
  [2, 1, 0],
  [0, 1, 2],
  [1, 2, 0],
  [2, 0, 1],
]);

const QUALITY = { '=': 'best', '~': 'fine', x: 'bad' } as const;
const PLACES: Readonly<Record<string, DropPlace>> = Object.freeze({
  client: 'client',
  building: 'building',
  home: 'home-office',
});

type Mutable<T> = { -readonly [Key in keyof T]: T[Key] };
type Answer = SupportTicket['answers'][number];
interface OpenTicket {
  readonly from: string;
  readonly text: string;
  readonly answers: Answer[];
}
type Open =
  | {
      readonly kind: 'review';
      readonly about: Omit<ReviewTemplate, 'cards' | 'batteryS'>;
      readonly cards: ReviewCard[];
    }
  | {
      readonly kind: 'support';
      readonly about: Omit<SupportTemplate, 'tickets' | 'timeS'>;
      readonly tickets: OpenTicket[];
    }
  | {
      readonly kind: 'courier';
      readonly about: Omit<CourierTemplate, 'drops' | 'timeS'>;
      readonly drops: CourierDropTemplate[];
    };

class BadLine extends Error {}

const isLevel = (level: number): level is WorkLevel => [1, 2, 3, 4, 5].includes(level);

/** Throws, and says which line, when anything in it does not fit. */
export function readTradeText(trade: string, file: string): TradeText {
  const works: string[] = [];
  const again: string[] = [];
  const offers: Mutable<TradeText['offers']> = {};
  const questions: Question[] = [];
  const after: Record<WorkKind, string[]> = { review: [], support: [], courier: [] };
  const needs = new Map<string, string>();
  const review: ReviewTemplate[] = [];
  const support: SupportTemplate[] = [];
  const courier: CourierTemplate[] = [];
  let open: Open | null = null;

  /** Exactly this many parts, or one more where the last may be left out. */
  const need = (parts: readonly string[], least: number, most = least): void => {
    if (parts.length < least || parts.length > most || parts.includes('')) {
      throw new BadLine('has too many parts, or too few');
    }
  };

  const close = (): void => {
    if (open === null) return;
    const { id, level } = open.about;
    if (open.kind === 'review') {
      const { about, cards } = open;
      review.push({ ...about, batteryS: cards.length * BATTERY_S_A_CARD, cards });
    } else if (open.kind === 'courier') {
      courier.push({ ...open.about, timeS: open.drops.length * DROP_S, drops: open.drops });
    } else {
      const start = Math.floor(roll(0, 'answers', id) * ORDERS.length);
      const tickets = open.tickets.map(({ from, text, answers }, i): SupportTicket => {
        const order = ORDERS[(start + i) % ORDERS.length] ?? [0, 1, 2];
        const dealt = order.flatMap((at) => answers[at] ?? []);
        if (dealt.length !== 3) throw new BadLine(`belongs to a question without three answers`);
        return { id: `${id}-${String(i + 1)}`, from, text, answers: dealt };
      });
      support.push({ ...open.about, timeS: tickets.length * TICKET_S[level], tickets });
    }
    open = null;
  };

  const read = (word: string, what: string, parts: readonly string[]): void => {
    const [first = '', second = '', third = '', fourth = '', fifth = ''] = parts;
    switch (word) {
      case 'works':
      case 'again':
        need(parts, 1);
        (word === 'works' ? works : again).push(first);
        return;
      case 'offer':
        need(parts, 1);
        if (what !== 'errands' && what !== 'support' && what !== 'build') break;
        offers[what] = first;
        return;
      case 'ask':
        need(parts, 5);
        questions.push({
          asks: first,
          well: { say: second, answer: third },
          poorly: { say: fourth, answer: fifth },
        });
        return;
      case 'after':
        need(parts, 1);
        if (what !== 'review' && what !== 'support' && what !== 'courier') break;
        after[what].push(first);
        return;
      case 'need':
        need(parts, 1);
        needs.set(what, first);
        return;
      case 'review':
      case 'support':
      case 'courier': {
        close();
        const [id = '', stars = ''] = what.split(' ');
        const level = Number(stars);
        if (!isLevel(level)) break;
        if (word === 'review') {
          need(parts, 4);
          const about = { id, level, title: first, client: second, brief: third, shipped: fourth };
          open = { kind: word, about: { ...about, cardS: CARD_S[level] }, cards: [] };
        } else {
          need(parts, 2);
          const about = { id, level, title: first, brief: second };
          open =
            word === 'support'
              ? { kind: word, about: { ...about, patienceS: PATIENCE_S[level] }, tickets: [] }
              : { kind: word, about, drops: [] };
        }
        return;
      }
      case '+':
      case '-':
        need(parts, 4, 5);
        if (open?.kind !== 'review') break;
        open.cards.push({
          file: first,
          plus: second,
          says: third,
          why: fourth,
          good: word === '+',
          ...(fifth === '' ? {} : { minus: fifth }),
        });
        return;
      case '?':
        need(parts, 2);
        if (open?.kind !== 'support') break;
        open.tickets.push({ from: first, text: second, answers: [] });
        return;
      case '=':
      case '~':
      case 'x': {
        need(parts, 2);
        const asked = open?.kind === 'support' ? open.tickets.at(-1) : undefined;
        const quality = QUALITY[word];
        // The best one first, and then the others: the order they are read in is dealt above.
        if (!asked || Object.values(QUALITY)[asked.answers.length] !== quality) break;
        asked.answers.push({ say: first, quality, after: second });
        return;
      }
      case 'client':
      case 'building':
      case 'home': {
        need(parts, 2);
        const to = PLACES[word];
        if (open?.kind !== 'courier' || to === undefined) break;
        open.drops.push({ to, item: first, todo: second });
        return;
      }
    }
    throw new BadLine('is not something that can stand here');
  };

  const [head = '', ...lines] = file.split('\n');
  // A host that has no such file may answer with a page of its own.
  if (head.trim() !== `trade ${trade}`) throw new Error(`This is not the text of ${trade}`);
  lines.forEach((line, i) => {
    if (line.trim() === '' || line.startsWith('#')) return;
    const [, word = '', rest = ''] = /^(\S+)\s+(.*)$/.exec(line) ?? [];
    // "+ file | new" begins with its first part, "offer errands | text" with what it is about.
    const isBare = !/^[a-z]{2}/.test(word);
    const parts = rest.split(' | ').map((part) => part.trim());
    const [what = ''] = parts;
    try {
      if (isBare) read(word, '', parts);
      else if (rest.startsWith('| ')) read(word, '', rest.slice(2).split(' | '));
      else read(word, what, parts.slice(1));
    } catch (error) {
      if (!(error instanceof BadLine)) throw error;
      throw new Error(`${trade}, line ${String(i + 2)} ${error.message}: ${line.slice(0, 60)}`, {
        cause: error,
      });
    }
  });
  close();
  return { works, again, offers, questions, after, needs, review, support, courier };
}
