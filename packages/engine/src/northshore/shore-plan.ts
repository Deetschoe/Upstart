/**
 * The northern shore as numbers, from Hyde Street Pier to the bridge: where everything stands, in
 * the metres of the city.
 *
 * Read off the outlines of OpenStreetMap (© its contributors, ODbL), brought over with the same
 * change of coordinates as the streets, and squared up. Nothing here knows about three, so that
 * the bake, the map and the tests can read it.
 */

import type { Corners } from '../outer/areas/area.js';
import type { Dock, Rect, Spot2 } from '../wharf/wharf-plan.js';

/** The skin of the bay as it is drawn, see airport/land.ts. */
export const WATER_Y = -0.35;

// -- Fort Mason ------------------------------------------------------------------------------------

/** The yard of the port, and how high its tar lies. */
export const QUAY_Y = 3.6;
/**
 * Fort Mason has axes of its own: z runs out over the water along the piers, and x to the west.
 * Its nought is in the lot between the buildings.
 */
export const PORT = Object.freeze({ x: -1060, z: -3090, yawRad: -2.987 });

export type HouseName = 'A' | 'B' | 'C' | 'D' | 'E';
/** The five long houses, on those axes. */
export const HOUSES: Readonly<Record<HouseName, Rect>> = Object.freeze({
  A: Object.freeze([74, -67.4, 90.4, 79.6] as const),
  B: Object.freeze([39.4, -12.4, 62, 50.8] as const),
  C: Object.freeze([8.4, -12.6, 31, 50.6] as const),
  D: Object.freeze([-57.6, -12.8, -35, 50.8] as const),
  E: Object.freeze([-86.2, -12.4, -66, 51.4] as const),
});
/** The sheds on the three piers. */
export const PIER_SHEDS: readonly Rect[] = Object.freeze([
  Object.freeze([72.6, 87, 89.6, 217.6] as const),
  Object.freeze([-27, 87, 0.6, 263.2] as const),
  Object.freeze([-133.6, 87.4, -98.4, 263.6] as const),
]);
/**
 * Founders, Inc. is at Fort Mason by its own word, and the point in the foot of its page lies
 * between houses B and C, two metres nearer to C. Which of the two is a guess.
 */
export const FOUNDERS_HOUSE: HouseName = 'C';
/** Its door is in the long side to the lot. */
export const FOUNDERS_DOOR = Object.freeze({ x: 8.4, z: 6.5 });

const port = (x: number, z: number): Spot2 => {
  const [s, c] = [Math.sin(PORT.yawRad), Math.cos(PORT.yawRad)];
  return Object.freeze([PORT.x + x * c + z * s, PORT.z - x * s + z * c] as const);
};
/** Everything between the bluff and the water, piers and all, on the axes of the port. */
export const PORT_YARD: readonly Spot2[] = Object.freeze([
  [93, -71],
  [71, -106],
  [28, -104],
  [27, -88],
  [-38, -44],
  [-82, -23],
  [-97, 4],
  [-104, 86],
  [-140, 86],
  [-140, 270],
  [-94, 270],
  [-94, 86],
  [-31, 86],
  [-31, 268],
  [5, 268],
  [5, 86],
  [68, 86],
  [68, 222],
  [94, 222],
] as const);
/** Where the grass of the bluff is kept off the tar, from the gate round to the pier in the east. */
export const BLUFF: readonly Spot2[] = Object.freeze([
  [28, -104],
  [27, -88],
  [-38, -44],
  [-56, -35.6],
] as const);
export const BLUFF_EAST: readonly Spot2[] = Object.freeze([
  [-84, -21],
  [-97, 4],
  [-104, 86],
] as const);
/** The stairs up to the meadow go between those two. */
export const MEADOW_STAIRS = Object.freeze({ x: -76, z: -27, yawRad: 2.62 });

/** The lawn above, in the metres of the city: its statue, and where the palms are. */
export const STATUE = Object.freeze({ x: -915, z: -2919, yawRad: Math.PI });
export const PALMS: readonly Spot2[] = Object.freeze([
  [-934, -2902],
  [-928, -2908],
  [-956, -2893],
  [-962, -2899],
  [-901, -2934],
  [-985, -2905],
  [-979, -2912],
  [-896, -2905],
] as const);

