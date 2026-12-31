/**
 * What a company's days are about: which colours and things its rooms have, what the people in
 * them talk about, and what work it has to give.
 *
 * The catalogue has about fifty words for it. They are sorted into these here, once, so that the
 * room, the talk and the work of one company always agree. A test fails when a new word is not
 * sorted.
 */

import type { CompanyRecord } from './company.js';

export const COMPANY_TRADES = [
  'games',
  'creative',
  'code',
  'cloud',
  'ai',
  'data',
  'security',
  'money',
  'health',
  'lab',
  'robots',
  'sky',
  'building',
  'delivery',
  'travel',
  'food',
  'style',
  'energy',
  'learning',
  'desk',
  'sales',
  'support',
  'hiring',
] as const;
export type CompanyTrade = (typeof COMPANY_TRADES)[number];

const INDUSTRIES: Readonly<Record<CompanyTrade, readonly string[]>> = Object.freeze({
  games: ['Games'],
  creative: ['Creators', 'Design tools', 'Photography', 'Publishing', 'Social'],
  code: ['Developer tools', 'Software services'],
  cloud: ['Infrastructure', 'Internet infrastructure'],
  ai: ['Artificial intelligence', 'Automation'],
  data: ['Analytics', 'Business data', 'Data'],
  security: ['Compliance', 'Privacy', 'Security'],
  money: ['Accounting', 'Finance', 'Insurance', 'Payments', 'Payroll'],
  health: ['Benefits', 'Fitness', 'Health', 'Health software'],
  lab: [
    'Biotech',
    'Biotech software',
    'Cell-grown food',
    'Chemistry',
    'Diagnostics',
    'Health devices',
    'Lab automation',
    'Lab space',
    'Lab tools',
    'Research institute',
  ],
  robots: ['Engineering software', 'Hardware', 'Manufacturing', 'Robotics'],
  sky: ['Aviation', 'Space'],
  building: ['Construction', 'Home services', 'Real estate'],
  delivery: ['Delivery', 'Logistics', 'Moving'],
  travel: ['Hospitality', 'Travel'],
  food: ['Farming', 'Food'],
  style: ['Clothing', 'Retail software'],
  energy: ['Energy'],
  learning: ['Education', 'Nonprofit'],
  desk: ['Business services', 'Business software', 'Legal', 'Productivity'],
  sales: ['Marketing', 'Sales software'],
  support: ['Customer support'],
  hiring: ['Hiring', 'Human resources'],
});

/** Whom the word in the catalogue describes badly: what people do with it says more. */
const BY_ID: Readonly<Record<string, CompanyTrade>> = Object.freeze({
  discord: 'games',
  autodesk: 'building',
  samsara: 'delivery',
  doordash: 'food',
  instacart: 'food',
  hedgehog: 'robots',
  'old-salt-robotics': 'robots',
});

const TRADE_OF: ReadonlyMap<string, CompanyTrade> = new Map(
  COMPANY_TRADES.flatMap((trade) => INDUSTRIES[trade].map((word) => [word, trade] as const)),
);

/** Whether somebody has decided where this word belongs. */
export const hasTrade = (industry: string): boolean => TRADE_OF.has(industry);

/** A word nobody has sorted yet is an ordinary office rather than nothing. */
export const tradeOf = ({ id, industry }: Pick<CompanyRecord, 'id' | 'industry'>): CompanyTrade =>
  BY_ID[id] ?? TRADE_OF.get(industry) ?? 'desk';
