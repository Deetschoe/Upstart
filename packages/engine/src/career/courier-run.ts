/**
 * A courier shift: a few things on your back, a few doors in the city, in any order.
 *
 * Pure rules. The clock is generous, and running past it makes a delivery late, not lost: late
 * is worth half, and only after half as much time again does the company stop waiting.
 */

import type { CourierDrop, CourierJob, WorkResult } from './contract.js';

/** From the middle of a door. Wide enough for somebody who parks badly. */
export const DROP_REACH_M = 4;
/** After this many times the clock, whatever is left goes back. */
const WAITS_FOR = 1.5;
const LATE_POINTS = 0.5;

export interface CourierSpot {
  readonly x: number;
  readonly z: number;
}

export interface Parcel {
  readonly drop: CourierDrop;
  readonly state: 'carried' | 'delivered' | 'late';
}

export interface CourierRun {
  readonly parcels: readonly Parcel[];
  /** What is still being carried, in the order the job gave. The first is where to go next. */
  readonly carried: readonly CourierDrop[];
  /** Below zero once it is late. */
  readonly leftS: number;
  readonly result: WorkResult | null;
  step(deltaS: number): void;
  deliver(dropId: string): boolean;
  /** Gives it up. The result says what was delivered. */
  leave(): WorkResult;
}

export function createCourierRun(job: CourierJob): CourierRun {
  const parcels: { readonly drop: CourierDrop; state: Parcel['state'] }[] = job.drops.map(
    (drop) => ({ drop, state: 'carried' }),
  );
  let leftS = job.timeS;
  let result: WorkResult | null = null;

  const count = (state: Parcel['state']): number =>
    parcels.filter((parcel) => parcel.state === state).length;

  const end = (): WorkResult => {
    const [onTime, late] = [count('delivered'), count('late')];
    const total = parcels.length;
    const when = late === 0 ? '' : `, ${String(late)} late`;
    result = Object.freeze({
      shiftId: job.shiftId,
      finished: onTime + late === total,
      score: total === 0 ? 0 : (onTime + late * LATE_POINTS) / total,
      detail: `delivered ${String(onTime + late)} of ${String(total)}${when}`,
    });
    return result;
  };
  if (parcels.length === 0) end();

  return {
    parcels,
    get carried() {
      return parcels.filter(({ state }) => state === 'carried').map(({ drop }) => drop);
    },
    get leftS() {
      return leftS;
    },
    get result() {
      return result;
    },
    step(deltaS): void {
      if (result !== null) return;
      leftS -= deltaS;
      if (leftS <= -job.timeS * (WAITS_FOR - 1)) end();
    },
    deliver(dropId): boolean {
      const parcel = parcels.find(({ drop }) => drop.id === dropId);
      if (result !== null || parcel?.state !== 'carried') return false;
      parcel.state = leftS >= 0 ? 'delivered' : 'late';
      if (count('carried') === 0) end();
      return true;
    },
    leave: () => result ?? end(),
  };
}

/** The nearest thing carried that belongs at a door within reach, or `null`. */
export function dropWithin(
  carried: readonly CourierDrop[],
  at: CourierSpot,
  placeOf: (drop: CourierDrop) => CourierSpot | null,
  reachM = DROP_REACH_M,
): CourierDrop | null {
  let nearest: CourierDrop | null = null;
  let nearestM = reachM;
  for (const drop of carried) {
    const place = placeOf(drop);
    if (place === null) continue;
    const away = Math.hypot(place.x - at.x, place.z - at.z);
    // The first of two for one door, so that they go in the order they are listed.
    if (away < nearestM) [nearest, nearestM] = [drop, away];
  }
  return nearest;
}
