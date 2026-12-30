import { describe, expect, it } from 'vitest';

import { PLATFORMS, STOPS, TRAIN_M, TRAIN_WIDE_M, WAY } from './bay-plan.js';
import { nearestTo, onLine } from './line.js';
import { createTramMind } from './tram-mind.js';

const STEP_S = 0.05;
const clear = (): number => Infinity;
const spot = { x: 0, z: 0, yaw: 0 };

describe('the way of the T', () => {
  it('has a train stand at its end exactly where one stands that has just turned round', () => {
    for (const m of [0, 10, 20, TRAIN_M]) {
      const back = { ...onLine(WAY, WAY.longM - m, 0, spot) };
      const start = { ...onLine(WAY, m, 0, spot) };
      expect(Math.hypot(back.x - start.x, back.z - start.z)).toBeLessThan(0.6);
    }
  });

  it('stops at every platform, and twice at the island by the arena', () => {
    const names = STOPS.map(({ name }) => name);
    expect(names).toEqual([
      'MISSION ROCK',
      'UCSF / CHASE CENTER',
      'MARIPOSA',
      'MARIPOSA',
      'UCSF / CHASE CENTER',
      'MISSION ROCK',
      '4TH & KING',
    ]);
  });

  it('runs clear of every platform', () => {
    for (const { from, to, wideM } of PLATFORMS)
      for (let t = 0; t <= 1; t += 0.1) {
        const [x, z] = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
        expect(nearestTo(WAY, x, z).awayM - wideM / 2 - TRAIN_WIDE_M / 2).toBeGreaterThan(0.03);
      }
  });
});

describe('the trains', () => {
  it('go round for hours without one running into another', () => {
    const mind = createTramMind(WAY, STOPS, TRAIN_M, 4);
    const seen = mind.trains.map(() => new Set<number>());
    for (let t = 0; t < 3600 * 2; t += STEP_S) {
      mind.step(STEP_S, clear);
      const order = [...mind.trains].sort((one, two) => one.s - two.s);
      for (let i = 0; i + 1 < order.length; i += 1)
        expect(order[i + 1]!.s - order[i]!.s).toBeGreaterThan(TRAIN_M + 5);
      // Nobody comes in while somebody is still on his way out on the same rails.
      const [first, last] = [order[0]!, order[order.length - 1]!];
      if (last.s > WAY.longM - 140) expect(first.s).toBeGreaterThan(TRAIN_M + 90);
      mind.trains.forEach((train, i) => {
        if (train.dwellS > 0) seen[i]!.add(train.next);
      });
    }
    for (const stops of seen) expect(stops.size).toBe(STOPS.length);
  });

  it('stop for whoever is on the rails, and go on when they have gone', () => {
    const mind = createTramMind(WAY, STOPS, TRAIN_M, 1);
    const [train] = mind.trains;
    const somebodyAt = train!.s + 120;
    const free = (): number => somebodyAt - train!.s;
    for (let t = 0; t < 120; t += STEP_S) mind.step(STEP_S, free);
    expect(train!.s).toBeLessThan(somebodyAt - 1);
    expect(train!.mps).toBeLessThan(0.1);
    const stood = train!.s;
    for (let t = 0; t < 30; t += STEP_S) mind.step(STEP_S, clear);
    expect(train!.s).toBeGreaterThan(stood + 30);
  });

  it('take the bends slowly', () => {
    const { limitAt } = createTramMind(WAY, STOPS, TRAIN_M, 1);
    const { s } = nearestTo(WAY, 2764.6, 1889.1);
    expect(limitAt(s)).toBeLessThan(5);
    expect(limitAt(nearestTo(WAY, 2597.7, 750).s)).toBeGreaterThan(9);
  });
});
