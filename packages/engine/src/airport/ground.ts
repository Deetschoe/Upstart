/** The ground of the peninsula with its roads on: one answer for the feet, the wheels and the map. */

import type { LandSurface } from '../world/sf-landing.js';

import { FOOT_Z } from '../outer/ground.js';

import { createLand, WATER_Y, type Land } from './land.js';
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
  type Town,
} from './town.js';

export interface Ground {
  readonly land: Land;
  readonly routes: Routes;
  readonly town: Town;
  readonly fences: Fences;
  /** What is stood on, or `null` in the city, which has a ground of its own. */
  heightAt(x: number, z: number): number | null;
  /** What it is, or `null` in the city, which has a ground of its own. */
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

  return {
    land,
    routes,
    town,
    fences: createFences(land, routes, town),
    heightAt(x, z) {
      if (z < FOOT_Z) return null;
      const ground = land.groundAt(x, z);
      const road = routes.near(x, z);
      if (road !== null && road.distance <= road.half) {
        return ground + road.route.lift;
      }
      const pad = padAt(x, z);
      if (pad !== null) return ground + pad.lift;
      return town.streetAt(x, z) ? ground + STREET_LIFT : ground;
    },
    surfaceAt(x, z) {
      if (z < FOOT_Z) return null;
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
