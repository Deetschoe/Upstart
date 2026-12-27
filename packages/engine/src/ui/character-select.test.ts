import { describe, expect, it } from 'vitest';

import { sanitisePlayerName } from '@grandfun/shared';

import { handleDisplayName, randomPlayerName } from './character-select.js';

describe('handleDisplayName', () => {
  it('wears the handle with one @, whether or not the provider sent one', () => {
    expect(handleDisplayName({ handle: 'deetschoe' })).toBe('@deetschoe');
    expect(handleDisplayName({ handle: '@deetschoe' })).toBe('@deetschoe');
  });

  it('refuses a handle the street name rule refuses', () => {
    expect(handleDisplayName({ handle: '' })).toBeNull();
    expect(handleDisplayName({ handle: 'x'.repeat(40) })).toBeNull();
  });
});

describe('choosing without a keyboard', () => {
  it('makes names the street accepts, from either end of the list', () => {
    for (const roll of [0, 0.5, 0.999999, 1]) {
      const name = randomPlayerName(() => roll);
      expect(sanitisePlayerName(name)).toBe(name);
      expect(name.startsWith('@')).toBe(false);
    }
  });
});
