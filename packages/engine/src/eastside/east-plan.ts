/**
 * The places of the south east that have code of their own: where they are, and how the map shows
 * them. Metres of the game, measured on OpenStreetMap.
 */

import type { SouthPlace } from '../south/south-plan.js';
import type { Spot2 } from '../squares/squares-plan.js';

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

/** The greenway: one path down through all the gardens, from Teddy Avenue to Leland Avenue. */
export const GREENWAY = Object.freeze({
  at: [1155, 7295] as const,
  /** Of the lots, down the hill. */
  yaw: -0.43,
  path: [
    [1197.5, 7193],
    [1195.1, 7197.5],
    [1192.8, 7196.8],
    [1186, 7199.6],
    [1183.4, 7202.4],
    [1181.1, 7206.1],
    [1180, 7209.9],
    [1179.3, 7214.7],
    [1179.9, 7221.4],
    [1179.8, 7226.4],
    [1178.6, 7231.8],
    [1175.8, 7239.1],
    [1168.3, 7251.7],
    [1164.8, 7258.5],
    [1158.5, 7271.3],
    [1152.6, 7284.2],
    [1152.4, 7286.5],
    [1153.9, 7295.7],
    [1153.9, 7300.1],
    [1153, 7302.3],
    [1150.1, 7304.8],
    [1148.4, 7307.8],
    [1147.4, 7311.9],
    [1145.8, 7316.5],
    [1136.8, 7333.9],
    [1133.4, 7341.7],
    [1131.6, 7347],
    [1132.2, 7352],
    [1133.6, 7355.8],
    [1133.6, 7358.6],
    [1133.1, 7362],
    [1131.1, 7366.5],
    [1126.8, 7372.8],
    [1125.2, 7375.9],
    [1124.3, 7380.6],
    [1124.4, 7388.9],
    [1120, 7399],
  ] as readonly Spot2[],
  /** Where Arleta and Raymond Avenue cross it, z to z. */
  streets: [
    [7250, 7268],
    [7324, 7343],
  ] as const,
  gates: [
    [1195.6, 7196.4, -0.5],
    [1169.2, 7250, -0.53],
    [1158.2, 7271.8, -0.45],
    [1142.4, 7323, -0.47],
    [1132.8, 7343.6, -0.4],
    [1121.2, 7396.4, -0.41],
  ] as const,
  beds: [
    [1187.5, 7206],
    [1185, 7212],
    [1189, 7213.5],
    [1184.6, 7219.5],
    [1174.5, 7212],
    [1174.5, 7219],
    [1173.6, 7227],
    [1184.5, 7236],
    [1181.5, 7242.5],
    [1169.5, 7237],
    [1146.5, 7284],
    [1161.5, 7291],
    [1158.5, 7299],
    [1148, 7295],
  ] as readonly Spot2[],
  glass: [
    [1185.5, 7228],
    [1167.6, 7243.6],
  ] as readonly Spot2[],
  scarecrow: [1176.2, 7206.5] as const,
  squash: [1182.6, 7231.5] as const,
  benches: [
    [1156.2, 7291, -1.7],
    [1183.4, 7224.4, -1.6],
    [1127.4, 7385.5, -1.85],
  ] as const,
});

/** The branch library, 201 Leland Avenue. */
export const LIBRARY = Object.freeze({
  corners: [
    [1001.8, 7377.9],
    [1005.5, 7385.6],
    [1014.1, 7388.7],
    [1009.5, 7402.4],
    [1000.8, 7399.3],
    [993.2, 7402.9],
    [992.4, 7405.5],
    [978.9, 7400.8],
    [979.7, 7398.3],
    [975.9, 7390.5],
    [967.5, 7387.5],
    [972.2, 7374.2],
    [980.6, 7376.9],
    [988.3, 7373.3],
    [989.1, 7370.6],
    [1002.7, 7375.4],
  ] as readonly Spot2[],
  middle: [990.6, 7388.3] as const,
  /** On the corner that is cut off, towards the avenue. */
  door: [1003.65, 7381.75] as const,
  yaw: 2.02,
  high: 5,
});

