/**
 * The California Academy of Sciences: glass and limestone under a roof that is a meadow. Two of
 * its seven hills are the rainforest and the planetarium, and round windows look out of them.
 * One goes up to the terrace on it.
 */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Spot } from '../sights/scene.js';
import { ball, layOut, strut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import type { Post } from './folk.js';
import { laidFloor } from './laid.js';
import { createLift } from './lift.js';
import { ACADEMY, ACADEMY_SIZE, intoSite, outOf, type Spot2 } from './park-plan.js';
import {
  parkBuilder,
  bench,
  ease,
  IRON,
  LAMP,
  paint,
  PALE_STONE,
  putUp,
  railing,
  sheetOf,
  STONE,
  WHITE,
  type ParkPlace,
  type ParkSite,
  type ParkTools,
} from './parts.js';

const { half: HALF, deep: DEEP, high: HIGH } = ACADEMY_SIZE;
const EAVES = 9;
const GREEN = Object.freeze({ x: HALF - 11, front: -11, back: -DEEP + 11 });
const PIAZZA = intoSite(ACADEMY, -4131, 1005);
const PLANETS = intoSite(ACADEMY, -4105, 984);
const FOREST: Spot2 = [PIAZZA[0] * 2 - PLANETS[0], PIAZZA[1] * 2 - PLANETS[1]];
const TERRACE = Object.freeze({ x0: -11, x1: 11, z0: -29, z1: -14 });
const PIAZZA_HALF = 9.5;

/** Where a hill is, how wide and how high. */
const HILLS: readonly (readonly [x: number, z: number, r: number, high: number])[] = [
  [PLANETS[0], PLANETS[1], 19, 8.2],
  [FOREST[0], FOREST[1], 19, 8.2],
  [-52, -26, 13, 3],
  [52, -24, 13, 3.2],
  [-54, -70, 13, 2.8],
  [54, -70, 13, 2.8],
  [0, -76, 12, 2.4],
];

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Over the floor of the ground storey, on the axes of the house. */
function roofY(x: number, z: number): number {
  let y = HIGH;
  for (const [hx, hz, r, high] of HILLS) {
    const t = Math.max(0, 1 - Math.hypot(x - hx, z - hz) / r);
    y += high * Math.min(1, smooth(t) * 1.12);
  }
  const [inX, inZ] = [Math.abs(x - PIAZZA[0]), Math.abs(z - PIAZZA[1])];
  if (Math.max(inX, inZ) < PIAZZA_HALF + 1.5) return HIGH;
  const { x0, x1, z0, z1 } = TERRACE;
  const out = Math.max(x0 - x, x - x1, z0 - z, z - z1);
  return out < 2 ? HIGH + (y - HIGH) * Math.max(0, out / 2) : y;
}

const MEADOW = [0x668844, 0x6c8d46, 0x729148, 0x7a964b, 0x85994f].map(paint);
const BLOOMS = [0xe08a2c, 0xf0d050, 0xc86fa0, 0xf2efe2].map(paint);

/** In patches that run into each other, not in squares. */
function meadowAt(x: number, z: number, roll: () => number): Paint {
  const drift = Math.sin(x * 0.11 + z * 0.05) + Math.sin(z * 0.13 - x * 0.04 + 1.7) + roll() * 0.7;
  return MEADOW[Math.min(4, Math.max(0, Math.floor(drift * 0.9 + 2)))]!;
}

function* roof(b: PlaceBuilder, roll: () => number): Building<void> {
  const cell = 3.1;
  const [cols, rows] = [Math.round((GREEN.x * 2) / cell), Math.round((GREEN.front - GREEN.back) / cell)]; // prettier-ignore
  const at = (i: number, k: number): Point => {
    const x = -GREEN.x + (GREEN.x * 2 * i) / cols;
    const z = GREEN.front + ((GREEN.back - GREEN.front) * k) / rows;
    return [x, roofY(x, z), z];
  };
  for (let k = 0; k < rows; k += 1) {
    for (let i = 0; i < cols; i += 1) {
      const [mx, , mz] = at(i + 0.5, k + 0.5);
      if (Math.max(Math.abs(mx - PIAZZA[0]), Math.abs(mz - PIAZZA[1])) < PIAZZA_HALF) continue;
      b.quad(at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), meadowAt(mx, mz, roll)); // prettier-ignore
      const { x0, x1, z0, z1 } = TERRACE;
      const isPaved = mx > x0 - 0.5 && mx < x1 + 0.5 && mz > z0 - 0.5 && mz < z1 + 0.5;
      if (roll() < 0.24 && !isPaved) {
        const y = roofY(mx, mz);
        ball(b, mx, y + 0.14, mz, [0.4, 0.2, 0.4], roll() < 0.5 ? BLOOMS[Math.floor(roll() * 4)]! : MEADOW[2]!, 5, 3); // prettier-ignore
      }
    }
    if (k % 4 === 0) yield;
  }
  // The round windows, in rings about the tops of the two great hills.
  for (const [hx, hz, r, high] of HILLS.slice(0, 2))
    for (const [ring, count] of [
      [0.16, 4],
      [0.34, 9],
      [0.5, 13],
    ] as const)
      for (let i = 0; i < count; i += 1) {
        const a = ((i + ring * 3) / count) * Math.PI * 2;
        const [x, z] = [hx + Math.sin(a) * r * ring, hz + Math.cos(a) * r * ring];
        const y = roofY(x, z);
        const wide = 0.95 - ring * 0.35 + high * 0;
        const rise = (roofY(hx, hz) - y) * 0.1;
        // Tilted as the hill is, by lifting the side that looks to the top.
        const lip = (turn: number, out: number, up: number): Point => {
          const [dx, dz] = [Math.sin(turn) * out, Math.cos(turn) * out];
          const inward = -(dx * Math.sin(a) + dz * Math.cos(a));
          return [x + dx, y + 0.25 + up + inward * (0.25 + rise), z + dz];
        };
        for (let s = 0; s < 10; s += 1) {
          const [p, q] = [(s / 10) * Math.PI * 2, ((s + 1) / 10) * Math.PI * 2];
          b.quad(lip(p, wide, -0.5), lip(q, wide, -0.5), lip(q, wide, 0.18), lip(p, wide, 0.18), WHITE); // prettier-ignore
          b.triangle(lip(p, wide, 0.18), lip(q, wide, 0.18), lip(0, 0, 0.26), paint(0xbcd6dd));
        }
      }
}

