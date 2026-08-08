import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { sourceFeatureId } from '@grandfun/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { TILE_TRIANGLE_BUDGET } from '../config/budgets.js';
import { OutputError } from '../core/errors.js';
import { buildScene } from '../model/scene.js';
import { FIXTURE_CACHE_DIR, FIXTURE_LOCK_PATH } from '../test-support/fixtures.js';
import { bakeScene } from '../bake/bake.js';
import { assertBakeValid, validateBake } from './validate.js';
import type { Bake } from '../bake/bake.js';
import type { Building } from '../model/buildings.js';
import type { Scene } from '../model/scene.js';

const scratch = mkdtempSync(join(tmpdir(), 'grandfun-validate-'));
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

/** Writes a bake to a fresh directory under the scratch root. */
function writeBake(bake: Bake, name: string): string {
  const dir = join(scratch, name, 'bake');
  for (const file of bake.files) {
    const path = join(dir, ...file.uri.split('/'));
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, file.bytes);
  }
  return dir;
}

const scene: Scene = buildScene({ cacheDir: FIXTURE_CACHE_DIR, lockPath: FIXTURE_LOCK_PATH });
const GOOD = writeBake(bakeScene(scene), 'good');

let corruptionIndex = 0;

/** Copies the good bake and breaks one thing in it. */
function corrupt(mutate: (dir: string) => void): string {
  corruptionIndex += 1;
  const dir = join(scratch, `corrupt-${String(corruptionIndex)}`, 'bake');
  cpSync(GOOD, dir, { recursive: true });
  mutate(dir);
  return dir;
}

function pathIn(dir: string, uri: string): string {
  return join(dir, ...uri.split('/'));
}

function readJson(dir: string, uri: string): Record<string, unknown> {
  return JSON.parse(readFileSync(pathIn(dir, uri), 'utf8')) as Record<string, unknown>;
}

function writeJson(dir: string, uri: string, value: unknown): void {
  writeFileSync(pathIn(dir, uri), JSON.stringify(value));
}

const FIRST_MANIFEST = 'tiles/sf_m002_p005/manifest.json';
const FIRST_LOD0 = 'tiles/sf_m002_p005/lod0.glb';

/** Every reason reported, joined — for `toContain` assertions that do not care where. */
function reasons(dir: string): string {
  const result = validateBake(dir);
  return [...result.problems, ...result.overruns]
    .map((problem) => `${problem.locator}: ${problem.reason}`)
    .join('\n');
}

describe('validateBake, on a bake that is correct', () => {
  const result = validateBake(GOOD);

  it('reads the bake from disk and finds nothing wrong with it', () => {
    expect(result.problems).toEqual([]);
    expect(result.overruns).toEqual([]);
    expect(result.tileCount).toBe(9);
    // Two geometry assets a tile; no binary instance buffer, because every prop set in this
    // AOI is small enough to inline.
    expect(result.assetCount).toBe(18);
    expect(result.byteLength).toBe(702_439);
  });

  it('recomputes every digest rather than trusting the writer', () => {
    // The proof that the check is real is that flipping one byte anywhere breaks it.
    const flipped = corrupt((dir) => {
      const bytes = readFileSync(pathIn(dir, FIRST_LOD0));
      const last = bytes[bytes.length - 1];
      // Guarded rather than `?? 0`: an out-of-range write is a silent no-op, which would
      // leave this test passing while corrupting nothing.
      if (last === undefined) throw new Error(`${FIRST_LOD0} is empty`);
      bytes[bytes.length - 1] = last ^ 0xff;
      writeFileSync(pathIn(dir, FIRST_LOD0), bytes);
    });
    expect(reasons(flipped)).toContain('but the file hashes to');
  });
});

