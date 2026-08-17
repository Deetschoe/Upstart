/**
 * The face module's public surface — and its privacy boundary.
 *
 * What is exported: the eight-channel expression values, the tracker lifecycle, its
 * timing stats, the idle face, and the pure mapping helpers. What is **not** exported,
 * from here or anywhere: the video element, the `MediaStream`, the 478 landmarks, or
 * the 52 raw blendshape coefficients. No other module can forward what it cannot
 * import, which is a stronger guarantee than a review — the same argument
 * `provenance.ts` makes about `rightsDeclared: true`.
 *
 * `face-privacy.test.ts` asserts this export list, so widening it is a red test, not an
 * accident.
 */

export { createFaceTracker, createIdleFace } from './face-tracker.js';
export type { FaceTracker, FaceTrackerStats } from './face-tracker.js';
export { EXPRESSION_TUNING, mapBlendshapes, smoothExpression } from './expression-map.js';
export type { BlendshapeScores } from './expression-map.js';
