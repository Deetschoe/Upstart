/**
 * What the other parks of the south are known for, and where it stands: Twin Peaks, Tank Hill, Kite
 * Hill, Mount Davidson, Glen Canyon and the bowls of Potrero del Sol. In the game's metres, `[x, z]`.
 * Numbers only: the bake of the ground (`outer/areas/south.ts`) and what is put up have to agree.
 *
 * The outlines and the ways are OpenStreetMap's.
 */

import type { Corners } from '../outer/areas/area.js';

/** A place where rock comes out of a hill: how wide it lies, and how big its biggest piece is. */
export type Crag = readonly [x: number, z: number, wide: number, big: number];

export const TWIN_PEAKS = Object.freeze({
  x: -2495,
  z: 2860,
  /** Grass and scrub from one end to the other. There is not a tree on it. */
  open: Object.freeze([
    [-2554, 2691], [-2567, 2742], [-2639, 2776], [-2612, 2878], [-2610, 2916], [-2636, 2977],
    [-2658, 3087], [-2691, 3110], [-2697, 3133], [-2710, 3133], [-2728, 3241], [-2720, 3242],
    [-2720, 3282], [-2689, 3327], [-2667, 3331], [-2639, 3331], [-2624, 3322], [-2612, 3329],
    [-2539, 3206], [-2513, 3216], [-2498, 3233], [-2492, 3263], [-2494, 3308], [-2443, 3338],
    [-2415, 3365], [-2371, 3377], [-2335, 3374], [-2316, 3362], [-2306, 3337], [-2322, 3273],
    [-2378, 3221], [-2429, 3191], [-2448, 3164], [-2409, 3052], [-2390, 3055], [-2387, 3030],
    [-2420, 2957], [-2415, 2925], [-2349, 2851], [-2329, 2791], [-2307, 2772], [-2289, 2764],
    [-2268, 2712], [-2267, 2659], [-2253, 2651], [-2252, 2621], [-2214, 2587], [-2211, 2557],
    [-2247, 2494], [-2281, 2485], [-2356, 2506], [-2450, 2491], [-2467, 2531], [-2484, 2541],
    [-2552, 2568], [-2614, 2564], [-2640, 2578], [-2575, 2640],
  ]) as Corners,
  /** The wall at Christmas Tree Point, on the edge of the pavement, with the whole city below it. */
  overlook: Object.freeze([
    [-2487, 2649.5], [-2478, 2647.5], [-2469, 2649], [-2458, 2653.5], [-2445, 2659],
    [-2432, 2663], [-2418, 2666.5], [-2406, 2671.5], [-2397, 2679], [-2390.5, 2689],
  ]) as Corners,
  scopes: Object.freeze([
    [-2474, 2650.6], [-2452, 2658.4], [-2428, 2666.6], [-2403, 2676.5],
  ]) as Corners,
  /** The city's radio station. The survey took its mast for the roof of a house. */
  radio: Object.freeze({
    house: Object.freeze([
      [-2404.9, 2715.8], [-2413.2, 2719.4], [-2414.8, 2718.2], [-2413.8, 2709.1], [-2412, 2708.4],
      [-2404.7, 2713.9],
    ]) as Corners,
    site: Object.freeze([[-2416, 2707], [-2403.5, 2707], [-2403.5, 2721], [-2416, 2721]]) as Corners,
    footY: 258,
    roofY: 264.6,
    mast: Object.freeze({
      x: -2410.6,
      z: 2714.4,
      footY: 264.5,
      highY: 288,
      halfM: 1.4,
      stages: 7,
      dishes: [[275, 0.5, 0.9], [279, 2.6, 0.7], [272, -2, 0.8]] as const,
      rings: [283],
    }),
  }),
  /** The ways over both tops. */
  ways: Object.freeze([
    [
      [-2477, 2773], [-2480, 2783], [-2469, 2781], [-2466, 2786], [-2463, 2815], [-2462, 2821],
      [-2476, 2830], [-2481, 2837], [-2480, 2845], [-2476, 2849], [-2477, 2858], [-2484, 2873],
      [-2491, 2879], [-2496, 2901], [-2497, 2916],
    ],
    [[-2481, 2837], [-2485, 2839], [-2487, 2845], [-2483, 2847], [-2480, 2845]],
    [
      [-2512, 2954], [-2494, 2962], [-2494, 2965], [-2500, 2967], [-2503, 2975], [-2500, 2985],
      [-2507, 2993], [-2500, 3005], [-2504, 3011], [-2505, 3027], [-2518, 3051], [-2528, 3061],
      [-2542, 3067], [-2554, 3080], [-2580, 3101], [-2589, 3102],
    ],
  ]) as readonly Corners[],
  crags: Object.freeze([
    [-2500, 2834, 7, 1.7], [-2464, 2850, 8, 2.1], [-2492, 2862, 4, 1.1], [-2520, 3016, 7, 2],
    [-2494, 3036, 8, 2.4], [-2526, 3052, 6, 1.6], [-2470, 2995, 7, 1.9], [-2455, 2800, 7, 1.8],
    [-2538, 3122, 8, 2.2],
  ]) as readonly Crag[],
  /** Where the grass stands high: round either top, and below the wall. Radius last. */
  meadows: Object.freeze([
    [-2482, 2842, 46], [-2508, 3032, 50], [-2430, 2645, 34],
  ]) as readonly (readonly [x: number, z: number, radius: number])[],
}); // prettier-ignore

