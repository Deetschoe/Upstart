/**
 * The whole of San Francisco, loaded on demand, to look at.
 *
 * This is a **viewer**, not the city. `san_francisco_california_usa.glb` is an 84 MB source
 * asset carrying 1.59 million triangles: ten times the download budget and four and a half
 * times the triangle budget, in one object, with no tiling and no LOD. It cannot be the
 * world the game runs in, and nothing here pretends otherwise — `docs/SF-TERRAIN-IMPORT.md`
 * describes the pipeline work that would turn it into one, and that work is not this.
 *
 * What it is for is the question the tiled bake cannot answer: *what does the city actually
 * look like*. Nine tiles of the Mission is 750 m across. This is 6.8 km by 4.8 km, with the
 * hills in it, and being able to fly over it is worth breaking every budget for as long as
 * the player is looking at it — which is why entering is explicit, why leaving restores the
 * tiled world, and why the overlay is told the truth about what it is drawing rather than
 * being spared the number.
 *
 * ## It never ships in the bundle
 *
 * The GLB is fetched by URL at the moment it is asked for. It is not imported, so no
 * bundler ever sees it, so `dist/` stays under the 8 MB budget that CI enforces. In
 * development Vite serves it from the repo root; a production build simply will not find it,
 * and {@link loadSfPreview} reports that as a missing asset rather than hanging.
 *
 * ## Georeference
 *
 * The asset's horizontal units are Web Mercator metres — 26.5% too long at this latitude —
 * and its vertical units are true metres. The correction is a uniform horizontal scale and
 * an offset, fitted offline by `scripts/fit-sf-georef.mjs` and read from
 * `content/georef/`. No geodetic coordinate appears in this file, and none may: the
 * conversion happens once, in tooling, and reaches the browser as three numbers.
 */

import {
  Box3,
  Mesh,
  MeshLambertMaterial,
  Vector3,
  type Group,
  type Material,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { bakeSfHeightfield, type SfHeightfield } from './sf-heightfield.js';

/**
 * What `scripts/fit-sf-georef.mjs` writes, reduced to the part the runtime applies.
 *
 * The stored document carries provenance too — the landmarks, the fit residual, the licence
 * — and none of that is read here. It is recorded for the human who has to re-fit this when
 * the asset is re-exported, which is the whole reason §2.3 of the import plan insists the
 * calibration be a file rather than a constant in a function.
 */
export interface SfGeoref {
  readonly horizontalScale: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly offsetZ: number;
}

export interface SfPreviewBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  /** Highest point in the model, engine metres. Buena Vista Park, at about 167 m. */
  readonly maxY: number;
}

export interface SfPreview {
  /** Parent this into the scene. Already in engine metres, already in the right place. */
  readonly root: Object3D;
  readonly bounds: SfPreviewBounds;
  readonly triangles: number;
  /**
   * The ground, sampled in O(1) — and the only thing in this model that knows where a wall
   * is. Baked here rather than by the runtime because it is a property of the asset, and
   * because the pass that builds it wants the geometry before anything else has touched it.
   */
  readonly heightfield: SfHeightfield;
  /** Removes it from the scene and frees every buffer it owns. */
  dispose(): void;
}

export interface LoadSfPreviewOptions {
  /** Where the GLB is served from. */
  readonly modelUrl: string;
  /** Where the fitted calibration is served from. */
  readonly georefUrl: string;
  /** Called with 0..1 as the model downloads, or with `null` when the length is unknown. */
  readonly onProgress?: (fraction: number | null) => void;
  readonly signal?: AbortSignal;
}

/** Thrown for every failure mode a caller can usefully tell the player apart. */
export class SfPreviewError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SfPreviewError';
  }
}

