/** Who is to be found in the south east, and what they are at. Bodies are given out by `park/folk.ts`. */

import type { Post, Trail } from '../park/folk.js';
import type { ExtraPlace } from '../people/extras.js';
import { turned } from '../squares/kit.js';
import type { Spot2 } from '../squares/squares-plan.js';
import { AMPH, BEACH, COLLEGE, COW, EXCELSIOR, GREENWAY, LAKE, LIBRARY, STADIUM, TOWER, YARD } from './east-plan.js'; // prettier-ignore

type Row = readonly [along: number, out: number, turn: number, doing: Post['doing'], y?: number];

/** Posts on the axes of a place: turned with it, and `y` only for a floor of its own. */
const at = (
  home: Spot2,
  yaw: number,
  place: ExtraPlace,
  rows: readonly Row[],
  when?: Post['when'],
): readonly Post[] =>
  rows.map(([along, out, turn, doing, y]) => {
    const [x, z] = turned(home, yaw, along, out);
    return {
      x,
      z,
      yaw: yaw + turn,
      doing,
      place,
      ...(when && { when }),
      ...(y !== undefined && { y }),
    };
  });

const { hall, metapan, royal, tita, donut } = EXCELSIOR;

/** On the benches of the bowl, in twos and threes, all of them looking down at the band. */
function seated(): readonly Row[] {
  const { from, every } = AMPH.rows;
  return [[0, -0.1], [0, -0.04], [0, 0.5], [1, 0.2], [1, 0.16], [1, -0.55], [2, 0.02], [2, -0.45], [3, 0.42], [3, -0.12], [3, -0.16], [5, 0.1], [7, -0.05]].map(([row, turn]) => {
    const r = from + row! * every;
    return [Math.sin(turn!) * r, Math.cos(turn!) * r, Math.PI + turn!, 'sit'];
  }); // prettier-ignore
}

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
  // Tai chi at the foot of the tower. The tower does not move either.
  ...at(TOWER.at, TOWER.door, 'mclaren', [
    [-2.4, 11.5, 3.1, 'tai-chi'],
    [0, 12.6, 3.1, 'tai-chi'],
    [2.4, 11.4, 3.1, 'tai-chi'],
    [4.6, 9.6, 2.6, 'look'],
  ]),
  ...at(
    AMPH.stage,
    AMPH.yaw,
    'mclaren',
    [
      [-2, 1.2, 0, 'play', AMPH.deckY],
      [0.2, 1.5, 0.1, 'play', AMPH.deckY],
      [2.4, 1.1, -0.1, 'play', AMPH.deckY],
      [0, -2.35, 0, 'dance', AMPH.deckY + 0.25],
      [-3.4, 8.4, 2.9, 'dance'],
      [-1.2, 9.8, 3.3, 'dance'],
      [3, 9.2, 3, 'dance'],
      [5.4, 11, 2.7, 'stand'],
      ...seated(),
    ],
    'day',
  ),
  ...at(LAKE.shore.at, LAKE.shore.yaw, 'mclaren', [
    [-3.4, -1.1, 0, 'sit'],
    [6, 0.4, 0.2, 'look'],
  ]),
  ...at(YARD.at, 0, 'balboa', [
    // A mechanic who looks at a wheel, one who looks at him, and two who photograph everything.
    [-10.6, 28, 1.6, 'look'],
    [-9.4, 29.5, 2.6, 'stand'],
    [-17, 53, 3, 'look'],
    [-21, 52, 2.8, 'look'],
    [9, 42, 2.4, 'stand'],
  ]),
  ...at(COLLEGE.at, COLLEGE.yaw, 'balboa', [
    [-6, 5.6, 0.2, 'sit', COLLEGE.floorY],
    [-4.8, 5.6, -0.1, 'sit', COLLEGE.floorY],
    [5, 5.6, 0, 'sit', COLLEGE.floorY],
    [2, 2.6, 1.4, 'stand', COLLEGE.floorY],
    [3.2, 2.7, -1.5, 'stand', COLLEGE.floorY],
    [22.5, 13.4, 2.8, 'look'],
  ]),
  // Gardeners at their beds, two on the bench who only came for the bench, and the morning class.
  ...at(GREENWAY.squash, GREENWAY.yaw, 'valley', [
    [2.2, -5.2, -1.6, 'look'],
    [-6.6, -9, 1.4, 'look'],
    [3, 9.5, 2.6, 'stand'],
  ]),
  ...at([1156.2, 7291], -1.7, 'valley', [
    [-0.4, 0, 0.1, 'sit'],
    [0.45, 0, -0.1, 'sit'],
  ]),
  ...at([1122, 7391], GREENWAY.yaw, 'valley', [
    [-1.2, -16, 0, 'tai-chi'],
    [1.2, 14.5, 0, 'look'],
  ]),
  ...at(LIBRARY.door, LIBRARY.yaw, 'valley', [
    [-2.4, 3.6, 0.5, 'look'],
    [-3.6, 3.9, 1.4, 'stand'],
    [1.4, 5.2, 2.9, 'stand'],
  ]),
  // One who still comes on Sundays, and one who wonders when the condominiums are.
  ...at(turned(STADIUM.at, STADIUM.yaw, ...STADIUM.seats), STADIUM.yaw, 'candlestick', [
    [-0.9, 0.06, 0, 'sit'],
    [5.2, 1.4, 0.4, 'look'],
  ]),
  ...at([STADIUM.board[0], STADIUM.board[1]], STADIUM.board[2], 'candlestick', [
    [-1.2, 5, Math.PI, 'look'],
  ]),
  ...BEACH.hands.map((hand) => ({
    x: hand[0],
    z: hand[1],
    yaw: BEACH.wind,
    doing: 'look' as const,
    place: 'candlestick' as const,
  })),
  ...BEACH.tables.flatMap(([x, z, yaw], i) =>
    at([x, z], yaw, 'candlestick', [
      [-0.45, 0.78, Math.PI, 'sit'],
      [0.4, i === 0 ? -0.78 : 0.78, i === 0 ? 0 : Math.PI, 'sit'],
    ]),
  ),
  ...at([3486, 7364], BEACH.wind, 'candlestick', [
    [0, 0, 0.2, 'look'],
    [1.3, 0.3, -0.4, 'stand'],
    [-9, 8, 0, 'lounge'],
  ]),
  // The jam: five who go round, one who blows the whistle, and two who only lost their way.
  ...[5.2, 6.6, 7.6, 5.7, 7.2].map((r, i): Post => {
    const round = turned(COW.front, COW.yaw, ...COW.derby);
    const a = i * 0.55;
    return {
      x: round[0] + Math.sin(a) * r,
      z: round[1] + Math.cos(a) * r,
      yaw: a,
      doing: 'skate',
      round,
      place: 'rodeo',
    };
  }),
  ...at(COW.front, COW.yaw, 'rodeo', [
    [COW.derby[0], COW.derby[1], 0.4, 'stand'],
    [24.4, 12.5, 1.3, 'look'],
    [24.8, 11, 1.5, 'look'],
    [COW.bull[0] - 1, COW.bull[1] + 4.6, Math.PI - 0.2, 'look'],
    [COW.bull[0] + 0.6, COW.bull[1] + 4.9, Math.PI + 0.2, 'look'],
    [-5.6, 7.4, 1.4, 'stand'],
    [-4.2, 7.5, -1.5, 'stand'],
    [6, 7.6, 0, 'look'],
  ]),
]);

export const TRAILS: readonly Trail[] = Object.freeze([]);
