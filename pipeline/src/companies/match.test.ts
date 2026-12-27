import { describe, expect, it } from 'vitest';

import {
  confidenceOf,
  isSharedAddress,
  matchCompanies,
  parseListedCompany,
  SHARED_FROM,
  sizeOf,
  whyLeftOut,
  type ListedCompany,
} from './match.js';
import {
  indexRegistrations,
  parseRegistration,
  pointOf,
  REGISTRATION_COLUMNS,
  type Registration,
} from './registrations.js';
import { registerPageUrl } from './sources.js';
import { locate, streetLine } from './street.js';
import { toLocal } from './place.js';

const row = (over: Partial<Registration> = {}): Registration => ({
  id: '1',
  name: 'Acme Inc',
  key: '10 pine st',
  since: '2024-01-01',
  industryCode: '5415',
  eastDeg: -122.4,
  northDeg: 37.79,
  ...over,
});

const acme: ListedCompany = {
  slug: 'acme',
  name: 'Acme',
  status: 'Active',
  teamSize: 12,
  hiring: true,
  locations: 'San Francisco, CA, USA',
};

const rowsAt = (key: string, count: number): readonly Registration[] =>
  Array.from({ length: count }, (_, i) => row({ id: String(i), name: `Tenant ${String(i)}`, key }));

describe('the register', () => {
  const raw = {
    ttxid: '7-1',
    dba_name: 'Acme Inc',
    full_business_address: '10 Pine St Ste 4',
    city: 'San Francisco',
    location_start_date: '2024-01-01T00:00:00.000',
    self_reported_naics_code: '5415',
    location: { type: 'Point', coordinates: [-122.4, 37.79] },
  };

  it('reads a row', () => {
    expect(parseRegistration(raw)).toEqual(row({ id: '7-1' }));
  });

  it('passes over rows in another city, without a street or without a position', () => {
    expect(parseRegistration({ ...raw, city: 'Oakland' })).toBeNull();
    expect(parseRegistration({ ...raw, full_business_address: 'PO Box 4' })).toBeNull();
    expect(parseRegistration({ ...raw, location: null })).toBeNull();
    expect(parseRegistration(null)).toBeNull();
  });

  it('never asks who the owner is, and forgets it when told', () => {
    expect(REGISTRATION_COLUMNS.join()).not.toMatch(/owner/);
    expect(registerPageUrl(0)).not.toMatch(/owner/);
    const told = parseRegistration({ ...raw, ownership_name: 'Somebody' });
    expect(JSON.stringify(told)).not.toContain('Somebody');
  });

  it('puts an address where most of its rows do', () => {
    const index = indexRegistrations([row({ eastDeg: -122.5 }), row(), row()]);
    expect(pointOf(index, '10 pine st')).toEqual({ eastDeg: -122.4, northDeg: 37.79 });
  });
});

describe('matching', () => {
  it('takes the same name only', () => {
    const index = indexRegistrations([row(), row({ name: 'Acme Labs', key: '20 pine st' })]);
    const [match, ...others] = matchCompanies([acme], index);
    expect(others).toEqual([]);
    expect(match?.registrations.map(({ key }) => key)).toEqual(['10 pine st']);
  });

  it('passes over a company that has stopped or is elsewhere', () => {
    const index = indexRegistrations([row()]);
    const elsewhere = { ...acme, locations: 'New York, NY, USA' };
    expect(matchCompanies([{ ...acme, status: 'Inactive' }, elsewhere], index)).toEqual([]);
  });

  it('has the latest address first, and each one once', () => {
    const later = row({ key: '20 pine st', since: '2025-01-01' });
    const [match] = matchCompanies([acme], indexRegistrations([row(), row({ id: '2' }), later]));
    expect(match?.registrations.map(({ key }) => key)).toEqual(['20 pine st', '10 pine st']);
  });

  it('says why one is left out', () => {
    const why = (rows: readonly Registration[]): string => {
      const index = indexRegistrations(rows);
      const [match] = matchCompanies([acme], index);
      return match === undefined ? 'no match' : whyLeftOut(match, index);
    };
    expect(why([row(), row({ key: '20 pine st' })])).toContain('2 addresses');
    expect(why([row(), ...rowsAt('10 pine st', SHARED_FROM)])).toContain('may be a mailbox');
    expect(why([row()])).toContain('Only the name');
  });

  it('reads the feed without its descriptions', () => {
    const listed = { ...acme, team_size: 12, isHiring: true, all_locations: acme.locations };
    expect(parseListedCompany({ ...listed, one_liner: 'The best' })).toEqual(acme);
    expect(parseListedCompany({ name: 'Acme' })).toBeNull();
  });

  it('bands a headcount', () => {
    expect([0, 10, 11, 50, 200, 1000, 1001].map(sizeOf)).toEqual([
      '1-10',
      '1-10',
      '11-50',
      '11-50',
      '51-200',
      '201-1000',
      '1000+',
    ]);
  });
});

describe('how sure anybody is', () => {
  it('needs a page for verified, and the right kind of work for likely', () => {
    expect(confidenceOf('https://acme.example/', null, 'Software')).toBe('verified');
    expect(confidenceOf(null, row(), 'Software')).toBe('likely');
    expect(confidenceOf(null, row({ industryCode: '7225' }), 'Software')).toBe('unverified');
    expect(confidenceOf(null, row({ industryCode: '' }), 'Software')).toBe('unverified');
    expect(confidenceOf(null, null, 'Software')).toBe('unverified');
  });

  it('flags an address from a hundred registrations on', () => {
    const flagged = (count: number): boolean =>
      isSharedAddress(indexRegistrations(rowsAt('548 market st', count)), '548 market st');
    expect(flagged(SHARED_FROM - 1)).toBe(false);
    expect(flagged(SHARED_FROM)).toBe(true);
  });
});

describe('where an address is', () => {
  const along = [10, 20, 30, 40].map((number, i) =>
    row({ key: `${String(number)} pine st`, eastDeg: -122.4 + i * 0.0005 }),
  );
  const index = indexRegistrations(along);

  it('borrows the position of the house next door on the same side', () => {
    expect(locate(index, '22 pine st')).toEqual(pointOf(index, '20 pine st'));
    expect(locate(index, '21 pine st')).toBeNull();
    expect(locate(index, '90 pine st')).toBeNull();
    expect(locate(index, '20 oak st')).toBeNull();
  });

  it('knows which way a street runs, from three houses on', () => {
    const at = toLocal(-122.4, 37.79);
    expect(Math.abs(Math.sin(streetLine(index, '10 pine st', at)?.headingRad ?? 0))).toBeCloseTo(1);
    expect(streetLine(indexRegistrations(along.slice(0, 2)), '10 pine st', at)).toBeNull();
  });
});
