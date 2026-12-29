import { describe, expect, it } from 'vitest';

import { createLine, type Line, type LineRules, type Spot } from './line.js';

const RULES: LineRules = {
  eye: { u: -0.8, v: 1 },
  first: { u: -0.55, v: -1.35 },
  stepM: 0.95,
  marvel: { u: -1.3, v: 2.1 },
  talk: [
    { u: -0.75, v: 3.6 },
    { u: 0.35, v: 3.3 },
    { u: 0.8, v: 4.4 },
    { u: -0.3, v: 4.8 },
    { u: -1, v: 5.3 },
  ],
  round: [
    { u: 9.5, v: 5.6 },
    { u: 9.6, v: -11.6 },
    { u: 0.9, v: -12.4 },
  ],
  at: { u: 0, v: 0.6 },
};
const TICK = 1 / 30;

/** Runs it with a player who goes where they are told to at a walk. */
function run(line: Line, forS: number, player: { u: number; v: number } | null, each?: () => void) {
  for (let s = 0; s < forS; s += TICK) {
    const to: Spot | null = line.playerSpot;
    if (player !== null && to !== null) {
      const far = Math.hypot(to.u - player.u, to.v - player.v);
      const by = Math.min(1, (1.4 * TICK) / Math.max(far, 0.001));
      player.u += (to.u - player.u) * by;
      player.v += (to.v - player.v) * by;
    }
    line.step(TICK, player);
    each?.();
  }
}

describe('the line at the telescope', () => {
  it('always has five to nine people in it', () => {
    const line = createLine(12, RULES);
    run(line, 30, null);
    const seen: number[] = [];
    run(line, 900, null, () => seen.push(line.waiting));
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(5);
    expect(Math.max(...seen)).toBeLessThanOrEqual(9);
  });

  it('lets one look at a time, and everybody in the end', () => {
    const line = createLine(12, RULES);
    const looked = new Set<number>();
    run(line, 240, null, () => {
      const looking = line.people.flatMap(({ doing }, n) => (doing === 'looks' ? [n] : []));
      expect(looking.length).toBeLessThanOrEqual(1);
      for (const n of looking) looked.add(n);
    });
    expect(looked.size).toBe(12);
  });

  it('brings the player to the telescope within two minutes, and waits for them there', () => {
    const line = createLine(12, RULES);
    run(line, 60, null);
    const player = { ...line.end };
    line.join();
    expect(line.place).toBeGreaterThanOrEqual(4);
    let tookS = 0;
    run(line, 130, player, () => {
      if (!line.isPlayersTurn) tookS += TICK;
    });
    expect(tookS).toBeLessThan(115);
    expect(line.isPlayersTurn).toBe(true);
    expect(line.people.some(({ doing }) => doing === 'looks')).toBe(false);
    line.leave();
    let hasNext = false;
    run(line, 6, null, () => {
      hasNext ||= line.people.some(({ doing }) => doing === 'looks');
    });
    expect(line.isPlayersTurn).toBe(false);
    expect(hasNext).toBe(true);
  });

  it('closes up behind a player who has had enough', () => {
    const line = createLine(12, RULES);
    line.join();
    line.join();
    const long = line.waiting;
    line.leave();
    expect(line.waiting).toBe(long - 1);
    expect(line.playerSpot).toBeNull();
  });

  it('goes on without a player who does not come up', () => {
    const line = createLine(12, RULES);
    line.join();
    const player = { u: 0, v: 0 };
    run(line, 110, player, () => {
      // Stuck behind something just before the telescope.
      if (line.isPlayersTurn) Object.assign(player, { u: -4, v: -4 });
    });
    run(line, 40, null);
    expect(line.isPlayersTurn).toBe(false);
  });
});
