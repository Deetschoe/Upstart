import { osmFeatureId } from '@grandfun/shared';
import { describe, expect, it } from 'vitest';
import { MeshBuilder } from '../mesh/mesh.js';
import { OutputError } from '../core/errors.js';
import { buildTileGlb, decodeGltfJson } from './document.js';
import { unpackGlb } from './glb.js';
import type { GltfNodeSpec } from './document.js';
import type { LocalPosition } from '@grandfun/shared';
import type { MeshData } from '../mesh/mesh.js';
import type { Rgb } from '../config/palette.js';

const GENERATOR = 'grandfun-pipeline/test';
const REVISION = 107_261_721;
/** A ring-0 tile origin: 250 m multiples, as `tileOriginLocal` produces. */
const ORIGIN: LocalPosition = { x: -500, y: 0, z: 1_250 };

const GREY: Rgb = { r: 128, g: 128, b: 128 };

/** One upward triangle at an absolute local position. */
function triangleAt(x: number, y: number, z: number, colour: Rgb = GREY): MeshData {
  const builder = new MeshBuilder();
  builder.addTriangle({ x, y, z }, { x: x + 10, y, z }, { x, y, z: z - 10 }, colour);
  return builder.build();
}

/**
 * A mesh with more vertices than a u16 index can address, built directly rather than
 * through `MeshBuilder` so the test costs one allocation instead of 22,000 method calls.
 */
function hugeMesh(vertexCount: number): MeshData {
  const positions = new Float32Array(vertexCount * 3);
  for (let vertex = 0; vertex < vertexCount; vertex += 1) {
    positions[vertex * 3] = -500 + (vertex % 250);
    positions[vertex * 3 + 1] = 20;
    positions[vertex * 3 + 2] = 1_250 - Math.floor(vertex / 250);
  }
  return {
    positions,
    colours: new Uint8Array(vertexCount * 4).fill(200),
    indices: Uint32Array.from([0, vertexCount - 2, vertexCount - 1]),
    vertexCount,
    triangleCount: 1,
    bounds: { minX: -500, minY: 20, minZ: 987, maxX: -251, maxY: 20, maxZ: 1_250 },
  };
}

/** The parsed glTF JSON of a built tile. */
interface Gltf {
  readonly asset: { version: string; generator: string; extras: Record<string, unknown> };
  readonly scene: number;
  readonly scenes: readonly { nodes: number[] }[];
  readonly nodes: readonly { name: string; mesh: number; extras: Record<string, unknown> }[];
  readonly meshes: readonly {
    name: string;
    primitives: readonly {
      attributes: Record<string, number>;
      indices: number;
      material: number;
      mode: number;
    }[];
  }[];
  readonly materials: readonly Record<string, unknown>[];
  readonly accessors: readonly {
    bufferView: number;
    byteOffset: number;
    componentType: number;
    count: number;
    type: string;
    normalized?: boolean;
    min?: number[];
    max?: number[];
  }[];
  readonly bufferViews: readonly {
    buffer: number;
    byteOffset: number;
    byteLength: number;
    byteStride?: number;
    target: number;
  }[];
  readonly buffers: readonly { byteLength: number }[];
}

function openGlb(bytes: Uint8Array): { gltf: Gltf; binary: Uint8Array } {
  const { json, binary } = unpackGlb(bytes, 'tile.glb');
  return { gltf: decodeGltfJson(json) as Gltf, binary };
}

const TERRAIN: GltfNodeSpec = {
  name: 'terrain',
  mesh: triangleAt(-500, 20, 1_250),
  featureId: null,
  bucket: 'merged',
};
const BUILDING: GltfNodeSpec = {
  name: 'building/osm:way/24601',
  mesh: triangleAt(-430, 32, 1_180),
  featureId: osmFeatureId('way', 24_601),
  bucket: 'batched',
};

