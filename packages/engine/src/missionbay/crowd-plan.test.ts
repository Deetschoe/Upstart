import { describe, expect, it } from 'vitest';

import { BOX } from './bay-plan.js';
import { isEvening, POSTS, TRAILS, WAYS } from './crowd-plan.js';

describe('the people of Mission Bay', () => {
  it('has a way for everybody who is under way', () => {
    const ways = new Set(TRAILS.map(({ way }) => way));
    for (const liked of Object.values(WAYS))
      for (const way of liked) expect(ways.has(way)).toBe(true);
  });

  it('keeps everybody in Mission Bay, and nobody inside of somebody else', () => {
    const all = [
      ...POSTS.map(({ x, z }) => [x, z] as const),
      ...TRAILS.flatMap(({ line }) => line),
    ];
    for (const [x, z] of all) {
      expect(x).toBeGreaterThan(BOX.minX);
      expect(x).toBeLessThan(BOX.maxX);
      expect(z).toBeGreaterThan(BOX.minZ);
      expect(z).toBeLessThan(BOX.maxZ);
    }
    POSTS.forEach((one, i) => {
      for (const other of POSTS.slice(i + 1))
        expect(Math.hypot(one.x - other.x, one.z - other.z)).toBeGreaterThan(0.75);
    });
  });

  it('brings the fans out for the evening, and only then', () => {
    expect([9, 12, 16.9].map((hour) => isEvening(hour * 60))).toEqual([false, false, false]);
    expect([17, 21, 23.9, 0.2].map((hour) => isEvening(hour * 60))).toEqual([true, true, true, true]); // prettier-ignore
    expect(POSTS.filter(({ by }) => by === 'fan').every(({ when }) => when === 'evening')).toBe(true); // prettier-ignore
  });
});
