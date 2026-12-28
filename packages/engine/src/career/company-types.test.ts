import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { COMPANY_TYPE_IDS, companyTypeOf, isSorted } from './company-types.js';

interface Listed {
  readonly name: string;
  readonly industry: string;
}

const { companies } = JSON.parse(
  readFileSync(new URL('../../../../content/companies/companies.json', import.meta.url), 'utf8'),
) as { readonly companies: readonly Listed[] };

describe('the kinds of company on the map', () => {
  it('has a place for every industry in the catalogue', () => {
    const lost = companies.filter(({ industry }) => !isSorted(industry));
    expect(lost.map(({ name, industry }) => `${name}: ${industry}`)).toEqual([]);
  });

  it('has no kind that is empty, and none that is most of them', () => {
    for (const type of COMPANY_TYPE_IDS) {
      const count = companies.filter(({ industry }) => companyTypeOf(industry) === type).length;
      expect(count, type).toBeGreaterThan(5);
      expect(count, type).toBeLessThan(companies.length / 3);
    }
  });

  it('puts a word nobody has sorted with the rest', () => {
    expect(isSorted('Alchemy')).toBe(false);
    expect(companyTypeOf('Alchemy')).toBe('other');
  });
});
