/**
 * Four hundred buildings in one draw call.
 *
 * This is the merged-static bucket's load test. A city block per `Mesh` is how a scene
 * reaches 3,000 draw calls, so every building in the proving ground is emitted into a
 * single non-indexed `BufferGeometry`: one buffer, one `MeshLambertMaterial` with vertex
 * colours, one submission. Nothing here is addressable individually, which is exactly the
 * trade merged static geometry makes — the editor's clickable buildings will be
 * `BatchedMesh` instead, in a later phase.
 *
 * The boxes are written by hand rather than through `mergeGeometries` from the addons
 * path. Hand-emitting costs one small helper, avoids depending on `three/examples`, and —
 * the reason that actually matters — gives per-face vertex colours, so a wall and its roof
 * differ without a second material or a texture.
 */

import { BufferAttribute, BufferGeometry, Color, Mesh } from 'three';
import { PHASE0_WORLD_SEED, createRng } from '../core/rng.js';
import type { Rng } from '../core/rng.js';
import { PALETTE } from '../render/materials.js';
import type { MaterialRegistry } from '../render/materials.js';
import { triangleCount } from '../render/scene-budget.js';
import type { SceneBudget } from '../render/scene-budget.js';
import {
  DEFAULT_TERRAIN_CELL_M,
  DEFAULT_TERRAIN_EXTENT_M,
  cellCentreM,
  isRoadCell,
} from './terrain.js';

/**
 * 420 buildings ≈ 5,900 triangles with the penthouses. Well under the 350k budget on
 * purpose: Phase 0 is proving the *draw call* shape, and a number this size still fills
 * the 1.2 km grid densely enough to look like a city from the car.
 */
export const DEFAULT_BUILDING_COUNT = 420;

/** Two to eleven storeys at ~3 m each — SF's residential range, not a downtown skyline. */
const MIN_HEIGHT_M = 6;
const MAX_HEIGHT_M = 34;

/** Footprints must fit inside a 20 m cell with a kerb gap left over. */
const MIN_FOOTPRINT_M = 10;
const MAX_FOOTPRINT_M = 18;

/** The car spawns at the origin; 60 m keeps the first frame's view clear and drivable. */
const SPAWN_CLEARANCE_M = 60;

/** Roughly two in five get a parapet or lift overrun, which is what breaks the skyline. */
const PENTHOUSE_CHANCE = 0.4;

/** ±8% on the walls so a block of three façade colours does not read as three buildings. */
const WALL_BRIGHTNESS_JITTER = 0.08;

const FACADES = Object.freeze([PALETTE.facadeWarm, PALETTE.facadeCool, PALETTE.facadePale]);

// Converted from sRGB once at module load rather than per building.
const FACADE_COLOURS = FACADES.map((hex) => new Color(hex));
const ROOF = new Color(PALETTE.roof);

interface MeshBuffers {
  readonly positions: number[];
  readonly normals: number[];
  readonly colors: number[];
}

function pushVertex(
  target: MeshBuffers,
  x: number,
  y: number,
  z: number,
  normalX: number,
  normalY: number,
  normalZ: number,
  colour: Color,
): void {
  target.positions.push(x, y, z);
  target.normals.push(normalX, normalY, normalZ);
  target.colors.push(colour.r, colour.g, colour.b);
}

/**
 * One quad as two triangles, `a -> b -> c -> d` wound counter-clockwise seen from outside.
 *
 * All four corners share the face normal and the face colour: no averaging, no gradient
 * across a wall. That is the GTA III faceted look, and it is also why the geometry can
 * stay non-indexed — vertices are never shared between faces anyway.
 */
function pushQuad(
  target: MeshBuffers,
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  c: readonly [number, number, number],
  d: readonly [number, number, number],
  normal: readonly [number, number, number],
  colour: Color,
): void {
  const [nx, ny, nz] = normal;
  for (const corner of [a, b, c, a, c, d]) {
    const [x, y, z] = corner;
    pushVertex(target, x, y, z, nx, ny, nz, colour);
  }
}

/**
 * A closed box: six faces, twelve triangles, walls in `wall` and the top cap in `roof`.
 *
 * The base face is emitted even though it is flush with the ground and never visible. Two
 * triangles per building is noise against the budget, and a watertight box is the shape
 * that keeps working when the terrain stops being flat.
 */
function emitBox(
  target: MeshBuffers,
  centreX: number,
  baseY: number,
  centreZ: number,
  sizeX: number,
  sizeY: number,
  sizeZ: number,
  wall: Color,
  roof: Color,
): void {
  const x0 = centreX - sizeX / 2;
  const x1 = centreX + sizeX / 2;
  const z0 = centreZ - sizeZ / 2;
  const z1 = centreZ + sizeZ / 2;
  const y0 = baseY;
  const y1 = baseY + sizeY;

  // East (+x)
  pushQuad(target, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], wall);
  // West (-x)
  pushQuad(target, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], wall);
  // South (+z)
  pushQuad(target, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], wall);
  // North (-z)
  pushQuad(target, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], wall);
  // Roof (+y)
  pushQuad(target, [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], roof);
  // Base (-y)
  pushQuad(target, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], wall);
}

