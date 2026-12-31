/** Who is about in the south-west, and what they are up to. See `park/folk.ts`. */

import type { Post, Trail } from '../park/folk.js';
import { DOCK, FUNSTON, LAKE_EAST, LAKE_LANE, LAKE_WEST } from './west-plan.js';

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
]);

export const WEST_TRAILS: readonly Trail[] = Object.freeze<Trail[]>([
  { line: LAKE_WEST, isClosed: false, halfM: 1.3, hasWheels: true, place: 'merced' },
  { line: LAKE_EAST, isClosed: false, halfM: 1.3, hasWheels: true, place: 'merced' },
  { line: LAKE_LANE, isClosed: false, halfM: 0.9, hasWheels: false, place: 'merced' },
  { line: FUNSTON.path, isClosed: false, halfM: 0.8, hasWheels: false, place: 'funston' },
]);
