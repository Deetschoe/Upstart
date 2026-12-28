/**
 * What stands round the two ends: the headland in the north, the fort under the arch, and the toll
 * plaza. The hill the plaza is on is laid only while nobody else lays one, see `./south-hill.ts`.
 */

import type { Building } from '../sights/scene.js';
import { LAND_GRID } from './land-data.js';
import { landHeight } from './land.js';
import { GLASSES, SPAN, TOLL_S, deckY, on, onBridge, placeAt, roadHalfAt } from './bridge-plan.js';
import { block } from './deck.js';
import { fort } from './fort.js';
import { PAINT } from './paint.js';
import type { Point, Steel } from './steel.js';

/** North of here the land is the headland's. */
const NORTH_BANK_Z = -5150;

/** The same number every time for a place, `0`–`1`. */
const chance = (a: number, b: number): number => {
  const wild = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return wild - Math.floor(wild);
};

/** What grows or shows on a slope. */
export function groundInk(x: number, z: number, y: number, steep: number): number {
  const roll = chance(Math.round(x / 7), Math.round(z / 7));
  if (y < 5) return roll < 0.5 ? PAINT.rock : PAINT.rockDeep;
  if (steep > 0.95) return roll < 0.4 ? PAINT.rock : PAINT.cliff;
  if (steep > 0.6) return roll < 0.45 ? PAINT.cliff : PAINT.scrub;
  // In drifts, as it grows. Rolled for every face it is a soldier's coat.
  const drift =
    Math.sin(x * 0.021 + z * 0.013) + Math.sin(x * 0.009 - z * 0.024 + 1.3) + roll * 0.7;
  return drift > 1.1 ? PAINT.scrub : drift > -0.3 ? PAINT.grass : PAINT.grassDry;
}

/** The ground between four corners, as two faces. Nothing where all of it is under water. */
export function patch(
  steel: Steel,
  heightAt: (x: number, z: number) => number,
  [x0, z0]: readonly [number, number],
  size: number,
): void {
  const corner = (x: number, z: number): Point => [x, heightAt(x, z), z];
  const [a, b, c, d] = [
    corner(x0, z0),
    corner(x0, z0 + size),
    corner(x0 + size, z0 + size),
    corner(x0 + size, z0),
  ];
  const heights = [a[1], b[1], c[1], d[1]];
  if (Math.max(...heights) <= 0) return;
  const ink = (p: Point, q: Point, r: Point): number => {
    const steep = (Math.max(p[1], q[1], r[1]) - Math.min(p[1], q[1], r[1])) / size;
    return groundInk(p[0], p[2] + q[0], (p[1] + q[1] + r[1]) / 3, steep);
  };
  // Cut along the way that bends less.
  if (Math.abs(a[1] - c[1]) < Math.abs(b[1] - d[1])) {
    steel.tri(a, b, c, ink(a, b, c));
    steel.tri(a, c, d, ink(a, c, d));
  } else {
    steel.tri(a, b, d, ink(a, b, d));
    steel.tri(b, c, d, ink(b, c, d));
  }
}

/** The road goes through the headland in a cutting. */
export function northHeight(x: number, z: number): number {
  const y = landHeight(x, z);
  const at = onBridge(x, z);
  if (at === null || at.s < SPAN.northEnd + 30) return y;
  const out = Math.abs(at.off);
  const road = deckY(at.s) - 0.5;
  if (out > 60) return y;
  const share = Math.min(1, Math.max(0, (out - 16) / 40));
  const inland = Math.min(1, (at.s - SPAN.northEnd - 30) / 60);
  return y + (Math.min(road, road * inland + y * (1 - inland)) - y) * (1 - share * share);
}

