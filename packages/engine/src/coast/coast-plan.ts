/**
 * Where everything stands on the ocean coast, in the game's metres: x to the east, z to the south.
 * Numbers only, because the bake of the ground (`outer/areas/coast.ts`), the layer and the parts
 * that are fetched on the way there all have to agree about them.
 */

import { FOOT_Z } from '../outer/ground.js';
import type { Corners } from '../outer/areas/area.js';

/** The first dry x at a z, from the survey: the line the sea washes at. */
const SHORE: Corners = Object.freeze([
  [90, -8343], [110, -8333], [130, -8321], [210, -8299], [290, -8281], [370, -8265], [450, -8257],
  [530, -8249], [610, -8241], [690, -8233], [770, -8223], [850, -8211], [930, -8201],
  [1010, -8189], [1090, -8183], [1170, -8177], [1250, -8175], [1330, -8173], [1410, -8171],
  [1490, -8171], [1570, -8169], [1650, -8169], [1730, -8161], [1810, -8147], [1890, -8137],
  [1970, -8129], [2050, -8121], [2130, -8111], [2210, -8103], [2290, -8095], [2370, -8087],
  [2450, -8079], [2530, -8069], [2610, -8057], [2690, -8044], [2850, -8031], [2930, -8021],
  [3010, -8012], [3090, -8002], [3250, -7985], [3410, -7969], [3570, -7953], [3730, -7939],
  [3890, -7927], [3970, -7913], [4130, -7890], [4290, -7872], [4530, -7843], [4610, -7838],
  [4850, -7830], [4930, -7808], [5010, -7794], [5112, -7785], [5250, -7785], [5410, -7767],
  [5570, -7755], [5730, -7753], [5890, -7724], [6050, -7704], [6210, -7676], [6370, -7644],
  [6530, -7620], [6690, -7612], [6850, -7587], [7010, -7544], [7170, -7497], [7330, -7458],
  [7490, -7434], [7650, -7390], [7810, -7347], [7872, -7336],
] as const); // prettier-ignore

/** Ocean Beach, from the rocks under the Cliff House to where the haze lies at Sloat Boulevard. */
export const BEACH = Object.freeze({ fromZ: 135, toZ: 4700 });
/** The sea comes in on past it, under the cliffs, to where the city ends. */
export const SURF_TO_Z = FOOT_Z;
/** The sand at the water, and how far it stays nearly flat before it begins to rise. */
export const SAND_Y = 0.15;
export const FLAT_M = 22;

export function shoreAt(z: number): number {
  const first = SHORE[0]!;
  if (z <= first[0]) return first[1];
  for (let n = 1; n < SHORE.length; n += 1) {
    const [z1, x1] = SHORE[n]!;
    if (z > z1) continue;
    const [z0, x0] = SHORE[n - 1]!;
    return x0 + ((x1 - x0) * (z - z0)) / (z1 - z0);
  }
  return SHORE.at(-1)![1];
}

export interface Box {
  readonly x0: number;
  readonly z0: number;
  readonly x1: number;
  readonly z1: number;
}
const box = (x0: number, z0: number, x1: number, z1: number): Box =>
  Object.freeze({ x0, z0, x1, z1 });

export const isIn = ({ x0, z0, x1, z1 }: Box, x: number, z: number, more = 0): boolean =>
  x > x0 - more && x < x1 + more && z > z0 - more && z < z1 + more;

/**
 * The Sutro Baths. The ground of the bowl is taken down to the bottom of the pools, and everything
 * that is higher, then and now, is built on top of it. Then and now have the same water.
 */
export const BATHS = Object.freeze({
  /** The bottom of the pools, which is the city's own ground. */
  bottomY: 2.7,
  waterY: 3.75,
  deckY: 4.6,
  /** The deck goes on into the hill, which comes out of it by itself. */
  deck: box(-8353, -206, -8284, -70),
  /** The hall of 1896: half the length of a street block along the sea. */
  hall: box(-8353, -204, -8276, -66),
});

/** What is left of the pools. */
export const RUIN_POOLS: readonly Box[] = Object.freeze([
  box(-8344, -160, -8319, -94),
  box(-8319, -154, -8302, -120),
  box(-8347, -188, -8328, -169),
]);

