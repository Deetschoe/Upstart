/**
 * The de Young: a long low house of copper that has begun to turn, cut open by three courtyards,
 * and at its north-eastern corner the tower that twists on its way up until it stands square to
 * the streets of the city. One goes up for the view.
 */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Spot } from '../sights/scene.js';
import { layOut, strut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import type { Post } from './folk.js';
import { laidFloor } from './laid.js';
import { createLift } from './lift.js';
import { DE_YOUNG, DE_YOUNG_SIZE, intoSite, outOf, TOWER, type Spot2 } from './park-plan.js';
import {
  parkBuilder,
  ease,
  LAMP,
  paint,
  PALE_STONE,
  panels,
  putUp,
  round,
  sheetOf,
  WATER,
  type ParkPlace,
  type ParkSite,
  type ParkTools,
} from './parts.js';

const COPPER = [0x7a5a45, 0x6d5142, 0x84634b, 0x71584a, 0x65503f, 0x7b6552].map(paint);
const ROOF = [0x8b7a69, 0x7f7062, 0x94836f].map(paint);
const DARK = paint(0x2b2624);
const GLASS = paint(0x4a5a5c);
const { half: HALF, deep: DEEP, high: HIGH } = DE_YOUNG_SIZE;
/** So that the top of the tower looks down the streets. */
const TWIST = -0.79;
const FLOOR = TOWER.floor;
const ENTRY = Object.freeze({ x0: -21, x1: -9, deep: 9 });

/** The tower's outline at a height, on the axes of the museum. */
function towerRing(y: number): readonly Spot2[] {
  const t = Math.min(1, y / 38);
  const turn = TWIST * t * (0.6 + 0.4 * t);
  const [w, d] = [4.8 + 3.6 * t, 10.5 + 5.5 * t];
  const [s, c] = [Math.sin(turn), Math.cos(turn)];
  return ([[-w, d], [w, d], [w, -d], [-w, -d]] as const).map(([x, z]): Spot2 => [TOWER.x + x * c + z * s, TOWER.z - x * s + z * c]); // prettier-ignore
}

function* tower(b: PlaceBuilder, roll: () => number): Building<void> {
  const levels = [0, 5, 10, 15, 20, 25, 30, 34, 37.3];
  const side = (
    y0: number,
    y1: number,
    face: number,
    cells: number,
    wears: (i: number) => Paint,
    from = 0,
    to = 1,
  ): void => {
    // prettier-ignore
    const [low, high] = [towerRing(y0), towerRing(y1)];
    const next = (face + 1) % 4;
    const at = (ring: readonly Spot2[], y: number, k: number): Point => {
      const f = from + ((to - from) * k) / cells;
      return [ring[face]![0] + (ring[next]![0] - ring[face]![0]) * f, y, ring[face]![1] + (ring[next]![1] - ring[face]![1]) * f]; // prettier-ignore
    };
    for (let i = 0; i < cells; i += 1)
      b.quad(at(low, y0, i), at(low, y0, i + 1), at(high, y1, i + 1), at(high, y1, i), wears(i));
  };
  for (let l = 0; l + 1 < levels.length; l += 1)
    for (let face = 0; face < 4; face += 1)
      side(levels[l]!, levels[l + 1]!, face, face % 2 === 0 ? 5 : 11, () => COPPER[Math.floor(roll() * 6)]!); // prettier-ignore
  yield;
  // The floor with the view, glazed all round, and the closed band above it.
  const floor = towerRing(FLOOR);
  sheetOf(b, floor, FLOOR, paint(0xb9b2a6));
  // Lit from the floor all day, for the light in the game does not come up from below.
  const top = towerRing(41.3);
  b.shining(() => {
    b.quad([top[3]![0], 41.3, top[3]![1]], [top[2]![0], 41.3, top[2]![1]], [top[1]![0], 41.3, top[1]![1]], [top[0]![0], 41.3, top[0]![1]], paint(0xe9e4da)); // prettier-ignore
  });
  for (let face = 0; face < 4; face += 1) {
    side(37.3, 38.1, face, 1, () => COPPER[4]!);
    side(41.1, TOWER.high, face, face % 2 === 0 ? 5 : 11, (i) => COPPER[(i + face) % 6]!);
    const [p, q] = [floor[face]!, floor[(face + 1) % 4]!];
    const cells = face % 2 === 0 ? 6 : 12;
    for (let i = 0; i <= cells; i += 1) {
      const [x, z] = [p[0] + ((q[0] - p[0]) * i) / cells, p[1] + ((q[1] - p[1]) * i) / cells];
      strut(b, [x, 38.1, z], [x, 41.2, z], i === 0 ? 0.3 : 0.07, DARK, 3);
    }
    strut(b, [p[0], 38.1, p[1]], [q[0], 38.1, q[1]], 0.14, PALE_STONE, 4);
  }
  sheetOf(b, towerRing(TOWER.high), TOWER.high, ROOF[1]!);
  b.at(TOWER.x, FLOOR, TOWER.z, TWIST, () => {
    b.box(0, 0, 0, 3.4, 3.7, 6, PALE_STONE);
    b.box(0, 0, 3.04, 1.5, 2.3, 0.08, paint(0x8f969a));
    b.box(0, 0, 3.09, 0.05, 2.3, 0.02, DARK);
    for (const s of [1, -1]) b.box(s * 4.8, 0, 0, 0.6, 0.45, 5, paint(0x6b5a4a));
    b.shining(() => {
      b.box(0, 2.45, 3.06, 0.5, 0.16, 0.08, paint(0xffb45a));
      for (const s of [1, -1]) for (const z of [-9, -3, 3, 9]) b.box(s * 4.4, 3.55, z, 0.4, 0.1, 1.8, LAMP); // prettier-ignore
    });
  });
}

/** Four cuts through the roof, narrow at one end. */
// prettier-ignore
const CUTS: readonly (readonly Spot2[])[] = Object.freeze([
  [[-61, -14], [-18, -24], [-24, -40]],
  [[52, -18], [6, -30], [44, -34]],
  [[-4, -68], [34, -55], [38, -66]],
]);

function* house(b: PlaceBuilder, roll: () => number): Building<void> {
  const cols = 12;
  const walls: readonly (readonly [Spot2, Spot2, number])[] = [
    [[-HALF + 18, 0], [ENTRY.x0, 0], cols],
    [[ENTRY.x1, 0], [HALF, 0], 26],
    [[HALF, 0], [HALF, -DEEP], 24],
    [[HALF, -DEEP], [-HALF, -DEEP], 40],
    [[-HALF + 18, -DEEP], [-HALF + 18, 0], 22],
  ];
  for (const [from, to, across] of walls) {
    panels(b, from, to, 0, HIGH - 0.9, across, 4, COPPER, roll);
    yield;
  }
  // Long low windows, one above the café terrace and one by the way in.
  for (const [x, w, y] of [
    [-37, 24, 3],
    [16, 18, 1],
    [44, 12, 5.4],
  ] as const) {
    b.box(x, y, 0.06, w, 2.1, 0.1, GLASS);
    for (let i = 0; i <= w / 2; i += 1) b.box(x - w / 2 + i * 2, y, 0.14, 0.07, 2.1, 0.08, DARK);
  }
  b.shining(() => { b.box(-37, 3.2, 0.13, 23.6, 0.12, 0.02, LAMP); b.box(16, 1.2, 0.13, 17.6, 0.12, 0.02, LAMP); }); // prettier-ignore
  // The way in: a court cut into the front, with a wall of glass at its end.
  const { x0, x1, deep } = ENTRY;
  panels(b, [x0, 0], [x0, -deep], 0, HIGH - 0.9, 3, 4, COPPER, roll);
  panels(b, [x1, -deep], [x1, 0], 0, HIGH - 0.9, 3, 4, COPPER, roll);
  b.quad([x0, 0, -deep], [x1, 0, -deep], [x1, HIGH - 0.9, -deep], [x0, HIGH - 0.9, -deep], GLASS);
  for (let i = 0; i <= 6; i += 1) b.box(x0 + i * 2, 0, -deep + 0.06, 0.12, HIGH - 0.9, 0.12, DARK);
  for (const y of [2.6, 6, 9]) b.box((x0 + x1) / 2, y, -deep + 0.06, x1 - x0, 0.12, 0.1, DARK);
  b.shining(() => {
    b.box((x0 + x1) / 2, 0.02, -deep + 0.12, 3.4, 2.5, 0.04, paint(0xf6dba4));
  });
  b.box((x0 + x1) / 2, 0, -deep + 0.2, 0.08, 2.5, 0.08, DARK);
  yield;
  // The roof reaches far out over the terrace in the west, on nothing.
  const strips = 19;
  for (let i = 0; i < strips; i += 1) {
    const [z0, z1] = [(-DEEP * i) / strips, (-DEEP * (i + 1)) / strips];
    const y = HIGH + (i % 2 === 0 ? 0 : 0.12);
    b.quad([-HALF, y, z0], [HALF, y, z0], [HALF, y, z1], [-HALF, y, z1], ROOF[i % 3]!);
  }
  const rim: readonly Spot2[] = [[-HALF, 0], [HALF, 0], [HALF, -DEEP], [-HALF, -DEEP]]; // prettier-ignore
  rim.forEach((from, i) => {
    panels(b, from, rim[(i + 1) % 4]!, HIGH - 0.9, HIGH + 0.05, 12, 1, COPPER, roll);
  });
  // Lit from below, by the terrace in the sun.
  b.shining(() => {
    b.quad([-HALF, HIGH - 0.9, -DEEP], [-HALF + 18, HIGH - 0.9, -DEEP], [-HALF + 18, HIGH - 0.9, 0], [-HALF, HIGH - 0.9, 0], paint(0x8a6c55)); // prettier-ignore
  });
  b.box(-HALF + 3, 0, -DEEP + 8, 1.2, HIGH - 0.9, 14, COPPER[2]!);
  for (const cut of CUTS) {
    sheetOf(b, cut, HIGH + 0.16, DARK);
    const middle = cut.map(([x, z]): Spot2 => [x * 0.8 + (cut[0]![0] + cut[1]![0] + cut[2]![0]) * 0.0667, z * 0.8 + (cut[0]![1] + cut[1]![1] + cut[2]![1]) * 0.0667]); // prettier-ignore
    sheetOf(b, middle, HIGH + 0.19, paint(0x4d6b3c));
  }
  for (const [x, z, w] of [
    [-34, -52, 22],
    [18, -10, 26],
    [26, -46, 20],
    [-48, -62, 14],
  ] as const)
    // prettier-ignore
    b.box(x, HIGH + 0.05, z, w, 0.35, 1.7, paint(0xa9bcc4));
  yield;
  // Tables under it.
  for (let i = 0; i < 6; i += 1) {
    const [x, z] = [-HALF + 5 + (i % 2) * 6, -8 - Math.floor(i / 2) * 9];
    b.tin(x, 0, z, 0.05, 0.05, 0.72, DARK, { sides: 4 });
    b.tin(x, 0.72, z, 0.5, 0.5, 0.04, PALE_STONE, { sides: 10 });
    for (const s of [1, -1]) {
      b.box(x + s * 0.85, 0.42, z, 0.4, 0.05, 0.4, paint(0xb45a36));
      b.box(x + s * 1.04, 0.45, z, 0.04, 0.4, 0.4, paint(0xb45a36));
      b.box(x + s * 0.85, 0, z, 0.05, 0.42, 0.3, DARK);
    }
  }
}

const POOL = intoSite(DE_YOUNG, -4266, 794);

/** The palms on the square, the pool with its rock, and the two stone sphinxes. */
function before(b: PlaceBuilder, y: number): void {
  const [x, z] = POOL;
  b.at(x, y, z, 0, () => {
    b.tin(0, 0, 0, 9, 9, 0.35, PALE_STONE, { sides: 18, top: null });
    const ring: Spot2[] = [];
    round(18, 8.6, (px, pz) => ring.push([px, pz]));
    sheetOf(b, ring, 0.28, WATER);
    b.tin(-1, 0.2, 0.6, 2.4, 1.2, 0.9, paint(0x8a8478), { sides: 6 });
    b.tin(1.6, 0.2, -1.2, 1.5, 0.7, 0.6, paint(0x7b766c), { sides: 5 });
  });
  for (const s of [-28, -2])
    b.at(s, 0, 9, 0, () => {
      const stone = paint(0x8f8a80);
      b.box(0, 0, 0, 1.3, 0.9, 3, PALE_STONE);
      b.box(0, 0.9, -0.3, 0.8, 0.6, 1.9, stone);
      b.box(0, 0.9, 0.95, 0.72, 0.24, 1, stone);
      b.box(0, 1.4, 0.45, 0.6, 0.6, 0.5, stone);
      b.box(0, 1.95, 0.55, 0.5, 0.55, 0.46, stone);
      b.box(0, 2.05, 0.42, 0.75, 0.5, 0.3, stone);
    });
}

const upHere = (x: number, z: number): Spot2 => outOf(DE_YOUNG, TOWER.x + x * Math.cos(TWIST) + z * Math.sin(TWIST), TOWER.z - x * Math.sin(TWIST) + z * Math.cos(TWIST)); // prettier-ignore
const upYaw = DE_YOUNG.yawRad + TWIST;

export const DE_YOUNG_POSTS: readonly Post[] = Object.freeze([
  ...(
    [
      [6.9, 4, 1.57],
      [6.7, -7, 1.7],
      [-6.8, 8, -1.5],
      [1, 14.4, 0],
    ] as const
  ).map(([x, z, yaw]): Post => {
    // prettier-ignore
    const [wx, wz] = upHere(x, z);
    return { x: wx, z: wz, y: DE_YOUNG.y + FLOOR, yaw: yaw + upYaw, doing: 'look', when: 'day' };
  }),
  ...(
    [
      [-15, 4, 3.1, 'look'],
      [-13.8, 4.6, 3.4, 'stand'],
      [5, 7, 0.4, 'look'],
      [-66.1, -8, 1.57, 'sit'],
      [-59.9, -17, 1.57, 'sit'],
      [-60.1, -8, -1.57, 'sit'],
    ] as const
  ).map(([x, z, yaw, doing]): Post => {
    // prettier-ignore
    const [wx, wz] = outOf(DE_YOUNG, x, z);
    return { x: wx, z: wz, yaw: yaw + DE_YOUNG.yawRad, doing, when: 'day' };
  }),
]);

function* build(host: WorldHost, tools: ParkTools): Building<ParkPlace> {
  const at = DE_YOUNG;
  const laid = layOut(at, at.yawRad);
  const roll = dice(2005);
  const b = parkBuilder();
  yield* house(b, roll);
  yield* tower(b, roll);
  laidFloor(b, (x, z) => host.groundAt(...laid.out(x, z)) - at.y, [-44, 0.2, 8, 19.4], 2, (i, k) => (((i >> 1) * 3 + (k >> 1)) % 4 === 0 ? paint(0xcbbd9f) : PALE_STONE), 0.07); // prettier-ignore
  laidFloor(
    b,
    () => 0,
    [ENTRY.x0, -ENTRY.deep, ENTRY.x1, 0.2],
    3,
    () => paint(0xb9aa8d),
    0.07,
  );
  const [px, pz] = laid.out(...POOL);
  before(b, host.groundAt(px, pz) - at.y);
  const body = putUp(host, 'de-young', b.finish(), at);
  body.mesh.rotation.y = at.yawRad;
  yield;

  const solids: Blocker[] = [];
  const wall = (x0: number, z0: number, x1: number, z1: number, high = HIGH): void => {
    solids.push(laid.fence(x0, z0, x1, z1, high, 0.8));
  };
  wall(-HALF + 18, -0.4, ENTRY.x0, -0.4);
  wall(ENTRY.x1, -0.4, HALF, -0.4);
  wall(HALF - 0.4, 0, HALF - 0.4, -DEEP);
  wall(HALF, -DEEP + 0.4, -HALF + 18, -DEEP + 0.4);
  wall(-HALF + 18.4, -DEEP, -HALF + 18.4, 0);
  wall(ENTRY.x0 - 0.4, 0, ENTRY.x0 - 0.4, -ENTRY.deep);
  wall(ENTRY.x1 + 0.4, 0, ENTRY.x1 + 0.4, -ENTRY.deep);
  wall(ENTRY.x0, -ENTRY.deep - 0.4, ENTRY.x1, -ENTRY.deep - 0.4);
  solids.push(laid.solid(POOL[0] - 6.4, POOL[1] - 6.4, POOL[0] + 6.4, POOL[1] + 6.4, 2));
  for (const s of [-28, -2]) solids.push(laid.solid(s - 0.7, 7.5, s + 0.7, 10.6, 3));
  /** Only for who is up there: below, its corners stand out over the lawn. */
  const above: Blocker[] = [];
  const rim = towerRing(FLOOR);
  rim.forEach(([x, z], i) => {
    const [nx, nz] = rim[(i + 1) % 4]!;
    above.push(laid.fence(x, z, nx, nz, FLOOR + 3.5, 0.5));
  });
  const [cx, cz] = laid.out(TOWER.x, TOWER.z);
  above.push(layOut({ x: cx, y: at.y, z: cz }, upYaw).solid(-1.8, -3.1, 1.8, 3.1, FLOOR + 4));

  const lift = createLift(host, {
    low: [...pointOf(98, 6, -34)],
    high: [...pointOf(112, 46, -44)],
    aimLow: [...pointOf(TOWER.x, 14, TOWER.z)],
    aimHigh: [...pointOf(TOWER.x, 38, TOWER.z)],
  });
  function pointOf(x: number, y: number, z: number): readonly [number, number, number] {
    const [wx, wz] = laid.out(x, z);
    return [wx, at.y + y, wz];
  }
  const isUp = (y: number): boolean => y > at.y + FLOOR - 4;
  const up: Spot = {
    prompt: 'to go up the tower',
    run: () => {
      lift.go(true, () => {
        // Clear of the lift behind him, or the camera would be inside it.
        const [x, z] = upHere(0, 9.2);
        tools.moveTo(x, z, upYaw, at.y + FLOOR);
      });
    },
  };
  const down: Spot = {
    prompt: 'to go down',
    run: () => {
      lift.go(false, () => {
        const [x, z] = laid.out((ENTRY.x0 + ENTRY.x1) / 2, 1.5);
        tools.moveTo(x, z, at.yawRad, at.y);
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
    landAt(x, z, y): number | null {
      if (!isUp(y)) return null;
      const [lx, lz] = laid.into(x, z);
      return Math.hypot(lx - TOWER.x, lz - TOWER.z) < 20 ? at.y + FLOOR : null;
    },
    step(now): void {
      glow = ease(glow, now.night ? now.boost : 1.2, 2, now.deltaS);
      body.light(glow);
      lift.step(now);
    },
    offer(now): Spot | null {
      if (lift.isOn || !now.onFoot) return null;
      const [x, z] = laid.into(now.x, now.z);
      if (isUp(now.y)) return Math.hypot(now.x - upHere(0, 4)[0], now.z - upHere(0, 4)[1]) < 2.2 ? down : null; // prettier-ignore
      return x > ENTRY.x0 && x < ENTRY.x1 && z < -2 && z > -ENTRY.deep ? up : null;
    },
    leave: lift.stop,
  };
}

export const DE_YOUNG_SITE: ParkSite = Object.freeze({
  name: 'de-young',
  x: DE_YOUNG.x,
  z: DE_YOUNG.z,
  seenM: 1100,
  build,
});
