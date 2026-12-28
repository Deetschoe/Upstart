/**
 * The bowl of the ballpark as something to walk on: which stand a place is in, how far down it,
 * and how high the concrete is there. Metres from the middle, +x east and +z south as in the
 * city, over the ground the field is laid on. The building's own concrete is `ballpark` in
 * `world/sf-landmarks.ts`, and the rows here lie a hand over it.
 */

import { isInRing } from '../../ui/map-view.js';
import { BALLPARK, HOME, INFIELD_RAD, STANDS } from '../../world/landmarks/ballpark-plan.js';

export type Flat = readonly [x: number, z: number];

interface Post {
  readonly out: Flat;
  readonly into: Flat;
  readonly high: number;
}

const POSTS: readonly Post[] = STANDS.map(([a, b, c, d, high]) => ({
  out: [a, -b],
  into: [c, -d],
  high,
}));
export const STAND_COUNT = POSTS.length;
const NOWHERE: Post = { out: [0, 0], into: [0, 0], high: 0 };
export const postAt = (i: number): Post => POSTS[(i + STAND_COUNT) % STAND_COUNT] ?? NOWHERE;

const RAIL = POSTS.flatMap(({ into }) => [...into]);
/** Inside the rail: what lies on neither side of a stand may as well be the street behind it. */
export const isInBowl = (x: number, z: number): boolean => isInRing(RAIL, x, z);

/** The ground between the bases, and the middle of the field, as the building has it. */
export const FIELD_Y = 0.8;
export const DIRT_Y = 0.88;
export const INFIELD_Y = 0.94;
export const RAIL_Y = 1.4;
/** The stands one may walk in, from behind third base round home to first. */
export const OPEN = Object.freeze({ from: 8, to: 16 });
/** Where the rows end and the walk behind them begins, and the wall at the back of that. */
export const WALK = 0.585;
export const BACK = 0.5;
export const ROWS = 34;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const flat = (a: Flat, b: Flat, t: number): Flat => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/** Metres from the middle: `share` from 0 at the street to 1 at the field, `t` along a stand. */
export function inStand(stand: number, t: number, share: number): Flat {
  const [p, q] = [postAt(stand), postAt(stand + 1)];
  return flat(flat(p.out, p.into, share), flat(q.out, q.into, share), t);
}

const twoDecks = (high: number): number => Math.min(1, Math.max(0, (high - 14) / 18));

/** The building's own concrete, as `ballpark` lays it. */
export function concreteAt(stand: number, t: number, share: number): number {
  const high = lerp(postAt(stand).high, postAt(stand + 1).high, t);
  const slope = RAIL_Y + (high - RAIL_Y) * 0.5;
  const back = slope + (0.32 * high - slope) * twoDecks(high);
  const front = slope + (0.58 * high - slope) * twoDecks(high);
  return share >= BACK
    ? lerp(back, RAIL_Y, (share - BACK) / (1 - BACK))
    : lerp(high, front, Math.max(0, share - 0.07) / (BACK - 0.07));
}

/** The walk behind the rows is as high as the concrete is at the wall. */
export const WALK_Y = concreteAt(OPEN.from, 0, BACK) + 0.02;
export const rowShare = (row: number): number => lerp(1, WALK, row / ROWS);
export const rowY = (row: number): number => lerp(RAIL_Y, WALK_Y, (row + 1) / ROWS);

export interface Seat {
  readonly stand: number;
  readonly t: number;
  readonly share: number;
}

const cross = (o: Flat, a: Flat, x: number, z: number): number =>
  (a[0] - o[0]) * (z - o[1]) - (a[1] - o[1]) * (x - o[0]);

/** A circle round each stand: every walker and car in the city asks, and nearly all are outside. */
const ROUND = POSTS.map((_, stand): readonly [x: number, z: number, radiusM: number] => {
  const corners = [
    inStand(stand, 0, 0),
    inStand(stand, 1, 0),
    inStand(stand, 0, 1),
    inStand(stand, 1, 1),
  ];
  const [x, z] = [0, 1].map((axis) => corners.reduce((sum, at) => sum + (at[axis] ?? 0) / 4, 0));
  const middle: Flat = [x ?? 0, z ?? 0];
  const far = Math.max(...corners.map((at) => Math.hypot(at[0] - middle[0], at[1] - middle[1])));
  return [middle[0], middle[1], far + 0.1];
});

