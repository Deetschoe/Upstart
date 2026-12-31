/**
 * The places of the south that have code of their own: where they are, and how the map shows them.
 * Metres of the game, measured on OpenStreetMap.
 */

import type { Spot2 } from '../squares/squares-plan.js';
import type { SightSign } from '../ui/map-pins.js';
import { BALMY_WALLS, CLARION_WALLS, type WallRow } from './alley-walls.js';

export interface SouthPlace {
  readonly id: string;
  readonly name: string;
  /** What else people call it. */
  readonly also?: readonly string[];
  readonly sign: SightSign;
  readonly x: number;
  readonly z: number;
  /** Where somebody who comes to see it is put down, and which way they look. */
  readonly stand: { readonly x: number; readonly z: number; readonly headingRad: number };
}

/** The Castro Theatre: the middle of its front on Castro Street, which looks west. */
export const CASTRO = Object.freeze({
  front: { x: -1391.95, z: 1879.5 },
  yaw: -1.4948,
  /** The house that the survey has there. */
  outline: [
    [-1391.4, 1886.4],
    [-1390.8, 1894.6],
    [-1372, 1893.2],
    [-1344.7, 1888.8],
    [-1346.7, 1863.1],
    [-1385.4, 1863.8],
    [-1393.1, 1864.4],
    [-1396.3, 1875.3],
    [-1395.6, 1884.1],
  ] as const,
  flag: [-1449.5, 1843] as const,
  /** Where 18th Street crosses, and how far Castro Street is turned there. */
  corner: { x: -1393.9, z: 2002.2, yaw: 0.0764 },
});

/** Mission Dolores: the middles of both fronts on Dolores Street, which look east. */
export const DOLORES = Object.freeze({
  yaw: 1.7105,
  adobe: { x: -651.4, z: 1632.3 },
  basilica: { x: -656.5, z: 1611.6 },
});

/** The tiled steps at 16th Avenue and Moraga: the foot of them, and the head. */
export const TILED = Object.freeze({
  foot: [-4784, 2519.1] as const,
  head: [-4716.9, 2515.45] as const,
  halfM: 1.39,
});

/** The two slides of Seward Street: the middle between both, from the top to the foot. */
export const SEWARD = Object.freeze({
  line: [
    [-1827.7, 2355.2],
    [-1825.8, 2352.2],
    [-1825.6, 2350.2],
    [-1825.5, 2347.2],
    [-1825, 2345.2],
    [-1821.7, 2340.7],
  ] as readonly Spot2[],
});

/** The big dachshund on his pole, in the middle of Sloat Boulevard at 45th Avenue. */
export const DOGGIE = Object.freeze({ x: -7374, z: 4829.2, yaw: Math.PI / 2 });

/** The golden hydrant, at the upper corner of Dolores Park. */
export const HYDRANT = Object.freeze({ x: -774, z: 2324.2, yaw: -1.5 });

/**
 * 24th Street from one house of its corners to the next. For each string of paper: how far along it
 * hangs, and how far the houses are from the middle of the street there, to the south and north.
 */
/** Haight Street from its corner with Ashbury to the boutique, all on the north side. */
export const HAIGHT = Object.freeze({
  clock: { at: [-2437.31, 976.54] as Spot2, yaw: -0.61, high: 4.6, under: [-2438.25, 978.13] as Spot2 },
  shop: { at: [-2383.22, 967.14] as Spot2, yaw: 0.192 },
  player: { at: [-2414.64, 973.24] as Spot2, yaw: 0.175 },
  van: { at: [-2402.27, 974.29] as Spot2, yaw: -1.396 },
}); // prettier-ignore

