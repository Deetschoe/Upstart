/** Where each of the four in a car sits. The numbers are those of `car-seats.ts` in shared. */

import { WHEEL, type FriendRideKind } from '@upstart/shared';

import { CABINS } from '../traffic/handling.js';
import { OWN_CABIN, SEAT_HIP_Y_M, type Cabin } from './seat-fit.js';
import { DRIVER_SEAT_OFFSET } from './vehicle.js';

/** From one row to the next: knees, and the back of the seat in front of them. */
const ROW_M = 0.8;
/** With a tailgate that slopes, which comes down right behind their heads. */
const CLOSE_ROW_M = 0.66;
/** Nobody but the driver needs to reach a pedal. */
const LEGS_IN_M = 0.16;

type CarKind = Exclude<FriendRideKind, 'bike' | 'cyclist'>;

/** What two wheels have none of. */
export const isCarKind = (kind: FriendRideKind): kind is CarKind =>
  kind !== 'bike' && kind !== 'cyclist';

function rowOf(driver: Cabin, rowM = ROW_M): readonly Cabin[] {
  return [0, 1, 2, 3].map((seat) => {
    if (seat === WHEEL) return driver;
    const back = seat > 1 ? rowM : 0;
    return Object.freeze({
      ...driver,
      seatX: seat % 2 === 0 ? driver.seatX : -driver.seatX,
      hipZ: driver.hipZ - back,
      pedalsZ: driver.pedalsZ - back - LEGS_IN_M,
      wheel: null,
    });
  });
}

/** One object to a seat for good: how a body is folded into it is remembered by that. */
const SEATS: Readonly<Record<CarKind, readonly Cabin[]>> = Object.freeze({
  car: rowOf(OWN_CABIN, CLOSE_ROW_M),
  sedan: rowOf(CABINS.sedan),
  hatch: rowOf(CABINS.hatch, CLOSE_ROW_M),
  pickup: rowOf(CABINS.pickup),
  van: rowOf(CABINS.van),
  truck: rowOf(CABINS.truck),
  bus: rowOf(CABINS.bus),
});

export function cabinAt(kind: CarKind, seat: number): Cabin {
  return SEATS[kind][seat] ?? SEATS[kind][WHEEL] ?? OWN_CABIN;
}

/** Where whoever sits there has their feet, as the game places a body, in the car's own space. */
export function bodyAt(
  kind: CarKind,
  seat: number,
): { readonly x: number; readonly y: number; readonly z: number } {
  // The player's own car is older than the cabins, and its driver is where they always were.
  if (kind === 'car' && seat === WHEEL) return DRIVER_SEAT_OFFSET;
  const { seatX, hipY, hipZ } = cabinAt(kind, seat);
  return { x: seatX, y: hipY - SEAT_HIP_Y_M, z: hipZ };
}
