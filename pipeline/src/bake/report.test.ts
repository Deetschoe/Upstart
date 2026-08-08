import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { AOI } from '../config/aoi.js';
import {
  RESIDENT_TILES,
  SCENE_BUDGET,
  STATIC_CITY_TRIANGLE_SHARE,
  TILE_BYTE_BUDGET,
  TILE_DRAW_CALL_BUDGET,
  TILE_MATERIAL_BUDGET,
  TILE_TRIANGLE_BUDGET,
} from '../config/budgets.js';
import { buildScene } from '../model/scene.js';
import { FIXTURE_CACHE_DIR, FIXTURE_LOCK_PATH } from '../test-support/fixtures.js';
import { BAKE_GENERATOR, bakeScene } from './bake.js';
import { buildReport, renderReportMarkdown, writeReport } from './report.js';
import type { BakeRun } from './bake.js';

const scene = buildScene({ cacheDir: FIXTURE_CACHE_DIR, lockPath: FIXTURE_LOCK_PATH });
const bake = bakeScene(scene);
const run: BakeRun = { scene, bake, bakeDir: '/nowhere/bake', bytesWritten: 0 };
const report = buildReport(run);
const markdown = renderReportMarkdown(report);

const scratch = mkdtempSync(join(tmpdir(), 'grandfun-report-'));
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

