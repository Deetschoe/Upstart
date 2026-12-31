import { describe, expect, it } from 'vitest';

import { isSameSpace } from './name-tags.js';

describe('a name over a head', () => {
  const street = { y: 15, isUnder: false };
  const platform = { y: 2, isUnder: true };

  it('does not come through the pavement, from either side', () => {
    expect(isSameSpace(street, platform)).toBe(false);
    expect(isSameSpace(platform, street)).toBe(false);
  });

  it('is there for whoever is up or down there as well', () => {
    expect(isSameSpace(street, { y: 80, isUnder: false })).toBe(true);
    expect(isSameSpace(platform, { y: 8, isUnder: true })).toBe(true);
  });

  it('does not come out of a train or a room far below', () => {
    expect(isSameSpace(platform, { y: -40, isUnder: true })).toBe(false);
  });
});
