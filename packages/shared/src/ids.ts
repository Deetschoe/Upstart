/**
 * Stable identity across re-bakes.
 *
 * The generated city will be re-baked many times. Human edits are stored as deltas that
 * point at features by id, so **an id must survive regeneration or the edit is lost**.
 * That rules out array indices, geometry hashes and anything derived from position.
 *
 * A `SourceFeatureId` is therefore always derived from the identity the *upstream data
 * source* assigns — an OSM element id, a DataSF record id — or, for objects a human
 * created that have no upstream counterpart, a minted id in the `grandfun` namespace.
 *
 * ## Grammar
 *
 * ```
 *   <namespace> ":" <local-id>
 *
 *   osm:way/24601          a building footprint from OpenStreetMap
 *   osm:node/1029384       a street lamp node
 *   datasf:building/13a9f  a footprint that exists only in the DataSF extract
 *   grandfun:01J8Z2Q4      a prop a human placed with the editor
 * ```
 *
 * `local-id` is `[A-Za-z0-9._/-]+`. Colons are reserved as the namespace separator.
 *
 * CITY-PIPELINE.md writes these as bare `way/24601`. The namespace prefix is a
 * deliberate extension: deltas must be able to target DataSF-only footprints and
 * human-authored objects, and a bare `way/24601` has no room to say which universe it
 * belongs to. `osmFeatureId()` produces the canonical form.
 */

import { isNonEmptyString } from './internal/guards.js';

/** Data sources that can assign a stable feature identity. */
// `grandfun` is what the game was called before Upstart. It is in every edit ever made, and
// those are never rewritten.
export const SOURCE_NAMESPACES = ['osm', 'datasf', 'usgs', 'sfmta', 'bart', 'grandfun'] as const;

export type SourceNamespace = (typeof SOURCE_NAMESPACES)[number];

/** A stable, regeneration-surviving identity for one feature in the world. */
export type SourceFeatureId = `${SourceNamespace}:${string}`;

export const OSM_ELEMENT_TYPES = ['node', 'way', 'relation'] as const;

export type OsmElementType = (typeof OSM_ELEMENT_TYPES)[number];

const LOCAL_ID_PATTERN = /^[A-Za-z0-9._/-]+$/;
const OSM_LOCAL_ID_PATTERN = /^(node|way|relation)\/[1-9][0-9]*$/;

/** The result of splitting a {@link SourceFeatureId} into its parts. */
export interface ParsedSourceFeatureId {
  readonly namespace: SourceNamespace;
  readonly localId: string;
}

function isSourceNamespace(value: string): value is SourceNamespace {
  return (SOURCE_NAMESPACES as readonly string[]).includes(value);
}

/**
 * Split an id into namespace and local id, or return `null` if it is not well formed.
 *
 * Also enforces the per-namespace shape: an `osm:` id must name a real element type and
 * a positive integer element id, because a malformed one silently orphans every delta
 * that targets it.
 */
export function parseSourceFeatureId(value: unknown): ParsedSourceFeatureId | null {
  if (!isNonEmptyString(value)) return null;
  const separator = value.indexOf(':');
  if (separator <= 0) return null;

  const namespace = value.slice(0, separator);
  const localId = value.slice(separator + 1);
  if (!isSourceNamespace(namespace)) return null;
  if (!LOCAL_ID_PATTERN.test(localId)) return null;
  if (namespace === 'osm' && !OSM_LOCAL_ID_PATTERN.test(localId)) return null;

  return { namespace, localId };
}

export function isSourceFeatureId(value: unknown): value is SourceFeatureId {
  return parseSourceFeatureId(value) !== null;
}

/** Build the canonical id for an OpenStreetMap element. */
export function osmFeatureId(type: OsmElementType, elementId: number): SourceFeatureId {
  if (!Number.isInteger(elementId) || elementId <= 0) {
    throw new RangeError(`OSM element id must be a positive integer, received ${elementId}`);
  }
  return `osm:${type}/${elementId}`;
}

/** Build an id in an arbitrary namespace, validating the local part. */
export function sourceFeatureId(namespace: SourceNamespace, localId: string): SourceFeatureId {
  const candidate = `${namespace}:${localId}` as const;
  if (!isSourceFeatureId(candidate)) {
    throw new RangeError(`Malformed source feature id: ${candidate}`);
  }
  return candidate;
}

// ---------------------------------------------------------------------------
// Model identity
// ---------------------------------------------------------------------------

/**
 * A model in the asset library — one optimised mesh, reusable anywhere in the city.
 *
 * Distinct from a `SourceFeatureId`: a feature id says *which lamp post*, a model id
 * says *which lamp post model*. Ten thousand features share one model, which is exactly
 * what makes them a single instanced draw call.
 */
export type ModelId = `mdl_${string}`;

const MODEL_ID_PATTERN = /^mdl_[a-z0-9]{4,32}$/;

export function isModelId(value: unknown): value is ModelId {
  return typeof value === 'string' && MODEL_ID_PATTERN.test(value);
}

export function modelId(slug: string): ModelId {
  const candidate = `mdl_${slug}` as const;
  if (!isModelId(candidate)) {
    throw new RangeError(
      `Model id must match ${String(MODEL_ID_PATTERN)}, received "${candidate}"`,
    );
  }
  return candidate;
}

// ---------------------------------------------------------------------------
// Authorship
// ---------------------------------------------------------------------------

/**
 * The account that authored an edit or submitted an asset.
 *
 * Attribution is not decoration: it is how a single bad contributor's work gets reverted
 * without touching anyone else's, and how the site's credit lists are built.
 */
export type AuthorId = string;

const AUTHOR_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,30}[a-z0-9]$/;

export function isAuthorId(value: unknown): value is AuthorId {
  return typeof value === 'string' && AUTHOR_ID_PATTERN.test(value);
}
