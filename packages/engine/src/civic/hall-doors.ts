/** Where City Hall is gone into, and the steps on Polk Street as feet find them. */

import type { WallFoot } from '../places/doors.js';

/** The marble floor under the dome, in world heights. The landing on Polk Street is level with it. */
export const MARBLE_Y = 26.29;

export interface HallDoor extends WallFoot {
  readonly id: 'polk' | 'van-ness';
  /** Of the deck in front of it. Left out, the pavement of the street comes up to the door. */
  readonly groundY?: number;
}

/** How far the axis of the building is turned from east. */
export const TURN_RAD = (9.1 * Math.PI) / 180;
const [COS, SIN] = [Math.cos(TURN_RAD), Math.sin(TURN_RAD)];
/** The middle of the dome, and how far the two fronts are from it. */
export const DOME = Object.freeze({ x: -6, z: -43.3 });
const POLK_M = 47.5;
const VAN_NESS_M = 50.3;

export const HALL_DOORS: readonly HallDoor[] = Object.freeze([
  Object.freeze({
    id: 'polk' as const,
    x: DOME.x + POLK_M * COS,
    z: DOME.z - POLK_M * SIN,
    headingRad: Math.atan2(COS, -SIN),
    groundY: MARBLE_Y,
  }),
  Object.freeze({
    id: 'van-ness' as const,
    x: DOME.x - VAN_NESS_M * COS,
    z: DOME.z + VAN_NESS_M * SIN,
    headingRad: Math.atan2(-COS, SIN),
  }),
]);

/** As `steps` in `world/landmarks/city-hall.ts` builds them. */
export const POLK_STEPS = Object.freeze({
  count: 13,
  tread: 0.36,
  rise: 0.155,
  landing: 2.2,
  half: 10.8,
});

/**
 * The top of the step under a point, or `null` beside the stairs. The grid the rest of the city is
 * walked on has one height for every two metres, which is five of these steps at a time.
 */
export function polkStepAt(x: number, z: number): number | null {
  const [dx, dz] = [x - DOME.x, z - DOME.z];
  const { count, tread, rise, landing, half } = POLK_STEPS;
  const out = dx * COS - dz * SIN - POLK_M;
  if (out < -0.2 || out > landing + (count - 1) * tread) return null;
  const step = Math.max(0, Math.ceil((out - landing) / tread));
  if (Math.abs(dx * SIN + dz * COS) > half) return null;
  return MARBLE_Y - step * rise;
}
