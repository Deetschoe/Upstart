/** What the map draws on top of the land south of the model: the road, the airport, the names. */

import { PARK, toWorld } from '../district/plan.js';
import { FOOT_Z } from '../outer/ground.js';
import { LAND_MAX_Z } from './land.js';
import { BALBOA, MCLAREN } from './parkland.js';
import { createRoutes, FREEWAY_HALF } from './routes.js';
import { GARAGE, DOOR_Z, FRONT_X, RUNWAYS, TAXIWAYS, type Strip } from './site.js';
import { box, HALL, TERMINALS, toBlocker } from './terminals.js';

export interface MapStroke {
  readonly points: readonly { readonly x: number; readonly z: number }[];
  readonly wideM: number;
}

/** Something long and flat that is not a road: a runway lies at an angle to everything. */
export interface MapStrip extends MapStroke {
  readonly colour: string;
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
  readonly strips: readonly MapStrip[];
  readonly areas: readonly MapArea[];
  readonly names: readonly MapName[];
  readonly airport: { readonly x: number; readonly z: number };
}

const name = (text: string, x: number, z: number, toM: number, soft = false, fromM = 0): MapName =>
  Object.freeze({ text, x, z, fromM, toM, soft });

/** The park, near enough to square with the map to be drawn so. */
function park(): MapArea {
  const [x, z] = toWorld((PARK.minU + PARK.maxU) / 2, (PARK.minV + PARK.maxV) / 2);
  const [halfX, halfZ] = [(PARK.maxU - PARK.minU) / 2, (PARK.maxV - PARK.minV) / 2];
  return { minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ, colour: '#8fb573' };
}

const strip = ({ ax, az, bx, bz, half }: Strip, colour: string): MapStrip =>
  Object.freeze({
    points: Object.freeze([
      { x: ax, z: az },
      { x: bx, z: bz },
    ]),
    wideM: half * 2,
    colour,
  });

/** Every terminal with its piers, as somebody in a window seat sees it. */
const roofs = (): MapArea[] =>
  TERMINALS.flatMap((t) =>
    [box(0, HALL.gates, -HALL.half, HALL.half, 1), ...t.floors, ...t.wings].map((floor) => {
      const { minX, maxX, minZ, maxZ } = toBlocker(t, floor);
      return { minX, maxX, minZ, maxZ, colour: '#e8edf7' };
    }),
  );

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
    ]),
    strips: Object.freeze([
      ...TAXIWAYS.map((one) => strip(one, '#7a828d')),
      ...RUNWAYS.map((one) => strip(one, '#3c434d')),
    ]),
    areas: Object.freeze([green, { ...GARAGE, colour: '#8b919b' }, ...roofs()]),
    names: Object.freeze([
      name('Mission', -120, 1620, 9000, false, 2000),
      name('San Francisco', 300, -500, 40000, false, 9000),
      name('San Bruno Mountain', -1400, 10386, 30000),
      name(MCLAREN.name, 40, 6640, 9000, true),
      name(BALBOA.name, -2290, 6090, 5000, true),
      name('South San Francisco', 700, 12400, 30000),
    ]),
    airport: Object.freeze({ x: FRONT_X, z: DOOR_Z }),
  });
  return art;
}

/** Whether a point is on the added land's half of the world. */
export const isSouth = (z: number): boolean => z > FOOT_Z && z <= LAND_MAX_Z;
