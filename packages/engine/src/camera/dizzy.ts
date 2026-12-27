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
 * than any bender `gameplay/drunk.ts` allows.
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
 * Peak roll at full drunkenness, radians. 0.13 is about 7.5°.
 *
 * This number has now been wrong in both directions, which is worth recording. At 6°, next to
 * a yaw and a pitch drift, the three together were too much to play through. Cutting the
 * drift and taking roll to 4° at the same time overshot: the effect became something you had
 * to be told was running. Roll on its own does not cost the player anything — a tipped horizon
 * still frames exactly what a level one would — so it can be large, and it has to be, because
 * it is now the entire effect rather than one term of three.
 */
export const DIZZY_MAX_ROLL_RAD = 0.13;

/** Peak field-of-view swing, degrees, either side of the camera's own. */
export const DIZZY_MAX_FOV_DEG = 3;

/**
 * What running while drunk multiplies the sway by.
 *
 * Amplitude only, and that is the whole design of this parameter. The obvious way to make a
 * sprint feel worse is to speed the sway up, and it cannot be done here: the sway is a
 * function of absolute time so that it never restarts, which means changing a frequency
 * changes the *phase* too, and the horizon would jump the instant the player touched Shift.
 * Scaling the amplitude of the same waveform is continuous by construction.
 *
 * FOV is pushed harder than roll — 2× against 1.75× — because it is the term that reads as
 * nausea rather than as a tilt, and a sprint is where the player has asked for nausea. At full
 * drunkenness and full exertion that is 13° of roll and ±6° of FOV, which is close to
 * unplayable and is meant to be: it is the cost of choosing to run in that state.
 */
export const DIZZY_SPRINT_ROLL_GAIN = 1.75;
export const DIZZY_SPRINT_FOV_GAIN = 2;

/**
 * How the sway grows with drunkenness.
 *
 * The square root, which looks like an odd choice until you notice the range this is ever
 * called on. The drunk state does not exist below 0.30 and one drink is 0.34, so a linear ramp
 * spends the bottom third of its scale on levels that never occur and hands the state's most
 * common value — a single drink — a third of the effect. Under a square root that same drink
 * is 58%: unmistakably there from the first sip, still with somewhere to go for the third.
 */
function intensity(drunkenness: number): number {
  return Math.sqrt(clamp(drunkenness, 0, 1));
}

/**
 * The sway at a moment.
 *
 * @param elapsedS The runtime clock. Continuous — the sway is a function of *when*, not of
 * how long you have been drunk, so it does not restart from level on every drink.
 * @param drunkenness `0`–`1`. Pass `0` for a sober player: the caller decides when the state
 * is over, and this returns {@link NO_SWAY} by identity at zero so that costs nothing.
 * @param exertion `0`–`1`, how hard the character is running. Multiplies the sway by up to
 * {@link DIZZY_SPRINT_ROLL_GAIN}. It scales what is already there rather than adding anything
 * of its own, so a **sober** sprint is still perfectly level however hard it is run — this
 * amplifies drunkenness, it does not cause it. Pass it smoothed: a step from 0 to 1 is a step
 * in the amplitude, and the point of every other decision in this file is that nothing jumps.
 */
export function dizzySway(elapsedS: number, drunkenness: number, exertion = 0): DizzySway {
  const scale = intensity(drunkenness);
  if (scale === 0) {
    return NO_SWAY;
  }
  const effort = clamp(exertion, 0, 1);
  const rollGain = 1 + (DIZZY_SPRINT_ROLL_GAIN - 1) * effort;
  const fovGain = 1 + (DIZZY_SPRINT_FOV_GAIN - 1) * effort;

  // Periods of roughly 8.4 s, 3.2 s and 10 s. Slow: this is a body swaying, and anything above
  // about 0.5 Hz stops reading as balance and starts reading as a vibration.
  const roll = Math.sin(elapsedS * 0.75) * 0.72 + Math.sin(elapsedS * 1.97 + 1.1) * 0.28;
  const fov = Math.sin(elapsedS * 0.63 + 1.7);

  return {
    rollRad: roll * DIZZY_MAX_ROLL_RAD * scale * rollGain,
    fovDeg: fov * DIZZY_MAX_FOV_DEG * scale * fovGain,
  };
}