function isGeoref(value: unknown): value is SfGeoref {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  for (const key of ['horizontalScale', 'offsetX', 'offsetY', 'offsetZ']) {
    const field = record[key];
    if (typeof field !== 'number' || !Number.isFinite(field)) {
      return false;
    }
  }
  // A zero or negative scale collapses or mirrors the city, and both look like a load
  // failure rather than a bad number. Refusing here makes the cause readable.
  return (record['horizontalScale'] as number) > 0;
}

/**
 * Reads the fitted calibration.
 *
 * Hand-written validation, per house style — a runtime schema library is payload this
 * budget has spent elsewhere. The `transform` block is the only part the runtime consumes.
 */
export async function fetchSfGeoref(url: string, signal?: AbortSignal): Promise<SfGeoref> {
  const response = await fetch(url, signal === undefined ? {} : { signal });
  if (!response.ok) {
    throw new SfPreviewError(
      `No georeference at ${url} (${String(response.status)}). Run: node scripts/fit-sf-georef.mjs --write`,
    );
  }
  const document: unknown = await response.json();
  const transform =
    typeof document === 'object' && document !== null
      ? (document as Record<string, unknown>)['transform']
      : undefined;
  if (!isGeoref(transform)) {
    throw new SfPreviewError(`Georeference at ${url} has no usable transform block`);
  }
  return {
    horizontalScale: transform.horizontalScale,
    offsetX: transform.offsetX,
    offsetY: transform.offsetY,
    offsetZ: transform.offsetZ,
  };
}

/**
 * Streams the GLB into an `ArrayBuffer`, reporting progress.
 *
 * `GLTFLoader.loadAsync` has an `onProgress` of its own, but it only fires when the server
 * sends a length and it gives nothing to hang a cancel on. At 84 MB the difference between
 * a progress bar and a frozen tab is the difference between a feature and a bug report, so
 * the bytes are pulled here and handed to the parser already in memory.
 */
async function fetchModelBytes(options: LoadSfPreviewOptions): Promise<ArrayBuffer> {
  const { modelUrl, onProgress, signal } = options;
  const response = await fetch(modelUrl, signal === undefined ? {} : { signal });
  if (!response.ok) {
    throw new SfPreviewError(
      `No model at ${modelUrl} (${String(response.status)}). ` +
        'The terrain export is only served by the dev server; a production build does not carry it.',
    );
  }

  const declared = Number(response.headers.get('content-length') ?? '');
  const total = Number.isFinite(declared) && declared > 0 ? declared : null;
  const body = response.body;
  if (body === null) {
    // No streaming body — a test double, or a browser that gave us the whole thing at once.
    onProgress?.(null);
    return response.arrayBuffer();
  }

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    chunks.push(value);
    received += value.byteLength;
    onProgress?.(total === null ? null : Math.min(1, received / total));
  }

  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes.buffer;
}

/**
 * `glTF` in ASCII — the first four bytes of every binary glTF file.
 *
 * Checked because of the one failure a fresh clone actually hits. The asset is stored in
 * git-lfs (see `.gitattributes`), and a clone made without `git lfs install` gets a 130-byte
 * text pointer with the same filename. Three.js parses that as far as "Unsupported glTF
 * versions", which sends whoever reads it looking for an exporter bug that is not there.
 */
const GLB_MAGIC = 0x46546c67;

function assertBinaryGltf(bytes: ArrayBuffer, modelUrl: string): void {
  if (bytes.byteLength >= 4 && new DataView(bytes).getUint32(0, true) === GLB_MAGIC) {
    return;
  }
  throw new SfPreviewError(
    `${modelUrl} is not a binary glTF. If this is a fresh clone, it is a git-lfs pointer: ` +
      'run `git lfs install` then `git lfs pull`.',
  );
}

function triangleCountOf(root: Object3D): number {
  let triangles = 0;
  root.traverse((node) => {
    if (!(node instanceof Mesh)) {
      return;
    }
    const geometry = node.geometry;
    const index = geometry.getIndex();
    const position = geometry.getAttribute('position');
    if (index !== null) {
      triangles += index.count / 3;
    } else if (position !== undefined) {
      triangles += position.count / 3;
    }
  });
  return Math.round(triangles);
}

