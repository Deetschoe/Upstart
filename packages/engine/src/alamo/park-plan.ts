/**
 * What stands in Alamo Square besides its trees and benches, and what of it can be walked into.
 *
 * Steps, courts, the playground and the picnic tables are where OpenStreetMap has them. The lamps
 * stand beside the drawn paths. Where in the west of the park the garden of old shoes is planted is
 * not on any map we have, so it is put beside the steps to Scott Street.
 */

import type { Blocker } from '../world/blockers.js';

export type Place = readonly [x: number, z: number];

/** Old green posts with a glass acorn on top. */
export const LAMPS: readonly Place[] = Object.freeze([
  [-1484, 224.3],
  [-1484.5, 246.8],
  [-1413.8, 216.5],
  [-1448.8, 223.5],
  [-1446.3, 251.3],
  [-1383.8, 212],
  [-1408, 239.3],
  [-1312.5, 208.5],
  [-1336, 224.3],
  [-1303, 238.8],
  [-1279.8, 195],
  [-1277.8, 228.8],
  [-1476.3, 271.8],
  [-1475.3, 310.8],
  [-1387.8, 263],
  [-1355.5, 267.3],
  [-1349.5, 293],
  [-1384.8, 295.3],
  [-1283, 311.8],
  [-1273.5, 259.8],
  [-1258.3, 289.3],
  [-1445.3, 340.3],
  [-1465.8, 364.8],
  [-1362.8, 323],
  [-1393.3, 340.5],
  [-1348.5, 352.3],
  [-1324.3, 325.3],
  [-1229.5, 343.5],
]);

export interface Flight {
  readonly from: Place;
  readonly to: Place;
  readonly widthM: number;
  readonly steps: number;
}

/** The ways in, up from the pavement. */
export const FLIGHTS: readonly Flight[] = Object.freeze([
  { from: [-1248, 168], to: [-1260, 183], widthM: 3.4, steps: 39 },
  { from: [-1380, 187], to: [-1379, 192], widthM: 2.8, steps: 15 },
  { from: [-1351, 374], to: [-1352, 364], widthM: 2.8, steps: 24 },
  { from: [-1500, 303], to: [-1479.8, 299.2], widthM: 2.8, steps: 34 },
  { from: [-1232, 259], to: [-1251.1, 262.8], widthM: 2.8, steps: 20 },
]);
export const CURB = Object.freeze({ thickM: 0.38, highM: 0.5 });

export const PICNIC: readonly (readonly [x: number, z: number, turn: number])[] = Object.freeze([
  [-1303, 305, 0.4],
  [-1289, 301, -0.3],
  [-1297, 301, 1.2],
  [-1291, 254, 0.2],
  [-1293, 252, 1.4],
]);

/** The tennis court, corner by corner. */
export const COURT: readonly Place[] = Object.freeze([
  [-1314, 300],
  [-1308, 291],
  [-1329, 278],
  [-1335, 288],
]);

/** A spot on the court: `s` along it and `t` across, both from nought to one. */
export function courtSpot(s: number, t: number): Place {
  const [a = [0, 0], b = a, c = a, d = a] = COURT;
  return [
    (a[0] * (1 - s) + d[0] * s) * (1 - t) + (b[0] * (1 - s) + c[0] * s) * t,
    (a[1] * (1 - s) + d[1] * s) * (1 - t) + (b[1] * (1 - s) + c[1] * s) * t,
  ];
}

/** The two posts of the net. */
export const NET: readonly [Place, Place] = Object.freeze([
  courtSpot(0.5, 0.12),
  courtSpot(0.5, 0.88),
]);

/** Each stretch of the high fence round the court. The last is open: that is where the path is. */
export function courtFence(): readonly (readonly [Place, Place])[] {
  const round = [
    ...[0, 0.2, 0.4, 0.6, 0.8].map((s) => courtSpot(s, 0)),
    ...[0, 0.5].map((t) => courtSpot(1, t)),
    ...[1, 0.8, 0.6, 0.4, 0.2].map((s) => courtSpot(s, 1)),
    ...[1, 0.5].map((t) => courtSpot(0, t)),
  ];
  return round.map((from, i) => [from, round[(i + 1) % round.length] ?? from] as const);
}

