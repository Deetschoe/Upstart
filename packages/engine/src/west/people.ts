/** Who is about in the south-west, and what they are up to. See `park/folk.ts`. */

import type { Post, Trail } from '../park/folk.js';
import {
  DIAL,
  DOCK,
  FUNSTON,
  LAKE_EAST,
  LAKE_LANE,
  LAKE_WEST,
  OCEAN_NORTH,
  OCEAN_SOUTH,
  QUAD,
  ZOO,
} from './west-plan.js';

const E = Math.PI / 2;

export const WEST_POSTS: readonly Post[] = Object.freeze<Post[]>([
  { x: -6911.6, z: 5897.2, y: DOCK.y, yaw: E, doing: 'look', when: 'day', place: 'merced' },
  { x: DOCK.hut[0], z: DOCK.hut[1] - 0.55, yaw: 0, doing: 'stand', when: 'day', place: 'merced' },
  { x: -6961.8, z: 5914, yaw: E, doing: 'sit', place: 'merced' },
  { x: -6961.8, z: 5914.6, yaw: E, doing: 'sit', when: 'day', place: 'merced' },
  { x: -6972, z: 5920.1, yaw: 0.5, doing: 'sit', when: 'day', place: 'merced' },
  { x: -6966, z: 5926, yaw: 1.2, doing: 'lounge', when: 'day', place: 'merced' },
  { x: -6964.8, z: 5926.4, yaw: -1, doing: 'lounge', when: 'day', place: 'merced' },
  { x: -7387, z: 7152.6, yaw: -E, doing: 'look', when: 'day', place: 'funston' },
  { x: -7385.4, z: 7153.4, yaw: -E, doing: 'stand', when: 'day', place: 'funston' },
  { x: -7371.4, z: 7139.6, yaw: 1.4, doing: 'look', when: 'day', place: 'funston' },
  { x: -7367, z: 7170.6, yaw: 2.6, doing: 'stand', place: 'funston' },
  { x: -7361, z: 7182.2, yaw: 0.4, doing: 'sit', when: 'day', place: 'funston' },
  // On the seats of the Student Center, behind the tables of the clubs, and on the lawn.
  { x: -5213.6, z: 6290.5, y: 42.1, yaw: 1.23, doing: 'sit', place: 'campus' },
  { x: -5213.4, z: 6289.8, y: 42.1, yaw: 1.53, doing: 'sit', when: 'day', place: 'campus' },
  { x: -5214.1, z: 6279.8, y: 44.64, yaw: 1.23, doing: 'sit', when: 'day', place: 'campus' },
  { x: -5208.1, z: 6280.8, y: 40.82, yaw: 1.03, doing: 'sit', when: 'day', place: 'campus' },
  { x: -5221.2, z: 6288.1, y: 47.19, yaw: 1.43, doing: 'sit', place: 'campus' },
  { x: -5209.5, z: 6323.7, yaw: 4.13, doing: 'stand', when: 'day', place: 'campus' },
  { x: -5206.1, z: 6318.9, yaw: 4.28, doing: 'look', when: 'day', place: 'campus' },
  { x: -5204, z: 6313.2, yaw: 4.47, doing: 'stand', when: 'day', place: 'campus' },
  { x: -5203.6, z: 6307.4, yaw: 4.63, doing: 'stand', when: 'day', place: 'campus' },
  { x: -5209.4, z: 6317, yaw: 1.13, doing: 'look', when: 'day', place: 'campus' },
  { x: -5166, z: 6296, yaw: E, doing: 'throw', when: 'day', round: [-5152, 6296], place: 'campus' },
  {
    x: -5152,
    z: 6296,
    yaw: -E,
    doing: 'throw',
    when: 'day',
    round: [-5166, 6296],
    place: 'campus',
  },
  { x: -5164, z: 6278, yaw: 2.2, doing: 'lounge', when: 'day', place: 'campus' },
  { x: -5162.4, z: 6279, yaw: -1.4, doing: 'lounge', when: 'day', place: 'campus' },
  { x: -5156, z: 6312, yaw: 0.4, doing: 'lie', when: 'day', place: 'campus' },
  // Behind the peaches, behind the honey, and before both.
  { x: -5186, z: 5706, yaw: E, doing: 'stand', when: 'day', place: 'mall' },
  { x: -5186, z: 5710.2, yaw: E, doing: 'stand', when: 'day', place: 'mall' },
  { x: -5186, z: 5714, yaw: E, doing: 'look', when: 'day', place: 'mall' },
  { x: -5173.5, z: 5722, yaw: -E, doing: 'stand', when: 'day', place: 'mall' },
  { x: -5183.2, z: 5712.4, yaw: -E, doing: 'look', when: 'day', place: 'mall' },
  { x: -5176.4, z: 5722.6, yaw: E, doing: 'look', when: 'day', place: 'mall' },
  { x: -5168, z: 5708, yaw: -2, doing: 'stand', place: 'mall' },
  { x: -5167.2, z: 5709.2, yaw: 2.6, doing: 'stand', place: 'mall' },
  // They wait for the K, a little away from where its doors stop.
  { x: -3975.8, z: 5879.2, yaw: -1.9, doing: 'look', place: 'ocean' },
  { x: -3949, z: 5882.5, yaw: 1.2, doing: 'look', when: 'day', place: 'ocean' },
  { x: -3943.4, z: 5884.9, yaw: 2.7, doing: 'stand', place: 'ocean' },
  { x: -3750.9, z: 5985.4, yaw: -1.9, doing: 'look', when: 'day', place: 'ocean' },
  { x: -3727.3, z: 5994.4, yaw: 0.3, doing: 'stand', when: 'day', place: 'ocean' },
  { x: -3672.1, z: 6002, yaw: 1.3, doing: 'look', place: 'ocean' },
  { x: -3456, z: 6068.8, yaw: -1.9, doing: 'look', when: 'day', place: 'ocean' },
  // At the zoo, for the train and for the giraffes.
  { x: -7302.2, z: 4908.6, yaw: -2.1, doing: 'look', when: 'day', place: 'zoo' },
  { x: -7310.4, z: 4849.3, yaw: 0.5, doing: 'look', when: 'day', place: 'zoo' },
  { x: -7319.4, z: 4849.6, yaw: 2.4, doing: 'stand', when: 'day', place: 'zoo' },
  { x: -7276, z: 4931.65, y: ZOO.deckY, yaw: -0.3, doing: 'look', when: 'day', place: 'zoo' },
  { x: -7271.2, z: 4935.6, y: ZOO.deckY, yaw: -1.1, doing: 'stand', when: 'day', place: 'zoo' },
  { x: -7270.5, z: 4946.5, yaw: -0.6, doing: 'look', when: 'day', place: 'zoo' },
  // Round the dial, on time.
  { x: -4351.2, z: 6022.3, yaw: -2.36, doing: 'sit', place: 'sundial' },
  { x: -4351.2, z: 6034.7, yaw: -0.79, doing: 'sit', when: 'day', place: 'sundial' },
  { x: -4372.8, z: 6034.7, yaw: -5.5, doing: 'sit', when: 'day', place: 'sundial' },
  { x: -4368.2, z: 6017.7, yaw: -7.07, doing: 'sit', when: 'day', place: 'sundial' },
  { x: -4355.8, z: 6030.6, yaw: -1.9, doing: 'look', when: 'day', place: 'sundial' },
  { x: -4356.2, z: 6031.9, yaw: -1.7, doing: 'stand', when: 'day', place: 'sundial' },
  { x: -4367.8, z: 6021.4, yaw: 2.4, doing: 'tai-chi', when: 'day', place: 'sundial' },
  { x: -4373.0, z: 6040.1, yaw: 0.7, doing: 'lounge', when: 'day', place: 'sundial' },
]);