describe('validateBake, on a bake that is broken', () => {
  it('says so when there is no bake at all', () => {
    const result = validateBake(join(scratch, 'never-baked'));
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]?.reason).toContain('no such directory; run `pnpm bake` first');
  });

  it('says so when the one hard-coded filename is missing', () => {
    const dir = corrupt((target) => {
      rmSync(pathIn(target, 'tileset.json'));
    });
    const result = validateBake(dir);
    expect(result.problems[0]?.locator).toBe('tileset.json');
    expect(result.problems[0]?.reason).toContain('the only filename the runtime hard-codes');
  });

  it('rejects an index that is not JSON, and one that is not a tile set', () => {
    const notJson = corrupt((dir) => {
      writeFileSync(pathIn(dir, 'tileset.json'), '{ tiles: [');
    });
    expect(reasons(notJson)).toContain('is not valid JSON');

    const notATileSet = corrupt((dir) => {
      const tileset = readJson(dir, 'tileset.json');
      delete tileset['origin'];
      writeJson(dir, 'tileset.json', tileset);
    });
    expect(reasons(notATileSet)).toContain('does not satisfy isTileSetManifest');
  });

  it('catches a truncated asset by both its length and its digest', () => {
    const dir = corrupt((target) => {
      const bytes = readFileSync(pathIn(target, FIRST_LOD0));
      writeFileSync(pathIn(target, FIRST_LOD0), bytes.subarray(0, bytes.length - 64));
    });
    const text = reasons(dir);
    expect(text).toContain('bytes but the file is');
    expect(text).toContain('but the file hashes to');
  });

  it('catches an asset that is referenced and absent', () => {
    const dir = corrupt((target) => {
      rmSync(pathIn(target, FIRST_LOD0));
    });
    expect(reasons(dir)).toContain(`${FIRST_LOD0}: referenced but missing from the bake`);
  });

  it('catches a file that is present and referenced by nothing', () => {
    // A tile from an earlier, wider AOI. It validates perfectly on its own and is invisible
    // to the runtime, which is exactly why it has to be reported.
    const dir = corrupt((target) => {
      mkdirSync(join(target, 'tiles', 'sf_p099_p099'), { recursive: true });
      writeFileSync(join(target, 'tiles', 'sf_p099_p099', 'lod0.glb'), 'stale');
    });
    expect(reasons(dir)).toContain('present in the bake but referenced by nothing');
  });

  it('catches a missing provenance document', () => {
    const dir = corrupt((target) => {
      rmSync(pathIn(target, 'sources.json'));
    });
    expect(reasons(dir)).toContain('every bake must ship the provenance of its inputs');
  });

  it('catches a manifest that lies about its geometry', () => {
    // The counts in `TileGeometryAsset` are what the runtime budgets against before it has
    // the bytes. An untruthful one is not a rounding error, it is a broken contract.
    const dir = corrupt((target) => {
      const manifest = readJson(target, FIRST_MANIFEST);
      const lods = manifest['lods'] as { geometry: Record<string, unknown> }[];
      const geometry = lods[0]?.geometry;
      if (geometry !== undefined) geometry['triangleCount'] = 12;
      writeJson(target, FIRST_MANIFEST, manifest);
    });
    expect(reasons(dir)).toContain('declares 12 triangles; the file contains 996');
  });

  it('catches a manifest that lies about its draw calls or its materials', () => {
    const dir = corrupt((target) => {
      const manifest = readJson(target, FIRST_MANIFEST);
      const lods = manifest['lods'] as { geometry: Record<string, unknown> }[];
      const geometry = lods[0]?.geometry;
      if (geometry !== undefined) {
        geometry['drawCallEstimate'] = 1;
        geometry['materialCount'] = 4;
      }
      writeJson(target, FIRST_MANIFEST, manifest);
    });
    const text = reasons(dir);
    expect(text).toContain('declares 1 draw calls; the buckets present imply 2');
    expect(text).toContain('declares 4 materials; the file contains 1');
  });

  it('catches a latitude that has found its way into a manifest', () => {
    // The lint ban stops the pipeline naming a variable `lat`; it cannot stop a key landing
    // in the JSON. This is the check that covers the output rather than the source.
    const dir = corrupt((target) => {
      const manifest = readJson(target, FIRST_MANIFEST);
      writeJson(target, FIRST_MANIFEST, { ...manifest, centroidLatitudeDeg: 37.765 });
    });
    expect(reasons(dir)).toContain(
      '$.centroidLatitudeDeg looks geodetic; raw latitude and longitude must never reach the runtime',
    );
  });

  it('catches an index and a manifest that disagree', () => {
    const dir = corrupt((target) => {
      const manifest = readJson(target, FIRST_MANIFEST);
      writeJson(target, FIRST_MANIFEST, {
        ...manifest,
        bakeRevision: 1,
        bakedAt: '2000-01-01T00:00:00.000Z',
      });
    });
    const text = reasons(dir);
    expect(text).toContain('bakeRevision disagrees with tileset.json');
    expect(text).toContain('bakedAt disagrees with tileset.json');
  });

  it('catches a tile whose declared payload is not what it ships', () => {
    const dir = corrupt((target) => {
      const manifest = readJson(target, FIRST_MANIFEST);
      const budget = manifest['budget'] as Record<string, unknown>;
      writeJson(target, FIRST_MANIFEST, {
        ...manifest,
        budget: { ...budget, totalByteLength: 1_234 },
      });
    });
    const text = reasons(dir);
    expect(text).toContain('budget.totalByteLength is 1234 but the assets plus this manifest are');
    expect(text).toContain('declares 76770 bytes; its manifest says 1234');
  });

  it('refuses an index that declares a different grid or a different contract', () => {
    // Both fields are free-form as far as `isTileSetManifest` is concerned: it asks for a
    // positive number and a non-empty string. Only the pipeline knows which ones are right.
    const dir = corrupt((target) => {
      const tileset = readJson(target, 'tileset.json');
      writeJson(target, 'tileset.json', {
        ...tileset,
        tileSizeM: 500,
        contractVersion: '0.0.1-someone-elses',
      });
    });
    const text = reasons(dir);
    expect(text).toContain('tileset.json: tileSizeM 500 is not 250');
    expect(text).toContain('contractVersion 0.0.1-someone-elses differs from the linked');
  });

  it('refuses a uri that climbs out of the bake root', () => {
    // The shared guard rejects an outright `../` at the index. This one is a legal relative
    // reference that only escapes once normalised, so it reaches the validator's own check.
    const dir = corrupt((target) => {
      const tileset = readJson(target, 'tileset.json');
      const tiles = tileset['tiles'] as Record<string, unknown>[];
      const first = tiles[0];
      if (first !== undefined) first['manifestUri'] = 'tiles/x/../../../etc/passwd';
      writeJson(target, 'tileset.json', tileset);
    });
    expect(reasons(dir)).toContain('manifestUri escapes the bake root');
  });

  it('reports every problem in one run, not the first', () => {
    const dir = corrupt((target) => {
      rmSync(pathIn(target, 'sources.json'));
      rmSync(pathIn(target, FIRST_LOD0));
      rmSync(pathIn(target, 'tiles/sf_p000_p007/lod1.glb'));
    });
    expect(validateBake(dir).problems.length).toBeGreaterThanOrEqual(3);
  });
});

