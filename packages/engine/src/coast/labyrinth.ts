/**
 * The stone labyrinth: one path that turns back on itself seven times and comes to the middle. The
 * walls grow out of the sign everybody draws first, a cross with four hooks and four dots: each end
 * is joined to the next with a bow, and every bow goes round the ones before.
 */

import { LABYRINTH } from './coast-plan.js';

export type Flat = readonly [x: number, z: number];

/** Half the width of the path, in metres. The drawing is thirty of them across. */
const UNIT = LABYRINTH.r / 15;
/** The middle of the bows is not the middle of the cross. */
const SHIFT = Object.freeze([1, 4] as const);

const line = (...points: Flat[]): readonly Flat[] => points;
/** Quarters of circles, by their middle, how far out, and the turn they begin and end at. */
function bow([cu, cv]: Flat, r: number, from: number, to: number): Flat[] {
  const steps = Math.max(2, Math.ceil((Math.abs(to - from) * r) / 0.5));
  return Array.from({ length: steps + 1 }, (_, n) => {
    const a = from + ((to - from) * n) / steps;
    return [cu + Math.cos(a) * r, cv + Math.sin(a) * r];
  });
}

/** Every wall, in units of the drawing, up being away from the entrance. */
export function labyrinthWalls(): readonly (readonly Flat[])[] {
  const walls: (readonly Flat[])[] = [
    line([0, -4], [0, 4]),
    line([-4, 0], [4, 0]),
    line([2, 4], [2, 2], [4, 2]),
    line([-2, 4], [-2, 2], [-4, 2]),
    line([2, -4], [2, -2], [4, -2]),
    line([-2, -4], [-2, -2], [-4, -2]),
  ];
  const H = Math.PI / 2;
  for (let n = 0; n < 8; n += 1) {
    const r = 2 * n + 1;
    const path: Flat[] = [];
    // Up the left side, from the end that is this far round the cross.
    const left = 2 * (n - 1);
    if (n === 7) path.push(...bow([-4, -4], 2, 0, -H), ...bow([-4, 4], 10, -H, -2 * H));
    else if (n > 1) path.push(...bow([-4, 4], left, -H, -2 * H));
    path.push(...bow(SHIFT, r, Math.PI, 0));
    const right = 2 * (n - 1);
    if (n > 1) path.push(...bow([4, 4], right, 0, -H));
    if (n > 5) path.push(...bow([4, -4], 2 * (n - 5), -H, -2 * H));
    walls.push(path);
  }
  return walls;
}

/** Where a place of the drawing is on the point. The way in is from the south, off the trail. */
export const onPoint = ([u, v]: Flat): Flat => [
  LABYRINTH.x + (u - 1) * UNIT,
  LABYRINTH.z - (v - 5.5) * UNIT,
];

/** Where each stone lies. */
export function labyrinthStones(everyM: number): readonly Flat[] {
  const stones: Flat[] = [];
  for (const wall of labyrinthWalls()) {
    let left = 0;
    for (let n = 1; n < wall.length; n += 1) {
      const [ax, az] = onPoint(wall[n - 1]!);
      const [bx, bz] = onPoint(wall[n]!);
      const long = Math.hypot(bx - ax, bz - az);
      for (; left <= long; left += everyM) {
        const t = long === 0 ? 0 : left / long;
        stones.push([ax + (bx - ax) * t, az + (bz - az) * t]);
      }
      left -= long;
    }
  }
  return stones;
}

/** The last turn of the path. */
export const MIDDLE: Flat = onPoint([1, 4.4]);