export const TANK_HILL = Object.freeze({
  x: -2505,
  z: 2125,
  /** Eucalyptus grows behind the top, and nothing in front of it. */
  open: Object.freeze([
    [-2565, 2030], [-2440, 2030], [-2440, 2060], [-2478, 2141], [-2521, 2141], [-2560, 2126],
  ]) as Corners,
  /** The round floor that a water tank stood on until 1957. */
  tank: Object.freeze({ x: -2511, z: 2129, radius: 8.6 }),
  ways: Object.freeze([
    [
      [-2532, 2175], [-2520, 2169], [-2518, 2159], [-2508, 2148], [-2504, 2136], [-2496, 2131],
      [-2494, 2113], [-2495, 2098], [-2501, 2093], [-2507, 2094], [-2512, 2102], [-2512, 2108],
      [-2533, 2144], [-2541, 2155],
    ],
    [[-2512, 2108], [-2521, 2108], [-2531, 2112], [-2546, 2123], [-2552, 2131]],
  ]) as readonly Corners[],
  crags: Object.freeze([
    [-2502, 2083, 9, 3], [-2513, 2088, 7, 2.4], [-2490, 2089, 6, 1.9], [-2484, 2106, 5, 1.4],
  ]) as readonly Crag[],
  meadows: Object.freeze([[-2504, 2098, 26]]) as readonly (readonly [number, number, number])[],
}); // prettier-ignore

export const KITE_HILL = Object.freeze({
  x: -1972,
  z: 2286,
  open: Object.freeze([
    [-1958, 2344], [-1937, 2322], [-1941, 2306], [-1916, 2290], [-1919, 2252], [-1932, 2253],
    [-1934, 2240], [-1978, 2239], [-1986, 2235], [-1989, 2219], [-2016, 2222], [-2028, 2341],
    [-1999, 2352],
  ]) as Corners,
  ways: Object.freeze([
    [
      [-1983, 2286], [-1978, 2279], [-1982, 2267], [-1979, 2261], [-1970, 2261], [-1958, 2265],
      [-1948, 2277], [-1936, 2294], [-1917, 2306],
    ],
    [[-1983, 2286], [-1969, 2283], [-1961, 2284], [-1936, 2294]],
    [[-1983, 2286], [-1972, 2314], [-1968, 2336], [-1967, 2352]],
    [[-1983, 2286], [-1988, 2297], [-1987, 2312], [-1994, 2330], [-2005, 2336], [-2018, 2335]],
    [[-1969, 2283], [-1971, 2287], [-1969, 2294], [-1961, 2310], [-1948, 2332]],
    [[-1972, 2314], [-1961, 2310], [-1952, 2304], [-1943, 2291]],
    [[-1987, 2309], [-1971, 2324]],
    [[-1943, 2270], [-1942, 2266], [-1955, 2248], [-1982, 2243], [-1993, 2235], [-1995, 2220]],
    [[-1953, 2287], [-1952, 2277], [-1943, 2270]],
    [[-1949, 2300], [-1951, 2288]],
    [[-1981, 2290], [-1968, 2297], [-1951, 2291]],
  ]) as readonly Corners[],
  crags: Object.freeze([
    [-1993, 2274, 5, 1.4], [-1966, 2275, 4, 1.1], [-2000, 2311, 6, 1.5], [-1938, 2272, 4, 1],
  ]) as readonly Crag[],
  meadows: Object.freeze([[-1974, 2288, 36]]) as readonly (readonly [number, number, number])[],
}); // prettier-ignore

