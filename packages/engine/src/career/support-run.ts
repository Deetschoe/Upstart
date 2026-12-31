/**
 * A shift on the support queue: people waiting, each with a little less patience than before.
 *
 * Pure rules. `support-panel.ts` draws them; time only moves when {@link SupportRun.step} is told
 * it has. Whoever is being read to waits more gladly than whoever is not, which is what makes
 * changing between them worth a button.
 */

import type { SupportJob, SupportTicket, WorkResult } from './contract.js';

export type SupportAnswer = SupportTicket['answers'][number];

/** More than this and the list is something to read, not something to glance at. */
export const QUEUE_MOST = 4;
const FIRST_IN = 2;
/** Everybody has turned up by this share of the shift. The rest of it is for catching up. */
const ALL_IN_BY = 0.6;
/** How fast patience goes for the one on screen. */
const OPEN_DRAIN = 0.55;
/** What a wrong answer takes out of it. */
const WRONG_COSTS = 0.3;
/**
 * Long enough to read both lines, what was said and what came back, and to look at whose face it
 * is. Nobody else gets any older meanwhile, and whoever reads faster presses on.
 */
const LOOK_S = 1.2;
const WORD_S = 0.22;
const REPLY_MOST_S = 7;

export function replySeconds({ said, text }: Pick<SupportReply, 'said' | 'text'>): number {
  const words = `${said} ${text}`.trim().split(/\s+/).length;
  return Math.min(REPLY_MOST_S, LOOK_S + words * WORD_S);
}
const FINE_POINTS = 0.6;
/** For getting there on a second try. */
const RETRY_SHARE = 0.5;

export type ReplyTone = 'best' | 'fine' | 'wrong';

/** A customer answering back. While it stands, the clock does not. */
export interface SupportReply {
  readonly tone: ReplyTone;
  readonly said: string;
  readonly text: string;
}

export interface Customer {
  readonly ticket: SupportTicket;
  /** In the order they are offered, which is not the order they were written in. */
  readonly answers: readonly SupportAnswer[];
  /** What has been tried on them already. */
  readonly tried: ReadonlySet<SupportAnswer>;
  /** `0`-`1`. */
  readonly patience: number;
}

export type SupportEvent =
  | { readonly kind: 'arrived'; readonly from: string }
  | { readonly kind: 'left'; readonly from: string }
  | { readonly kind: 'answered'; readonly tone: ReplyTone; readonly from: string };

export interface SupportTally {
  readonly best: number;
  readonly fine: number;
  /** Put right after a wrong answer. */
  readonly rescued: number;
  readonly left: number;
}

export interface SupportRun {
  readonly total: number;
  readonly waiting: readonly Customer[];
  readonly open: Customer | null;
  readonly reply: SupportReply | null;
  /** Still to turn up. */
  readonly coming: number;
  readonly leftS: number;
  /** Best answers in a row, first time. */
  readonly streak: number;
  readonly tally: SupportTally;
  /** `null` until the queue is empty or the shift is over. */
  readonly result: WorkResult | null;
  step(deltaS: number): void;
  /** `index` is into the open customer's `answers`. False when it was not one to give. */
  answer(index: number): boolean;
  /** Reads the reply no further. */
  goOn(): void;
  /** The next or previous customer in the queue. */
  change(step: -1 | 1): boolean;
  look(ticketId: string): boolean;
  /** Everything that has happened since the last time it was asked. */
  takeEvents(): readonly SupportEvent[];
  /** Walks out. The result says how far it got. */
  leave(): WorkResult;
}

interface Waiting extends Customer {
  tried: Set<SupportAnswer>;
  patience: number;
}

