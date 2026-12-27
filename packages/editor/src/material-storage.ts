/**
 * Local-only memory of which material override sits on which feature.
 *
 * ## Why this is not a delta
 *
 * `docs/ARCHITECTURE.md` records material reassignment as "survives reload: no", and the
 * reason is the delta schema: there is no `setMaterial` op, and adding one is an interface
 * change to `packages/shared` — a version bump and a review, not something an editor
 * feature may help itself to. So the editor writes material edits through
 * `createSetPropertyCommand`, which is `persists: false` and whose `toDeltas()` returns
 * `[]`; a re-skinned wall can never leak into `content/deltas/`.
 *
 * That left generated facades dying at F5, which makes the texture generator a toy. This
 * module takes the same narrow escape hatch {@link ScriptStorage} already took for script
 * bodies: the assignment lives in this machine's `localStorage` and nowhere else. Nothing
 * here constructs, imports or references `EditDelta`, and the only way that changes is by
 * importing a module this file deliberately does not import.
 *
 * ## What survives, and what does not
 *
 * A stored entry is keyed by {@link SourceFeatureId}. A baked city feature's id is derived
 * from the bake and is the same string on the next load, so its skin comes back. An
 * *authored* placement is keyed by a session-scoped id, so its skin comes back only within
 * the session that placed it — after a reload the placement itself is a different feature.
 *
 * Restoring is driven by the editor, at the moment a feature becomes addressable — a pick,
 * a placement — because that is the only moment the scene can resolve the id to a subtree.
 */

import type { SourceFeatureId } from '@grandfun/shared';
import type {
  EditorMaterialRegistry,
  MaterialOverride,
  RestoreOverridesResult,
} from './editor-materials.js';
import { restoreMaterialOverrides } from './editor-materials.js';
import type { Object3D } from 'three';

/**
 * The `localStorage` shape, narrowed to the three methods used.
 *
 * Injected rather than reached for, so the tests stay headless and so there is exactly one
 * place to look when asking where a material override can end up. Structurally identical to
 * `ScriptStorage` on purpose: the runtime hands both the same object.
 */
export interface MaterialStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Versioned so a future shape change is detected rather than silently mis-parsed. */
export const MATERIAL_STORAGE_KEY = 'grandfun.editor.materials.v1';

const MATERIAL_STORAGE_VERSION = 1;

