import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  TileDecodeError,
  decodeTileGeometry,
  isTileDecodeResponse,
  tilePayloadTransferables,
  type TileGeometryPayload,
  type TileMeshPart,
} from './tile-decode.js';

// ---------------------------------------------------------------------------
// A GLB, built by hand
// ---------------------------------------------------------------------------
//
// The fixtures below are assembled here rather than checked in as binaries, for two
// reasons. A committed `.glb` cannot be read in review, so a test asserting "the feature
// id survives" would be asserting against bytes nobody can see; and the interesting cases
// — a node with a transform, a node whose `extras` are wrong, geometry with no index — are
// exactly the ones the pipeline does not currently produce and could therefore never be
// covered by a real bake. The real bake is used too, further down, where it is available.

interface FixtureNode {
  readonly name: string;
  readonly extras?: Record<string, unknown>;
  /** Flat xyz triples. */
  readonly positions: readonly number[];
  /** Flat rgba bytes, one per vertex. Omitted for an uncoloured node. */
  readonly colors?: readonly number[];
  readonly indices?: readonly number[];
  /** Column-major, as glTF writes it. */
  readonly matrix?: readonly number[];
}

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;

const COMPONENT_FLOAT = 5126;
const COMPONENT_UNSIGNED_BYTE = 5121;
const COMPONENT_UNSIGNED_SHORT = 5123;
const TARGET_ARRAY_BUFFER = 34962;
const TARGET_ELEMENT_ARRAY_BUFFER = 34963;

/** glTF requires chunk and accessor boundaries on 4-byte multiples. */
function padded(length: number): number {
  return (length + 3) & ~3;
}

interface Gltf {
  readonly asset: { readonly version: string };
  readonly scene: number;
  readonly scenes: readonly { readonly nodes: readonly number[] }[];
  readonly nodes: unknown[];
  readonly meshes: unknown[];
  readonly accessors: unknown[];
  readonly bufferViews: unknown[];
  readonly buffers: readonly { readonly byteLength: number }[];
}

function buildGlb(nodes: readonly FixtureNode[]): ArrayBuffer {
  const chunks: Uint8Array[] = [];
  const accessors: unknown[] = [];
  const bufferViews: unknown[] = [];
  const meshes: unknown[] = [];
  const gltfNodes: unknown[] = [];
  let binLength = 0;

  const append = (bytes: Uint8Array, target: number): number => {
    const view = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: binLength, byteLength: bytes.byteLength, target });
    chunks.push(bytes);
    binLength += padded(bytes.byteLength);
    // Pad between views so the next accessor starts 4-byte aligned.
    if (padded(bytes.byteLength) !== bytes.byteLength) {
      chunks.push(new Uint8Array(padded(bytes.byteLength) - bytes.byteLength));
    }
    return view;
  };

  for (const node of nodes) {
    const positions = Float32Array.from(node.positions);
    const count = positions.length / 3;
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let vertex = 0; vertex < count; vertex += 1) {
      for (let axis = 0; axis < 3; axis += 1) {
        const value = positions[vertex * 3 + axis] ?? 0;
        min[axis] = Math.min(min[axis] ?? Infinity, value);
        max[axis] = Math.max(max[axis] ?? -Infinity, value);
      }
    }

    const positionAccessor = accessors.length;
    accessors.push({
      bufferView: append(new Uint8Array(positions.buffer), TARGET_ARRAY_BUFFER),
      componentType: COMPONENT_FLOAT,
      count,
      type: 'VEC3',
      min,
      max,
    });

    const attributes: Record<string, number> = { POSITION: positionAccessor };
    if (node.colors !== undefined) {
      attributes['COLOR_0'] = accessors.length;
      accessors.push({
        bufferView: append(Uint8Array.from(node.colors), TARGET_ARRAY_BUFFER),
        componentType: COMPONENT_UNSIGNED_BYTE,
        normalized: true,
        count,
        type: 'VEC4',
      });
    }

    const primitive: Record<string, unknown> = { attributes };
    if (node.indices !== undefined) {
      const indices = Uint16Array.from(node.indices);
      primitive['indices'] = accessors.length;
      accessors.push({
        bufferView: append(new Uint8Array(indices.buffer), TARGET_ELEMENT_ARRAY_BUFFER),
        componentType: COMPONENT_UNSIGNED_SHORT,
        count: indices.length,
        type: 'SCALAR',
      });
    }

    const mesh = meshes.length;
    meshes.push({ primitives: [primitive] });
    gltfNodes.push({
      name: node.name,
      mesh,
      ...(node.extras === undefined ? {} : { extras: node.extras }),
      ...(node.matrix === undefined ? {} : { matrix: [...node.matrix] }),
    });
  }

  const gltf: Gltf = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: gltfNodes.map((_, index) => index) }],
    nodes: gltfNodes,
    meshes,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binLength }],
  };

  const json = new TextEncoder().encode(JSON.stringify(gltf));
  const jsonLength = padded(json.byteLength);
  const total = 12 + 8 + jsonLength + 8 + binLength;
  const out = new ArrayBuffer(total);
  const view = new DataView(out);
  const bytes = new Uint8Array(out);

  view.setUint32(0, GLB_MAGIC, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, CHUNK_JSON, true);
  bytes.set(json, 20);
  // JSON is space-padded, per the GLB spec; a null-padded JSON chunk is invalid.
  bytes.fill(0x20, 20 + json.byteLength, 20 + jsonLength);

  const binHeader = 20 + jsonLength;
  view.setUint32(binHeader, binLength, true);
  view.setUint32(binHeader + 4, CHUNK_BIN, true);
  let offset = binHeader + 8;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/** One unit triangle in the xz plane, opaque red. */
