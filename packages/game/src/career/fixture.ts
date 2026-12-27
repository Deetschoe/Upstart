/** A small made-up city for the tests and the simulation: the invented companies and a few others. */

import { COMPANY_SCHEMA_VERSION } from '@grandfun/shared';
import type {
  CompanyBuilding,
  CompanyCatalogue,
  CompanyRecord,
  OfficeTemplate,
} from '@grandfun/shared';

import type { CareerStorage } from './save.js';

const NO_SOURCE: CompanyRecord['sources'] = Object.freeze([]);
/** Not a company anywhere. It is `real` only to be treated like one. */
const SOURCE: CompanyRecord['sources'] = Object.freeze([
  { url: 'https://example.com/about', for: 'description', retrieved: '2026-01-01' },
]);

function company(
  id: string,
  name: string,
  template: OfficeTemplate,
  more: Partial<CompanyRecord> = {},
): CompanyRecord {
  const kind = more.kind ?? 'invented';
  return {
    id,
    name,
    kind,
    line: `${name} makes one thing.`,
    audience: 'people who need one',
    industry: 'Things',
    size: '11-50',
    hiring: null,
    buildingId: `${id}-house`,
    floor: 1,
    confidence: 'verified',
    sharedAddress: false,
    tier: 'standard',
    template,
    colour: '#336699',
    desks: 8,
    people: 5,
    sources: kind === 'real' ? SOURCE : NO_SOURCE,
    withdrawn: false,
    ...more,
  };
}

const COMPANIES: readonly CompanyRecord[] = Object.freeze([
  company('parcel-theory', 'Piano By Noon', 'startup-floor'),
  company('second-ticket', 'Forty Unread', 'shared-desk'),
  company('halfstack', 'Friday Leftovers', 'loft'),
  company('tenor-grid', 'Tenor Grid', 'tower', { floor: 9 }),
  company('old-salt-robotics', 'Old Salt Robotics', 'lab'),
  company('slow-lantern', 'Politely Busy', 'shared-desk'),
  company('example-one', 'Example One', 'loft', { kind: 'real' }),
  company('example-two', 'Example Two', 'startup-floor', { kind: 'real', tier: 'featured' }),
  company('example-tower', 'Example Tower', 'tower', { kind: 'real', tier: 'landmark' }),
  company('example-full', 'Example Full', 'loft', { kind: 'real', hiring: false }),
  company('example-gone', 'Example Gone', 'startup-floor', { kind: 'real', withdrawn: true }),
]);

/** One street, a door every 160 m, so that some are too far from the first to walk a parcel to. */
const DOOR_EVERY_M = 160;

const building = (id: string, index: number): CompanyBuilding => ({
  id,
  name: `${id} building`,
  address: `${index + 1} Example Street`,
  floors: 12,
  door: { x: index * DOOR_EVERY_M, z: 40, headingRad: 0 },
});

export const CITY: CompanyCatalogue = Object.freeze({
  schemaVersion: COMPANY_SCHEMA_VERSION,
  generated: '2027-01-04',
  buildings: [
    ...COMPANIES.map(({ buildingId }, index) => building(buildingId, index)),
    building('corner', COMPANIES.length),
  ],
  companies: COMPANIES,
});

/** The same city after somebody has left it. */
export function cityWithout(id: string): CompanyCatalogue {
  return {
    ...CITY,
    companies: CITY.companies.map((one) => (one.id === id ? { ...one, withdrawn: true } : one)),
  };
}

export function memoryStorage(start: Readonly<Record<string, string>> = {}): CareerStorage & {
  readonly kept: Map<string, string>;
} {
  const kept = new Map(Object.entries(start));
  return {
    kept,
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
  };
}
