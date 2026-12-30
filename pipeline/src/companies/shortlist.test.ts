import { readFileSync } from 'node:fs';

import { isCompanyCatalogue } from '@upstart/shared';
import { describe, expect, it } from 'vitest';

import { assemble, templateOf, type Placed } from './assemble.js';
import type { ListedCompany } from './match.js';
import type { Plot } from './plots.js';
import { indexRegistrations, type Registration } from './registrations.js';
import { buildShortlist, readCurated, type Curated } from './shortlist.js';
import type { CompanySources } from './sources.js';

const at = { eastDeg: -122.4, northDeg: 37.79, since: '2024-01-01', industryCode: '5415' };
const rows: readonly Registration[] = [
  { ...at, id: '1', name: 'Acme Inc', key: '10 pine st' },
  { ...at, id: '2', name: 'Birch', key: '10 pine st' },
  { ...at, id: '3', name: 'Cedar', key: '30 oak st' },
];
const listed: readonly ListedCompany[] = ['Acme', 'Birch', 'Cedar'].map((name) => ({
  slug: name.toLowerCase(),
  name,
  status: 'Active',
  teamSize: 12,
  hiring: true,
  locations: 'San Francisco, CA, USA',
}));
const sources: CompanySources = {
  listed,
  listedOn: '2026-01-01',
  register: indexRegistrations(rows),
  registerOn: '2026-01-02',
};

const entry = {
  yc: 'acme',
  id: 'acme',
  name: null,
  size: null,
  address: '10 Pine Street',
  evidence: 'https://acme.example/contact',
  checked: '2026-01-03',
  tier: 'featured',
  industry: 'Payroll',
  line: 'Pays people',
  audience: 'people who get paid',
} as const;
const curated: Curated = {
  companies: [entry, { ...entry, yc: 'birch', id: 'birch', evidence: null, checked: null }],
  invented: [
    {
      id: 'made-up',
      name: 'Made Up',
      line: 'Nothing yet',
      audience: 'nobody yet',
      industry: 'Software',
      size: '1-10',
      template: 'loft',
      street: 'Oak Street',
      near: '30 Oak Street',
    },
  ],
  leftOut: [],
  buildings: [],
};
const shortlist = buildShortlist(readCurated(curated), sources, new Map());
const flats: Plot = {
  key: '10 pine st',
  at: { x: 5, z: 6 },
  homes: 12,
  officeSqft: 0,
  rings: [
    [
      [0, 0],
      [9, 0],
      [9, 9],
    ],
  ],
};
const offices: Plot = { ...flats, homes: 1, officeSqft: 40_000 };
const door = { x: 1, z: 2, headingRad: 0 };
const placed = new Map<string, Placed>([
  ['10-pine-st', { door, floors: 8 }],
  ['made-up-door', { door: { ...door, x: 90 }, floors: 2 }],
]);

