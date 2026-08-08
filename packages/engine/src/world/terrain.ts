/**
 * The Phase 0 ground plane — one geometry, one material, one draw call.
 *
 * There is no OSM data yet, so the "city" is a generated proving ground: a flat square of
 * cells whose vertex colours fake a street grid. That is enough to answer the only
 * question Phase 0 asks — does a GTA III-shaped scene hold 60 fps inside the ENGINE.md
 * budgets — without waiting on `pipeline/`.
 *
 * The buffers are written by hand rather than via `PlaneGeometry` + `mergeGeometries`
 * because the colour has to be *per cell*, constant across all six of a cell's vertices.
 * A shared-vertex plane would interpolate asphalt into grass along every kerb, which is
 * the opposite of the faceted look; and hand-writing 21,600 vertices into three typed
 * arrays is both shorter and allocation-free compared with merging 3,600 geometries.
 */

import { BufferAttribute, BufferGeometry, Color, Mesh } from 'three';
import { PHASE0_WORLD_SEED, createRng } from '../core/rng.js';
import type { Rng } from '../core/rng.js';
import { PALETTE } from '../render/materials.js';
import type { MaterialRegistry } from '../render/materials.js';
import { triangleCount } from '../render/scene-budget.js';
import type { SceneBudget } from '../render/scene-budget.js';

/**
 * 1.2 km square: five of the 250 m reference tiles per side, which is the smallest world
 * that still puts real geometry beyond the fog and forces the LOD question honestly.
 */
export const DEFAULT_TERRAIN_EXTENT_M = 1200;

/** 20 m ≈ one San Francisco lot frontage, so one cell holds at most one building. */
export const DEFAULT_TERRAIN_CELL_M = 20;

/**
 * A road every fifth cell — 100 m blocks at the default cell size, close to SF's ~85 m
 * downtown grid and coarse enough that the car reaches an intersection in a second or two.
 */
export const TERRAIN_ROAD_PERIOD = 5;

/**
 * ±6% brightness on grass. Enough to break up a 1.2 km flat fill under Lambert lighting,
 * small enough that it never reads as a second colour.
 */
const GRASS_BRIGHTNESS_JITTER = 0.06;

// Palette entries are hex in sRGB; `Color` converts once, here, rather than 21,600 times
// in the loop below.
const ASPHALT = new Color(PALETTE.asphalt);
const SIDEWALK = new Color(PALETTE.sidewalk);
const GRASS = new Color(PALETTE.grass);

/** JS `%` keeps the dividend's sign, and callers may probe cells outside the extent. */
function periodIndex(cell: number): number {
  return ((cell % TERRAIN_ROAD_PERIOD) + TERRAIN_ROAD_PERIOD) % TERRAIN_ROAD_PERIOD;
}

/**
 * True where the cell is carriageway. Props and buildings ask this before placing, so the
 * street grid stays drivable without anyone maintaining a second copy of the layout.
 */
export function isRoadCell(cellX: number, cellZ: number): boolean {
  return periodIndex(cellX) === 0 || periodIndex(cellZ) === 0;
}

/** The cells either side of a road are its pavement. */
function isSidewalkCell(cellX: number, cellZ: number): boolean {
  const x = periodIndex(cellX);
  const z = periodIndex(cellZ);
  return x === 1 || x === TERRAIN_ROAD_PERIOD - 1 || z === 1 || z === TERRAIN_ROAD_PERIOD - 1;
}

/**
 * World-space centre of a cell index, in local ENU metres.
 *
 * Cell indices run `0 .. extentM / cellM - 1` and the geometry is centred on the origin,
 * so cell (0, 0) is the north-west corner: `+x` is East and `+z` is South, which puts both
 * axes' index 0 at `-extentM / 2`.
 */
export function cellCentreM(
  cellX: number,
  cellZ: number,
  cellM: number,
  extentM: number,
): { x: number; z: number } {
  const half = extentM / 2;
  return { x: -half + (cellX + 0.5) * cellM, z: -half + (cellZ + 0.5) * cellM };
}

export interface TerrainOptions {
  readonly extentM?: number;
  readonly cellM?: number;
  readonly rng?: Rng;
}

export interface Terrain {
  readonly mesh: Mesh;
  /** The realised extent, which is the requested one rounded to a whole number of cells. */
  readonly extentM: number;
  readonly triangles: number;
}

export function createTerrain(
  budget: SceneBudget,
  materials: MaterialRegistry,
  options?: TerrainOptions,
): Terrain {
  const cellM = options?.cellM ?? DEFAULT_TERRAIN_CELL_M;
  const requestedExtentM = options?.extentM ?? DEFAULT_TERRAIN_EXTENT_M;
  // A partial cell would leave a seam at the border, so the extent snaps to the grid and
  // the realised value is reported back rather than assumed by the caller.
  const cells = Math.max(1, Math.round(requestedExtentM / cellM));
  const extentM = cells * cellM;
  const half = extentM / 2;
  const random = options?.rng ?? createRng(PHASE0_WORLD_SEED);

  const vertexCount = cells * cells * 6;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);

  const colour = new Color();
  let vertex = 0;

  const push = (x: number, z: number): void => {
    const offset = vertex * 3;
    positions[offset] = x;
    positions[offset + 1] = 0; // Phase 0 is dead flat; elevation arrives with the DEM.
    positions[offset + 2] = z;
    normals[offset] = 0;
    normals[offset + 1] = 1;
    normals[offset + 2] = 0;
    colors[offset] = colour.r;
    colors[offset + 1] = colour.g;
    colors[offset + 2] = colour.b;
    vertex += 1;
  };

  for (let cellZ = 0; cellZ < cells; cellZ += 1) {
    const z0 = -half + cellZ * cellM;
    const z1 = z0 + cellM;

    for (let cellX = 0; cellX < cells; cellX += 1) {
      const x0 = -half + cellX * cellM;
      const x1 = x0 + cellM;

      // One draw per cell whatever the cell turns out to be: keeping the stream aligned
      // to the grid means changing the road period reshuffles colours, not positions.
      const jitter = 1 + random.range(-GRASS_BRIGHTNESS_JITTER, GRASS_BRIGHTNESS_JITTER);

      if (isRoadCell(cellX, cellZ)) {
        colour.copy(ASPHALT);
      } else if (isSidewalkCell(cellX, cellZ)) {
        colour.copy(SIDEWALK);
      } else {
        colour.copy(GRASS).multiplyScalar(jitter);
      }

      // Winding is counter-clockwise seen from +y, which is what puts the front face up:
      // (x0,z0) -> (x0,z1) -> (x1,z1) has cross product +y in a +x East / +z South frame.
      push(x0, z0);
      push(x0, z1);
      push(x1, z1);
      push(x0, z0);
      push(x1, z1);
      push(x1, z0);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  geometry.name = 'terrain';

  const mesh = new Mesh(geometry, materials.get('terrain'));
  mesh.name = 'terrain';
  // The ground never moves, so paying for a matrix decompose every frame is pure waste.
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  // ENGINE.md allows exactly one realtime shadow caster; its shadow has to land somewhere.
  mesh.receiveShadow = true;
  mesh.castShadow = false;

  budget.addMergedStatic(
    'terrain',
    mesh,
    `flat ${String(extentM)} m ground, ${String(cellM)} m cells, ` +
      `vertex-coloured street grid every ${String(TERRAIN_ROAD_PERIOD)} cells`,
  );

  return { mesh, extentM, triangles: triangleCount(geometry) };
}