/**
 * Replaces the asset's materials with the game's flat look.
 *
 * The export ships two materials and no textures at all, so there is nothing to preserve and
 * every reason to swap: `CLAUDE.md` rules out PBR outright, and a `MeshStandardMaterial`
 * across 1.59 million triangles is the single most expensive thing this preview could do.
 * Lambert with vertex colours where they exist is both cheaper and closer to how the rest of
 * the city looks.
 *
 * The replacements are owned by the preview and disposed with it. They are deliberately
 * *not* taken from the shared `MaterialRegistry`: that registry is capped at 20 keys and
 * budgeted for the streamed city, and a viewer that is already over every other budget has
 * no business spending entries there.
 */
function restyle(root: Object3D, owned: Material[]): void {
  const replaced = new Map<Material, MeshLambertMaterial>();
  root.traverse((node) => {
    if (!(node instanceof Mesh)) {
      return;
    }
    const source = node.material;
    if (Array.isArray(source)) {
      // No primitive in this asset has a material array; if a re-export ever produces one,
      // leaving it alone is better than guessing which slot is which.
      return;
    }
    let flat = replaced.get(source);
    if (flat === undefined) {
      flat = new MeshLambertMaterial({
        color: 0xb9b4a8,
        vertexColors: 'vertexColors' in source ? source.vertexColors : false,
      });
      replaced.set(source, flat);
      owned.push(flat);
    }
    node.material = flat;
    // Exactly one realtime shadow caster is budgeted for the whole game and it is the
    // player. A 1.59-million-triangle shadow pass would be the end of the frame.
    node.castShadow = false;
    node.receiveShadow = true;
    source.dispose();
  });
}

/**
 * Downloads, reprojects and returns the whole city as one object.
 *
 * The scale is applied to `x` and `z` only. The vertical is already true metres — scaling it
 * with the horizontal is precisely the mistake that would make every hill 21% too shallow,
 * which is the failure `docs/SF-TERRAIN-IMPORT.md` §2 exists to prevent.
 */
export async function loadSfPreview(options: LoadSfPreviewOptions): Promise<SfPreview> {
  const [georef, bytes] = await Promise.all([
    fetchSfGeoref(options.georefUrl, options.signal),
    fetchModelBytes(options),
  ]);

  assertBinaryGltf(bytes, options.modelUrl);

  const gltf = await new GLTFLoader().parseAsync(bytes, '');
  const root: Group = gltf.scene;

  root.scale.set(georef.horizontalScale, 1, georef.horizontalScale);
  root.position.set(georef.offsetX, georef.offsetY, georef.offsetZ);
  root.updateMatrixWorld(true);

  const owned: Material[] = [];
  restyle(root, owned);

  const box = new Box3().setFromObject(root);
  const size = new Vector3();
  box.getSize(size);
  // An empty or degenerate box means the parse produced no geometry, which otherwise shows
  // up as a camera placed at infinity looking at nothing.
  if (!Number.isFinite(size.x) || size.x <= 0) {
    throw new SfPreviewError('Model parsed but contains no geometry');
  }

  // After `restyle`, which does not touch geometry, and before anything is drawn. A quarter
  // of a second against a download measured in seconds, and it is what makes the ground
  // free to sample for the rest of the session.
  const heightfield = bakeSfHeightfield(root);

  return {
    root,
    bounds: {
      minX: box.min.x,
      maxX: box.max.x,
      minZ: box.min.z,
      maxZ: box.max.z,
      maxY: box.max.y,
    },
    heightfield,
    triangles: triangleCountOf(root),
    dispose(): void {
      root.removeFromParent();
      root.traverse((node) => {
        if (node instanceof Mesh) {
          node.geometry.dispose();
        }
      });
      for (const material of owned) {
        material.dispose();
      }
    },
  };
}
