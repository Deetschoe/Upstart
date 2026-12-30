import { describe, expect, it } from 'vitest';

import { tileGrid } from './menu-dress.js';

describe('tileGrid', () => {
  it('fills every row, however many tiles a mode has', () => {
    for (let count = 1; count <= 14; count += 1) {
      const { columns, first } = tileGrid(count);
      expect((count - 1 + first) % columns).toBe(0);
      expect(first).toBeGreaterThanOrEqual(1);
      expect(first).toBeLessThanOrEqual(columns);
    }
  });
});