/** One feature's whole override set, as plain JSON-safe data. */
export interface PersistedMaterials {
  readonly featureId: SourceFeatureId;
  readonly overrides: readonly MaterialOverride[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Hand-written and dependency-free, next to the type it guards. */
export function isMaterialOverride(value: unknown): value is MaterialOverride {
  if (!isRecord(value)) {
    return false;
  }
  const slotId = value['slotId'];
  const opacity = value['opacity'];
  const mapUrl = value['mapUrl'];
  return (
    typeof slotId === 'string' &&
    slotId.length > 0 &&
    typeof opacity === 'number' &&
    Number.isFinite(opacity) &&
    opacity >= 0 &&
    opacity <= 1 &&
    (mapUrl === null || (typeof mapUrl === 'string' && mapUrl.length > 0))
  );
}

export function isPersistedMaterials(value: unknown): value is PersistedMaterials {
  if (!isRecord(value)) {
    return false;
  }
  const featureId = value['featureId'];
  const overrides = value['overrides'];
  return (
    typeof featureId === 'string' &&
    featureId.length > 0 &&
    Array.isArray(overrides) &&
    overrides.every(isMaterialOverride)
  );
}

/**
 * Reads the stored overrides back.
 *
 * Anything unreadable — absent, not JSON, wrong version, wrong shape — returns `[]`. A
 * corrupt store loses local skins, which is annoying; throwing on load would take the
 * editor down on startup, which is worse.
 */
export function loadPersistedMaterials(storage: MaterialStorage): readonly PersistedMaterials[] {
  const raw = storage.getItem(MATERIAL_STORAGE_KEY);
  if (raw === null) {
    return Object.freeze([]);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return Object.freeze([]);
  }
  if (!isRecord(parsed) || parsed['version'] !== MATERIAL_STORAGE_VERSION) {
    return Object.freeze([]);
  }
  const entries = parsed['entries'];
  if (!Array.isArray(entries)) {
    return Object.freeze([]);
  }
  const kept: PersistedMaterials[] = [];
  for (const entry of entries) {
    if (isPersistedMaterials(entry)) {
      kept.push(
        Object.freeze({
          featureId: entry.featureId,
          overrides: Object.freeze(
            entry.overrides.map((override) => Object.freeze({ ...override })),
          ),
        }),
      );
    }
  }
  return Object.freeze(kept);
}

export function savePersistedMaterials(
  storage: MaterialStorage,
  entries: readonly PersistedMaterials[],
): void {
  if (entries.length === 0) {
    storage.removeItem(MATERIAL_STORAGE_KEY);
    return;
  }
  storage.setItem(
    MATERIAL_STORAGE_KEY,
    JSON.stringify({ version: MATERIAL_STORAGE_VERSION, entries }),
  );
}

// ---------------------------------------------------------------------------
// The store
// ---------------------------------------------------------------------------

export interface MaterialOverrideStore {
  /** What is remembered for a feature. Empty when nothing is. */
  overridesFor(featureId: SourceFeatureId): readonly MaterialOverride[];
  /** Replace a feature's whole override set. An empty set forgets it. */
  remember(featureId: SourceFeatureId, overrides: readonly MaterialOverride[]): void;
  forget(featureId: SourceFeatureId): void;
  /** Everything remembered, in insertion order. */
  entries(): readonly PersistedMaterials[];
  /**
   * Replay what is remembered for a feature onto a freshly resolved subtree.
   *
   * Returns `null` when nothing is remembered, so the caller can tell "restored nothing"
   * from "had nothing to restore" without inspecting counts.
   */
  restore(
    featureId: SourceFeatureId,
    subtree: Object3D,
    registry: EditorMaterialRegistry,
  ): Promise<RestoreOverridesResult | null>;
  clear(): void;
}

export interface MaterialOverrideStoreOptions {
  /** `null` keeps the whole thing in memory — the shape the tests and headless use want. */
  readonly storage?: MaterialStorage | null;
  readonly onDiagnostic?: (message: string) => void;
}

export function createMaterialOverrideStore(
  options: MaterialOverrideStoreOptions = {},
): MaterialOverrideStore {
  const storage = options.storage ?? null;
  const diagnose = options.onDiagnostic ?? ((): void => {});
  const byFeature = new Map<SourceFeatureId, readonly MaterialOverride[]>();

  if (storage !== null) {
    for (const entry of loadPersistedMaterials(storage)) {
      byFeature.set(entry.featureId, entry.overrides);
    }
  }

  function entries(): readonly PersistedMaterials[] {
    return Object.freeze(
      [...byFeature].map(([featureId, overrides]) => Object.freeze({ featureId, overrides })),
    );
  }

  /**
   * Writes are swallowed rather than thrown.
   *
   * A quota error arrives in the middle of a gesture whose scene change has already landed;
   * throwing there would abort a texture assignment the player can see on the building, and
   * leave the editor claiming a failure that did not happen. Losing the *memory* of the edit
   * is the smaller loss, and the diagnostic says so.
   */
  function flush(): void {
    if (storage === null) {
      return;
    }
    try {
      savePersistedMaterials(storage, entries());
    } catch (error) {
      diagnose(
        `[grandfun] material overrides not saved locally: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  return {
    overridesFor(featureId) {
      return byFeature.get(featureId) ?? Object.freeze([]);
    },
    remember(featureId, overrides) {
      if (overrides.length === 0) {
        if (byFeature.delete(featureId)) {
          flush();
        }
        return;
      }
      byFeature.set(
        featureId,
        Object.freeze(overrides.map((override) => Object.freeze({ ...override }))),
      );
      flush();
    },
    forget(featureId) {
      if (byFeature.delete(featureId)) {
        flush();
      }
    },
    entries,
    async restore(featureId, subtree, registry) {
      const overrides = byFeature.get(featureId);
      if (overrides === undefined || overrides.length === 0) {
        return null;
      }
      const result = await restoreMaterialOverrides(subtree, overrides, registry);
      if (result.failedTextures.length > 0) {
        diagnose(
          `[grandfun] ${String(result.failedTextures.length)} texture(s) for ${featureId} would not load`,
        );
      }
      return result;
    },
    clear() {
      byFeature.clear();
      if (storage !== null) {
        storage.removeItem(MATERIAL_STORAGE_KEY);
      }
    },
  };
}
