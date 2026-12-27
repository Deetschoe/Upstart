/**
 * glTF in, plain typed arrays out.
 *
 * This is the half of tile loading that has no scene graph and no GPU in it, which is
 * exactly why it is its own file: everything below can run inside a worker, and the only
 * thing that crosses back to the main thread is a bag of transferable buffers.
 *
 * Three decisions are load-bearing.
 *
 * **Three.js does the parsing.** `GLTFLoader.parse` takes the bytes we already have, with
 * no network access and no `URL` resolution. Writing a second glTF parser here would be a
 * second renderer by another name (CLAUDE.md §1) and would be wrong the first time the
 * pipeline turns on meshopt.
 *
 * **Feature ids survive.** Every baked node carries `extras.grandfunFeatureId`, and
 * `GLTFLoader` copies node `extras` into `Object3D.userData`. That string is the only
 * thing that makes a click resolve to a stable {@link SourceFeatureId}, so it is lifted
 * out here, validated against the shared id grammar, and carried on the part — not
 * inferred later from a mesh name, which is mangled to a glTF-safe identifier by the bake
 * (`datasf:building/201006.0013758` exports as `datasfbuilding2010060013758`).
 *
 * **The result is buffers, not `BufferGeometry`.** A `BufferGeometry` cannot cross a
 * worker boundary; a `Float32Array` can, without a copy. So the payload below is the
 * narrowest description of a tile's geometry that is still enough to rebuild it, and
 * {@link tilePayloadTransferables} lists the buffers that may be moved rather than cloned.
 */

