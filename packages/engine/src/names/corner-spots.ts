/** Where on a corner the post with its street signs stands: on the pavement, out of everybody's way. */

import type { Corner, CornerArm } from './street-book.js';

export interface SignGround {
  /** `null` where nobody knows yet. */
  isRoad(x: number, z: number): boolean | null;
  /** The pavement as it is drawn, `null` where there is none or it has not come yet. */
  heightAt(x: number, z: number): number | null;
  /** Something stands within a hand's reach: a wall, a tree, a lamp. */
  isTaken(x: number, z: number): boolean;
}

export interface SignSpot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** One plate for each, unit vectors, away from the crossing. */
  readonly plates: readonly {
    readonly name: string;
    readonly dirX: number;
    readonly dirZ: number;
  }[];
}

/** From the middle of the crossing. */
const NEAREST_M = 4;
const FURTHEST_M = 30;
const STEP_M = 0.5;
/** From the kerb to the middle of the post. */
const KERB_M = 0.7;
/** Less pavement than this behind the kerb is an island. */
const PAVEMENT_M = 1.6;
/** A step or a wall under the post, not a street on a hill. */
const LEVEL_M = 0.3;
const LEVEL_REACH_M = 0.45;
/** Where the first place is taken: along one kerb or the other, or further in from both. */
const NUDGES: readonly (readonly [alongFirst: number, alongSecond: number])[] = Object.freeze([
  [0, 0],
  [0.6, 0.6],
  [1.2, 0],
  [0, 1.2],
  [2.4, 0],
  [0, 2.4],
  [1.5, 1.5],
  [3.6, 0],
  [0, 3.6],
  [4.8, 0],
  [0, 4.8],
]);
const MOST_POSTS = 2;
/** Past the kerb of the street one stands on, a street that is there is still road. */
const LEADS_M: readonly number[] = Object.freeze([14, 17, 20, 23, 26]);
const LEADS_ASIDE_M: readonly number[] = Object.freeze([0, 3.5, -3.5]);
const LEADS_LEAST = 4;

function standAt(ground: SignGround, x: number, z: number): number | null {
  if (ground.isRoad(x, z) !== false || ground.isTaken(x, z)) return null;
  const y = ground.heightAt(x, z);
  if (y === null) return null;
  for (const [dx, dz] of [
    [LEVEL_REACH_M, 0],
    [-LEVEL_REACH_M, 0],
    [0, LEVEL_REACH_M],
    [0, -LEVEL_REACH_M],
  ] as const) {
    const other = ground.heightAt(x + dx, z + dz);
    if (other === null || Math.abs(other - y) > LEVEL_M) return null;
  }
  return y;
}

function away(arm: CornerArm, x: number, z: number): { dirX: number; dirZ: number } {
  const side = arm.dirX * x + arm.dirZ * z < 0 ? -1 : 1;
  return { dirX: arm.dirX * side, dirZ: arm.dirZ * side };
}

/** Whether there is a street that way or the other. The city has alleys that were never built here. */
function isThere(corner: Corner, arm: CornerArm, ground: SignGround): boolean {
  return [1, -1].some((side) => {
    const found = LEADS_M.filter((m) =>
      LEADS_ASIDE_M.some((aside) => {
        const x = corner.x + arm.dirX * side * m - arm.dirZ * aside;
        const z = corner.z + arm.dirZ * side * m + arm.dirX * aside;
        return ground.isRoad(x, z) !== false;
      }),
    );
    return found.length >= LEADS_LEAST;
  });
}

/**
 * Two posts, across from each other, as the city puts them up. `null` while the ground is on its
 * way: ask again.
 */
export function spotsFor(corner: Corner, ground: SignGround): readonly SignSpot[] | null {
  if (corner.arms.length < 2) return [];
  if (ground.heightAt(corner.x, corner.z) === null || ground.isRoad(corner.x, corner.z) === null)
    return null;
  const arms = corner.arms.filter((arm) => isThere(corner, arm, ground));
  const [first, second] = arms;
  if (first === undefined || second === undefined) return [];
  const spots: SignSpot[] = [];
  // Round the crossing so that the second one asked is across from the first.
  for (const [a, b] of [
    [1, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
  ] as const) {
    if (spots.length === MOST_POSTS) break;
    const dx = first.dirX * a + second.dirX * b;
    const dz = first.dirZ * a + second.dirZ * b;
    const long = Math.hypot(dx, dz);
    if (long < 0.3) continue;
    const [ux, uz] = [dx / long, dz / long];
    let left = false;
    for (let m = NEAREST_M; m <= FURTHEST_M; m += STEP_M) {
      const [kx, kz] = [corner.x + ux * m, corner.z + uz * m];
      // The model's crossing may be a few metres off the city's: over the road first, then off it.
      if (ground.isRoad(kx, kz) !== false) {
        left = true;
        continue;
      }
      if (!left && m > NEAREST_M + 6) break;
      if (ground.isRoad(kx + ux * PAVEMENT_M, kz + uz * PAVEMENT_M) !== false) continue;
      let y: number | null = null;
      let [x, z] = [0, 0];
      for (const [f, s] of NUDGES) {
        x = kx + ux * KERB_M + first.dirX * a * f + second.dirX * b * s;
        z = kz + uz * KERB_M + first.dirZ * a * f + second.dirZ * b * s;
        y = standAt(ground, x, z);
        if (y !== null) break;
      }
      if (y === null) break;
      spots.push({
        x,
        y,
        z,
        plates: arms.slice(0, 3).map((arm) => ({
          name: arm.street.name,
          ...away(arm, ux, uz),
        })),
      });
      break;
    }
  }
  return spots;
}

/** A car from its middle to its bumper and to its side, a little generous. */
const CAR_HALF_M = 2.4;
const CAR_SIDE_M = 1.05;

/** Whether a post stands where a car is. The bumper meets it, not the middle of the car. */
export function isRunInto(
  car: { readonly x: number; readonly z: number; readonly headingRad: number },
  post: { readonly x: number; readonly z: number },
): boolean {
  const [sin, cos] = [Math.sin(car.headingRad), Math.cos(car.headingRad)];
  const [dx, dz] = [post.x - car.x, post.z - car.z];
  return Math.abs(dx * sin + dz * cos) < CAR_HALF_M && Math.abs(dx * cos - dz * sin) < CAR_SIDE_M;
}
