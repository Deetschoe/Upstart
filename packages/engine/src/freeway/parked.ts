/**
 * The cars that are parked under the freeways, of the hundreds there are those near the player. They
 * are drawn with the cars on the decks, so this keeps a fixed number of them up to date.
 */

import type { DrawnCar } from './cars.js';
import { lots, parkedIn, type Parked } from './lots.js';

/** As many as fill the lots one can see into at a time. */
export const POOL = 170;
const SEEN_M = 230;
/** The nearest are looked for again after so much of a way. */
const MOVED_M = 8;
const HIGH_M = 15;
const CLOSE_M = 90;

export interface ParkedPool {
  readonly cars: readonly DrawnCar[];
  look(x: number, y: number, z: number): void;
}

export function parkedPool(): ParkedPool {
  const all = parkedIn(lots());
  const cars = Array.from({ length: Math.min(POOL, all.length) }, () => ({
    kind: 'sedan' as DrawnCar['kind'],
    look: 0,
    x: 0,
    y: 0,
    z: 0,
    headingRad: 0,
    pitchRad: 0,
    spinRad: 0,
    mps: 0,
    accelMps2: 0,
    isAway: true,
    plainer: 1.8,
  }));
  const slotOf = new Map<Parked, (typeof cars)[number]>();
  const last = { x: Infinity, z: Infinity };
  return {
    cars,
    look(x, y, z): void {
      if (Math.hypot(x - last.x, z - last.z) < MOVED_M) return;
      last.x = x;
      last.z = z;
      const wanted = all
        .map((one) => [Math.hypot(one.x - x, one.z - z), one] as const)
        .filter(([away, one]) => away < (y - one.y > HIGH_M ? CLOSE_M : SEEN_M))
        .sort(([a], [b]) => a - b)
        .slice(0, cars.length)
        .map(([, one]) => one);
      const keep = new Set(wanted);
      for (const [one, car] of slotOf) {
        if (keep.has(one)) continue;
        car.isAway = true;
        slotOf.delete(one);
      }
      const free = cars.filter(({ isAway }) => isAway);
      for (const one of wanted) {
        if (slotOf.has(one)) continue;
        const car = free.pop();
        if (car === undefined) return;
        Object.assign(car, one, { isAway: false });
        slotOf.set(one, car);
      }
    },
  };
}
