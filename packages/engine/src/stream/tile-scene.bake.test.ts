/**
 * `buildTileScene` against real baked bytes, end to end.
 *
 * Separate from `tile-scene.test.ts` because everything here needs `pipeline/out/`, which
 * is gitignored — a bake is regenerable and never committed — so the whole file skips when
 * it is absent. The unit tests next door build their fixtures in-process and always run.
 *
 * What a hand-built fixture cannot catch is the two sides disagreeing: the pipeline writing
 * a manifest whose `budget.triangleCount` no longer matches the GLB it describes, or moving
 * the props to a uri the manifest still names the old way. Both are invisible to a test
 * that writes its own manifest, and both put an empty block on screen.
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { isTileManifest, type TileManifest } from '@grandfun/shared';
import { Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { createMaterialRegistry } from '../render/materials.js';
import { SceneBudget } from '../render/scene-budget.js';
import { decodeTileGeometry } from './tile-decode.js';
import { createTileModelLibrary } from './tile-models.js';
import { buildTileScene } from './tile-scene.js';

const BAKE_TILES = new URL('../../../../pipeline/out/mission16th/bake/tiles/', import.meta.url);
const hasBake = existsSync(BAKE_TILES);

/** The tile the other bake-backed tests in this directory use, so failures line up. */
const TILE_ID = 'sf_m002_p005';

function bytesOf(url: URL): ArrayBuffer {
  const file = readFileSync(url);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
}

function manifestOf(tileId: string): TileManifest {
  const url = new URL(`${tileId}/manifest.json`, BAKE_TILES);
  const parsed: unknown = JSON.parse(readFileSync(url, 'utf8'));
  if (!isTileManifest(parsed)) {
    throw new Error(`${tileId}/manifest.json is not a valid TileManifest`);
  }
  return parsed;
}

/** Every binary instance set a manifest names, keyed by the uri the manifest names it by. */
function instanceBuffersOf(manifest: TileManifest): Map<string, ArrayBuffer> {
  const buffers = new Map<string, ArrayBuffer>();
  for (const set of manifest.instanceSets) {
    if (set.kind !== 'binary') {
      continue;
    }
    // The manifest's uri is bake-root relative; the files live under `tiles/`.
    const name = set.asset.uri.slice(set.asset.uri.lastIndexOf('/') + 1);
    buffers.set(set.asset.uri, bytesOf(new URL(`${manifest.tileId}/${name}`, BAKE_TILES)));
  }
  return buffers;
}

describe.skipIf(!hasBake)('buildTileScene against the mission16th bake', () => {
  it('puts a real tile where the grid says it goes', async () => {
    const manifest = manifestOf(TILE_ID);
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    const materials = createMaterialRegistry();
    const models = createTileModelLibrary();
    const lod0 = manifest.lods.find((entry) => entry.ring === 0);
    if (lod0 === undefined) {
      throw new Error(`${TILE_ID} has no LOD ring 0`);
    }

    const tile = buildTileScene({
      manifest,
      ring: 0,
      payload: await decodeTileGeometry(bytesOf(new URL(`${TILE_ID}/lod0.glb`, BAKE_TILES))),
      instanceBuffers: instanceBuffersOf(manifest),
      models,
      materials,
      budget,
    });

    // `sf_m002_p005` is two tiles west and five south of City Hall, at 250 m a tile.
    expect(tile.originLocal).toEqual({ x: -500, y: 0, z: 1250 });
    for (const object of tile.objects) {
      expect(object.position.toArray()).toEqual([-500, 0, 1250]);
    }

    // Three buckets, three draws: the merged ground, the batched buildings, the trees.
    expect(tile.cost.drawCalls).toBe(3);
    expect(tile.cost.buildings).toBeGreaterThan(0);
    expect(tile.cost.props).toBeGreaterThan(0);
    // 54 triangles a street tree, on top of whatever the GLB carried.
    expect(tile.cost.triangles).toBe(lod0.geometry.triangleCount + tile.cost.props * 54);
    expect(tile.missingModels).toEqual([]);
    // Every batched building is pickable, or the editor cannot resolve a click on it.
    expect(tile.features.size).toBe(tile.cost.buildings);
    for (const featureId of tile.features.values()) {
      // The bake draws buildings from both upstreams; a bare number would mean the
      // pipeline stopped writing `extras.grandfunFeatureId` and picking silently died.
      expect(featureId).toMatch(/^(datasf|osm):/);
    }

    tile.dispose();
    expect(scene.children).toEqual([]);
    budget.dispose();
    materials.dispose();
    models.dispose();
  });

  it('keeps the whole bake inside the material budget', async () => {
    const tileIds = readdirSync(BAKE_TILES, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    const materials = createMaterialRegistry();
    const models = createTileModelLibrary();

    for (const tileId of tileIds) {
      const manifest = manifestOf(tileId);
      buildTileScene({
        manifest,
        ring: 0,
        payload: await decodeTileGeometry(bytesOf(new URL(`${tileId}/lod0.glb`, BAKE_TILES))),
        instanceBuffers: instanceBuffersOf(manifest),
        models,
        materials,
        budget,
      });
    }

    const totals = budget.totals();
    // The point of the shared registry. Nine tiles minting their own would be 27 programs,
    // and the fortieth resident tile would be past the cap of 20 on its own.
    expect(totals.materials).toBe(3);
    expect(totals.drawCalls).toBe(tileIds.length * 3);
    // Nothing reached the scene graph except through `declare`.
    expect(budget.audit()).toEqual([]);

    budget.dispose();
    materials.dispose();
    models.dispose();
  });
});
