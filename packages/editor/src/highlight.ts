/**
 * Showing which thing is selected, without spending a material on it.
 *
 * A selected building is tinted by writing its *instance colour* — `BatchedMesh.setColorAt`
 * for buildings, `InstancedMesh.setColorAt` for props. Both are per-instance data on a mesh
 * that already exists, so a selection costs no new `Material`, no new geometry, no second
 * draw call and no outline pass. Three.js recompiles the one shared material once, the
 * first time a colour appears (`USE_BATCHING_COLOR` / `USE_INSTANCING_COLOR`); it does not
 * clone it. The material budget in CLAUDE.md is 20 for the entire city, and an editor-only
 * highlight material would be a permanent tenant of it.
 *
 * ## What cannot be highlighted, and why that is correct
 *
 * A feature in the merged-static bucket — ground, roads, the low-detail ring — is part of
 * one `Mesh` covering a whole tile bucket, with no per-feature handle. Tinting it would
 * tint the tile. Those features stay selectable and inspectable and simply do not light up;
 * {@link SelectionHighlight.unsupported} reports how many, so the UI can say so rather than
 * leaving the user to wonder whether the click registered. Faking it with a second material
 * or an outline mesh is the trade this file exists to refuse.
 *
 * ## Why the previous colour is stored rather than assumed white
 *
 * `getColorAt` answers white when no colour has ever been written, so the common case
 * restores exactly. Storing it anyway means a future bake that ships per-instance tinting
 * survives being selected and deselected, instead of being quietly reset to white the first
 * time somebody clicks it.
 */

import { Color, type Object3D } from 'three';
import type { PickSource } from './picking.js';
import type { SelectionEntry } from './selection.js';
import type { SourceFeatureId } from '@grandfun/shared';

/** An RGB multiplier, not a colour: it is multiplied into whatever the mesh already is. */
export interface TintFactor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/**
 * Warm and over-bright: ×2 red, ×1.4 green, ×0.4 blue.
 *
 * Over 1 because the instance colour multiplies the surface, and a factor at or below 1 can
 * only darken — a selected dark facade would read as "in shadow" rather than "selected".
 * Warm because GrandFun's palette is matte and unsaturated, so nothing in the baked city
 * competes with it, and because the one realtime shadow caster is the sun: a cool tint gets
 * confused with the shaded side of a block.
 */
export const SELECTION_TINT: TintFactor = Object.freeze({ r: 2, g: 1.4, b: 0.4 });

/**
 * The per-instance colour API, matched structurally rather than with `instanceof`.
 *
 * pnpm resolves `three` per package, so the `BatchedMesh` the engine built and the
 * `BatchedMesh` class this file could import are not guaranteed to be the same constructor,
 * and `instanceof` across two copies is silently false. Method presence is true either way.
 */
interface InstanceTintTarget {
  setColorAt(index: number, color: Color): unknown;
  getColorAt(index: number, target: Color): unknown;
}

/** `InstancedMesh` allocates the attribute on write but leaves the upload flag alone. */
interface MaybeInstanceColor {
  readonly instanceColor?: { needsUpdate: boolean } | null | undefined;
}

/**
 * `Partial`, but readable by an `exactOptionalPropertyTypes` build: an absent member has to
 * be typed as `undefined` rather than merely optional before it can be tested for.
 */
type Probe<T> = { [K in keyof T]?: T[K] | undefined };

function tintTargetOf(object: Object3D, source: PickSource): InstanceTintTarget | null {
  if (source === 'object') {
    return null;
  }
  const candidate: Object3D & Probe<InstanceTintTarget> = object;
  if (typeof candidate.setColorAt !== 'function' || typeof candidate.getColorAt !== 'function') {
    return null;
  }
  return candidate as Object3D & InstanceTintTarget;
}

function flushInstanceColor(object: Object3D): void {
  const attribute = (object as Object3D & MaybeInstanceColor).instanceColor;
  if (attribute !== undefined && attribute !== null) {
    attribute.needsUpdate = true;
  }
}

interface TintedInstance {
  readonly target: InstanceTintTarget;
  readonly object: Object3D;
  readonly index: number;
  readonly previous: Color;
}

export interface SelectionHighlightOptions {
  readonly tint?: TintFactor;
}

export interface SelectionHighlight {
  /** How many entries are actually tinted right now. */
  readonly count: number;
  /** How many entries in the last {@link set} had no per-instance handle to tint. */
  readonly unsupported: number;
  set(entries: readonly SelectionEntry[]): void;
  clear(): void;
}

export function createSelectionHighlight(
  options: SelectionHighlightOptions = {},
): SelectionHighlight {
  const tint = options.tint ?? SELECTION_TINT;

  const tinted = new Map<SourceFeatureId, TintedInstance>();
  // One scratch colour for the whole highlight. `set` runs on every click and on every
  // frame of a drag box; allocating a Color per entry is heap growth the budget does not
  // have room for.
  const scratch = new Color();
  let unsupported = 0;

  const restore = (entry: TintedInstance): void => {
    entry.target.setColorAt(entry.index, entry.previous);
    flushInstanceColor(entry.object);
  };

  const paint = (entry: SelectionEntry): boolean => {
    const target = tintTargetOf(entry.object, entry.source);
    if (target === null) {
      return false;
    }
    const previous = new Color();
    target.getColorAt(entry.index, previous);
    scratch.setRGB(previous.r * tint.r, previous.g * tint.g, previous.b * tint.b);
    target.setColorAt(entry.index, scratch);
    flushInstanceColor(entry.object);
    tinted.set(entry.featureId, { target, object: entry.object, index: entry.index, previous });
    return true;
  };

  return {
    get count(): number {
      return tinted.size;
    },

    get unsupported(): number {
      return unsupported;
    },

    set(entries: readonly SelectionEntry[]): void {
      const wanted = new Map<SourceFeatureId, SelectionEntry>();
      for (const entry of entries) {
        wanted.set(entry.featureId, entry);
      }

      // Restore first, always. A tile that reloaded hands back the same feature id on a new
      // mesh; repainting before restoring would leave the old instance tinted forever, and
      // the old mesh is exactly the one nobody has a reference to any more.
      for (const [featureId, instance] of tinted) {
        const still = wanted.get(featureId);
        if (
          still === undefined ||
          still.object !== instance.object ||
          still.index !== instance.index
        ) {
          restore(instance);
          tinted.delete(featureId);
        }
      }

      unsupported = 0;
      for (const entry of entries) {
        if (tinted.has(entry.featureId)) {
          continue;
        }
        if (!paint(entry)) {
          unsupported += 1;
        }
      }
    },

    clear(): void {
      for (const instance of tinted.values()) {
        restore(instance);
      }
      tinted.clear();
      unsupported = 0;
    },
  };
}
