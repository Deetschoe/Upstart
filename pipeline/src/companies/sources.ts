/**
 * The two downloads behind the companies, pinned the way the bake pins its own.
 *
 * Both change every day, so a pin is a dated snapshot: `fetch` refuses anything that is not the
 * snapshot, and `fetch --relock` takes today's and makes that the new one. The payloads stay in
 * the git-ignored cache. The register is asked for its columns by name, and the owner's is not
 * among them.
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SourceDataError, SourceIntegrityError } from '../core/errors.js';
import { requestFingerprint, sha256Hex } from '../core/hash.js';
import { decodeJson, decodeSourceJson, encodeJson } from '../core/json.js';
import { detail, formatBytes, heading } from '../core/log.js';
import { PIPELINE_ROOT, writeFileEnsured } from '../core/paths.js';
import { isSourceLock, SOURCE_LOCK_SCHEMA_VERSION, type LockedSource } from '../sources/lock.js';
import { parseListedCompany, type ListedCompany } from './match.js';
import {
  indexRegistrations,
  parseRegistration,
  REGISTRATION_COLUMNS,
  type RegistrationIndex,
} from './registrations.js';

export const COMPANIES_DIR = dirname(fileURLToPath(import.meta.url));
const LOCK_PATH = join(COMPANIES_DIR, 'companies.lock.json');
const CACHE = join(PIPELINE_ROOT, '.cache', 'companies');

/** Says what is asking, and nothing about who. */
export const USER_AGENT = 'Mozilla/5.0 (compatible; address-check/1.0)';

export const LIST_URL = 'https://yc-oss.github.io/api/companies/all.json';
export const REGISTER_URL = 'https://data.sf.gov/resource/g8m3-pdis.json';
const PAGE_ROWS = 50_000;
/** More pages than this and something is wrong with the question. */
const MOST_PAGES = 12;
const REQUEST_TIMEOUT_MS = 120_000;

/** One page of the register: locations that are open now, in the city, and on the map. */
export function registerPageUrl(page: number): string {
  const query = new URLSearchParams({
    $select: REGISTRATION_COLUMNS.join(','),
    $where: [
      'dba_end_date is null',
      'location_end_date is null',
      'administratively_closed is null',
      'location is not null',
      "upper(city) = 'SAN FRANCISCO'",
    ].join(' and '),
    $order: 'ttxid',
    $limit: String(PAGE_ROWS),
    $offset: String(page * PAGE_ROWS),
  });
  return `${REGISTER_URL}?${query.toString()}`;
}

/** The one row behind an address, for whoever wants to look it up. */
export function registerRowUrl(id: string): string {
  const query = new URLSearchParams({
    $select: 'dba_name,full_business_address,location_start_date',
    ttxid: id,
  });
  return `${REGISTER_URL}?${query.toString()}`;
}

type SourceId = 'yc-companies' | 'sf-business-locations';
type Described = Omit<
  LockedSource,
  'requests' | 'byteLength' | 'sha256' | 'retrievedAt' | 'datasetVersion'
> & { readonly id: SourceId };

const LISTED: Described = Object.freeze({
  id: 'yc-companies',
  fileName: 'yc-companies.json',
  title: 'yc-oss/api, all companies',
  sourceUrl: 'https://github.com/yc-oss/api',
  licence: 'None stated. Unofficial copy of the public Y Combinator directory.',
  attribution: 'yc-oss/api, from the Y Combinator company directory',
  mediaType: 'application/json',
  notes:
    'Only name, place, headcount, status and whether it is hiring are read. Descriptions and logos are not used.',
});

const REGISTER: Described = Object.freeze({
  id: 'sf-business-locations',
  fileName: 'sf-business-locations.json',
  title: 'Registered Business Locations - San Francisco',
  sourceUrl: 'https://data.sf.gov/d/g8m3-pdis',
  licence: 'Open Data Commons Public Domain Dedication and License (PDDL)',
  attribution: 'City and County of San Francisco, DataSF',
  mediaType: 'application/json',
  notes: 'Open locations only, a page at a time. The owner is never asked for.',
});

export async function download(url: string): Promise<{ bytes: Uint8Array; version: string }> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (cause) {
    throw new SourceIntegrityError(`No answer from ${new URL(url).host}`, { cause });
  }
  if (!response.ok) {
    throw new SourceIntegrityError(`HTTP ${String(response.status)} from ${new URL(url).host}`);
  }
  return {
    bytes: new Uint8Array(await response.arrayBuffer()),
    version: response.headers.get('last-modified') ?? 'not stated',
  };
}

function rowsOf(bytes: Uint8Array, id: SourceId): readonly unknown[] {
  const rows = decodeSourceJson(bytes, id);
  if (!Array.isArray(rows)) throw new SourceDataError(id, '$', 'expected a list');
  return rows;
}

