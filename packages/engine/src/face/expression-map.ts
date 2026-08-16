/**
 * 52 ARKit-style blendshape coefficients → the eight wire channels.
 *
 * Pure numbers: no Three.js, no DOM, no MediaPipe types, so Node can test the whole
 * mapping without a camera. The tracker hands in a `Map` of category name → score
 * exactly as the landmarker names them, and unlisted categories simply read as 0 — an
 * artist's model may not emit all 52, and a missing input must degrade to neutral, not
 * throw.
 */

import type { ExpressionValues } from '@grandfun/shared';
import { NET_EXPRESSION_CHANNELS } from '@grandfun/shared';

/**
 * The mapping constants, in one frozen object so a tuning pass edits numbers and not
 * structure.
 *
 * - `deadZone` 0.15: raw coefficients jitter constantly around ~0.05 on a still face;
 *   below this is noise, and without the cut a resting avatar twitches — which reads as
 *   broken, not alive. The dead zone matters more than the gain.
 * - `gain` 1.4: MediaPipe rarely reports a full 1.0 for a genuine expression; ~0.7 is a
 *   big smile, and 1.4 maps that to saturation without amplifying the noise floor
 *   (which the dead zone already removed).
 * - `smoothing` 12 /s: exponential approach rate toward the target at render rate.
 *   Inference runs at 15 Hz; this closes ~86% of a step in 165 ms, so a smile lands in
 *   about a sixth of a second — visibly live, not snapping.
 */
export const EXPRESSION_TUNING = Object.freeze({
  deadZone: 0.15,
  gain: 1.4,
  smoothingPerSecond: 12,
});

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
const clamp11 = (value: number): number => Math.min(1, Math.max(-1, value));

/** Dead zone then gain, rescaled so the usable range still reaches 1. */
function shape(raw: number): number {
  const { deadZone, gain } = EXPRESSION_TUNING;
  const cut = Math.max(0, raw - deadZone) / (1 - deadZone);
  return clamp01(cut * gain);
}

/**
 * One landmarker result, reduced. Category names are MediaPipe's own
 * (`mouthSmileLeft`, `browDownRight`, …); scores are 0..1.
 */
export type BlendshapeScores = ReadonlyMap<string, number>;

const at = (scores: BlendshapeScores, name: string): number => scores.get(name) ?? 0;
const pair = (scores: BlendshapeScores, left: string, right: string): number =>
  (at(scores, left) + at(scores, right)) / 2;

/**
 * The mapping itself (goal 02 Step 4's table, implemented):
 *
 * | channel     | derived from                                              |
 * | ----------- | --------------------------------------------------------- |
 * | happy       | smile mean, boosted by cheek squint                       |
 * | sad         | frown mean with inner brow raise                          |
 * | angry       | brow-down mean with nose sneer                            |
 * | surprised   | outer brow raise with eye widen                           |
 * | relaxed     | complement of the other four — a neutral face is not dead |
 * | blink       | blink mean                                                |
 * | lookX/lookY | signed eye-look differences, centred                      |
 */
export function mapBlendshapes(scores: BlendshapeScores): ExpressionValues {
  const happy = shape(
    pair(scores, 'mouthSmileLeft', 'mouthSmileRight') +
      0.3 * pair(scores, 'cheekSquintLeft', 'cheekSquintRight'),
  );
  const sad = shape(
    pair(scores, 'mouthFrownLeft', 'mouthFrownRight') + 0.4 * at(scores, 'browInnerUp'),
  );
  const angry = shape(
    pair(scores, 'browDownLeft', 'browDownRight') +
      0.3 * pair(scores, 'noseSneerLeft', 'noseSneerRight'),
  );
  const surprised = shape(
    pair(scores, 'browOuterUpLeft', 'browOuterUpRight') +
      0.5 * pair(scores, 'eyeWideLeft', 'eyeWideRight'),
  );
  const relaxed = clamp01(1 - Math.max(happy, sad, angry, surprised));

  // Blink is deliberately unshaped: a blink coefficient is bimodal, not jittery, and the
  // dead-zone-plus-gain curve would clip a half-closed eye into a stare.
  const blink = clamp01(pair(scores, 'eyeBlinkLeft', 'eyeBlinkRight'));

  const lookX = clamp11(at(scores, 'eyeLookOutLeft') - at(scores, 'eyeLookInLeft'));
  const lookY = clamp11(at(scores, 'eyeLookUpLeft') - at(scores, 'eyeLookDownLeft'));

  return { happy, sad, angry, surprised, relaxed, blink, lookX, lookY };
}

/**
 * Advance `current` toward `target` at the tuned exponential rate. Returns a new object;
 * expression values are treated as immutable everywhere.
 */
export function smoothExpression(
  current: ExpressionValues,
  target: ExpressionValues,
  deltaS: number,
): ExpressionValues {
  const alpha = 1 - Math.exp(-EXPRESSION_TUNING.smoothingPerSecond * Math.max(0, deltaS));
  const next: Record<string, number> = {};
  for (const channel of NET_EXPRESSION_CHANNELS) {
    next[channel] = current[channel] + (target[channel] - current[channel]) * alpha;
  }
  return next as ExpressionValues;
}
