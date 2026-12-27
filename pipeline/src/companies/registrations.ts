/**
 * The city's register of open business locations, as far as this pipeline is allowed to know it.
 *
 * The register also names the owner, who can be a person at home. That column is never asked for,
 * so it is in no cache, no log and no file.
 */

import { addressKey } from './address.js';
import { normaliseName } from './names.js';

/** All that is asked of the register. See {@link REGISTRATION_COLUMNS}. */
export interface Registration {
  /** The location's own number in the register. */
  readonly id: string;
  readonly name: string;
  readonly key: string;
  /** `YYYY-MM-DD`: since when it has been at this address. */
  readonly since: string;
  /** The industry code they gave themselves, or an empty string. Nobody checks it. */
  readonly industryCode: string;
  readonly eastDeg: number;
  readonly northDeg: number;
}

export const REGISTRATION_COLUMNS: readonly string[] = Object.freeze([
  'ttxid',
  'dba_name',
  'full_business_address',
  'city',
  'location_start_date',
  'self_reported_naics_code',
  'location',
]);

export interface AddressPoint {
  readonly eastDeg: number;
  readonly northDeg: number;
}

export interface RegistrationIndex {
  readonly total: number;
  readonly byName: ReadonlyMap<string, readonly Registration[]>;
  readonly byAddress: ReadonlyMap<string, readonly Registration[]>;
  /** The address keys on each street: `market st` to `548 market st` and the rest. */
  readonly byStreet: ReadonlyMap<string, readonly string[]>;
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** One row, or `null` when it is not at a street address in San Francisco. */
export function parseRegistration(row: unknown): Registration | null {
  if (typeof row !== 'object' || row === null) return null;
  const fields = row as Readonly<Record<string, unknown>>;
  if (text(fields['city']).trim().toLowerCase() !== 'san francisco') return null;
  const key = addressKey(text(fields['full_business_address']));
  const { location } = fields as { readonly location?: { readonly coordinates?: unknown } | null };
  const at: readonly unknown[] = Array.isArray(location?.coordinates) ? location.coordinates : [];
  const [eastDeg, northDeg] = at;
  if (key === null || typeof eastDeg !== 'number' || typeof northDeg !== 'number') return null;
  return {
    id: text(fields['ttxid']),
    name: text(fields['dba_name']),
    key,
    since: text(fields['location_start_date']).slice(0, 10),
    industryCode: text(fields['self_reported_naics_code']),
    eastDeg,
    northDeg,
  };
}

function groupBy(
  rows: readonly Registration[],
  keyOf: (row: Registration) => string,
): ReadonlyMap<string, readonly Registration[]> {
  const groups = new Map<string, Registration[]>();
  for (const row of rows) {
    const key = keyOf(row);
    if (key === '') continue;
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [row]);
    else group.push(row);
  }
  return groups;
}

export function indexRegistrations(rows: readonly Registration[]): RegistrationIndex {
  const byAddress = groupBy(rows, ({ key }) => key);
  const byStreet = new Map<string, string[]>();
  for (const key of byAddress.keys()) {
    const street = key.slice(key.indexOf(' ') + 1);
    const keys = byStreet.get(street);
    if (keys === undefined) byStreet.set(street, [key]);
    else keys.push(key);
  }
  return {
    total: rows.length,
    byName: groupBy(rows, ({ name }) => normaliseName(name)),
    byAddress,
    byStreet,
  };
}

/** Where the register puts an address: the point most of its rows agree on. */
export function pointOf(index: RegistrationIndex, key: string): AddressPoint | null {
  const votes = new Map<string, { readonly at: Registration; count: number }>();
  for (const row of index.byAddress.get(key) ?? []) {
    const spot = `${String(row.eastDeg)} ${String(row.northDeg)}`;
    const vote = votes.get(spot);
    if (vote === undefined) votes.set(spot, { at: row, count: 1 });
    else vote.count += 1;
  }
  const [first] = [...votes.values()].sort((a, b) => b.count - a.count);
  return first === undefined ? null : { eastDeg: first.at.eastDeg, northDeg: first.at.northDeg };
}
