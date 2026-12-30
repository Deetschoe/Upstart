import { existsSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { isOpenLawn } from './open-lawns.js';
import { decodeFurniture, SF_FURNITURE } from './sf-furniture.js';

const content = (name: string): string =>
  new URL(`../../../../content/sf/${name}`, import.meta.url).pathname;

describe('isOpenLawn', () => {
  it('knows the lawns that are bare in reality, and where they end', () => {
    expect(isOpenLawn(-1060, -2820)).toBe(true);
    expect(isOpenLawn(-3440, -2415)).toBe(true);
    expect(isOpenLawn(-1776, 1545)).toBe(true);
    expect(isOpenLawn(-5300, 4760)).toBe(true);
    // The wood above the concert meadow, and the garden of Lafayette Park.
    expect(isOpenLawn(-5300, 4690)).toBe(false);
    expect(isOpenLawn(-749, -1411)).toBe(false);
  });

  it.skipIf(!existsSync(content('furniture.bin')))('has no grove on any of them', async () => {
    for (const name of ['furniture.bin', 'outer/furniture.bin']) {
      const file = new Uint8Array(readFileSync(content(name))).buffer;
      const { cols, rows, first, x, z } = await decodeFurniture(file);
      const from = first[SF_FURNITURE.parkTree * cols * rows]!;
      const to = first[(SF_FURNITURE.cypress + 1) * cols * rows]!;
      const trees = Array.from({ length: to - from }, (_, at) => [x[from + at]!, z[from + at]!]);
      expect(trees.length).toBeGreaterThan(1000);
      // A tree is packed to half a metre, and those at the edge may be over it.
      const isWellIn = ([px, pz]: readonly number[]): boolean =>
        [-1, 1].every((by) => isOpenLawn(px! + by, pz!) && isOpenLawn(px!, pz! + by));
      expect(trees.filter(isWellIn)).toEqual([]);
    }
  });
});
