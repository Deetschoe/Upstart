/**
 * The drunk camera: a horizon that will not stay level.
 *
 * Being drunk already changes the gait and the top speed, and both of those are things you
 * watch happen to somebody else on screen. This is the half the player is inside — the world
 * tips, drifts and breathes, and steering through a doorway stops being free. It is the
 * cheapest possible version of that: four sine sums, no post-processing pass, no render
 * target, and therefore no frame cost worth measuring.
 *
 * **Sums of sines at frequencies with no common factor**, rather than noise. Three reasons.
 * It is a pure function of `(elapsedS, drunkenness)`, so it is testable in Node and identical
 * on every machine. It is C-infinity smooth, so there is no frame where the camera jerks. And
 * the incommensurate periods mean the pattern does not audibly loop the way a single sine or
 * a short noise table does — the shortest exact repeat is several minutes, which is longer
 * than any bender the decay rate allows.
 *
 * Roll is the strongest term on purpose. The vestibular cue people read as "drunk" is the
 * horizon not being level; yaw and pitch on their own read as a camera fault. FOV is the
 * quietest and matters the most for the last bit of it — the room breathing in and out is
 * what makes it queasy rather than merely wobbly.
 */

import { clamp } from '../core/math.js';

/** Everything the drunk camera adds, all zero when sober. */
export interface DizzySway {
  /** Added to the arm's yaw. Movement direction is deliberately *not* affected. */
  readonly yawRad: number;
  /** Added to the arm's pitch. */
  readonly pitchRad: number;
  /** Roll about the view axis — the horizon tipping, which is the term that sells it. */
  readonly rollRad: number;
  /** Added to the camera's field of view, degrees. The room breathing. */
  readonly fovDeg: number;
}

export const NO_SWAY: DizzySway = Object.freeze({
  yawRad: 0,
  pitchRad: 0,
  rollRad: 0,
  fovDeg: 0,
});

/**
 * Peak roll at full drunkenness, radians. 0.105 is about 6°.
 *
 * Found by the two failure modes either side of it. Below ~3° it reads as a camera that has
 * not been damped properly rather than as a player who cannot stand up. Above ~9° the horizon
 * leaves the screen edges often enough to be genuinely unpleasant to look at for the three
 * minutes a full drink now lasts — and a mechanic the player turns off by not using it is not
 * a mechanic.
 */
export const DIZZY_MAX_ROLL_RAD = 0.105;

/** Peak yaw drift, radians — about 3.4°. Under the roll: this is drift, not aim. */
export const DIZZY_MAX_YAW_RAD = 0.06;

/** Peak pitch drift, radians. Half the yaw: a horizon that bobs vertically reads as nausea. */
export const DIZZY_MAX_PITCH_RAD = 0.03;

/** Peak field-of-view swing, degrees, either side of the camera's own. */
export const DIZZY_MAX_FOV_DEG = 3.5;

/**
 * How the sway grows with drunkenness.
 *
 * Squared rather than linear. One drink is 0.34, which under a linear ramp would be a third
 * of full sway from the first sip — enough to be an immediate nuisance for a state the player
 * has barely entered. Squared it is a tenth: the first drink is a hint, the second is a
 * problem, and the third is the state the clips and the speed scale are already describing.
 */
function intensity(drunkenness: number): number {
  const level = clamp(drunkenness, 0, 1);
  return level * level;
}

/**
 * The sway at a moment.
 *
 * @param elapsedS The runtime clock. Continuous — the sway is a function of *when*, not of
 * how long you have been drunk, so it does not restart from level on every drink.
 * @param drunkenness `0`–`1`.
 */
export function dizzySway(elapsedS: number, drunkenness: number): DizzySway {
  const scale = intensity(drunkenness);
  if (scale === 0) {
    return NO_SWAY;
  }

  // Periods of roughly 8.4 s, 3.2 s, 5.4 s, 14 s and 4.6 s. Slow: this is a body swaying, and
  // anything above about 0.5 Hz stops reading as balance and starts reading as a vibration.
  const roll = Math.sin(elapsedS * 0.75) * 0.72 + Math.sin(elapsedS * 1.97 + 1.1) * 0.28;
  const yaw = Math.sin(elapsedS * 1.16 + 0.4) * 0.65 + Math.sin(elapsedS * 0.45 + 2.3) * 0.35;
  const pitch = Math.sin(elapsedS * 1.37 + 3.0);
  const fov = Math.sin(elapsedS * 0.63 + 1.7);

  return {
    yawRad: yaw * DIZZY_MAX_YAW_RAD * scale,
    pitchRad: pitch * DIZZY_MAX_PITCH_RAD * scale,
    rollRad: roll * DIZZY_MAX_ROLL_RAD * scale,
    fovDeg: fov * DIZZY_MAX_FOV_DEG * scale,
  };
}
