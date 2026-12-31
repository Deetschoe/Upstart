/**
 * What stands about on the lookout of Yerba Buena Island and in the mouth of the closed tunnel, in
 * metres of the bridge. Drawn by `../sights/yerba-buena.ts` and run into by way of `./solids.ts`.
 */

import { LOOP, VISTA, toBridge, vistaAt, vistaY } from './bay-line.js';

/** So many degrees one step round the lookout is. */
const STEP_RAD = Math.PI / 36;

/** Its floor at a place in the world. Nothing runs under it, so it is the ground for everybody. */
export function lookoutAt(x: number, z: number): number | null {
  const at = toBridge(x, z);
  const [dx, dz] = [at.x - LOOP.x, at.z - VISTA.z];
  const radiusM = Math.hypot(dx, dz);
  const step = Math.atan2(dx, dz) / STEP_RAD;
  const isOn =
    radiusM > VISTA.innerM && radiusM < VISTA.outerM && step < VISTA.from && step > VISTA.to;
  return isOn ? vistaY(step) : null;
}

/** Something with its back to the middle of the lookout, so wide and so deep. */
export interface Standing {
  readonly is: 'bench' | 'eyepiece' | 'lamp' | 'board' | 'cart';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Local +z looks out over the rail, as a yaw in metres of the bridge. */
  readonly yawRad: number;
  readonly wideM: number;
  readonly deepM: number;
  readonly highM: number;
}

function standing(
  is: Standing['is'],
  radiusM: number,
  step: number,
  [wideM, deepM, highM]: readonly [number, number, number],
): Standing {
  const y = vistaY(step);
  return { is, ...vistaAt(radiusM, step), y, yawRad: step * STEP_RAD, wideM, deepM, highM };
}

const BENCH = [2.1, 0.62, 0.86] as const;
const EYEPIECE = [0.5, 0.5, 1.62] as const;
const LAMP = [0.34, 0.34, 5.2] as const;

/** Cars stop between these, noses to the view. */
export const STALLS = Object.freeze({ from: -14, to: -2, innerM: 27.5, outerM: 33 });
/** Where the paving for people begins. */
export const WALK_M = 34;

export const STANDING: readonly Standing[] = Object.freeze([
  standing('bench', 40.5, -13, BENCH),
  standing('bench', 40.5, -9, BENCH),
  standing('bench', 40.5, -5, BENCH),
  standing('eyepiece', 43.2, -11, EYEPIECE),
  standing('eyepiece', 43.2, -7, EYEPIECE),
  standing('board', 43.4, -3, [2.4, 0.3, 1.15]),
  standing('lamp', 35.2, -15, LAMP),
  standing('lamp', 35.2, -8, LAMP),
  standing('lamp', 35.2, -1, LAMP),
  standing('cart', 37.4, -11, [2.3, 1.15, 2.4]),
]);

/** The rails at its two ends, from the middle outwards. */
export const ENDS: readonly number[] = Object.freeze([VISTA.from, VISTA.to]);