/** The ground where the stadium stood: `at` is the middle of the field, which lies turned by `yaw`. */
export const STADIUM = Object.freeze({
  at: [3060, 7290] as const,
  yaw: 0.2,
  /** Along and out from the middle. */
  seats: [6, -31] as const,
  mast: [3112, 7214] as const,
  lever: [3108.5, 7221] as const,
  board: [3152, 7300, Math.PI / 2] as const,
});

/** The meadow and the beach on the lee side of the point. */
export const BEACH = Object.freeze({
  at: [3480, 7360] as const,
  /** Where the wind goes: to the bay, every afternoon of the year. */
  wind: 1.45,
  /** Where the stones begin. The shore runs on from there to the south west. */
  shore: [3548, 7296] as const,
  reel: [3497, 7346] as const,
  hands: [
    [3492, 7330],
    [3478, 7400],
  ] as readonly Spot2[],
  tables: [
    [3466, 7345, 1.5],
    [3457, 7372, 1.62],
  ] as const,
  trees: [
    [3499, 7320],
    [3488, 7318],
    [3450, 7396],
    [3458, 7331],
    [3464, 7408],
  ] as readonly Spot2[],
  name: [3440, 7352, -Math.PI / 2] as const,
  racks: [
    [3481, 7352],
    [3474, 7380],
    [3483, 7336],
  ] as readonly Spot2[],
  /** The water that the sails go up and down on. */
  sail: { at: [3549, 7408] as const, yaw: -2.11, y: 0 },
});

/** The Cow Palace on its lots south of Geneva Avenue, the front of it towards the avenue. */
export const COW = Object.freeze({
  /** The middle of the front, at its foot. Along runs to the west from there, out to the avenue. */
  front: [-111, 7874] as const,
  yaw: 2.79,
  half: 45,
  deep: 62,
  spring: 11,
  rise: 14,
  yard: 15.5,
  derby: [35, 8.8] as const,
  bull: [-32, 9] as const,
  /** Where the county line crosses the forecourt: from x to x, on z. */
  line: [-98, -50, 7872] as const,
  /** Where the edge of the forecourt leaves that line, and how far it goes south for each metre east. */
  wedge: [-72.1, 0.366] as const,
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
  {
    id: 'valley-greenway',
    name: 'Visitacion Valley Greenway',
    also: ['Visitacion Valley', 'Community Garden'],
    sign: 'leaf',
    x: 1152,
    z: 7300,
    stand: { x: 1119, z: 7402, headingRad: 2.7 },
  },
  {
    id: 'valley-library',
    name: 'Leland Avenue Library',
    also: ['Leland Avenue', 'Visitacion Valley Library'],
    sign: 'papers',
    x: 990,
    z: 7388,
    stand: { x: 1014.6, z: 7380.6, headingRad: -1.12 },
  },
  {
    id: 'candlestick-ground',
    name: 'Candlestick Park',
    also: ['Stadium', 'Football', 'The Stick'],
    sign: 'ballpark',
    x: 3060,
    z: 7275,
    stand: { x: 3084, z: 7262, headingRad: -1.1 },
  },
  {
    id: 'candlestick-beach',
    name: 'Jackrabbit Beach',
    also: ['Candlestick Point', 'Kites', 'Windsurf Circle'],
    sign: 'kite',
    x: 3492,
    z: 7352,
    stand: { x: 3472, z: 7362, headingRad: 1.3 },
  },
  {
    id: 'cow-palace',
    name: 'Cow Palace',
    also: ['Rodeo', 'Roller Derby', 'Geneva Avenue', 'Daly City'],
    sign: 'horn',
    x: -111,
    z: 7874,
    stand: { x: -101, z: 7855, headingRad: 0 },
  },
]);
