/** Puts a car's four wheels on the street, whatever slope it is on. */

import { clamp } from '../core/math.js';
import type { Car } from '../traffic/driving.js';

const MOST_SLOPE = 0.5;
const MOST_BANK = 0.3;
/** One wheel this far over the other is a wall or a roof under it, and no street. */
const ROOF_M = 1.4;
const TURN_LEAN = 0.011;

/** @param isAtOnce For one that has only just been put there. */
export function standOnStreet(
  car: Car,
  heightAt: (x: number, z: number) => number,
  deltaS: number,
  isAtOnce = false,
): void {
  const { x, z, headingRad, spec } = car;
  const fx = Math.sin(headingRad);
  const fz = Math.cos(headingRad);
  const half = spec.wheelBaseM / 2;
  const middle = heightAt(x, z);
  /** What is under a wheel, or the level of the middle where a house leans over it. */
  const under = (atX: number, atZ: number): number => {
    const y = heightAt(atX, atZ);
    return Math.abs(y - middle) > ROOF_M ? middle : y;
  };
  const front = under(x + fx * half, z + fz * half);
  const back = under(x - fx * half, z - fz * half);
  const left = under(x + fz * spec.trackM, z - fx * spec.trackM);
  const right = under(x - fz * spec.trackM, z + fx * spec.trackM);
  const ease = isAtOnce ? 1 : 1 - Math.exp(-deltaS * 14);
  const y = (front + back) / 2;
  // Past a car's height it has been moved, not driven.
  car.y = isAtOnce || Math.abs(y - car.y) > 3 ? y : car.y + (y - car.y) * ease;
  const rise = clamp((front - back) / spec.wheelBaseM, -MOST_SLOPE, MOST_SLOPE);
  const bank = clamp((left - right) / (spec.trackM * 2), -MOST_BANK, MOST_BANK);
  car.pitchRad += (-Math.atan(rise) - car.pitchRad) * ease;
  car.bankRad += (Math.atan(bank) - car.bankRad) * ease;
  const dive = clamp(car.accelMps2 * -0.008, -0.03, 0.05);
  car.diveRad += (dive - car.diveRad) * (1 - Math.exp(-deltaS * 7));
  const lean = clamp(car.steerRad * car.speedMps * car.speedMps * TURN_LEAN * 0.12, -0.06, 0.06);
  car.rollRad += (lean - car.rollRad) * (1 - Math.exp(-deltaS * 6));
}
