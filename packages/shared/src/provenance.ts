/**
 * Asset provenance.
 *
 * Most 3D models on the internet cannot be shipped in a public game, and most datasets
 * carry attribution obligations. This type is the record that says where a thing came
 * from and what may be done with it.
 *
 * **There is deliberately no "unknown" licence.** A dropdown with an unknown option
 * becomes a dropdown where everything is unknown. An asset without a complete
 * {@link AssetProvenance} does not enter the library — retrofitting provenance onto 500
 * already-published models is miserable, and the gate has to exist before the palette
 * does.
 *
 * The same type covers both directions of the pipeline: a community-uploaded prop, and
 * the upstream datasets (OSM under ODbL, DataSF public domain, Mapillary CC-BY-SA) that
 * a baked tile is derived from.
 */

import {
  isBoolean,
  isIsoTimestamp,
  isNonEmptyString,
  isNonNegativeInteger,
  isNullOr,
  isOneOf,
  isPositiveNumber,
  isRecord,
} from './internal/guards.js';
import { type AuthorId, isAuthorId } from './ids.js';
import { PROVENANCE_SCHEMA_VERSION } from './version.js';

/**
 * Licences an asset may be admitted under.
 *
 * SPDX identifiers where one exists. `original-work` means the submitter created it and
 * licenses it to the project; it still requires attribution so the credit lists work.
 */
export const ASSET_LICENCES = [
  'CC0-1.0',
  'CC-BY-4.0',
  'CC-BY-SA-4.0',
  'ODbL-1.0',
  // Added 2026-08-16 for downloaded ML models (the MediaPipe face landmarker,
  // content/face/). Apache-2.0 permits commercial use and modification and requires the
  // notice be preserved — which is what `attribution` carries. An *interface change*,
  // reviewed like any other: no schema bump, because the field's meaning is unchanged
  // and validators only widen.
  'Apache-2.0',
  'public-domain',
  'original-work',
] as const;

export type AssetLicence = (typeof ASSET_LICENCES)[number];

/** Licences under which the author may be omitted. Everything else must credit someone. */
const ATTRIBUTION_EXEMPT: readonly AssetLicence[] = ['CC0-1.0', 'public-domain'];

export function requiresAttribution(licence: AssetLicence): boolean {
  return !ATTRIBUTION_EXEMPT.includes(licence);
}

/**
 * What the optimiser did to an uploaded asset.
 *
 * Recorded because the budget check is an acceptance criterion: a prop that arrives at
 * 40,000 triangles and leaves at 150 should be able to prove it, and a prop that cannot
 * be simplified under budget is rejected rather than quietly shipped.
 */
export interface AssetOptimizationRecord {
  /** e.g. `gltf-transform`. */
  readonly tool: string;
  readonly toolVersion: string;
  readonly triangleCountBefore: number;
  readonly triangleCountAfter: number;
  readonly byteLengthBefore: number;
  readonly byteLengthAfter: number;
  /** Largest texture dimension after resize. 4K textures never survive this step. */
  readonly maxTextureDimensionPx: number;
}

export function isAssetOptimizationRecord(value: unknown): value is AssetOptimizationRecord {
  return (
    isRecord(value) &&
    isNonEmptyString(value['tool']) &&
    isNonEmptyString(value['toolVersion']) &&
    isNonNegativeInteger(value['triangleCountBefore']) &&
    isNonNegativeInteger(value['triangleCountAfter']) &&
    isNonNegativeInteger(value['byteLengthBefore']) &&
    isNonNegativeInteger(value['byteLengthAfter']) &&
    isPositiveNumber(value['maxTextureDimensionPx'])
  );
}

/** Where an asset or dataset came from, and on what terms it may be used. */
export interface AssetProvenance {
  readonly schemaVersion: typeof PROVENANCE_SCHEMA_VERSION;
  /** Human-readable name of the asset or dataset. */
  readonly title: string;
  /** Where it came from. Required — there is no anonymous path into the library. */
  readonly sourceUrl: string;
  readonly licence: AssetLicence;
  /**
   * Credit line. Required unless {@link requiresAttribution} says otherwise, which
   * {@link isAssetProvenance} enforces rather than trusting the caller.
   */
  readonly attribution: string | null;
  /**
   * The submitter's explicit "I have the right to submit this" declaration.
   *
   * Typed as the literal `true`: a record where this is `false` is not a rejected
   * submission, it is an unrepresentable value.
   */
  readonly rightsDeclared: true;
  readonly submittedBy: AuthorId;
  readonly submittedAt: string;
  /** `null` for datasets and for assets that have not been through the optimiser yet. */
  readonly optimization: AssetOptimizationRecord | null;
}

export function isAssetProvenance(value: unknown): value is AssetProvenance {
  if (!isRecord(value)) return false;
  if (value['schemaVersion'] !== PROVENANCE_SCHEMA_VERSION) return false;

  const licence = value['licence'];
  if (!isOneOf(licence, ASSET_LICENCES)) return false;

  const attribution = value['attribution'];
  if (!isNullOr(attribution, isNonEmptyString)) return false;
  if (requiresAttribution(licence) && attribution === null) return false;

  return (
    isNonEmptyString(value['title']) &&
    isNonEmptyString(value['sourceUrl']) &&
    isBoolean(value['rightsDeclared']) &&
    value['rightsDeclared'] === true &&
    isAuthorId(value['submittedBy']) &&
    isIsoTimestamp(value['submittedAt']) &&
    isNullOr(value['optimization'], isAssetOptimizationRecord)
  );
}
