import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { COMPANY_TRADES, hasTrade, tradeOf } from './company-trade.js';
import type { CompanyCatalogue } from './company.js';

const { companies } = JSON.parse(
  readFileSync(new URL('../../../content/companies/companies.json', import.meta.url), 'utf8'),
) as CompanyCatalogue;

describe('the trade of a company', () => {
  it('is decided for every word in the catalogue', () => {
    expect(companies.filter(({ industry }) => !hasTrade(industry)).map(({ id }) => id)).toEqual([]);
  });

  it('is what people do with it where the word says little', () => {
    const discord = companies.find(({ id }) => id === 'discord');
    expect(discord && tradeOf(discord)).toBe('games');
  });

  it('leaves no trade without a company', () => {
    const used = new Set(companies.map(tradeOf));
    expect(COMPANY_TRADES.filter((trade) => !used.has(trade))).toEqual([]);
  });
});
