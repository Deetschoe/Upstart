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
import { riprap, shoreline } from './riprap.js';
import type { Point, Steel } from './steel.js';
import { twoGrid } from './two-grid.js';

/** North of here the land is the headland's. */
const NORTH_BANK_Z = -5150;
const HILLSIDE_M = 90;

/** The same number every time for a place, `0`–`1`. */
const chance = (a: number, b: number): number => {
  const wild = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return wild - Math.floor(wild);
};

/** Where the waves have been, the rock is dark. */
const WET_Y = 0.9;
/** The sea lies at nought in the heights, so what is as low as this is under water. */
const SEA_Y = 0.06;
const SURF_M = 0.9;

/** What grows or shows on a slope. */
export function groundInk(x: number, z: number, y: number, steep: number): number {
  const roll = chance(Math.round(x / 7), Math.round(z / 7));
  if (y < 5) return roll < 0.4 ? PAINT.rock : roll < 0.75 ? PAINT.rockDeep : PAINT.rockWarm;
  if (steep > 0.95) return roll < 0.4 ? PAINT.rockDeep : PAINT.cliff;
  if (steep > 0.6) return roll < 0.45 ? PAINT.cliff : PAINT.scrub;
  // In drifts, as it grows. Rolled for every face it is a soldier's coat.
  const drift =
    Math.sin(x * 0.021 + z * 0.013) + Math.sin(x * 0.009 - z * 0.024 + 1.3) + roll * 0.7;
  return drift > 1.1 ? PAINT.scrub : drift > -0.3 ? PAINT.grass : PAINT.grassDry;
}

/** What of a face is over a height, with its corners in the same order. */
function above(ring: readonly Point[], y: number): readonly Point[] {
  return ring.flatMap((to, i) => {
    const from = ring[(i + ring.length - 1) % ring.length] ?? to;
    if (to[1] >= y === from[1] >= y) return to[1] >= y ? [to] : [];
    const t = (y - from[1]) / (to[1] - from[1]);
    const cut: Point = [from[0] + (to[0] - from[0]) * t, y, from[2] + (to[2] - from[2]) * t];
    return to[1] >= y ? [cut, to] : [cut];
  });
}

/**
 * A face that runs into the sea. The water is painted behind everything (`../bay/far-shader.ts`)
 * and covers nothing, so the face ends where the water begins: dark where the waves have been, and
 * with a line of foam along it.
 */
function shore(steel: Steel, face: readonly Point[], hex: number): void {
  const fan = (ring: readonly Point[], ink: number): void => {
    const [first] = ring;
    ring.forEach((p, i) => {
      const q = ring[i + 1];
      if (i > 0 && first !== undefined && q !== undefined) steel.tri(first, p, q, ink);
    });
  };
  fan(above(face, WET_Y), hex);
  const upsideDown = above(face, SEA_Y).map(([x, y, z]): Point => [x, -y, z]);
  const wet = above(upsideDown, -WET_Y).map(([x, y, z]): Point => [x, -y, z]);
  fan(wet, PAINT.rockWet);
  wet.forEach((p, i) => {
    const q = wet[(i + 1) % wet.length];
    if (q === undefined || p[1] > SEA_Y + 0.001 || q[1] > SEA_Y + 0.001) return;
    // The land is on the left of the way from one to the next, and the sea on the right.
    const [dx, dz] = [q[0] - p[0], q[2] - p[2]];
    const long = Math.hypot(dx, dz);
    if (long < 0.05) return;
    const [ox, oz] = [(-dz / long) * SURF_M, (dx / long) * SURF_M];
    const out = (at: Point): Point => [at[0] + ox, 0.05, at[2] + oz];
    steel.quad(out(p), out(q), [q[0], 0.12, q[2]], [p[0], 0.12, p[2]], PAINT.surf);
  });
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
  // The dark where it is wet is laid apart, see `shore`.
  const ink = (p: Point, q: Point, r: Point): number => {
    const steep = (Math.max(p[1], q[1], r[1]) - Math.min(p[1], q[1], r[1])) / size;
    return groundInk(p[0], p[2] + q[0], Math.max(WET_Y, (p[1] + q[1] + r[1]) / 3), steep);
  };
  const lay = (p: Point, q: Point, r: Point): void => {
    if (Math.min(p[1], q[1], r[1]) >= WET_Y) steel.tri(p, q, r, ink(p, q, r));
    else shore(steel, [p, q, r], ink(p, q, r));
  };
  // Cut along the way that bends less.
  if (Math.abs(a[1] - c[1]) < Math.abs(b[1] - d[1])) {
    lay(a, b, c);
    lay(a, c, d);
  } else {
    lay(a, b, d);
    lay(b, c, d);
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
  const { minX, minZ, stepM } = LAND_GRID;
  const cellM = stepM * 2;
  const across = Math.floor((LAND_GRID.across - 1) / 2);
  const down = Math.ceil((NORTH_BANK_Z - minZ) / cellM);
  yield* twoGrid(
    {
      minX,
      minZ,
      across,
      down,
      cellM,
      plain: northHeight,
      // Large squares behind the shore, but for the cutting the road goes through.
      wants: (low, high, x, z) =>
        high > 0 && (low < 1 || Math.abs(onBridge(x, z)?.off ?? 999) < HILLSIDE_M),
    },
    (heightAt, corner, size) => {
      patch(steel, heightAt, corner, size);
    },
  );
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

/** The shores one stands at: round the fort, and below the tower in the north. */
const SHORES = Object.freeze({
  south: Object.freeze({ minX: -5330, maxX: -4640, minZ: -3600, maxZ: -3080, everyM: 15 }),
  north: Object.freeze({ minX: -5560, maxX: -4900, minZ: -5700, maxZ: -5150, everyM: 32 }),
});

export function* site(steel: Steel, groundAt: (x: number, z: number) => number): Building<void> {
  yield* headland(steel);
  fort(steel);
  yield;
  tollPlaza(steel);
  roundHouse(steel, groundAt);
  yield;
  telescopes(steel);
  yield;
  const { south, north } = SHORES;
  yield* riprap(steel, groundAt, shoreline(groundAt, south, south.everyM));
  yield* riprap(steel, northHeight, shoreline(northHeight, north, north.everyM));
}
