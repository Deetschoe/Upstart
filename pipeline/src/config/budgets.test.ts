import { TILE_SIZE_M } from '@grandfun/shared';
import { describe, expect, it } from 'vitest';
import {
  BUILDING_HEIGHT,
  FOOTPRINT_SIMPLIFY,
  RESIDENT_TILES,
  RING1,
  ROAD_SIMPLIFY_TOLERANCE_M,
  SCENE_BUDGET,
  STATIC_CITY_TRIANGLE_SHARE,
  TERRAIN_CELLS,
  TILE_BYTE_BUDGET,
  TILE_DRAW_CALL_BUDGET,
  TILE_MATERIAL_BUDGET,
  TILE_TRIANGLE_BUDGET,
} from './budgets.js';

/**
 * Ring radii, from `RING_RADII_M` in the engine.
 *
 * Copied rather than imported: `pipeline/` may read `packages/engine` but must never depend
 * on it. If the engine moves a ring, this test is where the copy stops matching the bake.
 */
const RING_RADII_M = [750, 1_500] as const;

describe('the resident set', () => {
  it('is derived from the ring radii and the tile size, not guessed', () => {
    const tilesWithin = (radiusM: number): number =>
      Math.floor((Math.PI * radiusM * radiusM) / (TILE_SIZE_M * TILE_SIZE_M));
    const ring0 = tilesWithin(RING_RADII_M[0]);
    const ring1 = tilesWithin(RING_RADII_M[1]) - ring0;
    expect(ring0).toBe(28);
    expect(ring1).toBe(85);
    expect(RESIDENT_TILES).toEqual({ ring0, ring1 });
  });

  it('is the number the whole per-tile budget hangs off', () => {
    // Every limit below is a scene-wide ENGINE.md figure divided by these two counts. Change
    // either and the tile budgets are wrong, silently, in the direction of "still passes".
    expect(RESIDENT_TILES.ring0 + RESIDENT_TILES.ring1).toBe(113);
  });
});

describe('the triangle budget', () => {
  it('fits the resident set inside the static-city share', () => {
    // 0.80 × 350,000 = 280,000 for terrain, roads and buildings; the rest is for everything
    // that moves. This is the arithmetic the module's header claims, checked rather than
    // trusted.
    const allowance = Math.round(SCENE_BUDGET.triangles * STATIC_CITY_TRIANGLE_SHARE);
    const resident =
      RESIDENT_TILES.ring0 * TILE_TRIANGLE_BUDGET.ring0 +
      RESIDENT_TILES.ring1 * TILE_TRIANGLE_BUDGET.ring1;
    expect(allowance).toBe(280_000);
    expect(resident).toBe(273_000);
    expect(resident).toBeLessThanOrEqual(allowance);
  });

  it('leaves a real margin for the things the pipeline does not bake', () => {
    // Vehicles, characters, the player and any prop the streamer has not budgeted for. If
    // this ever went to zero the bake would be technically passing and visibly wrong.
    const resident =
      RESIDENT_TILES.ring0 * TILE_TRIANGLE_BUDGET.ring0 +
      RESIDENT_TILES.ring1 * TILE_TRIANGLE_BUDGET.ring1;
    expect(SCENE_BUDGET.triangles - resident).toBe(77_000);
  });

  it('gives ring 1 about a quarter of ring 0, and never more than ring 0', () => {
    expect(TILE_TRIANGLE_BUDGET.ring1).toBeLessThan(TILE_TRIANGLE_BUDGET.ring0);
    const quarter = TILE_TRIANGLE_BUDGET.ring0 / 4;
    expect(TILE_TRIANGLE_BUDGET.ring1).toBeGreaterThanOrEqual(quarter);
    expect(TILE_TRIANGLE_BUDGET.ring1 / quarter).toBeLessThan(1.05);
  });

  it('is the rounded-down form of the exact division, not a rounded-up one', () => {
    // 0.80 × 350,000 / 49.25 ≈ 5,685. Both caps sit at or below what that permits, so the
    // rounding is in the safe direction.
    const perRing0Tile =
      (SCENE_BUDGET.triangles * STATIC_CITY_TRIANGLE_SHARE) /
      (RESIDENT_TILES.ring0 + RESIDENT_TILES.ring1 / 4);
    expect(perRing0Tile).toBeGreaterThan(5_600);
    expect(perRing0Tile).toBeLessThan(5_700);
    expect(TILE_TRIANGLE_BUDGET.ring0).toBeLessThan(perRing0Tile);
  });
});

