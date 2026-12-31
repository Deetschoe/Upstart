/**
 * The places of the south-west that have code of their own: where they are, and how the map shows
 * them. Metres of the game, measured on OpenStreetMap.
 */

import type { SouthPlace } from '../south/south-plan.js';
import type { Spot2 } from '../squares/squares-plan.js';

/** The dock below Harding Road, in the western cove of the lake. It runs east from the bank. */
export const DOCK = Object.freeze({
  /** The lake, as the survey has it, and the boards over it. */
  lakeY: 5.23,
  y: 5.68,
  bankX: -6964,
  z: 5904,
  halfM: 1.35,
  /** The cross-piece at its end. */
  head: { x0: -6913, x1: -6907, z0: 5893, z1: 5915 },
  boat: [-6904.6, 5899] as Spot2,
  angler: [-6907.9, 5911.4] as Spot2,
  float: [-6902.6, 5912.6] as Spot2,
  hut: [-6963, 5896] as Spot2,
});

/** The bluffs of Fort Funston, where people run off the edge under a wing. */
export const FUNSTON = Object.freeze({
  /** The plateau, about. */
  y: 56,
  launch: [-7394, 7160] as Spot2,
  /** Where they come down again. */
  field: [-7364, 7152.5] as Spot2,
  /** As far as this from the launch the wind carries. */
  reachM: 430,
  /** The lookout at the end of the boardwalk. */
  deck: [-7397.5, 7181] as Spot2,
  boardwalk: [[-7342, 7204], [-7360, 7197], [-7378, 7189], [-7392.6, 7181.6]] as readonly Spot2[],
  dog: [-7366, 7168] as Spot2,
  /** Along the bluffs, as the people go who have no dog. */
  path: [[-7407, 7060], [-7429, 6968], [-7387, 6907], [-7342, 6866], [-7332, 6816], [-7378, 6691]] as readonly Spot2[],
  /** Where one woman walks five dogs, and none of them is hers. */
  dogs: [[-7348, 7157], [-7362, 7133], [-7378, 7121], [-7394, 7090], [-7407, 7060]] as readonly Spot2[],
}); // prettier-ignore

/** Where hired boats go round by themselves. */
export const ROWED: readonly Spot2[] = Object.freeze<Spot2[]>([
  [-6862, 5872],
  [-6892, 5810],
  [-6930, 5730],
  [-6985, 5650],
  [-7000, 5585],
  [-6950, 5590],
  [-6900, 5640],
  [-6800, 5700],
  [-6712, 5745],
  [-6700, 5815],
  [-6735, 5880],
  [-6790, 5912],
  [-6835, 5905],
]);

/** The paved way round the lake: its west side, and its east side along the boulevard. */
export const LAKE_WEST: readonly Spot2[] = Object.freeze<Spot2[]>([
  [-7308, 5824], [-7344, 5898], [-7358, 5948], [-7363, 5995], [-7362, 6045], [-7355, 6095], [-7340, 6152],
  [-7313, 6204], [-7281, 6254], [-7177, 6398], [-7147, 6449], [-7130, 6492], [-7120, 6538], [-7111, 6597],
  [-7101, 6643], [-7054, 6741], [-7028, 6786], [-6995, 6826], [-6958, 6859], [-6918, 6884], [-6784, 6939],
  [-6717, 6964], [-6583, 7014], [-6524, 7043], [-6476, 7078], [-6435, 7118], [-6349, 7254], [-6316, 7297],
  [-6245, 7357], [-6204, 7390], [-6141, 7423], [-6118, 7493], [-6058, 7663], [-6016, 7750], [-5947, 7810],
  [-5903, 7829],
]); // prettier-ignore
export const LAKE_EAST: readonly Spot2[] = Object.freeze<Spot2[]>([
  [-5862, 7825], [-5825, 7791], [-5818, 7739], [-5836, 7646], [-5841, 7600], [-5837, 7471], [-5834, 7391],
  [-5862, 7347], [-5877, 7300], [-5842, 7259], [-5832, 7202], [-5854, 7160], [-5840, 7061], [-5821, 7015],
  [-5815, 6914], [-5811, 6799], [-5811, 6621], [-5812, 6378], [-5814, 6134],
]); // prettier-ignore
/** From the boathouse down to the dock. */
export const LAKE_LANE: readonly Spot2[] = Object.freeze<Spot2[]>([
  [-7120, 5800],
  [-7071, 5809],
  [-7030, 5842],
  [-7032, 5889],
  [-7010, 5903],
  [-6976, 5908],
]);

/** Across the lawn of the university, from the plaza to the avenue. */
export const QUAD: readonly Spot2[] = Object.freeze<Spot2[]>([
  [-5119, 6181], [-5132, 6206], [-5143, 6228], [-5141, 6252], [-5141, 6276], [-5146, 6300], [-5160, 6321],
  [-5178, 6337], [-5197, 6346], [-5211, 6349],
]); // prettier-ignore

