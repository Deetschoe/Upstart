/** What the map draws on top of the land south of the model: the road, the airport, the names. */

import {
  PARK, REGION, STREETS_EW, STREETS_NS, STREETS, toWorld, type Street,
} from '../district/plan.js'; // prettier-ignore

import { LAND_MAX_Z, SEAM_Z } from './land.js';
import { createRoutes, FREEWAY_HALF } from './routes.js';
import { GARAGE, DOOR_Z, FRONT_X, RUNWAY_HALF, RUNWAYS } from './site.js';

export interface MapStroke {
  readonly points: readonly { readonly x: number; readonly z: number }[];
  readonly wideM: number;
}

export interface MapArea {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly colour: string;
}

export interface MapName {
  readonly text: string;
  readonly x: number;
  readonly z: number;
  /** Drawn only while the window is between these many metres across. */
  readonly fromM: number;
  readonly toM: number;
  readonly soft?: boolean;
}

export interface MapArt {
  readonly roads: readonly MapStroke[];
  readonly areas: readonly MapArea[];
  readonly names: readonly MapName[];
  readonly airport: { readonly x: number; readonly z: number };
}

const name = (text: string, x: number, z: number, toM: number, soft = false, fromM = 0): MapName =>
  Object.freeze({ text, x, z, fromM, toM, soft });

/** What somebody finds their way in the south Mission by. All of its streets would be a grey mesh. */
const SHOWN: ReadonlySet<string> = new Set(['Valencia', 'Dolores', 'Church', '18th', '20th']);

function stroke({ axis, at, half }: Street): MapStroke {
  const ends =
    axis === 'ns'
      ? [toWorld(at, 0), toWorld(at, STREETS.maxZ - STREETS.minZ)]
      : [toWorld(-700, at), toWorld(150, at)];
  return {
    points: ends.map(([x, z]) => ({ x, z: Math.max(z, REGION.minZ - 8) })),
    wideM: half * 2,
  };
}

/** The park, near enough to square with the map to be drawn so. */
function park(): MapArea {
  const [x, z] = toWorld((PARK.minU + PARK.maxU) / 2, (PARK.minV + PARK.maxV) / 2);
  const [halfX, halfZ] = [(PARK.maxU - PARK.minU) / 2, (PARK.maxV - PARK.minV) / 2];
  return { minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ, colour: '#8fb573' };
}

let art: MapArt | null = null;

/** Worked out the first time a map of the city is opened, then kept. */
export function mapArt(): MapArt {
  if (art !== null) return art;
  const routes = createRoutes();
  const green = park();
  art = Object.freeze({
    roads: Object.freeze([
      { points: routes.freeway.points, wideM: FREEWAY_HALF * 2 },
      { points: routes.ring.points, wideM: 16 },
      ...[...STREETS_NS, ...STREETS_EW].filter((each) => SHOWN.has(each.name)).map(stroke),
    ]),
    areas: Object.freeze([
      green,
      ...RUNWAYS.map((runway) => ({
        minX: runway.x - RUNWAY_HALF,
        maxX: runway.x + RUNWAY_HALF,
        minZ: runway.minZ,
        maxZ: runway.maxZ,
        colour: '#3c434d',
      })),
      { ...GARAGE, colour: '#8b919b' },
      {
        minX: FRONT_X,
        maxX: FRONT_X + 87,
        minZ: DOOR_Z - 80,
        maxZ: DOOR_Z + 80,
        colour: '#e8edf7',
      },
    ]),
    names: Object.freeze([
      name('Mission', -120, 1620, 9000, false, 2000),
      name('Dolores Park', (green.minX + green.maxX) / 2, (green.minZ + green.maxZ) / 2, 5000),
      name('Downtown', 2050, -1000, 9000, false, 2000),
      name('San Francisco', 300, -500, 40000, false, 9000),
      name('Daly City', -900, 3300, 14000),
      name('San Bruno Mountain', -100, 7200, 14000),
      name('South San Francisco', 700, 12400, 30000),
      name('US 101', 2050, 9300, 9000, true),
      name('Bay', 4600, 9000, 40000, true),
      name('Pacific', -3300, 9000, 40000, true),
    ]),
    airport: Object.freeze({ x: FRONT_X, z: DOOR_Z }),
  });
  return art;
}

/** Whether a point is on the added land's half of the world. */
export const isSouth = (z: number): boolean => z > SEAM_Z && z <= LAND_MAX_Z;
