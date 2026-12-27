/**
 * Everything about the companies that can be known without looking at the drawn city.
 *
 * The curated list says which companies, what they do in our words, and which page of theirs
 * names the address. The feed and the register fill in the rest. What comes out is
 * `shortlist.json`: committed, in local metres, and all `scripts/places/place-companies.mjs`
 * needs, so doors can be hung again without a download.
 */

import {
  COMPANY_SIZES,
  COMPANY_TIERS,
  OFFICE_TEMPLATES,
  type CompanyRecord,
  type CompanySize,
  type CompanySource,
  type CompanyTier,
  type OfficeTemplate,
} from '@grandfun/shared';

import { SourceDataError } from '../core/errors.js';
import { addressId, addressKey } from './address.js';
import {
  confidenceOf,
  isSharedAddress,
  matchCompanies,
  registeredAt,
  sizeOf,
  whyLeftOut,
} from './match.js';
import { toLocal, type LocalPoint } from './place.js';
import type { Plot, Ring } from './plots.js';
import type { RegistrationIndex } from './registrations.js';
import { LIST_URL, registerRowUrl, type CompanySources } from './sources.js';
import { locate, streetLine, type StreetLine } from './street.js';

interface CuratedCompany {
  readonly id: string;
  /** Its name in the companies feed, or `null` when it is not in there. */
  readonly yc: string | null;
  /** `null` takes the feed's. */
  readonly name: string | null;
  /** For a company that is not in the feed, or that the feed has no headcount for. */
  readonly size: CompanySize | null;
  readonly address: string;
  /** A page of its own, or an official one, that names the address. */
  readonly evidence: string | null;
  /** When somebody last read that page. */
  readonly checked: string | null;
  /** It works from everywhere, and the address takes in its post. */
  readonly postal?: boolean;
  readonly tier: CompanyTier;
  readonly industry: string;
  readonly line: string;
  readonly audience: string;
}

interface InventedCompany {
  readonly id: string;
  readonly name: string;
  readonly line: string;
  readonly audience: string;
  readonly industry: string;
  readonly size: CompanySize;
  readonly template: OfficeTemplate;
  /** The street and no number: there is no such house. */
  readonly street: string;
  /** An address to look round for a wall. It goes no further than this file. */
  readonly near: string;
}

export interface Curated {
  readonly companies: readonly CuratedCompany[];
  readonly invented: readonly InventedCompany[];
  readonly leftOut: readonly {
    readonly yc: string | null;
    readonly name: string | null;
    readonly reason: string;
  }[];
  readonly buildings: readonly {
    readonly address: string;
    readonly name: string;
    readonly floors: number | null;
    /** Another address to look from, where the register has this one in the wrong place. */
    readonly lookFrom: string | null;
    /** How far a door may be from the address, for a campus. */
    readonly reachM: number | null;
  }[];
}

export interface ShortlistBuilding {
  readonly id: string;
  readonly name: string;
  readonly address: string;
  /** `null` is measured on the drawn building. */
  readonly floors: number | null;
  readonly at: LocalPoint;
  readonly street: StreetLine | null;
  /** `null` is as far as usual. */
  readonly reachM: number | null;
  /** Outlines of its plot. Empty when the city has none for it. */
  readonly plot: readonly Ring[];
  /** Whether it is an address, or only a stretch of street. */
  readonly numbered: boolean;
}

/** A company without what depends on its building. */
export type ShortlistCompany = Omit<
  CompanyRecord,
  'floor' | 'template' | 'colour' | 'desks' | 'people' | 'withdrawn'
> & {
  /** `null` is chosen by the building and the work. */
  readonly template: OfficeTemplate | null;
  readonly registeredAtAddress: number;
};

export interface LeftOut {
  readonly name: string;
  readonly reason: string;
}

export interface Shortlist {
  readonly generated: string;
  readonly buildings: readonly ShortlistBuilding[];
  readonly companies: readonly ShortlistCompany[];
  readonly leftOut: readonly LeftOut[];
  /** Companies whose address may be a home: whatever was published of them goes. */
  readonly forget: readonly string[];
}

/** Below this much office for each home, a registration is as likely to be somebody's flat. */
const OFFICE_PER_HOME_SQFT = 1000;

