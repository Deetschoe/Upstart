/**
 * One sitting with a coding agent: take the good diffs, refuse the slop, ship before the
 * battery goes.
 *
 * Pure rules. The panel draws what is here and passes on four buttons; time only moves when
 * {@link DiffRun.step} is told it has.
 */

import { SHARED_CARDS, type DiffCard, type Project } from './diff-cards.js';

/** Tests green enough that shipping is a decision and not a dare. */
export const SHIP_AT = 70;
const GOOD_GAIN = 7;
const STREAK_GAIN = 3;
const CATCH_GAIN = 4;
const SLOP_LOSS = 11;
/** Merged because nobody said no in time. Progress, of a sort. */
const DRIFT_GAIN = 4;
const SIP_S = 6;
const SIP_SPEED = 0.45;
const FREE_SIPS = 2;
const STREAK_PAY = 0.04;
const STREAK_PAY_MOST = 0.4;
const DEBT_COST = 6;
const PERFECT_BONUS = 1.25;
/** "Works on my machine", and the machine is off. */
const FLAT_SHARE = 0.2;

export type Verdict = 'took-good' | 'took-slop' | 'caught' | 'missed' | 'drifted' | 'slipped';

export interface Ruling {
  readonly verdict: Verdict;
  readonly card: DiffCard;
  /** Goes up by one each time, so the panel can tell a new one from an old one. */
  readonly number: number;
}

export type RunEnd = 'shipped' | 'flat';

export interface RunResult {
  readonly end: RunEnd;
  readonly dollars: number;
  readonly progress: number;
  readonly debt: number;
  readonly bestStreak: number;
}

export interface DiffRun {
  readonly project: Project;
  /** 0 to 100: how many tests are green. */
  readonly progress: number;
  /** 0 to 1. */
  readonly battery: number;
  readonly debt: number;
  readonly streak: number;
  readonly sips: number;
  /** Seconds of clear-headedness left from the last sip. */
  readonly calmS: number;
  readonly card: DiffCard;
  readonly next: DiffCard;
  /** How much of the card's time is left, 0 to 1. */
  readonly patience: number;
  readonly ruling: Ruling | null;
  readonly canShip: boolean;
  readonly result: RunResult | null;
  step(deltaS: number): void;
  decide(accept: boolean): void;
  sip(): boolean;
  /** One more cup on the desk, from wherever it came. */
  refill(): void;
  ship(): boolean;
}

export function payFor(
  project: Pick<Project, 'payDollars'>,
  score: Pick<RunResult, 'end' | 'progress' | 'debt' | 'bestStreak'>,
): number {
  const keen = 1 + Math.min(STREAK_PAY_MOST, score.bestStreak * STREAK_PAY);
  const clean = score.progress >= 100 && score.debt === 0 ? PERFECT_BONUS : 1;
  const share = score.end === 'flat' ? FLAT_SHARE : 1;
  const earned = project.payDollars * (score.progress / 100) * keen * clean * share;
  return Math.max(0, Math.round(earned - score.debt * DEBT_COST * share));
}

/** How many good ones, or bad ones, may come in a row. One more and it feels rigged. */
const ALIKE_MOST = 3;

/** Every card once before any comes back, and never a long run of one kind. */
function createDeck(project: Project, random: () => number): () => DiffCard {
  let pile: DiffCard[] = [];
  let last: DiffCard | null = null;
  let alike = 0;
  const shuffled = (cards: readonly DiffCard[]): DiffCard[] =>
    cards
      .map((card) => ({ card, order: random() }))
      .sort((a, b) => a.order - b.order)
      .map(({ card }) => card);
  const deal = (): DiffCard[] => {
    // The project's own jokes come first, being why it was picked, with everybody's in between.
    const [own, shared] = [shuffled(project.cards), shuffled(SHARED_CARDS)];
    return [
      ...own.flatMap((card, i) => [card, ...shared.slice(i, i + 1)]),
      ...shared.slice(own.length),
    ];
  };
  return () => {
    const kind = alike >= ALIKE_MOST ? last?.good : undefined;
    const fits = (card: DiffCard): boolean => card !== last && card.good !== kind;
    if (!pile.some(fits)) pile = [...pile, ...deal()];
    const [drawn] = pile.splice(pile.findIndex(fits), 1);
    if (drawn === undefined) throw new Error('There are no cards');
    alike = last?.good === drawn.good ? alike + 1 : 1;
    last = drawn;
    return drawn;
  };
}

