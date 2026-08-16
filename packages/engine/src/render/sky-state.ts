/**
 * What every piece of the sky is told, once per frame.
 *
 * The dome, the sun disc, the stars and the clouds all need the same four facts — where the
 * sun is, what colour it is, what colour the horizon is, and how much daylight there is — and
 * every one of them would otherwise recompute them from the solar position independently. Four
 * copies of a ramp is four places for the sky to disagree with itself, and a sky that disagrees
 * with itself is visible: a sun disc that is still gold after the dome has gone blue.
 *
 * `render/sun.ts` is the single producer. Everything else consumes.
 *
 * ## Why the direction helper lives here
 *
 * Azimuth is measured clockwise from north and the local frame is `+x` East, `+y` Up, `+z`
 * **South**, so the northward component of a direction is a *negative* z. That sign is the
 * single most likely bug in anything that places something in the sky — it does not throw, it
 * just puts the sun in the wrong half of the day. One implementation, used by all of them.
 */

import type { Color, Vector3 } from 'three';

export interface SkyState {
  /** Sun altitude above the horizon, radians. Negative at night. */
  readonly altitudeRad: number;
  /** Sun azimuth, clockwise from north, `[0, 2pi)`. */
  readonly azimuthRad: number;
  /**
   * The colour of the horizon: `scene.background`, the fog, and the sky half of the fill,
   * which are all the same colour by construction. Anything that meets the horizon has to
   * arrive at exactly this or the join is a visible seam.
   */
  readonly horizon: Color;
  /** The directional light's current colour — warm on the horizon, near-white at noon. */
  readonly sunColour: Color;
  /**
   * 0 while the sun is below civil twilight, 1 once it is well clear of the horizon.
   *
   * The same ramp that drives the directional light's intensity, handed over rather than
   * recomputed. This is what fades the stars in and the sun's glow out.
   */
  readonly daylight: number;
}

/**
 * Unit vector from the origin toward the sun, in the local ENU frame.
 *
 * Writes into `target` and returns it: this is called every frame by everything in the sky,
 * and the sky must not be a source of garbage — see the heap-growth budget in ENGINE.md.
 */
export function sunDirection(azimuthRad: number, altitudeRad: number, target: Vector3): Vector3 {
  const horizontal = Math.cos(altitudeRad);
  return target.set(
    Math.sin(azimuthRad) * horizontal,
    Math.sin(altitudeRad),
    -Math.cos(azimuthRad) * horizontal,
  );
}
