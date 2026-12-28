/**
 * The hall under the dome of City Hall, as numbers: where there is floor, how high it is, what
 * stops a walker and what stops the camera. Nothing here draws anything.
 *
 * Seen from above it is a square with its corners cut off and a deep bay in each side. The street
 * door is in the middle of the east bay, at the origin, and `z` runs in from it: through the bay,
 * under its gallery, out beneath the dome, and up the stairs that fill the bay at the far end. The
 * gallery starts at their top and goes round on all four sides, behind the corner piers.
 *
 * Two floors lie over each other in the east bay, and a floor can only have one height. So the hall
 * is asked with the height of whoever is asking: from up here it is the gallery, from below the
 * marble.
 */

import type { Blocker } from '../world/blockers.js';

/** From the door to the point under the middle of the dome. */
export const MIDDLE_M = 19;
/** From the middle: the arches, and the walls at the back of the bays behind them. */
export const CROSSING_M = 13;
export const BACK_M = 19;
/** Half the width of a bay. */
export const BAY_M = 8.5;
/** Where the passage behind a pier begins. */
export const PASSAGE_M = 16;

export const RISE_M = 0.155;
const TREAD_M = 0.3;
/** The round steps at the foot, and the straight ones above them. */
export const FAN_STEPS = 9;
export const FLIGHT_STEPS = 31;
export const FLIGHT_FROM_M = 5.7;
export const FLIGHT_TO_M = FLIGHT_FROM_M + FLIGHT_STEPS * TREAD_M;
export const FLIGHT_HALF_M = 3.6;
export const GALLERY_M = (FAN_STEPS + FLIGHT_STEPS) * RISE_M;
/** The underside of the gallery over the door. */
export const SOFFIT_M = GALLERY_M - 0.7;
export const PASSAGE_TOP_M = GALLERY_M + 4.6;

/** Half axes of a round step, seen from the middle of the foot of the stairs. `1` is the lowest. */
export function fanStep(step: number): { readonly across: number; readonly out: number } {
  const above = FAN_STEPS - step;
  return { across: FLIGHT_HALF_M + 0.35 + above * 0.44, out: 0.55 + above * 0.44 };
}

/** The solid desk at which papers are stamped, against the south side of the hall. */
export const DESK = Object.freeze({ x: 11.1, z: 0, half: 2.3, deep: 0.45, top: 1.08 });
/** Lamps on tall feet, by the stairs and by the way in. */
export const LAMPS = Object.freeze(
  [-1, 1].flatMap((side) => [
    Object.freeze({ x: side * 9.4, z: 7.2 }),
    Object.freeze({ x: side * 9.4, z: -8 }),
  ]),
);
/** Columns under the front edge of the gallery over the door, and on the galleries at the sides. */
export const PORCH_COLUMNS = Object.freeze([-6.1, -2.7, 2.7, 6.1]);
export const SIDE_COLUMNS = Object.freeze([-5.4, 5.4]);

const WALL_M = 1.45;
const COLUMN_M = 0.42;

/** Whether a point, from the middle of the hall, is on the marble floor or on the stairs. */
function isBelow(x: number, z: number): boolean {
  const [across, along] = [Math.abs(x), Math.abs(z)];
  if (across <= CROSSING_M && along <= CROSSING_M) return true;
  return across <= BAY_M && (z < 0 ? along <= BACK_M + 0.5 : along <= FLIGHT_TO_M);
}

/** Whether it is on the landing, the galleries or the passages between them. */
function isAbove(x: number, z: number): boolean {
  const far = Math.max(Math.abs(x), Math.abs(z));
  const near = Math.min(Math.abs(x), Math.abs(z));
  if (far > BACK_M + 0.5) return false;
  const edge = near > BAY_M ? PASSAGE_M : z === far ? FLIGHT_TO_M : CROSSING_M;
  return far >= edge;
}

/** How high the stairs are at a point from the middle, `0` where there are none. */
export function stairsAt(x: number, z: number): number {
  if (Math.abs(x) <= FLIGHT_HALF_M && z >= FLIGHT_FROM_M) {
    const step = Math.floor((z - FLIGHT_FROM_M) / TREAD_M) + 1;
    return (FAN_STEPS + Math.min(FLIGHT_STEPS, step)) * RISE_M;
  }
  for (let step = FAN_STEPS; step > 0; step -= 1) {
    const { across, out } = fanStep(step);
    const back = z > FLIGHT_FROM_M ? 0.4 : 1;
    if (Math.hypot(x / across, (z - FLIGHT_FROM_M) / (out * back)) <= 1) return step * RISE_M;
  }
  return 0;
}

