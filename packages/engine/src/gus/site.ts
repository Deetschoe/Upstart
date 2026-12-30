/**
 * Where Gus's stands: the front of the building at 1101 4th Street, on the corner of Channel.
 *
 * Everything about the shop follows from the two ends of its front. When the building moves, these
 * two points move with it and nothing else has to.
 */

import { beside, type WallFoot } from '../places/wall-foot.js';

interface End {
  readonly x: number;
  readonly z: number;
  /** The pavement there. */
  readonly y: number;
}

/** The foot of the wall, as somebody looking at it from 4th Street has it: left, then right. */
export const GUS_WALL: { readonly left: End; readonly right: End } = Object.freeze({
  left: Object.freeze({ x: 2441.78, z: 531.15, y: 6.33 }),
  right: Object.freeze({ x: 2443.14, z: 545.08, y: 6.86 }),
});

export interface Front {
  readonly door: WallFoot;
  readonly widthM: number;
  /** How far the pavement climbs for every metre along the front. */
  readonly slope: number;
}

export function frontOf({ left, right }: typeof GUS_WALL): Front {
  const [dx, dz] = [right.x - left.x, right.z - left.z];
  const widthM = Math.hypot(dx, dz);
  return Object.freeze({
    door: Object.freeze({
      x: (left.x + right.x) / 2,
      z: (left.z + right.z) / 2,
      headingRad: Math.atan2(-dz, dx),
    }),
    widthM,
    slope: (right.y - left.y) / widthM,
  });
}

export const GUS_FRONT = frontOf(GUS_WALL);
export const GUS_DOOR = GUS_FRONT.door;

/** The pavement so far along the front, from the doorstep up. */
export const pavementAt = (alongM: number): number => GUS_FRONT.slope * alongM;

/** On the pavement, `alongM` from the door and `outM` from the wall. */
export const outside = (alongM: number, outM: number): { x: number; z: number } =>
  beside(GUS_DOOR, alongM, outM);