describe('buildTileGlb', () => {
  it('emits one glTF 2.0 document with a single material', () => {
    // One material family for the whole city; the "facade atlas" the brief asks for is a
    // palette rather than an image, so there is nothing to bind per node.
    const { gltf } = openGlb(buildTileGlb([TERRAIN, BUILDING], ORIGIN, GENERATOR, REVISION).bytes);
    expect(gltf.asset.version).toBe('2.0');
    expect(gltf.asset.generator).toBe(GENERATOR);
    expect(gltf.asset.extras['grandfunBakeRevision']).toBe(REVISION);
    expect(gltf.materials).toHaveLength(1);
    expect(gltf.materials[0]?.['name']).toBe('grandfun_city_vertex');
    expect(gltf.materials[0]).not.toHaveProperty('extensions');
    expect(gltf).not.toHaveProperty('extensionsRequired');
    expect(gltf.scene).toBe(0);
    expect(gltf.scenes[0]?.nodes).toEqual([0, 1]);
  });

  it('carries no NORMAL attribute, on purpose', () => {
    // glTF §3.7.2.1: absent normals mean the client computes flat ones, which *is* the
    // look. Twelve bytes a vertex and an accessor plus a bufferView per primitive saved.
    const { gltf } = openGlb(buildTileGlb([TERRAIN, BUILDING], ORIGIN, GENERATOR, REVISION).bytes);
    for (const mesh of gltf.meshes) {
      expect(Object.keys(mesh.primitives[0]?.attributes ?? {}).sort()).toEqual([
        'COLOR_0',
        'POSITION',
      ]);
      expect(mesh.primitives[0]?.mode).toBe(4);
      expect(mesh.primitives[0]?.material).toBe(0);
    }
  });

  it('shares three buffer views and declares a stride on the two that need one', () => {
    // §3.6.2.4: `byteStride` MUST be defined when two or more accessors share a view. It is
    // meaningful only for vertex attributes, so the index view must NOT have one — a
    // validator flags a stride on an ELEMENT_ARRAY_BUFFER view.
    const { gltf } = openGlb(buildTileGlb([TERRAIN, BUILDING], ORIGIN, GENERATOR, REVISION).bytes);
    expect(gltf.bufferViews).toHaveLength(3);
    expect(gltf.bufferViews[0]?.byteStride).toBe(12);
    expect(gltf.bufferViews[1]?.byteStride).toBe(4);
    expect(gltf.bufferViews[2]).not.toHaveProperty('byteStride');
    expect(gltf.bufferViews[0]?.target).toBe(34_962);
    expect(gltf.bufferViews[1]?.target).toBe(34_962);
    expect(gltf.bufferViews[2]?.target).toBe(34_963);
    // Two nodes, three accessors each.
    expect(gltf.accessors).toHaveLength(6);
  });

  it('writes positions relative to the tile origin, little-endian', () => {
    // `TileManifest.originLocal` is documented as the point geometry is expressed relative
    // to. The subtraction happens here and nowhere else — every stage upstream works in
    // absolute local metres.
    const result = buildTileGlb([BUILDING], ORIGIN, GENERATOR, REVISION);
    const { gltf, binary } = openGlb(result.bytes);
    const view = new DataView(binary.buffer, binary.byteOffset, binary.byteLength);
    const positions = gltf.accessors[0];
    expect(positions?.componentType).toBe(5_126);
    expect(positions?.type).toBe('VEC3');
    expect(positions?.count).toBe(3);

    const at = (index: number): number =>
      view.getFloat32((gltf.bufferViews[0]?.byteOffset ?? 0) + index * 4, true);
    expect(at(0)).toBeCloseTo(-430 - ORIGIN.x, 4);
    expect(at(1)).toBeCloseTo(32 - ORIGIN.y, 4);
    expect(at(2)).toBeCloseTo(1_180 - ORIGIN.z, 4);
    // 70 m and −70 m, not −430 and 1180: the tile is 250 m across and the numbers in the
    // buffer stay small enough for f32 to hold centimetres.
    expect(Math.abs(at(0))).toBeLessThan(250);
    expect(Math.abs(at(2))).toBeLessThan(250);
  });

  it('shifts the accessor bounds with the data they describe', () => {
    // A validator compares accessor min/max against the buffer and rejects the file when
    // they disagree. Absolute bounds here would fail every tile.
    const result = buildTileGlb([BUILDING], ORIGIN, GENERATOR, REVISION);
    const { gltf, binary } = openGlb(result.bytes);
    const view = new DataView(binary.buffer, binary.byteOffset, binary.byteLength);
    const accessor = gltf.accessors[0];

    const stored: number[][] = [[], [], []];
    for (let vertex = 0; vertex < 3; vertex += 1) {
      for (let axis = 0; axis < 3; axis += 1) {
        (stored[axis] as number[]).push(view.getFloat32((vertex * 3 + axis) * 4, true));
      }
    }
    expect(accessor?.min).toEqual(stored.map((values) => Math.min(...values)));
    expect(accessor?.max).toEqual(stored.map((values) => Math.max(...values)));
  });

  it('reports absolute bounds, because the streamer culls before it loads', () => {
    // `TileBounds` is a footprint on the local ground plane. The runtime decides not to
    // fetch a tile using it, so it cannot be in a frame that only the geometry knows.
    const result = buildTileGlb([TERRAIN, BUILDING], ORIGIN, GENERATOR, REVISION);
    expect(result.bounds.minX).toBeCloseTo(-500, 3);
    expect(result.bounds.maxX).toBeCloseTo(-420, 3);
    expect(result.bounds.minY).toBeCloseTo(20, 3);
    expect(result.bounds.maxY).toBeCloseTo(32, 3);
    expect(result.bounds.maxZ).toBeCloseTo(1_250, 3);
  });

  it('puts the stable feature id on the node, as the encoding contract says', () => {
    // `TILE_FEATURE_ID_ENCODINGS` offers exactly one option, `gltf-node-extras`: each
    // selectable node carries `extras.grandfunFeatureId`. Merged geometry is not selectable
    // and carries none — but it still declares its bucket.
    const { gltf } = openGlb(buildTileGlb([TERRAIN, BUILDING], ORIGIN, GENERATOR, REVISION).bytes);
    expect(gltf.nodes[0]?.extras).toEqual({ grandfunBucket: 'merged' });
    expect(gltf.nodes[1]?.extras).toEqual({
      grandfunBucket: 'batched',
      grandfunFeatureId: 'osm:way/24601',
    });
    expect(gltf.nodes[1]?.name).toBe('building/osm:way/24601');
  });

  it('counts one draw call per bucket that actually has nodes', () => {
    // Reporting two for a tile of nothing but terrain would quietly inflate every budget
    // check in the report by one per tile.
    const both = buildTileGlb([TERRAIN, BUILDING], ORIGIN, GENERATOR, REVISION);
    const mergedOnly = buildTileGlb([TERRAIN], ORIGIN, GENERATOR, REVISION);
    const batchedOnly = buildTileGlb([BUILDING], ORIGIN, GENERATOR, REVISION);

    expect(both.drawCallEstimate).toBe(2);
    expect(mergedOnly.drawCallEstimate).toBe(1);
    expect(batchedOnly.drawCallEstimate).toBe(1);
    expect(both.materialCount).toBe(1);
  });

  it('reports triangle, vertex and node counts that match the buffer', () => {
    // `TileGeometryAsset` must report a truthful `triangleCount`; the runtime budget check
    // is only as good as this number.
    const many: GltfNodeSpec[] = Array.from({ length: 5 }, (_unused, index) => ({
      name: `building/${String(index)}`,
      mesh: triangleAt(-490 + index * 12, 20, 1_240),
      featureId: osmFeatureId('way', 1_000 + index),
      bucket: 'batched',
    }));
    const result = buildTileGlb([TERRAIN, ...many], ORIGIN, GENERATOR, REVISION);
    const { gltf } = openGlb(result.bytes);

    expect(result.nodeCount).toBe(6);
    expect(gltf.nodes).toHaveLength(6);
    expect(result.triangleCount).toBe(6);
    expect(result.vertexCount).toBe(18);
    const indexed = gltf.accessors
      .filter((accessor) => accessor.type === 'SCALAR')
      .reduce((total, accessor) => total + accessor.count, 0);
    expect(indexed / 3).toBe(result.triangleCount);
  });

  it('skips nodes with no geometry rather than emitting empty accessors', () => {
    const empty: GltfNodeSpec = {
      name: 'building/nothing',
      mesh: new MeshBuilder().build(),
      featureId: osmFeatureId('way', 7),
      bucket: 'batched',
    };
    const result = buildTileGlb([TERRAIN, empty], ORIGIN, GENERATOR, REVISION);
    expect(result.nodeCount).toBe(1);
    expect(result.drawCallEstimate).toBe(1);
  });

  it('refuses to write a tile with nothing in it', () => {
    // An empty GLB is a file the runtime will fetch, verify and then find useless. Better
    // for the caller to leave the asset out of the manifest entirely.
    expect(() => buildTileGlb([], ORIGIN, GENERATOR, REVISION)).toThrow(OutputError);
    expect(() => buildTileGlb([], ORIGIN, GENERATOR, REVISION)).toThrow(
      'cannot build a GLB with no geometry',
    );
  });

  it('starts every index block on a four-byte boundary', () => {
    // Two u16 accessors sharing a view: a 3-index node is 6 bytes, so without the pad the
    // next accessor would start at offset 6 and a u32 accessor there would be illegal.
    const { gltf } = openGlb(buildTileGlb([TERRAIN, BUILDING], ORIGIN, GENERATOR, REVISION).bytes);
    const indexAccessors = gltf.accessors.filter((accessor) => accessor.type === 'SCALAR');
    expect(indexAccessors.map((accessor) => accessor.byteOffset)).toEqual([0, 8]);
    for (const accessor of indexAccessors) expect(accessor.byteOffset % 4).toBe(0);
  });

  it('narrows indices to u16 and widens only when a node needs it', () => {
    // Indices are accessor-relative, so a 40-vertex building indexes 0..39 wherever it sits
    // in the shared view — which is what makes the narrowing safe, and it halves the index
    // bytes of every tile. A tile whose merged terrain crosses 65,536 vertices still has to
    // be correct, so the widening is per node rather than per file.
    const { gltf: narrow } = openGlb(buildTileGlb([BUILDING], ORIGIN, GENERATOR, REVISION).bytes);
    expect(narrow.accessors[2]?.componentType).toBe(5_123);

    const huge = hugeMesh(65_537);
    const wideResult = buildTileGlb(
      [{ name: 'terrain', mesh: huge, featureId: null, bucket: 'merged' }, BUILDING],
      ORIGIN,
      GENERATOR,
      REVISION,
    );
    const { gltf: wide, binary } = openGlb(wideResult.bytes);
    const indexAccessors = wide.accessors.filter((accessor) => accessor.type === 'SCALAR');
    expect(indexAccessors[0]?.componentType).toBe(5_125);
    // The building beside it stays narrow, and starts after the wide node's 4-byte indices.
    expect(indexAccessors[1]?.componentType).toBe(5_123);
    expect(indexAccessors[1]?.byteOffset).toBe(huge.indices.length * 4);

    const view = new DataView(binary.buffer, binary.byteOffset, binary.byteLength);
    const indicesStart = wide.bufferViews[2]?.byteOffset ?? 0;
    expect(view.getUint32(indicesStart + 4, true)).toBe(65_535);
    expect(view.getUint32(indicesStart + 8, true)).toBe(65_536);
  });

  it('is byte-identical for identical input', () => {
    // Determinism is an acceptance criterion, and `asset` carries a bake revision rather
    // than a clock reading precisely so this holds.
    const once = buildTileGlb([TERRAIN, BUILDING], ORIGIN, GENERATOR, REVISION);
    const twice = buildTileGlb([TERRAIN, BUILDING], ORIGIN, GENERATOR, REVISION);
    expect([...twice.bytes]).toEqual([...once.bytes]);
  });

  it('declares a buffer length that matches the bytes it wrote', () => {
    const result = buildTileGlb([TERRAIN, BUILDING], ORIGIN, GENERATOR, REVISION);
    const { gltf, binary } = openGlb(result.bytes);
    const declared = gltf.buffers[0]?.byteLength ?? 0;
    // The BIN chunk may be padded past the buffer; the buffer length must not be.
    expect(declared).toBeLessThanOrEqual(binary.byteLength);
    expect(binary.byteLength - declared).toBeLessThan(4);
    for (const view of gltf.bufferViews) {
      expect(view.buffer).toBe(0);
      expect(view.byteOffset + view.byteLength).toBeLessThanOrEqual(declared);
    }
  });

  it('emits compact JSON', () => {
    // Pretty-printing a 115-node document adds several kilobytes of whitespace to every
    // tile, and this chunk is only ever machine-read.
    const { json } = unpackGlb(
      buildTileGlb([TERRAIN, BUILDING], ORIGIN, GENERATOR, REVISION).bytes,
      'tile.glb',
    );
    const text = new TextDecoder().decode(json);
    expect(text).not.toContain('\n');
    expect(text.trimEnd()).not.toContain('  ');
  });
});
