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

/** Of the city model, what lies north of the ridge that hides the rest. */
const LAND = Object.freeze({ minX: -3000, maxX: 3700, minZ: -2920, maxZ: 1700, cellM: 190 });
/** Eyes on the middle of the walk and on both of its ends. */
const EYES: readonly Point[] = [
  [-5210, 82, -4500],
  [-5140, 78, -3800],
  [-5095, 72, -3300],
];
const ROW_M = 100;
/** Every street runs like this one, turned a little from the compass. */
const TURN = 0.15;

const PARK = 0x5f7a4a;
const STREETS = 0xb3aca0;
const BEACH = 0xcabd9b;
const WALLS = [0xe9e2d2, 0xd9cfbc, 0xf1ece0, 0xc9b9a4, 0xdcd8cf, 0xbfae9a] as const;
const ROOF = 0xb1a79a;
const TALL = 0xb9bfc2;
const LAMP = 0xffd9a0;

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
function row(shape: FarShape, x: number, y: number, z: number, size: Point, hex: number): void {
  const [long, tall, deep] = size;
  const [sin, cos] = [Math.sin(TURN), Math.cos(TURN)];
  const at = (u: number, up: number, v: number, ink: number): number =>
    shape.corner([x + u * cos + v * sin, y + up, z - u * sin + v * cos], ink, FAR.land, 2);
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
  face([-l, tall, -w], [-l, tall, w], [l, tall, w], [l, tall, -w], ROOF);
}

/** The dome by the water, and the white needle of downtown. */
function signs(shape: FarShape): void {
  const [x, z] = [-2571, -2676];
  shape.stroke([x, 4, z], [x, 26, z], 46, 0xc79a6c);
  shape.stroke([x, 26, z], [x, 40, z], 36, 0xbd8556);
  shape.stroke([x, 40, z], [x, 47, z], 20, 0xbd8556);
  const needle = (at: Point): number => shape.corner(at, 0xf2eee4, FAR.land, 2);
  const [px, pz] = [1230, -1720];
  const top = needle([px, 260, pz]);
  const feet = [needle([px + 24, 0, pz - 24]), needle([px - 24, 0, pz - 24]), needle([px - 24, 0, pz + 24])]; // prettier-ignore
  shape.tri(feet[0] ?? 0, feet[1] ?? 0, top);
  shape.tri(feet[1] ?? 0, feet[2] ?? 0, top);
}

/** All of it a little at a time. `groundAt` is the city's, in metres over the water. */
export function* cityView(groundAt: Ground): Building<FarShape> {
  const shape = new FarShape();
  const streetAt = street(groundAt);
  land(shape, streetAt);
  signs(shape);
  yield;
  for (let z = LAND.minZ + 30; z < LAND.maxZ; z += ROW_M) {
    for (let x = LAND.minX + 30; x < LAND.maxX; x += ROW_M) {
      const [px, pz] = [x + (roll(x, z) - 0.5) * 30, z + (roll(z, x) - 0.5) * 26];
      const y = streetAt(px, pz);
      const luck = roll(px, pz);
      if (y < 2 || luck < 0.12) continue;
      // Towers of flats stand on the hills over the Bay, and thicker towards downtown.
      const isTall = luck > (px > 1200 ? 0.8 : 0.965) && y > 12;
      const tall = isTall ? 26 + 42 * roll(px, 3) : 9 + 6 * roll(px, 7);
      if (!isSeen(streetAt, px, y + tall, pz)) continue;
      const hex = isTall ? TALL : (WALLS[Math.floor(roll(pz, 5) * WALLS.length)] ?? ROOF);
      row(shape, px, y, pz, isTall ? [24, tall, 20] : [66, tall, 26], hex);
      if (luck > 0.42) shape.lamp([px - 20, y + tall * 0.6, pz - 15], LAMP, 1.1 + luck * 0.5);
    }
    yield;
  }
  return shape;
}
