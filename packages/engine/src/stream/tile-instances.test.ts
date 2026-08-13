import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES,
  modelId,
  type AssetRef,
  type InstancePlacement,
  type TileInstanceSet,
} from '@grandfun/shared';
import {
  INSTANCE_PLACEMENT_FLOATS,
  TileInstanceError,
  readInstancePlacements,
  relativeToOrigin,
} from './tile-instances.js';

const TREE = modelId('streettree');

/** A placement buffer in the one layout the contract defines: `f32 x, y, z, yaw, scale`. */
function packed(placements: readonly InstancePlacement[]): ArrayBuffer {
  const bytes = new ArrayBuffer(placements.length * INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES);
  const view = new DataView(bytes);
  placements.forEach((placement, index) => {
    const offset = index * INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES;
    view.setFloat32(offset, placement.position.x, true);
    view.setFloat32(offset + 4, placement.position.y, true);
    view.setFloat32(offset + 8, placement.position.z, true);
    view.setFloat32(offset + 12, placement.yawRad, true);
    view.setFloat32(offset + 16, placement.scale, true);
  });
  return bytes;
}

function binarySet(
  count: number,
  uri = 'tiles/sf_p000_p000/props-mdl_streettree.bin',
): TileInstanceSet {
  const asset: AssetRef = {
    uri,
    byteLength: count * INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES,
    sha256: 'a'.repeat(64),
  };
  return { kind: 'binary', modelId: TREE, count, layout: 'f32-xyz-yaw-scale', asset };
}

const BAKE_DIR = new URL(
  '../../../../pipeline/out/mission16th/bake/tiles/sf_m002_p005/',
  import.meta.url,
);
const BAKE_PROPS = new URL('props-mdl_streettree.bin', BAKE_DIR);
const hasBake = existsSync(BAKE_PROPS);

describe('readInstancePlacements', () => {
  it('returns an inline set unchanged', () => {
    const placements: InstancePlacement[] = [
      { position: { x: 1, y: 2, z: 3 }, yawRad: 0.5, scale: 1.25 },
    ];
    const set: TileInstanceSet = { kind: 'inline', modelId: TREE, count: 1, placements };

    expect(readInstancePlacements(set, null)).toEqual(placements);
  });

  it('reads the packed layout little-endian', () => {
    // Written a field at a time with an explicit endianness flag rather than through a
    // Float32Array, so the test asserts the layout the contract specifies rather than
    // whatever this machine's native byte order happens to be.
    const bytes = new ArrayBuffer(INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES);
    const view = new DataView(bytes);
    view.setFloat32(0, -438.5, true);
    view.setFloat32(4, 16.5, true);
    view.setFloat32(8, 1288.25, true);
    view.setFloat32(12, 3.0, true);
    view.setFloat32(16, 1.5, true);

    expect(readInstancePlacements(binarySet(1), bytes)).toEqual([
      { position: { x: -438.5, y: 16.5, z: 1288.25 }, yawRad: 3, scale: 1.5 },
    ]);
  });

  it('reads a placement whose offset is not 8-byte aligned', () => {
    // The stride is 20 bytes, so odd-numbered placements start at 20, 60, 100 … A reader
    // built on a single Float32Array over the buffer happens to work today and stops the
    // moment the layout gains a byte-wide field.
    const source: InstancePlacement[] = [
      { position: { x: 0, y: 0, z: 0 }, yawRad: 0, scale: 1 },
      { position: { x: -7.5, y: 1.5, z: 12.25 }, yawRad: 1.25, scale: 2 },
      { position: { x: 3, y: 0.5, z: -9 }, yawRad: 2.5, scale: 0.5 },
    ];

    expect(readInstancePlacements(binarySet(3), packed(source))).toEqual(source);
  });

  it('rejects a buffer that disagrees with the declared count', () => {
    // The whole integrity check the binary form has. A truncated buffer read as "fewer
    // trees" is a silent row of missing street furniture; read as "shifted" it is worse.
    const set = binarySet(3);
    const short = packed([{ position: { x: 0, y: 0, z: 0 }, yawRad: 0, scale: 1 }]);

    expect(() => readInstancePlacements(set, short)).toThrow(TileInstanceError);
    expect(() => readInstancePlacements(set, short)).toThrow(/20 bytes; 3 placements/);
  });

  it('rejects a binary set with no buffer', () => {
    expect(() => readInstancePlacements(binarySet(2), null)).toThrow(TileInstanceError);
  });

  it('agrees with the contract about how wide a placement is', () => {
    expect(INSTANCE_PLACEMENT_FLOATS).toBe(5);
    expect(INSTANCE_PLACEMENT_FLOATS * 4).toBe(INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES);
  });
});

