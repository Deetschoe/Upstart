/**
 * The drunk camera: a horizon that will not stay level.
 *
 * Being drunk already changes the gait and the top speed, and both of those are things you
 * watch happen to somebody else on screen. This is the half the player is inside. It is the
 * cheapest possible version of that: two sine sums, no post-processing pass, no render
 * target, and therefore no frame cost worth measuring.
 *
 * **Sums of sines at frequencies with no common factor**, rather than noise. Three reasons.
 * It is a pure function of `(elapsedS, drunkenness)`, so it is testable in Node and identical
 * on every machine. It is C-infinity smooth, so there is no frame where the camera jerks. And
 * the incommensurate periods mean the pattern does not visibly loop the way a single sine or
 * a short noise table does — the shortest exact repeat is several minutes, which is longer
 * than any bender the decay rate allows.
 *
 * **It rolls and it breathes. It does not re-aim.** There were yaw and pitch terms here and
 * they were the wrong idea: drifting where the camera points fights the mouse for control of
 * the shot, and what the player reads is not "I am drunk" but "the camera is broken". Roll is
 * the vestibular cue people actually read as drunk — the horizon not being level — and it
 * costs the player nothing, because a tipped horizon still shows them exactly what a level one
 * would. FOV is the quiet half: the room breathing in and out is what makes it queasy rather
 * than merely wobbly.
 */

import { clamp } from '../core/math.js';

/** Everything the drunk camera adds, all zero when sober. */
export interface DizzySway {
  /**
   * Roll about the view axis — the horizon tipping.
   *
   * The whole effect. Nothing here moves where the camera is *pointing*: see the note above
   * on why the yaw and pitch terms were removed rather than merely turned down.
   */
  readonly rollRad: number;
  /** Added to the camera's field of view, degrees. The room breathing. */
  readonly fovDeg: number;
}

export const NO_SWAY: DizzySway = Object.freeze({
  rollRad: 0,
  fovDeg: 0,
});

/**
 * Peak roll at full drunkenness, radians. 0.07 is about 4°.
 *
 * Was 6°, alongside a yaw and a pitch drift, and the three together were too much to play
 * through — which is how a mechanic ends up being avoided rather than used. Roll on its own
 * can be read for minutes at a time, so it carries the whole effect at a smaller number than
 * it had when it was sharing the screen with two others.
 */
export const DIZZY_MAX_ROLL_RAD = 0.07;

/** Peak field-of-view swing, degrees, either side of the camera's own. */
export const DIZZY_MAX_FOV_DEG = 2;

/**
 * How the sway grows with drunkenness.
 *
 * Linear, now that roll is the only term. It was squared when the sway also drifted the aim,
 * to keep a single drink from being an immediate nuisance — but a tipped horizon is not a
 * nuisance, it is the feedback, and squaring it made the first drink invisible. At 0.34 this
 * is 1.4° of roll: clearly there, not in the way.
 */
function intensity(drunkenness: number): number {
  return clamp(drunkenness, 0, 1);
}

/**
 * The sway at a moment.
 *
 * @param elapsedS The runtime clock. Continuous — the sway is a function of *when*, not of
 * how long you have been drunk, so it does not restart from level on every drink.
 * @param drunkenness `0`–`1`. Pass `0` for a sober player: the caller decides when the state
 * is over, and this returns {@link NO_SWAY} by identity at zero so that costs nothing.
 */
export function dizzySway(elapsedS: number, drunkenness: number): DizzySway {
  const scale = intensity(drunkenness);
  if (scale === 0) {
    return NO_SWAY;
  }

  // Periods of roughly 8.4 s, 3.2 s and 10 s. Slow: this is a body swaying, and anything above
  // about 0.5 Hz stops reading as balance and starts reading as a vibration.
  const roll = Math.sin(elapsedS * 0.75) * 0.72 + Math.sin(elapsedS * 1.97 + 1.1) * 0.28;
  const fov = Math.sin(elapsedS * 0.63 + 1.7);

  return {
    rollRad: roll * DIZZY_MAX_ROLL_RAD * scale,
    fovDeg: fov * DIZZY_MAX_FOV_DEG * scale,
  };
}