// -- Aquatic Park ----------------------------------------------------------------------------------

/** The pier that goes round the cove: the middle of its deck, from the land to its end. */
export const CURVED_PIER: readonly Spot2[] = Object.freeze([
  [-657, -3262],
  [-663, -3300],
  [-666, -3340],
  [-663, -3386],
  [-653, -3425],
  [-634, -3463],
  [-606, -3499],
  [-572, -3525],
  [-533, -3541],
  [-503, -3543],
  [-484, -3540],
] as const);
export const CURVED_HALF = 8.6;
/** The round place at its end. */
export const PIER_END = Object.freeze({ x: -470, z: -3533, r: 17 });
export const CURVED_Y = 3.1;

/** The white house like a ship: its middle, and which way its bow points. */
export const BATHHOUSE = Object.freeze({ x: -416, z: -3064.5, yawRad: 1.73, long: 77, wide: 19 });
/** Its lowest floor, and the walk between it and the sand. */
export const BATH_Y = 2.4;
const BATH_PAD: Corners = Object.freeze([
  [-486, -3079],
  [-358, -3094],
  [-358, -3077],
  [-486, -3071],
]);
/** The walk in front of it, where the map has trees. */
const BATH_WALK: Corners = Object.freeze([
  [-490, -3056],
  [-486, -3100],
  [-352, -3121],
  [-350, -3070],
]);
/** Sand from that walk down to the water, where the map has the lawn go on. */
const COVE_SAND: Corners = Object.freeze([
  [-492, -3064],
  [-488, -3094],
  [-439, -3095],
  [-372, -3118],
  [-265, -3196],
  [-248, -3182],
  [-324, -3112],
  [-358, -3091],
]);
/** The two round towers that once spoke to the swimmers. */
export const TOWERS: readonly Spot2[] = Object.freeze([
  [-300, -3100],
  [-535, -3085],
] as const);
/** The water's edge of the beach, from the pier of the ships round to the west. */
export const COVE_BEACH: readonly Spot2[] = Object.freeze([
  [-182, -3266],
  [-211, -3222],
  [-265, -3192],
  [-370, -3114],
  [-439, -3091],
  [-485, -3090],
] as const);
/** The steps to sit on over the beach, from end to end. */
export const BLEACHERS = Object.freeze({ from: [-356, -3083], to: [-318, -3099] } as const);
const BLEACHER_PAD: Corners = Object.freeze([
  [-358, -3082],
  [-318, -3098],
  [-328, -3120],
  [-368, -3104],
]);

/** Hyde Street Pier: the planks, all round. */
export const SHIP_PIER: readonly Spot2[] = Object.freeze([
  [-142, -3318],
  [-156, -3329],
  [-196, -3371],
  [-253, -3426],
  [-324, -3490],
  [-312, -3502],
  [-240, -3440],
  [-184, -3384],
  [-140, -3340],
  [-128, -3326],
] as const);
export const SHIP_PIER_Y = 3.1;
/** Those that lie at it: the middle of each, which way its bow points, and its length. */
export const SQUARE_RIGGER = Object.freeze({ x: -279, z: -3424, yawRad: 0.83, long: 78 });
export const FERRY_BOAT = Object.freeze({ x: -222, z: -3462, yawRad: 0.82, long: 83 });
/** The table that turns the cable cars, at the foot of Hyde Street. */
export const TURNTABLE = Object.freeze({ x: -182, z: -3134, r: 5.4, y: 8.4 });
/** The rails up from it to the street, and where they meet it. */
export const CAR_TRACK: readonly Spot2[] = Object.freeze([
  [-177.7, -3130.9],
  [-172, -3130.4],
  [-159, -3121],
  [-138, -3105.5],
  [-126, -3094.5],
  [-121, -3084],
] as const);
/** Homes on the map, which are the sheds at the head of the pier. */
const PIER_HEAD: Corners = Object.freeze([
  [-172, -3346],
  [-120, -3346],
  [-120, -3252],
  [-138, -3252],
  [-150, -3262],
  [-164, -3290],
]);

// -- The Marina ------------------------------------------------------------------------------------

