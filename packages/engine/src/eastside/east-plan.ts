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

/** The yard between the station and the shed, `within` x, z to x, z. `lines` are its rails, all along z. */
export const YARD = Object.freeze({
  at: [-2432, 6290] as const,
  within: [-2455, 6246, -2407, 6354] as const,
  lines: [-2450, -2445, -2440, -2435, -2430, -2425] as const,
  /** On which of them the boat lies. */
  boat: 1,
  board: [-2447, 66.2, 6346] as const,
  /** Where somebody learns to drive, there and back. */
  drill: Object.freeze({ x: -2418, from: 6259, to: 6322 }),
});

/** The Geneva Car Barn, on the corner of San Jose Avenue. */
export const BARN = Object.freeze({
  corners: [
    [-2400.5, 6501.5],
    [-2422, 6533.4],
    [-2424, 6533.2],
    [-2435, 6556],
    [-2445.4, 6550.7],
    [-2433.8, 6525],
    [-2414.5, 6496.4],
    [-2409.8, 6495.2],
  ] as const,
  turret: [-2412, 6497.4] as const,
  yaw: 2.9,
  high: 10.5,
});

/** Science Hall of City College, its front to the west and down the hill. */
export const COLLEGE = Object.freeze({
  at: [-2828, 5917.5] as const,
  yaw: -Math.PI / 2,
  wide: 151,
  deep: 38,
  floorY: 109.6,
  high: 17,
  king: [-2837.5, 5938] as const,
  looks: -1.75,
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
  {
    id: 'geneva-yard',
    name: 'Geneva Yard',
    also: ['Balboa Park Station', 'Streetcars', 'Car Barn'],
    sign: 'bell',
    x: -2432,
    z: 6300,
    stand: { x: -2449, z: 6349, headingRad: Math.PI },
  },
  {
    id: 'city-college',
    name: 'City College',
    also: ['Science Hall'],
    sign: 'steps',
    x: -2828,
    z: 5918,
    stand: { x: -2843, z: 5930, headingRad: Math.PI / 2 },
  },
]);
