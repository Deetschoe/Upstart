import { describe, expect, it } from 'vitest';

import { lotsOf } from './plan.js';
import { APART_M, nameOver } from './shop-names.js';

describe('the names over the shops', () => {
  const signs = lotsOf().flatMap((lot) => {
    const name = nameOver(lot);
    const [a, b] = lot.corners;
    if (name === null || a === undefined || b === undefined) return [];
    return [{ name, u: (a[0] + b[0]) / 2, v: (a[1] + b[1]) / 2 }];
  });

  it('never hang twice in sight of each other', () => {
    expect(signs.length).toBeGreaterThan(40);
    for (const [n, one] of signs.entries()) {
      for (const other of signs.slice(n + 1)) {
        if (one.name !== other.name) continue;
        expect(Math.hypot(one.u - other.u, one.v - other.v), one.name).toBeGreaterThan(APART_M);
      }
    }
  });
});