export function createDiffRun(
  project: Project,
  options: { readonly random?: () => number } = {},
): DiffRun {
  const draw = createDeck(project, options.random ?? Math.random);
  const run = {
    progress: 0,
    leftS: project.batteryS,
    debt: 0,
    streak: 0,
    bestStreak: 0,
    sips: FREE_SIPS,
    calmS: 0,
    card: draw(),
    next: draw(),
    waitedS: 0,
    ruling: null as Ruling | null,
    result: null as RunResult | null,
  };

  const cardS = (): number => {
    const [first, last] = project.cardS;
    return first + (last - first) * (1 - run.leftS / project.batteryS);
  };

  const gain = (by: number): void => {
    run.progress = Math.min(100, Math.max(0, run.progress + by));
  };

  const rule = (verdict: Verdict): void => {
    run.ruling = { verdict, card: run.card, number: (run.ruling?.number ?? 0) + 1 };
    run.card = run.next;
    run.next = draw();
    run.waitedS = 0;
  };

  const credit = (): void => {
    run.streak += 1;
    run.bestStreak = Math.max(run.bestStreak, run.streak);
  };

  const takeSlop = (verdict: 'took-slop' | 'slipped'): void => {
    gain(-SLOP_LOSS);
    run.debt += 1;
    run.streak = 0;
    rule(verdict);
  };

  const end = (how: RunEnd): void => {
    const score = {
      end: how,
      progress: run.progress,
      debt: run.debt,
      bestStreak: run.bestStreak,
    };
    run.result = Object.freeze({ ...score, dollars: payFor(project, score) });
  };

  return {
    project,
    get progress() {
      return run.progress;
    },
    get battery() {
      return run.leftS / project.batteryS;
    },
    get debt() {
      return run.debt;
    },
    get streak() {
      return run.streak;
    },
    get sips() {
      return run.sips;
    },
    get calmS() {
      return run.calmS;
    },
    get card() {
      return run.card;
    },
    get next() {
      return run.next;
    },
    get patience() {
      return Math.max(0, 1 - run.waitedS / cardS());
    },
    get ruling() {
      return run.ruling;
    },
    get canShip() {
      return run.result === null && run.progress >= SHIP_AT;
    },
    get result() {
      return run.result;
    },

    step(deltaS): void {
      if (run.result !== null) return;
      run.leftS = Math.max(0, run.leftS - deltaS);
      run.waitedS += deltaS * (run.calmS > 0 ? SIP_SPEED : 1);
      run.calmS = Math.max(0, run.calmS - deltaS);
      if (run.leftS === 0) {
        end('flat');
        return;
      }
      if (run.waitedS < cardS()) return;
      // Nobody said no. The agent takes that as a yes, as agents do.
      if (run.card.good) {
        gain(DRIFT_GAIN);
        run.streak = 0;
        rule('drifted');
      } else {
        takeSlop('slipped');
      }
    },

    decide(accept): void {
      if (run.result !== null) return;
      if (run.card.good) {
        if (accept) {
          credit();
          gain(GOOD_GAIN + Math.min(STREAK_GAIN, run.streak - 1));
          rule('took-good');
        } else {
          run.streak = 0;
          rule('missed');
        }
      } else if (accept) {
        takeSlop('took-slop');
      } else {
        credit();
        gain(CATCH_GAIN);
        rule('caught');
      }
    },

    sip(): boolean {
      if (run.result !== null || run.sips === 0 || run.calmS > 0) return false;
      run.sips -= 1;
      run.calmS = SIP_S;
      return true;
    },

    refill(): void {
      run.sips += 1;
    },

    ship(): boolean {
      if (run.result !== null || run.progress < SHIP_AT) return false;
      end('shipped');
      return true;
    },
  };
}
