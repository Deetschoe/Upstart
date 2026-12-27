/**
 * Which wall each café hangs on. Written by `node scripts/places/place-cafes.mjs`: run that
 * instead of editing this, and again whenever the streets or the ground have changed.
 */

import type { CafeId } from './cafe-registry.js';
import type { WallFoot } from './doors.js';

export const CAFE_DOORS: Partial<Readonly<Record<CafeId, WallFoot>>> = Object.freeze({
  'fog-lamp': Object.freeze({ x: 789.788, z: -2271.745, headingRad: -2.965 }),
  switchback: Object.freeze({ x: 783.844, z: -2162.835, headingRad: -2.9843 }),
  'dial-up': Object.freeze({ x: 804.631, z: -2353.874, headingRad: 2.4132 }),
  'paper-moon': Object.freeze({ x: -276.512, z: 1732.223, headingRad: 0.0668 }),
  'dulce-hora': Object.freeze({ x: -12.672, z: 1688.232, headingRad: -1.4955 }),
  terrarium: Object.freeze({ x: -477.238, z: 361.913, headingRad: -2.9737 }),
  'low-tide': Object.freeze({ x: -1545.471, z: -2308.83, headingRad: -2.9789 }),
  'quiet-car': Object.freeze({ x: 2088.663, z: 218.947, headingRad: 0.7688 }),
  'gallery-nine': Object.freeze({ x: 1559.663, z: -856.949, headingRad: -2.3721 }),
  'night-shift': Object.freeze({ x: -37.026, z: -613.456, headingRad: 1.739 }),
  'nine-lives': Object.freeze({ x: -2223.765, z: 1067.684, headingRad: -2.9758 }),
});
