/**
 * The per-tile budget, and the arithmetic that produced it.
 *
 * ENGINE.md gives three *scene-wide* numbers — 150 draw calls, 350,000 visible triangles,
 * 20 unique materials — and the pipeline has to turn those into a number it can check one
 * tile at a time. That conversion is a real decision and it is written down here rather
 * than left implicit in whichever constant happened to make the first bake pass.
 *
 * ## How many tiles are resident at once
 *
 * `RING_RADII_M` in the engine puts ring 0 at 750 m and ring 1 at 1.5 km. Tiles are 250 m,
 * so a disc of radius r covers about `πr² / 250²` tiles:
 *
 * | Ring | Radius  | Disc area  | Tiles      | Resident in that ring |
 * |------|---------|------------|------------|-----------------------|
 * | 0    | 750 m   | 1.767 km²  | 28.3       | **28**                |
 * | 0+1  | 1500 m  | 7.069 km²  | 113.1      | 113 − 28 = **85**     |
 *
 * ## Dividing the triangle budget
 *
 * Give the ring-1 tile a quarter of the ring-0 tile's triangles and the whole resident set
 * costs `28·T + 85·(T/4) = 49.25·T`. Handing the entire 350,000 to terrain and buildings
 * would allow T ≈ 7,100 and leave nothing for vehicles, characters, props or the player,
 * so the static city is capped at **80 %** of the scene budget:
 *
 *     0.80 × 350,000 / 49.25 ≈ 5,685  →  ring 0 = 5,500, ring 1 = 1,400
 *
 * Resident worst case: `28 × 5,500 + 85 × 1,400 = 273,000` triangles, leaving 77,000 for
 * everything that moves. Those two numbers are the contract this bake is written against
 * and {@link TILE_TRIANGLE_BUDGET} is enforced per tile, not merely reported.
 *
 * ## The conflict with the Phase 0 benchmark
 *
 * `docs/benchmarks/phase0-2026-08-08.md` measures 335,504 triangles, of which roughly
 * 320,000 are a 10,000-instance prop field. That scene and a streamed city cannot both
 * exist inside 350,000 triangles — together they are around 593,000. This is not something
 * the bake can fix by baking smaller tiles; it is a content-mix decision, and the final
 * report states it plainly rather than quietly shrinking the city to hide it.
 */

/** Tiles the streamer holds at once, from `RING_RADII_M` and `TILE_SIZE_M`. */
export const RESIDENT_TILES = Object.freeze({ ring0: 28, ring1: 85 });

/** Share of the 350,000-triangle scene budget allocated to static city geometry. */
export const STATIC_CITY_TRIANGLE_SHARE = 0.8;

/** Scene-wide limits, restated from ENGINE.md so the pipeline can check against them. */
export const SCENE_BUDGET = Object.freeze({
  drawCalls: 150,
  triangles: 350_000,
  materials: 20,
});

/** Hard per-tile triangle caps. A tile over these fails the bake. */
export const TILE_TRIANGLE_BUDGET = Object.freeze({ ring0: 5_500, ring1: 1_400 });

/**
 * Hard per-tile payload cap, from CLAUDE.md's "≤ 400 KB per-tile payload".
 *
 * Measured over everything the manifest references plus the manifest itself, which is what
 * `TileBudgetReport.totalByteLength` means and what the player actually downloads.
 */
export const TILE_BYTE_BUDGET = 400 * 1024;

/**
 * Draw calls a single tile's *geometry* may cost when fully resident.
 *
 * Two: one merged mesh for terrain and roads together, and one `BatchedMesh` for the
 * buildings. A ring-1 tile is a single merged mesh and costs one.
 *
 * Props are deliberately not counted here, and that is the whole reason this number is 2
 * rather than 3. An `InstancedMesh` is per-*model*, not per-tile: the streamer uploads the
 * street-tree mesh once and every resident tile's placements feed the same instance buffer.
 * Charging each tile a prop draw call would be double-counting a cost the scene pays twice
 * in total, once for `streetlamp` and once for `streettree`.
 *
 * Scene arithmetic under that reading:
 *
 *     28 ring-0 tiles × 2  +  85 ring-1 tiles × 1  +  2 prop models  =  143 of 150
 *
 * If the runtime instead builds one `InstancedMesh` per tile per model — a legal reading of
 * the contract, and the one a naive streamer would reach for — the same bake costs
 * `28 × 4 + 85 = 197` and blows the ceiling. That is a runtime-side decision the pipeline
 * cannot make, so it is stated in the final report rather than assumed away here.
 */
export const TILE_DRAW_CALL_BUDGET = 2;

/**
 * Materials a tile may introduce.
 *
 * `createMaterialRegistry()` throws on the 21st key scene-wide. A tile that invented its
 * own material would exhaust that within four tiles, so the bake uses exactly two —
 * opaque vertex-coloured ground and opaque vertex-coloured buildings — shared by every
 * tile in the bake.
 */
export const TILE_MATERIAL_BUDGET = 2;