export const DAVIDSON = Object.freeze({
  /** The cross stands at the end of the clearing and looks east, where the sun comes up. */
  x: -3128,
  z: 4513,
  /** The ground there, which the survey has to a hand's breadth. */
  y: 281.7,
  highM: 31.4,
  clearing: Object.freeze([
    [-3141, 4501], [-3126, 4500], [-3076, 4511], [-3076, 4524], [-3122, 4526], [-3141, 4520],
  ]) as Corners,
  /** The slope over the eastern streets, which the wood never took. */
  open: Object.freeze([
    [-3006, 4492], [-3000, 4420], [-2976, 4350], [-2896, 4293], [-2862, 4339], [-2900, 4342],
    [-2881, 4387], [-2879, 4536], [-2940, 4547], [-2994, 4520],
  ]) as Corners,
}); // prettier-ignore

/** The walls of red rock over Glen Canyon, where people learn to climb. */
export const GLEN = Object.freeze({
  x: -2010,
  z: 4270,
  ways: Object.freeze([
    [
      [-2136, 4079], [-2146, 4086], [-2148, 4079], [-2160, 4086], [-2171, 4083], [-2186, 4059],
      [-2201, 4051], [-2208, 4042], [-2238, 4036], [-2263, 4025], [-2275, 4011], [-2298, 3993],
    ],
    [
      [-2298, 3993], [-2319, 3987], [-2303, 4008], [-2297, 4022], [-2279, 4042], [-2261, 4048],
      [-2244, 4058], [-2217, 4077], [-2187, 4105], [-2160, 4125],
    ],
    [[-2163, 4088], [-2187, 4105]],
    [
      [-1935, 4223], [-1920, 4232], [-1914, 4239], [-1903, 4244], [-1900, 4253], [-1891, 4257],
      [-1883, 4255], [-1880, 4260], [-1871, 4263], [-1863, 4268], [-1855, 4267], [-1847, 4275],
      [-1833, 4285], [-1817, 4307],
    ],
    [
      [-1906, 4190], [-1891, 4216], [-1878, 4226], [-1873, 4242], [-1863, 4251], [-1855, 4267],
    ],
    [[-1899, 4256], [-1904, 4269], [-1906, 4281], [-1904, 4302], [-1906, 4319], [-1901, 4340]],
    [[-1925, 4194], [-1920, 4232]],
    [[-1955, 4211], [-1940, 4218], [-1935, 4223]],
  ]) as readonly Corners[],
  crags: Object.freeze([
    [-2157, 4099, 14, 5.2], [-2228, 4043, 11, 4], [-2266, 4027, 8, 3], [-2090, 4558, 10, 3.8],
    [-1858, 4285, 11, 4.4], [-1878, 4264, 9, 3.4], [-1913, 4246, 9, 3.6], [-1945, 4229, 8, 3],
    [-1912, 4299, 9, 3.2],
  ]) as readonly Crag[],
}); // prettier-ignore

