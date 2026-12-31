/** Who plays whom on the big screen: the crew among themselves, or the player against them. */

import { newRally, playAs, stepRally, type Rally, type RallyEvent } from './rally.js';

export interface Contender {
  readonly name: string;
  readonly colour: string;
  readonly skill: number;
}

/** Weakest first. The same people who sit at the desks and on the sofa. */
export const CREW: readonly Contender[] = Object.freeze([
  { name: 'Bo', colour: '#5fd8c8', skill: 0.3 },
  { name: 'Kwabena', colour: '#ffd166', skill: 0.55 },
  { name: 'Yuna', colour: '#ff9ad8', skill: 0.6 },
  { name: 'Ximena', colour: '#8f9bff', skill: 0.8 },
]);
export const YOU: Contender = Object.freeze({ name: 'You', colour: '#f4f2ff', skill: 0 });
/** Whom the player has to beat for the cup. */
export const LADDER: readonly number[] = Object.freeze([0, 1, 3]);

const NEXT_AFTER_S = 2.4;

/** `out` and `cup` wait for the player. After `through` the next one comes by itself. */
export type CupStage = 'watching' | 'playing' | 'through' | 'out' | 'cup';

export interface Cup {
  readonly rally: Rally;
  readonly sides: readonly [Contender, Contender];
  readonly stage: CupStage;
  /** How many the player has beaten, and so whom he meets next. */
  readonly round: number;
  /** Takes a pad and starts at the bottom. */
  join(): void;
  /** Puts it down. The others go on without him. */
  leave(): void;
  /** `move`: what the player does with his bat, -1 up, 1 down. */
  step(deltaS: number, move: number): RallyEvent | null;
}

export function createCup(random: () => number): Cup {
  let rally = newRally(random);
  let sides: readonly [Contender, Contender];
  let stage: CupStage = 'watching';
  let round = 0;
  let restS = 0;

  const crew = (index: number): Contender => {
    const one = CREW[index];
    if (one === undefined) throw new Error(`nobody at ${String(index)}`);
    return one;
  };
  function pair(): readonly [Contender, Contender] {
    const first = Math.floor(random() * CREW.length);
    const second = (first + 1 + Math.floor(random() * (CREW.length - 1))) % CREW.length;
    return [crew(first), crew(second)];
  }
  function begin(next: CupStage, who: readonly [Contender, Contender]): void {
    stage = next;
    sides = who;
    rally = newRally(random);
    restS = NEXT_AFTER_S;
  }
  const meetNext = (): void => {
    begin('playing', [YOU, crew(LADDER[round] ?? 0)]);
  };
  sides = pair();

  function finish(): void {
    if (stage !== 'playing') return;
    if (rally.winner !== 0) stage = 'out';
    else {
      round += 1;
      stage = round === LADDER.length ? 'cup' : 'through';
    }
  }

  return {
    get rally() {
      return rally;
    },
    get sides() {
      return sides;
    },
    get stage() {
      return stage;
    },
    get round() {
      return round;
    },
    join(): void {
      round = 0;
      meetNext();
    },
    leave(): void {
      round = 0;
      begin('watching', pair());
    },
    step(deltaS, move): RallyEvent | null {
      if (rally.winner !== null) {
        restS -= deltaS;
        if (restS > 0) return null;
        if (stage === 'watching') begin('watching', pair());
        else if (stage === 'through') meetNext();
        return null;
      }
      const [left, right] = sides;
      const mine = left === YOU ? move : playAs(rally, 0, left.skill);
      const event = stepRally(rally, [mine, playAs(rally, 1, right.skill)], deltaS, random);
      if (event === 'won') finish();
      return event;
    },
  };
}