function terrace(b: PlaceBuilder): void {
  const { x0, x1, z0, z1 } = TERRACE;
  const y = HIGH + 0.12;
  sheetOf(b, [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], y, paint(0xcfcabd)); // prettier-ignore
  railing(b, [[x0, y, z1], [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], 1.05, WHITE, 1.8); // prettier-ignore
  // The glass lift in its frame of white steel.
  const [lx, lz] = [7.6, -17.6];
  for (const sx of [-1.4, 1.4])
    for (const sz of [-1.4, 1.4]) {
      strut(b, [lx + sx, y, lz + sz], [lx + sx, y + 5, lz + sz], 0.2, WHITE, 4);
      strut(b, [lx + sx, y + 5, lz + sz], [lx - sx, y + 5, lz + sz], 0.14, WHITE, 3);
      strut(b, [lx + sx, y + 5, lz + sz], [lx + sx, y + 5, lz - sz], 0.14, WHITE, 3);
      strut(b, [lx + sx, y + 2.6, lz + sz], [lx - sx, y + 5, lz + sz], 0.09, WHITE, 3);
    }
  b.box(lx, y, lz, 2.4, 2.5, 2.4, paint(0xa9c4cc));
  b.box(lx - 1.22, y, lz, 0.06, 2.3, 1.2, paint(0x8d979c));
  b.box(lx, y + 5.1, lz, 4, 0.12, 4, paint(0xc6d6da));
  bench(b, -8, y, -27.6, 0);
  bench(b, -4, y, -27.6, 0);
}

const GLASSES: readonly Paint[] = [0x7fa3ab, 0x6d929c, 0x8fb0b5, 0x5f848f].map(paint);

function* walls(b: PlaceBuilder, roll: () => number): Building<void> {
  const [x, front, back] = [HALF - 9, -9, -DEEP + 9];
  const run = (from: Spot2, to: Spot2, isStone: (t: number) => boolean): void => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const cells = Math.round(long / 3.2);
    for (let i = 0; i < cells; i += 1) {
      const p = (t: number, y: number): Point => [from[0] + ((to[0] - from[0]) * t) / cells, y, from[1] + ((to[1] - from[1]) * t) / cells]; // prettier-ignore
      if (isStone((i + 0.5) / cells)) {
        b.quad(p(i, 0), p(i + 1, 0), p(i + 1, EAVES + 1.2), p(i, EAVES + 1.2), i % 2 === 0 ? STONE : PALE_STONE); // prettier-ignore
        continue;
      }
      for (let k = 0; k < 3; k += 1)
        b.quad(p(i, k * 3.4), p(i + 1, k * 3.4), p(i + 1, k * 3.4 + 3.4), p(i, k * 3.4 + 3.4), GLASSES[Math.floor(roll() * 4)]!); // prettier-ignore
      strut(b, p(i, 0), p(i, EAVES + 1.2), 0.11, WHITE, 3);
    }
    for (const y of [3.4, 6.8]) strut(b, [from[0], y, from[1]], [to[0], y, to[1]], 0.09, WHITE, 3);
  };
  run([-x, front], [x, front], (t) => (t > 0.08 && t < 0.36) || (t > 0.64 && t < 0.92));
  run([x, front], [x, back], (t) => t > 0.4 && t < 0.86);
  run([x, back], [-x, back], (t) => Math.abs(t - 0.5) > 0.12);
  run([-x, back], [-x, front], (t) => t < 0.5);
  yield;
  // What shines through the glass in the evening, and the doors.
  b.shining(() => {
    for (const s of [1, -1]) b.box(s * 5, 7.4, front + 0.06, 8, 0.24, 0.02, LAMP);
    b.box(0, 0.05, front + 0.08, 4.4, 2.6, 0.04, paint(0xf3dfae));
  });
  for (const dx of [-2.2, -1.1, 0, 1.1, 2.2]) b.box(dx, 0, front + 0.14, 0.09, 2.7, 0.08, IRON);
  b.box(0, 2.7, front + 0.6, 6, 0.16, 1.4, WHITE);
  // The brim all round, on thin columns, half of it solar cells.
  const h = HIGH;
  const rim: readonly (readonly [Spot2, Spot2, Spot2, Spot2])[] = [
    [
      [-HALF, 0],
      [HALF, 0],
      [GREEN.x, GREEN.front],
      [-GREEN.x, GREEN.front],
    ],
    [
      [HALF, 0],
      [HALF, -DEEP],
      [GREEN.x, GREEN.back],
      [GREEN.x, GREEN.front],
    ],
    [
      [HALF, -DEEP],
      [-HALF, -DEEP],
      [-GREEN.x, GREEN.back],
      [GREEN.x, GREEN.back],
    ],
    [
      [-HALF, -DEEP],
      [-HALF, 0],
      [-GREEN.x, GREEN.front],
      [-GREEN.x, GREEN.back],
    ],
  ];
  for (const [p, q, r, s] of rim) {
    const cells = 18;
    const at = (t: number, out: number, y: number): Point => {
      const f = t / cells;
      const [ax, az] = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
      const [bx, bz] = [s[0] + (r[0] - s[0]) * f, s[1] + (r[1] - s[1]) * f];
      return [ax + (bx - ax) * out, y, az + (bz - az) * out];
    };
    for (let i = 0; i < cells; i += 1) {
      b.quad(at(i, 0.06, h), at(i + 1, 0.06, h), at(i + 1, 0.6, h), at(i, 0.6, h), i % 2 === 0 ? paint(0x3a4c66) : paint(0x465a76)); // prettier-ignore
      b.quad(at(i, 0.6, h), at(i + 1, 0.6, h), at(i + 1, 1, h), at(i, 1, h), PALE_STONE);
      // Lit along the wall in the evening, and less and less towards its edge.
      const under = h - 0.3;
      b.quad(at(i, 0.55, under), at(i + 1, 0.55, under), at(i + 1, 0, under), at(i, 0, under), paint(0xc9ccc6)); // prettier-ignore
      b.shining(() => {
        b.quad(at(i, 1, under), at(i + 1, 1, under), at(i + 1, 0.55, under), at(i, 0.55, under), paint(0xa39c8c)); // prettier-ignore
      });
      if (i % 2 === 0) strut(b, at(i, 0.08, 0), at(i, 0.08, h - 0.2), 0.16, WHITE, 4);
    }
    b.quad([p[0], h - 0.3, p[1]], [q[0], h - 0.3, q[1]], [q[0], h + 0.1, q[1]], [p[0], h + 0.1, p[1]], WHITE); // prettier-ignore
  }
  yield;
  // The glass over the square in the middle, like a web.
  const [cx, cz] = PIAZZA;
  const n = 6;
  const up = (i: number, k: number): Point => {
    const [u, v] = [(i / n) * 2 - 1, (k / n) * 2 - 1];
    return [cx + u * (PIAZZA_HALF + 1.6), h + 0.1 + 1.6 * (1 - u * u) * (1 - v * v), cz - v * (PIAZZA_HALF + 1.6)]; // prettier-ignore
  };
  for (let i = 0; i < n; i += 1)
    for (let k = 0; k < n; k += 1) {
      b.quad(up(i, k), up(i + 1, k), up(i + 1, k + 1), up(i, k + 1), GLASSES[(i + k * 3) % 4]!);
      strut(b, up(i, k), up(i + 1, k + 1), 0.08, WHITE, 3);
      strut(b, up(i, k), up(i + 1, k), 0.08, WHITE, 3);
      strut(b, up(i, k), up(i, k + 1), 0.08, WHITE, 3);
    }
}

