/** The Golden Gate Bridge, its toll plaza and the fort under it. */
import {
  DECK,
  PLAZA_CUTS,
  ROAD_S,
  SPAN,
  WALK_S,
  WALK_START,
  apronAt,
  deckY,
  eastAt,
  placeAt,
  westAt,
} from '../../bridge/bridge-plan.js';
import { NOTHING, type Corners, type LevelGround, type OuterArea } from './area.js';

const [towerX, towerZ] = placeAt(SPAN.south, 0);

/** An outline along the road: its places going north, and how far it goes to either side there. */
function strip(
  stops: readonly number[],
  west: (s: number) => number,
  east: (s: number) => number,
): Corners {
  return Object.freeze([
    ...stops.map((s) => placeAt(s, west(s))),
    ...[...stops].reverse().map((s) => placeAt(s, east(s))),
  ]);
}

/** The bridge lies over the end of the tar by this much, which is laid in pieces of four metres. */
const OVERLAP_M = 4;
const stops: readonly number[] = [
  ROAD_S.from + OVERLAP_M,
  ...PLAZA_CUTS.slice(1),
  -600, -540, -460, -340,
]; // prettier-ignore

const paved = (byM: number): Corners =>
  strip(
    stops,
    (s) => (s > WALK_S.from ? -DECK.road : -(apronAt(s, -1) ?? -westAt(s))) - byM,
    (s) => (s > WALK_S.from ? DECK.road : (apronAt(s, 1) ?? eastAt(s))) + byM,
  );

/**
 * The hill comes to within half a metre of the plaza by itself. This takes the last of it, so that
 * no grass comes through the tar, and nobody has a step to drive over where the streets begin.
 * South of the road's end the tar of the streets lies 14 cm over the ground.
 */
const UNDER_M = 0.17;
const level = (from: number, to: number, west: number, east: number): LevelGround => {
  const within = PLAZA_CUTS.filter((s) => s > from && s < to);
  return Object.freeze({
    within: strip([from, ...within, to], () => -west, () => east), // prettier-ignore
    // The road falls towards the city, and no part of it is to be lower than this.
    y: Math.min(deckY(from), deckY(to)) - UNDER_M,
    fadeM: 22,
  });
};

/** The fort has walls and a yard of its own, see `bridge/fort.ts`. */
const FORT: Corners = Object.freeze([placeAt(-440, -14), placeAt(-440, 82), placeAt(-346, 82), placeAt(-346, -14)]); // prettier-ignore

export const BRIDGE: OuterArea = Object.freeze({
  ...NOTHING,
  // The booths and the office beside them stand as one house in the open data.
  houses: Object.freeze([
    FORT,
    strip([-850, -800, -735], () => -40, () => 42), // prettier-ignore
  ]),
  streets: Object.freeze([paved(0.4)]),
  furniture: Object.freeze([paved(4), FORT]),
  // The later ones go over the ends of those before them, and lie lower.
  level: Object.freeze([
    level(-725, -702, 14, 25),
    level(-760, -725, 24, 64),
    level(-812, -760, 26, 44),
    level(-853, -812, 24, 44),
  ]),
  places: Object.freeze([
    // The pin is where the south tower stands, and one arrives at the head of the walk.
    Object.freeze({ name: 'Golden Gate Bridge', x: towerX, z: towerZ, stand: WALK_START }),
  ]),
});