export const WEST_TRAILS: readonly Trail[] = Object.freeze<Trail[]>([
  { line: LAKE_WEST, isClosed: false, halfM: 1.3, hasWheels: true, place: 'merced' },
  { line: LAKE_EAST, isClosed: false, halfM: 1.3, hasWheels: true, place: 'merced' },
  { line: LAKE_LANE, isClosed: false, halfM: 0.9, hasWheels: false, place: 'merced' },
  { line: FUNSTON.path, isClosed: false, halfM: 0.8, hasWheels: false, place: 'funston' },
  { line: QUAD, isClosed: false, halfM: 1, hasWheels: true, place: 'campus' },
  { line: [[-5150, 5592], [-5147, 5620], [-5146, 5650], [-5146, 5680], [-5150, 5698], [-5168, 5702], [-5179, 5705], [-5180, 5722]], isClosed: false, halfM: 1, hasWheels: false, place: 'mall' }, // prettier-ignore
  { line: OCEAN_NORTH, isClosed: false, halfM: 0.8, hasWheels: false, place: 'ocean' },
  { line: OCEAN_SOUTH, isClosed: false, halfM: 0.8, hasWheels: false, place: 'ocean' },
  { line: DIAL.round, isClosed: false, halfM: 0.9, hasWheels: false, place: 'sundial' },
  { line: ZOO.walk, isClosed: false, halfM: 1, hasWheels: false, place: 'zoo' },
]);
