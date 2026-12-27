import { describe, expect, it } from 'vitest';

import { normaliseName } from './names.js';

describe('company names', () => {
  it.each([
    ['Acme, Inc.', 'acme'],
    ['ACME L.L.C.', 'acme'],
    ['Acme Company Inc', 'acme'],
    ["Levi's & Sons", 'levis and sons'],
    ['Café Labs', 'cafe labs'],
    ['Acme.co', 'acme'],
  ])('reads %s as %s', (name, plain) => {
    expect(normaliseName(name)).toBe(plain);
  });

  it('keeps names apart that only look alike', () => {
    expect(normaliseName('Focal')).not.toBe(normaliseName('Focal Systems'));
    expect(normaliseName('Acme AI')).not.toBe(normaliseName('Acme'));
  });

  it('does not take a whole name for a legal ending', () => {
    expect(normaliseName('Company')).toBe('company');
    expect(normaliseName('***')).toBe('');
  });
});
