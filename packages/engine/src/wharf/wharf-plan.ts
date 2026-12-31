/**
 * Pier 39 and Fisherman's Wharf as numbers: where everything stands, in the metres of the city.
 *
 * Read off the outlines of OpenStreetMap (© its contributors, ODbL) and the building footprints of
 * DataSF (public domain), brought over with the same change of coordinates as the streets, and
 * squared up. Nothing here knows about three, so that the map and the tests can read it.
 */

export type Spot2 = readonly [x: number, z: number];
/** Left, near, right and far edge on the axes of whatever it belongs to. */
export type Rect = readonly [x0: number, z0: number, x1: number, z1: number];

/** The skin of the bay as it is drawn, see airport/land.ts, and what everybody walks on. */
export const WATER_Y = -0.35;
export const DECK_Y = 3.6;
export const SHORE_Y = 3.5;

/** Somewhere in the middle of it all, between the pier and the crab stands. */
export const WHARF = Object.freeze({ x: 480, z: -3400 });

/**
 * Pier 39 has axes of its own: z runs out from the street over the water, and x to the west.
 * Turned by this much it lies as it does in the city.
 */
export const PIER = Object.freeze({ x: 800, z: -3300, yawRad: -2.8035 });

/** The planks, all round, on the axes of the pier. */
export const DECK: readonly Spot2[] = Object.freeze([
  [38, 20],
  [28, 39],
  [-1, 91],
  [4, 144],
  [8, 189],
  [8, 201],
  [12, 244],
  [18, 246],
  [21, 289],
  [16, 293],
  [3, 309],
  [-18, 310],
  [-29, 316],
  [-53, 318],
  [-77, 314],
  [-92, 299],
  [-95, 258],
  [-86, 245],
  [-74, 219],
  [-60, 194],
  [-53, 182],
  [-47, 170],
  [-49, 145],
  [-54, 85],
  [-64, 56],
  [-83, 46],
  [-93, 38],
  [-89, 10],
  [-97, -14],
  [-91, -29],
  [-80, -40],
] as const);

/** The middle of the carousel, on the axes of the pier. */
export const CAROUSEL = Object.freeze({ x: -31.5, z: 246, r: 5.6 });

/** How big one of the floats at K-Dock is, and how far its boards are out of the water. */
export const FLOAT = Object.freeze({ long: 6.2, wide: 2.9, y: 0.2 });

/**
 * Each float: its middle in the city, and which way its long side runs. Only those in sight of
 * the rail: the herd fills these, and a basin of bare boards behind them would look deserted.
 */
export const FLOATS: readonly (readonly [x: number, z: number, yawRad: number])[] = Object.freeze([
  [673.4, -3521.1, 0.65],
  [670.5, -3527.6, 0.29],
  [668.7, -3534.5, 0.34],
  [666.7, -3541.5, 0.26],
  [665.3, -3550.2, 0.53],
  [670.0, -3553.7, 0.47],
  [673.8, -3556.4, 0.41],
  [677.6, -3559.1, 0.26],
  [680.2, -3551.6, 0.39],
  [683.5, -3544.4, 0.45],
  [680.7, -3543.1, 0.45],
  [683.9, -3536.0, 0.52],
  [687.3, -3537.4, 0.56],
  [680.8, -3533.2, 0.51],
  [683.5, -3526.9, 0.33],
  [687.1, -3529.1, 0.39],
  [692.0, -3530.3, 0.55],
] as const);

/** A dock of the marinas: its walk from end to end, and the slips along it. */
export interface Dock {
  readonly from: Spot2;
  readonly to: Spot2;
  /** Metres from one finger to the next, and how far they reach to the left and to the right. */
  readonly everyM: number;
  readonly left: number;
  readonly right: number;
}