export function createSupportRun(
  job: SupportJob,
  options: { readonly random?: () => number } = {},
): SupportRun {
  const random = options.random ?? Math.random;
  const total = job.tickets.length;
  const line: Waiting[] = job.tickets.map((ticket) => ({
    ticket,
    answers: ticket.answers
      .map((answer) => ({ answer, order: random() }))
      .sort((a, b) => a.order - b.order)
      .map(({ answer }) => answer),
    tried: new Set(),
    patience: 1,
  }));
  const gapS = (job.timeS * ALL_IN_BY) / Math.max(1, total - FIRST_IN);
  const waiting: Waiting[] = [];
  const tally = { best: 0, fine: 0, rescued: 0, left: 0 };
  let points = 0;
  let open: Waiting | null = null;
  let reply: SupportReply | null = null;
  let replyS = 0;
  let leftS = job.timeS;
  let nextInS = gapS;
  let streak = 0;
  let result: WorkResult | null = null;
  let events: SupportEvent[] = [];

  const admit = (): void => {
    const customer = line.shift();
    if (customer === undefined) return;
    waiting.push(customer);
    open ??= customer;
    events.push({ kind: 'arrived', from: customer.ticket.from });
  };

  const end = (finished: boolean): WorkResult => {
    const helped = tally.best + tally.fine + tally.rescued;
    const gone = tally.left === 0 ? '' : `, ${String(tally.left)} gave up waiting`;
    result = Object.freeze({
      shiftId: job.shiftId,
      finished,
      score: total === 0 ? 0 : points / total,
      detail: `helped ${String(helped)} of ${String(total)} customers${gone}`,
    });
    return result;
  };

  /** Takes somebody out of the queue and turns to whoever has the least patience left. */
  const drop = (customer: Waiting): void => {
    waiting.splice(waiting.indexOf(customer), 1);
    if (open !== customer) return;
    open = null;
    for (const one of waiting) if (open === null || one.patience < open.patience) open = one;
  };

  const settle = (): void => {
    if (waiting.length === 0 && line.length > 0) admit();
    if (waiting.length === 0) end(true);
  };

  const goOn = (): void => {
    if (reply === null || result !== null) return;
    const { tone } = reply;
    reply = null;
    if (open === null) return;
    if (tone !== 'wrong') drop(open);
    else if (open.patience <= 0) walkOut(open);
    settle();
  };

  const walkOut = (customer: Waiting): void => {
    tally.left += 1;
    streak = 0;
    events.push({ kind: 'left', from: customer.ticket.from });
    drop(customer);
  };

  for (let i = 0; i < FIRST_IN; i += 1) admit();
  if (total === 0) end(true);

  return {
    total,
    waiting,
    get open() {
      return open;
    },
    get reply() {
      return reply;
    },
    get coming() {
      return line.length;
    },
    get leftS() {
      return leftS;
    },
    get streak() {
      return streak;
    },
    tally,
    get result() {
      return result;
    },

    step(deltaS): void {
      if (result !== null) return;
      if (reply !== null) {
        replyS -= deltaS;
        if (replyS <= 0) goOn();
        return;
      }
      leftS = Math.max(0, leftS - deltaS);
      for (const customer of [...waiting]) {
        const drain = customer === open ? OPEN_DRAIN : 1;
        customer.patience = Math.max(0, customer.patience - (deltaS * drain) / job.patienceS);
        if (customer.patience === 0) walkOut(customer);
      }
      nextInS -= deltaS;
      if (nextInS <= 0 && waiting.length < QUEUE_MOST) {
        admit();
        nextInS = gapS;
      }
      settle();
      // Whoever is still in the queue at closing time was not helped, and is not in the tally.
      if (leftS === 0 && result === null) end(true);
    },

    answer(index): boolean {
      const answer = open?.answers[index];
      if (result !== null || reply !== null || open === null || answer === undefined) return false;
      if (open.tried.has(answer)) return false;
      const again = open.tried.size > 0;
      open.tried.add(answer);
      const tone: ReplyTone = answer.quality === 'bad' ? 'wrong' : answer.quality;
      if (tone === 'wrong') {
        open.patience = Math.max(0, open.patience - WRONG_COSTS);
        streak = 0;
      } else {
        points += (tone === 'best' ? 1 : FINE_POINTS) * (again ? RETRY_SHARE : 1);
        tally[again ? 'rescued' : tone] += 1;
        streak = tone === 'best' && !again ? streak + 1 : 0;
      }
      reply = { tone, said: answer.say, text: answer.after };
      replyS = replySeconds(reply);
      events.push({ kind: 'answered', tone, from: open.ticket.from });
      return true;
    },

    goOn,

    change(step): boolean {
      if (result !== null || reply !== null || open === null || waiting.length < 2) return false;
      const at = waiting.indexOf(open) + step + waiting.length;
      open = waiting[at % waiting.length] ?? open;
      return true;
    },

    look(ticketId): boolean {
      const customer = waiting.find(({ ticket }) => ticket.id === ticketId);
      if (customer === undefined || result !== null || reply !== null) return false;
      open = customer;
      return true;
    },

    takeEvents(): readonly SupportEvent[] {
      const taken = events;
      events = [];
      return taken;
    },

    leave: () => result ?? end(false),
  };
}
