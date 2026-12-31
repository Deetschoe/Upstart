/**
 * Which wall each of these restaurants hangs on. Written by
 * `node scripts/places/place-eateries.mjs`: run that instead of editing this.
 */

import type { WallFoot } from '../../wall-foot.js';

export const CITY_DOORS: Readonly<Record<string, WallFoot>> = Object.freeze({
  'udupi-palace': { x: -158.437, z: 2471.479, headingRad: -1.4934 },
  aditi: { x: -145.829, z: 2634.159, headingRad: -1.4934 },
  'ntr-biryani': { x: -163.876, z: 2703.609, headingRad: 1.6481 },
  'cafe-ethiopia': { x: -201.143, z: 2222.756, headingRad: 1.6481 },
  shalimar: { x: 538.769, z: -850.45, headingRad: -1.3963 },
  kasa: { x: -1368.571, z: 2010.456, headingRad: -3.0726 },
  besharam: { x: 2588.565, z: 2746.044, headingRad: -1.501 },
  'la-taqueria': { x: 81.309, z: 3060.673, headingRad: -1.4885 },
  panchitas: { x: -228.531, z: 1572.576, headingRad: -1.5046 },
  liguria: { x: 858.874, z: -2563.629, headingRad: -1.4302 },
  boudin: { x: 368.661, z: -3266.778, headingRad: -3.0224 },
  'swan-oyster': { x: -151.172, z: -1330.141, headingRad: 1.7413 },
  'thanh-long': { x: -7624.676, z: 2021.895, headingRad: -1.5221 },
  'kevins-noodles': { x: -5137.925, z: 1694.93, headingRad: 0.0565 },
  marufuku: { x: -1126.174, z: -702.211, headingRad: -2.9857 },
  'burma-superstar': { x: -3824.757, z: -450.902, headingRad: -3.0782 },
  brendas: { x: 11.019, z: -447.16, headingRad: -1.4146 },
  pinecrest: { x: 748.819, z: -900.41, headingRad: -2.9896 },
});
