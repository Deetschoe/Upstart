/**
 * The edit-delta schema.
 *
 * ```
 *   final tile  =  generated_base  +  rule output  +  ordered human deltas
 * ```
 *
 * Human edits are **never** baked into base geometry. The generator will improve and all
 * ~1,936 tiles will be re-baked; if edits lived in the geometry, every re-bake would
 * destroy every hour of human work. Storing them as a separate ordered list of
 * operations against stable {@link SourceFeatureId}s means the base can be regenerated
 * on a Tuesday and the edits re-apply on top.
 *
 * This is the load-bearing constraint of the whole contribution system. A change to this
 * file is an interface change and needs review from the editor, pipeline and engine
 * owners (see docs/ARCHITECTURE.md).
 *
 * Deltas are **append-only and attributed**, which is what gives undo, an edit history,
 * per-author credit lists, and the ability to revert one bad contributor without
 * touching anyone else's work.
 */

import type { LocalTransform } from './coords.js';
import { isLocalTransform } from './coords.js';
import { type AuthorId, type ModelId, type SourceFeatureId } from './ids.js';
import { isAuthorId, isModelId, isSourceFeatureId } from './ids.js';
import { type TileId, isTileId } from './tile.js';
import {
  isArrayOf,
  isNonEmptyString,
  isNonNegativeInteger,
  isNullOr,
  isPositiveNumber,
  isRecord,
} from './internal/guards.js';
import { DELTA_SCHEMA_VERSION } from './version.js';

export const EDIT_OPS = ['add', 'move', 'delete', 'replace', 'setHeight'] as const;
export type EditOp = (typeof EDIT_OPS)[number];

/** Fields every delta carries, whatever the operation. */
export interface EditDeltaBase {
  /** Unique within a tile. Minted by the editor; opaque here. */
  readonly deltaId: string;
  readonly op: EditOp;
  readonly author: AuthorId;
  /** Epoch milliseconds, UTC. Ordering key. */
  readonly ts: number;
  /** The tile bake revision this edit was authored against. Audit only — never a filter. */
  readonly baseBakeRevision: number;
}

/**
 * Place a model that has no counterpart in the source data.
 *
 * `featureId` is minted by the editor in the `grandfun` namespace so that later deltas
 * — a `move`, then a `delete` — have something stable to target.
 */
export interface AddDelta extends EditDeltaBase {
  readonly op: 'add';
  readonly featureId: SourceFeatureId;
  readonly modelId: ModelId;
  readonly transform: LocalTransform;
}

/** Reposition an existing feature. Absolute placement, not a relative offset. */
export interface MoveDelta extends EditDeltaBase {
  readonly op: 'move';
  readonly target: SourceFeatureId;
  readonly transform: LocalTransform;
}

/** Hide a generated feature. The base geometry still contains it; composition drops it. */
export interface DeleteDelta extends EditDeltaBase {
  readonly op: 'delete';
  readonly target: SourceFeatureId;
}

/**
 * Swap a generated feature for a library model — the main path from "extruded box" to
 * "that is actually the building on the corner".
 *
 * `transform: null` keeps the generated feature's own placement, which is the common
 * case and avoids every replacement having to restate a position it did not change.
 */
export interface ReplaceDelta extends EditDeltaBase {
  readonly op: 'replace';
  readonly target: SourceFeatureId;
  readonly modelId: ModelId;
  readonly transform: LocalTransform | null;
}

/**
 * Correct an extrusion height, in metres above the feature's terrain footprint.
 *
 * Separate from `move` because it is by far the most common correction — LiDAR-derived
 * heights are good but not perfect — and because it must survive a re-bake that changes
 * the building's geometry entirely.
 */
export interface SetHeightDelta extends EditDeltaBase {
  readonly op: 'setHeight';
  readonly target: SourceFeatureId;
  readonly heightM: number;
}

export type EditDelta = AddDelta | MoveDelta | DeleteDelta | ReplaceDelta | SetHeightDelta;

function isEditDeltaBase(value: Record<string, unknown>): boolean {
  return (
    isNonEmptyString(value['deltaId']) &&
    isAuthorId(value['author']) &&
    isNonNegativeInteger(value['ts']) &&
    isNonNegativeInteger(value['baseBakeRevision'])
  );
}

export function isEditDelta(value: unknown): value is EditDelta {
  if (!isRecord(value) || !isEditDeltaBase(value)) return false;

  switch (value['op']) {
    case 'add':
      return (
        isSourceFeatureId(value['featureId']) &&
        isModelId(value['modelId']) &&
        isLocalTransform(value['transform'])
      );
    case 'move':
      return isSourceFeatureId(value['target']) && isLocalTransform(value['transform']);
    case 'delete':
      return isSourceFeatureId(value['target']);
    case 'replace':
      return (
        isSourceFeatureId(value['target']) &&
        isModelId(value['modelId']) &&
        isNullOr(value['transform'], isLocalTransform)
      );
    case 'setHeight':
      return isSourceFeatureId(value['target']) && isPositiveNumber(value['heightM']);
    default:
      return false;
  }
}

/** The feature a delta acts on: an `add` names the feature it creates. */
export function deltaTarget(delta: EditDelta): SourceFeatureId {
  return delta.op === 'add' ? delta.featureId : delta.target;
}

/**
 * Total order for composition.
 *
 * Timestamp first, then `deltaId` as a deterministic tiebreak — two editors can produce
 * the same millisecond, and the composed city must not depend on which one's request
 * arrived first.
 */
export function compareDeltas(a: EditDelta, b: EditDelta): number {
  if (a.ts !== b.ts) return a.ts - b.ts;
  if (a.deltaId < b.deltaId) return -1;
  if (a.deltaId > b.deltaId) return 1;
  return 0;
}

/** A stable, non-mutating sort into composition order. */
export function sortDeltas(deltas: readonly EditDelta[]): readonly EditDelta[] {
  return [...deltas].sort(compareDeltas);
}

/** The append-only edit log for one tile. Stored and served independently of the bake. */
export interface TileDeltaDocument {
  readonly schemaVersion: typeof DELTA_SCHEMA_VERSION;
  readonly contractVersion: string;
  readonly tileId: TileId;
  readonly deltas: readonly EditDelta[];
}

export function isTileDeltaDocument(value: unknown): value is TileDeltaDocument {
  return (
    isRecord(value) &&
    value['schemaVersion'] === DELTA_SCHEMA_VERSION &&
    isNonEmptyString(value['contractVersion']) &&
    isTileId(value['tileId']) &&
    isArrayOf(value['deltas'], isEditDelta)
  );
}

/**
 * Precedence when the three sources of world content disagree:
 * **human deltas beat rules, rules beat generation.**
 *
 * A feature touched by a delta is *pinned* — the population rule engine must leave it
 * alone from then on, or a rule tweak would silently undo hand work.
 */
export const CONTENT_PRECEDENCE = ['generated', 'rules', 'deltas'] as const;
export type ContentLayer = (typeof CONTENT_PRECEDENCE)[number];

/** Higher wins. Exported so the composer and the rule engine cannot drift apart. */
export function contentLayerPrecedence(layer: ContentLayer): number {
  return CONTENT_PRECEDENCE.indexOf(layer);
}

/** Feature ids that human edits have claimed, and which rules must not overwrite. */
export function pinnedFeatureIds(deltas: readonly EditDelta[]): ReadonlySet<SourceFeatureId> {
  const pinned = new Set<SourceFeatureId>();
  for (const delta of deltas) {
    pinned.add(deltaTarget(delta));
  }
  return pinned;
}
