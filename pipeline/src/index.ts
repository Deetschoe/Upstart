/**
 * The offline San Francisco bake.
 *
 * Public data in — OpenStreetMap, DataSF footprints and heights, USGS 3DEP elevation,
 * street trees — glTF tiles and JSON manifests out. **The browser does no generation at
 * all**; everything here runs offline and its output is a directory of static files.
 *
 * This is the only package other than server-side geocoding that may touch latitude and
 * longitude, and only in its first stage. `geo/project.ts` converts to the local ENU frame
 * via `geodeticToLocal`, and nothing downstream — including everything the runtime reads —
 * sees degrees again. `validate/validate.ts` enforces that rather than assuming it.
 *
 * ## Shape of the program
 *
 *     sources/   fetch and pin.        The only network access. Never runs during a bake.
 *     geo/       projection, clipping, polygons. Degrees enter here and do not leave.
 *     dem/       GeoTIFF → heightfield.
 *     model/     the scene: buildings, roads, props, neighbourhoods, all in metres.
 *     mesh/      terrain, ribbons, extrusion → vertex buffers.
 *     gltf/      vertex buffers → GLB.
 *     bake/      scene + tile grid → the output directory, plus the report.
 *     validate/  reads the output back as bytes and checks it against the contract.
 *     host/      a dev static server, so the HTTP seam can actually be exercised.
 *
 * The current area of interest is one 3 × 3 block of tiles around 16th and Valencia. See
 * `config/aoi.ts`; the pipeline is not a full-city bake and does not pretend to be.
 */

import { CONTRACT_VERSION } from '@grandfun/shared';

export const PACKAGE_INFO = Object.freeze({
  name: '@grandfun/pipeline',
  role: 'Offline city bake',
  contractVersion: CONTRACT_VERSION,
});

export { AOI, isInsideAoi } from './config/aoi.js';
export type { AreaOfInterest } from './config/aoi.js';
export {
  RESIDENT_TILES,
  RING1,
  SCENE_BUDGET,
  TERRAIN_CELLS,
  TILE_BYTE_BUDGET,
  TILE_DRAW_CALL_BUDGET,
  TILE_MATERIAL_BUDGET,
  TILE_TRIANGLE_BUDGET,
} from './config/budgets.js';

export { buildScene } from './model/scene.js';
export type { Scene, SceneOptions, SceneStats, RoadSegment } from './model/scene.js';

export { bakeTile } from './bake/tile.js';
export type { BakedFile, BakedTile, BudgetViolation, TileStats } from './bake/tile.js';
export { BAKE_GENERATOR, bakeScene, runBake } from './bake/bake.js';
export type { Bake, BakeRun, BakeTotals, RunBakeOptions } from './bake/bake.js';
export { buildReport, renderReportMarkdown, writeReport } from './bake/report.js';
export type { BakeReport } from './bake/report.js';

export { assertBakeValid, validateBake } from './validate/validate.js';
export type { ValidationProblem, ValidationResult } from './validate/validate.js';
export { assertBakeLoads, runLoadTest } from './validate/loadtest.js';
export type { LoadTestResult } from './validate/loadtest.js';

export { startStaticServer } from './host/static-server.js';
export type { StaticServer } from './host/static-server.js';

export { fetchSources } from './sources/fetch.js';
export { readSourceLock } from './sources/lock.js';
export type { SourceLock } from './sources/lock.js';
