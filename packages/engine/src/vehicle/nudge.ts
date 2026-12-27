/** Moving a vehicle that something else has run into. */

import type { CarPose } from './collision.js';

/** The same state somewhere else, as far that way as `resolve` allows. */
export function nudged<State extends CarPose>(
  state: State,
  dx: number,
  dz: number,
  turnRad: number,
  resolve?: (pose: CarPose) => CarPose,
): State {
  const wanted = {
    ...state,
    x: state.x + dx,
    z: state.z + dz,
    headingRad: state.headingRad + turnRad,
  };
  const { x, z, headingRad } = resolve?.(wanted) ?? wanted;
  return { ...wanted, x, z, headingRad };
}