export interface BuildingsOptions {
  readonly count?: number;
  readonly extentM?: number;
  readonly cellM?: number;
  readonly rng?: Rng;
}

export interface Buildings {
  readonly mesh: Mesh;
  /** Buildings actually placed, which is `count` unless the grid ran out of free cells. */
  readonly count: number;
  readonly triangles: number;
}

export function createBuildings(
  budget: SceneBudget,
  materials: MaterialRegistry,
  options?: BuildingsOptions,
): Buildings {
  const requestedCount = options?.count ?? DEFAULT_BUILDING_COUNT;
  const cellM = options?.cellM ?? DEFAULT_TERRAIN_CELL_M;
  const requestedExtentM = options?.extentM ?? DEFAULT_TERRAIN_EXTENT_M;
  // Same snapping rule as the terrain, so the two agree on where cell indices land.
  const cells = Math.max(1, Math.round(requestedExtentM / cellM));
  const extentM = cells * cellM;
  // A stream of its own: sharing the terrain's would correlate façade colour with grass
  // brightness, and changing the ground would silently move every building.
  const random = options?.rng ?? createRng(PHASE0_WORLD_SEED ^ 0x1b_1d_00);

  const buffers: MeshBuffers = { positions: [], normals: [], colors: [] };
  const occupied = new Set<number>();
  const wall = new Color();
  let placed = 0;

  // Rejection sampling: road cells, taken cells and the spawn apron are all rejections, so
  // the loop needs a hard ceiling rather than a `while (placed < count)`.
  const maxAttempts = requestedCount * 40;

  for (let attempt = 0; attempt < maxAttempts && placed < requestedCount; attempt += 1) {
    const cellX = random.int(0, cells - 1);
    const cellZ = random.int(0, cells - 1);
    const key = cellZ * cells + cellX;
    if (isRoadCell(cellX, cellZ) || occupied.has(key)) {
      continue;
    }

    // A footprint can never exceed its cell, or a building would stand in the road.
    const footprintX = Math.min(random.range(MIN_FOOTPRINT_M, MAX_FOOTPRINT_M), cellM * 0.9);
    const footprintZ = Math.min(random.range(MIN_FOOTPRINT_M, MAX_FOOTPRINT_M), cellM * 0.9);
    const heightM = random.range(MIN_HEIGHT_M, MAX_HEIGHT_M);
    const marginX = Math.max(0, (cellM - footprintX) / 2);
    const marginZ = Math.max(0, (cellM - footprintZ) / 2);
    const centre = cellCentreM(cellX, cellZ, cellM, extentM);
    const x = centre.x + random.range(-marginX, marginX);
    const z = centre.z + random.range(-marginZ, marginZ);

    // Measured from the footprint's far corner, not its centre: an 18 m box centred at
    // 61 m would otherwise still have a wall standing inside the spawn apron.
    const cornerReach = Math.hypot(footprintX, footprintZ) / 2;
    if (Math.hypot(x, z) - cornerReach < SPAWN_CLEARANCE_M) {
      continue;
    }

    const facade = random.pick(FACADE_COLOURS);
    wall
      .copy(facade)
      .multiplyScalar(1 + random.range(-WALL_BRIGHTNESS_JITTER, WALL_BRIGHTNESS_JITTER));

    emitBox(buffers, x, 0, z, footprintX, heightM, footprintZ, wall, ROOF);

    if (random.chance(PENTHOUSE_CHANCE)) {
      // A third to a half of the footprint, one or two storeys: reads as plant housing
      // from the street rather than as a second building.
      const shrink = random.range(0.35, 0.55);
      emitBox(
        buffers,
        x,
        heightM,
        z,
        footprintX * shrink,
        random.range(2.5, 5.5),
        footprintZ * shrink,
        wall,
        ROOF,
      );
    }

    occupied.add(key);
    placed += 1;
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(buffers.positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(buffers.normals), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(buffers.colors), 3));
  geometry.computeBoundingSphere();
  geometry.name = 'buildings';

  const mesh = new Mesh(geometry, materials.get('buildings'));
  mesh.name = 'buildings';
  // Merged and static in world space: no transform ever changes, so skip the per-frame
  // matrix work.
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  // One realtime shadow caster is the whole budget, and it is not this 5,900-triangle
  // merge. Receiving is off too: the sun is high and the cost is not worth a soft edge.
  // Buildings are what a shadow pass is *for*: the whole block is one merged mesh, so
  // casting costs exactly one extra draw call. These flags are inert while
  // `Sky.setShadowsEnabled(false)` holds, which is the Phase 0 default — they exist so
  // that `?shadows=1` measures a scene with real occluders in it rather than an empty pass.
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  budget.addMergedStatic(
    'buildings',
    mesh,
    `${String(placed)} boxed buildings merged into one buffer, ` +
      `${String(MIN_HEIGHT_M)}-${String(MAX_HEIGHT_M)} m tall, off-road cells only`,
  );

  return { mesh, count: placed, triangles: triangleCount(geometry) };
}
