import { describe, expect, it } from 'vitest';

import { LOOP_S, planeAfter } from './planes.js';
import { RUNWAYS } from './site.js';
import { createTrain, LOOP_M, STOPS_M, trackAt } from './train.js';

const angleOf = ({ ax, az, bx, bz }: (typeof RUNWAYS)[number]): number =>
  Math.atan2(bz - az, bx - ax);

describe('the runways', () => {
  it('are two parallel pairs that cross', () => {
    expect(RUNWAYS.length).toBe(4);
    const angles = RUNWAYS.map(angleOf);
    const apart = (p: number, q: number): number => Math.abs(Math.sin(p - q));
    const groups = RUNWAYS.map(
      (_one, n) => angles.filter((it) => apart(it, angles[n] ?? 0) < 0.02).length,
    );
    expect(groups).toEqual([2, 2, 2, 2]);
    const names = RUNWAYS.flatMap((one) => one.names);
    expect([...names].sort()).toEqual(['01L', '01R', '10L', '10R', '19L', '19R', '28L', '28R']);
  });
});

describe('a plane', () => {
  it('comes down, rolls, taxis and goes again without a jump or a dive', () => {
    let last = planeAfter(0);
    for (let s = 0.1; s < LOOP_S - 0.1; s += 0.1) {
      const now = planeAfter(s);
      expect(now.up).toBeGreaterThanOrEqual(0);
      expect(Math.hypot(now.x - last.x, now.z - last.z)).toBeLessThan(14);
      expect(Math.abs(now.up - last.up)).toBeLessThan(3);
      const turn = Math.abs(Math.atan2(Math.sin(now.headingRad - last.headingRad), Math.cos(now.headingRad - last.headingRad))); // prettier-ignore
      expect(turn).toBeLessThan(0.2);
      last = now;
    }
  });
});

describe('the AirTrain', () => {
  it('stops at every station on its way round, and never jumps', () => {
    const train = createTrain();
    const stood = new Set<number>();
    let last = train.at;
    for (let s = 0; s < 600; s += 0.1) {
      train.update(0.1);
      const moved = (((train.at - last) % LOOP_M) + LOOP_M) % LOOP_M;
      expect(moved).toBeLessThan(2.5);
      if (moved < 1e-6) {
        STOPS_M.forEach((stop, n) => {
          if (Math.abs(stop - train.at) < 1.5) stood.add(n);
        });
      }
      last = train.at;
    }
    expect(stood.size).toBe(STOPS_M.length);
    const [p, q] = [trackAt(0), trackAt(LOOP_M - 0.01)];
    expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeLessThan(0.5);
  });
});
