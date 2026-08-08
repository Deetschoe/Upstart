import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  BAKE_DIR,
  CACHE_DIR,
  FIXTURES_DIR,
  OUT_DIR,
  PIPELINE_ROOT,
  SOURCE_LOCK_PATH,
  TILES_DIR,
  ensureDir,
  writeFileEnsured,
} from './paths.js';

const scratch = mkdtempSync(join(tmpdir(), 'grandfun-paths-'));
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

const ALL = {
  PIPELINE_ROOT,
  CACHE_DIR,
  SOURCE_LOCK_PATH,
  OUT_DIR,
  BAKE_DIR,
  TILES_DIR,
  FIXTURES_DIR,
};

describe('the pipeline paths', () => {
  it('are absolute, and all of them live under pipeline/', () => {
    for (const [name, path] of Object.entries(ALL)) {
      expect(isAbsolute(path), name).toBe(true);
      expect(path === PIPELINE_ROOT || path.startsWith(PIPELINE_ROOT + sep), name).toBe(true);
    }
    expect(basename(PIPELINE_ROOT)).toBe('pipeline');
  });

  it('do not depend on the directory the bake was launched from', () => {
    // "Re-running the bake produces deterministic output" has to survive being run from the
    // repo root, from pipeline/, and from CI with a different cwd. The module resolves from
    // `import.meta.url`, so this is checked the only way that proves it: from elsewhere.
    // The child is plain Node with type stripping, not vitest, so it needs the real
    // filename on disk rather than the `.js` specifier the resolver rewrites for us.
    const moduleUrl = new URL('./paths.ts', import.meta.url).href;
    const script =
      `import * as paths from ${JSON.stringify(moduleUrl)};` +
      `process.stdout.write(JSON.stringify({` +
      `PIPELINE_ROOT: paths.PIPELINE_ROOT, CACHE_DIR: paths.CACHE_DIR,` +
      `SOURCE_LOCK_PATH: paths.SOURCE_LOCK_PATH, OUT_DIR: paths.OUT_DIR,` +
      `BAKE_DIR: paths.BAKE_DIR, TILES_DIR: paths.TILES_DIR,` +
      `FIXTURES_DIR: paths.FIXTURES_DIR}));`;
    const run = (cwd: string): unknown =>
      JSON.parse(
        execFileSync(process.execPath, ['--input-type=module', '-e', script], {
          cwd,
          encoding: 'utf8',
        }),
      );
    expect(run(scratch)).toEqual(ALL);
    expect(run(PIPELINE_ROOT)).toEqual(ALL);
  });

  it('nest the way the bake and the .gitignore assume', () => {
    // out/ and .cache/ are git-ignored as whole directories; anything that escaped them
    // would be committed by accident.
    expect(relative(OUT_DIR, BAKE_DIR)).toBe('bake');
    expect(relative(BAKE_DIR, TILES_DIR)).toBe('tiles');
    expect(relative(PIPELINE_ROOT, OUT_DIR)).toBe(join('out', 'mission16th'));
    expect(relative(PIPELINE_ROOT, CACHE_DIR)).toBe(join('.cache', 'mission16th'));
  });

  it('give the bake root the name clearBakeDir refuses to delete anything else under', () => {
    // `clearBakeDir` will only empty a directory literally named "bake". If this constant
    // ever pointed one level up, that guard would be the only thing between a rebake and
    // out/ — and it would refuse, loudly, rather than delete. Keeping the name is what makes
    // the guard a formality instead of a live wire.
    expect(basename(BAKE_DIR)).toBe('bake');
  });

  it('keep the two committed inputs outside the generated tree', () => {
    // The lock and the fixtures are the reproducibility guarantee. A rebake wipes out/;
    // if either lived in there, `pnpm bake` would destroy its own pin.
    expect(SOURCE_LOCK_PATH.startsWith(OUT_DIR)).toBe(false);
    expect(FIXTURES_DIR.startsWith(OUT_DIR)).toBe(false);
    expect(SOURCE_LOCK_PATH.startsWith(CACHE_DIR)).toBe(false);
    expect(basename(SOURCE_LOCK_PATH)).toBe('sources.lock.json');
  });

  it('point at files that are actually in the repo', () => {
    expect(existsSync(SOURCE_LOCK_PATH)).toBe(true);
    expect(statSync(FIXTURES_DIR).isDirectory()).toBe(true);
  });
});

describe('writeFileEnsured', () => {
  it('creates the parents rather than making every caller do it', () => {
    // Tile output is three directories deep and the bake writes 38 files; a caller that
    // forgot one mkdir would fail halfway through, leaving a partial bake behind.
    const path = join(scratch, 'a', 'b', 'c', 'lod0.glb');
    const bytes = new Uint8Array([0x67, 0x6c, 0x54, 0x46]);
    expect(writeFileEnsured(path, bytes)).toBe(4);
    expect(readFileSync(path)).toEqual(Buffer.from(bytes));
    expect(statSync(dirname(path)).isDirectory()).toBe(true);
  });

  it('returns the byte count, which is what the report adds up', () => {
    const path = join(scratch, 'counted.bin');
    expect(writeFileEnsured(path, new Uint8Array(1_000))).toBe(1_000);
    expect(writeFileEnsured(path, new Uint8Array(7))).toBe(7);
    expect(statSync(path).size).toBe(7);
  });

  it('writes the window of a shared buffer, not the whole buffer', () => {
    // Every GLB the bake writes is a subarray of one packed allocation. Writing the backing
    // store would produce files that do not match their declared byteLength or sha256.
    const backing = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
    const path = join(scratch, 'window.bin');
    expect(writeFileEnsured(path, backing.subarray(2, 5))).toBe(3);
    expect([...readFileSync(path)]).toEqual([3, 4, 5]);
  });
});

describe('ensureDir', () => {
  it('creates a whole chain and is happy to be called twice', () => {
    const path = join(scratch, 'ensure', 'deep', 'deeper');
    ensureDir(path);
    ensureDir(path);
    expect(statSync(path).isDirectory()).toBe(true);
  });
});
