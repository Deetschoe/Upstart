import { describe, expect, it } from 'vitest';

import { AIRPORT, BALBOA_PARK, DWELL_S, HALF_HOP_M, HALF_HOP_S, HOP_S } from './line.js';
import { ridingAt, stopsAt } from './ride.js';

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
