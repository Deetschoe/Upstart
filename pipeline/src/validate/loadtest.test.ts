import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { OutputError } from '../core/errors.js';
import { startStaticServer } from '../host/static-server.js';
import { buildScene } from '../model/scene.js';
import { FIXTURE_CACHE_DIR, FIXTURE_LOCK_PATH } from '../test-support/fixtures.js';
import { bakeScene } from '../bake/bake.js';
import { assertBakeLoads, runLoadTest } from './loadtest.js';

const scratch = mkdtempSync(join(tmpdir(), 'grandfun-loadtest-'));
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

const bake = bakeScene(buildScene({ cacheDir: FIXTURE_CACHE_DIR, lockPath: FIXTURE_LOCK_PATH }));

function writeBake(name: string): string {
  const dir = join(scratch, name, 'bake');
  for (const file of bake.files) {
    const path = join(dir, ...file.uri.split('/'));
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, file.bytes);
  }
  return dir;
}

const GOOD = writeBake('good');

let corruptionIndex = 0;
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

const result = await runLoadTest({ bakeDir: GOOD });

describe('runLoadTest', () => {
  it('loads the bake over HTTP without a single manual edit', () => {
    // The acceptance criterion, performed the way the runtime will: fetched over the wire
    // from a static host, with every digest checked at the boundary.
    expect(result.problems).toEqual([]);
    expect(result.tilesIndexed).toBe(9);
    expect(result.manifestsFetched).toBe(8);
    expect(result.assetsFetched).toBe(14);
    expect(result.bytesFetched).toBe(553_100);
  });

  it('starts from the one hard-coded filename and discovers the rest', () => {
    expect(result.requestPaths[0]).toBe('tileset.json');
    // Nothing else is guessed at: every subsequent path was read out of a document that had
    // already been fetched.
    const discovered = new Set<string>();
    for (const file of bake.files) discovered.add(file.uri);
    for (const path of result.requestPaths.slice(1)) expect(discovered.has(path)).toBe(true);
  });

  it('fetches the three tiers separately, in order', () => {
    // manifest before geometry, for every tile whose geometry was fetched at all.
    for (let index = 1; index < result.requestPaths.length; index += 1) {
      const path = result.requestPaths[index] ?? '';
      if (!path.endsWith('.glb')) continue;
      const manifest = `${path.slice(0, path.lastIndexOf('/'))}/manifest.json`;
      expect(result.requestPaths.slice(0, index)).toContain(manifest);
    }
  });

  it('skips a tile knowing only the index', () => {
    // This is what the three tiers are for. If the manifests were inlined into
    // `tileset.json`, this saving would be zero.
    expect(result.culledFromIndex).toEqual(['sf_p000_p007']);
    expect(result.requestPaths.some((path) => path.includes('sf_p000_p007'))).toBe(false);
  });

  it('skips a tile knowing only its manifest', () => {
    // And this is what keeps geometry out of the manifests: 76 KB of GLB not fetched for a
    // 4.5 KB decision.
    expect(result.culledFromManifest).toEqual(['sf_m002_p006']);
    expect(result.requestPaths).toContain('tiles/sf_m002_p006/manifest.json');
    expect(result.requestPaths.some((path) => path.startsWith('tiles/sf_m002_p006/lod'))).toBe(
      false,
    );
  });

  it('fetches nothing it did not need', () => {
    expect(result.requestPaths).toHaveLength(1 + 8 + 14);
    expect(new Set(result.requestPaths).size).toBe(result.requestPaths.length);
    // Provenance is for humans and build tooling. A runtime that fetched it would be paying
    // for licence text on the critical path.
    expect(result.requestPaths).not.toContain('sources.json');
  });

  it('resolves every path relative to where the index was found', () => {
    // Served from a subdirectory rather than a root, which is what an object store bucket
    // with a prefix looks like. Nothing inside the bake is rewritten to make this work.
    const parent = join(scratch, 'good');
    return startStaticServer({ root: parent }).then(async (server) => {
      try {
        const nested = await runLoadTest({ baseUrl: `${server.url}bake/` });
        expect(nested.problems).toEqual([]);
        expect(nested.assetsFetched).toBe(result.assetsFetched);
        expect(nested.bytesFetched).toBe(result.bytesFetched);
        expect(server.requests.every((request) => request.status === 200)).toBe(true);
        expect(server.requests[0]?.path).toBe('bake/tileset.json');
      } finally {
        await server.close();
      }
    });
  });
});