/**
 * The Student Center of the university. Its own metres: `x` runs north along its front, `z` out of
 * the front to the quad, and the middle of it all is `at`.
 */
export const STATE = Object.freeze({
  at: [-5226, 6290] as Spot2,
  yaw: 1.234,
  y: 40,
  gator: [10, 24] as Spot2,
  gatorYaw: 0.35,
  clubs: [[-26, 26], [-20.5, 27.5], [-14.5, 27.5], [-9, 26]] as readonly Spot2[],
  /** They stand in a bow, all facing the same victim. */
  turns: [2.9, 3.05, 3.24, 3.4] as readonly number[],
}); // prettier-ignore

/** The one of its two pyramids that is stairs: from its foot on `z` 14 up to where it is flat. */
export const STAIR = Object.freeze({
  x0: 2,
  x1: 16,
  foot: 14,
  top: -8,
  back: -14,
  high: 14,
  /** Rows of seats, and three steps to each of them, in the middle `aisle` metres to either side. */
  tiers: 11,
  aisle: 2.6,
});

/** From a point of the world to the metres of the Student Center. */
export function inState(x: number, z: number): Spot2 {
  const [dx, dz] = [x - STATE.at[0], z - STATE.at[1]];
  const [s, c] = [Math.sin(STATE.yaw), Math.cos(STATE.yaw)];
  return [dx * c - dz * s, dx * s + dz * c];
}

/** How far up the stairs a point is, or nothing beside them. */
export function stairAt(x: number, z: number): number | null {
  const { x0, x1, foot, top, back, high, tiers, aisle } = STAIR;
  const [along, out] = inState(x, z);
  if (along < x0 || along > x1 || out > foot || out < back) return null;
  if (out <= top) return high;
  const share = (foot - out) / (foot - top);
  if (Math.abs(along - (x0 + x1) / 2) < aisle) return share * high;
  // Over the edge of a seat he climbs, and on it he stands.
  const row = Math.floor(share * tiers);
  const on = share * tiers - row;
  return ((row + Math.min(1, on / 0.22)) * high) / tiers;
}

/** Eleven hundred homes on the bed of the old reservoir, so far. */
export const HOMES = Object.freeze({
  crane: [-3128, 5976] as Spot2,
  frame: [-3142, 6000] as Spot2,
  digger: [-3112, 6006] as Spot2,
  sign: [-3122, 6036] as Spot2,
});

/** Cuts the corners off a round, twice over. */
const rounded = (line: readonly Spot2[]): Spot2[] =>
  [0, 1].reduce<readonly Spot2[]>(
    (sharp) =>
      sharp.flatMap(([ax, az], i): Spot2[] => {
        const [bx, bz] = sharp[(i + 1) % sharp.length]!;
        return [
          [ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25],
          [ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75],
        ];
      }),
    line,
  ) as Spot2[];

/** The zoo: its gate on Sloat, the way down to the lake, and the little train round it. */
export const ZOO = Object.freeze({
  gate: [-7314.5, 4854] as Spot2,
  walk: [
    [-7314.5, 4848.5], [-7314, 4856], [-7308, 4867], [-7302.5, 4882], [-7299, 4897], [-7293, 4911], [-7284, 4923.5], [-7278.2, 4929.9],
  ] as Spot2[],
  rails: rounded([
    [-7300, 4918], [-7285, 4930.5], [-7268, 4943], [-7248, 4949], [-7231, 4956], [-7222.6, 4968], [-7223, 4982], [-7230, 4995],
    [-7246, 5004], [-7266, 5011], [-7286, 5019], [-7304, 5015], [-7315, 4999], [-7317, 4975], [-7317, 4950], [-7315, 4930], [-7309, 4919],
  ]),
  /** The station faces the rails from the side of the hill, and the nose of the train stops at `stop`. */
  station: [-7273.4, 4933.2] as Spot2,
  stationYaw: -0.64,
  deckY: 7.86,
  stop: [-7269, 4942.3] as Spot2,
  paddock: [[-7333, 4897.5], [-7304.5, 4897.5], [-7304.5, 4910], [-7316, 4914], [-7333, 4913]] as Spot2[],
  /** Where the big one puts her head over the fence. */
  giraffe: [-7307.6, 4903.5] as Spot2,
  flamingos: [
    [-7285, 4954], [-7281.5, 4956.5], [-7279.8, 4953.8], [-7276.5, 4957.6], [-7272, 4960], [-7269.4, 4962.6], [-7283, 4960],
  ] as Spot2[],
}); // prettier-ignore

