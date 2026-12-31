/**
 * The places of the south that have code of their own: where they are, and how the map shows them.
 * Metres of the game, measured on OpenStreetMap.
 */

import type { SightSign } from '../ui/map-pins.js';
import { BALMY_WALLS, CLARION_WALLS, type WallRow } from './alley-walls.js';

export interface SouthPlace {
  readonly id: string;
  readonly name: string;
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
    stand: { x: -639.5, z: 1624.5, headingRad: -1.66 },
  },
  {
    id: 'tiled-steps',
    name: '16th Avenue Tiled Steps',
    sign: 'steps',
    x: -4750,
    z: 2517.3,
    stand: { x: -4790, z: 2519.4, headingRad: 1.62 },
  },
  {
    id: 'clarion-alley',
    name: 'Clarion Alley',
    sign: 'spray',
    x: -128,
    z: 1768.9,
    stand: { x: -212, z: 1774.8, headingRad: 1.64 },
  },
  {
    id: 'balmy-alley',
    name: 'Balmy Alley',
    sign: 'spray',
    x: 594.4,
    z: 3013,
    stand: { x: 588.6, z: 2934, headingRad: 0.07 },
  },
]);
