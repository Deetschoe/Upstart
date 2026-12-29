/**
 * Which wall each café hangs on. Written by `node scripts/places/place-cafes.mjs`: run that
 * instead of editing this, and again whenever the streets or the ground have changed.
 */

import type { CafeId } from './cafe-registry.js';
import type { WallFoot } from './doors.js';

export const CAFE_DOORS: Partial<Readonly<Record<CafeId, WallFoot>>> = Object.freeze({
  'fog-lamp': Object.freeze({ x: 749.445, z: -2203.124, headingRad: 1.7309 }),
  switchback: Object.freeze({ x: 802.29, z: -2167.447, headingRad: -2.9783 }),
  'dial-up': Object.freeze({ x: 454.034, z: -2168.584, headingRad: 1.7187 }),
  'paper-moon': Object.freeze({ x: -276.512, z: 1732.223, headingRad: 0.0668 }),
  'dulce-hora': Object.freeze({ x: -12.672, z: 1688.232, headingRad: -1.4955 }),
  terrarium: Object.freeze({ x: -477.238, z: 361.913, headingRad: -2.9737 }),
  'low-tide': Object.freeze({ x: -1544.133, z: -2309.05, headingRad: -2.977 }),
  'quiet-car': Object.freeze({ x: 2099.829, z: 208.122, headingRad: 0.7701 }),
  'gallery-nine': Object.freeze({ x: 1550.432, z: -882.419, headingRad: 0.7892 }),
  'night-shift': Object.freeze({ x: -35.52, z: -604.583, headingRad: 1.739 }),
  'nine-lives': Object.freeze({ x: -2218.833, z: 1066.858, headingRad: -2.9758 }),
});