/** The rock with the tunnel through it. Its shape is in `./headland.ts`. */
export const TUNNEL = Object.freeze({
  x: -8354,
  /** Its mouth at the baths, and the one over the surf. */
  z0: -210,
  z1: -272,
  half: 1.5,
  high: 2.7,
  floorY: 3.1,
  /** Where the sea comes in under the floor. */
  cleftZ: -240,
});
export const HEADLAND = box(-8412, -276, -8292, -208);

/** The Cliff House as it is now. The street is on its east side and the sea on the others. */
export const CLIFF_HOUSE = Object.freeze({
  floorY: 26.2,
  terraceY: 16.9,
  body: box(-8346, 14, -8326, 50),
  wing: box(-8346, -14, -8328, 14),
  terrace: box(-8372, 50, -8346, 76),
  /** The camera obscura on the terrace below. */
  obscura: Object.freeze({ x: -8362, z: 62 }),
});

/** Rocks that stand in the sea: the middle, how far to each side, and how high. */
export interface SeaRock {
  readonly x: number;
  readonly z: number;
  readonly rx: number;
  readonly rz: number;
  readonly high: number;
  /** White from the birds on it. */
  readonly white: number;
}
const rock = (x: number, z: number, rx: number, rz: number, high: number, white: number): SeaRock =>
  Object.freeze({ x, z, rx, rz, high, white });

export const SEA_ROCKS: readonly SeaRock[] = Object.freeze([
  rock(-8411, -86, 11, 26, 13, 0.25),
  rock(-8645, -176, 24, 20, 17, 0.8),
  rock(-8634, -145, 13, 11, 9, 0.6),
  rock(-8564, 56, 22, 22, 15, 0.7),
  rock(-8492, 78, 12, 11, 7, 0.5),
  rock(-8338, -411, 10, 8, 7, 0.4),
  rock(-8031, -920, 11, 7, 6, 0.3),
  rock(-7958, -761, 10, 11, 6, 0.2),
]);

/** What is left of the lighthouse, half a mile out, with its landing place on top. */
export const MILE_ROCK = Object.freeze({ x: -8017, z: -1547 });

/** The stone labyrinth on its point over the Golden Gate. */
export const LABYRINTH = Object.freeze({ x: -7614, z: -1002, r: 6.4, y: 22.6 });

/** The trail over the cliffs, and the way out to the labyrinth. */
export const LANDS_END_WAYS: readonly Corners[] = Object.freeze([
  [[-8009, -198], [-8063, -281], [-8130, -382], [-8145, -432], [-8127, -483], [-8106, -499], [-8046, -513], [-7992, -525], [-7940, -570], [-7931, -574], [-7822, -622], [-7785, -643], [-7720, -623], [-7633, -639], [-7598, -672], [-7560, -706], [-7556, -791], [-7566, -837], [-7510, -881], [-7365, -918]],
  [[-7626, -905], [-7620, -932], [-7613, -958], [-7614, -986]],
] as const); // prettier-ignore
/** Where the hill stands out of the way, and the bridge in the middle of the picture. */
export const LANDS_END_VIEWS = Object.freeze([
  Object.freeze({ x: -8119, z: -494.6, headingRad: 2.52 }),
  Object.freeze({ x: -7805.2, z: -636, headingRad: 2.55 }),
]);
/** Whether something would stand in that picture, or on the place itself. */
export const isInView = (x: number, z: number): boolean =>
  LANDS_END_VIEWS.some((view) => {
    const [dx, dz] = [x - view.x, z - view.z];
    const out = dx * Math.sin(view.headingRad) + dz * Math.cos(view.headingRad);
    const aside = Math.abs(dx * Math.cos(view.headingRad) - dz * Math.sin(view.headingRad));
    return Math.hypot(dx, dz) < 12 || (out > 0 && out < VIEW_M && aside < 6 + out * 0.3);
  });
export const VIEW_M = 110;

/** The brass viewer at the head of the path, and the bench beside it. */
export const VIEWER = Object.freeze({ x: -8262, z: -42, headingRad: -2.66 });

/** The road along the ocean south of Lincoln Way, which is a park now. */
export const DUNES_Z = Object.freeze({ from: 1665, to: 4690 });
