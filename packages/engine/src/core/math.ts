/**
 * Small numeric helpers shared by the controllers and the benchmark.
 *
 * These live in their own module, free of Three.js, for one reason: everything that
 * decides how the game *feels* must be testable in Node without a GPU. `Vector3` is a
 * fine container but a poor place to put a rule like "steering narrows with speed".
 */

/** Constrains `value` to `[min, max]`. `min` wins if the range is inverted. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Linear interpolation. `t` is not clamped; callers that need that clamp first. */
export function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

/** `t` mapped from `[fromEdge, toEdge]` onto `[0, 1]`, clamped. Zero-width ranges give 0. */
export function inverseLerpClamped(fromEdge: number, toEdge: number, value: number): number {
  const span = toEdge - fromEdge;
  if (span === 0) {
    return 0;
  }
  return clamp((value - fromEdge) / span, 0, 1);
}

/** -1, 0 or 1. `Math.sign` returns `-0` for `-0`, which breaks equality tests downstream. */
export function signum(value: number): number {
  if (value > 0) return 1;
  if (value < 0) return -1;
  return 0;
}

/**
 * Steps `current` toward `target` by at most `maxDelta`, never overshooting.
 *
 * Used for steering and throttle ramps, where an overshoot is a visible twitch rather
 * than a rounding error.
 */
export function moveToward(current: number, target: number, maxDelta: number): number {
  const difference = target - current;
  if (Math.abs(difference) <= maxDelta) {
    return target;
  }
  return current + signum(difference) * maxDelta;
}

/**
 * Frame-rate-independent exponential approach: the fraction of the remaining gap to
 * close over `deltaS`, given a time constant `tauS`.
 *
 * `lerp(a, b, 0.1)` every frame is the common shortcut and it is wrong — it closes the
 * gap twice as fast at 120 Hz as at 60. `1 - e^(-dt/tau)` closes the same proportion per
 * unit of *time*, which is what "smooth" actually means. A `tauS` of 0 snaps.
 */
export function approachAlpha(deltaS: number, tauS: number): number {
  if (tauS <= 0) {
    return 1;
  }
  return 1 - Math.exp(-deltaS / tauS);
}

/** `approachAlpha` applied to a scalar. */
export function damp(current: number, target: number, tauS: number, deltaS: number): number {
  return lerp(current, target, approachAlpha(deltaS, tauS));
}

/**
 * Wraps an angle into `(-PI, PI]`.
 *
 * Vehicle heading accumulates without bound over a long benchmark run; leaving it
 * unwrapped costs float precision in `sin`/`cos` after a few thousand revolutions.
 */
export function wrapAngle(radians: number): number {
  const twoPi = Math.PI * 2;
  const wrapped = radians - Math.floor((radians + Math.PI) / twoPi) * twoPi;
  // `Math.floor` puts exactly -PI on the wrong side of the half-open interval.
  return wrapped <= -Math.PI ? wrapped + twoPi : wrapped;
}