/** Half way up. Past it, somebody is on the gallery wherever there is one. */
const isUp = (y: number): boolean => y > GALLERY_M / 2;

/** The floor under a point of the hall, for somebody whose feet are at `y`. */
export function hallFloorAt(x: number, z: number, y: number): number | null {
  const deep = z - MIDDLE_M;
  if (isUp(y) && isAbove(x, deep)) return GALLERY_M;
  if (isBelow(x, deep)) return stairsAt(x, deep);
  return isAbove(x, deep) ? GALLERY_M : null;
}

type Flat = readonly [minX: number, maxX: number, minZ: number, maxZ: number, maxY: number];

/** A pier: a square with the corner that looks at the middle of the hall cut off. */
function pier(sideX: number, sideZ: number): Blocker {
  const ring: (readonly [number, number])[] = [
    [BAY_M, CROSSING_M],
    [CROSSING_M, BAY_M],
    [PASSAGE_M, BAY_M],
    [PASSAGE_M, PASSAGE_M],
    [BAY_M, PASSAGE_M],
  ];
  const corners = ring.map(([x, z]) => [x * sideX, z * sideZ + MIDDLE_M] as const);
  // The outside of a wall is on one side of it, and a mirrored one has to be walked backwards.
  if (sideX * sideZ > 0) corners.reverse();
  const outline = new Float64Array(
    corners.flatMap(([x, z], index) => [...[x, z], ...(corners[(index + 1) % 5] ?? [x, z])]),
  );
  const [xs, zs] = [corners.map(([x]) => x), corners.map(([, z]) => z)];
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
    maxY: GALLERY_M + WALL_M,
    outline,
  };
}

const PIERS = [-1, 1].flatMap((x) => [-1, 1].map((z) => pier(x, z)));

const flat = ([minX, maxX, minZ, maxZ, maxY]: Flat): Blocker => ({
  minX,
  maxX,
  minZ: minZ + MIDDLE_M,
  maxZ: maxZ + MIDDLE_M,
  maxY,
});

const round = (x: number, z: number, radius: number, maxY: number): Flat => [
  x - radius,
  x + radius,
  z - radius,
  z + radius,
  maxY,
];

/** The balustrades up the two sides of the stairs, in pieces that rise with them. */
const RAILS: readonly Flat[] = [-1, 1].flatMap((side) =>
  Array.from({ length: 6 }, (_, piece): Flat => {
    const long = (FLIGHT_TO_M - FLIGHT_FROM_M) / 6;
    const from = FLIGHT_FROM_M + piece * long;
    const [near, far] = [side * FLIGHT_HALF_M, side * (FLIGHT_HALF_M + 0.35)];
    const top = stairsAt(0, Math.min(FLIGHT_TO_M, from + long)) + 1.05;
    return [Math.min(near, far), Math.max(near, far), from, from + long, top];
  }),
);

const DOWN: readonly Flat[] = [
  ...RAILS,
  // The sides, the wall under the landing, and the walls of the bay with the door in it.
  ...[-1, 1].flatMap((side): Flat[] => {
    const span = (from: number, to: number): [number, number] =>
      side > 0 ? [from, to] : [-to, -from];
    return [
      [...span(CROSSING_M, CROSSING_M + 1), -BAY_M, BAY_M, WALL_M],
      [...span(FLIGHT_HALF_M, BAY_M), FLIGHT_TO_M, FLIGHT_TO_M + 1, WALL_M],
      [...span(0.8, BAY_M), -BACK_M - 1, -BACK_M, WALL_M],
    ];
  }),
  [-0.8, 0.8, -BACK_M - 1, -BACK_M - 0.1, WALL_M],
  ...PORCH_COLUMNS.map((x) => round(x, -CROSSING_M - 0.6, COLUMN_M, SOFFIT_M)),
  ...LAMPS.map(({ x, z }) => round(x, z, 0.38, 3)),
  [DESK.x - DESK.deep, DESK.x + DESK.deep, DESK.z - DESK.half, DESK.z + DESK.half, DESK.top],
  // The pigeonholes behind it.
  [DESK.x + 1.5, CROSSING_M, DESK.z - 1.72, DESK.z + 1.72, WALL_M],
];

