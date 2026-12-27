/** Whether the player's car is about to hit somebody, or just has. */

export interface Ride {
  readonly kind: 'car' | 'bike';
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
  readonly speedMps: number;
}

const HALF_WIDTH_M = Object.freeze({ car: 0.95, bike: 0.32 });
const HALF_LENGTH_M = Object.freeze({ car: 2.25, bike: 0.9 });
const BODY_RADIUS_M = 0.28;
/** Slower than this it is a nudge, and they are simply in the way. */
export const HURTS_MPS = 2.4;
const FRIGHTENS_MPS = 5;
const NOTICE_S = 0.95;
const TOO_CLOSE_M = 0.8;

/** Whether a body at x, z is inside the ride, or was passed over since `deltaS` ago. */
export function isStruck(ride: Ride, x: number, z: number, deltaS: number): boolean {
  if (Math.abs(ride.speedMps) < HURTS_MPS) return false;
  const sin = Math.sin(ride.headingRad);
  const cos = Math.cos(ride.headingRad);
  const dx = x - ride.x;
  const dz = z - ride.z;
  const ahead = dx * sin + dz * cos;
  const aside = dx * cos - dz * sin;
  if (Math.abs(aside) > HALF_WIDTH_M[ride.kind] + BODY_RADIUS_M) return false;
  const swept = ride.speedMps * deltaS;
  const reach = HALF_LENGTH_M[ride.kind] + BODY_RADIUS_M;
  return ahead < reach - Math.min(0, swept) && ahead > -reach - Math.max(0, swept);
}

/**
 * Which way to jump: +1 for the ride's left (its heading turned towards +x), -1 for its right,
 * and 0 when there is nothing to jump from.
 */
export function dodgeSide(ride: Ride, x: number, z: number): -1 | 0 | 1 {
  const speed = Math.abs(ride.speedMps);
  if (speed < FRIGHTENS_MPS) return 0;
  const way = Math.sign(ride.speedMps);
  const sin = Math.sin(ride.headingRad) * way;
  const cos = Math.cos(ride.headingRad) * way;
  const dx = x - ride.x;
  const dz = z - ride.z;
  const ahead = dx * sin + dz * cos - HALF_LENGTH_M[ride.kind];
  if (ahead < 0 || ahead > speed * NOTICE_S) return 0;
  const aside = dx * cos - dz * sin;
  if (Math.abs(aside) > HALF_WIDTH_M[ride.kind] + BODY_RADIUS_M + TOO_CLOSE_M) return 0;
  return aside * way >= 0 ? 1 : -1;
}