const TRIANGLE: Pick<FixtureNode, 'positions' | 'colors' | 'indices'> = {
  positions: [0, 0, 0, 1, 0, 0, 0, 0, 1],
  colors: [255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255],
  indices: [0, 1, 2],
};

const BAKE_TILE = new URL(
  '../../../../pipeline/out/mission16th/bake/tiles/sf_m002_p005/lod0.glb',
  import.meta.url,
);

function bakeBytes(): ArrayBuffer {
  const file = readFileSync(BAKE_TILE);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
}

const hasBake = existsSync(BAKE_TILE);

// ---------------------------------------------------------------------------

describe('decodeTileGeometry', () => {
  it('splits nodes by the bucket their extras declare', async () => {
    const payload = await decodeTileGeometry(
      buildGlb([
        { name: 'ground', extras: { grandfunBucket: 'merged' }, ...TRIANGLE },
        { name: 'tower', extras: { grandfunBucket: 'batched' }, ...TRIANGLE },
      ]),
    );

    expect(payload.merged.map((part) => part.name)).toEqual(['ground']);
    expect(payload.batched.map((part) => part.name)).toEqual(['tower']);
    expect(payload.skipped).toEqual([]);
    expect(payload.triangles).toBe(2);
  });

  it('honours a declared bucket even when it disagrees with selectability', async () => {
    // A node with a stable id would otherwise fall to `batched`. The bake gets the last
    // word: it is the thing that knows whether the geometry was merged with its
    // neighbours, and a "selectable" node inside a merged buffer is not selectable.
    const payload = await decodeTileGeometry(
      buildGlb([
        {
          name: 'kerb',
          extras: { grandfunBucket: 'merged', grandfunFeatureId: 'osm:way/12345' },
          ...TRIANGLE,
        },
      ]),
    );

    expect(payload.batched).toHaveLength(0);
    expect(payload.merged[0]?.featureId).toBe('osm:way/12345');
  });

  it('falls back to "selectable means batched" when no bucket is declared', async () => {
    const payload = await decodeTileGeometry(
      buildGlb([
        { name: 'anonymous', ...TRIANGLE },
        {
          name: 'identified',
          extras: { grandfunFeatureId: 'datasf:building/201006.1' },
          ...TRIANGLE,
        },
      ]),
    );

    expect(payload.merged.map((part) => part.name)).toEqual(['anonymous']);
    expect(payload.batched.map((part) => part.name)).toEqual(['identified']);
  });

  it('rejects a feature id that does not match the shared grammar', async () => {
    // Anything is expressible in `extras`. An id the delta schema cannot target is worse
    // than no id: it would make the editor emit edits against a feature that does not
    // exist, and the bake would silently drop them.
    const payload = await decodeTileGeometry(
      buildGlb([{ name: 'wrong', extras: { grandfunFeatureId: 'way/12345' }, ...TRIANGLE }]),
    );

    expect(payload.merged[0]?.featureId).toBeNull();
    expect(payload.batched).toHaveLength(0);
  });

  it('bakes a node transform into the positions', async () => {
    // The scene graph is discarded here, so a node's transform has to be resolved now or
    // it is lost — and a lost translation puts a building somewhere else on the block.
    const payload = await decodeTileGeometry(
      buildGlb([
        {
          name: 'shifted',
          ...TRIANGLE,
          // Column-major: translation is the last row.
          matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 2, -5, 1],
        },
      ]),
    );

    expect(Array.from(payload.merged[0]?.position ?? [])).toEqual([
      10, 2, -5, 11, 2, -5, 10, 2, -4,
    ]);
  });

  it('keeps normalised byte colour as bytes', async () => {
    // Widening uint8 RGBA to float RGB here would quadruple the transfer and the GPU
    // buffer for a difference nobody can see.
    const payload = await decodeTileGeometry(buildGlb([{ name: 'ground', ...TRIANGLE }]));
    const color = payload.merged[0]?.color;

    expect(color?.array).toBeInstanceOf(Uint8Array);
    expect(color?.itemSize).toBe(4);
    expect(color?.normalized).toBe(true);
    expect(Array.from(color?.array ?? [])).toEqual(TRIANGLE.colors);
  });

  it('counts triangles from raw vertices when a part has no index', async () => {
    const payload = await decodeTileGeometry(
      buildGlb([{ name: 'loose', positions: TRIANGLE.positions }]),
    );

    expect(payload.merged[0]?.index).toBeNull();
    expect(payload.merged[0]?.color).toBeNull();
    expect(payload.triangles).toBe(1);
  });

  it('fails with TileDecodeError rather than a raw three throw', async () => {
    await expect(decodeTileGeometry(new Uint8Array([1, 2, 3, 4]).buffer)).rejects.toBeInstanceOf(
      TileDecodeError,
    );
  });

  it('fails with TileDecodeError on a truncated GLB', async () => {
    // The failure a proxy or a half-written cache entry actually produces: a valid header
    // declaring more bytes than arrived.
    const full = buildGlb([{ name: 'ground', ...TRIANGLE }]);
    await expect(decodeTileGeometry(full.slice(0, full.byteLength - 64))).rejects.toBeInstanceOf(
      TileDecodeError,
    );
  });
});

