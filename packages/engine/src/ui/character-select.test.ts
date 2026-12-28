import { describe, expect, it } from 'vitest';

import { sanitisePlayerName } from '@upstart/shared';

import { randomPlayerName } from './character-select.js';

describe('choosing without a keyboard', () => {
  it('makes names the street accepts, from either end of the list', () => {
    for (const roll of [0, 0.5, 0.999999, 1]) {
      const name = randomPlayerName(() => roll);
      expect(sanitisePlayerName(name)).toBe(name);
      expect(name.startsWith('@')).toBe(false);
    }
  });
});
