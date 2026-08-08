import { CONTRACT_VERSION } from '@grandfun/shared';

/**
 * The offline San Francisco bake.
 *
 * Public data in — OpenStreetMap, DataSF footprints and heights, USGS 3DEP elevation,
 * street trees, GTFS — glTF tiles and JSON manifests out. **The browser does no
 * generation at all**; everything here runs offline and its output is static files.
 *
 * This is the only package other than server-side geocoding that may touch latitude and
 * longitude, and only in its first stage. Stage 1 converts to the local ENU frame
 * (`geodeticToLocal` in `@grandfun/shared`) and nothing downstream sees degrees again.
 *
 * Every stage is independently re-runnable and caches its output, because the whole
 * point of the delta model is that re-baking is routine rather than catastrophic.
 *
 * ## Not built yet
 *
 * This package is a scaffold. No fetch, no terrain, no extrusion, no tiling.
 */
export const PACKAGE_INFO = Object.freeze({
  name: '@grandfun/pipeline',
  role: 'Offline city bake',
  contractVersion: CONTRACT_VERSION,
});
