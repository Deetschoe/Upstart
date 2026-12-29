/**
 * San Francisco as it stands across the water from the bridge.
 *
 * The city model fades out three kilometres away, which is as far as one ever sees along a street.
 * From here all of it is farther off than that, and what was left of it was a white shore. So for
 * whoever is out here it is painted, like the rest of the Bay (`../bay/`): the hills by the game's
 * own ground, the rows of houses on them, and lights at night. The shader puts it right behind the
 * last of the model that has not faded yet (`FAR_CITY`).
 */

import { FAR, FarShape, type Point } from '../bay/far-shape.js';
import type { Building } from '../sights/scene.js';
import { LATER, NEEDLE, TALL_HOUSES, type TallHouse } from './tall-houses.js';

/** Of the city model, what lies north of the ridge that hides the rest. */
const LAND = Object.freeze({ minX: -3000, maxX: 3700, minZ: -2920, maxZ: 1700, cellM: 240 });
/** Eyes on the middle of the walk and on both of its ends. */
const EYES: readonly Point[] = [
  [-5210, 82, -4500],
  [-5140, 78, -3800],
  [-5095, 72, -3300],
];
const ROW_M = 119;
/** Every street runs like this one, turned a little from the compass. */
const TURN = 0.15;

const PARK = 0x5f7a4a;
const STREETS = 0x8e8a7e;
const BEACH = 0xcabd9b;
const WALLS = [0xe9e2d2, 0xd9cfbc, 0xf1ece0, 0xc9b9a4, 0xdcd8cf, 0xbfae9a] as const;
const ROOF = 0x8f8579;
/** Glass, stone and brown steel: a tower is darker than the white houses before it. */
const TOWERS = [0x5d6f80, 0x9a8f80, 0x4b5a68, 0xb9b2a2, 0x74675b, 0x7f909c] as const;
const LAMP = 0xffd9a0;
const OFFICE = 0xfff0cc;
const RED_LAMP = 0xff3a28;
/** What the shader takes the walls of a house for, and those of a tower. */
const HOUSE = 2;
const TOWER = 3;

const roll = (a: number, b: number): number => {
  const wild = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return wild - Math.floor(wild);
};

type Ground = (x: number, z: number) => number;

/** Whether some eye on the bridge has the roof of a house here over the hills before it. */
function isSeen(groundAt: Ground, x: number, y: number, z: number): boolean {
  return EYES.some(([ex, ey, ez]) => {
    for (let t = 0.35; t < 0.985; t += 0.02) {
      const ray = ey + (y - ey) * t;
      if (ray < 170 && groundAt(ex + (x - ex) * t, ez + (z - ez) * t) > ray + 3) return false;
    }
    return true;
  });
}

/** Some roofs are ground to stand on. A house up there would hang in the sky. */
const street =
  (groundAt: Ground): Ground =>
  (x, z) =>
    Math.min(groundAt(x, z), groundAt(x + 46, z + 30), groundAt(x - 38, z - 42));

function land(shape: FarShape, groundAt: Ground): void {
  const { minX, maxX, minZ, maxZ, cellM } = LAND;
  const across = Math.round((maxX - minX) / cellM);
  const down = Math.round((maxZ - minZ) / cellM);
  const corners: { index: number; y: number }[] = [];
  for (let row = 0; row <= down; row += 1) {
    for (let col = 0; col <= across; col += 1) {
      const [x, z] = [minX + col * cellM, minZ + row * cellM];
      const y = groundAt(x, z);
      const isGreen = roll(Math.round(x / 400), Math.round(z / 400)) > 0.86;
      const hex = y < 3 ? BEACH : isGreen ? PARK : STREETS;
      corners.push({ index: shape.corner([x, Math.max(y, 0.4), z], hex, FAR.land, 1), y });
    }
  }
  const stride = across + 1;
  for (let row = 0; row < down; row += 1) {
    for (let col = 0; col < across; col += 1) {
      const n = row * stride + col;
      const [a, b, c, d] = [
        corners[n],
        corners[n + stride],
        corners[n + stride + 1],
        corners[n + 1],
      ];
      if (!a || !b || !c || !d) continue;
      if ([a, b, c].some((one) => one.y > 0.2)) shape.tri(a.index, b.index, c.index);
      if ([a, c, d].some((one) => one.y > 0.2)) shape.tri(a.index, c.index, d.index);
    }
  }
}

