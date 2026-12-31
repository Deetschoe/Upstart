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
]);