const isOneOf = <T extends string>(value: unknown, options: readonly T[]): value is T =>
  options.some((option) => option === value);

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';
const isTextOrNull = (value: unknown): value is string | null => value === null || isText(value);

/** Reads the hand-written list, naming the entry that is wrong. */
export function readCurated(value: unknown): Curated {
  const fail = (where: string): never => {
    throw new SourceDataError('curated', where, 'not what is expected here');
  };
  const curated = value as Curated;
  for (const list of ['companies', 'invented', 'leftOut', 'buildings'] as const) {
    if (!Array.isArray((value as Partial<Curated> | null)?.[list])) fail(list);
  }
  for (const each of curated.companies) {
    const good =
      [each.id, each.address, each.industry, each.line, each.audience].every(isText) &&
      [each.yc, each.name, each.evidence, each.checked].every(isTextOrNull) &&
      (each.size === null || isOneOf(each.size, COMPANY_SIZES)) &&
      isOneOf(each.tier, COMPANY_TIERS) &&
      (each.evidence === null) === (each.checked === null) &&
      (each.postal === undefined || typeof each.postal === 'boolean') &&
      (each.evidence?.startsWith('https://') ?? true) &&
      (each.yc !== null || (each.name !== null && each.size !== null)) &&
      addressKey(each.address) !== null;
    if (!good) fail(`companies.${each.id}`);
  }
  for (const each of curated.invented) {
    const good =
      [each.id, each.name, each.line, each.audience, each.industry, each.street, each.near].every(
        isText,
      ) &&
      isOneOf(each.size, COMPANY_SIZES) &&
      isOneOf(each.template, OFFICE_TEMPLATES) &&
      !/\d+ /.test(each.street) &&
      addressKey(each.near) !== null;
    if (!good) fail(`invented.${each.id}`);
  }
  for (const each of curated.leftOut) {
    if (!isText(each.reason) || (each.yc === null && !isText(each.name))) fail('leftOut');
  }
  return curated;
}

const round = (value: number, by: number): number => Math.round(value * by) / by;

/** An address and its street in the drawn city. `null` when the register knows neither. */
function spotOf(
  register: RegistrationIndex,
  key: string,
): Pick<ShortlistBuilding, 'at' | 'street'> | null {
  const point = locate(register, key);
  if (point === null) return null;
  const at = toLocal(point.eastDeg, point.northDeg);
  const line = streetLine(register, key, at);
  return {
    at: { x: round(at.x, 10), z: round(at.z, 10) },
    street:
      line === null
        ? null
        : {
            x: round(line.x, 10),
            z: round(line.z, 10),
            headingRad: round(line.headingRad, 1000),
          },
  };
}

/**
 * Whether an address may be somebody's home. A shop front under flats is fine, but it takes a
 * page of the company's own to say so, and more people than fit round a kitchen table.
 */
function mayBeHome(plot: Plot | undefined, evidence: string | null, size: CompanySize): boolean {
  if (plot === undefined || plot.homes === 0) return false;
  if (plot.officeSqft / plot.homes >= OFFICE_PER_HOME_SQFT) return false;
  return evidence === null || size === '1-10';
}

