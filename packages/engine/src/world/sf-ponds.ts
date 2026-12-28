/**
 * Water with a hill under it: the lagoon of the Palace of Fine Arts, the lakes of the Presidio, a
 * reservoir on Russian Hill.
 *
 * The heights only know the sea, which is where the land is as low as the sea. These are painted
 * on the ground like a lawn is, so whoever must not be put down in water has to be told of them.
 * The outlines are those of `content/osm`, to within two metres, without anything smaller than a
 * garden pond.
 */

import { isInRing } from '../ui/map-view.js';

// prettier-ignore
export const SF_PONDS: readonly (readonly number[])[] = Object.freeze([
  [-2528,-2786, -2536,-2807, -2532,-2811, -2526,-2809, -2512,-2811, -2491,-2797, -2478,-2772, -2481,-2751, -2468,-2730, -2463,-2688, -2465,-2684, -2474,-2681, -2475,-2674, -2470,-2663, -2454,-2643, -2461,-2628, -2454,-2612, -2462,-2604, -2465,-2592, -2476,-2584, -2469,-2576, -2471,-2571, -2481,-2572, -2489,-2568, -2493,-2569, -2515,-2585, -2521,-2607, -2526,-2614, -2532,-2616, -2554,-2611, -2567,-2619, -2578,-2630, -2579,-2635, -2571,-2640, -2551,-2639, -2536,-2645, -2531,-2655, -2524,-2682, -2539,-2705, -2551,-2717, -2561,-2718, -2582,-2709, -2590,-2712, -2591,-2721, -2575,-2744, -2552,-2747, -2540,-2754, -2547,-2767, -2548,-2779, -2542,-2784, -2537,-2771, -2532,-2772, -2528,-2776],
  [1520,-658, 1514,-649, 1502,-633, 1486,-619, 1472,-610, 1482,-621, 1481,-622, 1493,-633],
  [-2599,-2410, -2591,-2398, -2581,-2396, -2577,-2388, -2564,-2385, -2563,-2383, -2573,-2369, -2597,-2380, -2604,-2380, -2600,-2393, -2608,-2408, -2604,-2411],
  [1428,-86, 1396,-56, 1404,-49, 1416,-52, 1435,-45, 1442,-47, 1452,-58, 1452,-62, 1435,-75, 1415,-59, 1413,-62, 1430,-80],
  [-114,-2538, -106,-2481, -50,-2489, -58,-2546],
]);

const every = (ring: readonly number[], rest: number): readonly number[] =>
  ring.filter((_, n) => n % 2 === rest);

/** Asked for every point of a map, nearly all of which are nowhere near. */
const BOXES = Object.freeze(
  SF_PONDS.map((ring) => ({
    ring,
    minX: Math.min(...every(ring, 0)),
    maxX: Math.max(...every(ring, 0)),
    minZ: Math.min(...every(ring, 1)),
    maxZ: Math.max(...every(ring, 1)),
  })),
);

export function isSfPond(x: number, z: number): boolean {
  for (const { ring, minX, maxX, minZ, maxZ } of BOXES) {
    if (x >= minX && x <= maxX && z >= minZ && z <= maxZ && isInRing(ring, x, z)) return true;
  }
  return false;
}
