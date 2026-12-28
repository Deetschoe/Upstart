/** The ground of the peninsula with its roads on: one answer for the feet, the wheels and the map. */

import type { LandSurface } from '../world/sf-landing.js';

import { createLand, gridHeight, SEAM_Z, GRID_Z0, WATER_Y, type Land } from './land.js';
import { createFences, type Fences } from './barriers.js';
import { createRoutes, type Routes } from './routes.js';
import { padAt } from './site.js';
import {
  createTown,
  STREET_DX,
  STREET_DZ,
  STREET_HALF,
  STREET_LIFT,
  STREET_X0,
  STREET_Z0,
  streetX,
  type Town,
} from './town.js';

/** Extra height over the model's own surface, whose triangles are finer than our samples of it. */
const OVER_MODEL_M = 0.22;
const JOIN_TOP_Z = 1812;
/** The lattice lines that start on the model, in the order of `land.streetJoins`. */
export const JOINED_STREETS = Object.freeze([0, 20] as const);

/** How far a road that began on the model still floats, falling to nothing over the first cell. */
export function overModel(z: number): number {
  return z <= SEAM_Z
    ? OVER_MODEL_M
    : z >= GRID_Z0
      ? 0
      : (OVER_MODEL_M * (GRID_Z0 - z)) / (GRID_Z0 - SEAM_Z);
}

export interface Ground {
  readonly land: Land;
  readonly routes: Routes;
  readonly town: Town;
  readonly fences: Fences;
  /** What is stood on, or `null` on the model's side of the seam. */
  heightAt(x: number, z: number): number | null;
  /** What it is, or `null` on the model's side of the seam. */
  surfaceAt(x: number, z: number): LandSurface | null;
}

/** How far a point is from the nearest of a row of streets. */
function fromLine(value: number, first: number, apart: number): number {
  const at = (value - first) / apart;
  return Math.abs(at - Math.round(at)) * apart;
}

export function createGround(): Ground {
  const routes = createRoutes();
  const land = createLand(routes.grade);
  const town = createTown(land, routes);

  function onModel(x: number, z: number): number | null {
    if (z < JOIN_TOP_Z) return null;
    const road = routes.near(x, z);
    if (road !== null && road.distance <= road.half) {
      return joined(land.freewayJoin, x, z, road.route.lift);
    }
    for (let n = 0; n < JOINED_STREETS.length; n += 1) {
      const grid = land.streetJoins[n];
      if (grid !== undefined && Math.abs(x - streetX(JOINED_STREETS[n] ?? 0)) <= STREET_HALF) {
        return joined(grid, x, z, STREET_LIFT);
      }
    }
    return null;
  }

  return {
    land,
    routes,
    town,
    fences: createFences(land, routes, town),
    heightAt(x, z) {
      if (z < SEAM_Z) return onModel(x, z);
      const ground = land.groundAt(x, z);
      const road = routes.near(x, z);
      if (road !== null && road.distance <= road.half) {
        return ground + road.route.lift + (road.route.id === 'freeway' ? overModel(z) : 0);
      }
      const pad = padAt(x, z);
      if (pad !== null) return ground + pad.lift;
      if (!town.streetAt(x, z)) return ground;
      const joins =
        z < GRID_Z0 && JOINED_STREETS.some((i) => Math.abs(x - streetX(i)) <= STREET_HALF);
      return ground + STREET_LIFT + (joins ? overModel(z) : 0);
    },
    surfaceAt(x, z) {
      if (z < SEAM_Z) return null;
      const road = routes.near(x, z);
      if (road !== null && road.distance <= road.half) {
        return road.route.id === 'ring' ? 'road' : 'freeway';
      }
      if (padAt(x, z) !== null) return 'yard';
      if (land.groundAt(x, z) < WATER_Y) return 'sea';
      if (!town.streetAt(x, z)) return 'yard';
      const isTar =
        fromLine(x, STREET_X0, STREET_DX) <= STREET_HALF ||
        fromLine(z, STREET_Z0, STREET_DZ) <= STREET_HALF;
      return isTar ? 'road' : 'pavement';
    },
  };
}

function joined(grid: Land['freewayJoin'], x: number, z: number, lift: number): number {
  return gridHeight(grid, x, z) + lift + OVER_MODEL_M;
}