/** Which stand a place is in and how far down it, or `null` on the field and in the street. */
export function standAt(x: number, z: number): Seat | null {
  for (let stand = 0; stand < STAND_COUNT; stand += 1) {
    const [mx, mz, radius] = ROUND[stand] ?? [0, 0, 0];
    if ((x - mx) ** 2 + (z - mz) ** 2 > radius ** 2) continue;
    const side = (share: number): number =>
      cross(inStand(stand, 0, share), inStand(stand, 1, share), x, z);
    // Between the wall and the rail the two lines have it on different sides.
    if (side(0) > 0 || side(1) < 0) continue;
    let [low, up] = [0, 1];
    for (let i = 0; i < 14; i += 1) {
      const half = (low + up) / 2;
      if (side(half) > 0) up = half;
      else low = half;
    }
    const share = (low + up) / 2;
    const [p, q] = [inStand(stand, 0, share), inStand(stand, 1, share)];
    const long = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 || 1;
    const t = ((x - p[0]) * (q[0] - p[0]) + (z - p[1]) * (q[1] - p[1])) / long;
    // A little over, or somebody just on the line between two stands would be in neither.
    if (t > -1e-4 && t < 1.0001) return { stand, t, share };
  }
  return null;
}

const [COS, SIN] = [Math.cos(INFIELD_RAD), Math.sin(INFIELD_RAD)];
/** A place on the infield: metres from home towards first base, and towards third. */
export const onDiamond = (first: number, third: number): Flat => [
  HOME[0] + first * COS - third * SIN,
  -(HOME[1] + first * SIN + third * COS),
];
export function toDiamond(x: number, z: number): Flat {
  const [a, b] = [x - HOME[0], -z - HOME[1]];
  return [a * COS + b * SIN, -a * SIN + b * COS];
}
export const BASE_M = 27.4;
export const MOUND: Flat = onDiamond(13, 13);
export const DIRT_M = 41;
/** Grass inside the bases. */
export const isInfieldGrass = (first: number, third: number): boolean =>
  first > 3 && third > 3 && first < 25 && third < 25 && Math.hypot(first - 13, third - 13) > 2.8;
export function isDirt(x: number, z: number): boolean {
  const [first, third] = toDiamond(x, z);
  const isIn = first > -3 && third > -3 && Math.hypot(first, third) < DIRT_M;
  return (isIn && !isInfieldGrass(first, third)) || Math.hypot(first, third) < 4;
}

export interface Gate {
  /** On the rail, and the way from it into the field. */
  readonly at: Flat;
  readonly into: Flat;
}
const gateAt = (post: number): Gate => {
  const { out, into } = postAt(post);
  const long = Math.hypot(into[0] - out[0], into[1] - out[1]);
  return { at: into, into: [(into[0] - out[0]) / long, (into[1] - out[1]) / long] };
};
/** Down to the grass, on either side of home. */
export const GATES: readonly Gate[] = [gateAt(10), gateAt(14)];
export const GATE_HALF_M = 0.95;
export const STEPS = Object.freeze({ count: 4, deep: 0.32 });

/** Where the way out is: the middle of the stand over the gate in the street. */
export const DOOR: { readonly stand: number; readonly t: number } = Object.freeze({
  stand: 9,
  t: 0.5,
});

/** Feet, or `null` where there is nothing to stand on. */
export function floorIn(x: number, z: number): number | null {
  const seat = standAt(x, z);
  if (seat === null) {
    if (!isInBowl(x, z)) return null;
    for (const { at, into } of GATES) {
      const [dx, dz] = [x - at[0], z - at[1]];
      const down = dx * into[0] + dz * into[1];
      const side = Math.abs(dz * into[0] - dx * into[1]);
      if (side < GATE_HALF_M && down < STEPS.count * STEPS.deep)
        return lerp(rowY(0), FIELD_Y, Math.max(0, down) / (STEPS.count * STEPS.deep));
    }
    const mound = Math.hypot(x - MOUND[0], z - MOUND[1]);
    if (mound < 2.7) return DIRT_Y + 0.25 * Math.min(1, (2.7 - mound) / 1.9);
    if (isDirt(x, z)) return DIRT_Y;
    return isInfieldGrass(...toDiamond(x, z)) ? INFIELD_Y : FIELD_Y;
  }
  const { stand, t, share } = seat;
  if (stand < OPEN.from || stand >= OPEN.to || share < BACK) return concreteAt(stand, t, share);
  if (share <= WALK) return WALK_Y;
  const row = ((1 - share) / (1 - WALK)) * ROWS;
  const at = Math.min(ROWS - 1, Math.floor(row));
  // The first third of a row is taken up by climbing on to it.
  const climbed = Math.min(1, (row - at) * 3);
  return at === 0 ? rowY(0) : lerp(rowY(at - 1), rowY(at), climbed);
}

export const FOOT = Object.freeze({ x: BALLPARK.x, y: BALLPARK.footM, z: BALLPARK.z });