import { isSourceFeatureId, type SourceFeatureId } from '@grandfun/shared';
import {
  BufferAttribute,
  Matrix4,
  Mesh,
  type GLBufferAttribute,
  type InterleavedBufferAttribute,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** Thrown when a tile's bytes are not geometry this runtime can use. */
export class TileDecodeError extends Error {
  constructor(message: string, options?: { readonly cause?: unknown }) {
    super(message, options);
    this.name = 'TileDecodeError';
  }
}

/**
 * Which of the three buckets a baked node asked for, as written by the pipeline into
 * `extras.grandfunBucket`.
 *
 * There is no fourth value, because there is no fourth bucket.
 */
export const TILE_BUCKETS = Object.freeze(['merged', 'batched'] as const);
export type TileBucket = (typeof TILE_BUCKETS)[number];

/**
 * A vertex colour buffer.
 *
 * Kept in whatever width the bake used. The current bake writes normalised `uint8` RGBA,
 * which is a quarter the size of float RGB and identical on screen; converting it here to
 * float would quadruple both the transfer and the GPU buffer for no visible gain.
 */
export interface TileColorAttribute {
  readonly array: Uint8Array | Float32Array;
  readonly itemSize: number;
  /** True when integer values are to be read as 0..1. Always true for the `uint8` form. */
  readonly normalized: boolean;
}

/** One baked mesh, flattened out of the glTF scene graph. */
export interface TileMeshPart {
  /** The glTF node name. Diagnostic only — it is not an id. */
  readonly name: string;
  /** Stable upstream identity, or `null` for geometry no human can select (ground, roads). */
  readonly featureId: SourceFeatureId | null;
  /** Vertices in the tile's local frame — metres, relative to the manifest `originLocal`. */
  readonly position: Float32Array;
  readonly color: TileColorAttribute | null;
  readonly index: Uint16Array | Uint32Array | null;
  readonly triangles: number;
  /** What each vertex is part of, once `./tile-paint.js` has run. Four floats a vertex each. */
  readonly surface?: { readonly a: Float32Array; readonly b: Float32Array };
}

/**
 * A decoded tile, split by bucket.
 *
 * `merged` becomes one `Mesh`, `batched` becomes one `BatchedMesh`. The split is made
 * here rather than at build time because it is a property of the bake, and because it is
 * the only thing the worker knows that the main thread would otherwise have to re-derive
 * by walking every node again.
 */
export interface TileGeometryPayload {
  readonly merged: readonly TileMeshPart[];
  readonly batched: readonly TileMeshPart[];
  /** Triangles across every part. Compared against the manifest by the loader. */
  readonly triangles: number;
  /** Nodes that carried geometry but no usable position attribute. Should be empty. */
  readonly skipped: readonly string[];
}

const IDENTITY = new Matrix4();

/** Bucket named by the bake, falling back to "selectable ⇒ batched" when it says nothing. */
function bucketOf(extras: Record<string, unknown>, featureId: SourceFeatureId | null): TileBucket {
  const declared = extras['grandfunBucket'];
  if (declared === 'batched' || declared === 'merged') {
    return declared;
  }
  // An older bake, or a hand-authored GLB. A node with a stable id is one the editor is
  // expected to be able to pick, and picking requires bucket 3.
  return featureId === null ? 'merged' : 'batched';
}

function featureIdOf(extras: Record<string, unknown>): SourceFeatureId | null {
  const raw = extras['grandfunFeatureId'];
  return isSourceFeatureId(raw) ? raw : null;
}

/**
 * An attribute whose values can be read on the CPU.
 *
 * `getAttribute` is typed as possibly returning a `GLBufferAttribute` — a handle to a
 * buffer that only exists on the GPU. A loader cannot produce one, but the type says it
 * could, and there is nothing to transfer to a worker if it did.
 */
type ReadableAttribute = BufferAttribute | InterleavedBufferAttribute;

function readable(
  attribute: BufferAttribute | InterleavedBufferAttribute | GLBufferAttribute | undefined,
): ReadableAttribute | null {
  if (attribute === undefined) {
    return null;
  }
  return 'getX' in attribute ? attribute : null;
}

/**
 * Positions as `Float32Array`, in the node's world frame.
 *
 * The zero-copy path — a plain float attribute on an untransformed node — is the one the
 * current bake takes: the array is a view into the GLB's binary chunk and is handed
 * straight on. Interleaved data, a node with a transform, or some other component type
 * each pay one copy through `getX/getY/getZ`, which is the only accessor that reads an
 * interleaved stride and a normalised integer correctly.
 */
function readPositions(attribute: ReadableAttribute, worldMatrix: Matrix4): Float32Array {
  const isIdentity = worldMatrix.equals(IDENTITY);

  if (
    attribute instanceof BufferAttribute &&
    attribute.array instanceof Float32Array &&
    attribute.itemSize === 3 &&
    !attribute.normalized &&
    isIdentity
  ) {
    return attribute.array;
  }

  const positions = new Float32Array(attribute.count * 3);
  for (let vertex = 0; vertex < attribute.count; vertex += 1) {
    positions[vertex * 3] = attribute.getX(vertex);
    positions[vertex * 3 + 1] = attribute.getY(vertex);
    positions[vertex * 3 + 2] = attribute.getZ(vertex);
  }
  if (!isIdentity) {
    const element = worldMatrix.elements;
    for (let vertex = 0; vertex < positions.length; vertex += 3) {
      const x = positions[vertex] ?? 0;
      const y = positions[vertex + 1] ?? 0;
      const z = positions[vertex + 2] ?? 0;
      // Written out rather than via Vector3.applyMatrix4 so the loop allocates nothing:
      // a tile is 15,000 vertices and the heap-growth budget is ~0 MB/min.
      positions[vertex] = element[0] * x + element[4] * y + element[8] * z + element[12];
      positions[vertex + 1] = element[1] * x + element[5] * y + element[9] * z + element[13];
      positions[vertex + 2] = element[2] * x + element[6] * y + element[10] * z + element[14];
    }
  }
  return positions;
}

function readColor(attribute: ReadableAttribute | null): TileColorAttribute | null {
  if (attribute === null) {
    return null;
  }
  if (
    attribute instanceof BufferAttribute &&
    (attribute.array instanceof Uint8Array || attribute.array instanceof Float32Array)
  ) {
    return {
      array: attribute.array,
      itemSize: attribute.itemSize,
      normalized: attribute.normalized,
    };
  }
  // Interleaved, or some other component width. `getX` denormalises on the way out, so the
  // copy lands in 0..1 floats and the build step only ever has to understand two cases.
  const itemSize = Math.min(attribute.itemSize, 4);
  const converted = new Float32Array(attribute.count * itemSize);
  for (let vertex = 0; vertex < attribute.count; vertex += 1) {
    converted[vertex * itemSize] = attribute.getX(vertex);
    converted[vertex * itemSize + 1] = attribute.getY(vertex);
    converted[vertex * itemSize + 2] = attribute.getZ(vertex);
    if (itemSize > 3) {
      converted[vertex * itemSize + 3] = attribute.getW(vertex);
    }
  }
  return { array: converted, itemSize, normalized: false };
}

function readIndex(attribute: BufferAttribute | null): Uint16Array | Uint32Array | null {
  if (attribute === null) {
    return null;
  }
  const source = attribute.array;
  if (source instanceof Uint16Array || source instanceof Uint32Array) {
    return source;
  }
  const converted = new Uint32Array(attribute.count);
  for (let element = 0; element < attribute.count; element += 1) {
    converted[element] = attribute.getX(element);
  }
  return converted;
}

/**
 * Decodes one baked LOD into transferable buffers.
 *
 * Synchronous in effect — `GLTFLoader.parse` only goes async for external resources, and a
 * tile GLB has none (no textures at all: colour is per-vertex, CLAUDE.md §4) — but typed
 * as a promise because that is `parse`'s contract and a future meshopt extension will use
 * it for real.
 */
export async function decodeTileGeometry(bytes: ArrayBuffer): Promise<TileGeometryPayload> {
  const loader = new GLTFLoader();

  const gltf = await new Promise<GLTF>((resolve, reject) => {
    // The empty path is deliberate: a tile GLB must be self-contained, so any relative URI
    // inside it is a bake bug and failing to resolve it is the correct outcome.
    //
    // The try/catch is not belt-and-braces. `parse` only routes *asynchronous* failures to
    // the error callback; bytes that do not begin with the GLB magic are treated as a JSON
    // document and `JSON.parse` throws synchronously, straight past it. So a 404 page or a
    // cache entry of the wrong content type — the two failures a real network produces
    // most — would otherwise surface as a bare `SyntaxError` with no tile in the message.
    try {
      loader.parse(
        bytes,
        '',
        (result) => {
          resolve(result);
        },
        (cause) => {
          reject(new TileDecodeError('Tile geometry failed to parse as glTF', { cause }));
        },
      );
    } catch (cause) {
      reject(new TileDecodeError('Tile geometry is not glTF', { cause }));
    }
  });

  const merged: TileMeshPart[] = [];
  const batched: TileMeshPart[] = [];
  const skipped: string[] = [];
  let triangles = 0;

  gltf.scene.updateWorldMatrix(false, true);

  gltf.scene.traverse((node) => {
    if (!(node instanceof Mesh)) {
      return;
    }
    const geometry = node.geometry;
    const position = readable(geometry.getAttribute('position'));
    if (position === null) {
      skipped.push(node.name);
      return;
    }

    // `userData` is three's home for glTF `extras`. Typed as `Record<string, any>` there;
    // widened to `unknown` here so every read below has to narrow before it is trusted.
    const extras: Record<string, unknown> = node.userData;
    const featureId = featureIdOf(extras);
    const index = readIndex(geometry.getIndex());
    const part: TileMeshPart = {
      name: node.name,
      featureId,
      position: readPositions(position, node.matrixWorld),
      color: readColor(readable(geometry.getAttribute('color'))),
      index,
      triangles: Math.floor((index === null ? position.count : index.length) / 3),
    };
    triangles += part.triangles;

    if (bucketOf(extras, featureId) === 'batched') {
      batched.push(part);
    } else {
      merged.push(part);
    }
  });

  // The `GLTFLoader` result is discarded here — everything worth keeping has been lifted
  // into plain arrays. Its materials are `MeshStandardMaterial`, which GrandFun does not
  // ship (no PBR, CLAUDE.md §4); the runtime material comes from the capped registry.
  gltf.scene.traverse((node) => {
    if (!(node instanceof Mesh)) {
      return;
    }
    node.geometry.dispose();
    const material = node.material;
    if (Array.isArray(material)) {
      for (const entry of material) {
        entry.dispose();
      }
    } else {
      material.dispose();
    }
  });

  return { merged, batched, triangles, skipped };
}

// ---------------------------------------------------------------------------
// The worker protocol
// ---------------------------------------------------------------------------

/**
 * One decode job. `bytes` is transferred, not copied — the caller must not touch the
 * buffer afterwards, and does not: `fetchGeometry` hands its result straight through.
 */
export interface TileDecodeRequest {
  readonly id: number;
  readonly bytes: ArrayBuffer;
}

export type TileDecodeResponse =
  | { readonly id: number; readonly ok: true; readonly payload: TileGeometryPayload }
  | { readonly id: number; readonly ok: false; readonly message: string };

function isPartArray(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.every(
      (part: unknown) =>
        typeof part === 'object' &&
        part !== null &&
        (part as { position?: unknown }).position instanceof Float32Array,
    )
  );
}