export const CALLE = Object.freeze({
  from: [253.9, 2949.7] as Spot2,
  to: [445.6, 2935.1] as Spot2,
  strings: [
    [44, 8.32, 9.35],
    [54, 8.32, 9.3],
    [64, 9.39, 9.83],
    [72, 7.7, 9.21],
    [80, 8.99, 8.71],
    [128, 9.51, 9.92],
    [136, 9.48, 9.85],
    [144, 9.45, 8.62],
    [152, 9.43, 9.58],
    [160, 8.71, 9.93],
    [168, 8.38, 9.76],
    [176, 9.39, 9.6],
  ] as readonly (readonly [along: number, south: number, north: number])[],
  // Up on the pavement: the lane runs along the kerb, and nobody waits behind a parked car.
  car: { along: 121, south: 4.8 },
});

/** An alley of murals: from one end of its line to the other, and the walls on both sides. */
export interface Alley {
  readonly id: string;
  readonly name: string;
  readonly from: readonly [x: number, z: number];
  readonly to: readonly [x: number, z: number];
  readonly walls: readonly WallRow[];
  /** From where to where along it the model has a lawn instead of a lane. */
  readonly lane?: readonly [from: number, to: number];
  /** Which picture comes first. */
  readonly first: number;
}

export const ALLEYS: readonly Alley[] = Object.freeze([
  {
    id: 'clarion-alley',
    name: 'Clarion Alley',
    from: [-224.1, 1775.6],
    to: [-39.3, 1762.7],
    walls: CLARION_WALLS,
    lane: [100, 183],
    first: 0,
  },
  {
    id: 'balmy-alley',
    name: 'Balmy Alley',
    from: [587.8, 2924.3],
    to: [600.8, 3101.7],
    walls: BALMY_WALLS,
    first: 5,
  },
]);

export const SOUTH_PLACES: readonly SouthPlace[] = Object.freeze([
  {
    id: 'castro',
    name: 'Castro Theatre',
    sign: 'marquee',
    ...CASTRO.front,
    stand: { x: -1411.6, z: 1882.4, headingRad: 1.65 },
  },
  {
    id: 'mission-dolores',
    name: 'Mission Dolores',
    sign: 'bell',
    ...DOLORES.adobe,
    stand: { x: -633, z: 1623.5, headingRad: -1.66 },
  },
  {
    id: 'tiled-steps',
    name: '16th Avenue Tiled Steps',
    sign: 'steps',
    x: -4750,
    z: 2517.3,
    stand: { x: -4786.6, z: 2519.4, headingRad: 1.62 },
  },
  {
    id: 'clarion-alley',
    name: 'Clarion Alley',
    sign: 'spray',
    x: -128,
    z: 1768.9,
    stand: { x: -210.6, z: 1771.2, headingRad: 1.6 },
  },
  {
    id: 'balmy-alley',
    name: 'Balmy Alley',
    sign: 'spray',
    x: 594.4,
    z: 3013,
    stand: { x: 589, z: 2930, headingRad: 0.05 },
  },
  {
    id: 'haight-ashbury',
    name: 'Haight & Ashbury',
    sign: 'flower',
    x: -2436,
    z: 981,
    stand: { x: -2428.25, z: 976.66, headingRad: 1.746 },
  },
  {
    id: 'calle-24',
    name: '24th Street',
    also: ['Calle 24', 'Veinticuatro'],
    sign: 'papers',
    x: 374.9,
    z: 2945.1,
    stand: { x: 367.5, z: 2946, headingRad: 1.7 },
  },
  {
    id: 'seward-slides',
    name: 'Seward Street Slides',
    sign: 'slide',
    x: -1825.5,
    z: 2348,
    stand: { x: -1826.6, z: 2358.6, headingRad: 2.9 },
  },
  {
    id: 'golden-hydrant',
    name: 'Golden Fire Hydrant',
    sign: 'hydrant',
    x: HYDRANT.x,
    z: HYDRANT.z,
    stand: { x: -775.9, z: 2323.9, headingRad: 1.42 },
  },
  {
    id: 'doggie',
    name: 'The Doggie of Sloat',
    sign: 'dachshund',
    x: DOGGIE.x,
    z: DOGGIE.z,
    stand: { x: -7370.8, z: 4829.2, headingRad: -Math.PI / 2 },
  },
]);
