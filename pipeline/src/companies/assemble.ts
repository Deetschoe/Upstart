/**
 * The last step: a shortlist and the doors that were found for it, as the two published files.
 *
 * Everything made up about an office is chosen here, by the company's id and not by a dice, so
 * the same company has the same floor and the same colour after every run.
 */

import {
  COMPANY_SCHEMA_VERSION,
  isCompanyCatalogue,
  type AddressConfidence,
  type CompanyBuilding,
  type CompanyCatalogue,
  type CompanyRecord,
  type CompanySize,
  type CompanyTier,
  type OfficeTemplate,
} from '@upstart/shared';

import { SHARED_FROM } from './match.js';
import type { Shortlist, ShortlistCompany } from './shortlist.js';

/** What the placing tool found at a building: a door, or why there is none. */
export type Placed =
  { readonly door: CompanyBuilding['door']; readonly floors: number } | { readonly fault: string };

export interface Candidate {
  /** From 1. The best known and the surest first, those left out after them. */
  readonly rank: number;
  readonly name: string;
  readonly onTheMap: boolean;
  /** Only for one that is on the map or was close: the rest could be somebody's home. */
  readonly address: string | null;
  readonly confidence: AddressConfidence | null;
  readonly registeredAtAddress: number | null;
  readonly reasons: readonly string[];
}

export interface CandidateList {
  readonly schemaVersion: number;
  readonly generated: string;
  readonly candidates: readonly Candidate[];
}

const TIER_ORDER: readonly CompanyTier[] = ['landmark', 'featured', 'standard'];
const CONFIDENCE_ORDER: readonly AddressConfidence[] = ['verified', 'likely', 'unverified'];
const SIZE_ORDER: readonly CompanySize[] = ['1000+', '201-1000', '51-200', '11-50', '1-10'];

/** Muted, readable with white on top, and nobody's brand on purpose. */
const COLOURS: readonly string[] = Object.freeze([
  '#3f6f8f',
  '#8a5a44',
  '#4f7a5b',
  '#7a5c8e',
  '#a2653a',
  '#3d7a78',
  '#94506a',
  '#5d6b3c',
  '#4a5a94',
  '#8c7434',
  '#5e6470',
  '#a05252',
]);

const ROOM: Readonly<Record<CompanySize, { readonly desks: number; readonly people: number }>> =
  Object.freeze({
    '1-10': { desks: 6, people: 3 },
    '11-50': { desks: 10, people: 5 },
    '51-200': { desks: 16, people: 7 },
    '201-1000': { desks: 22, people: 9 },
    '1000+': { desks: 28, people: 10 },
  });

const WORKSHOPS: ReadonlySet<string> = new Set([
  'Farming',
  'Hardware',
  'Manufacturing',
  'Robotics',
  'Space',
]);

/** Whoever works with cells, molecules or patients. The software for them is written in offices. */
const LIFE_SCIENCE: ReadonlySet<string> = new Set([
  'Biotech',
  'Cell-grown food',
  'Chemistry',
  'Diagnostics',
  'Health devices',
  'Lab automation',
  'Lab space',
  'Lab tools',
  'Research institute',
]);

const TOWER_FROM_FLOORS = 20;
/** The brick and timber south of Market does not get higher than this. */
const LOFT_UP_TO_FLOORS = 4;

/** FNV-1a: small, and the same on every machine. */
function numberOf(text: string): number {
  let hash = 0x811c9dc5;
  for (const letter of text)
    hash = Math.imul(hash ^ (letter.codePointAt(0) ?? 0), 0x01000193) >>> 0;
  return hash;
}

export function templateOf(
  { template, industry, size }: Pick<ShortlistCompany, 'template' | 'industry' | 'size'>,
  floors: number,
): OfficeTemplate {
  if (template !== null) return template;
  if (LIFE_SCIENCE.has(industry)) return 'wet-lab';
  if (WORKSHOPS.has(industry)) return 'lab';
  const large = size === '1000+' || size === '201-1000';
  if (large && floors >= TOWER_FROM_FLOORS) return 'tower';
  if (size === '1-10') return 'shared-desk';
  return floors <= LOFT_UP_TO_FLOORS ? 'loft' : 'startup-floor';
}

/** Upstairs where there is an upstairs, and a floor to itself for as long as there are floors. */
function floorOf(id: string, floors: number, taken: ReadonlySet<number>): number {
  if (floors === 1) return 1;
  const choices = floors - 1;
  const first = numberOf(id) % choices;
  for (let step = 0; step < choices; step += 1) {
    const floor = 2 + ((first + step) % choices);
    if (!taken.has(floor)) return floor;
  }
  return 2 + first;
}

