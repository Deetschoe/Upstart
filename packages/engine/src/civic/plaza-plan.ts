/**
 * Civic Center as it is planted and furnished: the clipped plane trees, the flags, the lamps, the
 * playgrounds, the monument on the Fulton mall and the pillars of light on UN Plaza.
 *
 * Everything is given in the plan of City Hall itself, `along` the axis from its dome towards
 * Market Street and `across` it towards McAllister, because the whole centre was laid out on that
 * axis. The positions are the surveyed ones, thinned where the trees stand closer than they are
 * drawn. `scripts/sf-furniture.mjs` hands what is planted here to the planner, so that nothing is
 * made up there.
 */

import { SF_FURNITURE } from '../world/sf-furniture.js';
import { DOME, TURN_RAD } from './hall-doors.js';

const [COS, SIN] = [Math.cos(TURN_RAD), Math.sin(TURN_RAD)];

export interface Spot {
  readonly x: number;
  readonly z: number;
}

/** From the plan to the world. */
export const onAxis = (along: number, across: number): Spot => ({
  x: DOME.x + along * COS - across * SIN,
  z: DOME.z - along * SIN - across * COS,
});

/** And back. */
export function toAxis(x: number, z: number): { readonly along: number; readonly across: number } {
  const [dx, dz] = [x - DOME.x, z - DOME.z];
  return { along: dx * COS - dz * SIN, across: -dx * SIN - dz * COS };
}

/** The heading of somebody who looks along the axis, away from the dome. */
export const AXIS_RAD = Math.PI / 2 + TURN_RAD;

/** A stretch of the plan: from and to along the axis, and from and to across it. */
type Patch = readonly [number, number, number, number];

/** What is planted from this list and from nothing else. */
const KEPT: readonly Patch[] = Object.freeze([
  [84, 206, -88, 88],
  [-62, 62, -90, 92],
  [-192, -108, -19, 21],
  [226, 366, -30, 31],
  [366, 484, -23, 72],
]);

export function isPlanned(x: number, z: number): boolean {
  const { along, across } = toAxis(x, z);
  return KEPT.some(([a0, a1, c0, c1]) => along > a0 && along < a1 && across > c0 && across < c1);
}

const steps = (from: number, to: number, everyM: number): readonly number[] =>
  Array.from({ length: Math.floor((to - from) / everyM + 1.001) }, (_, i) => from + i * everyM);

export type Place = readonly [along: number, across: number];

const row = (across: number, from: number, to: number, everyM: number): readonly Place[] =>
  steps(from, to, everyM).map((along) => [along, across] as const);
const file = (along: number, from: number, to: number, everyM: number): readonly Place[] =>
  steps(from, to, everyM).map((across) => [along, across] as const);

/**
 * Plane trees that are cut back to the knuckle every winter, in two lots, each drawn at once:
 * those on the plaza side of City Hall and those behind it.
 */
export const POLLARDS: readonly (readonly Place[])[] = Object.freeze([
  [
    ...[-18.6, -12.1, 13.6, 19.7].flatMap((across) => row(across, 103.4, 184.4, 4.9)),
    ...[-15.4, 16.6].flatMap((across) => row(across, 105.8, 182, 4.9)),
    ...file(51, -68.4, -24.6, 5.9),
    ...file(51, 25.8, 70, 5.9),
  ],
  [
    ...[-13.3, -9.3, 11.3, 15.3].flatMap((across) => row(across, -186, -146.8, 3.9)),
    ...file(-55.2, -69.8, -22.4, 5.9),
    ...file(-55.2, 18.2, 74.6, 5.9),
    ...row(-76.2, -42.1, -26.3, 5.3),
    ...row(-76.2, 26.6, 42.8, 5.4),
    ...row(80.4, 9.3, 26.3, 5.7),
  ],
]);

export type FlagKind = 'us' | 'california' | 'city' | 'rainbow' | 'pine';

export interface Pole {
  readonly at: Place;
  readonly highM: number;
  readonly flag: FlagKind;
}

const pole = (at: Place, highM: number, flag: FlagKind): Pole => ({ at, highM, flag });
/** The poles of the plaza fly the flags of the country's history. From here there are five sorts. */
const HISTORY: readonly FlagKind[] = ['us', 'pine', 'us', 'california', 'rainbow'];

export const POLES: readonly Pole[] = Object.freeze([
  pole([94.2, -75.6], 27, 'us'),
  pole([94.2, 75.6], 27, 'california'),
  ...[-22.8, 25.9].flatMap((across, side) =>
    steps(99.3, 187.4, 11).map((along, i) =>
      pole([along, across], 15.2, HISTORY[(i + side * 2) % HISTORY.length] ?? 'us'),
    ),
  ),
  // One on each side of the steps. None in the middle: it would stand in the way out of the door.
  pole([52.4, -10.6], 13, 'us'),
  pole([52.4, 10.6], 13, 'city'),
  pole([248.3, 49.6], 13, 'city'),
  pole([248.3, 66.7], 15, 'us'),
]);