export const DOCKS: readonly Dock[] = Object.freeze([
  { from: [749, -3434], to: [708, -3414], everyM: 8.4, left: 15, right: 15 },
  { from: [725, -3487], to: [667, -3460], everyM: 8.4, left: 18, right: 17 },
  { from: [793, -3504], to: [944, -3479], everyM: 8.2, left: 13, right: 14 },
  { from: [800, -3560], to: [932, -3539], everyM: 8.8, left: 16, right: 16 },
  { from: [788, -3612], to: [930, -3600], everyM: 14, left: 0, right: 16 },
  { from: [798, -3453], to: [960, -3429], everyM: 8.2, left: 12, right: 12 },
  { from: [823, -3399], to: [978, -3382], everyM: 9.4, left: 12, right: 12 },
  { from: [875, -3354], to: [989, -3337], everyM: 9.4, left: 11, right: 11 },
]);

/** Walls of rock and concrete that keep the swell out, by the corners of their middle line. */
export const BREAKWATERS: readonly (readonly Spot2[])[] = Object.freeze([
  [
    [1017, -3331],
    [936, -3606],
    [791, -3631],
    [769, -3622],
  ],
  [
    [672, -3601],
    [569, -3528],
  ],
] as const);

/** Pier 41, a narrow one, out to the end of that wall. */
export const PIER_41: readonly Spot2[] = Object.freeze([
  [553, -3523],
  [566, -3532],
  [652, -3403],
  [634, -3391],
] as const);

/** Pier 43 with the ferry arch, and Pier 45 with its sheds and the two grey ships. */
export const PIER_43: readonly Spot2[] = Object.freeze([
  [585, -3360],
  [583, -3345],
  [504, -3345],
  [496, -3376],
  [514, -3398],
  [536, -3387],
] as const);

export const PIER_45: readonly Spot2[] = Object.freeze([
  [150, -3360],
  [335, -3352],
  [334, -3371],
  [29, -3626],
  [-18, -3631],
  [-104, -3629],
  [-127, -3607],
] as const);

/** Pier 45's own axes: z runs out along its north-eastern side, x to the west of that. */
export const QUAY = Object.freeze({ x: 334, z: -3371, yawRad: -2.267 });
/** The long sheds on it, on those axes. */
export const SHEDS: readonly Rect[] = Object.freeze([
  [8, 45, 46, 219],
  [70, 125, 107, 301],
  [70, 314, 110, 500],
] as const);
/** The submarine and the liberty ship lie along the quay, by their middles, bows out. */
export const SUBMARINE = Object.freeze({ x: -10, z: 126, long: 95 });
export const LIBERTY = Object.freeze({ x: -12.6, z: 290, long: 134.6 });

/** The corner of Taylor and Jefferson with the great wheel, and the crab stands beside it. */
export const WHEEL = Object.freeze({ x: 303, z: -3281 });
/** Along the front of the two restaurants, each by its middle. They look east over the street. */
export const STANDS = Object.freeze({
  x: 282.6,
  wide: 5.6,
  at: [-3340.5, -3334, -3327.5, -3321, -3302.5, -3296, -3289.5, -3283],
} as const);
/** The restaurants behind them, over the lagoon. */
export const RESTAURANTS: readonly Rect[] = Object.freeze([
  [263.5, -3345, 279.6, -3316.5],
  [263.5, -3307, 279.6, -3278],
] as const);
/** The great wheel for riding on, by its middle, and how high up its hub is. */
export const BIG_WHEEL = Object.freeze({ x: 506, z: -3322, r: 20.6, hub: 24.4 });
/** Where the old streetcars stop on Jefferson, and one of them standing there. */
export const STOP = Object.freeze({ x: 336, z: -3281 });
export const STREETCAR = Object.freeze({ x: 322, z: -3274.4, yawRad: 1.731 });
/** The gate the ferries to the railway left through, and which way its arch is gone through. */
export const ARCH = Object.freeze({ x: 544, z: -3347.5 });
/** The way into the arcade, in the end of the first shed. */
export const ARCADE = Object.freeze({ x: 27, z: 45 });
/** Where the fishing boats lie. */
export const LAGOON: Rect = Object.freeze([120, -3338, 246, -3262] as const);