describe('assertBakeValid', () => {
  it('throws with the problems listed, for callers that want an exit code', () => {
    const dir = corrupt((target) => {
      rmSync(pathIn(target, FIRST_LOD0));
    });
    expect(() => assertBakeValid(dir)).toThrow(OutputError);
    expect(() => assertBakeValid(dir)).toThrow('1 validation problem in');
    expect(() => assertBakeValid(dir)).toThrow('referenced but missing from the bake');
  });

  it('returns the result when the bake is sound', () => {
    expect(assertBakeValid(GOOD).problems).toEqual([]);
  });
});

describe('the severity split', () => {
  // A bake with 400 copies of one building in a single tile: well-formed in every respect
  // the contract cares about, and far too expensive to render. The two lists exist so this
  // case reads differently from a corrupt buffer.
  function withClonedBuildings(count: number): Scene {
    const template = scene.buildings.buildings.find((building) => building.footprintAreaM2 > 120);
    if (template === undefined) throw new Error('the fixture has no building to clone');
    const clones: Building[] = Array.from({ length: count }, (_unused, index) => ({
      ...template,
      featureId: sourceFeatureId('datasf', `building/clone-${String(index).padStart(4, '0')}`),
    }));
    return {
      ...scene,
      buildings: { ...scene.buildings, buildings: [...scene.buildings.buildings, ...clones] },
    };
  }

  const fat = writeBake(bakeScene(withClonedBuildings(400)), 'over-budget');
  const result = validateBake(fat);

  it('calls an over-budget tile expensive, not malformed', () => {
    expect(result.problems).toEqual([]);
    expect(result.overruns.length).toBeGreaterThan(0);
    expect(result.overruns.every((problem) => problem.severity === 'over-budget')).toBe(true);
  });

  it('measures the overrun against the budget it broke', () => {
    const ring0 = result.overruns.find((problem) => problem.locator.endsWith('lod0.glb'));
    expect(ring0?.reason).toMatch(
      new RegExp(
        `^\\d+ triangles exceeds the lod 0 budget of ${String(TILE_TRIANGLE_BUDGET.ring0)}$`,
      ),
    );
  });

  it('still loads: a costly bake is not a broken one', () => {
    // `assertBakeValid` throws on `problems` alone. Collapsing the two lists would stop the
    // load test from ever running on a bake that is merely slow.
    expect(() => assertBakeValid(fat)).not.toThrow();
  });
});
