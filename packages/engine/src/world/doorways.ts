/**
 * Where people come out of buildings, for whatever puts things down on a pavement.
 *
 * Shops and cafés are known from the start. The buildings with companies in them come from a file
 * that arrives later, so whoever keeps a place asks for the list again each time it is a new one.
 */

import { HOME_DOOR } from '../home/site.js';
import { DOORS } from '../places/doors.js';

export interface Doorway {
  readonly x: number;
  readonly z: number;
  /** Out of the wall. */
  readonly headingRad: number;
}

/** A door and its frame, and the way to it from the kerb and a little beyond. */
const ACROSS_M = 1.7;
const OUT_M = 4.5;

const SHOPS: readonly Doorway[] = Object.freeze([
  ...DOORS.filter(({ world }) => world === 'city'),
  HOME_DOOR,
]);
let known: readonly Doorway[] = SHOPS;

/** The same list until a door is added or goes. */
export function doorways(): readonly Doorway[] {
  return known;
}

/** Every door that is not a shop's or the player's own, in place of whatever was said before. */
export function setOfficeDoorways(offices: readonly Doorway[]): void {
  known = offices.length === 0 ? SHOPS : [...SHOPS, ...offices];
}

/** Whether something there would stand between a door and whoever is on the way to it. */
export function isInDoorway(x: number, z: number): boolean {
  return known.some((door) => {
    const [dx, dz] = [x - door.x, z - door.z];
    if (Math.abs(dx) > 6 || Math.abs(dz) > 6) return false;
    const [sin, cos] = [Math.sin(door.headingRad), Math.cos(door.headingRad)];
    const out = dx * sin + dz * cos;
    return out > -0.5 && out < OUT_M && Math.abs(dx * cos - dz * sin) < ACROSS_M;
  });
}
