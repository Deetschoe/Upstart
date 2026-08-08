/**
 * Assembling a tile's meshes into one glTF 2.0 document.
 *
 * ## Layout
 *
 * Three buffer views for the whole file — positions, colours, indices — with one accessor
 * per node addressing a slice of each. The obvious alternative, three buffer views per
 * node, costs about 275 extra bytes of JSON per building; at 115 buildings a tile that is
 * 32 KB of structure describing 60 KB of data. Sharing the views cuts the JSON to roughly
 * 535 bytes per building.
 *
 * Sharing has one requirement worth stating: glTF §3.6.2.4 says that when two or more
 * accessors use the same buffer view, `byteStride` MUST be defined on it. So the two
 * vertex views carry an explicit stride (12 and 4) even though the data is tightly packed
 * and the stride is implied. The index view does not — `byteStride` is only meaningful for
 * vertex attributes and a validator flags it on an ELEMENT_ARRAY_BUFFER view.
 *
 * ## Nodes are the feature-id carrier
 *
 * `TILE_FEATURE_ID_ENCODINGS` currently offers exactly one option, `gltf-node-extras`, and
 * its contract is that "each selectable node carries `extras.grandfunFeatureId`". So every
 * building is its own node with its own primitive. That is also what makes the batched
 * bucket work: individually addressable geometry, one draw call.
 *
 * Each node additionally carries `extras.grandfunBucket`, naming which of the three
 * runtime buckets it belongs to. The engine is the thing that decodes bytes into buckets;
 * this is the pipeline stating, per node, which bucket it intends — so the decoder reads a
 * declaration instead of inferring one from a node-count heuristic.
 *
 * ## Coordinates are tile-relative
 *
 * `TileManifest.originLocal` is documented as the point "geometry inside the LOD assets is
 * expressed relative to", so positions are written as `absolute − origin`. Every stage
 * upstream of here works in absolute local metres — that is the frame the heightfield, the
 * clipper and the tile assignment all share, and translating earlier would mean translating
 * in four places instead of one. The subtraction happens once, at the moment the bytes are
 * written.
 *
 * The reported `bounds` stay absolute, because `TileBounds` is a footprint on the local
 * ground plane and the streamer culls with it before it has loaded any geometry.
 *
 * ## Materials
 *
 * Exactly one, named `grandfun_city_vertex`, with no textures and no extensions. It is
 * metallic-0 / rough-1 with a white base factor, which is the closest core glTF gets to
 * "the colour is in the vertex buffer, please do not do anything clever". `KHR_materials_
 * unlit` would express the intent better and is deliberately not used: it would make the
 * bake depend on an extension the unwritten runtime decoder might not enable, and a file
 * that fails to load is worse than one whose material the engine replaces anyway.
 */

import { encodeJson } from '../core/json.js';
import { OutputError } from '../core/errors.js';
import { toFloat32 } from '../core/num.js';
import { packGlb, padTo4 } from './glb.js';
import type { MeshBounds, MeshData } from '../mesh/mesh.js';
import type { LocalPosition, SourceFeatureId } from '@grandfun/shared';

/** Which runtime bucket a node belongs to. There is no fourth option. */
export type RenderBucket = 'merged' | 'batched';

export interface GltfNodeSpec {
  readonly name: string;
  readonly mesh: MeshData;
  /** Present for individually selectable geometry; null for merged static terrain/roads. */
  readonly featureId: SourceFeatureId | null;
  readonly bucket: RenderBucket;
}

export interface GlbResult {
  readonly bytes: Uint8Array;
  readonly triangleCount: number;
  readonly vertexCount: number;
  readonly nodeCount: number;
  readonly materialCount: number;
  /**
   * One call for the merged static mesh, one for the batched buildings.
   *
   * This is the number the budget is checked against, and it is a claim about how the
   * runtime will draw the file, not a count of primitives. It is honest only as long as
   * the batched nodes really do go into a `BatchedMesh`; the caveat about
   * `WEBGL_multi_draw` is in the bake report rather than buried here.
   */
  readonly drawCallEstimate: number;
  /** Absolute local-frame bounds, not shifted by the origin. */
  readonly bounds: MeshBounds;
}

const COMPONENT_FLOAT = 5126;
const COMPONENT_UNSIGNED_SHORT = 5123;
const COMPONENT_UNSIGNED_INT = 5125;
const TARGET_ARRAY_BUFFER = 34962;
const TARGET_ELEMENT_ARRAY_BUFFER = 34963;

