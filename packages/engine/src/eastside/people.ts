/** Who is to be found in the south east, and what they are at. Bodies are given out by `park/folk.ts`. */

import type { Post, Trail } from '../park/folk.js';
import type { ExtraPlace } from '../people/extras.js';
import { turned } from '../squares/kit.js';
import type { Spot2 } from '../squares/squares-plan.js';
import { EXCELSIOR } from './east-plan.js';

type Row = readonly [along: number, out: number, turn: number, doing: Post['doing'], y?: number];

/** Posts on the axes of a place: turned with it, and `y` only for a floor of its own. */
const at = (
  home: Spot2,
  yaw: number,
  place: ExtraPlace,
  rows: readonly Row[],
  floorY = 0,
): readonly Post[] =>
  rows.map(([along, out, turn, doing, y]) => {
    const [x, z] = turned(home, yaw, along, out);
    return { x, z, yaw: yaw + turn, doing, place, ...(y === undefined ? {} : { y: floorY + y }) };
  });

const { hall, metapan, royal, tita, donut } = EXCELSIOR;

export const POSTS: readonly Post[] = Object.freeze([
  ...at(EXCELSIOR.at, EXCELSIOR.yaw, 'excelsior', [
    // Two in the ring, and coach beside it.
    [hall - 0.9, -4.6, 1.3, 'dance', 53.8],
    [hall + 0.8, -4.9, -1.7, 'dance', 53.8],
    [hall + 2.2, 0.5, -0.5, 'stand'],
    [metapan + 2.6, 0.85, 0, 'stand'],
    [metapan - 1.6, 2.3, 1.9, 'stand'],
    [royal + 1.2, 1.9, 3.1, 'look'],
    [royal + 2.1, 2.2, 3, 'stand'],
    [royal + 3, 2.1, 2.9, 'look'],
    [tita + 0.7, 1.8, 2.9, 'look'],
    [donut + 2.4, 2, -0.4, 'stand'],
    [hall + 4.6, 0.7, 0.1, 'stand'],
    [hall + 5.6, 0.75, 0.2, 'look'],
  ]),
]);

export const TRAILS: readonly Trail[] = Object.freeze([]);
