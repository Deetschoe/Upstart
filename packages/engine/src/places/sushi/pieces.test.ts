import { describe, expect, it } from 'vitest';

import { PlaceBuilder } from '../place-builder.js';
import { SUSHI_KINDS } from './kinds.js';
import { biteOf, BOARD_TOP_M, piecesOf, served } from './pieces.js';
import { RAW_DATA } from './raw-data.js';

describe('what the sushi shop makes', () => {
  it.each(SUSHI_KINDS)('%s leaves the board a piece at a time', (kind) => {
    const b = new PlaceBuilder();
    const left: number[] = [];
    served(b, kind, (pieces) => {
      left[pieces] = b.triangles;
    });
    expect(left).toHaveLength(piecesOf(kind) + 1);
    // The board stays to the end, and every piece on it can be seen to go.
    expect(left[0]).toBeGreaterThan(0);
    left.reduce((fewer, more) => {
      expect(more).toBeGreaterThan(fewer);
      return more;
    });
    expect(b.triangles).toBeLessThan(6000);
  });

  it.each(SUSHI_KINDS)('%s is picked up where it lies', (kind) => {
    for (let i = 0; i < piecesOf(kind); i += 1) {
      const b = new PlaceBuilder();
      const [x, y, z] = biteOf(b, kind, i);
      expect(b.triangles).toBeGreaterThan(0);
      expect(y).toBeGreaterThanOrEqual(BOARD_TOP_M);
      expect(Math.hypot(x, z)).toBeLessThan(0.5);
    }
  });

  it('is all on the menu, once', () => {
    expect(RAW_DATA.menu.map(({ art }) => art)).toEqual([...SUSHI_KINDS]);
  });
});
