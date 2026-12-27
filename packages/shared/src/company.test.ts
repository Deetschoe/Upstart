import { existsSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  isCompanyBuilding,
  isCompanyCatalogue,
  isCompanyRecord,
  type CompanyBuilding,
  type CompanyCatalogue,
  type CompanyRecord,
} from './company.js';
import { COMPANY_SCHEMA_VERSION } from './version.js';

const building: CompanyBuilding = {
  id: '10-pine-st',
  name: '10 Pine Street',
  address: '10 Pine Street',
  floors: 4,
  door: { x: 1.5, z: -2, headingRad: 0.5 },
};
const company: CompanyRecord = {
  id: 'acme',
  name: 'Acme',
  kind: 'real',
  line: 'Pays people',
  audience: 'people who get paid',
  industry: 'Payroll',
  size: '11-50',
  hiring: null,
  buildingId: building.id,
  floor: 4,
  confidence: 'likely',
  sharedAddress: false,
  tier: 'standard',
  template: 'loft',
  colour: '#3f6f8f',
  desks: 10,
  people: 5,
  sources: [{ url: 'https://acme.example/', for: 'address', retrieved: '2026-01-01' }],
  withdrawn: false,
};
const catalogue: CompanyCatalogue = {
  schemaVersion: COMPANY_SCHEMA_VERSION,
  generated: '2026-01-01',
  buildings: [building],
  companies: [company],
};

describe('a company', () => {
  it('is read as it was written', () => {
    expect(isCompanyRecord(JSON.parse(JSON.stringify(company)))).toBe(true);
  });

  it.each([
    ['an id with a space', { id: 'ac me' }],
    ['no name', { name: '' }],
    ['a size nobody has', { size: '12' }],
    ['a basement', { floor: 0 }],
    ['half a floor', { floor: 1.5 }],
    ['a confidence nobody knows', { confidence: 'certain' }],
    ['a colour by name', { colour: 'blue' }],
    ['hiring as a word', { hiring: 'yes' }],
    ['nothing on withdrawn', { withdrawn: undefined }],
    ['a source without https', { sources: [{ ...company.sources[0], url: 'http://a.example' }] }],
    ['a source without a day', { sources: [{ ...company.sources[0], retrieved: 'May' }] }],
  ])('is refused with %s', (_, wrong) => {
    expect(isCompanyRecord({ ...company, ...wrong })).toBe(false);
  });

  it('has sources when it is real, and none when it is invented', () => {
    expect(isCompanyRecord({ ...company, sources: [] })).toBe(false);
    expect(isCompanyRecord({ ...company, kind: 'invented' })).toBe(false);
    expect(isCompanyRecord({ ...company, kind: 'invented', sources: [] })).toBe(true);
  });
});

describe('a building', () => {
  it('needs a floor and a door somewhere', () => {
    expect(isCompanyBuilding(building)).toBe(true);
    expect(isCompanyBuilding({ ...building, floors: 0 })).toBe(false);
    expect(isCompanyBuilding({ ...building, door: { ...building.door, x: Number.NaN } })).toBe(
      false,
    );
    expect(isCompanyBuilding({ ...building, door: null })).toBe(false);
  });
});

describe('the catalogue', () => {
  it('is whole', () => {
    expect(isCompanyCatalogue(catalogue)).toBe(true);
    expect(isCompanyCatalogue(null)).toBe(false);
  });

  it.each([
    ['another version', { schemaVersion: COMPANY_SCHEMA_VERSION + 1 }],
    ['a company without its building', { buildings: [] }],
    ['the same company twice', { companies: [company, company] }],
    ['the same building twice', { buildings: [building, building] }],
    ['a company above the roof', { companies: [{ ...company, floor: 5 }] }],
    ['one company that is wrong', { companies: [company, { ...company, id: '' }] }],
  ])('is refused with %s', (_, wrong) => {
    expect(isCompanyCatalogue({ ...catalogue, ...wrong })).toBe(false);
  });

  const shipped = new URL('../../../content/companies/companies.json', import.meta.url);
  it.skipIf(!existsSync(shipped))('that is shipped is one, with its doors apart', () => {
    const value: unknown = JSON.parse(readFileSync(shipped, 'utf8'));
    if (!isCompanyCatalogue(value)) throw new Error('The shipped catalogue is not a catalogue.');
    const doors = value.buildings.map(({ door }) => door);
    const apart = doors.flatMap((a, i) =>
      doors.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.z - b.z)),
    );
    expect(Math.min(...apart)).toBeGreaterThanOrEqual(6);
    const invented = value.companies.filter(({ kind }) => kind === 'invented');
    const shared = new Set(invented.map(({ buildingId }) => buildingId));
    expect(
      value.companies.filter(({ kind, buildingId }) => kind === 'real' && shared.has(buildingId)),
    ).toEqual([]);
  });
});