function* headland(steel: Steel): Building<void> {
  const { minX, minZ, stepM, across } = LAND_GRID;
  for (let z = minZ; z < NORTH_BANK_Z; z += stepM) {
    for (let col = 0; col + 1 < across; col += 1) {
      const x = minX + col * stepM;
      patch(steel, northHeight, [x, z], stepM);
    }
    yield;
  }
  // A light on the rock at the foot of the north tower.
  const [x, z] = placeAt(SPAN.north + 22, 30);
  const y = 6;
  const ring = (r: number, up: number): Point[] =>
    Array.from({ length: 6 }, (_, n) => {
      const turn = (n / 6) * Math.PI * 2;
      return [x + Math.sin(turn) * r, y + up, z + Math.cos(turn) * r];
    });
  steel.walls(ring(11, -9), ring(6, 0), PAINT.rockDeep);
  steel.lid(ring(6, 0), PAINT.rock);
  steel.walls(ring(2.4, 0), ring(2, 5), PAINT.white);
  steel.walls(ring(2.3, 5), ring(0.2, 7), PAINT.roofRed);
}

/** Between the lanes there is a booth, and over all of them a long roof with a clock. */
export const BOOTHS: readonly number[] = Object.freeze([-20.4, -16.8, -13.2, 13.2, 16.8, 20.4]);

function tollPlaza(steel: Steel): void {
  const s = TOLL_S;
  const half = roadHalfAt(s) + 0.6;
  const y = deckY(s);
  steel.lit(
    (_x, high) => (high < y + 5 ? 0.5 : 0.3),
    0xffe2b8,
    () => {
      block(steel, [s - 4.2, s + 4.2], [-half, half], [y + 5.1, y + 5.5], PAINT.orangeDeep);
      block(
        steel,
        [s - 4.6, s + 4.6],
        [-half - 0.4, half + 0.4],
        [y + 5.5, y + 6.6],
        PAINT.orange,
        PAINT.orangePale,
      );
      block(steel, [s - 3.4, s + 3.4], [-half + 1, half - 1], [y + 6.6, y + 7.1], PAINT.orangePale);
      const under = (o: number, n: number): Point => on(s + n, o, 5.1);
      steel.quad(
        under(-half, 4.2),
        under(half, 4.2),
        under(half, -4.2),
        under(-half, -4.2),
        PAINT.cream,
      );
      for (const off of BOOTHS) {
        const ring = (r: number, up: number): Point[] =>
          Array.from({ length: 10 }, (_, n) => {
            const turn = (n / 10) * Math.PI * 2;
            return on(s - Math.cos(turn) * r * 2.1, off + Math.sin(turn) * r, up);
          });
        steel.walls(ring(1.3, 0), ring(1.3, 0.2), PAINT.curb);
        steel.lid(ring(1.3, 0.2), PAINT.curb);
        steel.walls(ring(0.98, 0.2), ring(0.98, 1.25), PAINT.orange);
        steel.walls(ring(0.94, 1.25), ring(0.94, 2.5), PAINT.glass);
        steel.walls(ring(1.05, 2.5), ring(1.05, 2.9), PAINT.orangePale);
        steel.walls(ring(0.4, 2.9), ring(0.4, 5.1), PAINT.orangeDeep);
        // Striped buffers in front of it.
        for (const end of [-3.6, 3.6]) {
          for (let n = 0; n < 4; n += 1) {
            block(
              steel,
              [s + end - 0.35, s + end + 0.35],
              [off - 0.4, off + 0.4],
              [y + n * 0.28, y + (n + 1) * 0.28],
              n % 2 === 0 ? PAINT.yellow : PAINT.ink,
            );
          }
        }
      }
      for (const off of [-half + 0.5, -10.6, 10.6, half - 0.5]) {
        steel.bar(on(s, off, 0), on(s, off, 5.2), 0.5, PAINT.orange, 4);
      }
    },
  );
  // The round clock over the middle of the road, on both sides of the roof.
  for (const face of [-1, 1]) {
    const dial = (r: number, d: number): Point[] =>
      Array.from({ length: 20 }, (_, n) => {
        const turn = (n / 20) * Math.PI * 2;
        return on(s + face * (4.7 + d), -face * Math.cos(turn) * r, 7.4 + Math.sin(turn) * r);
      });
    const disc = (r: number, d: number, hex: number, glow = 0): void => {
      const ring = dial(r, d);
      const mid = on(s + face * (4.7 + d), 0, 7.4);
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length];
        if (q !== undefined) steel.tri(mid, p, q, hex, glow);
      });
    };
    disc(1.85, 0, PAINT.orangeDeep);
    disc(1.55, 0.05, PAINT.white, 0.9);
    const hand = (turn: number, long: number, wide: number): void => {
      const tip = (r: number, side: number): Point =>
        on(
          s + face * 4.8,
          -face * (Math.sin(turn) * r + Math.cos(turn) * side),
          7.4 + Math.cos(turn) * r - Math.sin(turn) * side,
        );
      steel.quad(tip(-0.2, wide), tip(-0.2, -wide), tip(long, -wide), tip(long, wide), PAINT.ink);
      steel.quad(tip(-0.2, -wide), tip(-0.2, wide), tip(long, wide), tip(long, -wide), PAINT.ink);
    };
    hand(0.6, 1.2, 0.06);
    hand(-1.02, 0.85, 0.09);
  }
}