/** A row of houses: its front to the water, its side to the bridge, and its roof. */
function row(
  shape: FarShape,
  [x, y, z]: Point,
  [long, tall, deep]: Point,
  hex: number,
  roof = ROOF,
  what = HOUSE,
): void {
  const [sin, cos] = [Math.sin(TURN), Math.cos(TURN)];
  const at = (u: number, up: number, v: number, ink: number): number =>
    shape.corner([x + u * cos + v * sin, y + up, z - u * sin + v * cos], ink, FAR.land, what);
  const face = (a: Point, b: Point, c: Point, d: Point, ink: number): void => {
    const [p, q, r, s] = [a, b, c, d].map((one) => at(...one, ink)) as [
      number,
      number,
      number,
      number,
    ];
    shape.tri(p, q, r);
    shape.tri(p, r, s);
  };
  const [l, w] = [long / 2, deep / 2];
  face([l, -9, -w], [-l, -9, -w], [-l, tall, -w], [l, tall, -w], hex);
  face([-l, -9, -w], [-l, -9, w], [-l, tall, w], [-l, tall, -w], hex);
  face([-l, tall, -w], [-l, tall, w], [l, tall, w], [l, tall, -w], roof);
}

/** The dome by the water, and the white needle of downtown. */
function signs(shape: FarShape): void {
  const [x, z] = [-2571, -2676];
  shape.stroke([x, 4, z], [x, 26, z], 46, 0xc79a6c);
  shape.stroke([x, 26, z], [x, 40, z], 36, 0xbd8556);
  shape.stroke([x, 40, z], [x, 47, z], 20, 0xbd8556);
  const needle = (at: Point): number => shape.corner(at, 0xf2eee4, FAR.land, HOUSE);
  const { x: px, z: pz, height, half } = NEEDLE;
  const top = needle([px, height, pz]);
  const feet = [needle([px + half, 0, pz - half]), needle([px - half, 0, pz - half]), needle([px - half, 0, pz + half])]; // prettier-ignore
  shape.tri(feet[0] ?? 0, feet[1] ?? 0, top);
  shape.tri(feet[1] ?? 0, feet[2] ?? 0, top);
}

/** A tower with its roof set back, and the windows somebody is still at work behind. */
function tower(shape: FarShape, groundAt: Ground, [x, z, tall, wide]: TallHouse): void {
  const y = groundAt(x, z);
  if (!isSeen(groundAt, x, y + tall, z)) return;
  const hex = TOWERS[Math.floor(roll(x, z) * TOWERS.length)] ?? STREETS;
  const steps = tall > 140 ? 0.9 : 1;
  row(shape, [x, y, z], [wide, tall * steps, wide * 0.8], hex, hex, TOWER);
  if (steps < 1) {
    const top: Point = [x, y + tall * steps, z];
    row(shape, top, [wide * 0.62, tall * (1 - steps), wide * 0.5], hex, hex, TOWER);
  }
  const lit = Math.min(8, Math.round(tall / 22));
  for (let n = 0; n < lit; n += 1) {
    const up = y + tall * (0.22 + 0.7 * roll(x + n, z));
    const along = (roll(z, x + n) - 0.5) * wide * 0.8;
    // On the side to the bridge, and on the one to the water.
    if (n % 2 === 0) shape.lamp([x + along, up, z - wide * 0.45], OFFICE, 1.3 + roll(n, x) * 0.7);
    else shape.lamp([x - wide * 0.55, up, z + along], OFFICE, 1.3 + roll(n, z) * 0.7);
  }
  if (tall > 160) shape.lamp([x, y + tall + 1, z], RED_LAMP, 1.7);
}

/** All of it a little at a time. `groundAt` is the city's, in metres over the water. */
export function* cityView(groundAt: Ground): Building<FarShape> {
  const shape = new FarShape();
  const streetAt = street(groundAt);
  land(shape, streetAt);
  signs(shape);
  yield;
  for (const [n, one] of [...LATER, ...TALL_HOUSES].entries()) {
    tower(shape, streetAt, one);
    if (n % 20 === 0) yield;
  }
  for (let z = LAND.minZ + 30; z < LAND.maxZ; z += ROW_M) {
    for (let x = LAND.minX + 30; x < LAND.maxX; x += ROW_M) {
      const [px, pz] = [x + (roll(x, z) - 0.5) * 30, z + (roll(z, x) - 0.5) * 26];
      const y = streetAt(px, pz);
      const luck = roll(px, pz);
      if (y < 2 || luck < 0.12) continue;
      const tall = 9 + 6 * roll(px, 7);
      if (!isSeen(streetAt, px, y + tall, pz)) continue;
      const hex = WALLS[Math.floor(roll(pz, 5) * WALLS.length)] ?? ROOF;
      row(shape, [px, y, pz], [76, tall, 28], hex);
      if (luck > 0.3) shape.lamp([px - 20, y + tall * 0.6, pz - 15], LAMP, 1.3 + luck * 0.7);
    }
    yield;
  }
  return shape;
}
