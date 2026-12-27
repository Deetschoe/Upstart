/**
 * Which company is at which address, and how sure anybody can be.
 *
 * A name in the register that is the same as a company's name makes a candidate, not a fact.
 */

import type { AddressConfidence, CompanySize } from '@grandfun/shared';

import { normaliseName } from './names.js';
import type { Registration, RegistrationIndex } from './registrations.js';

/**
 * An address with this many open registrations may be a mailbox, or a building let by the desk.
 * A plain tower stays under it; 548 Market Street has more than five hundred.
 */
export const SHARED_FROM = 100;

/** The part of the companies feed that is used. Its descriptions are somebody's text: not read. */
export interface ListedCompany {
  readonly slug: string;
  readonly name: string;
  readonly status: string;
  readonly teamSize: number;
  readonly hiring: boolean;
  readonly locations: string;
}

export function parseListedCompany(value: unknown): ListedCompany | null {
  if (typeof value !== 'object' || value === null) return null;
  const fields = value as Readonly<Record<string, unknown>>;
  const { slug, name, status } = fields as Readonly<Record<'slug' | 'name' | 'status', unknown>>;
  if (typeof slug !== 'string' || typeof name !== 'string' || typeof status !== 'string') {
    return null;
  }
  const [teamSize, locations] = [fields['team_size'], fields['all_locations']];
  return {
    slug,
    name,
    status,
    teamSize: typeof teamSize === 'number' ? teamSize : 0,
    hiring: fields['isHiring'] === true,
    locations: typeof locations === 'string' ? locations : '',
  };
}

export function sizeOf(teamSize: number): CompanySize {
  if (teamSize <= 10) return '1-10';
  if (teamSize <= 50) return '11-50';
  if (teamSize <= 200) return '51-200';
  if (teamSize <= 1000) return '201-1000';
  return '1000+';
}

/** A company of the feed that the register knows by the same name in San Francisco. */
export interface Match {
  readonly company: ListedCompany;
  /** Every address it is registered at, the latest first. */
  readonly registrations: readonly Registration[];
}

export function matchCompanies(
  companies: readonly ListedCompany[],
  index: RegistrationIndex,
): readonly Match[] {
  return companies.flatMap((company) => {
    if (company.status === 'Inactive' || !company.locations.includes('San Francisco')) return [];
    const found = index.byName.get(normaliseName(company.name)) ?? [];
    if (found.length === 0) return [];
    const latest = [...found].sort((a, b) => (a.since < b.since ? 1 : a.since > b.since ? -1 : 0));
    const byAddress = new Map<string, Registration>();
    for (const row of latest) if (!byAddress.has(row.key)) byAddress.set(row.key, row);
    return [{ company, registrations: [...byAddress.values()] }];
  });
}

export function registeredAt(index: RegistrationIndex, key: string): number {
  return index.byAddress.get(key)?.length ?? 0;
}

export function isSharedAddress(index: RegistrationIndex, key: string): boolean {
  return registeredAt(index, key) >= SHARED_FROM;
}

/** Information, finance, professional services and head offices: what an office is likely for. */
const OFFICE_CODES: readonly string[] = Object.freeze(['51', '52', '54', '55']);

/** What companies that do not sit in an office all day also put down. */
const ALSO_CODES: ReadonlyMap<string, readonly string[]> = new Map([
  ['Clothing', ['31', '42', '44', '45']],
  ['Diagnostics', ['62']],
  ['Farming', ['11']],
  ['Food', ['31', '72']],
  ['Hardware', ['33']],
  ['Health', ['62']],
  ['Hiring', ['5613']],
  ['Home goods', ['33', '42']],
  ['Moving', ['48']],
  ['Robotics', ['33']],
]);

export function fitsUse(industryCode: string, industry: string): boolean {
  return [...OFFICE_CODES, ...(ALSO_CODES.get(industry) ?? [])].some((code) =>
    industryCode.startsWith(code),
  );
}

/**
 * `verified` takes a page of the company's own, or an official one, that names the address.
 * `likely` takes a registration with its name and its kind of work. The rest is `unverified`.
 */
export function confidenceOf(
  evidence: string | null,
  registration: Registration | null,
  industry: string,
): AddressConfidence {
  if (evidence !== null) return 'verified';
  return registration !== null && fitsUse(registration.industryCode, industry)
    ? 'likely'
    : 'unverified';
}

/** Why a match nobody wrote a line for is not on the map. */
export function whyLeftOut(match: Match, index: RegistrationIndex): string {
  const [first, ...others] = match.registrations;
  if (first === undefined) return 'Not in the register under this name';
  if (others.length > 0) {
    return `Registered at ${String(others.length + 1)} addresses, none of them clearly the current one`;
  }
  const count = registeredAt(index, first.key);
  if (count >= SHARED_FROM) {
    return `Its only address is shared by ${String(count)} registrations and may be a mailbox`;
  }
  return 'Only the name ties it to the registration';
}