describe('buildReport', () => {
  it('stamps the bake it describes', () => {
    expect(report.generator).toBe(BAKE_GENERATOR);
    expect(report.area).toBe(AOI.name);
    expect(report.bakeRevision).toBe(scene.bakeRevision);
    expect(report.bakedAt).toBe('2026-08-01T00:00:00.000Z');
  });

  it('names the source version and date behind every input', () => {
    // "source version/date" is a required line of the report, and the acceptance criterion
    // is provenance for *every* input — so the row count is checked against the lock, not
    // against a number typed here.
    expect(report.sources).toHaveLength(scene.lock.sources.length);
    expect(report.sources.map((source) => source.id)).toEqual([
      'osm-overpass',
      'datasf-buildings',
      'datasf-neighborhoods',
      'datasf-street-trees',
      'usgs-3dep',
    ]);
    for (const source of report.sources) {
      expect(source.datasetVersion.length).toBeGreaterThan(0);
      expect(source.retrievedAt).toBe('2026-08-01T00:00:00.000Z');
      expect(source.byteLength).toBeGreaterThan(0);
      expect(source.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('reports what came out of the source data', () => {
    expect(report.scene).toEqual({
      osmWays: 18,
      roadWays: 9,
      roadWaysUnclassified: 2,
      roadCentrelineLengthM: 6_094.5,
      buildingsAccepted: 34,
      buildingsWithSurveyedHeight: 34,
      heightSourceCounts: {
        'datasf-lidar': 33,
        'osm-height': 0,
        'osm-levels': 1,
        'default-storeys': 0,
      },
      demNodes: 33_489,
      demDespikedNodes: 0,
      demMinHeightM: 13.47,
      demMaxHeightM: 29.17,
      propPlacements: 40,
    });
    // A "surveyed height" is one that came from somewhere, and the report has to be able to
    // show its working rather than assert the total.
    const surveyed =
      report.scene.buildingsAccepted - report.scene.heightSourceCounts['default-storeys'];
    expect(report.scene.buildingsWithSurveyedHeight).toBe(surveyed);
  });

  it('reports every figure the brief asked for, measured', () => {
    // Building count, road length, terrain triangles, building triangles, output bytes —
    // the five the brief names — plus the split the tuning decisions were made from.
    expect(report.totals).toEqual({
      tiles: 9,
      buildings: 34,
      roadLengthM: 6_094.5,
      terrainTriangles: 5_760,
      roadTriangles: 4_488,
      buildingTriangles: 970,
      ring0Triangles: 9_234,
      ring1Triangles: 1_984,
      props: 40,
      geometryBytes: 648_612,
      instanceBytes: 0,
      manifestBytes: 42_690,
      outputBytes: 702_439,
    });
    expect(report.totals.outputBytes).toBe(
      bake.files.reduce((sum, file) => sum + file.bytes.byteLength, 0),
    );
  });

  it('summarises the tiles by their worst case, not their average alone', () => {
    // A mean hides the one tile that will stall the streamer, so both are reported and the
    // budget rows below are checked against the maximum.
    expect(report.perTile).toEqual({
      maxRing0Triangles: 1_246,
      maxRing1Triangles: 248,
      meanRing0Triangles: 1_026,
      meanRing1Triangles: 220,
      maxDrawCalls: 2,
      maxByteLength: 89_330,
      meanByteLength: 76_811,
    });
    const worst = Math.max(...bake.tiles.map((tile) => tile.stats.rings[0]?.triangleCount ?? 0));
    expect(report.perTile.maxRing0Triangles).toBe(worst);
    expect(report.perTile.maxByteLength).toBe(bake.totals.largestTileByteLength);
  });

  it('extrapolates residency from the measured tiles, and labels it as arithmetic', () => {
    // This AOI is nine tiles; the streamer holds 113. The projection is the only number in
    // the report that is not a measurement, so it is derived in one place and the markdown
    // says so in as many words.
    expect(report.residencyProjection).toEqual({
      ring0Tiles: 28,
      ring1Tiles: 85,
      worstCaseTriangles: 55_968,
      meanCaseTriangles: 47_466,
      staticCityAllowance: 280_000,
      amortisedDrawCalls: 143,
      perTilePerModelDrawCalls: 197,
    });
    expect(report.residencyProjection.worstCaseTriangles).toBe(
      RESIDENT_TILES.ring0 * report.perTile.maxRing0Triangles +
        RESIDENT_TILES.ring1 * report.perTile.maxRing1Triangles,
    );
    expect(report.residencyProjection.staticCityAllowance).toBe(
      Math.round(SCENE_BUDGET.triangles * STATIC_CITY_TRIANGLE_SHARE),
    );
    expect(markdown).toContain('arithmetic over measured');
  });

  it('checks each budget by comparing two numbers', () => {
    expect(report.budgets.map((row) => [row.subject, row.measured, row.limit, row.passed])).toEqual(
      [
        ['worst tile, ring 0 triangles', 1_246, TILE_TRIANGLE_BUDGET.ring0, true],
        ['worst tile, ring 1 triangles', 248, TILE_TRIANGLE_BUDGET.ring1, true],
        ['worst tile, draw calls', 2, TILE_DRAW_CALL_BUDGET, true],
        ['worst tile, materials', 1, TILE_MATERIAL_BUDGET, true],
        ['worst tile, payload', 89_330, TILE_BYTE_BUDGET, true],
        ['projected resident triangles (worst case)', 55_968, 280_000, true],
        ['projected resident draw calls (amortised instancing)', 143, SCENE_BUDGET.drawCalls, true],
        ['projected resident draw calls (per-tile instancing)', 197, SCENE_BUDGET.drawCalls, false],
      ],
    );
    for (const row of report.budgets) {
      expect(row.passed).toBe(row.measured <= row.limit);
      expect(row.unit.length).toBeGreaterThan(0);
    }
  });

  it('does not let a passing per-tile bake hide a failing scene projection', () => {
    // `violations` are per-tile overruns; the budget table also holds two scene-wide
    // projections the pipeline cannot enforce a tile at a time. This bake has none of the
    // former and one of the latter, and the report has to show both truthfully.
    expect(report.violations).toEqual([]);
    expect(report.budgets.filter((row) => !row.passed)).toHaveLength(1);
    expect(markdown).toContain('No tile exceeded a budget.');
    expect(markdown).toContain('| 197 calls | 150 | **FAIL** |');
  });

  it('lists every tile with its own measured numbers', () => {
    expect(report.tiles).toHaveLength(9);
    expect(report.tiles[0]).toEqual({
      tileId: 'sf_m002_p005',
      neighborhood: 'Testville',
      buildings: 6,
      ring1Buildings: 6,
      roadRuns: 3,
      roadLengthM: 706.3,
      props: 3,
      rings: [
        {
          ring: 0,
          triangles: 996,
          drawCalls: 2,
          materials: 1,
          byteLength: 58_724,
          terrainTriangles: 512,
          roadTriangles: 376,
          buildingTriangles: 108,
        },
        {
          ring: 1,
          triangles: 228,
          drawCalls: 1,
          materials: 1,
          byteLength: 13_480,
          terrainTriangles: 128,
          roadTriangles: 40,
          buildingTriangles: 60,
        },
      ],
      manifestByteLength: 4_566,
      totalByteLength: 76_770,
    });

    let terrain = 0;
    let road = 0;
    let building = 0;
    for (const tile of report.tiles) {
      expect(tile.rings.map((ring) => ring.ring)).toEqual([0, 1]);
      for (const ring of tile.rings) {
        expect(ring.terrainTriangles + ring.roadTriangles + ring.buildingTriangles).toBe(
          ring.triangles,
        );
        terrain += ring.terrainTriangles;
        road += ring.roadTriangles;
        building += ring.buildingTriangles;
      }
      expect(tile.ring1Buildings).toBeLessThanOrEqual(tile.buildings);
    }
    // The per-tile table and the totals line are the same measurement twice over.
    expect([terrain, road, building]).toEqual([
      report.totals.terrainTriangles,
      report.totals.roadTriangles,
      report.totals.buildingTriangles,
    ]);
  });
});

describe('renderReportMarkdown', () => {
  it('renders every section a reader needs, with nothing missing', () => {
    for (const heading of [
      '# Bake report — mission16th',
      '## Sources',
      '## Scene',
      '## Per tile',
      '## Budgets',
      '## Triangle split, per ring, mean per tile',
    ]) {
      expect(markdown).toContain(heading);
    }
    for (const tile of report.tiles) expect(markdown).toContain(`\`${tile.tileId}\``);
    for (const source of report.sources) expect(markdown).toContain(source.title);
    expect(markdown.endsWith('\n')).toBe(true);
  });

  it('never prints a hole where a number should be', () => {
    // Every figure comes from an optional-chained lookup somewhere, and `undefined` in a
    // markdown table is the failure mode that survives review.
    expect(markdown).not.toMatch(/undefined|NaN|Infinity|\[object/);
  });

  it('accounts for 100 % of the triangles in the split', () => {
    const shares = [...markdown.matchAll(/\((\d+\.\d) %\)/g)].map((match) =>
      Number.parseFloat(match[1] ?? '0'),
    );
    expect(shares).toHaveLength(3);
    // Three shares each rounded to one decimal, so the sum lands within 0.15 of 100 — but
    // it does have to land there. A category silently missing from the split would not.
    expect(Math.abs(shares.reduce((sum, share) => sum + share, 0) - 100)).toBeLessThanOrEqual(0.15);
  });

  it('renders the same text for the same bake', () => {
    expect(renderReportMarkdown(buildReport(run))).toBe(markdown);
  });
});

describe('writeReport', () => {
  it('writes both files beside the bake, never inside it', () => {
    // The bake directory is uploaded verbatim to an object store. A build report that lands
    // in it becomes a public URL describing the build.
    const outDir = join(scratch, 'mission16th');
    const written = writeReport(run, outDir);
    expect(written.jsonPath).toBe(join(outDir, 'report.json'));
    expect(written.markdownPath).toBe(join(outDir, 'report.md'));
    expect(written.jsonPath).not.toContain('/bake/');
    expect(written.markdownPath).not.toContain('/bake/');

    const json = readFileSync(written.jsonPath);
    const md = readFileSync(written.markdownPath);
    expect(written.byteLength).toBe(json.byteLength + md.byteLength);
    expect(md.toString('utf8')).toBe(markdown);
    expect(JSON.parse(json.toString('utf8'))).toEqual(JSON.parse(JSON.stringify(report)));
  });

  it('overwrites cleanly, so a second run leaves no stale figures', () => {
    const outDir = join(scratch, 'twice');
    const first = writeReport(run, outDir);
    const firstBytes = readFileSync(first.jsonPath);
    const second = writeReport(run, outDir);
    expect(readFileSync(second.jsonPath).equals(firstBytes)).toBe(true);
    expect(second.byteLength).toBe(first.byteLength);
  });
});