/** A coin telescope on its post, looking where it is left. */
function telescopes(steel: Steel): void {
  for (const { s, off, aimX, aimY, aimZ } of GLASSES) {
    const foot = on(s, off, 0.16);
    const head: Point = [foot[0], foot[1] + 1.42, foot[2]];
    steel.bar(foot, head, 0.16, PAINT.iron, 6);
    const [dx, dy, dz] = [aimX - head[0], aimY - head[1], aimZ - head[2]];
    const long = Math.hypot(dx, dy, dz);
    const along = (m: number): Point => [
      head[0] + (dx / long) * m,
      head[1] + 0.1 + (dy / long) * m,
      head[2] + (dz / long) * m,
    ];
    steel.bar(along(-0.24), along(0.26), 0.3, PAINT.iron, 8, 0.36);
    steel.bar(along(0.26), along(0.34), 0.34, PAINT.brass, 8, 0.34);
    steel.bar(along(-0.32), along(-0.24), 0.16, PAINT.brass, 8);
    const end = along(0.3);
    const back = along(-0.26);
    steel.bar(end, back, 0.29, PAINT.ink, 8);
    steel.bar(
      [head[0] - 0.09, head[1] - 0.32, head[2]],
      [head[0] + 0.09, head[1] - 0.32, head[2]],
      0.24,
      PAINT.brass,
      4,
    );
  }
}

/** The round café by the plaza. */
export const CAFE = Object.freeze({ x: -4969, z: -3221, r: 9 });

/** All of it is glass, under a flat red roof. */
function roundHouse(steel: Steel, groundAt: (x: number, z: number) => number): void {
  const { x, z } = CAFE;
  const y = groundAt(x, z);
  const ring = (r: number, up: number): Point[] =>
    Array.from({ length: 20 }, (_, n) => {
      const turn = (n / 20) * Math.PI * 2;
      return [x + Math.sin(turn) * r, y + up, z + Math.cos(turn) * r];
    });
  steel.walls(ring(9, -2), ring(9, 1), PAINT.cream);
  steel.lit(
    () => 0.6,
    0xffd8a0,
    () => {
      steel.walls(
        ring(8.8, 1),
        ring(8.8, 3.6),
        Array.from({ length: 20 }, (_, n) => (n % 2 === 0 ? PAINT.glass : PAINT.cream)),
      );
    },
  );
  steel.walls(ring(9.9, 3.6), ring(9.9, 4.5), PAINT.orange);
  steel.lid(ring(9.9, 4.5), PAINT.orangePale);
  steel.walls(ring(5.4, 4.5), ring(5.2, 5.9), PAINT.cream);
  steel.lid(ring(5.2, 5.9), PAINT.orange);
}

export function* site(steel: Steel, groundAt: (x: number, z: number) => number): Building<void> {
  yield* headland(steel);
  fort(steel);
  yield;
  tollPlaza(steel);
  roundHouse(steel, groundAt);
  yield;
  telescopes(steel);
  yield;
}
