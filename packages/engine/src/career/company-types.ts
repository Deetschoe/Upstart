/**
 * What sort of company it is, for somebody who wants to see only some of them on the map.
 *
 * The catalogue says what a company does in about fifty different words. That many buttons is no
 * filter, so the words are sorted into nine kinds here, and a test fails when a new word is not.
 */

export type CompanyType =
  'ai' | 'tools' | 'science' | 'health' | 'money' | 'hardware' | 'moving' | 'people' | 'other';

/** In the order of the buttons. The names are short enough for a button. */
export const COMPANY_TYPES: Readonly<Record<CompanyType, string>> = Object.freeze({
  ai: 'AI',
  tools: 'Dev tools',
  science: 'Life science',
  health: 'Health',
  money: 'Money',
  hardware: 'Hardware',
  moving: 'Delivery',
  people: 'People',
  other: 'Other',
});

export const COMPANY_TYPE_IDS = Object.freeze(Object.keys(COMPANY_TYPES)) as readonly CompanyType[];

const INDUSTRIES: Readonly<Record<CompanyType, readonly string[]>> = Object.freeze({
  ai: ['Analytics', 'Artificial intelligence', 'Automation', 'Business data', 'Data'],
  tools: [
    'Compliance',
    'Design tools',
    'Developer tools',
    'Engineering software',
    'Infrastructure',
    'Internet infrastructure',
    'Privacy',
    'Security',
    'Software services',
  ],
  // Whoever has a lab. Health is for those who help people from a desk.
  science: [
    'Biotech',
    'Cell-grown food',
    'Chemistry',
    'Diagnostics',
    'Health devices',
    'Lab automation',
    'Lab space',
    'Lab tools',
    'Research institute',
  ],
  health: ['Biotech software', 'Fitness', 'Health', 'Health software'],
  money: ['Accounting', 'Finance', 'Insurance', 'Payments', 'Payroll'],
  hardware: [
    'Aviation',
    'Construction',
    'Energy',
    'Farming',
    'Hardware',
    'Manufacturing',
    'Robotics',
    'Space',
  ],
  moving: ['Delivery', 'Food', 'Hospitality', 'Logistics', 'Moving', 'Travel'],
  people: [
    'Benefits',
    'Creators',
    'Education',
    'Hiring',
    'Human resources',
    'Nonprofit',
    'Photography',
    'Publishing',
    'Social',
  ],
  other: [
    'Business services',
    'Business software',
    'Clothing',
    'Customer support',
    'Games',
    'Home services',
    'Legal',
    'Marketing',
    'Productivity',
    'Real estate',
    'Retail software',
    'Sales software',
  ],
});

const TYPE_OF: ReadonlyMap<string, CompanyType> = new Map(
  COMPANY_TYPE_IDS.flatMap((type) => INDUSTRIES[type].map((industry) => [industry, type] as const)),
);

/** Whether somebody has decided where this word belongs. */
export function isSorted(industry: string): boolean {
  return TYPE_OF.has(industry);
}

/** A word nobody has sorted yet is with the rest rather than nowhere. */
export function companyTypeOf(industry: string): CompanyType {
  return TYPE_OF.get(industry) ?? 'other';
}
