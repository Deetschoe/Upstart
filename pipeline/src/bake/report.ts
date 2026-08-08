/**
 * The bake report.
 *
 * Two files, written to `pipeline/out/mission16th/` and deliberately *outside* `bake/`:
 * the bake directory is what gets uploaded to an object store, and a build report is not
 * something the runtime should be able to fetch. `report.json` is for diffing between
 * runs, `report.md` is for reading.
 *
 * Everything here is measured. Nothing in this module estimates a triangle count, guesses
 * at a byte size, or reports a budget as passing without comparing two numbers — with one
 * clearly labelled exception, the residency projection, which extrapolates this bake's
 * nine tiles to the 113 the streamer would hold in a full city. That extrapolation is
 * arithmetic over measured per-tile figures, and it says so where it appears.
 */

import {
  RESIDENT_TILES,
  SCENE_BUDGET,
  STATIC_CITY_TRIANGLE_SHARE,
  TILE_BYTE_BUDGET,
  TILE_DRAW_CALL_BUDGET,
  TILE_MATERIAL_BUDGET,
  TILE_TRIANGLE_BUDGET,
} from '../config/budgets.js';
import { AOI } from '../config/aoi.js';
import { OUT_DIR, writeFileEnsured } from '../core/paths.js';
import { encodeJson } from '../core/json.js';
import { formatBytes, formatCount } from '../core/log.js';
import { mean, roundTo } from '../core/num.js';
import { BAKE_GENERATOR } from './bake.js';
import type { BakeRun } from './bake.js';
import type { BudgetViolation } from './tile.js';
import type { HeightSource } from '../model/buildings.js';

export interface ReportRingRow {
  readonly ring: 0 | 1;
  readonly triangles: number;
  readonly drawCalls: number;
  readonly materials: number;
  readonly byteLength: number;
  readonly terrainTriangles: number;
  readonly roadTriangles: number;
  readonly buildingTriangles: number;
}

export interface ReportTileRow {
  readonly tileId: string;
  readonly neighborhood: string | null;
  readonly buildings: number;
  readonly ring1Buildings: number;
  readonly roadRuns: number;
  readonly roadLengthM: number;
  readonly props: number;
  readonly rings: readonly ReportRingRow[];
  readonly manifestByteLength: number;
  readonly totalByteLength: number;
}

export interface ReportBudgetRow {
  readonly subject: string;
  readonly measured: number;
  readonly limit: number;
  readonly unit: string;
  readonly passed: boolean;
}

export interface BakeReport {
  readonly generator: string;
  readonly area: string;
  readonly bakeRevision: number;
  readonly bakedAt: string;
  readonly sources: readonly {
    readonly id: string;
    readonly title: string;
    readonly datasetVersion: string;
    readonly retrievedAt: string;
    readonly licence: string;
    readonly byteLength: number;
    readonly sha256: string;
  }[];
  readonly scene: {
    readonly osmWays: number;
    readonly roadWays: number;
    readonly roadWaysUnclassified: number;
    readonly roadCentrelineLengthM: number;
    readonly buildingsAccepted: number;
    /** Everything whose height came from LiDAR, `height` or `building:levels`. */
    readonly buildingsWithSurveyedHeight: number;
    readonly heightSourceCounts: Readonly<Record<HeightSource, number>>;
    readonly demNodes: number;
    readonly demDespikedNodes: number;
    readonly demMinHeightM: number;
    readonly demMaxHeightM: number;
    readonly propPlacements: number;
  };
  readonly totals: {
    readonly tiles: number;
    readonly buildings: number;
    readonly roadLengthM: number;
    readonly terrainTriangles: number;
    readonly roadTriangles: number;
    readonly buildingTriangles: number;
    readonly ring0Triangles: number;
    readonly ring1Triangles: number;
    readonly props: number;
    readonly geometryBytes: number;
    readonly instanceBytes: number;
    readonly manifestBytes: number;
    readonly outputBytes: number;
  };
  readonly perTile: {
    readonly maxRing0Triangles: number;
    readonly maxRing1Triangles: number;
    readonly meanRing0Triangles: number;
    readonly meanRing1Triangles: number;
    readonly maxDrawCalls: number;
    readonly maxByteLength: number;
    readonly meanByteLength: number;
  };
  /** Extrapolation from measured per-tile figures to a full 1.5 km residency disc. */
  readonly residencyProjection: {
    readonly ring0Tiles: number;
    readonly ring1Tiles: number;
    readonly worstCaseTriangles: number;
    readonly meanCaseTriangles: number;
    readonly staticCityAllowance: number;
    readonly amortisedDrawCalls: number;
    readonly perTilePerModelDrawCalls: number;
  };
  readonly budgets: readonly ReportBudgetRow[];
  readonly violations: readonly BudgetViolation[];
  readonly tiles: readonly ReportTileRow[];
}

