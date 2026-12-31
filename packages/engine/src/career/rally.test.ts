import { describe, expect, it } from 'vitest';

import { dice } from '../places/sheet.js';
import {
  BALL_R,
  BAT,
  COURT,
  landing,
  newRally,
  playAs,
  POINTS_TO_WIN,
  stepRally,
} from './rally.js';
import { createCup, CREW, LADDER, YOU, type Cup } from './rally-cup.js';

const FRAME_S = 1 / 60;

/** Who wins of `games` between two of that skill, as a share for the first. */
function share(first: number, second: number, games: number): number {
  const random = dice(11);
  let won = 0;
  for (let game = 0; game < games; game += 1) {
    const rally = newRally(random);
    for (let frame = 0; rally.winner === null && frame < 60 * 600; frame += 1) {
      stepRally(rally, [playAs(rally, 0, first), playAs(rally, 1, second)], FRAME_S, random);
    }
    expect(rally.winner).not.toBeNull();
    if (rally.winner === 0) won += 1;
  }
  return won / games;
}

/** Plays until something the player has to answer, with him as good as `skill`. */
function playCup(cup: Cup, skill: number): void {
  for (let frame = 0; frame < 60 * 900; frame += 1) {
    if (cup.stage === 'out' || cup.stage === 'cup') return;
    cup.step(FRAME_S, playAs(cup.rally, 0, skill));
  }
}

describe('a rally', () => {
  it('waits a moment before the ball is let go', () => {
    const random = dice(1);
    const rally = newRally(random);
    const { x } = rally;
    stepRally(rally, [0, 0], 0.05, random);
    expect(rally.x).toBe(x);
  });

  it('keeps the ball and the bats on the court, however long a frame takes', () => {
    const random = dice(5);
    const rally = newRally(random);
    for (let i = 0; i < 4000 && rally.winner === null; i += 1) {
      const moves = [Math.sin(i / 7), playAs(rally, 1, 1)] as const;
      stepRally(rally, moves, i % 9 === 0 ? 3 : FRAME_S, random);
      expect(rally.y).toBeGreaterThanOrEqual(BALL_R);
      expect(rally.y).toBeLessThanOrEqual(COURT.h - BALL_R);
      for (const bat of rally.bats) {
        expect(bat).toBeGreaterThanOrEqual(BAT.half);
        expect(bat).toBeLessThanOrEqual(COURT.h - BAT.half);
      }
    }
    expect(rally.winner).not.toBeNull();
  });

  it('knows where the ball comes down, off the walls too', () => {
    const rally = newRally(dice(3));
    Object.assign(rally, { x: 0.8, y: 0.9, vx: -1, vy: 1, waitS: 0 });
    const expected = landing(rally, 0);
    rally.bats[0] = expected;
    let event = null;
    for (let i = 0; i < 300 && event !== 'hit' && event !== 'point'; i += 1) {
      event = stepRally(rally, [0, 0], 1 / 120, dice(3));
      if (event !== 'hit') expect(rally.score[1]).toBe(0);
    }
    expect(event).toBe('hit');
  });

  it('goes to whoever has three points first, and stops there', () => {
    const random = dice(8);
    const rally = newRally(random);
    // Nobody at the left bat.
    rally.bats[0] = BAT.half;
    for (let i = 0; i < 60 * 300 && rally.winner === null; i += 1) {
      stepRally(rally, [-1, playAs(rally, 1, 0.9)], FRAME_S, random);
    }
    expect(rally.winner).toBe(1);
    expect(rally.score[1]).toBe(POINTS_TO_WIN);
    expect(stepRally(rally, [0, 0], 1, random)).toBeNull();
  });

  it('is won more often by whoever is better', () => {
    expect(share(0.8, 0.3, 60)).toBeGreaterThan(0.7);
    expect(share(0.3, 0.8, 60)).toBeLessThan(0.3);
  });
});

describe('somebody who only holds the pad', () => {
  it('beats nobody, not even the weakest of them', () => {
    const weakest = CREW[0]?.skill ?? 0;
    const random = dice(21);
    let won = 0;
    for (let game = 0; game < 60; game += 1) {
      const rally = newRally(random);
      while (rally.winner === null) {
        stepRally(rally, [0, playAs(rally, 1, weakest)], FRAME_S, random);
      }
      if (rally.winner === 0) won += 1;
    }
    expect(won).toBeLessThan(3);
  });

  it('is played as before as soon as the bat moves', () => {
    const rally = newRally(dice(3));
    for (let i = 0; i < 240; i += 1) stepRally(rally, [0, 0], FRAME_S, dice(3));
    expect(rally.restS[0]).toBeGreaterThan(3);
    stepRally(rally, [0.2, 0], FRAME_S, dice(3));
    expect(rally.restS[0]).toBe(0);
  });
});

describe('the tournament', () => {
  it('goes on by itself, one pair after another', () => {
    const cup = createCup(dice(2));
    const pairs = new Set<string>();
    for (let i = 0; i < 60 * 600; i += 1) {
      cup.step(FRAME_S, 0);
      const [left, right] = cup.sides;
      expect(left).not.toBe(right);
      pairs.add(`${left.name} ${right.name}`);
    }
    expect(cup.stage).toBe('watching');
    expect(pairs.size).toBeGreaterThan(2);
  });

  it('has the player against everybody on the ladder, weakest first, and then a cup', () => {
    const cup = createCup(dice(4));
    const met: string[] = [];
    for (let tries = 0; tries < 40 && cup.stage !== 'cup'; tries += 1) {
      cup.join();
      expect(cup.sides[0]).toBe(YOU);
      expect(cup.round).toBe(0);
      playCup(cup, 1);
    }
    expect(cup.stage).toBe('cup');
    expect(cup.round).toBe(LADDER.length);
    for (const index of LADDER) met.push(CREW[index]?.name ?? '');
    expect(cup.sides[1].name).toBe(met.at(-1));
  });

  it('is over for the player with the first game lost, and goes on without him', () => {
    const cup = createCup(dice(6));
    cup.join();
    for (let i = 0; i < 60 * 300 && cup.stage === 'playing'; i += 1) cup.step(FRAME_S, -1);
    expect(cup.stage).toBe('out');
    cup.step(30, 0);
    expect(cup.stage).toBe('out');
    cup.leave();
    expect(cup.stage).toBe('watching');
    expect(cup.sides).not.toContain(YOU);
  });
});
