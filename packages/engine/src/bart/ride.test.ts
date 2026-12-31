import { describe, expect, it } from 'vitest';

import { AIRPORT, BALBOA_PARK, DWELL_S, HALF_HOP_M, HALF_HOP_S, HOP_S } from './line.js';
import { ridingAt, stopsAt } from './ride.js';
import { aisleWalls, AISLE_M, inX, SEATS, SIDE_M } from './train-plan.js';

describe('a ride', () => {
  const start = stopsAt(4, 'south', 3);

  it('leaves one platform and comes to the next without a gap', () => {
    expect(ridingAt('south', 3, start + 5)).toMatchObject({ station: 4, offset: 0, to: 5 });
    const half = start + DWELL_S + HALF_HOP_S;
    expect(ridingAt('south', 3, half - 0.001)).toMatchObject({ station: 4 });
    expect(ridingAt('south', 3, half - 0.001)?.offset).toBeCloseTo(HALF_HOP_M, 0);
    expect(ridingAt('south', 3, half + 0.001)).toMatchObject({ station: 5 });
    expect(ridingAt('south', 3, half + 0.001)?.offset).toBeCloseTo(-HALF_HOP_M, 0);
    expect(ridingAt('south', 3, start + DWELL_S + HOP_S)).toMatchObject({ station: 5, offset: 0 });
  });

  it('is far from both for a while on the way to the airport', () => {
    const at = stopsAt(BALBOA_PARK, 'south', 3) + DWELL_S;
    expect(ridingAt('south', 3, at + 20)?.station).toBeNull();
    expect(ridingAt('south', 3, at + 40)?.station).toBe(AIRPORT);
  });

  it('is over when the empty train has gone at the end of the line', () => {
    const at = stopsAt(0, 'north', 2);
    expect(ridingAt('north', 2, at + 3)).toMatchObject({ station: 0, to: null });
    expect(ridingAt('north', 2, at + 60)).toBeNull();
  });
});

describe('the aisle of a train that goes', () => {
  /** How near its middle the two walls come. */
  const innerOf = (track: -1 | 1, share: number): number[] =>
    aisleWalls(track, share).map(({ ax, half }) => Math.abs(inX(track, ax)) - half);

  it.each([-1, 1] as const)('moves whoever stands from the doors inwards, on track %i', (track) => {
    for (const inner of innerOf(track, 0)) expect(inner).toBeCloseTo(SIDE_M);
    for (const inner of innerOf(track, 1)) expect(inner).toBeCloseTo(AISLE_M);
    const middles = aisleWalls(track, 1).map(({ ax }) => Math.abs(inX(track, ax)));
    // Whoever stands against a side is still on the inner half of the wall, so it pushes them in.
    for (const middle of middles) expect(middle).toBeGreaterThan(SIDE_M - 0.35);
  });

  it('leaves a seat within reach', () => {
    const near = Math.min(...SEATS.map(({ x }) => Math.abs(Math.abs(x) - (AISLE_M - 0.35))));
    expect(near).toBeLessThan(0.95);
  });
});