describe('runLoadTest, against a bake that will not load', () => {
  it('cannot begin without the index, and says why', async () => {
    const dir = corrupt((target) => {
      rmSync(pathIn(target, 'tileset.json'));
    });
    await expect(runLoadTest({ bakeDir: dir })).rejects.toThrow(OutputError);
    await expect(runLoadTest({ bakeDir: dir })).rejects.toThrow(
      'the runtime hard-codes this filename and cannot proceed without it',
    );
  });

  it('catches bytes that changed after the digest was taken', async () => {
    // The failure a CDN or a lossy copy produces. `createHttpTileSource` treats it as a hard
    // error at the boundary, so the load test has to see it too.
    const dir = corrupt((target) => {
      const uri = 'tiles/sf_m002_p005/lod0.glb';
      const bytes = readFileSync(pathIn(target, uri));
      const original = bytes[64];
      // Guarded rather than `?? 0`: an out-of-range write is a silent no-op, which would
      // leave this test passing while corrupting nothing.
      if (original === undefined) throw new Error(`${uri} is too short to corrupt`);
      bytes[64] = original ^ 0xff;
      writeFileSync(pathIn(target, uri), bytes);
    });
    const broken = await runLoadTest({ bakeDir: dir });
    expect(broken.problems).toHaveLength(1);
    expect(broken.problems[0]?.locator).toBe('tiles/sf_m002_p005/lod0.glb');
    expect(broken.problems[0]?.reason).toContain('served bytes hash to');
  });

  it('catches a manifest that has swallowed its own geometry', async () => {
    // Modelled by shrinking the tile's declared total until the manifest is as big as the
    // whole tile — the signature of geometry inlined into tier two, which would make the
    // tier-two cull above impossible.
    const dir = corrupt((target) => {
      const tilesetPath = pathIn(target, 'tileset.json');
      const tileset = JSON.parse(readFileSync(tilesetPath, 'utf8')) as {
        tiles: Record<string, unknown>[];
      };
      const first = tileset.tiles[0];
      if (first !== undefined) first['byteLength'] = 100;
      writeFileSync(tilesetPath, JSON.stringify(tileset));
    });
    const broken = await runLoadTest({ bakeDir: dir });
    expect(broken.problems[0]?.reason).toContain('geometry has been inlined');
  });

  it('catches an asset the host does not have', async () => {
    const dir = corrupt((target) => {
      rmSync(pathIn(target, 'tiles/sf_m002_p005/lod1.glb'));
    });
    const broken = await runLoadTest({ bakeDir: dir });
    expect(broken.problems[0]?.reason).toBe('HTTP 404');
  });

  it('closes the host even when a check throws', async () => {
    // `runLoadTest` starts a server per run; leaking one would hang the suite on exit.
    const dir = corrupt((target) => {
      rmSync(pathIn(target, 'tileset.json'));
    });
    for (let attempt = 0; attempt < 12; attempt += 1) {
      await expect(runLoadTest({ bakeDir: dir })).rejects.toThrow(OutputError);
    }
  });
});

describe('assertBakeLoads', () => {
  it('returns the run when everything loaded', async () => {
    const asserted = await assertBakeLoads({ bakeDir: GOOD });
    expect(asserted.problems).toEqual([]);
    expect(asserted.assetsFetched).toBe(14);
  });

  it('throws with every problem listed, for callers that want an exit code', async () => {
    const dir = corrupt((target) => {
      rmSync(pathIn(target, 'tiles/sf_m002_p005/lod1.glb'));
      rmSync(pathIn(target, 'tiles/sf_m001_p005/lod0.glb'));
    });
    await expect(assertBakeLoads({ bakeDir: dir })).rejects.toThrow('2 load-test problems');
    await expect(assertBakeLoads({ bakeDir: dir })).rejects.toThrow('HTTP 404');
  });
});
