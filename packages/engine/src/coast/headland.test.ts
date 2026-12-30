import { describe, expect, it } from 'vitest';

import { Steel } from '../bridge/steel.js';
import { HEADLAND } from './coast-plan.js';
import { buildHeadland } from './headland.js';

/** Edges of the rock that only one face has, by the middle of each. */
function openEdges(): readonly (readonly [x: number, y: number, z: number])[] {
  const steel = new Steel([0, 0, 0]);
  buildHeadland(steel);
  const { geometry } = steel.build();
  const at = geometry.getAttribute('position');
  const corner = (n: number): readonly [number, number, number] => {
    const k = geometry.index?.getX(n) ?? n;
    return [at.getX(k), at.getY(k), at.getZ(k)];
  };
  const key = (p: readonly number[]): string => p.map((value) => value.toFixed(2)).join(',');
  const edges = new Map<string, { count: number; middle: readonly [number, number, number] }>();
  for (let n = 0; n < (geometry.index?.count ?? at.count); n += 3) {
    for (const [i, j] of [
      [0, 1],
      [1, 2],
      [2, 0],
    ] as const) {
      const [a, b] = [corner(n + i), corner(n + j)];
      if (key(a) === key(b)) continue;
      const name = [key(a), key(b)].sort().join('|');
      const edge = edges.get(name) ?? { count: 0, middle: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] as const }; // prettier-ignore
      edges.set(name, { ...edge, count: edge.count + 1 });
    }
  }
  return [...edges.values()].filter(({ count }) => count === 1).map(({ middle }) => middle);
}

describe('the rock over the tunnel', () => {
  it('has no slits in its face for the daylight to come through', () => {
    const slits = openEdges().filter(
      ([x, y, z]) => y > 7.5 && z > HEADLAND.z1 - 2 && x > HEADLAND.x0 + 5 && x < HEADLAND.x1 - 5,
    );
    expect(slits).toEqual([]);
  });
});