function locked(
  source: Described,
  bytes: Uint8Array,
  urls: readonly string[],
  version: string,
): LockedSource {
  return {
    ...source,
    requests: urls.map((url) => ({
      url,
      method: 'GET',
      fingerprint: requestFingerprint(url, null),
    })),
    byteLength: bytes.byteLength,
    sha256: sha256Hex(bytes),
    retrievedAt: `${new Date().toISOString().slice(0, 19)}Z`,
    datasetVersion: version,
  };
}

async function fetchListed(): Promise<{ bytes: Uint8Array; entry: LockedSource }> {
  const { bytes, version } = await download(LIST_URL);
  rowsOf(bytes, LISTED.id);
  return { bytes, entry: locked(LISTED, bytes, [LIST_URL], version) };
}

async function fetchRegister(): Promise<{ bytes: Uint8Array; entry: LockedSource }> {
  const rows: unknown[] = [];
  const urls: string[] = [];
  for (let page = 0; page < MOST_PAGES; page += 1) {
    const url = registerPageUrl(page);
    const answer = await download(url);
    const found = rowsOf(answer.bytes, REGISTER.id);
    urls.push(url);
    rows.push(...found);
    detail(`page ${String(page + 1)}: ${String(found.length)} rows`);
    if (found.length < PAGE_ROWS) {
      const bytes = new TextEncoder().encode(`${JSON.stringify(rows)}\n`);
      return { bytes, entry: locked(REGISTER, bytes, urls, answer.version) };
    }
  }
  throw new SourceDataError(REGISTER.id, '$', 'the register does not come to an end');
}

function readLock(): readonly LockedSource[] {
  if (!existsSync(LOCK_PATH)) {
    throw new SourceIntegrityError(
      `No lock at ${LOCK_PATH}. Run \`node pipeline/tools/run.mjs companies fetch --relock\`.`,
    );
  }
  const lock = decodeJson(readFileSync(LOCK_PATH), LOCK_PATH);
  if (!isSourceLock(lock)) throw new SourceIntegrityError(`${LOCK_PATH} is not a source lock`);
  return lock.sources;
}

function entryOf(sources: readonly LockedSource[], id: SourceId): LockedSource {
  const entry = sources.find((source) => source.id === id);
  if (entry === undefined) throw new SourceIntegrityError(`"${id}" is not in ${LOCK_PATH}`);
  return entry;
}

function cached(entry: LockedSource): Uint8Array | null {
  const path = join(CACHE, entry.fileName);
  if (!existsSync(path)) return null;
  const bytes = readFileSync(path);
  return sha256Hex(bytes) === entry.sha256 ? bytes : null;
}

export async function fetchCompanySources(options: { readonly relock: boolean }): Promise<void> {
  const pinned = options.relock ? [] : readLock();
  const entries: LockedSource[] = [];
  for (const [source, get] of [
    [LISTED, fetchListed],
    [REGISTER, fetchRegister],
  ] as const) {
    heading(source.title);
    const pin = options.relock ? null : entryOf(pinned, source.id);
    if (pin !== null && cached(pin) !== null) {
      detail(`the snapshot of ${pin.retrievedAt.slice(0, 10)} is in the cache`);
      continue;
    }
    const { bytes, entry } = await get();
    if (pin !== null && entry.sha256 !== pin.sha256) {
      throw new SourceIntegrityError(
        `${source.id} has changed since ${pin.retrievedAt.slice(0, 10)}, as it does most days. ` +
          'Take the new one with `companies fetch --relock`, then run `companies check`.',
      );
    }
    writeFileEnsured(join(CACHE, source.fileName), bytes);
    detail(`${formatBytes(bytes.byteLength)}, sha256 ${entry.sha256.slice(0, 12)}`);
    entries.push(entry);
  }
  if (!options.relock) return;
  writeFileEnsured(
    LOCK_PATH,
    encodeJson({
      schemaVersion: SOURCE_LOCK_SCHEMA_VERSION,
      area: 'san-francisco-companies',
      // Both sources are lists and not maps: there is no box to fetch.
      fetchFootprint: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 },
      sources: entries,
    }),
  );
}

export interface CompanySources {
  readonly listed: readonly ListedCompany[];
  readonly register: RegistrationIndex;
  /** `YYYY-MM-DD` for each. */
  readonly listedOn: string;
  readonly registerOn: string;
}

export function readCompanySources(): CompanySources {
  const lock = readLock();
  const read = (id: SourceId): { rows: readonly unknown[]; on: string } => {
    const entry = entryOf(lock, id);
    const bytes = cached(entry);
    if (bytes === null) {
      throw new SourceIntegrityError(
        `${entry.fileName} is not the pinned one, or not there. Run \`companies fetch\`.`,
      );
    }
    return { rows: rowsOf(bytes, id), on: entry.retrievedAt.slice(0, 10) };
  };
  const [listed, register] = [read('yc-companies'), read('sf-business-locations')];
  const some = <T>(value: T | null): readonly T[] => (value === null ? [] : [value]);
  return {
    listed: listed.rows.flatMap((row) => some(parseListedCompany(row))),
    register: indexRegistrations(register.rows.flatMap((row) => some(parseRegistration(row)))),
    listedOn: listed.on,
    registerOn: register.on,
  };
}