/** The pavements of Ocean Avenue, on the side of the cinema and on the other. */
export const OCEAN_NORTH: readonly Spot2[] = Object.freeze<Spot2[]>([
  [-4053.6, 5829.5], [-3998.8, 5854], [-3944.1, 5879.3], [-3890.2, 5905.6], [-3836.2, 5931.7],
]); // prettier-ignore
export const OCEAN_SOUTH: readonly Spot2[] = Object.freeze<Spot2[]>([
  [-4061.3, 5846.8], [-4006.6, 5871.3], [-3952.4, 5896.4], [-3898.5, 5922.7], [-3844.4, 5948.8],
]); // prettier-ignore

/** A place about the sundial, by eighths of the way round from the north. */
const onDial = (eighths: number, r: number): Spot2 => {
  const turn = (eighths * Math.PI) / 4;
  return [-4362 + Math.sin(turn) * r, 6028.5 - Math.cos(turn) * r];
};

/** The sundial on Entrada Court: its round of concrete, and the walk about it. */
export const DIAL = Object.freeze({
  at: [-4362, 6028.5] as Spot2,
  r: 5.2,
  /** The top of it, and how far south of its middle the wedge begins. */
  y: 61.36,
  toe: 2.6,
  walk: 7.9,
  plaque: [-4354.1, 6031.6] as Spot2,
  plaqueYaw: -1.95,
  /** In by one walk, half round the dial, and out by the one across. */
  round: [
    onDial(3, 19.4),
    onDial(3, 9.5),
    ...Array.from({ length: 7 }, (_, i) => onDial(3 + (i * 2) / 3, 6.8)),
    onDial(7, 9.5),
    onDial(7, 19.4),
  ],
});

/** Stonestown: the way in from the lot, the rows of cars, and where the farmers put up their tables. */
export const MALL = Object.freeze({
  gate: [-5163, 5713] as Spot2,
  rows: [[-5207, 0.5], [-5190, 0.55]] as readonly (readonly [x: number, full: number])[],
  stands: [
    [-5185, 5706, Math.PI / 2], [-5185, 5710, Math.PI / 2], [-5185, 5714, Math.PI / 2],
    [-5174.5, 5704, -Math.PI / 2], [-5174.5, 5722, -Math.PI / 2], [-5185, 5718, Math.PI / 2],
  ] as readonly (readonly [x: number, z: number, yaw: number])[],
  board: [-5181, 5700] as Spot2,
}); // prettier-ignore

export const WEST_PLACES: readonly SouthPlace[] = Object.freeze([
  {
    id: 'merced-dock',
    name: 'Lake Merced Dock',
    also: ['Lake Merced', 'Rowing boats', 'Fishing pier'],
    sign: 'pedalo',
    x: -6910,
    z: DOCK.z,
    stand: { x: -6961, z: 5903.5, headingRad: Math.PI / 2 },
  },
  {
    id: 'fort-funston',
    name: 'Fort Funston',
    also: ['Hang gliders', 'The bluffs', 'Dog beach'],
    sign: 'kite',
    x: FUNSTON.launch[0],
    z: FUNSTON.launch[1],
    stand: { x: -7379, z: 7166, headingRad: -Math.PI / 2 },
  },
  {
    id: 'sf-state',
    name: 'SF State',
    also: ['San Francisco State University', 'Student Center', 'The quad'],
    sign: 'gradcap',
    x: STATE.at[0],
    z: STATE.at[1],
    stand: { x: -5191, z: 6304, headingRad: STATE.yaw - Math.PI },
  },
  {
    id: 'stonestown',
    name: 'Stonestown',
    also: ['The mall', 'Farmers market', 'Cinema'],
    sign: 'mall',
    x: MALL.gate[0],
    z: MALL.gate[1],
    stand: { x: -5179.5, z: 5716, headingRad: Math.PI / 2 },
  },
  {
    id: 'ocean-avenue',
    name: 'Ocean Avenue',
    also: ['El Rey', 'K Ingleside', 'Streetcar'],
    sign: 'streetcar',
    x: -3955.5,
    z: 5868.3,
    stand: { x: -3987, z: 5874.2, headingRad: 1.75 },
  },
  {
    id: 'sf-zoo',
    name: 'San Francisco Zoo',
    also: ['Little Puffer', 'Zoo'],
    sign: 'puffer',
    x: ZOO.gate[0],
    z: ZOO.gate[1],
    stand: { x: -7312, z: 4845.5, headingRad: 0.2 },
  },
  {
    id: 'ingleside-sundial',
    name: 'The Sundial',
    also: ['Ingleside Terraces', 'Entrada Court'],
    sign: 'sundial',
    x: DIAL.at[0],
    z: DIAL.at[1],
    stand: { x: -4355.2, z: 6035.3, headingRad: -2.36 },
  },
]);