export const PLAYGROUND = Object.freeze({
  x: -1286.5,
  z: 268,
  radiusM: 8.2,
  /** Where one walks in, as an angle from the south towards the east. */
  gateRad: [-0.35, 2.7] as const,
  tower: [-1289.3, 270.2] as Place,
  swings: [-1283.2, 264.2] as Place,
});
export const FENCE_POSTS = 20;

/** A bed full of flowers beside the path down to the painted houses. */
export const FLOWER_BEDS: readonly (readonly [x: number, z: number, long: number, turn: number])[] =
  Object.freeze([
    [-1266, 270, 3.2, 0.3],
    [-1260.5, 272.5, 2.6, -0.5],
    [-1267.5, 278.5, 2.8, 1.3],
    [-1261.5, 281, 3, 1],
    [-1264.5, 288, 2.3, 1.5],
  ]);

/** Old shoes with something growing out of each of them. */
export const SHOES = Object.freeze({ x: -1491, z: 295, turn: -0.17, longM: 11, count: 16 });

export interface Group {
  readonly x: number;
  readonly z: number;
  /** Which way they all look: down the lawn, over the houses to the towers of downtown. */
  readonly turn: number;
  readonly people: 1 | 2 | 3;
  readonly blanket: number | null;
}

/** Whoever sits in the grass, the most of them where the view of the painted houses is. */
export const GROUPS: readonly Group[] = Object.freeze([
  { x: -1256.5, z: 309, turn: 1.95, people: 2, blanket: 0xc8553d },
  { x: -1251.5, z: 316.5, turn: 2.1, people: 1, blanket: null },
  { x: -1254.5, z: 326, turn: 1.9, people: 3, blanket: 0x3c7a89 },
  { x: -1246.5, z: 330.5, turn: 1.85, people: 2, blanket: null },
  { x: -1263, z: 334, turn: 1.9, people: 2, blanket: 0xe6b84a },
  { x: -1366, z: 267.8, turn: 2.6, people: 2, blanket: 0x7a5ea8 },
  { x: -1386, z: 318, turn: 0.3, people: 1, blanket: null },
  { x: -1331, z: 239, turn: -2.8, people: 3, blanket: 0xd97b8f },
]);

/** Dogs of theirs, and the ones that run about on the west side of the hill where they may. */
export const DOGS: readonly (readonly [x: number, z: number, turn: number])[] = Object.freeze([
  [-1252.4, 324.2, -0.9],
  [-1363.6, 269, 1.1],
  [-1423, 279, 2.2],
  [-1420.6, 280.4, -1.2],
  [-1431, 290, 0.4],
]);

/** The board that hangs at a corner, and which way it looks. */
export const SIGNS: readonly (readonly [x: number, z: number, turn: number])[] = Object.freeze([
  [-1252.8, 172.6, 2.36],
  [-1221.5, 349.2, 0.86],
]);

/** Where a spot beside something is, for a thing that is turned. */
export function beside([x, z]: Place, turn: number, u: number, w: number): Place {
  const [nx, nz] = [Math.sin(turn), Math.cos(turn)];
  return [x + nz * u + nx * w, z - nx * u + nz * w];
}

/** Where each of a group sits: next to each other, and the last of three across from them. */
export function seatsOf({ x, z, turn, people }: Group): readonly Place[] {
  const spots = [
    [people === 1 ? 0 : -0.5, 0.05],
    [0.5, -0.05],
    [0.1, -1.05],
  ] as const;
  return spots.slice(0, people).map(([u, w]) => beside([x, z], turn, u, w));
}

export const seedOf = ({ x, z }: Group): number => Math.round(Math.abs(x * 7 + z * 13));

/** No two of them look exactly the same way. */
export const turnOf = (group: Group, i: number): number =>
  group.turn + ((seedOf(group) + i * 5) % 7) * 0.09 - 0.27;

