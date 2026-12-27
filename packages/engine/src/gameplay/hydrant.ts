/**
 * How a broken fire hydrant runs: at once and full, for most of half a minute, and then the city
 * turns the main off and it sinks back into the hole. Nothing here draws.
 */

import { clamp, inverseLerpClamped } from '../core/math.js';

export const JET_S = 26;
/** From here on it is being turned off. */
const FAILS_AT_S = 19;
const GRAVITY = 9.81;
/** At full pressure. Nine metres up, which is over the second floor. */
const JET_MPS = 13.4;

/** `0`–`1`, and a little over in the first moment, when what was in the pipe comes out as well. */
export function jetPressure(ageS: number): number {
  if (ageS < 0 || ageS >= JET_S) return 0;
  const start = inverseLerpClamped(0, 0.18, ageS);
  const burst = 1 + 0.16 * Math.exp(-ageS * 1.6);
  const left = 1 - inverseLerpClamped(FAILS_AT_S, JET_S, ageS);
  // It coughs as the pressure goes.
  const cough = left < 1 ? 0.82 + 0.18 * Math.sin(ageS * 9) * Math.sin(ageS * 3.7) : 1;
  return start * burst * Math.sqrt(left) * cough;
}

export function jetSpeedMps(pressure: number): number {
  return JET_MPS * Math.max(0, pressure);
}

export function jetHeightM(pressure: number): number {
  const speed = jetSpeedMps(pressure);
  return (speed * speed) / (2 * GRAVITY);
}

/** How far the street is wet round it, at an age. It is still wet for a while after. */
export function puddleM(ageS: number): number {
  return 4.4 * (1 - Math.exp(-Math.max(0, ageS) / 7));
}
export const DRY_S = JET_S + 22;
export function wetness(ageS: number): number {
  return clamp(ageS / 1.5, 0, 1) * (1 - inverseLerpClamped(JET_S, DRY_S, ageS));
}