const RAIL_M = GALLERY_M + 1.05;
const UP: readonly Flat[] = [
  ...RAILS,
  ...[-1, 1].flatMap((side): Flat[] => {
    const span = (from: number, to: number): [number, number] =>
      side > 0 ? [from, to] : [-to, -from];
    const solid = GALLERY_M + WALL_M;
    return [
      [...span(CROSSING_M - 0.2, CROSSING_M + 0.15), -BAY_M, BAY_M, RAIL_M],
      [...span(FLIGHT_HALF_M, BAY_M), FLIGHT_TO_M - 0.2, FLIGHT_TO_M + 0.15, RAIL_M],
      [...span(BACK_M, BACK_M + 1), -BACK_M, BACK_M, solid],
      [-BACK_M, BACK_M, ...span(BACK_M, BACK_M + 1), solid],
      ...SIDE_COLUMNS.map((z): Flat => round(side * (CROSSING_M + 0.7), z, COLUMN_M, solid)),
    ];
  }),
  [-BAY_M, BAY_M, -CROSSING_M - 0.15, -CROSSING_M + 0.2, RAIL_M],
];

/** What stops a walker whose feet are at `y`, in the coordinates of the hall. */
const BELOW: readonly Blocker[] = Object.freeze([...PIERS, ...DOWN.map(flat)]);
const ABOVE: readonly Blocker[] = Object.freeze([...PIERS, ...UP.map(flat)]);
export const hallBlockers = (y: number): readonly Blocker[] => (isUp(y) ? ABOVE : BELOW);

/** The same, standing somewhere in the world. */
export function movedBlockers(
  blockers: readonly Blocker[],
  origin: { readonly x: number; readonly y: number; readonly z: number },
): readonly Blocker[] {
  return blockers.map(({ minX, maxX, minZ, maxZ, maxY, outline }) => ({
    minX: minX + origin.x,
    maxX: maxX + origin.x,
    minZ: minZ + origin.z,
    maxZ: maxZ + origin.z,
    maxY: maxY + origin.y,
    ...(outline === undefined
      ? {}
      : { outline: outline.map((at, index) => at + (index % 2 === 0 ? origin.x : origin.z)) }),
  }));
}

/** Off every wall, so that none of them is ever cut open by the front of the picture. */
const OFF_M = 0.35;
/** Over the tops of the arches there is nothing the camera could ever get to. */
const SKY_M = 26;

/** Whether there is room for the camera at a point of the hall. */
export function isOpenAir(x: number, y: number, z: number): boolean {
  const deep = z - MIDDLE_M;
  const [across, along] = [Math.abs(x), Math.abs(deep)];
  if (y < 0.2 || y > SKY_M) return false;
  if (across < CROSSING_M - OFF_M && along < CROSSING_M - OFF_M) {
    if (across + along > CROSSING_M + BAY_M - OFF_M * 1.5) return false;
    return y > stairsAt(x, deep) + (across < FLIGHT_HALF_M + 0.4 && deep > 5 ? 0.3 : 0.2);
  }
  const [far, near] = [Math.max(across, along), Math.min(across, along)];
  if (far > BACK_M - OFF_M) return false;
  const isStairs = deep === far;
  if (near < BAY_M - OFF_M) {
    if (isStairs && deep < FLIGHT_TO_M - OFF_M) {
      return across < FLIGHT_HALF_M ? y > stairsAt(x, deep) + 0.3 : true;
    }
    if (y > GALLERY_M + 0.3) return true;
    return deep === -far && y < SOFFIT_M - 0.3;
  }
  // Out of a bay, into the passage behind its pier.
  return far > PASSAGE_M + OFF_M && y > GALLERY_M + 0.3 && y < PASSAGE_TOP_M - 0.3;
}

/** How near the middle of the door somebody is while the camera may stay out in the street. */
const DOORWAY = Object.freeze({ half: 1.5, deep: 4.6, behind: -5 });
const STEP_M = 0.2;

interface Point {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** The share of the way from one point to another, `0` to `1`, in hall coordinates. */
export function armInHall(from: Point, to: Point): number {
  const isEntering = Math.abs(from.x) < DOORWAY.half && from.z < DOORWAY.deep;
  const isClear = (t: number): boolean => {
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    const z = from.z + (to.z - from.z) * t;
    if (z < OFF_M) return isEntering && z > DOORWAY.behind && Math.abs(x) < 4 && y < SOFFIT_M;
    return isOpenAir(x, y, z);
  };
  // Pressed into a corner himself, and any answer would be a jump.
  if (!isClear(0)) return 1;
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) / STEP_M);
  let safe = 0;
  for (let step = 1; step <= steps; step += 1) {
    const t = step / steps;
    if (isClear(t)) {
      safe = t;
      continue;
    }
    let wall = t;
    for (let halving = 0; halving < 5; halving += 1) {
      const middle = (safe + wall) / 2;
      if (isClear(middle)) safe = middle;
      else wall = middle;
    }
    return safe;
  }
  return 1;
}
