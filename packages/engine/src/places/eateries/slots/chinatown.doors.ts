/**
 * Which wall each of these restaurants hangs on. Written by
 * `node scripts/places/place-eateries.mjs`: run that instead of editing this.
 */

import type { WallFoot } from '../../wall-foot.js';

export const CHINATOWN_DOORS: Readonly<Record<string, WallFoot>> = Object.freeze({
  'yees-roast-duck': { x: 1095.79, z: -2015.867, headingRad: 0.1597 },
  'new-asia': { x: 981.802, z: -1998.422, headingRad: 0.15 },
  'sam-wo': { x: 1176.329, z: -1731.286, headingRad: 1.7434 },
  'golden-gate-bakery': { x: 1087.04, z: -1937.188, headingRad: 1.731 },
  utopia: { x: 1124.958, z: -1698.829, headingRad: 1.7278 },
  'z-and-y': { x: 1144.633, z: -1908.772, headingRad: -2.9799 },
  'long-noodle': { x: 1090.657, z: -1629.782, headingRad: 1.7257 },
  'vital-tea-leaf': { x: 1168.443, z: -1429.537, headingRad: 1.7349 },
  'ross-alley-cookies': { x: 1091.072, z: -1902.453, headingRad: -2.9852 },
});