describe('the draw-call budget', () => {
  it('closes under the per-model reading of instancing', () => {
    // 28 ring-0 tiles at 2 calls, 85 ring-1 tiles at 1, plus one InstancedMesh per prop model
    // shared across every resident tile. This is the reading the bake assumes.
    const propModels = 2;
    const amortised =
      RESIDENT_TILES.ring0 * TILE_DRAW_CALL_BUDGET + RESIDENT_TILES.ring1 * 1 + propModels;
    expect(amortised).toBe(143);
    expect(amortised).toBeLessThanOrEqual(SCENE_BUDGET.drawCalls);
  });

  it('does not close under the per-tile-per-model reading, which is the honest caveat', () => {
    // A streamer that builds one InstancedMesh per tile per model pays 4 calls a ring-0 tile.
    // The pipeline cannot decide this; the report states it. Asserting the failure keeps the
    // caveat from quietly becoming true or quietly becoming false.
    const perTilePerModel = RESIDENT_TILES.ring0 * 4 + RESIDENT_TILES.ring1;
    expect(perTilePerModel).toBe(197);
    expect(perTilePerModel).toBeGreaterThan(SCENE_BUDGET.drawCalls);
  });
});

describe('the material budget', () => {
  it('spends two keys for the whole bake, not two per tile', () => {
    // `createMaterialRegistry()` throws on the 21st key scene-wide. Two per tile would
    // exhaust it at the eleventh resident tile.
    expect(TILE_MATERIAL_BUDGET).toBe(2);
    expect(TILE_MATERIAL_BUDGET).toBeLessThanOrEqual(SCENE_BUDGET.materials);
    expect(RESIDENT_TILES.ring0 * TILE_MATERIAL_BUDGET).toBeGreaterThan(SCENE_BUDGET.materials);
  });
});

describe('the byte budget', () => {
  it('cannot be met at the triangle budget, which is a contradiction worth failing on', () => {
    // Measured, not modelled. The real bake's worst tile — sf_m002_p007, 2026-08-08 — carries
    // 6,917 ring-0 and 1,921 ring-1 triangles in 583,796 bytes including its manifest: 66.1
    // bytes a triangle, of which a fixed ~60 KB is glTF JSON that does not shrink with the
    // mesh. Scaling that linearly down to exactly the triangle budget — an optimistic
    // extrapolation, since the JSON is fixed — still lands at 445 KB against a 400 KB cap.
    const MEASURED_TRIANGLES = 6_917 + 1_921;
    const MEASURED_BYTES = 583_796;
    const budgetTriangles = TILE_TRIANGLE_BUDGET.ring0 + TILE_TRIANGLE_BUDGET.ring1;
    const impliedBytes = (MEASURED_BYTES / MEASURED_TRIANGLES) * budgetTriangles;
    expect(Math.round(impliedBytes)).toBe(455_781);
    expect(impliedBytes).toBeGreaterThan(TILE_BYTE_BUDGET);
    // The two caps disagree by about 11 %. A tile can satisfy either one but not both, so a
    // bake tuned to pass the triangle cap fails the byte cap and vice versa. Reported as an
    // interface question rather than resolved by moving whichever number is in the way.
    expect(impliedBytes / TILE_BYTE_BUDGET).toBeGreaterThan(1.1);
    expect(impliedBytes / TILE_BYTE_BUDGET).toBeLessThan(1.15);
  });

  it('is the whole tile, manifest included, and is stated in bytes', () => {
    expect(TILE_BYTE_BUDGET).toBe(409_600);
    expect(Number.isInteger(TILE_BYTE_BUDGET)).toBe(true);
  });
});

describe('the terrain grid', () => {
  it('costs what the header says it costs', () => {
    const triangles = (cells: number): number => cells * cells * 2;
    expect(triangles(TERRAIN_CELLS.ring0)).toBe(512);
    expect(triangles(TERRAIN_CELLS.ring1)).toBe(128);
  });

  it('takes under a tenth of the ring-0 tile, which is what the retune bought', () => {
    // 25 cells was 1,250 triangles — 23 % of the tile — on ground with a 30 m total relief
    // and no break lines. 16 cells is 9 %.
    const share = (TERRAIN_CELLS.ring0 ** 2 * 2) / TILE_TRIANGLE_BUDGET.ring0;
    expect(share).toBeLessThan(0.1);
  });

  it('halves the cell count between rings, so ring 1 is a quarter of the triangles', () => {
    expect(TERRAIN_CELLS.ring0 / TERRAIN_CELLS.ring1).toBe(2);
    expect(TERRAIN_CELLS.ring1 ** 2 / TERRAIN_CELLS.ring0 ** 2).toBe(0.25);
  });

  it('does not divide the tile into whole metres, and does not need to', () => {
    // The heightfield lattice is anchored to the local origin rather than to a tile, so
    // neighbouring tiles agree at their shared edge at any cell count. Pinned here because
    // "make it divide evenly" is the obvious wrong fix for a crack that has another cause.
    expect(TILE_SIZE_M / TERRAIN_CELLS.ring0).toBeCloseTo(15.625, 6);
    expect(Number.isInteger(TILE_SIZE_M / TERRAIN_CELLS.ring0)).toBe(false);
  });
});

