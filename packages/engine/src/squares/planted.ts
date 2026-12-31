/**
 * What the city's own furniture has in the parks of `squares-plan.ts`: the trees that were counted
 * there, benches, lamps and bins. `scripts/sf-furniture.mjs` hands it to the planner, which makes
 * nothing up inside of them and keeps the statues clear everywhere else.
 */

import { SF_FURNITURE, type FurnitureItem } from '../world/sf-furniture.js';
import { FILBERT, FOG, LOMBARD, LYON, PEACE, POWELL, REDWOODS } from './north/plan.js';
import {
  BIERMAN, COIT, DRAVES, HUNTINGTON, PALM_PLAZA, PATRICIA, PLAZA, PORTSMOUTH, RINCON, SOUTH_PARK, SYDNEY, UNION, WASHINGTON, YERBA, type Spot2,
} from './squares-plan.js'; // prettier-ignore

type Item = Omit<FurnitureItem, 'y'>;
export interface PlantedPark {
  readonly items: readonly Item[];
  has(x: number, z: number): boolean;
}

export function isWithin(ring: readonly Spot2[], x: number, z: number): boolean {
  let inside = false;
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length] ?? [ax, az];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  });
  return inside;
}

const { parkTree, streetTree, bench, lamp, bin } = SF_FURNITURE;
const facing = ([x, z]: Spot2, [toX, toZ]: Spot2): number => Math.atan2(toX - x, toZ - z);
/** To the side of a bench, as whoever sits on it sees it. */
const beside = ([x, z]: Spot2, turn: number, m: number): Spot2 => [
  x + Math.cos(turn) * m,
  z - Math.sin(turn) * m,
];

const trees = (at: readonly Spot2[], kind: number = parkTree): readonly Item[] =>
  at.map(([x, z]) => ({ kind, x, z, headingRad: 0 }));

/** Benches that look at the middle, with a lamp by every second one and a bin by every third. */
function seats(at: readonly Spot2[], middle: (from: Spot2) => Spot2): readonly Item[] {
  return at.flatMap((from, i) => {
    const headingRad = facing(from, middle(from));
    const put = (kind: number, m: number): Item => {
      const [x, z] = beside(from, headingRad, m);
      return { kind, x, z, headingRad };
    };
    return [
      put(bench, 0),
      ...(i % 2 === 0 ? [put(lamp, 1.9)] : []),
      ...(i % 3 === 1 ? [put(bin, -1.6)] : []),
    ];
  });
}

const nearest =
  (ways: readonly Spot2[]) =>
  ([x, z]: Spot2): Spot2 =>
    ways.reduce((best, way) =>
      Math.hypot(way[0] - x, way[1] - z) < Math.hypot(best[0] - x, best[1] - z) ? way : best,
    );
const inside =
  (ring: readonly Spot2[]) =>
  (x: number, z: number): boolean =>
    isWithin(ring, x, z);
const round =
  (...spots: readonly (readonly [at: Spot2, radiusM: number])[]) =>
  (x: number, z: number): boolean =>
    spots.some(([[sx, sz], radiusM]) => Math.hypot(sx - x, sz - z) < radiusM);

export const PLANTED_PARKS: readonly PlantedPark[] = Object.freeze([
  // The palms of Union Square and of the ballpark are drawn with them.
  { items: [], has: inside(PALM_PLAZA.outline) },
  { items: seats(UNION.benches, () => UNION.column), has: inside(UNION.outline) },
  {
    items: [...trees(PLAZA.trees, streetTree), ...seats(PLAZA.benches, () => PLAZA.woman)],
    has: inside(PLAZA.outline),
  },
  {
    items: [...trees(BIERMAN.trees), ...seats(BIERMAN.benches, () => [2030, -1910])],
    has: round(...BIERMAN.trees.map((at) => [at, 6] as const)),
  },
  {
    items: [
      ...trees(HUNTINGTON.trees, streetTree),
      ...seats(HUNTINGTON.benches, nearest([HUNTINGTON.tortoises, HUNTINGTON.sprites])),
    ],
    has: inside(HUNTINGTON.outline),
  },
  {
    items: [
      ...trees(PORTSMOUTH.trees, streetTree),
      ...seats(PORTSMOUTH.benches, () => [1233, -1768]),
    ],
    has: inside(PORTSMOUTH.outline),
  },
  {
    items: [...trees(SOUTH_PARK.trees), ...seats(SOUTH_PARK.benches, nearest(SOUTH_PARK.path))],
    has: inside(SOUTH_PARK.outline),
  },
  {
    items: [...trees(PATRICIA.trees, streetTree), ...seats(PATRICIA.benches, () => PATRICIA.art)],
    has: inside(PATRICIA.outline),
  },
  {
    items: trees(YERBA.trees),
    has: round([YERBA.falls, 26], ...YERBA.trees.map((at) => [at, 7] as const)),
  },
  // These bring trees and benches of their own.
  { items: [], has: inside(PEACE.plaza) },
  { items: [], has: inside(REDWOODS.outline) },
  {
    items: [],
    has: round(
      [[POWELL.x, POWELL.z], 11],
      ...LOMBARD.road.map((at) => [at, 7] as const),
      ...[LYON.upper, LYON.terrace, LYON.middleSteps, LYON.lower]
        .flat()
        .map((at) => [at, 8] as const),
      ...FILBERT.wooden.map((at) => [at, 5] as const),
      ...FOG.bridge.map((at) => [at, 5] as const),
      [FOG.ball, 5],
    ),
  },
  {
    items: [],
    has: round(
      [RINCON.bow, 26],
      ...[PALM_PLAZA.pitcher, PALM_PLAZA.seal].map((at) => [at, 5] as const),
      ...[WASHINGTON.statue, WASHINGTON.firemen, WASHINGTON.flag].map((at) => [at, 6] as const),
      ...[WASHINGTON.playground, WASHINGTON.pond].map((at) => [at, 11] as const),
      ...[SYDNEY.fountain, SYDNEY.arch].map((at) => [at, 8] as const),
      ...[SYDNEY.obelisk, SYDNEY.portrait, SYDNEY.penguins].map((at) => [at, 4] as const),
      [DRAVES.court, 17],
      [DRAVES.garden, 12],
      [DRAVES.playground, 15],
      ...DRAVES.tables.map((at) => [at, 3] as const),
      [COIT.pedestal, 5],
      ...YERBA.chess.map((at) => [at, 3] as const),
      [YERBA.briefcase, 4],
      [YERBA.haring, 5],
    ),
  },
]);