interface Accessor {
  bufferView: number;
  byteOffset: number;
  componentType: number;
  count: number;
  type: string;
  normalized?: boolean;
  min?: number[];
  max?: number[];
}

/**
 * Builds the GLB for one LOD of one tile.
 *
 * `generator` and `bakeRevision` go into `asset`, so a file found on disk in six months
 * says what produced it. Neither is a timestamp: a clock reading would make two bakes of
 * identical input produce different bytes.
 */
export function buildTileGlb(
  nodes: readonly GltfNodeSpec[],
  origin: LocalPosition,
  generator: string,
  bakeRevision: number,
): GlbResult {
  const used = nodes.filter((node) => node.mesh.triangleCount > 0);
  if (used.length === 0) {
    throw new OutputError('cannot build a GLB with no geometry; the caller must skip empty tiles');
  }

  // --- Pass one: lay out the binary chunk. ---
  let positionBytes = 0;
  let colourBytes = 0;
  let indexBytes = 0;
  for (const node of used) {
    positionBytes += node.mesh.positions.byteLength;
    colourBytes += node.mesh.colours.byteLength;
    // Every node's index block starts 4-byte aligned so a u16 accessor and a u32 accessor
    // can share the view without either landing on a bad offset.
    indexBytes += padTo4(indexByteLengthOf(node.mesh));
  }

  const positionsStart = 0;
  const coloursStart = padTo4(positionsStart + positionBytes);
  const indicesStart = padTo4(coloursStart + colourBytes);
  const binaryLength = indicesStart + indexBytes;

  const binary = new Uint8Array(binaryLength);
  const binaryView = new DataView(binary.buffer);

  const accessors: Accessor[] = [];
  const meshes: Record<string, unknown>[] = [];
  const gltfNodes: Record<string, unknown>[] = [];

  let positionCursor = 0;
  let colourCursor = 0;
  let indexCursor = 0;
  let triangleCount = 0;
  let vertexCount = 0;
  let bounds: MeshBounds | null = null;
  let mergedNodes = 0;
  let batchedNodes = 0;

  for (const node of used) {
    const mesh = node.mesh;

    // Positions, shifted into the tile-relative frame. Written through a DataView in
    // explicit little-endian rather than by `set`ting a Float32Array view, because the
    // latter inherits the host's byte order and this file has to be identical on any
    // machine that bakes it.
    for (let index = 0; index < mesh.positions.length; index += 1) {
      const axis = index % 3;
      const shift = axis === 0 ? origin.x : axis === 1 ? origin.y : origin.z;
      binaryView.setFloat32(
        positionsStart + positionCursor + index * 4,
        toFloat32((mesh.positions[index] ?? 0) - shift),
        true,
      );
    }
    const positionAccessor = accessors.length;
    accessors.push({
      bufferView: 0,
      byteOffset: positionCursor,
      componentType: COMPONENT_FLOAT,
      count: mesh.vertexCount,
      type: 'VEC3',
      // Accessor bounds describe the stored values, so they are shifted too. A validator
      // compares these against the buffer and rejects the file if they disagree.
      min: [
        toFloat32(mesh.bounds.minX - origin.x),
        toFloat32(mesh.bounds.minY - origin.y),
        toFloat32(mesh.bounds.minZ - origin.z),
      ],
      max: [
        toFloat32(mesh.bounds.maxX - origin.x),
        toFloat32(mesh.bounds.maxY - origin.y),
        toFloat32(mesh.bounds.maxZ - origin.z),
      ],
    });
    positionCursor += mesh.positions.byteLength;

    binary.set(mesh.colours, coloursStart + colourCursor);
    const colourAccessor = accessors.length;
    accessors.push({
      bufferView: 1,
      byteOffset: colourCursor,
      componentType: 5121, // UNSIGNED_BYTE
      count: mesh.vertexCount,
      type: 'VEC4',
      normalized: true,
    });
    colourCursor += mesh.colours.byteLength;

    // Indices, narrowed to u16 wherever the node's own vertex range allows it. Indices are
    // accessor-relative, so a 40-vertex building indexes 0..39 no matter where in the
    // shared buffer view it sits — which is exactly why the narrowing is safe.
    const wide = mesh.vertexCount > 65_536;
    const indexOffset = indexCursor;
    for (let index = 0; index < mesh.indices.length; index += 1) {
      const value = mesh.indices[index] ?? 0;
      if (wide) binaryView.setUint32(indicesStart + indexOffset + index * 4, value, true);
      else binaryView.setUint16(indicesStart + indexOffset + index * 2, value, true);
    }
    const indexAccessor = accessors.length;
    accessors.push({
      bufferView: 2,
      byteOffset: indexOffset,
      componentType: wide ? COMPONENT_UNSIGNED_INT : COMPONENT_UNSIGNED_SHORT,
      count: mesh.indices.length,
      type: 'SCALAR',
    });
    indexCursor += padTo4(indexByteLengthOf(mesh));

    meshes.push({
      name: node.name,
      primitives: [
        {
          attributes: { POSITION: positionAccessor, COLOR_0: colourAccessor },
          indices: indexAccessor,
          material: 0,
          mode: 4, // TRIANGLES
        },
      ],
    });

    const extras: Record<string, unknown> = { grandfunBucket: node.bucket };
    if (node.featureId !== null) extras['grandfunFeatureId'] = node.featureId;
    gltfNodes.push({ name: node.name, mesh: meshes.length - 1, extras });

    triangleCount += mesh.triangleCount;
    vertexCount += mesh.vertexCount;
    bounds =
      bounds === null
        ? mesh.bounds
        : {
            minX: Math.min(bounds.minX, mesh.bounds.minX),
            minY: Math.min(bounds.minY, mesh.bounds.minY),
            minZ: Math.min(bounds.minZ, mesh.bounds.minZ),
            maxX: Math.max(bounds.maxX, mesh.bounds.maxX),
            maxY: Math.max(bounds.maxY, mesh.bounds.maxY),
            maxZ: Math.max(bounds.maxZ, mesh.bounds.maxZ),
          };
    if (node.bucket === 'merged') mergedNodes += 1;
    else batchedNodes += 1;
  }

  const document = {
    asset: {
      version: '2.0',
      generator,
      extras: { grandfunBakeRevision: bakeRevision },
    },
    scene: 0,
    scenes: [{ nodes: gltfNodes.map((_, index) => index) }],
    nodes: gltfNodes,
    meshes,
    materials: [
      {
        name: 'grandfun_city_vertex',
        pbrMetallicRoughness: {
          baseColorFactor: [1, 1, 1, 1],
          metallicFactor: 0,
          roughnessFactor: 1,
        },
        doubleSided: false,
      },
    ],
    accessors,
    bufferViews: [
      {
        buffer: 0,
        byteOffset: positionsStart,
        byteLength: positionBytes,
        byteStride: 12,
        target: TARGET_ARRAY_BUFFER,
      },
      {
        buffer: 0,
        byteOffset: coloursStart,
        byteLength: colourBytes,
        byteStride: 4,
        target: TARGET_ARRAY_BUFFER,
      },
      {
        buffer: 0,
        byteOffset: indicesStart,
        byteLength: indexBytes,
        target: TARGET_ELEMENT_ARRAY_BUFFER,
      },
    ],
    buffers: [{ byteLength: binaryLength }],
  };

  // Compact JSON: this chunk is machine-read, and pretty-printing a 115-node document adds
  // several kilobytes of whitespace to every tile.
  const json = new TextEncoder().encode(JSON.stringify(document));
  const bytes = packGlb(json, binary);

  if (bounds === null) {
    throw new OutputError('geometry present but no bounds computed');
  }

  return {
    bytes,
    triangleCount,
    vertexCount,
    nodeCount: used.length,
    materialCount: 1,
    // A bucket that has no nodes costs no draw call. A tile of nothing but terrain is one
    // call, not two, and reporting two would quietly inflate every budget check.
    drawCallEstimate: (mergedNodes > 0 ? 1 : 0) + (batchedNodes > 0 ? 1 : 0),
    bounds,
  };
}

function indexByteLengthOf(mesh: MeshData): number {
  return mesh.indices.length * (mesh.vertexCount > 65_536 ? 4 : 2);
}

/** Re-exported for the validator, which parses the JSON chunk it just wrote. */
export function decodeGltfJson(json: Uint8Array): unknown {
  return JSON.parse(new TextDecoder().decode(json)) as unknown;
}

/** Convenience for tests and tooling that want the document without the container. */
export { encodeJson };
