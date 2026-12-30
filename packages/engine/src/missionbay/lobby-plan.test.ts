import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { textWide } from './letters.js';
import { LOBBIES, quarters } from './lobby-plan.js';

interface Doors {
  readonly buildings: readonly { readonly door: { readonly x: number; readonly z: number } }[];
}

describe('the fronts of Mission Bay', () => {
  it('leaves the doors of the companies free', () => {
    const url = new URL('../../../../content/companies/companies.json', import.meta.url);
    const { buildings } = JSON.parse(readFileSync(url, 'utf8')) as Doors;
    for (const { name, front, x, z } of LOBBIES) {
      if (front === 'brick') continue;
      const half = textWide(name, 0.62) / 2;
      for (const { door } of buildings)
        expect(Math.hypot(door.x - x, door.z - z), name).toBeGreaterThan(half + 4);
    }
  });

  it('puts every one in a quarter, and nobody far from the rest of his', () => {
    const groups = quarters(LOBBIES, 330);
    expect(groups.flat()).toHaveLength(LOBBIES.length);
    expect(groups.length).toBeLessThan(18);
    for (const group of groups)
      for (const one of group)
        for (const other of group)
          expect(Math.hypot(one.x - other.x, one.z - other.z)).toBeLessThan(330);
  });
});