/**
 * Terrain grid cells per tile edge, per ring.
 *
 * 16 cells is a 15.625 m grid, 512 triangles a tile. The first bake used 25 cells — a 10 m
 * grid, 1,250 triangles — and measured 1,250 of a 5,500-triangle ring-0 budget going to
 * ground that is, over this AOI, almost flat: 3DEP puts the whole 910 m fetch square between
 * 4.27 m and 34.29 m, and the Mission's slope is a long even rise with no break line a 10 m
 * grid resolves and a 15.6 m one does not. Spending 23 % of the tile on it bought nothing
 * visible. Neither value divides 250 m into whole metres, which does not matter: the
 * heightfield lattice is anchored to the local origin rather than to a tile, so adjacent
 * tiles agree at their shared edge by construction at any cell count.
 */
export const TERRAIN_CELLS = Object.freeze({ ring0: 16, ring1: 8 });

/**
 * Simplification applied to DataSF footprints before extrusion.
 *
 * The footprints are LiDAR-derived and routinely carry 60–200 vertices describing bay
 * windows, light wells and roof furniture at centimetre precision. At 5,500 triangles a
 * tile that is unaffordable and, at GTA III's art direction, undesirable: the silhouette
 * is what reads at speed. Douglas–Peucker at 0.9 m then a hard cap of 8 vertices keeps a
 * Victorian's corner turret and discards its downpipe.
 *
 * The cap was 12 in the first bake. Lowering it to 8 moved ring-0 building triangles from a
 * mean of 4,093 a tile to 3,349 — a 18 % cut, and less than the cap alone suggests, because
 * the 0.9 m tolerance has already brought most Mission footprints under 8 vertices before
 * the cap sees them. The remaining cost is structural rather than shape detail: a wall split
 * for baked ambient occlusion doubles the wall triangles, and the roof needs a fan.
 */
export const FOOTPRINT_SIMPLIFY = Object.freeze({
  toleranceM: 0.9,
  maxVertices: 8,
  /** Footprints smaller than this are dropped: sheds, stair enclosures, survey noise. */
  minAreaM2: 12,
});

/**
 * Douglas–Peucker tolerance applied to road centrelines before ribboning.
 *
 * OSM digitises a straight block of Valencia with a vertex every few metres where a mapper
 * traced it off imagery. Each surviving vertex is a mitre join and two triangles that the
 * 5 m densifier would have inserted anyway. 0.4 m is under the width of the paint stripe
 * and well under anything visible from a car.
 */
export const ROAD_SIMPLIFY_TOLERANCE_M = 0.4;

/**
 * What the distant ring keeps.
 *
 * Ring 1 has a 1,400-triangle cap — a quarter of ring 0 — and it has to fit terrain, roads
 * and buildings inside it. It gets there by dropping detail that is provably sub-pixel at
 * 750 m and beyond, not by dropping whole categories: a ring-1 tile with no buildings would
 * pop violently as the player crossed the ring boundary.
 *
 *  - **Terrain** falls from 16 cells a side to 8 (`TERRAIN_CELLS.ring1`), 512 → 128.
 *  - **Roads** keep only the classes that read as a street grid from the air, sample the
 *    centreline every 25 m instead of every 9, and lose their kerbs — a 2.6 m sidewalk is
 *    about three pixels at that distance and costs as many triangles as the road it flanks.
 *
 * Measured, this ring costs a mean of 1,383 triangles a tile against its 1,400 cap, and its
 * worst tile costs 1,921. Almost all of it is buildings — 1,138 of the 1,383 — and those are
 * already 5-gon prisms at 13 triangles each, the floor for a closed extrusion. Ring 1 cannot
 * be made cheaper by simplifying what it draws; only by drawing fewer buildings, i.e. by
 * raising `minBuildingAreaM2`. That is a pop-in trade, so it is reported rather than taken.
 *  - **Buildings** below `minBuildingAreaM2` are dropped, and the survivors lose the
 *    ambient-occlusion wall split. The area threshold is a rear cottage's worth: big enough
 *    to remove the garage-sized noise that contributes nothing to a skyline, small enough
 *    to keep every street-facing structure.
 */
export const RING1 = Object.freeze({
  minBuildingAreaM2: 120,
  ribbonStepM: 25,
  /**
   * Vertices a ring-1 footprint is reduced to.
   *
   * Five, via the same Visvalingam pass ring 0 uses, rather than an axis-aligned bounding
   * box. A box is cheaper by three triangles and wrong about every building on a rotated
   * street grid — the Mission's blocks do not run north–south, so a box inflates each
   * footprint and turns a row of terraces into one merged slab. Five vertices keeps the
   * orientation and the dominant corner for 10 wall triangles plus a 3-triangle roof.
   */
  maxBuildingVertices: 5,
  /** Road classes drawn at ring 1. Service roads and footpaths are dropped. */
  roadClasses: Object.freeze(['arterial', 'street'] as const),
});

/** Extrusion limits. Both are sanity gates on upstream data, not art direction. */
export const BUILDING_HEIGHT = Object.freeze({
  /** Below this a "building" is a wall or a scanning artefact. */
  minM: 2.2,
  /** Salesforce Tower is 326 m; anything taller in the Mission is a bad row. */
  maxM: 340,
  /** How far a building's base is sunk below its lowest ground sample, to avoid a gap. */
  sinkM: 0.45,
});