export const ACADEMY_POSTS: readonly Post[] = Object.freeze(
  (
    [
      [-6, -27.2, 3.1, 'look', true],
      [2, -28.2, 3.3, 'look', true],
      [-10.2, -20, -1.6, 'look', true],
      [-8, -27.4, 0, 'sit', true],
      [3, -15, 0.2, 'look', true],
      [-3, 5, 3, 'stand', false],
      [-2, 5.6, 3.5, 'look', false],
      [6, 8, 2.8, 'look', false],
    ] as const
  ).map(([x, z, yaw, doing, isUp]): Post => {
    const [wx, wz] = outOf(ACADEMY, x, z);
    return { x: wx, z: wz, yaw: yaw + ACADEMY.yawRad, doing, when: 'day', ...(isUp ? { y: ACADEMY.y + HIGH + 0.12 } : {}) }; // prettier-ignore
  }),
);

function* build(host: WorldHost, tools: ParkTools): Building<ParkPlace> {
  const at = ACADEMY;
  const laid = layOut(at, at.yawRad);
  const roll = dice(1853);
  const b = parkBuilder();
  yield* walls(b, roll);
  yield* roof(b, roll);
  terrace(b);
  yield;
  laidFloor(b, (x, z) => host.groundAt(...laid.out(x, z)) - at.y, [-46, -8.8, 46, 23.4], 2, (i, k) => (((i >> 1) + (k >> 1)) % 2 === 0 ? PALE_STONE : paint(0xd5cab0)), 0.07); // prettier-ignore
  yield;
  const body = putUp(host, 'academy', b.finish(), at);
  body.mesh.rotation.y = at.yawRad;
  yield;
  const [x, front, back] = [HALF - 9, -9, -DEEP + 9];
  const solids: Blocker[] = [
    laid.fence(-x, front - 0.3, x, front - 0.3, HIGH, 0.6),
    laid.fence(x - 0.3, front, x - 0.3, back, HIGH, 0.6),
    laid.fence(x, back + 0.3, -x, back + 0.3, HIGH, 0.6),
    laid.fence(-x + 0.3, back, -x + 0.3, front, HIGH, 0.6),
  ];
  const { x0, x1, z0, z1 } = TERRACE;
  const above: Blocker[] = [
    laid.fence(x0, z0, x1, z0, HIGH + 1.3, 0.3),
    laid.fence(x1, z0, x1, z1, HIGH + 1.3, 0.3),
    laid.fence(x1, z1, x0, z1, HIGH + 1.3, 0.3),
    laid.fence(x0, z1, x0, z0, HIGH + 1.3, 0.3),
    laid.solid(6.3, -18.9, 8.9, -16.3, HIGH + 3),
  ];
  const pointOf = (px: number, y: number, pz: number): readonly [number, number, number] => {
    const [wx, wz] = laid.out(px, pz);
    return [wx, at.y + y, wz];
  };
  const lift = createLift(host, {
    low: pointOf(4, 2.4, 12),
    high: pointOf(14, 27, 14),
    aimLow: pointOf(0, 5, -9),
    aimHigh: pointOf(0, HIGH, -46),
  });
  const isUp = (y: number): boolean => y > at.y + HIGH - 2;
  const up: Spot = {
    prompt: 'to go up to the living roof',
    run: () => {
      lift.go(true, () => {
        const [px, pz] = laid.out(4.8, -17.6);
        tools.moveTo(px, pz, at.yawRad + Math.PI, at.y + HIGH + 0.12);
      });
    },
  };
  const down: Spot = {
    prompt: 'to go down',
    run: () => {
      lift.go(false, () => {
        const [px, pz] = laid.out(0, 1.5);
        tools.moveTo(px, pz, at.yawRad, at.y);
      });
    },
  };
  let glow = 1;
  return {
    meshes: [body.mesh],
    solids,
    above,
    surface: 'pavement',
    get inSeat() {
      return lift.isOn;
    },
    landAt(wx, wz, y): number | null {
      if (!isUp(y)) return null;
      const [lx, lz] = laid.into(wx, wz);
      if (Math.abs(lx) > HALF || lz > 0 || lz < -DEEP) return null;
      const isOnIt = lx > x0 && lx < x1 && lz > z0 && lz < z1;
      return at.y + (isOnIt ? HIGH + 0.12 : roofY(lx, lz));
    },
    step(now): void {
      glow = ease(glow, now.night ? now.boost : 1, 2, now.deltaS);
      body.light(glow);
      lift.step(now);
    },
    offer(now): Spot | null {
      if (lift.isOn || !now.onFoot) return null;
      const [lx, lz] = laid.into(now.x, now.z);
      if (isUp(now.y)) return Math.hypot(lx - 6, lz + 17.6) < 2.4 ? down : null;
      return Math.abs(lx) < 3.4 && lz < -5.4 && lz > front ? up : null;
    },
    leave: lift.stop,
  };
}

export const ACADEMY_SITE: ParkSite = Object.freeze({
  name: 'academy',
  x: ACADEMY.x,
  z: ACADEMY.z,
  seenM: 900,
  build,
});