/** The kites are flown and the ball is thrown on this lawn. */
export const GREEN: readonly Spot2[] = Object.freeze([
  [-2018, -3014],
  [-2027, -3068],
  [-1497, -3156],
  [-1485, -3100],
] as const);

/** A dock, and how high the quay is where its gangway begins; `null` where none goes down. */
export type Mooring = Dock & { readonly top: number | null };
/** The western yacht harbour, by the houses of the clubs. */
export const WEST_DOCKS: readonly Mooring[] = Object.freeze([
  { from: [-2396, -2961], to: [-2190, -2999], everyM: 9, left: 0, right: 12, top: 2.2 },
  { from: [-2336, -3047], to: [-2150, -3017], everyM: 9.4, left: 12, right: 0, top: null },
  { from: [-2334, -3108], to: [-2165, -3172], everyM: 9.6, left: 13, right: 13, top: null },
  { from: [-2055.6, -3079.1], to: [-2220, -3051], everyM: 9.4, left: 12, right: 0, top: 4.2 },
  { from: [-2041.4, -3116.4], to: [-1872, -3142], everyM: 11.4, left: 14, right: 0, top: 2.9 },
  { from: [-1979.2, -3109.7], to: [-1990, -3172], everyM: 10, left: 13, right: 13, top: 2.8 },
  { from: [-1926.9, -3117.7], to: [-1937, -3182], everyM: 10, left: 13, right: 13, top: 2.9 },
] as const);
/** The eastern one, between the green and Fort Mason. */
export const EAST_DOCKS: readonly Mooring[] = Object.freeze([
  { from: [-1456.4, -3154.2], to: [-1272, -3186], everyM: 9.2, left: 12, right: 12, top: 2.9 },
  { from: [-1450.4, -3117.3], to: [-1226, -3154], everyM: 9.2, left: 12, right: 0, top: 3.1 },
  { from: [-1315.3, -3099.7], to: [-1212, -3115], everyM: 9.2, left: 12, right: 12, top: 2.7 },
  { from: [-1309.2, -3065.6], to: [-1207, -3082], everyM: 9.2, left: 12, right: 12, top: 2.6 },
  { from: [-1303.8, -3031.8], to: [-1201, -3048], everyM: 9.2, left: 11, right: 11, top: 3 },
] as const);
/** Where the map has those docks as blocks of stone, which these float in place of. */
const HARBOURS: readonly Corners[] = Object.freeze([
  Object.freeze([
    [-2470, -2945],
    [-2470, -3145],
    [-2170, -3195],
    [-2040, -3222],
    [-1850, -3165],
    [-1850, -3115],
    [-2035, -3055],
    [-2035, -2960],
  ] as const),
  Object.freeze([
    [-1480, -3192],
    [-1190, -3160],
    [-1140, -3020],
    [-1190, -2985],
    [-1330, -2985],
    [-1480, -3100],
  ] as const),
]);

/** The organ the waves play, on the end of the jetty. */
export const ORGAN = Object.freeze({ x: -1849, z: -3325 });
/** The walk out there along the wall. */
export const JETTY: readonly Spot2[] = Object.freeze([
  [-2160, -3208],
  [-2090, -3232],
  [-1990, -3262],
  [-1900, -3298],
  [-1836, -3331],
] as const);

/** The middle of the Boulevard, from the corner in the west to where it turns off. */
export const BOULEVARD: readonly Spot2[] = Object.freeze([
  [-1998, -3002],
  [-1851, -3026],
  [-1799, -3035],
  [-1627, -3062],
  [-1545, -3076],
  [-1519, -3078],
  [-1500, -3074],
  [-1483, -3066],
] as const);
/** The fronts of its houses stand this far from it, and are this deep with the garden behind. */
export const FRONTS = Object.freeze({ backM: 21.5, deepM: 17, clearM: 40 });

// -- Crissy Field ----------------------------------------------------------------------------------