export function buildReport(run: BakeRun): BakeReport {
  const { bake, scene } = run;
  const ring0Triangles = bake.tiles.map((tile) => tile.stats.rings[0]?.triangleCount ?? 0);
  const ring1Triangles = bake.tiles.map((tile) => tile.stats.rings[1]?.triangleCount ?? 0);
  const tileBytes = bake.tiles.map((tile) => tile.stats.totalByteLength);
  const drawCalls = bake.tiles.flatMap((tile) =>
    tile.stats.rings.map((ring) => ring.drawCallEstimate),
  );
  const materials = bake.tiles.flatMap((tile) =>
    tile.stats.rings.map((ring) => ring.materialCount),
  );

  const maxRing0 = Math.max(0, ...ring0Triangles);
  const maxRing1 = Math.max(0, ...ring1Triangles);
  const maxDrawCalls = Math.max(0, ...drawCalls);
  const maxMaterials = Math.max(0, ...materials);
  const maxBytes = Math.max(0, ...tileBytes);

  const worstCaseTriangles = RESIDENT_TILES.ring0 * maxRing0 + RESIDENT_TILES.ring1 * maxRing1;
  const meanCaseTriangles = Math.round(
    RESIDENT_TILES.ring0 * mean(ring0Triangles) + RESIDENT_TILES.ring1 * mean(ring1Triangles),
  );
  // One `InstancedMesh` per model, scene-wide, is the amortised reading of the draw-call
  // cost. This bake ships two models; the number is read from the scene rather than
  // hard-coded so adding a third model moves the projection with it.
  const propModels = scene.props.countsByModel.size;

  const budgets: ReportBudgetRow[] = [
    {
      subject: 'worst tile, ring 0 triangles',
      measured: maxRing0,
      limit: TILE_TRIANGLE_BUDGET.ring0,
      unit: 'triangles',
      passed: maxRing0 <= TILE_TRIANGLE_BUDGET.ring0,
    },
    {
      subject: 'worst tile, ring 1 triangles',
      measured: maxRing1,
      limit: TILE_TRIANGLE_BUDGET.ring1,
      unit: 'triangles',
      passed: maxRing1 <= TILE_TRIANGLE_BUDGET.ring1,
    },
    {
      subject: 'worst tile, draw calls',
      measured: maxDrawCalls,
      limit: TILE_DRAW_CALL_BUDGET,
      unit: 'calls',
      passed: maxDrawCalls <= TILE_DRAW_CALL_BUDGET,
    },
    {
      subject: 'worst tile, materials',
      measured: maxMaterials,
      limit: TILE_MATERIAL_BUDGET,
      unit: 'materials',
      passed: maxMaterials <= TILE_MATERIAL_BUDGET,
    },
    {
      subject: 'worst tile, payload',
      measured: maxBytes,
      limit: TILE_BYTE_BUDGET,
      unit: 'bytes',
      passed: maxBytes <= TILE_BYTE_BUDGET,
    },
    {
      subject: 'projected resident triangles (worst case)',
      measured: worstCaseTriangles,
      limit: Math.round(SCENE_BUDGET.triangles * STATIC_CITY_TRIANGLE_SHARE),
      unit: 'triangles',
      passed: worstCaseTriangles <= Math.round(SCENE_BUDGET.triangles * STATIC_CITY_TRIANGLE_SHARE),
    },
    {
      subject: 'projected resident draw calls (amortised instancing)',
      measured: RESIDENT_TILES.ring0 * 2 + RESIDENT_TILES.ring1 * 1 + propModels,
      limit: SCENE_BUDGET.drawCalls,
      unit: 'calls',
      passed:
        RESIDENT_TILES.ring0 * 2 + RESIDENT_TILES.ring1 + propModels <= SCENE_BUDGET.drawCalls,
    },
    {
      subject: 'projected resident draw calls (per-tile instancing)',
      measured: RESIDENT_TILES.ring0 * (2 + propModels) + RESIDENT_TILES.ring1,
      limit: SCENE_BUDGET.drawCalls,
      unit: 'calls',
      passed:
        RESIDENT_TILES.ring0 * (2 + propModels) + RESIDENT_TILES.ring1 <= SCENE_BUDGET.drawCalls,
    },
  ];

  return {
    generator: BAKE_GENERATOR,
    area: AOI.name,
    bakeRevision: scene.bakeRevision,
    bakedAt: scene.bakedAt,
    sources: scene.lock.sources.map((source) => ({
      id: source.id,
      title: source.title,
      datasetVersion: source.datasetVersion,
      retrievedAt: source.retrievedAt,
      licence: source.licence,
      byteLength: source.byteLength,
      sha256: source.sha256,
    })),
    scene: {
      osmWays: scene.stats.osmWays,
      roadWays: scene.stats.roadCount,
      roadWaysUnclassified: scene.stats.roadsUnclassified,
      roadCentrelineLengthM: roundTo(scene.stats.roadCentrelineLengthM, 1),
      buildingsAccepted: scene.buildings.buildings.length,
      buildingsWithSurveyedHeight:
        scene.buildings.buildings.length - scene.buildings.heightSourceCounts['default-storeys'],
      heightSourceCounts: scene.buildings.heightSourceCounts,
      demNodes: scene.stats.demNodeCount,
      demDespikedNodes: scene.stats.demDespikedNodeCount,
      demMinHeightM: roundTo(scene.stats.demMinHeightM, 2),
      demMaxHeightM: roundTo(scene.stats.demMaxHeightM, 2),
      propPlacements: scene.props.placements.length,
    },
    totals: {
      tiles: bake.totals.tileCount,
      buildings: bake.totals.buildingCount,
      roadLengthM: roundTo(bake.totals.roadLengthM, 1),
      terrainTriangles: bake.totals.terrainTriangles,
      roadTriangles: bake.totals.roadTriangles,
      buildingTriangles: bake.totals.buildingTriangles,
      ring0Triangles: bake.totals.ring0Triangles,
      ring1Triangles: bake.totals.ring1Triangles,
      props: bake.totals.propCount,
      geometryBytes: bake.totals.geometryByteLength,
      instanceBytes: bake.totals.instanceByteLength,
      manifestBytes: bake.totals.manifestByteLength,
      outputBytes: bake.totals.totalByteLength,
    },
    perTile: {
      maxRing0Triangles: maxRing0,
      maxRing1Triangles: maxRing1,
      meanRing0Triangles: Math.round(mean(ring0Triangles)),
      meanRing1Triangles: Math.round(mean(ring1Triangles)),
      maxDrawCalls,
      maxByteLength: maxBytes,
      meanByteLength: Math.round(mean(tileBytes)),
    },
    residencyProjection: {
      ring0Tiles: RESIDENT_TILES.ring0,
      ring1Tiles: RESIDENT_TILES.ring1,
      worstCaseTriangles,
      meanCaseTriangles,
      staticCityAllowance: Math.round(SCENE_BUDGET.triangles * STATIC_CITY_TRIANGLE_SHARE),
      amortisedDrawCalls: RESIDENT_TILES.ring0 * 2 + RESIDENT_TILES.ring1 + propModels,
      perTilePerModelDrawCalls: RESIDENT_TILES.ring0 * (2 + propModels) + RESIDENT_TILES.ring1,
    },
    budgets,
    violations: bake.violations,
    tiles: bake.tiles.map((tile) => ({
      tileId: tile.stats.tileId,
      neighborhood: tile.stats.neighborhood,
      buildings: tile.stats.buildingCount,
      ring1Buildings: tile.stats.ring1BuildingCount,
      roadRuns: tile.stats.roadRunCount,
      roadLengthM: roundTo(tile.stats.roadLengthM, 1),
      props: tile.stats.propCount,
      rings: tile.stats.rings.map((ring) => ({
        ring: ring.ring,
        triangles: ring.triangleCount,
        drawCalls: ring.drawCallEstimate,
        materials: ring.materialCount,
        byteLength: ring.byteLength,
        terrainTriangles: ring.terrainTriangles,
        roadTriangles: ring.roadTriangles,
        buildingTriangles: ring.buildingTriangles,
      })),
      manifestByteLength: tile.stats.manifestByteLength,
      totalByteLength: tile.stats.totalByteLength,
    })),
  };
}

