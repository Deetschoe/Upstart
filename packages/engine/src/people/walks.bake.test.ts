/**
 * The pavements in `mission-walks.ts`, held against the bake they were drawn from.
 *
 * Skipped without `pipeline/out/`, like the other bake tests.
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { isTileManifest, type TileManifest } from '@grandfun/shared';
import { Scene } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { createMaterialRegistry } from '../render/materials.js';
import { SceneBudget } from '../render/scene-budget.js';
import { decodeTileGeometry } from '../stream/tile-decode.js';
import { createTileModelLibrary } from '../stream/tile-models.js';
import { buildTileScene } from '../stream/tile-scene.js';
import { pushOut, wallAhead, type Blocker } from '../world/blockers.js';
import { CAST } from './cast.js';
import { createMissionWalks, PAVEMENT } from './walks.js';

const BAKE_TILES = new URL('../../../../pipeline/out/mission16th/bake/tiles/', import.meta.url);

function bytesOf(url: URL): ArrayBuffer {
  const file = readFileSync(url);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
}

function manifestOf(tileId: string): TileManifest {
  const parsed: unknown = JSON.parse(
    readFileSync(new URL(`${tileId}/manifest.json`, BAKE_TILES), 'utf8'),
  );
  if (!isTileManifest(parsed)) throw new Error(`${tileId} has no valid manifest`);
  return parsed;
}

describe.skipIf(!existsSync(BAKE_TILES))('the pavements', () => {
  const walls: Blocker[] = [];
  const walks = createMissionWalks();

  beforeAll(async () => {
    for (const tileId of readdirSync(BAKE_TILES).filter((name) => name.startsWith('sf_'))) {
      const manifest = manifestOf(tileId);
      const buffers = new Map<string, ArrayBuffer>();
      for (const set of manifest.instanceSets) {
        if (set.kind !== 'binary') continue;
        const name = set.asset.uri.slice(set.asset.uri.lastIndexOf('/') + 1);
        buffers.set(set.asset.uri, bytesOf(new URL(`${tileId}/${name}`, BAKE_TILES)));
      }
      const tile = buildTileScene({
        manifest,
        ring: 0,
        payload: await decodeTileGeometry(bytesOf(new URL(`${tileId}/lod0.glb`, BAKE_TILES))),
        instanceBuffers: buffers,
        models: createTileModelLibrary(),
        materials: createMaterialRegistry(),
        budget: new SceneBudget(new Scene()),
      });
      walls.push(...tile.blockers);
    }
  }, 60_000);

  const near = (x: number, z: number, reach: number): readonly Blocker[] =>
    walls.filter(
      (wall) =>
        wall.minX - reach < x &&
        wall.maxX + reach > x &&
        wall.minZ - reach < z &&
        wall.maxZ + reach > z,
    );

  /** Metres to the nearest line people walk along. */
  const toPavement = (x: number, z: number): number => {
    let best = Infinity;
    for (let point = 0; point < walks.count; point += 1) {
      const fromX = walks.x(point);
      const fromZ = walks.z(point);
      for (const { to, kind, lengthM } of walks.links(point)) {
        if (kind !== PAVEMENT) continue;
        const alongX = walks.x(to) - fromX;
        const alongZ = walks.z(to) - fromZ;
        const share = ((x - fromX) * alongX + (z - fromZ) * alongZ) / (lengthM * lengthM);
        const at = Math.min(1, Math.max(0, share));
        best = Math.min(best, Math.hypot(fromX + alongX * at - x, fromZ + alongZ * at - z));
      }
    }
    return best;
  };

  it('have no corner inside a building', () => {
    expect(walls.length).toBeGreaterThan(100);
    const bad: string[] = [];
    for (let point = 0; point < walks.count; point += 1) {
      const x = walks.x(point);
      const z = walks.z(point);
      const stuck = near(x, z, 1).some((wall) => {
        const push = pushOut(x, z, 0.3, wall);
        return push !== null && Math.hypot(push.x, push.z) > 0.35;
      });
      if (stuck) bad.push(`${String(x)}, ${String(z)}`);
    }
    expect(bad).toEqual([]);
  });

  it('have no stretch through one', () => {
    const bad: string[] = [];
    for (let point = 0; point < walks.count; point += 1) {
      const from = { x: walks.x(point), z: walks.z(point) };
      for (const link of walks.links(point)) {
        if (link.to < point) continue;
        const to = { x: walks.x(link.to), z: walks.z(link.to) };
        const middle = near((from.x + to.x) / 2, (from.z + to.z) / 2, link.lengthM / 2 + 1);
        if (middle.some((wall) => wallAhead(from, to, 0, wall) < 1)) {
          bad.push(`${String(from.x)},${String(from.z)} to ${String(to.x)},${String(to.z)}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it.each(CAST.flatMap(({ id, haunt }) => (haunt.kind === 'staged' ? [] : [[id, haunt] as const])))(
    'go past where %s belongs',
    (_, haunt) => {
      if (haunt.kind === 'stroll') {
        expect(walks.nearest(haunt.x, haunt.z, haunt.radiusM)).toBeGreaterThanOrEqual(0);
        return;
      }
      expect(toPavement(haunt.x, haunt.z)).toBeLessThan(5);
      for (const wall of near(haunt.x, haunt.z, 1)) {
        expect(pushOut(haunt.x, haunt.z, 0.3, wall)).toBeNull();
      }
    },
  );
});