export function buildShortlist(
  curated: Curated,
  sources: CompanySources,
  plots: ReadonlyMap<string, Plot>,
): Shortlist {
  const { register, listedOn, registerOn } = sources;
  const listed = new Map(sources.listed.map((company) => [company.slug, company]));
  const matches = matchCompanies(sources.listed, register);
  const matched = new Map(matches.map((match) => [match.company.slug, match]));
  const known = new Map(curated.buildings.map((each) => [addressKey(each.address), each]));

  const buildings = new Map<string, ShortlistBuilding>();
  const companies: ShortlistCompany[] = [];
  const leftOut: LeftOut[] = [];
  const forget: string[] = [];

  for (const entry of curated.companies) {
    const inFeed = entry.yc === null ? null : (listed.get(entry.yc) ?? null);
    const name = entry.name ?? inFeed?.name ?? entry.id;
    if (entry.yc !== null && (inFeed === null || inFeed.status === 'Inactive')) {
      leftOut.push({ name, reason: 'No longer in the companies feed, or no longer trading' });
      continue;
    }
    if (inFeed?.status === 'Acquired') {
      leftOut.push({ name, reason: 'Part of another company now' });
      continue;
    }
    const teamSize = inFeed?.teamSize ?? 0;
    const size = entry.size ?? (teamSize > 0 ? sizeOf(teamSize) : null);
    if (size === null) {
      leftOut.push({ name, reason: 'Nothing says how many people work there' });
      continue;
    }
    const key = addressKey(entry.address) ?? '';
    const plot = plots.get(key);
    if (mayBeHome(plot, entry.evidence, size)) {
      leftOut.push({ name, reason: 'Its address is not clearly an office' });
      forget.push(entry.id);
      continue;
    }
    const named = known.get(key);
    const spot = spotOf(register, addressKey(named?.lookFrom ?? '') ?? key);
    if (spot === null) {
      leftOut.push({
        name,
        reason: 'Nobody is registered at its address or next to it, so it has no position',
      });
      continue;
    }
    const registration =
      (entry.yc === null
        ? null
        : matched.get(entry.yc)?.registrations.find((row) => row.key === key)) ?? null;
    if (entry.evidence === null && registration === null) {
      leftOut.push({ name, reason: 'No longer registered at the address it was listed with' });
      continue;
    }
    const buildingId = addressId(key);
    if (!buildings.has(buildingId)) {
      buildings.set(buildingId, {
        id: buildingId,
        name: named?.name ?? entry.address,
        address: entry.address,
        floors: named?.floors ?? null,
        ...spot,
        // The register is sometimes a few houses out; the city's own list of addresses is not.
        at: plot?.at ?? spot.at,
        reachM: named?.reachM ?? null,
        plot: plot?.rings ?? [],
        numbered: true,
      });
    }
    const from: CompanySource[] = [];
    if (entry.evidence !== null) {
      from.push({ url: entry.evidence, for: 'address', retrieved: entry.checked ?? registerOn });
    }
    if (registration !== null) {
      const url = registerRowUrl(registration.id);
      from.push({ url, for: 'registered address', retrieved: registerOn });
    }
    if (inFeed !== null) {
      from.push({ url: LIST_URL, for: 'size and hiring', retrieved: listedOn });
    }
    companies.push({
      id: entry.id,
      name,
      kind: 'real',
      line: entry.line,
      audience: entry.audience,
      industry: entry.industry,
      size,
      hiring: inFeed?.hiring ?? null,
      buildingId,
      confidence: confidenceOf(entry.evidence, registration, entry.industry),
      sharedAddress: entry.postal === true || isSharedAddress(register, key),
      tier: entry.tier,
      template: null,
      sources: from,
      registeredAtAddress: registeredAt(register, key),
    });
  }

  for (const { street, near, ...company } of curated.invented) {
    const buildingId = `${company.id}-door`;
    const spot = spotOf(register, addressKey(near) ?? '');
    if (spot === null) throw new SourceDataError('curated', `invented.${company.id}`, 'is nowhere');
    buildings.set(buildingId, {
      id: buildingId,
      name: street,
      address: street,
      floors: null,
      ...spot,
      reachM: null,
      plot: [],
      numbered: false,
    });
    companies.push({
      ...company,
      kind: 'invented',
      hiring: true,
      buildingId,
      // There is nothing to verify, and nothing to be unsure of.
      confidence: 'unverified',
      sharedAddress: false,
      tier: 'featured',
      sources: [],
      registeredAtAddress: 0,
    });
  }

  const listedByHand = new Set(curated.companies.map(({ yc }) => yc));
  const reasons = new Map(curated.leftOut.map(({ yc, reason }) => [yc, reason]));
  for (const match of matches) {
    if (listedByHand.has(match.company.slug)) continue;
    leftOut.push({
      name: match.company.name,
      reason: reasons.get(match.company.slug) ?? whyLeftOut(match, register),
    });
  }
  for (const { yc, name, reason } of curated.leftOut) {
    if (yc === null && name !== null) leftOut.push({ name, reason });
  }
  const generated = [listedOn, registerOn].sort().at(-1) ?? registerOn;
  return { generated, buildings: [...buildings.values()], companies, leftOut, forget };
}
