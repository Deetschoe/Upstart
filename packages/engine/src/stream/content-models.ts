/**
 * The content-folder model library: atlased prop geometry for delta-placed features.
 *
 * `scripts/meshy/atlas.mjs` packs every generated prop into geometry-only GLBs plus one
 * shared 1024px texture, described by an `index.json` next to them. This module fetches
 * that manifest, loads the GLBs, and assigns the atlas to the shared textured material —
 * so ten different props still cost one material, one texture and (per tile) one draw
 * call per model.
 *
 * Loading is fire-and-forget: `createContentModels` returns immediately and `ready`
 * flips when everything is resident. A missing index (production build without content,
 * dev server not running) is a library with no models, not an error — the city renders,
 * the props ship later, which is the same posture `tile-models.ts` takes.
 */

import { isModelId, type ModelId } from '@grandfun/shared';
import {
  Mesh,
  MeshLambertMaterial,
  SRGBColorSpace,
  TextureLoader,
  type BufferGeometry,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { MaterialKey, MaterialRegistry } from '../render/materials.js';

interface ContentModelIndexEntry {
  readonly file: string;
  readonly modelId: string;
  readonly heightM: number;
}

interface ContentModelIndex {
  readonly atlas: string;
  readonly models: readonly ContentModelIndexEntry[];
}

function isContentModelIndex(value: unknown): value is ContentModelIndex {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record['atlas'] === 'string' &&
    Array.isArray(record['models']) &&
    record['models'].every((entry: unknown) => {
      if (typeof entry !== 'object' || entry === null) {
        return false;
      }
      const model = entry as Record<string, unknown>;
      return (
        typeof model['file'] === 'string' &&
        typeof model['modelId'] === 'string' &&
        typeof model['heightM'] === 'number'
      );
    })
  );
}

export interface ContentModels {
  /**
   * True once loading has settled — successfully OR as "this folder has nothing".
   * A missing folder is an empty library, not a permanently-pending one: consumers
   * gate on `ready` and must not wait forever for content that will never exist.
   */
  readonly ready: boolean;
  /** Geometry for `model`, or `null` when the folder has no such model (yet). */
  geometry(model: ModelId): BufferGeometry | null;
  /** The registry key every geometry from this folder draws with. */
  readonly materialKey: MaterialKey;
  /** Model ids the folder declared, in manifest order. Empty until ready. */
  ids(): readonly ModelId[];
  dispose(): void;
}

export interface ContentModelsOptions {
  /** Folder holding index.json, the GLBs and the atlas. Must end with `/`. */
  readonly baseUri: string;
  readonly materials: MaterialRegistry;
  /** Registry key to bind the folder's atlas to. Defaults to `'props-atlas'`. */
  readonly materialKey?: MaterialKey;
  /** Called once loading settles, ready or failed. Tests and the overlay hook here. */
  readonly onSettled?: (loaded: number) => void;
}

/** Merges every mesh in a GLB scene into the first geometry's buffers, transforms applied. */
function firstGeometry(sceneRoot: {
  traverse(callback: (object: unknown) => void): void;
}): BufferGeometry | null {
  const geometries: BufferGeometry[] = [];
  sceneRoot.traverse((object: unknown) => {
    if (object instanceof Mesh) {
      const mesh = object;
      mesh.updateWorldMatrix(true, false);
      const cloned = (mesh.geometry as BufferGeometry).clone();
      cloned.applyMatrix4(mesh.matrixWorld);
      geometries.push(cloned);
    }
  });
  const first = geometries[0];
  if (first === undefined) {
    return null;
  }
  // The atlas step already flattens each prop to a single primitive; if a future asset
  // carries more, the extras are dropped loudly rather than silently mis-merged.
  if (geometries.length > 1) {
    console.warn(`content model has ${String(geometries.length)} meshes; using the first`);
    for (const extra of geometries.slice(1)) {
      extra.dispose();
    }
  }
  first.computeBoundingBox();
  first.computeBoundingSphere();
  return first;
}

export function createContentModels(options: ContentModelsOptions): ContentModels {
  const materialKey: MaterialKey = options.materialKey ?? 'props-atlas';
  const geometries = new Map<ModelId, BufferGeometry>();
  const order: ModelId[] = [];
  let ready = false;
  let disposed = false;

  void (async () => {
    try {
      const response = await fetch(`${options.baseUri}index.json`);
      if (!response.ok) {
        return;
      }
      const parsed: unknown = await response.json();
      if (!isContentModelIndex(parsed)) {
        console.warn(`content model index at ${options.baseUri} is malformed; ignoring it`);
        return;
      }

      const texture = await new TextureLoader().loadAsync(`${options.baseUri}${parsed.atlas}`);
      // glTF UV convention: v origin at the top, no flip. TextureLoader defaults to
      // flipY=true for DOM-style images, which would sample every cell upside down.
      texture.flipY = false;
      texture.colorSpace = SRGBColorSpace;

      const loader = new GLTFLoader();
      for (const entry of parsed.models) {
        if (!isModelId(entry.modelId)) {
          console.warn(`content model "${entry.file}" declares invalid id ${entry.modelId}`);
          continue;
        }
        const gltf = await loader.loadAsync(`${options.baseUri}${entry.file}`);
        if (disposed) {
          return;
        }
        const geometry = firstGeometry(gltf.scene);
        if (geometry === null) {
          continue;
        }
        geometry.name = entry.modelId;
        geometries.set(entry.modelId, geometry);
        order.push(entry.modelId);
      }

      const material = options.materials.get(materialKey);
      if (material instanceof MeshLambertMaterial) {
        material.map = texture;
        material.needsUpdate = true;
      }
    } catch (cause) {
      // Same posture as a missing tile: a folder that fails to load is a city without
      // its street furniture, not a crash.
      console.warn(`content models at ${options.baseUri} failed to load`, cause);
    } finally {
      ready = true;
      options.onSettled?.(geometries.size);
    }
  })();

  return {
    get ready(): boolean {
      return ready;
    },
    geometry(model: ModelId): BufferGeometry | null {
      return geometries.get(model) ?? null;
    },
    materialKey,
    ids(): readonly ModelId[] {
      return order;
    },
    dispose(): void {
      disposed = true;
      for (const geometry of geometries.values()) {
        geometry.dispose();
      }
      geometries.clear();
    },
  };
}
