import { describe, expect, it } from 'vitest';

import { CITY } from './fixture.js';
import { median, playCareer, PLAYERS, type Habits, type Played60 } from './sim.js';

const SEEDS = 200;
/** Two hundred careers of sixty days take a few seconds, and longer on a busy machine. */
const PLAY_MS = 60_000;

const played = new Map<string, readonly Played60[]>();
/** Sixty days of one kind of player for every seed, once. Three rents take ninety. */
function careers(name: Habits['name'], days = 60): readonly Played60[] {
  const known = played.get(`${name} ${days}`);
  if (known) return known;
  const habits = PLAYERS.find((one) => one.name === name);
  if (!habits) throw new Error(`Nobody plays ${name}.`);
  const all = Array.from({ length: SEEDS }, (_, seed) => playCareer(CITY, habits, seed + 1, days));
  played.set(`${name} ${days}`, all);
  return all;
}

const share = (all: readonly Played60[], is: (one: Played60) => boolean): number =>
  all.filter(is).length / all.length;

describe('sixty days', { timeout: PLAY_MS }, () => {
  it('lets a careful player start a company, not too soon', () => {
    const all = careers('careful');
    expect(share(all, ({ couldFoundOn }) => couldFoundOn !== null)).toBe(1);
    const day = median(all.map(({ couldFoundOn }) => couldFoundOn ?? 99));
    expect(day).toBeGreaterThanOrEqual(18);
    expect(day).toBeLessThanOrEqual(45);
    expect(share(all, ({ missedWeeks }) => missedWeeks === 0)).toBeGreaterThan(0.95);
  });

  it('lets an average player make rent', () => {
    const all = careers('average');
    expect(share(all, ({ missedWeeks }) => missedWeeks === 0)).toBeGreaterThan(0.8);
    expect(share(all, ({ owed }) => owed === 0)).toBeGreaterThan(0.95);
  });

  it('lets a careless player struggle, and get out of it again', () => {
    // The second rent is on day 56. Four days are no time to pay it back in.
    const all = careers('careless', 90);
    expect(median(all.map(({ missedWeeks }) => missedWeeks))).toBeGreaterThanOrEqual(1);
    expect(share(all, ({ missedWeeks }) => missedWeeks > 0)).toBeGreaterThan(0.9);
    const struggled = all.filter(({ missedWeeks }) => missedWeeks > 0);
    expect(share(struggled, ({ recovered }) => recovered > 0)).toBeGreaterThan(0.9);
    expect(share(all, ({ couldFoundOn }) => couldFoundOn === null)).toBeGreaterThan(0.9);
  });

  it('keeps the three apart', () => {
    const [careful, average, careless] = (['careful', 'average', 'careless'] as const).map((name) =>
      median(careers(name).map(({ dollars }) => dollars)),
    );
    expect(careful).toBeGreaterThan(average ?? 0);
    expect(average).toBeGreaterThan(careless ?? 0);
  });
});

describe('a hundred and sixty days', { timeout: PLAY_MS }, () => {
  it('take a careful player through a company and out at the other end', () => {
    const [careful] = PLAYERS;
    if (!careful) throw new Error('Nobody plays.');
    const all = Array.from({ length: 25 }, (_, seed) =>
      playCareer(CITY, careful, seed + 1, 160, true),
    );
    for (const { company, badgeOn, couldFoundOn, mornings } of all) {
      expect(couldFoundOn).not.toBeNull();
      expect(company).not.toBeNull();
      expect(company).not.toContain('Founded on');
      // The badge is handed over once the company is behind them, and life goes on after it.
      expect(badgeOn).toBeGreaterThan((couldFoundOn ?? 0) + 14);
      expect(mornings).toHaveLength(160);
    }
    // Quitting costs more than the company pays, and still nearly everybody keeps the room.
    expect(share(all, ({ missedWeeks }) => missedWeeks <= 3)).toBeGreaterThan(0.8);
  });
});
