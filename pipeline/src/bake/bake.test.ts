import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SF_LOCAL_ORIGIN, TILE_SIZE_M, isTileSetManifest, tileIdFromCoord } from '@grandfun/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { AOI } from '../config/aoi.js';
import { UsageError } from '../core/errors.js';
import { sha256Hex } from '../core/hash.js';
import { buildScene } from '../model/scene.js';
import { FIXTURE_CACHE_DIR, FIXTURE_LOCK_PATH } from '../test-support/fixtures.js';
import {
  BAKE_GENERATOR,
  DEFAULT_BASE_URI,
  SOURCES_FILENAME,
  TILESET_FILENAME,
  bakeScene,
  runBake,
} from './bake.js';
import type { Bake } from './bake.js';
import type { Scene } from '../model/scene.js';

const FIXTURE = { cacheDir: FIXTURE_CACHE_DIR, lockPath: FIXTURE_LOCK_PATH } as const;
const scene: Scene = buildScene(FIXTURE);
const bake: Bake = bakeScene(scene);

const scratch = mkdtempSync(join(tmpdir(), 'grandfun-bake-'));
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

function digestsOf(target: Bake): string[] {
  return target.files.map((file) => `${file.uri} ${sha256Hex(file.bytes)}`);
}

describe('bakeScene', () => {
  it('produces a directory of static files and nothing else', () => {
    // No tile server, no query API: the whole bake is a tree of files an object store can
    // serve, and every one of them is named here.
    expect(bake.files.map((file) => file.uri)).toEqual([
      ...AOI.tiles.flatMap((coord) => {
        const id = tileIdFromCoord(coord);
        return [`tiles/${id}/lod0.glb`, `tiles/${id}/lod1.glb`, `tiles/${id}/manifest.json`];
      }),
      SOURCES_FILENAME,
      TILESET_FILENAME,
    ]);
    expect(bake.files).toHaveLength(29);
  });

  it('hard-codes exactly one filename at the bake root', () => {
    // `tileset.json` is the only name the runtime knows. Everything else is discovered from
    // it, which is what makes the layout above an implementation detail.
    expect(TILESET_FILENAME).toBe('tileset.json');
    const last = bake.files.at(-1);
    expect(last?.uri).toBe(TILESET_FILENAME);
    for (const entry of bake.tileset.tiles) {
      expect(bake.files.some((file) => file.uri === entry.manifestUri)).toBe(true);
    }
  });

  it('writes the index last, so it cannot point at a tile that is not there', () => {
    const tilesetAt = bake.files.findIndex((file) => file.uri === TILESET_FILENAME);
    for (const entry of bake.tileset.tiles) {
      expect(bake.files.findIndex((file) => file.uri === entry.manifestUri)).toBeLessThan(
        tilesetAt,
      );
    }
  });

  it('satisfies the contract validator the runtime will use', () => {
    expect(isTileSetManifest(bake.tileset)).toBe(true);
    expect(bake.tileset.name).toBe(AOI.name);
    expect(bake.tileset.tileSizeM).toBe(TILE_SIZE_M);
    expect(bake.tileset.baseUri).toBe(DEFAULT_BASE_URI);
    expect(bake.tileset.bakeRevision).toBe(scene.bakeRevision);
    expect(bake.tileset.bakedAt).toBe(scene.bakedAt);
    expect(bake.tileset.tiles).toHaveLength(9);
  });

  it('keeps latitude and longitude to the one field the contract requires them in', () => {
    // The frame's geodetic anchor is the single place a consumer needs degrees. Everything
    // else the runtime reads is local metres, which is the hard rule this checks.
    expect(bake.tileset.origin).toEqual(SF_LOCAL_ORIGIN);
    const text = new TextDecoder().decode(
      bake.files.find((file) => file.uri === TILESET_FILENAME)?.bytes ?? new Uint8Array(0),
    );
    expect(text.match(/latitudeDeg/g)).toHaveLength(1);
    for (const file of bake.files) {
      if (!file.uri.endsWith('manifest.json')) continue;
      expect(new TextDecoder().decode(file.bytes)).not.toContain('atitude');
    }
  });

  it('lets the whole bake be moved by making every uri relative', () => {
    for (const file of bake.files) {
      expect(file.uri).not.toContain('://');
      expect(file.uri.startsWith('/')).toBe(false);
    }
    const hosted = bakeScene(scene, { baseUri: 'https://cdn.example.invalid/mission16th/' });
    expect(hosted.tileset.baseUri).toBe('https://cdn.example.invalid/mission16th/');
    // Only the index moves; the tiles under it are untouched.
    expect(
      hosted.tiles.map((tile) => sha256Hex(tile.files[0]?.bytes ?? new Uint8Array(0))),
    ).toEqual(bake.tiles.map((tile) => sha256Hex(tile.files[0]?.bytes ?? new Uint8Array(0))));
  });

  it('measures the bake it produced', () => {
    // Every figure the report quotes comes from here, and every one is counted from the
    // emitted bytes rather than estimated from the inputs.
    expect(bake.totals).toEqual({
      tileCount: 9,
      buildingCount: 34,
      roadLengthM: 6_094.544509822956,
      terrainTriangles: 5_760,
      roadTriangles: 4_488,
      buildingTriangles: 970,
      ring0Triangles: 9_234,
      ring1Triangles: 1_984,
      propCount: 40,
      geometryByteLength: 648_612,
      instanceByteLength: 0,
      manifestByteLength: 42_690,
      totalByteLength: 702_439,
      largestTileByteLength: 89_330,
      largestTileId: 'sf_m001_p006',
      fileCount: 29,
    });
  });

  it('adds up: the totals are the files', () => {
    const written = bake.files.reduce((sum, file) => sum + file.bytes.byteLength, 0);
    expect(bake.totals.totalByteLength).toBe(written);
    expect(bake.totals.fileCount).toBe(bake.files.length);

    const indexBytes = bake.files
      .filter((file) => !file.uri.startsWith('tiles/'))
      .reduce((sum, file) => sum + file.bytes.byteLength, 0);
    expect(
      bake.totals.geometryByteLength +
        bake.totals.instanceByteLength +
        bake.totals.manifestByteLength +
        indexBytes,
    ).toBe(written);

    expect(bake.totals.ring0Triangles + bake.totals.ring1Triangles).toBe(
      bake.totals.terrainTriangles + bake.totals.roadTriangles + bake.totals.buildingTriangles,
    );
    const largest = bake.tiles.reduce((a, b) =>
      b.stats.totalByteLength > a.stats.totalByteLength ? b : a,
    );
    expect(bake.totals.largestTileId).toBe(largest.tileId);
    expect(bake.totals.largestTileByteLength).toBe(largest.stats.totalByteLength);
  });

  it('bakes twice into identical bytes', () => {
    // The acceptance criterion, checked over every file in the bake rather than by diffing
    // two directories: same pinned input, same output, digest for digest.
    expect(digestsOf(bakeScene(scene))).toEqual(digestsOf(bake));
    // And from a freshly read scene, so nothing is memoised into the first result.
    expect(digestsOf(bakeScene(buildScene(FIXTURE)))).toEqual(digestsOf(bake));
  });

  it('reports no budget violation on the fixture area', () => {
    expect(bake.violations).toEqual([]);
  });

  it('writes the provenance next to the geometry, not in a wiki', () => {
    const bytes = bake.files.find((file) => file.uri === SOURCES_FILENAME)?.bytes;
    const document = JSON.parse(new TextDecoder().decode(bytes ?? new Uint8Array(0))) as {
      generator: string;
      area: string;
      bakeRevision: number;
      sources: { id: string; sha256: string; licence: string; retrievedAt: string }[];
    };
    expect(document.generator).toBe(BAKE_GENERATOR);
    expect(document.area).toBe('mission16th');
    expect(document.bakeRevision).toBe(scene.bakeRevision);
    expect(document.sources.map((source) => source.id).sort()).toEqual([
      'datasf-buildings',
      'datasf-neighborhoods',
      'datasf-street-trees',
      'osm-overpass',
      'usgs-3dep',
    ]);
    for (const source of document.sources) {
      expect(source.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(source.licence.length).toBeGreaterThan(0);
      expect(source.retrievedAt).toBe('2026-08-01T00:00:00.000Z');
    }
  });
});

describe('runBake', () => {
  const bakeDir = join(scratch, 'run', 'bake');
  const run = runBake({ ...FIXTURE, bakeDir });

  it('writes every planned byte to disk', () => {
    expect(run.bakeDir).toBe(bakeDir);
    expect(run.bytesWritten).toBe(run.bake.totals.totalByteLength);
    for (const file of run.bake.files) {
      const onDisk = new Uint8Array(readFileSync(join(bakeDir, ...file.uri.split('/'))));
      expect(sha256Hex(onDisk)).toBe(sha256Hex(file.bytes));
    }
    expect(existsSync(join(bakeDir, TILESET_FILENAME))).toBe(true);
  });

  it('loads without manual asset editing: the index resolves to real files', () => {
    // Walking the three tiers exactly as `TileSource` will, from the one hard-coded name.
    const tileset = JSON.parse(readFileSync(join(bakeDir, TILESET_FILENAME), 'utf8')) as unknown;
    expect(isTileSetManifest(tileset)).toBe(true);
    if (!isTileSetManifest(tileset)) return;
    for (const entry of tileset.tiles) {
      const manifestPath = join(bakeDir, ...entry.manifestUri.split('/'));
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
        lods: { geometry: { uri: string; byteLength: number; sha256: string } }[];
      };
      for (const lod of manifest.lods) {
        const bytes = new Uint8Array(readFileSync(join(bakeDir, ...lod.geometry.uri.split('/'))));
        expect(bytes.byteLength).toBe(lod.geometry.byteLength);
        expect(sha256Hex(bytes)).toBe(lod.geometry.sha256);
      }
    }
  });

  it('clears the previous bake instead of leaving orphans in it', () => {
    // A tile the AOI no longer covers would otherwise sit there validating fine, absent
    // from the index, and inflating every "output bytes" figure.
    const orphan = join(bakeDir, 'tiles', 'sf_p099_p099', 'lod0.glb');
    mkdirSync(join(bakeDir, 'tiles', 'sf_p099_p099'), { recursive: true });
    writeFileSync(orphan, 'stale');
    const second = runBake({ ...FIXTURE, bakeDir });
    expect(existsSync(orphan)).toBe(false);
    expect(second.bytesWritten).toBe(run.bytesWritten);
  });

  it('refuses to point its recursive delete at anything not called "bake"', () => {
    const wrong = join(scratch, 'src');
    mkdirSync(wrong, { recursive: true });
    writeFileSync(join(wrong, 'keep.txt'), 'precious');
    expect(() => runBake({ ...FIXTURE, bakeDir: wrong })).toThrow(UsageError);
    expect(() => runBake({ ...FIXTURE, bakeDir: wrong })).toThrow('must be named "bake"');
    expect(existsSync(join(wrong, 'keep.txt'))).toBe(true);
  });

  it('produces the same directory on a second run', () => {
    const other = join(scratch, 'again', 'bake');
    const second = runBake({ ...FIXTURE, bakeDir: other });
    for (const file of run.bake.files) {
      const a = readFileSync(join(bakeDir, ...file.uri.split('/')));
      const b = readFileSync(join(other, ...file.uri.split('/')));
      expect(sha256Hex(new Uint8Array(b))).toBe(sha256Hex(new Uint8Array(a)));
    }
    expect(second.bake.totals).toEqual(run.bake.totals);
  });
});