describe('the simplification limits', () => {
  it('keeps a footprint cheap enough that the tile is mostly buildings', () => {
    // An 8-gon with the ambient-occlusion wall split is 8 × 4 wall triangles plus a 6-triangle
    // roof fan: 38 a building. At 3,349 measured building triangles a ring-0 tile that is
    // about 88 buildings' worth, which is a Mission block and a half.
    const ring0Triangles =
      FOOTPRINT_SIMPLIFY.maxVertices * 4 + (FOOTPRINT_SIMPLIFY.maxVertices - 2);
    expect(ring0Triangles).toBe(38);
    expect(ring0Triangles).toBeLessThan(TILE_TRIANGLE_BUDGET.ring0 / 50);
  });

  it('drops ring-1 buildings to the floor for a closed prism', () => {
    // 5 walls at 2 triangles plus a 3-triangle roof fan is 13, and no closed extrusion of a
    // 5-gon is cheaper. Ring 1 cannot be made cheaper by simplifying further — only by
    // drawing fewer buildings, which is a pop-in trade.
    const ring1Triangles = RING1.maxBuildingVertices * 2 + (RING1.maxBuildingVertices - 2);
    expect(ring1Triangles).toBe(13);
    expect(RING1.maxBuildingVertices).toBeLessThan(FOOTPRINT_SIMPLIFY.maxVertices);
    expect(RING1.maxBuildingVertices).toBeGreaterThan(4);
  });

  it('sets tolerances below anything visible from a moving car', () => {
    // Both are sub-metre: 0.9 m removes a downpipe and keeps a turret; 0.4 m is narrower than
    // a paint stripe. Neither is allowed to grow into the range where it moves a wall.
    expect(FOOTPRINT_SIMPLIFY.toleranceM).toBeLessThan(1);
    expect(ROAD_SIMPLIFY_TOLERANCE_M).toBeLessThan(FOOTPRINT_SIMPLIFY.toleranceM);
    expect(ROAD_SIMPLIFY_TOLERANCE_M).toBeGreaterThan(0);
  });

  it('drops only footprints too small to be a building', () => {
    // 12 m² is a garden shed. A San Francisco studio is around 30.
    expect(FOOTPRINT_SIMPLIFY.minAreaM2).toBeLessThan(30);
    expect(RING1.minBuildingAreaM2).toBeGreaterThan(FOOTPRINT_SIMPLIFY.minAreaM2);
  });
});

describe('RING1', () => {
  it('keeps every category, and thins each one', () => {
    // A ring-1 tile with no buildings, or no roads, would pop violently at the boundary.
    // Whatever else changes, none of these may become empty.
    expect(RING1.roadClasses.length).toBeGreaterThan(0);
    expect(RING1.roadClasses).toEqual(['arterial', 'street']);
    expect(RING1.ribbonStepM).toBeGreaterThan(0);
    expect(RING1.minBuildingAreaM2).toBeGreaterThan(0);
  });

  it('samples ribbons far more coarsely than ring 0', () => {
    expect(RING1.ribbonStepM).toBe(25);
  });
});

describe('BUILDING_HEIGHT', () => {
  it('gates upstream data rather than expressing a preference', () => {
    // Below 2.2 m a "building" is a wall or a scanning artefact; above 340 m it is a bad row,
    // since the tallest thing in the city is Salesforce Tower at 326 m and it is not in the
    // Mission.
    expect(BUILDING_HEIGHT.minM).toBeLessThan(BUILDING_HEIGHT.maxM);
    expect(BUILDING_HEIGHT.minM).toBeGreaterThan(0);
    expect(BUILDING_HEIGHT.maxM).toBeGreaterThan(326);
  });

  it('sinks the base far enough to hide a gap and not so far as to bury a storey', () => {
    // The base is sunk below the lowest ground sample under the footprint so the 15.6 m
    // terrain grid cannot cut daylight under a wall.
    expect(BUILDING_HEIGHT.sinkM).toBeGreaterThan(0);
    expect(BUILDING_HEIGHT.sinkM).toBeLessThan(BUILDING_HEIGHT.minM / 4);
  });
});

describe('the budget module', () => {
  it('is frozen, because a bake that edited its own limits would pass', () => {
    for (const value of [
      RESIDENT_TILES,
      SCENE_BUDGET,
      TILE_TRIANGLE_BUDGET,
      TERRAIN_CELLS,
      FOOTPRINT_SIMPLIFY,
      RING1,
      RING1.roadClasses,
      BUILDING_HEIGHT,
    ]) {
      expect(Object.isFrozen(value)).toBe(true);
    }
  });
});