/** The edge of the water along the beach, going west. */
export const CRISSY_SHORE: readonly Spot2[] = Object.freeze([
  [-3104, -3063],
  [-3224, -3023],
  [-3388, -2997],
  [-3517, -2970],
  [-3706, -2941],
  [-3873, -2914],
  [-3932, -2927],
  [-4016, -2953],
  [-4124, -2992],
  [-4225, -3048],
] as const);
export const EAST_BEACH: readonly Spot2[] = Object.freeze([
  [-2600, -3099],
  [-2690, -3096],
  [-2758, -3081],
  [-2782, -3069],
  [-2847, -3064],
  [-2896, -3051],
  [-2930, -3029],
] as const);
/** The marsh behind the dunes, as far as the bought model leaves room for it. */
export const MARSH: readonly Spot2[] = Object.freeze([
  [-3070, -2955],
  [-3148, -2940],
  [-3620, -2862],
  [-3592, -2775],
  [-3486, -2785],
  [-3352, -2806],
  [-3240, -2832],
  [-3124, -2856],
  [-3070, -2870],
] as const);
/** The walk of boards over it, from the promenade to the street. */
export const BOARDWALK: readonly Spot2[] = Object.freeze([
  [-3122, -2968],
  [-3110, -2930],
  [-3104, -2890],
  [-3124, -2836],
] as const);

/** The old sheds of the airfield, in the metres of the city: middle, turn, width and depth. */
export interface HangarPlan {
  readonly x: number;
  readonly z: number;
  /** Which way its doors look. */
  readonly yawRad: number;
  readonly wide: number;
  readonly deep: number;
  readonly high: number;
}
export const HANGARS = Object.freeze([
  // The one by the bridge is The Hangar, open on its long side to the field.
  { x: -4396, z: -3010.5, yawRad: 1.34, wide: 35, deep: 49, high: 8.2 },
  { x: -4365, z: -2895, yawRad: 1.21, wide: 40, deep: 50, high: 8.2 },
  { x: -4327, z: -2833, yawRad: 1.13, wide: 58, deep: 36, high: 8.6 },
] as const) satisfies readonly HangarPlan[];
/** The concrete the open one stands on. */
export const HANGAR_Y = 3.6;
export const WARMING_HUT = Object.freeze({ x: -4534, z: -3276.5, yawRad: 0.4, long: 26, wide: 10 });

/** A strip along a line, as an outline: so far to its left and so far to its right. */
function along(line: readonly Spot2[], left: number, right: number): Corners {
  const side = (by: number): Spot2[] =>
    line.map(([x, z], i) => {
      const [ax, az] = line[Math.max(0, i - 1)] ?? [x, z];
      const [bx, bz] = line[Math.min(line.length - 1, i + 1)] ?? [x, z];
      const long = Math.hypot(bx - ax, bz - az) || 1;
      return [x + ((bz - az) / long) * by, z - ((bx - ax) / long) * by];
    });
  return Object.freeze([...side(left), ...side(-right).reverse()]);
}

const square = (x: number, z: number, half: number): Corners =>
  Object.freeze([
    [x - half, z - half],
    [x + half, z - half],
    [x + half, z + half],
    [x - half, z + half],
  ]);

const YARD: Corners = Object.freeze(PORT_YARD.map(([x, z]) => port(x, z)));
/** The model's own ground begins a little south of this, and has to be met where it is. */
const PAD: Corners = Object.freeze(
  ([[93, -60], [40, -56], [-38, -30], [-74, -14], [-86, 6], [-93, 86], [-136, 92], [-136, 268], [93, 268]] as const) // prettier-ignore
    .map(([x, z]) => port(x, z)),
);
/** Sand that comes up out of the water this high, and takes this long to get to the dunes. */
const beach = (line: readonly Spot2[], fadeM: number) =>
  Object.freeze({ within: along(line, 3, 3), y: 0.12, fadeM });

/** Kept open: for a kite to fly over, a plane to land on, a view of the bridge from the shore. */
// prettier-ignore
const OPEN_LAND: readonly Corners[] = Object.freeze([
  Object.freeze([[-2018, -3014], [-2024, -3071], [-1494, -3154], [-1485, -3100]] as const),
  Object.freeze([[-3666, -2684], [-3617, -2728], [-3605, -2773], [-3620, -2823], [-3660, -2859], [-3716, -2871], [-3995, -2857], [-4117, -2879], [-4185, -2898], [-4286, -2976], [-4331, -2928], [-4304, -2866], [-4264, -2797], [-4232, -2766], [-4092, -2737]] as const),
  Object.freeze([[-1120, -2909], [-1087, -2891], [-1047, -2896], [-1042, -2927], [-1005, -2935], [-1000, -2957], [-1050, -2990], [-1110, -2990]] as const),
  // The dunes between the bay and the field, and the ground before the open doors of The Hangar.
  Object.freeze([[-4210, -2915], [-4117, -2879], [-3995, -2857], [-3716, -2871], [-3620, -2862], [-3148, -2940], [-3070, -2955], [-3010, -2990], [-3010, -3090], [-3700, -3010], [-4210, -3090]] as const),
  Object.freeze([[-4384, -3040], [-4334, -3032], [-4324, -2976], [-4376, -2972]] as const),
]);