describe('the shortlist', () => {
  it('puts two companies at one address behind one door', () => {
    expect(shortlist.buildings.map(({ id }) => id)).toEqual(['10-pine-st', 'made-up-door']);
  });

  it('is sure of what a page names, and less sure of the rest', () => {
    const sure = shortlist.companies.map(({ id, confidence }) => [id, confidence]);
    expect(sure).toEqual([
      ['acme', 'verified'],
      ['birch', 'likely'],
      ['made-up', 'unverified'],
    ]);
  });

  it('says why a match nobody wrote about is left out', () => {
    expect(shortlist.leftOut.map(({ name }) => name)).toEqual(['Cedar']);
  });

  it('drops a company that left its address and has no page for it', () => {
    const moved = { ...entry, evidence: null, checked: null, address: '30 Oak Street' };
    const { companies, leftOut } = buildShortlist(
      { ...curated, companies: [moved] },
      sources,
      new Map(),
    );
    expect(companies.map(({ id }) => id)).toEqual(['made-up']);
    expect(leftOut[0]?.reason).toContain('No longer registered');
  });

  it.each([
    ['one that was bought', { status: 'Acquired' }, 'Part of another company'],
    ['one with no headcount', { teamSize: 0 }, 'how many people'],
  ])('leaves out %s', (_, change, reason) => {
    const changed = listed.map((each) => (each.slug === 'acme' ? { ...each, ...change } : each));
    const { companies, leftOut } = buildShortlist(
      curated,
      { ...sources, listed: changed },
      new Map(),
    );
    expect(companies.map(({ id }) => id)).not.toContain('acme');
    expect(leftOut.find(({ name }) => name === 'Acme')?.reason).toContain(reason);
  });

  it('takes a hand-written headcount, and marks an address that only takes in post', () => {
    const remote = { ...entry, size: '51-200', postal: true } as const;
    const { companies } = buildShortlist(
      readCurated({ ...curated, companies: [remote] }),
      sources,
      new Map(),
    );
    expect(companies[0]).toMatchObject({ size: '51-200', sharedAddress: true });
  });

  it('keeps the plot of an address, and goes by the point the city gives it', () => {
    const { buildings } = buildShortlist(curated, sources, new Map([[flats.key, offices]]));
    expect(buildings[0]).toMatchObject({ at: { x: 5, z: 6 }, plot: offices.rings });
  });

  it('forgets a registration at a home, and believes a page of a larger company', () => {
    const { companies, forget } = buildShortlist(curated, sources, new Map([[flats.key, flats]]));
    expect(companies.map(({ id }) => id)).toEqual(['acme', 'made-up']);
    expect(forget).toEqual(['birch']);
    const tiny = { ...entry, size: '1-10' } as const;
    const small = buildShortlist(
      { ...curated, companies: [tiny] },
      sources,
      new Map([[flats.key, flats]]),
    );
    expect(small.forget).toEqual(['acme']);
  });

  it('keeps where an invented company looked for a wall to itself', () => {
    expect(JSON.stringify(shortlist)).not.toContain('30 Oak');
  });

  it.each([
    ['a page nobody read', { ...entry, checked: null }],
    ['an address without a number', { ...entry, address: 'Pine Street' }],
    ['a page that is not https', { ...entry, evidence: 'http://acme.example/' }],
  ])('refuses %s', (_, wrong) => {
    expect(() => readCurated({ ...curated, companies: [wrong] })).toThrow('companies.acme');
  });

  it('can read the list in the repository', () => {
    const file = new URL('./curated.json', import.meta.url);
    const real = readCurated(JSON.parse(readFileSync(file, 'utf8')));
    expect(real.invented).toHaveLength(6);
    expect(new Set(real.companies.map(({ id }) => id)).size).toBe(real.companies.length);
  });
});

describe('the published files', () => {
  it('are a catalogue, the same one every time', () => {
    const { catalogue, candidates } = assemble(shortlist, placed, null);
    expect(isCompanyCatalogue(catalogue)).toBe(true);
    expect(assemble(shortlist, placed, null).catalogue).toEqual(catalogue);
    const [first, second] = catalogue.companies;
    expect(first?.floor).not.toBe(second?.floor);
    expect(candidates.candidates.map(({ rank, name }) => [rank, name])).toEqual([
      [1, 'Acme'],
      [2, 'Birch'],
      [3, 'Cedar'],
    ]);
  });

  it('leave out a building without a door, and say so', () => {
    const faulty = new Map(placed).set('10-pine-st', { fault: 'no flat wall' });
    const { catalogue, candidates } = assemble(shortlist, faulty, null);
    expect(catalogue.companies.map(({ id }) => id)).toEqual(['made-up']);
    expect(candidates.candidates[0]).toMatchObject({
      name: 'Acme',
      onTheMap: false,
      reasons: ['No usable door: no flat wall'],
    });
  });

  it('keep whoever was there before, withdrawn, and take them back', () => {
    const before = assemble(shortlist, placed, null).catalogue;
    const without = { ...shortlist, companies: shortlist.companies.slice(1) };
    const after = assemble(without, placed, before).catalogue;
    expect(after.companies.find(({ id }) => id === 'acme')?.withdrawn).toBe(true);
    const back = assemble(shortlist, placed, after).catalogue;
    expect(back).toEqual(before);
  });

  it('do not keep whoever may be registered at home', () => {
    const before = assemble(shortlist, placed, null).catalogue;
    const without = { ...shortlist, companies: shortlist.companies.slice(1), forget: ['acme'] };
    const after = assemble(without, placed, before).catalogue;
    expect(after.companies.map(({ id }) => id)).not.toContain('acme');
  });

  it('give a small company a shared desk and a large one in a tower a floor', () => {
    const office = { template: null, industry: 'Payroll' };
    expect(templateOf({ ...office, size: '1-10' }, 30)).toBe('shared-desk');
    expect(templateOf({ ...office, size: '1000+' }, 30)).toBe('tower');
    expect(templateOf({ ...office, size: '11-50' }, 3)).toBe('loft');
    expect(templateOf({ ...office, industry: 'Robotics', size: '11-50' }, 3)).toBe('lab');
    expect(templateOf({ ...office, industry: 'Biotech', size: '11-50' }, 3)).toBe('wet-lab');
  });
});