describe('tilePayloadTransferables', () => {
  function partFrom(buffer: ArrayBuffer, offset: number): TileMeshPart {
    return {
      name: 'part',
      featureId: null,
      position: new Float32Array(buffer, offset, 9),
      color: null,
      index: null,
      triangles: 1,
    };
  }

  it('lists one buffer per distinct ArrayBuffer', () => {
    // Every attribute of a GLB is usually a view into the same binary chunk. Listing that
    // buffer twice in a transfer list is a DataCloneError, not a warning.
    const shared = new ArrayBuffer(9 * 4 * 2);
    const payload: TileGeometryPayload = {
      merged: [partFrom(shared, 0)],
      batched: [partFrom(shared, 36)],
      triangles: 2,
      skipped: [],
    };

    expect(tilePayloadTransferables(payload)).toEqual([shared]);
  });

  it('lists position, colour and index buffers when they are separate', () => {
    const position = new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1]);
    const color = new Uint8Array(12);
    const index = new Uint16Array([0, 1, 2]);
    const payload: TileGeometryPayload = {
      merged: [
        {
          name: 'part',
          featureId: null,
          position,
          color: { array: color, itemSize: 4, normalized: true },
          index,
          triangles: 1,
        },
      ],
      batched: [],
      triangles: 1,
      skipped: [],
    };

    expect(tilePayloadTransferables(payload)).toHaveLength(3);
  });
});