const byRank = (a: ShortlistCompany, b: ShortlistCompany): number =>
  TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier) ||
  CONFIDENCE_ORDER.indexOf(a.confidence) - CONFIDENCE_ORDER.indexOf(b.confidence) ||
  SIZE_ORDER.indexOf(a.size) - SIZE_ORDER.indexOf(b.size) ||
  (a.id < b.id ? -1 : 1);

function reasonsFor(company: ShortlistCompany): readonly string[] {
  const reasons = company.sources.flatMap((source) => {
    if (source.for === 'address')
      return ['A page of its own, or an official one, names the address'];
    if (source.for === 'registered address') return ['Registered there under exactly this name'];
    return [];
  });
  if (company.confidence === 'unverified') {
    reasons.push('The registration does not say what kind of work is done there, or says another');
  }
  if (company.registeredAtAddress >= SHARED_FROM) {
    reasons.push(
      `${String(company.registeredAtAddress)} registrations share the address, which may be a mailbox`,
    );
  } else if (company.sharedAddress) {
    reasons.push('It works from everywhere, and the address takes in its post');
  }
  return reasons;
}

/**
 * Whoever was on the map before and is not any more stays in the file, withdrawn, behind the door
 * they had: a save may still name them. Only one whose address may be a home goes altogether.
 */
export function assemble(
  shortlist: Shortlist,
  placed: ReadonlyMap<string, Placed>,
  before: CompanyCatalogue | null,
): { readonly catalogue: CompanyCatalogue; readonly candidates: CandidateList } {
  const buildings = new Map<string, CompanyBuilding>();
  for (const { id, name, address } of shortlist.buildings) {
    const found = placed.get(id);
    if (found === undefined || 'fault' in found) continue;
    buildings.set(id, { id, name, address, floors: found.floors, door: found.door });
  }

  const companies: CompanyRecord[] = [];
  const taken = new Map<string, Set<number>>();
  const ranked: Omit<Candidate, 'rank'>[] = [];
  const dropped: Omit<Candidate, 'rank'>[] = [];
  const addresses = new Map(shortlist.buildings.map(({ id, address }) => [id, address]));
  for (const company of [...shortlist.companies].sort(byRank)) {
    const { registeredAtAddress, template, ...record } = company;
    const building = buildings.get(company.buildingId);
    const candidate = {
      name: company.name,
      onTheMap: building !== undefined,
      address: addresses.get(company.buildingId) ?? null,
      confidence: company.confidence,
      registeredAtAddress,
    };
    if (building === undefined) {
      const found = placed.get(company.buildingId);
      const fault = found !== undefined && 'fault' in found ? found.fault : 'nobody looked';
      dropped.push({ ...candidate, reasons: [`No usable door: ${fault}`] });
      continue;
    }
    const floors = taken.get(building.id) ?? new Set<number>();
    const floor = floorOf(company.id, building.floors, floors);
    taken.set(building.id, floors.add(floor));
    companies.push({
      ...record,
      floor,
      template: templateOf({ ...company, template }, building.floors),
      colour: COLOURS[numberOf(company.id) % COLOURS.length] ?? '#5e6470',
      ...ROOM[company.size],
      withdrawn: false,
    });
    if (company.kind === 'real') ranked.push({ ...candidate, reasons: reasonsFor(company) });
  }

  const present = new Set(companies.map(({ id }) => id));
  for (const old of before?.companies ?? []) {
    if (present.has(old.id) || shortlist.forget.includes(old.id)) continue;
    const door = before?.buildings.find(({ id }) => id === old.buildingId);
    const building = buildings.get(old.buildingId) ?? door;
    if (building === undefined) continue;
    buildings.set(building.id, building);
    companies.push({ ...old, floor: Math.min(old.floor, building.floors), withdrawn: true });
  }

  const inUse = new Set(companies.map(({ buildingId }) => buildingId));
  const catalogue: CompanyCatalogue = {
    schemaVersion: COMPANY_SCHEMA_VERSION,
    generated: shortlist.generated,
    buildings: [...buildings.values()].filter(({ id }) => inUse.has(id)),
    companies,
  };
  if (!isCompanyCatalogue(catalogue)) throw new Error('The catalogue is not a catalogue.');

  const others = shortlist.leftOut.map(({ name, reason }) => ({
    name,
    onTheMap: false,
    address: null,
    confidence: null,
    registeredAtAddress: null,
    reasons: [reason],
  }));
  return {
    catalogue,
    candidates: {
      schemaVersion: COMPANY_SCHEMA_VERSION,
      generated: shortlist.generated,
      candidates: [...ranked, ...dropped, ...others].map((each, i) => ({ rank: i + 1, ...each })),
    },
  };
}
