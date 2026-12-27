/**
 * What the ground probe answers, against real baked bytes.
 *
 * `runtime.ts` casts a ray straight down and takes the nearest hit, so the set of objects
 * it casts against *is* the definition of a floor. That policy is
 * {@link isStandableSurface}, and this file is the evidence it needs to be what it is: the
 * mission16th bake, the tile the Stonemill block stands on, and the carriageway of Valencia
 * between 16th and 17th sampled metre by metre.
 *
 * Bake-backed and therefore skipped when `pipeline/out/` is absent, exactly like
 * `tile-scene.bake.test.ts` next door — a bake is regenerable and never committed.
 */

import { existsSync, readFileSync } from 'node:fs';
import { isTileManifest, type TileManifest } from '@grandfun/shared';
import { Raycaster, Scene, Vector3, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { createMaterialRegistry } from '../render/materials.js';
import type { Blocker } from '../world/blockers.js';
import { SceneBudget } from '../render/scene-budget.js';
import { decodeTileGeometry } from './tile-decode.js';
import { isDrivableSurface, isStandableSurface } from './tile-mesh.js';
import { createTileModelLibrary } from './tile-models.js';
import { buildTileScene, type TileScene } from './tile-scene.js';

const BAKE_TILES = new URL('../../../../pipeline/out/mission16th/bake/tiles/', import.meta.url);
const hasBake = existsSync(BAKE_TILES);

/** The tile Valencia St 16th–17th stands on — the block the editor authored. */
const TILE_ID = 'sf_m001_p006';

/** The carriageway, in local metres: 18 m of street width by 190 m of block length. */
const CORRIDOR = { minX: -240, maxX: -222, minZ: 1560, maxZ: 1750 } as const;

/** Well above every roof on the block; the tile's own bounds top out at 33.7 m. */
const PROBE_FROM_M = 400;

const DOWN = new Vector3(0, -1, 0);

function bytesOf(url: URL): ArrayBuffer {
  const file = readFileSync(url);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
}

function manifestOf(tileId: string): TileManifest {
  const parsed: unknown = JSON.parse(
    readFileSync(new URL(`${tileId}/manifest.json`, BAKE_TILES), 'utf8'),
  );
  if (!isTileManifest(parsed)) {
    throw new Error(`${tileId}/manifest.json is not a valid TileManifest`);
  }
  return parsed;
}

function instanceBuffersOf(manifest: TileManifest): Map<string, ArrayBuffer> {
  const buffers = new Map<string, ArrayBuffer>();
  for (const set of manifest.instanceSets) {
    if (set.kind !== 'binary') {
      continue;
    }
    const name = set.asset.uri.slice(set.asset.uri.lastIndexOf('/') + 1);
    buffers.set(set.asset.uri, bytesOf(new URL(`${manifest.tileId}/${name}`, BAKE_TILES)));
  }
  return buffers;
}

async function residentTile(): Promise<{ tile: TileScene; dispose: () => void }> {
  const manifest = manifestOf(TILE_ID);
  const scene = new Scene();
  const budget = new SceneBudget(scene);
  const materials = createMaterialRegistry();
  const models = createTileModelLibrary();
  const tile = buildTileScene({
    manifest,
    ring: 0,
    payload: await decodeTileGeometry(bytesOf(new URL(`${TILE_ID}/lod0.glb`, BAKE_TILES))),
    instanceBuffers: instanceBuffersOf(manifest),
    models,
    materials,
    budget,
  });
  // The renderer does this every frame. Without it every world matrix is identity and the
  // ray sails past a tile parented 250 m west of the origin, hitting nothing at all.
  scene.updateMatrixWorld(true);
  return {
    tile,
    dispose: (): void => {
      tile.dispose();
      budget.dispose();
      materials.dispose();
      models.dispose();
    },
  };
}

/** The runtime's probe, reproduced: nearest hit of a downward ray, or the fallback plane. */
function probe(
  tile: TileScene,
  x: number,
  z: number,
  accepts: ((object: Object3D) => boolean) | null,
): number {
  const ray = new Raycaster();
  ray.set(new Vector3(x, PROBE_FROM_M, z), DOWN);
  const targets: Object3D[] = [];
  for (const object of tile.objects) {
    if (accepts === null || accepts(object)) {
      targets.push(object);
    }
  }
  return ray.intersectObjects(targets, false)[0]?.point.y ?? 0;
}

/**
 * Every sample of the open street where `accepts` puts a walker above the surface.
 *
 * Building footprints are skipped, and skipped by the tile's own `blockers` rather than by
 * a hand-drawn rectangle: standing on a roof is the documented behaviour of this probe, and
 * the collision resolver is what keeps a walker out of the box under it. What is left is
 * ground a player can genuinely be on, where a lift is always a bug.
 */
function liftsOverTheStreet(
  tile: TileScene,
  accepts: ((object: Object3D) => boolean) | null,
): { count: number; worstM: number; total: number } {
  let count = 0;
  let worstM = 0;
  let total = 0;
  for (let z = CORRIDOR.minZ; z <= CORRIDOR.maxZ; z += 1) {
    for (let x = CORRIDOR.minX; x <= CORRIDOR.maxX; x += 1) {
      if (tile.blockers.some((b) => insideWithMargin(b, x, z))) {
        continue;
      }
      const street = probe(tile, x, z, isDrivableSurface);
      // A tile edge with no ground under it is not a lift; skip rather than count 0 as low.
      if (street === 0) {
        continue;
      }
      total += 1;
      const lift = probe(tile, x, z, accepts) - street;
      if (lift > 0.3) {
        count += 1;
        worstM = Math.max(worstM, lift);
      }
    }
  }
  return { count, worstM, total };
}

/** A body has width, so the reachable street stops short of a wall by its radius. */
const WALKER_RADIUS_M = 0.5;

function insideWithMargin(blocker: Blocker, x: number, z: number): boolean {
  return (
    x >= blocker.minX - WALKER_RADIUS_M &&
    x <= blocker.maxX + WALKER_RADIUS_M &&
    z >= blocker.minZ - WALKER_RADIUS_M &&
    z <= blocker.maxZ + WALKER_RADIUS_M
  );
}

/** Thousands of rays, two seconds alone. The usual five are too few beside the whole suite. */
const TIMEOUT_MS = 20_000;

describe.skipIf(!hasBake)(
  'the ground probe on Valencia between 16th and 17th',
  { timeout: TIMEOUT_MS },
  () => {
    it('leaves a walker on the street the whole length of the block', async () => {
      const { tile, dispose } = await residentTile();
      try {
        const lifted = liftsOverTheStreet(tile, isStandableSurface);
        expect(lifted.total).toBeGreaterThan(2000);
        expect(lifted.count).toBe(0);
      } finally {
        dispose();
      }
    });

    it('would stand the walker on tree canopies if props counted as floor', async () => {
      // The bug this policy exists for, kept as a measurement rather than a memory: the two
      // rows of street trees are ~6 m apart and their canopies meet over the centre line, so
      // counting the instanced bucket put the character metres above the road he was on.
      const { tile, dispose } = await residentTile();
      try {
        const lifted = liftsOverTheStreet(tile, null);
        expect(lifted.count).toBeGreaterThan(100);
        expect(lifted.worstM).toBeGreaterThan(4);
      } finally {
        dispose();
      }
    });
  },
);
