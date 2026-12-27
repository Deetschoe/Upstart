/** Where to put somebody who comes out of a door, when something may be parked in front of it. */

import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import { pushOut, type Blocker } from '../world/blockers.js';
import { beside, type WallFoot } from './doors.js';

const OUTSIDE_M = 1.35;
/** Half a car, and half of somebody getting out of its way. */
const CAR = Object.freeze({ halfWide: 1.35, halfLong: 2.7 });
const BODY_M = 0.3;
const REACH_M = 8;
/** More of a step than this and it is not the same pavement. */
const STEP_M = 0.6;

/**
 * In front of the door, or beside whatever has been parked there in the meantime. `alongM` is
 * where in the doorway the player walked, and `solid` whatever else stands there.
 */
export function freeSpot(
  door: WallFoot,
  alongM: number,
  car: WorldFrame['car'],
  host: Pick<WorldHost, 'moversNear' | 'streetAt'>,
  collectSolid: (x: number, z: number, radiusM: number, out: Blocker[]) => void,
): { x: number; z: number } {
  const solid: Blocker[] = [];
  host.moversNear?.(door.x, door.z, REACH_M, solid);
  collectSolid(door.x, door.z, REACH_M, solid);
  const inFront = beside(door, 0, OUTSIDE_M);
  const streetY = host.streetAt(inFront.x, inFront.z);
  for (const [side, out] of [
    [alongM, OUTSIDE_M],
    [0.9, OUTSIDE_M],
    [-0.9, OUTSIDE_M],
    [0, 2.1],
    [2.4, 1.5],
    [-3, 1.5],
    [3.6, 1.5],
    [-4.2, 1.5],
  ] as const) {
    const spot = beside(door, side, out);
    if (Math.abs(host.streetAt(spot.x, spot.z) - streetY) > STEP_M) continue;
    if (solid.some((box) => pushOut(spot.x, spot.z, BODY_M, box) !== null)) continue;
    if (car !== null) {
      const [sin, cos] = [Math.sin(car.headingRad), Math.cos(car.headingRad)];
      const [dx, dz] = [spot.x - car.x, spot.z - car.z];
      const wide = Math.abs(dx * cos - dz * sin);
      const long = Math.abs(dx * sin + dz * cos);
      if (wide < CAR.halfWide && long < CAR.halfLong) continue;
    }
    return spot;
  }
  return beside(door, alongM, OUTSIDE_M);
}