describe('relativeToOrigin', () => {
  it('subtracts the origin and leaves yaw and scale alone', () => {
    const placement: InstancePlacement = {
      position: { x: -438, y: 16.5, z: 1288 },
      yawRad: 3.05,
      scale: 1.3,
    };

    expect(relativeToOrigin(placement, { x: -500, y: 0, z: 1250 })).toEqual({
      position: { x: 62, y: 16.5, z: 38 },
      yawRad: 3.05,
      scale: 1.3,
    });
  });

  it('keeps +z pointing South', () => {
    // The one axis convention that is easy to invert and impossible to see in a unit test
    // that only checks arithmetic: a tree 40 m *north* of the tile origin is at a *smaller*
    // z, and stays at a negative relative z. Flipping the sign here would mirror every
    // tile's props across its own centre line.
    const northOfOrigin: InstancePlacement = {
      position: { x: 0, y: 0, z: 1210 },
      yawRad: 0,
      scale: 1,
    };

    expect(relativeToOrigin(northOfOrigin, { x: 0, y: 0, z: 1250 }).position.z).toBe(-40);
  });

  it('does not mutate its input', () => {
    const placement: InstancePlacement = { position: { x: 5, y: 6, z: 7 }, yawRad: 1, scale: 1 };
    relativeToOrigin(placement, { x: 1, y: 1, z: 1 });

    expect(placement.position).toEqual({ x: 5, y: 6, z: 7 });
  });
});

// Needs `pipeline/out/`, which is gitignored: a bake is regenerable and never committed.
describe.skipIf(!hasBake)('readInstancePlacements against the mission16th bake', () => {
  function bakeProps(): { readonly set: TileInstanceSet; readonly bytes: ArrayBuffer } {
    const manifest: unknown = JSON.parse(readFileSync(new URL('manifest.json', BAKE_DIR), 'utf8'));
    const sets = (manifest as { instanceSets: readonly TileInstanceSet[] }).instanceSets;
    const set = sets[0];
    if (set === undefined) {
      throw new Error('The bake tile used by this test has no instance sets');
    }
    const file = readFileSync(BAKE_PROPS);
    return {
      set,
      bytes: file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer,
    };
  }

  it('places every tree inside the tile it belongs to', () => {
    const { set, bytes } = bakeProps();
    const placements = readInstancePlacements(set, bytes);

    expect(placements).toHaveLength(set.count);
    // `sf_m002_p005` spans x ∈ [-500, -250), z ∈ [1250, 1500). Placements are absolute
    // local-frame metres, so a placement outside that box is a tile-relative buffer that
    // slipped through, which would scatter this tile's trees across the origin.
    for (const placement of placements) {
      expect(placement.position.x).toBeGreaterThanOrEqual(-500);
      expect(placement.position.x).toBeLessThan(-250);
      expect(placement.position.z).toBeGreaterThanOrEqual(1250);
      expect(placement.position.z).toBeLessThan(1500);
      expect(placement.scale).toBeGreaterThan(0);
      expect(Number.isFinite(placement.yawRad)).toBe(true);
    }
  });

  it('rebases onto the tile origin without leaving the tile', () => {
    const { set, bytes } = bakeProps();
    const origin = { x: -500, y: 0, z: 1250 };

    for (const placement of readInstancePlacements(set, bytes)) {
      const local = relativeToOrigin(placement, origin);
      expect(local.position.x).toBeGreaterThanOrEqual(0);
      expect(local.position.x).toBeLessThan(250);
      expect(local.position.z).toBeGreaterThanOrEqual(0);
      expect(local.position.z).toBeLessThan(250);
    }
  });
});
