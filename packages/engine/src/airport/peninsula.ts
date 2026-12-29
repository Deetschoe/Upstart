/**
 * Keeps the squares of the peninsula around the camera standing, and nothing else.
 *
 * Squares are built a few milliseconds a frame, nearest first, starting well outside the fog, so
 * at freeway speed they are finished long before they can be seen. A finished square stays until
 * it is far behind, then its buffers are given back.
 */

import { Mesh, type Fog, type PerspectiveCamera, type Scene } from 'three';

import { FOOT_Z, OUTER_BOX } from '../outer/ground.js';
import type { MaterialRegistry } from '../render/materials.js';
import type { SceneBudget } from '../render/scene-budget.js';

import {
  buildChunk,
  CHUNK_COLS,
  CHUNK_M,
  CHUNK_ROWS,
  chunkX,
  chunkZ,
  type ChunkGeometry,
} from './chunk.js';
import type { Ground } from './ground.js';
import { GRID_X0, LAND_MAX_X, LAND_MAX_Z, smoothstep, WATER_Y } from './land.js';
import { Shape, SKIN } from './shape.js';

/** The haze south of the city. Nearer than the model's own, because there is less to see. */
const HAZE_NEAR_M = 850;
const HAZE_FAR_M = 2050;
/** Where the change happens, going south. */
const HAZE_FROM_Z = 500;
const HAZE_TO_Z = 1950;
/** On the hill of Dolores Park it stays the city's, because the towers are what one goes up for. */
const VIEW = Object.freeze({ x: -735, z: 2200, nearM: 190, farM: 430, keep: 0.85 });
const KEEP_M = 2900;
/** Closer than this a square shows its paint, signs, lamps and trees. */
const DETAIL_M = 950;
const SHADOW_M = 160;
const SLICE_MS = 2.5;
/** Something is missing that ought to be on screen already. */
const HURRY_MS = 4;
const HURRY_M = 700;
const WATER = 0x3f8794;
/**
 * The city from the ocean to the Bay, which has its own sea where it has one (`outer/`), so the
 * water goes round it; under it there is none, because its low streets would be flooded.
 */
const CITY = Object.freeze({ maxX: OUTER_BOX.maxX, minZ: OUTER_BOX.minZ, maxZ: FOOT_Z });
/**
 * To the west there is none. The city goes on there, the Presidio and the Sunset and Daly City:
 * `bay/far-land.ts` has the land of it, under the fog, and the ocean that is really beyond it.
 */
const NORTH_SHORE_X = -3700;
const EAST_ONLY_X = -1000;
/** Beyond the city's own haze from every shore, so that the water never ends in sight. */
const SEA_M = 4000;
const SEA_SLAB_M = 2000;

/** The sea as rectangles: `[minX, maxX, minZ, maxZ]`, with the city left out. */
export function seaSlabs(): readonly (readonly [number, number, number, number])[] {
  const west = GRID_X0 - SEA_M;
  const east = LAND_MAX_X + SEA_M;
  const slabs: [number, number, number, number][] = [];
  const fill = (minX: number, maxX: number, minZ: number, maxZ: number): void => {
    for (let z = minZ; z < maxZ; z += SEA_SLAB_M) {
      for (let x = minX; x < maxX; x += SEA_SLAB_M) {
        slabs.push([x, Math.min(maxX, x + SEA_SLAB_M), z, Math.min(maxZ, z + SEA_SLAB_M)]);
      }
    }
  };
  fill(NORTH_SHORE_X, east, CITY.minZ - SEA_M, CITY.minZ);
  fill(CITY.maxX, east, CITY.minZ, CITY.maxZ);
  fill(EAST_ONLY_X, east, CITY.maxZ, LAND_MAX_Z + SEA_M);
  fill(west, EAST_ONLY_X, LAND_MAX_Z - 200, LAND_MAX_Z + SEA_M);
  return slabs;
}

interface Square {
  readonly cx: number;
  readonly cz: number;
  mesh: Mesh | null;
  farCount: number;
  all: number;
  distance: number;
}

export interface Peninsula {
  update(
    world: 'mission' | 'city',
    x: number,
    z: number,
    camera: PerspectiveCamera,
    scene: Scene,
  ): void;
  /** Squares standing and still to come within reach. For tests and the console. */
  readonly state: {
    readonly standing: number;
    readonly waiting: number;
    /** One of those is close enough that its place shows as a hole. */
    readonly hurry: boolean;
  };
  dispose(): void;
}