/** Navy lamp posts with a lantern, along the paths of the plaza and round the court. */
export const LANTERNS: readonly Place[] = Object.freeze([
  ...[-26.2, 29.2].flatMap((across) => row(across, 104.8, 192.8, 22)),
  ...file(89, -66, 66, 33),
  ...[-19.4, 21.2].flatMap((across) => row(across, -180, -152, 14)),
]);

/** The square pillars with a globe of light on top. */
export const PILLARS: readonly Place[] = Object.freeze(
  [-4.7, 7.1].flatMap((across) =>
    [389.6, 401.4, 413.1, 424.9, 440.7, 452.5, 464.2, 476].map((along) => [along, across] as const),
  ),
);

/** Clipped hedges round the lawn of the court: their two ends. */
export const HEDGES: readonly (readonly [Place, Place])[] = Object.freeze([
  [
    [-185.6, 9.7],
    [-145.2, 9.7],
  ],
  [
    [-185.6, -7.9],
    [-145.2, -7.9],
  ],
  [
    [-185.6, 16.7],
    [-140, 16.7],
  ],
  [
    [-185.6, -14.9],
    [-140, -14.9],
  ],
]);

export const MONUMENT: Place = Object.freeze([293, 1.6]);
export const RIDER: Place = Object.freeze([378.5, 0.8]);
export const LINCOLN: Place = Object.freeze([53.6, -30]);
export const PLAYGROUNDS: readonly Place[] = Object.freeze([
  [177, -45.3],
  [177, 48],
]);
export const PLAYGROUND_HALF: Place = Object.freeze([11.3, 18.2]);
/** The café in a glass box, and the way down to the garage. */
export const KIOSKS: readonly (readonly [at: Place, half: Place])[] = Object.freeze([
  [
    [171.6, -73.3],
    [6.5, 3],
  ],
  [
    [144.6, 74.8],
    [4.6, 2.6],
  ],
]);
/** The farmers' market on the mall, with its back to the trees on either side. */
export const STALLS: readonly { readonly at: Place; readonly faces: 1 | -1 }[] = Object.freeze(
  steps(311, 341, 7.5).flatMap((along) => [
    { at: [along, -12.6] as const, faces: 1 as const },
    { at: [along, 14.6] as const, faces: -1 as const },
  ]),
);

interface Planted extends Spot {
  readonly kind: number;
  readonly headingRad: number;
}

const planted = (kind: number, [along, across]: Place, turn = 0): Planted => ({
  kind,
  ...onAxis(along, across),
  headingRad: AXIS_RAD + turn,
});
/** Facing along `across`, towards McAllister, and away from it. */
const NORTH = Math.PI / 2;
const SOUTH = -Math.PI / 2;

/**
 * What the city's own furniture has here. Benches and bins are among it and not in the mesh of
 * the plaza, because they can be sat on, knocked over and robbed by pigeons there.
 */
export function plantCivicCenter(): readonly Planted[] {
  const { bench, bin, parkTree, planter } = SF_FURNITURE;
  return [
    // They look over the lawn in the middle.
    ...row(-9.3, 108, 180, 12).map((at) => planted(bench, at, NORTH)),
    ...row(10.7, 114, 174, 12).map((at) => planted(bench, at, SOUTH)),
    ...[102, 186].flatMap((along) => [
      planted(bin, [along, -9.6], NORTH),
      planted(bin, [along, 11], SOUTH),
    ]),
    // And the parents look into the playgrounds.
    ...[-52, -40, 42, 54].map((across) => planted(bench, [163.4, across])),
    // The tall planes of the mall and of UN Plaza, which nobody clips.
    ...[-19, 23.2].flatMap((across) =>
      [247.9, 258.8, 270, 280.8, 306, 316.4, 327.5, 340, 350.4].map((along) =>
        planted(parkTree, [along, across]),
      ),
    ),
    ...[411.2, 423.5, 443.3, 455.4].flatMap((along) =>
      [54, 60, 66].map((across, i) => planted(parkTree, [along + (i % 2) * 5, across])),
    ),
    ...[-13.6, 17].flatMap((across) =>
      steps(388, 472, 12).map((along) => planted(parkTree, [along, across])),
    ),
    ...[395.5, 419, 446.6, 470].flatMap((along) => [
      planted(bench, [along, -7.6], NORTH),
      planted(bench, [along, 10], SOUTH),
    ]),
    planted(bin, [407.3, -7.6], NORTH),
    planted(bin, [433, 10], SOUTH),
    planted(planter, [383.5, -6], 0),
    planted(planter, [383.5, 8.4], 0),
  ];
}

/** Civic Center as the planner of the city's furniture takes it. */
export const CIVIC_CENTER = Object.freeze({ items: plantCivicCenter(), has: isPlanned });
