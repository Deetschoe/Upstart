/**
 * Per-asset triangle and texture budgets for the Stonemill block (docs/GOAL-VALENCIA-STONEMILL.md).
 *
 * Numbers are chosen so the whole block totals well under 250k tris after instancing:
 * props appear many times but load one mesh each. `texture` is the max side in px —
 * 512 for props, 1024 for building facades (the project-wide 1K ceiling).
 */
export const BUDGETS = Object.freeze({
  'sf-trash-can': { tris: 800, texture: 512 },
  // Tube-and-pole meshes floor out above the first estimates: below these numbers the
  // meshopt simplifier collapses the tubes entirely. Measured floors from the raw meshes.
  'bike-rack': { tris: 700, texture: 256 },
  'city-bike': { tris: 1900, texture: 512 },
  'street-lamp': { tris: 750, texture: 256 },
  'parking-meter': { tris: 500, texture: 256 },
  'fire-hydrant': { tris: 500, texture: 256 },
  'newspaper-box': { tris: 400, texture: 512 },
  'street-tree': { tris: 1200, texture: 512 },
  parklet: { tris: 2500, texture: 512 },
  'utility-box': { tris: 300, texture: 256 },
  'muni-sign': { tris: 200, texture: 256 },
  awning: { tris: 300, texture: 512 },
});

/**
 * Real-world heights, metres. Meshy output is arbitrarily scaled; the atlas step rescales
 * each model so its bounding-box height matches this, re-origined base-at-ground.
 */
export const HEIGHTS_M = Object.freeze({
  'sf-trash-can': 1.1,
  'bike-rack': 0.85,
  'city-bike': 1.05,
  'street-lamp': 7.5,
  'parking-meter': 1.5,
  'fire-hydrant': 0.75,
  'newspaper-box': 1.15,
  parklet: 1.0,
  'utility-box': 1.4,
  'street-tree': 8.0,
});
