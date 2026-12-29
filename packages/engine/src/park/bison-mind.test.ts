import { describe, expect, it } from 'vitest';

import { dice } from '../places/sheet.js';
import { createHerd, type Act, type Herd, type Pasture } from './bison-mind.js';

const PASTURE: Pasture = {
  isIn: (x, z, margin) => Math.abs(x) < 60 - margin && Math.abs(z) < 40 - margin,
  middle: [0, 0],
  spreadM: 28,
  dust: [15, 12],
  post: [-20, -12],
};
const run = (herd: Herd, seconds: number, isNight = false, each?: () => void): void => {
  for (let i = 0; i < seconds * 10; i += 1) {
    herd.step(0.1, isNight);
    each?.();
  }
};

describe('the bison', () => {
  it('stay inside their fence and out of one another, for an hour', () => {
    const herd = createHerd(PASTURE, dice(1));
    let nearest = Infinity;
    run(herd, 3600, false, () => {
      for (const one of herd.all) {
        expect(PASTURE.isIn(one.x, one.z, 1.5)).toBe(true);
        for (const other of herd.all)
          if (other.id > one.id && one.act !== 'lie' && other.act !== 'lie')
            nearest = Math.min(nearest, Math.hypot(one.x - other.x, one.z - other.z));
      }
    });
    expect(nearest).toBeGreaterThan(0.7);
  });

  it('do a little of everything in the course of it', () => {
    const herd = createHerd(PASTURE, dice(2));
    const seen = new Set<Act>();
    run(herd, 1800, false, () => herd.all.forEach((one) => seen.add(one.act)));
    for (const act of ['graze', 'walk', 'stand', 'lie', 'wallow', 'scratch'] as const)
      expect(seen).toContain(act);
  });

  it('lie down at night', () => {
    const herd = createHerd(PASTURE, dice(3));
    run(herd, 300);
    let lying = 0;
    let looks = 0;
    run(herd, 600, true, () => {
      looks += herd.all.length;
      lying += herd.all.filter(({ act }) => act === 'lie').length;
    });
    expect(lying / looks).toBeGreaterThan(0.4);
  });

  it('come to a whistle, and stay for the hay until it is gone', () => {
    const herd = createHerd(PASTURE, dice(4));
    run(herd, 20);
    expect(herd.call(30, 30)).toBeGreaterThan(0);
    herd.feed(30, 30);
    let most = 0;
    run(herd, 150, false, () => {
      most = Math.max(most, herd.all.filter(({ act }) => act === 'eat').length);
    });
    expect(most).toBeGreaterThan(1);
    expect(herd.hay).toBeNull();
    expect(herd.all.every(({ act }) => act !== 'eat')).toBe(true);
  });
});
