/**
 * The places of the south east that have code of their own: where they are, and how the map shows
 * them. Metres of the game, measured on OpenStreetMap.
 */

import type { SouthPlace } from '../south/south-plan.js';

/**
 * The east side of Mission Street, from Persia down to Russia. `yaw` looks out into the street, and
 * the numbers are the middles of the houses, so far south of `at` along their fronts.
 */
export const EXCELSIOR = Object.freeze({
  at: [-1537.03, 6321.48] as const,
  yaw: Math.atan2(-0.8575, -0.5145),
  royal: 21.4,
  metapan: 6.25,
  donut: -3.9,
  hall: -15.45,
  tita: -27.05,
  jeep: 5.6,
  /** What hangs over the street: bulbs, and the name. `wide` is from front to front. */
  over: { strings: [-27, -9, 2, 27] as const, name: 14, wide: 24.9 },
});

export const EAST_PLACES: readonly SouthPlace[] = Object.freeze([
  {
    id: 'excelsior-mission',
    name: 'Excelsior',
    also: ['Mission and Geneva', 'Royal Baking Company', 'Pupusas'],
    sign: 'mug',
    x: -1540,
    z: 6318,
    stand: { x: -1535.7, z: 6313, headingRad: 1.89 },
  },
]);