/** The floor of a hangar, as an outline. */
function floorPlan({ x, z, yawRad, wide, deep }: HangarPlan): Corners {
  const [s, c] = [Math.sin(yawRad), Math.cos(yawRad)];
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i = 0, j = 0]) => {
    const [a, b] = [(i * wide) / 2, (j * deep) / 2];
    return [x + a * c + b * s, z - a * s + b * c] as const;
  });
}

/**
 * What the open data must leave out here, in the shape of an `OuterArea`.
 * A function, so that the game, which never asks, need not download it.
 */
export const northOwns = () =>
  Object.freeze({
    houses: Object.freeze([
      YARD,
      PIER_HEAD,
      // The bathhouse, and the towers and the kiosk beside it.
      Object.freeze([[-470, -3090], [-365, -3105], [-365, -3040], [-470, -3040]] as const), // prettier-ignore
      along(BOULEVARD, 0, FRONTS.clearM),
      ...HANGARS.map(
        ({ x, z }) =>
      Object.freeze([[x - 16, z - 12], [x + 16, z - 12], [x + 16, z + 12], [x - 16, z + 12]] as const), // prettier-ignore
      ),
      Object.freeze([[-4542, -3284], [-4526, -3284], [-4526, -3268], [-4542, -3268]] as const), // prettier-ignore
    ]),
    streets: Object.freeze([YARD]),
    furniture: Object.freeze([YARD, PIER_HEAD, MARSH, BATH_WALK, ...HANGARS.map(floorPlan)]),
    treeless: OPEN_LAND,
    piers: Object.freeze([
      ...HARBOURS,
      // Hyde Street Pier, which is wider than the map has it, and the ferry, which is no pier.
      square(-241, -3410, 5),
      square(-291, -3467, 5),
      square(-187, -3435, 5),
    ]),
    level: Object.freeze([
      // The dunes first: where two of these meet, the later one has the last word.
      beach(CRISSY_SHORE, 30),
      beach(EAST_BEACH, 24),
      beach(COVE_BEACH, 14),
      Object.freeze({ within: MARSH, y: 0.35, fadeM: 16 }),
      Object.freeze({ within: PAD, y: QUAY_Y, fadeM: 12 }),
      // The bathhouse stands into the foot of the hill, and its walk along the sand is level. Both
      // of these are steep at the back: the street above is only two points of the ground away.
      Object.freeze({ within: BATH_PAD, y: BATH_Y, fadeM: 3 }),
      Object.freeze({ within: BLEACHER_PAD, y: 2, fadeM: 3 }),
      // The rails end on the slope of Hyde Street, round a table that has to be flat.
      Object.freeze({ within: square(TURNTABLE.x, TURNTABLE.z, 15), y: TURNTABLE.y, fadeM: 10 }),
      Object.freeze({ within: square(HANGARS[0].x, HANGARS[0].z, 30), y: HANGAR_Y, fadeM: 10 }),
    ]),
    // Workshops and offices, none of which has a back garden.
    sheds: Object.freeze([
      // The kiosks round the turntable.
      square(-172, -3116, 24),
      Object.freeze([[-4440, -3040], [-4340, -3040], [-4240, -2740], [-4330, -2740]] as const), // prettier-ignore
      Object.freeze([[-4275, -3010], [-4110, -3080], [-4100, -2930], [-4200, -2930]] as const), // prettier-ignore
    ]),
    // The map has the whole of the port as part of the park round it.
    ground: Object.freeze([
      Object.freeze({ within: YARD, kind: 'paving' as const, over: 'growth' as const }),
      Object.freeze({ within: COVE_SAND, kind: 'sand' as const, over: 'growth' as const }),
    ]),
  });