/** The skatepark at Potrero del Sol: two bowls with a run between them, and a floor with ledges. */
export const BOWLS = Object.freeze({
  x: 1226,
  z: 3172,
  /** All the concrete. The path of the park goes round it. */
  pad: Object.freeze([
    [1204, 3150], [1201, 3152], [1199, 3157], [1200, 3162], [1205, 3169], [1212, 3174],
    [1219, 3183], [1223, 3190], [1227, 3199], [1239, 3201], [1249, 3188], [1251, 3175],
    [1243, 3172], [1236, 3166], [1236, 3163], [1233, 3161], [1228, 3162], [1226, 3154],
    [1223, 3152], [1218, 3150], [1214, 3149], [1209, 3148],
  ]) as Corners,
  /** The floor lies this far over the lawn, so that the bowls need not go below it. */
  deckM: 1.5,
  /** How far in from the edge it has got there. */
  riseM: 4,
  /** Round holes that run into each other. Radius last. */
  bowls: Object.freeze([
    [1214, 3160, 7.2], [1207.5, 3157.5, 5], [1237, 3183, 7.5], [1231.5, 3190, 5.2],
  ]) as readonly (readonly [x: number, z: number, radius: number])[],
  /** The snake run from the one bowl to the other. */
  run: Object.freeze([[1217, 3165], [1222, 3170], [1226, 3172], [1232, 3178]]) as Corners,
  runHalfM: 2.3,
}); // prettier-ignore

/** Rocks and high grass stay this far off the middle of a path. */
const WAY_WIDE_M = 1.9;

export const isOnWay = (ways: readonly Corners[], x: number, z: number, wideM = 0): boolean =>
  ways.some((way) => awayFromLine(way, x, z) < WAY_WIDE_M + wideM);

/** How far a place is from a line of straight pieces. */
export function awayFromLine(line: Corners, x: number, z: number): number {
  let nearest = Infinity;
  for (let n = 1; n < line.length; n += 1) {
    const [ax, az] = line[n - 1]!;
    const [bx, bz] = line[n]!;
    const [dx, dz] = [bx - ax, bz - az];
    const along = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1);
    const share = Math.min(1, Math.max(0, along));
    nearest = Math.min(nearest, Math.hypot(x - ax - dx * share, z - az - dz * share));
  }
  return nearest;
}

/** A ring of corners, for ground that is round. */
export const roundAt = (x: number, z: number, radius: number, corners = 24): Corners =>
  Array.from({ length: corners }, (_, n) => {
    const turn = (n / corners) * Math.PI * 2;
    return [x + Math.sin(turn) * radius, z + Math.cos(turn) * radius] as const;
  });

/** So far of the shore, from north to south. */
export type Stretch = readonly [fromZ: number, toZ: number];

/** The height of the land at places along the shore, from north to south. */
export type Levels = readonly (readonly [z: number, y: number])[];

/** Where the port's land by Hunters Point stops, along the last metre of the survey. */
export const PORT_EDGE = Object.freeze({
  x: 4000,
  z: 4190,
  wideM: 13,
  /** As high as the yards behind them. Beyond the line there is no ground to ask. */
  wharves: Object.freeze([
    [[3796, 3.2], [3824, 3.72], [3856, 4.09], [3880, 3.9], [3896, 4.03]],
    [
      [4012, 3.5], [4056, 3], [4104, 3.19], [4176, 3.69], [4208, 3.87], [4232, 3.87], [4272, 3.5],
      [4304, 3.03], [4348, 2.5],
    ],
  ]) as readonly Levels[],
  banks: Object.freeze([[3764, 3796], [3896, 4012], [4412, 4616]]) as readonly Stretch[],
}); // prettier-ignore

/** How high the wharf lies at `z`, or null where there is none. */
export function wharfAt(z: number): number | null {
  for (const levels of PORT_EDGE.wharves) {
    const next = levels.findIndex(([at]) => at >= z);
    if (next < 0 || z < levels[0]![0]) continue;
    const [[z0, y0], [z1, y1]] = [levels[Math.max(0, next - 1)]!, levels[next]!];
    return z1 === z0 ? y1 : y0 + ((y1 - y0) * (z - z0)) / (z1 - z0);
  }
  return null;
}
