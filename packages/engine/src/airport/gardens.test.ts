import { describe, expect, it } from 'vitest';

import { GARDEN_BLOCKERS, TREES } from './gardens.js';
import { HEIGHTS } from './heights.js';
import { insideTerminal, localA, localB, TERMINALS } from './terminals.js';

const isBlocked = (x: number, z: number, room = 0.35): boolean =>
  GARDEN_BLOCKERS.some(
    ({ minX, maxX, minZ, maxZ }) =>
      x > minX - room && x < maxX + room && z > minZ - room && z < maxZ + room,
  );

describe('the corners beside Terminal 2', () => {
  it('leave the way to the tower free', () => {
    const foot = HEIGHTS.find(({ id }) => id === 'tower')?.foot;
    expect(foot).toBeDefined();
    if (foot === undefined) return;
    for (let x = 2550; x <= foot.x; x += 0.5) expect(isBlocked(x, foot.z)).toBe(false);
  });

  it('can be walked through from the pavement to what stands there', () => {
    for (let x = 2548; x < 2572; x += 0.5) expect(isBlocked(x, 17973)).toBe(false);
    for (let x = 2548; x < 2598; x += 0.5) expect(isBlocked(x, 18371)).toBe(false);
  });

  it('keep out of the buildings', () => {
    for (const { minX, maxX, minZ, maxZ } of GARDEN_BLOCKERS) {
      for (const [x, z] of [[minX, minZ], [maxX, minZ], [minX, maxZ], [maxX, maxZ]] as const) {
        expect(TERMINALS.some((t) => insideTerminal(t, localA(t, x, z), localB(t, x, z)))).toBe(false);
      }
    }
    expect(TREES.length).toBeGreaterThan(20);
  }); // prettier-ignore
});