/** The edge of the land, west to east, from the fishing boats to the piers of the east. */
export const SHORE: readonly Spot2[] = Object.freeze([
  [118, -3318],
  [118, -3262],
  [256, -3262],
  [262, -3338],
  [262, -3354],
  [335, -3352],
  [345, -3372],
  [372, -3381],
  [421, -3375],
  [480, -3352],
  [504, -3350],
  [583, -3348],
  [650, -3398],
  [665, -3380],
  [680, -3342],
  [758, -3327],
  [889, -3312],
  [896, -3303],
  [952, -3274],
  [992, -3252],
  [1012, -3240],
] as const);

/** Out over the water from the shore, as far as anything here goes. */
const OFF_SHORE: readonly Spot2[] = Object.freeze([...SHORE, [1012, -3820], [118, -3820]] as const);
/** From the south side of the road along the water, where the city begins, out to its end. */
const NORTH_OF_THE_ROAD: readonly Spot2[] = Object.freeze([
  [118, -3820],
  [118, -3256],
  [296, -3272],
  [439, -3297],
  [575, -3317],
  [663, -3300],
  [737, -3286],
  [893, -3261],
  [1012, -3199],
  [1012, -3820],
] as const);

/** Where the catch is landed and packed, west of the boats. */
const FISH_ALLEY: readonly Spot2[] = Object.freeze([
  [-112, -3375],
  [118, -3375],
  [118, -3240],
  [-112, -3212],
] as const);
const FISH_PIER: readonly Spot2[] = Object.freeze([
  [-80, -3375],
  [118, -3375],
  [118, -3334],
  [-80, -3326],
] as const);
/** Along the water from the ferries to the pier. */
const PROMENADE: readonly Spot2[] = Object.freeze([
  [575, -3420],
  [900, -3420],
  [900, -3272],
  [737, -3286],
  [663, -3300],
  [575, -3317],
] as const);
/** The three-cornered lot across the road, where the coaches wait. */
const CAR_PARK: readonly Spot2[] = Object.freeze([
  [592, -3292],
  [742, -3262],
  [742, -3238],
  [600, -3218],
] as const);
/** The other lot, between the crab stands and the wheel. */
const TRIANGLE_LOT: readonly Spot2[] = Object.freeze([
  [328, -3350],
  [478, -3338],
  [478, -3300],
  [350, -3288],
] as const);
/** The bulge of the shore beyond that lot, where people stop to look at the boats. */
const LOOKOUT: readonly Spot2[] = Object.freeze([
  [328, -3395],
  [510, -3395],
  [510, -3344],
  [328, -3352],
] as const);

/**
 * What the open data of the city must leave out here, in the shape of an `OuterArea`: no houses
 * and no trees where the wharf puts its own, no streets on the piers, and the ground as flat as
 * the wharf takes it to be.
 * A function, so that the game, which never asks, need not download it.
 */
export const wharfOwns = () =>
  Object.freeze({
    houses: Object.freeze([NORTH_OF_THE_ROAD]),
    streets: Object.freeze([OFF_SHORE]),
    furniture: Object.freeze([NORTH_OF_THE_ROAD]),
    level: Object.freeze([
      Object.freeze({
        within: Object.freeze([...SHORE, [1012, -3185], [893, -3230], [118, -3230]] as const),
        y: SHORE_Y,
        fadeM: 70,
      }),
    ]),
    sheds: Object.freeze([FISH_ALLEY]),
    ground: Object.freeze([
      Object.freeze({ within: FISH_PIER, kind: 'paving' as const }),
      Object.freeze({ within: PROMENADE, kind: 'paving' as const }),
      Object.freeze({ within: CAR_PARK, kind: 'parking' as const }),
      Object.freeze({ within: LOOKOUT, kind: 'paving' as const }),
      Object.freeze({ within: TRIANGLE_LOT, kind: 'parking' as const }),
    ]),
    // Both are pins of the map already, see world/sight-pins.ts.
    places: Object.freeze([]),
  });

/** Whether a point is inside a ring of corners. */
export function isWithin(ring: readonly Spot2[], x: number, z: number): boolean {
  let isIn = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, zi] = ring[i] ?? [0, 0];
    const [xj, zj] = ring[j] ?? [0, 0];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) isIn = !isIn;
  }
  return isIn;
}
