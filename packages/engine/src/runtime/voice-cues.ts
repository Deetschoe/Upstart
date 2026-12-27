/** Which things that happen to the player are worth a word, and which are not worth breath. */

/** A car's middle this close is its door mirror going past an elbow. */
const NEAR_MISS_M = 1.75;
const NEAR_MISS_MPS = 5;
/** About a storey and a half. */
const HARD_LANDING_MPS = 9;
const REAL_CRASH_MPS = 7;
const WORTH_NOTICING_DOLLARS = 20;

interface Passing {
  readonly x: number;
  readonly z: number;
  readonly speedMps: number;
}

export function isNearMiss(cars: readonly Passing[], x: number, z: number): boolean {
  return cars.some(
    (car) =>
      Math.abs(car.speedMps) > NEAR_MISS_MPS && Math.hypot(car.x - x, car.z - z) < NEAR_MISS_M,
  );
}

export function isHardLanding(fallingMps: number): boolean {
  return fallingMps > HARD_LANDING_MPS;
}

export function isRealCrash(shedMps: number): boolean {
  return shedMps > REAL_CRASH_MPS;
}

/** @returns A listener for the wallet that calls back when a sum worth having comes in. */
export function watchIncome(startDollars: number, onIncome: () => void): (now: number) => void {
  let before = startDollars;
  return (now) => {
    const gained = now - before;
    before = now;
    if (gained >= WORTH_NOTICING_DOLLARS) onIncome();
  };
}