/** What the feet, a car and the camera run into. Heights as `groundAt` has them. */
export function parkBlockers(groundAt: (x: number, z: number) => number): readonly Blocker[] {
  const out: Blocker[] = [];
  const block = (at: Place, turn: number, halfU: number, halfW: number, highM: number): void => {
    // Against the clock from above, so that outside is where it is for a house of the city.
    const ring = [
      beside(at, turn, halfU, halfW),
      beside(at, turn, -halfU, halfW),
      beside(at, turn, -halfU, -halfW),
      beside(at, turn, halfU, -halfW),
    ];
    const [xs, zs] = [ring.map(([x]) => x), ring.map(([, z]) => z)];
    out.push({
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
      maxY: Math.max(...ring.map(([x, z]) => groundAt(x, z))) + highM,
      outline: Float64Array.from(
        ring.flatMap(([ax, az], i) => {
          const [bx, bz] = ring[(i + 1) % ring.length] ?? [ax, az];
          return [ax, az, bx, bz];
        }),
      ),
    });
  };
  for (const at of LAMPS) block(at, 0, 0.14, 0.14, 3.2);
  for (const [x, z, turn] of PICNIC) block([x, z], turn, 0.9, 0.72, 0.76);
  for (const [x, z, turn] of SIGNS) block([x, z], turn, 0.1, 0.1, 2.6);
  for (const [x, z, long, turn] of FLOWER_BEDS) block([x, z], turn, long / 2, 0.8, 0.42);
  for (const group of GROUPS) {
    for (const at of seatsOf(group)) block(at, group.turn, 0.28, 0.34, 0.9);
  }
  for (const [x, z, turn] of DOGS) block([x, z], turn, 0.14, 0.4, 0.6);
  for (const { from, to, widthM } of FLIGHTS) {
    const turn = Math.atan2(to[0] - from[0], to[1] - from[1]);
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const parts = Math.max(1, Math.round(long / 2.5));
    for (const side of [-1, 1]) {
      for (let i = 0; i < parts; i += 1) {
        const u = side * (widthM / 2 + CURB.thickM / 2);
        const spot = beside(from, turn, u, ((i + 0.5) * long) / parts);
        block(spot, turn, CURB.thickM / 2, long / parts / 2, CURB.highM);
      }
    }
  }
  const fence = ([a, b]: readonly [Place, Place], highM: number): void => {
    const turn = Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI / 2;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    block([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], turn, long / 2, 0.06, highM);
  };
  for (const stretch of fencePosts()) fence(stretch, 0.95);
  for (const stretch of courtFence().slice(0, -1)) fence(stretch, 2.9);
  fence(NET, 1);
  for (const u of [-0.9, 0.9]) {
    for (const w of [-0.9, 0.9]) block(beside(PLAYGROUND.tower, 0.5, u, w), 0.5, 0.09, 0.09, 3);
  }
  block(beside(PLAYGROUND.tower, 0.5, 0, 2.2), 0.5, 0.36, 1.25, 1.1);
  for (const u of [-1.9, 1.9]) block(beside(PLAYGROUND.swings, -0.7, u, 0), -0.7, 0.12, 0.75, 2.2);
  return out;
}

/** Each stretch of the low fence round the playground, without those where one walks in. */
export function fencePosts(): readonly (readonly [Place, Place])[] {
  const { x, z, radiusM, gateRad } = PLAYGROUND;
  const post = (i: number): Place => {
    const turn = (i * 2 * Math.PI) / FENCE_POSTS;
    return [x + Math.sin(turn) * radiusM, z + Math.cos(turn) * radiusM];
  };
  return Array.from({ length: FENCE_POSTS }, (_, i) => i)
    .filter((i) => {
      const turn = ((i + 0.5) * 2 * Math.PI) / FENCE_POSTS;
      return gateRad.every(
        (gate) => Math.cos(turn - gate) < Math.cos(Math.PI / FENCE_POSTS + 0.01),
      );
    })
    .map((i) => [post(i), post(i + 1)] as const);
}
