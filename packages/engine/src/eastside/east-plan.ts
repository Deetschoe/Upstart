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

/** The tank at the top of La Grande Avenue. `door` is where its sign hangs. */
export const TOWER = Object.freeze({ at: [-443.4, 6203] as const, r: 6.8, high: 23, door: 0.6 });

/** The two behind the hill over Mansell Street. */
export const TANKS = Object.freeze({
  at: [
    [16.8, 6743],
    [-6.8, 6784.4],
  ] as const,
  r: 19.6,
  high: 11,
});

/** The Jerry Garcia Amphitheater: the stage, looking up the hill, and the benches round it. */
export const AMPH = Object.freeze({
  stage: [234, 6480.2] as const,
  yaw: -1.349,
  deckY: 90.6,
  wide: 15,
  deep: 9,
  halfRad: 0.92,
  rows: Object.freeze({ from: 17, every: 3.3, count: 18 }),
});

/** McNab Lake: the round of the ducks, and where stones are thrown from. */
export const LAKE = Object.freeze({
  at: [437, 6341] as const,
  r: 13,
  /** As it is drawn. What the game stands on here is the bed, a third of a metre down. */
  waterY: 63.83,
  shore: Object.freeze({ at: [436, 6374.2] as const, yaw: Math.PI }),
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
  {
    id: 'mclaren-tower',
    name: 'Blue Water Tower',
    also: ['La Grande Tank', 'McLaren Park'],
    sign: 'column',
    x: -443,
    z: 6203,
    stand: { x: -433.5, z: 6217, headingRad: -2.54 },
  },
  {
    id: 'mclaren-amphitheater',
    name: 'Jerry Garcia Amphitheater',
    also: ['McLaren Park'],
    sign: 'bandshell',
    x: 215,
    z: 6484,
    stand: { x: 190, z: 6491, headingRad: 1.8 },
  },
]);
