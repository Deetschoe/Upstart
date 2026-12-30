/**
 * Companies on the map: what is known about them, where that came from, and which door they
 * are behind.
 *
 * Written by the pipeline, read by the game. Positions are local metres on the San Francisco
 * model as it is drawn, so nothing past the pipeline needs to know about the globe.
 *
 * A real company carries public, neutral facts and the sources for them. Its office, its people
 * and its work are made up, and the game says so wherever one is shown.
 */

import {
  isBoolean,
  isFiniteNumber,
  isNonEmptyString,
  isNonNegativeInteger,
  isNullOr,
  isOneOf,
  isRecord,
} from './internal/guards.js';
import { COMPANY_SCHEMA_VERSION } from './version.js';

/** `invented` companies are where anything unflattering is allowed to happen. */
export const COMPANY_KINDS = ['real', 'invented'] as const;
export type CompanyKind = (typeof COMPANY_KINDS)[number];

/** How sure anybody is that a company is at its address. */
export const ADDRESS_CONFIDENCES = ['verified', 'likely', 'unverified'] as const;
export type AddressConfidence = (typeof ADDRESS_CONFIDENCES)[number];

export const COMPANY_TIERS = ['landmark', 'featured', 'standard'] as const;
export type CompanyTier = (typeof COMPANY_TIERS)[number];

/** `lab` is a workshop with benches. `wet-lab` is where there are fume hoods and freezers. */
export const OFFICE_TEMPLATES = [
  'shared-desk',
  'loft',
  'startup-floor',
  'lab',
  'wet-lab',
  'tower',
] as const;
export type OfficeTemplate = (typeof OFFICE_TEMPLATES)[number];

/** Headcount as a band: an exact figure is out of date before it is written down. */
export const COMPANY_SIZES = ['1-10', '11-50', '51-200', '201-1000', '1000+'] as const;
export type CompanySize = (typeof COMPANY_SIZES)[number];

export interface CompanySource {
  readonly url: string;
  /** What was taken from it: "description", "address". */
  readonly for: string;
  /** `YYYY-MM-DD`. */
  readonly retrieved: string;
}

export interface CompanyRecord {
  /** Stable for good: saves refer to it. Lower case, digits and hyphens. */
  readonly id: string;
  readonly name: string;
  readonly kind: CompanyKind;
  /** What it does, in one line of our own. */
  readonly line: string;
  /** Who it is for, as the end of "It's for ...". */
  readonly audience: string;
  readonly industry: string;
  readonly size: CompanySize;
  /** Whether its public listing says it is hiring. `null` when that is not known. */
  readonly hiring: boolean | null;
  readonly buildingId: string;
  /** Which floor its made-up office is on. `1` is the street. */
  readonly floor: number;
  readonly confidence: AddressConfidence;
  /** Many companies are registered at this address, which may only be a mailbox. */
  readonly sharedAddress: boolean;
  readonly tier: CompanyTier;
  readonly template: OfficeTemplate;
  /** `#rrggbb`, chosen by us. Not a brand colour lifted from anywhere. */
  readonly colour: string;
  readonly desks: number;
  readonly people: number;
  /** Empty for an invented company and never for a real one. */
  readonly sources: readonly CompanySource[];
  /**
   * Taken off the map. The record stays, so that a save naming it still has something to read,
   * but nothing shows it, hires for it or opens its door.
   */
  readonly withdrawn: boolean;
}

/** One street door, with everybody whose office is behind it. */
export interface CompanyBuilding {
  readonly id: string;
  /** What the directory in the lobby is headed with. */
  readonly name: string;
  readonly address: string;
  readonly floors: number;
  /** The middle of the doorway on the wall, and the way somebody walking out would face. */
  readonly door: { readonly x: number; readonly z: number; readonly headingRad: number };
}

export interface CompanyCatalogue {
  readonly schemaVersion: number;
  /** `YYYY-MM-DD`. */
  readonly generated: string;
  readonly buildings: readonly CompanyBuilding[];
  readonly companies: readonly CompanyRecord[];
}

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const COLOUR = /^#[0-9a-f]{6}$/;

const matches = (value: unknown, pattern: RegExp): value is string =>
  typeof value === 'string' && pattern.test(value);

function isCompanySource(value: unknown): value is CompanySource {
  return (
    isRecord(value) &&
    matches(value['url'], /^https:\/\/\S+$/) &&
    isNonEmptyString(value['for']) &&
    matches(value['retrieved'], DAY)
  );
}

export function isCompanyRecord(value: unknown): value is CompanyRecord {
  if (!isRecord(value)) return false;
  const { sources } = value;
  return (
    matches(value['id'], ID) &&
    isNonEmptyString(value['name']) &&
    isOneOf(value['kind'], COMPANY_KINDS) &&
    isNonEmptyString(value['line']) &&
    isNonEmptyString(value['audience']) &&
    isNonEmptyString(value['industry']) &&
    isOneOf(value['size'], COMPANY_SIZES) &&
    isNullOr(value['hiring'], isBoolean) &&
    matches(value['buildingId'], ID) &&
    isNonNegativeInteger(value['floor']) &&
    value['floor'] >= 1 &&
    isOneOf(value['confidence'], ADDRESS_CONFIDENCES) &&
    isBoolean(value['sharedAddress']) &&
    isOneOf(value['tier'], COMPANY_TIERS) &&
    isOneOf(value['template'], OFFICE_TEMPLATES) &&
    matches(value['colour'], COLOUR) &&
    isNonNegativeInteger(value['desks']) &&
    isNonNegativeInteger(value['people']) &&
    Array.isArray(sources) &&
    sources.every(isCompanySource) &&
    (value['kind'] === 'real') === sources.length > 0 &&
    isBoolean(value['withdrawn'])
  );
}

export function isCompanyBuilding(value: unknown): value is CompanyBuilding {
  if (!isRecord(value)) return false;
  const { door } = value;
  return (
    matches(value['id'], ID) &&
    isNonEmptyString(value['name']) &&
    isNonEmptyString(value['address']) &&
    isNonNegativeInteger(value['floors']) &&
    value['floors'] >= 1 &&
    isRecord(door) &&
    isFiniteNumber(door['x']) &&
    isFiniteNumber(door['z']) &&
    isFiniteNumber(door['headingRad'])
  );
}

/** Whole or not at all: every company has a building, and no id is used twice. */
export function isCompanyCatalogue(value: unknown): value is CompanyCatalogue {
  if (!isRecord(value) || value['schemaVersion'] !== COMPANY_SCHEMA_VERSION) return false;
  const { buildings, companies } = value;
  if (!matches(value['generated'], DAY)) return false;
  if (!Array.isArray(buildings) || !buildings.every(isCompanyBuilding)) return false;
  if (!Array.isArray(companies) || !companies.every(isCompanyRecord)) return false;
  const doors = new Map(buildings.map((building) => [building.id, building]));
  return (
    doors.size === buildings.length &&
    new Set(companies.map(({ id }) => id)).size === companies.length &&
    companies.every(({ buildingId, floor }) => floor <= (doors.get(buildingId)?.floors ?? 0))
  );
}
