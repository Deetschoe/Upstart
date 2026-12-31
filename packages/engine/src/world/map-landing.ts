/** Where somebody comes down who asked the map to be at one of its places. */

import { bayLanding } from '../freeway/bay-landing.js';
import { beside, STAND_M } from '../places/doors.js';
import type { MapPin } from '../ui/map-pins.js';
import { findDoorLanding, findLanding, type Landing, type LandingGround } from './sf-landing.js';

/**
 * @param airport Where a trip to the airport ends, which is laid out for being put down in.
 * @returns `null` where there is nothing to stand on for a very long way.
 */
export function landingFor(
  pin: MapPin,
  ground: LandingGround,
  airport: Landing | null,
): Landing | null {
  const { x, z, headingRad, stand } = pin;
  const ready = pin.kind === 'airport' ? airport : (stand ?? null);
  // The ground there is known to be good, but somebody may have built or parked on it since.
  if (ready !== null) {
    return ground.isBlocked(ready.x, ready.z)
      ? findLanding(ground, ready.x, ready.z, stand === undefined ? undefined : { x, z })
      : { x: ready.x, z: ready.z, headingRad: ready.headingRad };
  }
  // Out there is one place to stand, and decks high over the water all round it.
  const onIsland = bayLanding(x, z, ground.isBlocked);
  if (onIsland !== null) return onIsland;
  // Beside a friend, and looking at them.
  if (pin.kind === 'friend') return findLanding(ground, x, z, { x, z });
  if (headingRad === undefined) return findLanding(ground, x, z);
  // A pin is where somebody stands who opens the door, and the door is behind that.
  return findDoorLanding(ground, { ...beside({ x, z, headingRad }, 0, -STAND_M), headingRad });
}