describe('isTileDecodeResponse', () => {
  const payload: TileGeometryPayload = {
    merged: [
      {
        name: 'part',
        featureId: null,
        position: new Float32Array(9),
        color: null,
        index: null,
        triangles: 1,
      },
    ],
    batched: [],
    triangles: 1,
    skipped: [],
  };

  it('accepts both envelopes', () => {
    expect(isTileDecodeResponse({ id: 1, ok: true, payload })).toBe(true);
    expect(isTileDecodeResponse({ id: 1, ok: false, message: 'nope' })).toBe(true);
  });

  it('rejects a message that is not ours', () => {
    // What this guard actually defends against: an HMR client or a browser extension
    // posting to the same port and being read as geometry.
    expect(isTileDecodeResponse({ type: 'vite:beforeUpdate', updates: [] })).toBe(false);
    expect(isTileDecodeResponse(null)).toBe(false);
    expect(isTileDecodeResponse({ id: 'one', ok: true, payload })).toBe(false);
    expect(isTileDecodeResponse({ id: 1, ok: false })).toBe(false);
  });

  it('rejects a payload whose parts are not typed arrays', () => {
    // Structured clone turns a Float32Array back into a Float32Array; anything else on
    // this channel means the sender is not the decode worker.
    expect(
      isTileDecodeResponse({
        id: 1,
        ok: true,
        payload: { merged: [{ position: [0, 0, 0] }], batched: [], triangles: 1 },
      }),
    ).toBe(false);
  });
});

// These need `pipeline/out/`, which is gitignored — a bake is regenerable and never
// committed. They are the only tests here that see the geometry the runtime will actually
// be handed, so they run whenever a bake is present and skip, loudly named, when it is not.
describe.skipIf(!hasBake)('decodeTileGeometry against the mission16th bake', () => {
  it('reads the tile the manifest describes', async () => {
    const payload = await decodeTileGeometry(bakeBytes());

    // Straight from `tiles/sf_m002_p005/manifest.json`: lod0 declares 5,620 triangles.
    expect(payload.triangles).toBe(5620);
    expect(payload.skipped).toEqual([]);
    // One merged ground plane, and a building per batched part.
    expect(payload.merged).toHaveLength(1);
    expect(payload.batched.length).toBeGreaterThan(0);
  });

  it('recovers feature ids that the glTF node names have mangled', async () => {
    const payload = await decodeTileGeometry(bakeBytes());

    // This bake draws buildings from both upstreams: DataSF footprints where they exist,
    // OSM ways where they do not.
    for (const part of payload.batched) {
      expect(part.featureId).toMatch(/^(datasf|osm):/);
      // The name is not the id: `datasf:building/201006.0013758` exports as
      // `datasfbuilding2010060013758`, which no delta could ever target.
      expect(part.name).not.toBe(part.featureId);
    }
    expect(payload.merged[0]?.featureId).toBeNull();
  });

  it('carries per-vertex colour and no textures at all', async () => {
    const payload = await decodeTileGeometry(bakeBytes());

    for (const part of [...payload.merged, ...payload.batched]) {
      expect(part.color).not.toBeNull();
      expect(part.color?.normalized).toBe(true);
    }
  });
});