export function createPeninsula(
  ground: Ground,
  budget: SceneBudget,
  materials: MaterialRegistry,
): Peninsula {
  const squares: Square[] = [];
  for (let cz = 0; cz < CHUNK_ROWS; cz += 1) {
    if (chunkZ(cz + 1) <= FOOT_Z) continue;
    for (let cx = 0; cx < CHUNK_COLS; cx += 1) {
      squares.push({ cx, cz, mesh: null, farCount: 0, all: 0, distance: Infinity });
    }
  }
  const state = { standing: 0, waiting: 0, hurry: false };
  let job: { readonly square: Square; readonly work: Generator<void, ChunkGeometry> } | null = null;
  let water: Mesh | null = null;
  let fog: Fog | null = null;
  let fogNear = 0;
  let fogFar = 0;

  function layWater(): Mesh {
    const shape = new Shape(0, 0, 10_000);
    for (const slab of seaSlabs()) shape.slab(...slab, WATER_Y, WATER, SKIN.plain);
    const mesh = new Mesh(shape.geometry(), materials.get('terrain'));
    mesh.position.set(0, 0, 10_000);
    mesh.receiveShadow = false;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return budget.addMergedStatic(
      'airport-water',
      mesh,
      'the Bay and the Pacific round the city and south of it',
    );
  }

  function finish(square: Square, built: ChunkGeometry): void {
    square.farCount = built.farCount;
    square.all = built.geometry.getAttribute('position').count;
    if (square.all === 0) {
      built.geometry.dispose();
      square.all = -1;
      return;
    }
    const mesh = new Mesh(built.geometry, materials.get('buildings'));
    mesh.position.set(chunkX(square.cx), 0, chunkZ(square.cz));
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    square.mesh = budget.addMergedStatic(
      `airport-land-${String(square.cx)}-${String(square.cz)}`,
      mesh,
      'a square of the peninsula',
    );
  }

  function drop(square: Square): void {
    if (square.mesh === null) return;
    budget.remove(`airport-land-${String(square.cx)}-${String(square.cz)}`);
    square.mesh.geometry.dispose();
    square.mesh = null;
    square.all = 0;
  }

  /** Distance from the camera to the nearest edge of a square. */
  function reach(square: Square, x: number, z: number): number {
    const minX = chunkX(square.cx);
    const minZ = Math.max(FOOT_Z, chunkZ(square.cz));
    const dx = Math.max(minX - x, 0, x - minX - CHUNK_M);
    const dz = Math.max(minZ - z, 0, z - chunkZ(square.cz) - CHUNK_M);
    return Math.hypot(dx, dz);
  }

  function next(within: number): Square | null {
    let best: Square | null = null;
    for (const square of squares) {
      if (square.all !== 0 || square.distance > within) continue;
      if (best === null || square.distance < best.distance) best = square;
    }
    return best;
  }

  function haze(scene: Scene, x: number, z: number): number {
    const now = scene.fog as Fog | null;
    if (now === null || !('far' in now)) return HAZE_FAR_M;
    if (now !== fog) {
      fog = now;
      fogNear = now.near;
      fogFar = now.far;
    }
    const view = 1 - smoothstep(VIEW.nearM, VIEW.farM, Math.hypot(x - VIEW.x, z - VIEW.z));
    const share = smoothstep(HAZE_FROM_Z, HAZE_TO_Z, z) * (1 - VIEW.keep * view);
    now.near = fogNear + (HAZE_NEAR_M - fogNear) * share;
    now.far = fogFar + (HAZE_FAR_M - fogFar) * share;
    return now.far;
  }

  return {
    state,
    update(world, x, z, camera, scene) {
      if (world !== 'city') {
        if (water !== null) water.visible = false;
        for (const square of squares) drop(square);
        job = null;
        fog = null;
        return;
      }
      const seen = haze(scene, x, z);
      water ??= layWater();
      water.visible = true;
      if (z < FOOT_Z - seen - 300) {
        for (const square of squares) drop(square);
        job = null;
        return;
      }
      const eyeX = camera.position.x;
      const eyeZ = camera.position.z;
      state.standing = 0;
      state.waiting = 0;
      const wanted = Math.min(seen + 350, KEEP_M - 200);
      state.hurry = false;
      for (const square of squares) {
        square.distance = Math.min(reach(square, x, z), reach(square, eyeX, eyeZ));
        const { mesh } = square;
        if (mesh === null) {
          if (square.all === 0 && square.distance < wanted) {
            state.waiting += 1;
            if (square.distance < HURRY_M) state.hurry = true;
          }
          continue;
        }
        if (square.distance > KEEP_M) {
          drop(square);
          continue;
        }
        state.standing += 1;
        mesh.visible = square.distance < seen;
        mesh.castShadow = square.distance < SHADOW_M;
        const count = square.distance < DETAIL_M ? square.all : square.farCount;
        if (mesh.geometry.drawRange.count !== count) mesh.geometry.setDrawRange(0, count);
      }
      if (state.waiting === 0 && job === null) return;
      const until = performance.now() + (state.hurry ? HURRY_MS : SLICE_MS);
      do {
        if (job === null) {
          const square = next(wanted);
          if (square === null) return;
          job = { square, work: buildChunk(ground, square.cx, square.cz) };
        }
        const step = job.work.next();
        if (step.done === true) {
          finish(job.square, step.value);
          job = null;
        }
      } while (performance.now() < until);
    },
    dispose() {
      for (const square of squares) drop(square);
      if (water !== null) {
        budget.remove('airport-water');
        water.geometry.dispose();
      }
      if (fog !== null) {
        fog.near = fogNear;
        fog.far = fogFar;
      }
    },
  };
}