/**
 * Guards the worker boundary.
 *
 * Both sides of this channel are our own code, so this checks the envelope rather than
 * re-validating every buffer: what it is really defending against is a `message` event
 * from something else entirely — a browser extension, a bundler's HMR client — arriving on
 * a worker port and being read as geometry.
 */
export function isTileDecodeResponse(value: unknown): value is TileDecodeResponse {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  if (typeof candidate['id'] !== 'number') {
    return false;
  }
  if (candidate['ok'] === false) {
    return typeof candidate['message'] === 'string';
  }
  if (candidate['ok'] !== true) {
    return false;
  }
  const payload = candidate['payload'];
  if (typeof payload !== 'object' || payload === null) {
    return false;
  }
  const parts = payload as Record<string, unknown>;
  return (
    isPartArray(parts['merged']) &&
    isPartArray(parts['batched']) &&
    typeof parts['triangles'] === 'number'
  );
}

/**
 * Every distinct `ArrayBuffer` behind a payload, for `postMessage`'s transfer list.
 *
 * Deduplicated because a GLB's attributes are usually views into *one* binary chunk, and
 * listing the same buffer twice is a `DataCloneError` rather than a warning.
 */
export function tilePayloadTransferables(payload: TileGeometryPayload): ArrayBuffer[] {
  const buffers = new Set<ArrayBuffer>();
  const add = (candidate: ArrayBufferLike): void => {
    if (candidate instanceof ArrayBuffer) {
      buffers.add(candidate);
    }
  };
  for (const part of [...payload.merged, ...payload.batched]) {
    add(part.position.buffer);
    if (part.color !== null) {
      add(part.color.array.buffer);
    }
    if (part.index !== null) {
      add(part.index.buffer);
    }
    if (part.surface !== undefined) {
      add(part.surface.a.buffer);
      add(part.surface.b.buffer);
    }
  }
  return [...buffers];
}
