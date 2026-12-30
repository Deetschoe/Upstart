/**
 * The corner of 20th and Lexington, where Garden Creamery is: which house it has, and where its
 * front stands. The house was planned as one of Lexington's, so the shop goes into the side wall
 * of it that looks at 20th Street, and round the corner as far as the house does.
 */

import type { Lot } from '../district/plan.js';
import type { House } from '../district/place.js';

/** The south-west corner of the house, in the plan's metres. */
export const CORNER = Object.freeze({ u: 75.4, v: 394.4 });
/** How much of the wall on 20th Street is the shop's. */
export const CORNER_WIDE_M = 7.4;
/** All of the house, not only the shop: watermelon. */
export const CORNER_HEX = 0xe2606f;

export const isCorner = ({ street, corners }: Lot): boolean => {
  const [u, v] = corners[0] ?? [0, 0];
  return street === 'Lexington' && Math.hypot(u - CORNER.u, v - CORNER.v) < 0.5;
};

/** The stretch of the wall on 20th Street that the shop has, in the city's metres. */
export function cornerWall({ corners }: House): {
  readonly x: number;
  readonly z: number;
  readonly yawRad: number;
} | null {
  const [a, , , d] = corners;
  if (a === undefined || d === undefined) return null;
  const long = Math.hypot(d[0] - a[0], d[1] - a[1]);
  const [dx, dz] = [(d[0] - a[0]) / long, (d[1] - a[1]) / long];
  const half = CORNER_WIDE_M / 2;
  return { x: a[0] + dx * half, z: a[1] + dz * half, yawRad: Math.atan2(-dz, dx) };
}