function pad(value: string, width: number): string {
  return value.length >= width ? value : ' '.repeat(width - value.length) + value;
}

export function renderReportMarkdown(report: BakeReport): string {
  const lines: string[] = [];
  const push = (line = ''): void => {
    lines.push(line);
  };

  push(`# Bake report — ${report.area}`);
  push();
  push(`- Generator: \`${report.generator}\``);
  push(`- Bake revision: \`${String(report.bakeRevision)}\` (derived from the pinned digests)`);
  push(`- Source date: \`${report.bakedAt}\` (newest source retrieval, not a clock reading)`);
  push(
    `- Output: ${formatBytes(report.totals.outputBytes)} across ${String(report.totals.tiles)} tiles`,
  );
  push();

  push('## Sources');
  push();
  push('| Source | Version | Retrieved | Licence | Bytes | SHA-256 (first 16) |');
  push('| --- | --- | --- | --- | ---: | --- |');
  for (const source of report.sources) {
    push(
      `| ${source.title} | ${source.datasetVersion} | ${source.retrievedAt.slice(0, 10)} | ` +
        `${source.licence} | ${formatCount(source.byteLength)} | \`${source.sha256.slice(0, 16)}\` |`,
    );
  }
  push();

  push('## Scene');
  push();
  push(`- OSM ways read: ${formatCount(report.scene.osmWays)}`);
  push(
    `- Roads classified: ${formatCount(report.scene.roadWays)} ` +
      `(${formatCount(report.scene.roadWaysUnclassified)} highway ways dropped as unrendered classes)`,
  );
  push(
    `- Road centreline before tiling: ${formatCount(Math.round(report.scene.roadCentrelineLengthM))} m`,
  );
  push(
    `- Buildings accepted: ${formatCount(report.scene.buildingsAccepted)}, of which ` +
      `${formatCount(report.scene.buildingsWithSurveyedHeight)} carry a surveyed height`,
  );
  push(
    `  - height source: ${Object.entries(report.scene.heightSourceCounts)
      .map(([source, count]) => `${source} ${formatCount(count)}`)
      .join(', ')}`,
  );
  push(
    `- DEM: ${formatCount(report.scene.demNodes)} lattice nodes, ` +
      `${String(report.scene.demMinHeightM)}–${String(report.scene.demMaxHeightM)} m` +
      `, ${formatCount(report.scene.demDespikedNodes)} despiked as holes`,
  );
  push(`- Prop placements: ${formatCount(report.scene.propPlacements)}`);
  push();

  push('## Per tile');
  push();
  push(
    '| Tile | Neighbourhood | Bldg | Road m | Props | LOD0 tris | LOD1 tris | LOD0 calls | Bytes |',
  );
  push('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const tile of report.tiles) {
    const ring0 = tile.rings.find((ring) => ring.ring === 0);
    const ring1 = tile.rings.find((ring) => ring.ring === 1);
    push(
      `| \`${tile.tileId}\` | ${tile.neighborhood ?? '—'} | ${formatCount(tile.buildings)} | ` +
        `${formatCount(Math.round(tile.roadLengthM))} | ${formatCount(tile.props)} | ` +
        `${formatCount(ring0?.triangles ?? 0)} | ${formatCount(ring1?.triangles ?? 0)} | ` +
        `${String(ring0?.drawCalls ?? 0)} | ${formatBytes(tile.totalByteLength)} |`,
    );
  }
  push();
  push(
    `Totals: ${formatCount(report.totals.terrainTriangles)} terrain, ` +
      `${formatCount(report.totals.roadTriangles)} road and ` +
      `${formatCount(report.totals.buildingTriangles)} building triangles across both rings; ` +
      `${formatBytes(report.totals.geometryBytes)} of geometry, ` +
      `${formatBytes(report.totals.instanceBytes)} of instance buffers, ` +
      `${formatBytes(report.totals.manifestBytes)} of manifests.`,
  );
  push();

  push('## Budgets');
  push();
  push('| Check | Measured | Limit | Result |');
  push('| --- | ---: | ---: | --- |');
  for (const row of report.budgets) {
    push(
      `| ${row.subject} | ${formatCount(row.measured)} ${row.unit} | ` +
        `${formatCount(row.limit)} | ${row.passed ? 'pass' : '**FAIL**'} |`,
    );
  }
  push();
  push(
    `The two residency rows extrapolate this bake's measured per-tile figures to a full ` +
      `1.5 km streaming disc: ${String(report.residencyProjection.ring0Tiles)} tiles at ring 0 ` +
      `and ${String(report.residencyProjection.ring1Tiles)} at ring 1. This bake contains ` +
      `${String(report.totals.tiles)} tiles, so those two rows are arithmetic over measured ` +
      'numbers, not measurements.',
  );
  push();
  if (report.violations.length === 0) {
    push('No tile exceeded a budget.');
  } else {
    push(`### ${String(report.violations.length)} violations`);
    push();
    for (const violation of report.violations) {
      push(
        `- \`${violation.tileId}\`: ${violation.subject} — ` +
          `${formatCount(violation.measured)} ${violation.unit} against a limit of ` +
          `${formatCount(violation.limit)}`,
      );
    }
  }
  push();

  // Where the triangles actually are, per ring. The aggregate split is not enough to act
  // on: ring 0 and ring 1 have different budgets and different content rules, so "roads are
  // 28 % of the bake" does not tell you whether cutting kerbs at ring 0 would help.
  push('## Triangle split, per ring, mean per tile');
  push();
  push('| Ring | Terrain | Roads | Buildings | Total | Bytes |');
  push('| --- | ---: | ---: | ---: | ---: | ---: |');
  for (const ring of [0, 1] as const) {
    const rows = report.tiles
      .map((tile) => tile.rings.find((candidate) => candidate.ring === ring))
      .filter((row): row is ReportRingRow => row !== undefined);
    if (rows.length === 0) continue;
    const per = (pick: (row: ReportRingRow) => number): number => Math.round(mean(rows.map(pick)));
    push(
      `| ${String(ring)} | ${formatCount(per((row) => row.terrainTriangles))} ` +
        `| ${formatCount(per((row) => row.roadTriangles))} ` +
        `| ${formatCount(per((row) => row.buildingTriangles))} ` +
        `| ${formatCount(per((row) => row.triangles))} ` +
        `| ${formatBytes(per((row) => row.byteLength))} |`,
    );
  }
  push();

  const splitTotal =
    report.totals.terrainTriangles + report.totals.roadTriangles + report.totals.buildingTriangles;
  const split: [string, number][] = [
    ['terrain', report.totals.terrainTriangles],
    ['roads', report.totals.roadTriangles],
    ['buildings', report.totals.buildingTriangles],
  ];
  push('Across the whole bake, both rings together:');
  push();
  for (const [label, value] of split) {
    const share = splitTotal === 0 ? 0 : (value / splitTotal) * 100;
    push(`- ${`${label}:`.padEnd(11)}${pad(formatCount(value), 8)}  (${share.toFixed(1)} %)`);
  }
  push();

  return `${lines.join('\n')}\n`;
}

export interface WrittenReport {
  readonly report: BakeReport;
  readonly jsonPath: string;
  readonly markdownPath: string;
  readonly byteLength: number;
}

/**
 * Writes both report files.
 *
 * They live beside `bake/`, not inside it: the bake directory is uploaded verbatim and a
 * build report is not something a game client should be able to GET.
 */
export function writeReport(run: BakeRun, outDir: string = OUT_DIR): WrittenReport {
  const report = buildReport(run);
  const jsonPath = `${outDir}/report.json`;
  const markdownPath = `${outDir}/report.md`;
  const jsonBytes = encodeJson(report);
  const markdownBytes = new TextEncoder().encode(renderReportMarkdown(report));
  const written =
    writeFileEnsured(jsonPath, jsonBytes) + writeFileEnsured(markdownPath, markdownBytes);
  return { report, jsonPath, markdownPath, byteLength: written };
}
