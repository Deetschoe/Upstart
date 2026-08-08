import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { AOI, isInsideAoi } from '../config/aoi.js';
import { SourceIntegrityError } from '../core/errors.js';
import { FIXTURE_CACHE_DIR, FIXTURE_LOCK_PATH } from '../test-support/fixtures.js';
import { bakeRevisionOf, bakeTimestampOf, readSourceLock } from '../sources/lock.js';
import { compareRoadDrawOrder } from './roads.js';
import { buildScene } from './scene.js';
import type { Scene } from './scene.js';

const FIXTURE = { cacheDir: FIXTURE_CACHE_DIR, lockPath: FIXTURE_LOCK_PATH } as const;
const scene: Scene = buildScene(FIXTURE);

const scratch = mkdtempSync(join(tmpdir(), 'grandfun-scene-'));
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

/** Writes a doctored copy of the fixture lock and returns its path. */
function lockWith(name: string, patch: Readonly<Record<string, unknown>>): string {
  const original = JSON.parse(readFileSync(FIXTURE_LOCK_PATH, 'utf8')) as Record<string, unknown>;
  const path = join(scratch, name);
  writeFileSync(path, JSON.stringify({ ...original, ...patch }));
  return path;
}

describe('buildScene', () => {
  it('builds the whole area of interest from committed bytes, with the network off', () => {
    // Every number here was measured from `pipeline/fixtures/`, which is what makes this a
    // regression test rather than a restatement of the code. The fixture is synthetic: a
    // grid of eight streets, one path, thirty-odd footprints and forty-one tree rows.
    expect(scene.stats).toEqual({
      osmWays: 18,
      osmWaysWithoutGeometry: 0,
      osmNodes: 2,
      roadsUnclassified: 2,
      roadsDegenerate: 0,
      roadCount: 9,
      roadCentrelineLengthM: 6_094.547118267309,
      roadRing1Count: 8,
      treeRows: 41,
      demNodeCount: 33_489,
      demDespikedNodeCount: 0,
      demMinHeightM: 13.472784996032715,
      demMaxHeightM: 29.174596786499023,
    });
  });

  it('reads each source exactly once into the four populations the tiler needs', () => {
    expect(scene.buildings.buildings).toHaveLength(34);
    expect(scene.props.placements).toHaveLength(40);
    expect(scene.roads).toHaveLength(9);
    expect(scene.neighborhoods.names).toEqual(['Testville']);
    expect(scene.heightfield.nodeCount).toBe(33_489);
  });

  it('reports how the buildings were identified and sized', () => {
    // These counters are the evidence for "stable ids from source feature ids" and
    // "authoritative height data", so the bake report quotes them verbatim.
    expect({
      osmMatched: scene.buildings.osmMatched,
      osmOnly: scene.buildings.osmOnly,
      multiPart: scene.buildings.multiPart,
      rejectedTiny: scene.buildings.rejectedTiny,
      rejectedDegenerate: scene.buildings.rejectedDegenerate,
      rejectedUnnameable: scene.buildings.rejectedUnnameable,
      skippedNullGeometry: scene.buildings.skippedNullGeometry,
      droppedHoles: scene.buildings.droppedHoles,
    }).toEqual({
      osmMatched: 6,
      osmOnly: 1,
      multiPart: 1,
      rejectedTiny: 0,
      rejectedDegenerate: 0,
      rejectedUnnameable: 1,
      skippedNullGeometry: 1,
      droppedHoles: 0,
    });
    expect(scene.buildings.heightSourceCounts).toEqual({
      'datasf-lidar': 33,
      'osm-height': 0,
      'osm-levels': 1,
      'default-storeys': 0,
    });
  });

  it('gives every building and prop a stable id and a tile inside the block', () => {
    const ids = scene.buildings.buildings.map((building) => building.featureId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^(osm:way\/[1-9]\d*|datasf:building\/.+)$/);

    const tiles = new Set(AOI.tiles.map((tile) => `sf_${tile.x}_${tile.z}`));
    expect(tiles.size).toBe(9);
    for (const building of scene.buildings.buildings) {
      expect(isInsideAoi(building.centroid.x, building.centroid.z)).toBe(true);
    }
    for (const placement of scene.props.placements) {
      expect(isInsideAoi(placement.x, placement.z)).toBe(true);
    }
  });

  it('hands the roads over in draw order, widest first', () => {
    // The tiler ribbons them in this order and the later triangle wins the depth fight, so
    // the ordering is load-bearing rather than cosmetic.
    for (let index = 0; index + 1 < scene.roads.length; index += 1) {
      const a = scene.roads[index];
      const b = scene.roads[index + 1];
      if (a === undefined || b === undefined) continue;
      expect(compareRoadDrawOrder(a, b)).toBeLessThanOrEqual(0);
    }
    for (const road of scene.roads) {
      expect(road.centreline.length).toBeGreaterThanOrEqual(2);
      expect(road.lengthM).toBeGreaterThan(0);
    }
    const total = scene.roads.reduce((sum, road) => sum + road.lengthM, 0);
    expect(total).toBeCloseTo(scene.stats.roadCentrelineLengthM, 6);
  });

  it('keeps the paths out of the distant ring', () => {
    // Ring 1 has a quarter of ring 0's triangle budget; a 2.2 m footway is invisible at that
    // distance and would spend it on nothing.
    const ring1 = scene.roads.filter((road) => road.inRing1);
    expect(ring1).toHaveLength(8);
    for (const road of scene.roads) {
      expect(road.inRing1).toBe(road.kind.roadClass !== 'path');
    }
  });

  it('dates and numbers the bake from the lock, never from the clock', () => {
    // `bakedAt` and `bakeRevision` go into every manifest. Reading either from `Date.now()`
    // would make a re-bake of unchanged data produce different bytes.
    const lock = readSourceLock(FIXTURE_LOCK_PATH);
    expect(scene.bakedAt).toBe(bakeTimestampOf(lock));
    expect(scene.bakedAt).toBe('2026-08-01T00:00:00.000Z');
    expect(scene.bakeRevision).toBe(bakeRevisionOf(lock));
  });

  it('carries one provenance record per pinned source, in a fixed order', () => {
    // Provenance for every input is an acceptance criterion, and the array is copied into
    // nine manifests, so its order has to be a property of the pipeline.
    expect(scene.provenance).toHaveLength(scene.lock.sources.length);
    expect(scene.provenance.map((record) => record.title)).toEqual(
      [...scene.provenance.map((record) => record.title)].sort(),
    );
    for (const record of scene.provenance) {
      expect(record.licence.length).toBeGreaterThan(0);
      expect(record.rightsDeclared).toBe(true);
      expect(record.submittedAt).toBe('2026-08-01T00:00:00.000Z');
      expect(record.sourceUrl).toMatch(/^https:\/\//);
    }
    // The one non-public-domain input has to keep its attribution all the way through.
    const osm = scene.provenance.find((record) => record.licence === 'ODbL-1.0');
    expect(osm?.attribution).toBe('© OpenStreetMap contributors');
  });

  it('produces the same scene twice', () => {
    const again = buildScene(FIXTURE);
    expect(again.stats).toEqual(scene.stats);
    expect(again.bakeRevision).toBe(scene.bakeRevision);
    expect(again.buildings.buildings).toEqual(scene.buildings.buildings);
    expect(again.props.placements).toEqual(scene.props.placements);
    expect(again.roads).toEqual(scene.roads);
    expect(again.provenance).toEqual(scene.provenance);
  });
});

describe('the lock-against-AOI guard', () => {
  it('refuses a lock fetched for another area', () => {
    // The cache is keyed by file name, so a lock from a different area verifies perfectly
    // and bakes the wrong city.
    const path = lockWith('other-area.json', { area: 'sunset' });
    expect(() => buildScene({ ...FIXTURE, lockPath: path })).toThrow(SourceIntegrityError);
    expect(() => buildScene({ ...FIXTURE, lockPath: path })).toThrow(
      `sources.lock.json was fetched for area "sunset" but the pipeline is baking ` +
        `"${AOI.name}". Re-run \`pnpm bake:fetch --relock\`.`,
    );
  });

  it('refuses a lock whose fetch box no longer reaches the tile block', () => {
    // Widening `AOI_TILE_RADIUS` without re-fetching would otherwise show up as a column of
    // empty tiles at the east edge, which is a miserable thing to debug.
    const path = lockWith('narrow.json', {
      fetchFootprint: { ...AOI.fetchFootprint, maxX: AOI.fetchFootprint.maxX - 250 },
    });
    expect(() => buildScene({ ...FIXTURE, lockPath: path })).toThrow(
      'largest edge difference 250.0 m',
    );
    expect(() => buildScene({ ...FIXTURE, lockPath: path })).toThrow('pnpm bake:fetch --relock');
  });

  it('tolerates sub-metre drift, which is rounding rather than a different area', () => {
    const path = lockWith('rounded.json', {
      fetchFootprint: { ...AOI.fetchFootprint, maxX: AOI.fetchFootprint.maxX + 0.25 },
    });
    expect(() => buildScene({ ...FIXTURE, lockPath: path })).not.toThrow();
  });

  it('fails before reading a single source byte', () => {
    // The guard runs on the lock alone, so pointing it at an empty cache still produces the
    // area message rather than a missing-file one.
    const path = lockWith('early.json', { area: 'sunset' });
    expect(() => buildScene({ cacheDir: join(scratch, 'nothing-here'), lockPath: path })).toThrow(
      'was fetched for area "sunset"',
    );
  });
});
