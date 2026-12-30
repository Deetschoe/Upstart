/**
 * The green end of the park: Hippie Hill with its drummers, the meadow under it with its picnics
 * and frisbees, the old carousel, and the Rose Garden a walk to the west.
 */

import type { Point } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Spot } from '../sights/scene.js';
import { ball, layOut, lathe, strut } from '../sights/shapes.js';
import { playSound, sound } from '../sights/sounds.js';
import { createCarousel } from '../wharf/carousel.js';
import type { Blocker } from '../world/blockers.js';
import type { Post, Trail } from './folk.js';
import { createPlayer, tuneOf } from './music.js';
import { CAROUSEL, DRUMMERS, GATE, holds, ROSE_GARDEN, ROSES, sideOf, type Site, type Spot2 } from './park-plan.js'; // prettier-ignore
import {
  parkBuilder,
  DARK_WOOD,
  ease,
  IRON,
  paint,
  PALE_STONE,
  putUp,
  round,
  WHITE,
  WOOD,
  type ParkPlace,
  type ParkSite,
} from './parts.js';
import { createPetals } from './petals.js';
import { createPuppets, type Body } from './puppets.js';

const HILL: Site = Object.freeze({ x: DRUMMERS.x, y: 80, z: DRUMMERS.z, yawRad: 0 });
/** Down the hill is to the south-west: they sit with their backs to the trees. */
const DOWN = -2.6;
const place = (out: number, side: number): Spot2 => [
  HILL.x + Math.sin(DOWN) * out + Math.cos(DOWN) * side,
  HILL.z + Math.cos(DOWN) * out - Math.sin(DOWN) * side,
];
const post = (at: Spot2, yaw: number, doing: Post['doing']): Post => ({
  x: at[0],
  z: at[1],
  yaw,
  doing,
  when: 'day',
});
const SPARE: Spot2 = place(1.6, 0.1);
/** Blankets, by their middles, on the hill and all over the meadow below it. */
// prettier-ignore
const BLANKETS: readonly (readonly [x: number, z: number, yaw: number, hex: number])[] = Object.freeze([
  [-3414, 1021, 0.3, 0xc8483c], [-3424, 1012, 1.1, 0x3f78a8], [-3398, 1030, -0.4, 0xe0b04a],
  [-3429, 1066, 0.7, 0x5a8f62], [-3408, 1079, 0.1, 0xc8483c], [-3386, 1062, -0.6, 0xd8d2c0],
  [-3440, 1098, 1.2, 0x8a5a9a], [-3414, 1108, 0.4, 0x3f78a8], [-3372, 1040, 0.2, 0xe07a4a],
  [-3380, 1096, -0.9, 0xe0b04a],
]);
const SLOW: readonly Spot2[] = Object.freeze([
  [-3402, 1046],
  [-3399.2, 1047.6],
  [-3396.6, 1045.4],
  [-3399.8, 1043.6],
]);
const DISCS: readonly (readonly [Spot2, Spot2])[] = Object.freeze([
  [
    [-3421, 1086],
    [-3403, 1094],
  ],
  [
    [-3392, 1074],
    [-3374, 1078],
  ],
] as const);

export const MEADOW_POSTS: readonly Post[] = Object.freeze([
  ...[-1.9, -0.65, 0.6, 1.85].map((side) => post(place(-0.6, side), DOWN, 'drum')),
  post(place(3.6, -1.6), DOWN + Math.PI, 'dance'),
  post(place(4.2, 0.9), DOWN + 2.6, 'dance'),
  post(place(3.1, 2.7), DOWN + 3.6, 'dance'),
  post(place(2.4, -3.4), DOWN + 2.4, 'stand'),
  ...BLANKETS.flatMap(([x, z, yaw], i): Post[] => [
    post([x + 0.55, z + 0.1], yaw, i % 3 === 0 ? 'lie' : 'lounge'),
    post([x - 0.5, z - 0.1], yaw + (i % 2 === 0 ? 0.6 : -0.4), 'lounge'),
  ]),
  // Slowly, in the open between the blankets, and all the same way.
  ...SLOW.map((at) => post(at, 0.4, 'tai-chi')),
  ...DISCS.flatMap(([p, q]) => {
    const yaw = Math.atan2(q[0] - p[0], q[1] - p[1]);
    return [post(p, yaw, 'throw'), post(q, yaw + Math.PI, 'throw')];
  }),
]);

/** Round the meadow under the hill, on the path that is there. */
export const MEADOW_TRAIL: Trail = Object.freeze({
  // prettier-ignore
  line: Object.freeze([
    [-3315.8, 1079], [-3322.1, 1101.9], [-3313.4, 1121.7], [-3312.5, 1140.3], [-3321.2, 1157.9],
    [-3430.4, 1193.4], [-3451.2, 1167.2], [-3477.2, 1101.8], [-3484.7, 1046.1],
  ]) as readonly Spot2[],
  isClosed: false,
  halfM: 1.3,
  hasWheels: false,
});

const drumBody: Body = {
  joints: [[0, 0, 0]],
  build(b, mark): void {
    lathe(b, 0, 0, 0, [[0.15, 0], [0.11, 0.3], [0.21, 0.55], [0.21, 0.68], [0, 0.68]], (ring) => (ring === 3 ? paint(0xf0e6d0) : ring === 2 ? paint(0x2f6fa8) : WOOD), 10); // prettier-ignore
    mark();
  },
};
const discBody = (hex: number): Body => ({
  joints: [[0, 0, 0]],
  build(b, mark): void {
    b.tin(0, 0, 0, 0.16, 0.12, 0.035, paint(hex), { sides: 9, under: paint(hex) });
    mark();
  },
});

function* hill(host: WorldHost): Building<ParkPlace> {
  const at = HILL;
  const roll = dice(1967);
  const b = parkBuilder();
  const ground = (x: number, z: number): number => host.groundAt(x + at.x, z + at.z) - at.y;
  // The log that the drummers sit on.
  const [p, q] = [place(-0.7, -2.7), place(-0.7, 2.7)].map(([x, z]): Point => [x - at.x, ground(x - at.x, z - at.z) + 0.08, z - at.z]) as [Point, Point]; // prettier-ignore
  const long = Math.hypot(q[0] - p[0], q[2] - p[2]);
  const [lx, lz] = [(q[0] - p[0]) / long, (q[2] - p[2]) / long];
  const bark = (end: Point, k: number): Point => {
    const a = (k / 9) * Math.PI * 2;
    const r = 0.29 + (k % 3) * 0.025;
    return [end[0] - lz * Math.cos(a) * r, end[1] + Math.sin(a) * r, end[2] + lx * Math.cos(a) * r];
  };
  for (let k = 0; k < 9; k += 1) {
    b.quad(bark(p, k), bark(q, k), bark(q, k + 1), bark(p, k + 1), k % 2 === 0 ? WOOD : DARK_WOOD);
    b.triangle(p, bark(p, k), bark(p, k + 1), PALE_STONE);
    b.triangle(q, bark(q, k + 1), bark(q, k), PALE_STONE);
  }
  for (const [i, [bx, bz, yaw, hex]] of BLANKETS.entries()) {
    const [x, z] = [bx - at.x, bz - at.z];
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const wears = [paint(hex), paint(0xf0eadb)];
    // It lies as the ground does: a check of four by four.
    const corner = (u: number, v: number): Point => {
      const [dx, dz] = [(u - 2) * 0.52, (v - 2) * 0.46];
      const [px, pz] = [x + dx * c + dz * s, z - dx * s + dz * c];
      return [px, ground(px, pz) + 0.045, pz];
    };
    for (let u = 0; u < 4; u += 1)
      for (let v = 0; v < 4; v += 1)
        b.quad(corner(u, v + 1), corner(u + 1, v + 1), corner(u + 1, v), corner(u, v), wears[i % 3 === 0 ? (u + v) % 2 : 0]!); // prettier-ignore
    b.at(x, ground(x, z) + 0.04, z, yaw, () => {
      // A basket, a bottle and something round to eat.
      b.box(0.02, 0, -0.65, 0.42, 0.24, 0.28, paint(0xb98a4c));
      strut(b, [-0.18, 0.24, -0.65], [0.02, 0.42, -0.65], 0.03, WOOD, 3);
      strut(b, [0.02, 0.42, -0.65], [0.22, 0.24, -0.65], 0.03, WOOD, 3);
      b.tin(-0.02, 0, 0.55, 0.05, 0.02, 0.26, paint(i % 2 === 0 ? 0x2f6b4a : 0xd8ecf0), { sides: 6 }); // prettier-ignore
      b.tin(0.2, 0, 0.6, 0.14, 0.12, 0.04, roll() < 0.5 ? paint(0xe2a03a) : paint(0xd0443a), { sides: 8 }); // prettier-ignore
    });
    yield;
  }
  // Two bicycles that lie in the grass at the foot of the hill, and somebody's guitar case.
  for (const [x, z] of [place(6, 4), place(-1, -4.4)]) {
    const [lx, lz] = [x - at.x, z - at.z];
    const y = ground(lx, lz) + 0.08;
    for (const s of [-0.52, 0.52]) round(10, 0.32, (dx, dz, _, k) => { const n = ((k + 1) / 10) * Math.PI * 2; strut(b, [lx + dx + s, y, lz + dz], [lx + Math.sin(n) * 0.32 + s, y, lz + Math.cos(n) * 0.32], 0.05, IRON, 3); }); // prettier-ignore
    strut(b, [lx - 0.52, y, lz], [lx, y + 0.02, lz - 0.34], 0.05, paint(0x2f7a5c), 3);
    strut(b, [lx, y + 0.02, lz - 0.34], [lx + 0.52, y, lz], 0.05, paint(0x2f7a5c), 3);
    strut(b, [lx + 0.52, y, lz], [lx + 0.34, y + 0.03, lz - 0.62], 0.05, paint(0x2f7a5c), 3);
  }
  const body = putUp(host, 'hill', b.finish(), at, false);
  yield;
  const props = createPuppets(host, 'hill-things', [
    drumBody,
    ...DISCS.map((_, i) => discBody(i === 0 ? 0xf2f2ee : 0xe8583c)),
  ]);
  const tune = yield* tuneOf('drums');
  const player = createPlayer(host, tune, at.x, at.z, 130, 0.62);
  yield;
  const spareY = host.groundAt(SPARE[0], SPARE[1]);
  const hit = sound('park-hand-drum', 0.5, () => (t) =>
    Math.sin(Math.PI * 2 * (88 * t + (70 / 24) * (1 - Math.exp(-t * 24)))) * Math.exp(-t * 8.5) +
    Math.sin(t * 1400) * Math.exp(-t * 90) * 0.4); // prettier-ignore
  const slap = sound('park-hand-slap', 0.3, () => (t) =>
    (Math.sin(t * 2300) * 0.5 + Math.sin(t * 3570) * 0.35) * Math.exp(-t * 34)); // prettier-ignore
  let struck = 0;
  let count = 0;
  const drum: Spot = {
    prompt: 'to drum along',
    run: () => {
      struck = 1;
      count += 1;
      playSound(host.mixer, count % 3 === 0 ? slap : hit, 0.7);
      host.haptics.play('binWobble');
    },
  };
  const solids: Blocker[] = [];
  for (let i = -2; i <= 2; i += 1) {
    const [x, z] = place(-0.7, i * 1.2);
    solids.push({ minX: x - 0.5, maxX: x + 0.5, minZ: z - 0.5, maxZ: z + 0.5, maxY: host.groundAt(x, z) + 0.48 }); // prettier-ignore
  }
  return {
    meshes: [body.mesh, props.mesh],
    solids,
    step(now): void {
      const t = now.elapsedS;
      player.step(now, !now.night);
      struck = Math.max(0, struck - now.deltaS * 6);
      const mine = props.all[0]!;
      Object.assign(mine, { x: SPARE[0], y: spareY - struck * 0.03, z: SPARE[1], lean: struck * 0.09 }); // prettier-ignore
      mine.size = 1 + struck * 0.05;
      props.pose(0);
      DISCS.forEach(([from, to], i) => {
        const disc = props.all[i + 1]!;
        const yaw = Math.atan2(to[0] - from[0], to[1] - from[1]);
        // In step with the arms of the two, see 'throw' in folk.ts.
        const p = ((((t / 4 + yaw / (Math.PI * 2)) % 1) + 1) % 1) * 2;
        const isBack = p >= 1;
        const u = Math.min(1, Math.max(0, ((isBack ? p - 1 : p) - 0.14) / 0.76));
        const [a, c] = isBack ? [to, from] : [from, to];
        const x = a[0] + (c[0] - a[0]) * u + Math.cos(yaw) * Math.sin(u * Math.PI) * 1.4;
        const z = a[1] + (c[1] - a[1]) * u - Math.sin(yaw) * Math.sin(u * Math.PI) * 1.4;
        if (now.night) {
          props.hide(i + 1);
          return;
        }
        const [ya, yc] = [host.groundAt(a[0], a[1]), host.groundAt(c[0], c[1])];
        Object.assign(disc, { x, z, y: ya + (yc - ya) * u + 1.15 + Math.sin(u * Math.PI) * 1.1, yaw: t * 22, tilt: Math.sin(u * Math.PI) * 0.25 }); // prettier-ignore
        props.pose(i + 1);
      });
      props.send();
    },
    offer: (now) => now.onFoot && Math.hypot(now.x - SPARE[0], now.z - SPARE[1]) < 1.7 ? drum : null, // prettier-ignore
    leave: () => {
      player.stop();
    },
  };
}

const CREAM = paint(0xe8dfc6);
const CREAM_SHADE = paint(0xd6cbb0);
const LEAD = [0x9aa2a8, 0x8a9298].map(paint);
const HALL = Object.freeze({ step: 11.2, columns: 9.5, count: 16, high: 5.1 });

/** The round hall of 1914, in which the carousel turns. */
function* carousel(host: WorldHost): Building<ParkPlace> {
  const at = CAROUSEL;
  const b = parkBuilder();
  const { step, columns, count, high } = HALL;
  lathe(b, 0, 0, 0, [[step, -1.4], [step, 0.1], [7, 0.1], [7, 0.06], [0, 0.06]], (ring) => (ring === 1 ? PALE_STONE : ring > 1 ? paint(0xb08a5c) : CREAM_SHADE), 32); // prettier-ignore
  round(count, columns, (x, z) => {
    b.box(x, 0.1, z, 1, 0.22, 1, CREAM);
    // Fluted, as far as ten sides will do it.
    b.tin(x, 0.32, z, 0.42, 0.34, high - 0.75, CREAM, { sides: 10, top: null });
    b.tin(x, high - 0.45, z, 0.36, 0.52, 0.22, CREAM, { sides: 10 });
    b.box(x, high - 0.23, z, 1.1, 0.23, 1.1, CREAM);
  });
  yield;
  // The beam over them, the gutter, and the roof in two steps with its ribs.
  // prettier-ignore
  lathe(b, 0, 0, 0, [
    [columns - 0.55, high], [columns + 0.6, high], [columns + 0.6, high + 0.85], [columns + 1.15, high + 1.05],
    [columns + 1.15, high + 1.3], [columns - 0.2, high + 1.42],
  ], (ring) => (ring === 1 ? CREAM : CREAM_SHADE), 48);
  // prettier-ignore
  lathe(b, 0, 0, 0, [
    [columns - 0.2, high + 1.35], [columns - 1.9, high + 2.35], [columns - 1.9, high + 2.75],
    [columns - 4, high + 4.05], [2.4, high + 5.35], [1.1, high + 5.6], [1.1, high + 6], [0, high + 6.2],
  ], (ring, side) => (ring === 1 ? paint(0x6a7278) : LEAD[side % 2]!), 48);
  yield;
  b.shining(() => {
    // Its ceiling, warm with the lamps of the carousel.
    lathe(b, 0, 0, 0, [[columns - 0.6, high], [6.6, high + 1.5], [0, high + 2.2]], (_, side) => (side % 2 === 0 ? paint(0xc9a26c) : paint(0xb98f5a)), 24, true); // prettier-ignore
  });
  const [glass, bar] = [paint(0x3a4a4e), paint(0x2c3230)];
  // Glass between the columns all round, but for the four doors.
  const isDoor = (i: number): boolean => i % 4 === 0;
  const solids: Blocker[] = [];
  const laid = layOut(at, 0);
  const pillar = (i: number, r = columns): Spot2 => [Math.sin((i / count) * Math.PI * 2) * r, Math.cos((i / count) * Math.PI * 2) * r]; // prettier-ignore
  for (let i = 0; i < count; i += 1) {
    const [[x0, z0], [x1, z1]] = [pillar(i), pillar(i + 1)];
    solids.push(laid.solid(x0 - 0.45, z0 - 0.45, x0 + 0.45, z0 + 0.45, high));
    strut(b, [x0, 3.5, z0], [x1, 3.5, z1], 0.16, bar);
    for (let k = 1; k < 8; k += 1) {
      const [x, z] = [x0 + ((x1 - x0) * k) / 8, z0 + ((z1 - z0) * k) / 8];
      strut(b, [x, isDoor(i) ? 3.5 : 0.1, z], [x, high, z], 0.06, k % 2 === 0 ? bar : glass, 3);
    }
    if (isDoor(i)) continue;
    strut(b, [x0, 1, z0], [x1, 1, z1], 0.12, bar);
    strut(b, [x0, 0.3, z0], [x1, 0.3, z1], 0.4, CREAM);
    solids.push(laid.fence(x0, z0, x1, z1, 3, 0.2));
  }
  const body = putUp(host, 'carousel-hall', b.finish(), at);
  yield;
  const boards = [0x2f6fa8, 0xe9d9ae, 0xb23a3f, 0xe9d9ae, 0x2f7a5c, 0xe9d9ae].map(paint);
  const turning = yield* createCarousel(host, 'park-carousel', { x: at.x, y: at.y + 0.06, z: at.z }, boards); // prettier-ignore
  let glow = 1;
  return {
    meshes: [body.mesh, ...turning.meshes],
    solids: [...solids, turning.solid],
    surface: 'pavement',
    get inSeat() {
      return turning.isRidden;
    },
    landAt: (x, z) => (Math.hypot(x - at.x, z - at.z) < step ? at.y + 0.1 : null),
    offer: turning.offer,
    leave: turning.stop,
    step(now): void {
      glow = ease(glow, now.night ? now.boost : 1.35, 2, now.deltaS);
      body.light(glow);
      turning.step(now);
    },
  };
}

const BLOOMS = [0xd2324a, 0xf0a8b8, 0xf6e6c8, 0xe8683a, 0xf0c94a, 0xb02a5a, 0xf4f0ea] as const;

interface Bed {
  readonly x: number;
  readonly z: number;
  readonly half: number;
  readonly deep: number;
  readonly hex: number;
}

/** Row upon row of them, across the garden, with grass between. */
const BEDS: readonly Bed[] = Object.freeze(
  Array.from({ length: 3 * 17 }, (_, i): Bed => {
    const [col, row] = [i % 3, Math.floor(i / 3)];
    const [lx, lz] = [(col - 1) * 8.2, (row - 8) * 6.4];
    const [s, c] = [Math.sin(ROSES.yawRad), Math.cos(ROSES.yawRad)];
    return {
      x: ROSES.x + lx * c + lz * s,
      z: ROSES.z - lx * s + lz * c,
      half: col === 1 ? 2.4 : 2.9,
      deep: 0.95,
      hex: BLOOMS[(row * 2 + col * 3) % BLOOMS.length]!,
    };
  }).filter(({ x, z, half }) => holds(ROSE_GARDEN, x, z) && sideOf(ROSE_GARDEN, x, z) > half),
);

/** The same, as its outer petals are. */
const lighter = (hex: number): number =>
  [16, 8, 0].reduce(
    (sum, by) => sum | (Math.round(((hex >> by) & 255) * 0.72 + 255 * 0.28) << by),
    0,
  );

function* roses(host: WorldHost): Building<ParkPlace> {
  const at = ROSES;
  const roll = dice(1961);
  const b = parkBuilder();
  const [s, c] = [Math.sin(at.yawRad), Math.cos(at.yawRad)];
  const [green, dark, soil] = [paint(0x4c7038), paint(0x3a5a30), paint(0x5a4433)];
  for (const [i, bed] of BEDS.entries()) {
    const { half, deep } = bed;
    const out = (u: number, v: number): Spot2 => [bed.x + u * c + v * s, bed.z - u * s + v * c];
    const ends = [-half, half].map((u) =>
      Math.max(...[-deep, 0, deep].map((v) => host.groundAt(...out(u, v)) - at.y)),
    );
    const crest = host.groundAt(bed.x, bed.z) - at.y;
    const over = Math.max(0, crest - (ends[0]! + ends[1]!) / 2);
    // A bed is as level as whoever dug it could make it, whatever the lawn does.
    const spot = (u: number, v: number, up: number): Point => {
      const [x, z] = out(u, v);
      return [x - at.x, ends[0]! + ((ends[1]! - ends[0]!) * (u + half)) / (half * 2) + over + up, z - at.z]; // prettier-ignore
    };
    b.quad(spot(-half, deep, 0.13), spot(half, deep, 0.13), spot(half, -deep, 0.13), spot(-half, -deep, 0.13), soil); // prettier-ignore
    // Its sides go down into the lawn, wherever that falls away under it.
    const rim = [[-half, deep], [half, deep], [half, -deep], [-half, -deep]] as const; // prettier-ignore
    rim.forEach(([u, v], n) => {
      const [p, q] = rim[(n + 1) % 4]!;
      b.quad(spot(u, v, -0.9), spot(p, q, -0.9), spot(p, q, 0.13), spot(u, v, 0.13), PALE_STONE);
    });
    for (const v of [deep, -deep]) strut(b, spot(-half, v, 0.02), spot(half, v, 0.02), 0.32, PALE_STONE); // prettier-ignore
    for (const u of [half, -half]) strut(b, spot(u, deep, 0.02), spot(u, -deep, 0.02), 0.32, PALE_STONE); // prettier-ignore
    const [bloom, pale] = [paint(bed.hex), paint(lighter(bed.hex))];
    const count = Math.round(half * 1.9);
    for (let k = 0; k < count * 2; k += 1) {
      const along = ((k >> 1) + 0.5 + (roll() - 0.5) * 0.4) / count;
      const [x, y, z] = spot(-half + along * half * 2, (k % 2 === 0 ? -0.42 : 0.42) + (roll() - 0.5) * 0.2, 0.1); // prettier-ignore
      const high = 0.55 + roll() * 0.55;
      const wide = 0.3 + roll() * 0.12;
      strut(b, [x, y, z], [x + (roll() - 0.5) * 0.4, y + high * 0.7, z + (roll() - 0.5) * 0.4], 0.04, dark, 3); // prettier-ignore
      ball(b, x, y + high * 0.72, z, [wide, high * 0.36, wide], roll() < 0.55 ? green : dark, 5, 3);
      for (let n = 0; n < 7; n += 1) {
        const a = (n + roll() * 0.7) * 2.4;
        const up = 0.1 + (n / 7) * 0.9;
        const r = wide * Math.sqrt(1 - (up * 0.8) ** 2) + 0.02;
        const size = 0.055 + roll() * 0.035;
        const [bx, by, bz] = [x + Math.sin(a) * r, y + high * (0.72 + 0.34 * up), z + Math.cos(a) * r]; // prettier-ignore
        // Every one looks out from its bush, open like a cup, with a petal light and a petal dark.
        const [ox, oy, oz] = [Math.sin(a) * r, high * 0.34 * up + 0.05, Math.cos(a) * r];
        const long = Math.hypot(ox, oy, oz);
        const axis = [ox / long, oy / long, oz / long] as const;
        const flat = Math.hypot(axis[0], axis[2]) || 1;
        const side = [axis[2] / flat, 0, -axis[0] / flat] as const;
        const rise = [axis[1] * side[2], axis[2] * side[0] - axis[0] * side[2], -axis[1] * side[0]] as const; // prettier-ignore
        const petal = (turn: number): Point => {
          const [u, v] = [Math.cos(turn) * size * 1.35, Math.sin(turn) * size * 1.35];
          return [bx + side[0] * u + rise[0] * v, by + rise[1] * v, bz + side[2] * u + rise[2] * v];
        };
        const heart: Point = [bx + axis[0] * size * 0.55, by + axis[1] * size * 0.55, bz + axis[2] * size * 0.55]; // prettier-ignore
        for (let k5 = 0; k5 < 5; k5 += 1)
          b.triangle(heart, petal(k5 * 1.2566), petal((k5 + 1) * 1.2566), (k5 + n) % 2 === 0 ? pale : bloom); // prettier-ignore
      }
    }
    if (i % 3 === 2) yield;
  }
  const body = putUp(host, 'roses', b.finish(), at);
  const petals = createPetals(host, 'rose-petals', BLOOMS);
  let mine: Bed | null = null;
  const smell: Spot = {
    prompt: 'to smell the roses',
    run: () => {
      if (mine === null) return;
      petals.puff(mine.x, host.groundAt(mine.x, mine.z) + 1.1, mine.z);
      host.mixer.cue('windChime', { strength: 0.35, rate: 1.2 });
    },
  };
  return {
    meshes: [body.mesh, petals.mesh],
    solids: BEDS.map(
      (bed) =>
      layOut({ x: bed.x, y: 0, z: bed.z }, at.yawRad).solid(0.2 - bed.half, 0.2 - bed.deep, bed.half - 0.2, bed.deep - 0.2, host.groundAt(bed.x, bed.z) + 1.2), // prettier-ignore
    ),
    step: petals.step,
    offer(now): Spot | null {
      if (!now.onFoot || Math.hypot(now.x - at.x, now.z - at.z) > 80) return null;
      mine = null;
      let best = 3.6;
      for (const bed of BEDS) {
        const away = Math.hypot(bed.x - now.x, bed.z - now.z);
        if (away < best) [mine, best] = [bed, away];
      }
      return mine === null ? null : smell;
    },
  };
}

/** The edge of the Botanical Garden, with the gate that stands open to friends. */
function* gate(host: WorldHost): Building<ParkPlace> {
  const at = GATE;
  const b = parkBuilder();
  const ground = (x: number, z: number): number => host.groundAt(x + at.x, z + at.z) - at.y;
  // prettier-ignore
  const sides: readonly (readonly Spot2[])[] = [
    [[-4503.4, 1096], [-4530, 1097], [-4571, 1099], [-4596, 1107], [-4624, 1122], [-4644, 1140], [-4658, 1160]],
    [[-4496.6, 1096], [-4478, 1093.5], [-4455, 1093], [-4418, 1102]],
  ];
  const solids: Blocker[] = [];
  const laid = layOut({ ...at, y: 0 }, 0);
  for (const line of sides) {
    for (let i = 0; i + 1 < line.length; i += 1) {
      const [[ax, az], [bx, bz]] = [line[i]!, line[i + 1]!];
      const long = Math.hypot(bx - ax, bz - az);
      const bays = Math.max(1, Math.round(long / 3));
      const spot = (t: number, up: number): Point => {
        const [x, z] = [ax + (bx - ax) * t - at.x, az + (bz - az) * t - at.z];
        return [x, ground(x, z) + up, z];
      };
      for (let k = 0; k < bays; k += 1) {
        const [t, u] = [k / bays, (k + 1) / bays];
        const [x, y, z] = spot(t, 0);
        b.tin(x, y - 0.1, z, 0.07, 0.06, 2.05, IRON, { sides: 5 });
        for (const up of [0.25, 1.65]) strut(b, spot(t, up), spot(u, up), 0.05, IRON, 3);
        for (let n = 1; n < 12; n += 1) strut(b, spot(t + ((u - t) * n) / 12, 0.1), spot(t + ((u - t) * n) / 12, 1.8), 0.026, IRON, 3); // prettier-ignore
      }
      const y = Math.max(spot(0, 0)[1], spot(1, 0)[1]) + at.y;
      solids.push(laid.fence(ax - at.x, az - at.z, bx - at.x, bz - at.z, y + 1.9, 0.2));
      yield;
    }
  }
  for (const s of [-1, 1]) {
    const y = ground(s * 3, 0);
    b.box(s * 3, y - 0.3, 0, 1.1, 3.1, 1.1, PALE_STONE);
    b.box(s * 3, y + 2.8, 0, 1.35, 0.22, 1.35, WHITE);
    ball(b, s * 3, y + 3.35, 0, [0.36, 0.36, 0.36], PALE_STONE, 8, 6);
    // The leaves of the gate stand open, into the garden.
    b.at(s * 2.4, y, 0.5, 0, () => {
      for (let n = 0; n <= 9; n += 1) strut(b, [0, 0.15, n * 0.24], [0, 2.1 + Math.sin((n / 9) * Math.PI) * 0.3, n * 0.24], 0.035, IRON, 3); // prettier-ignore
      for (const up of [0.25, 1.2, 2.1]) strut(b, [0, up, 0], [0, up, 2.16], 0.06, IRON, 3);
    });
    solids.push(laid.solid(s * 3 - 0.55, -0.55, s * 3 + 0.55, 0.55, at.y + y + 3));
  }
  // Leaves in iron over the way in.
  const top = Math.max(ground(-3, 0), ground(3, 0)) + 3;
  let last: Point = [-3, top, 0];
  for (let i = 1; i <= 12; i += 1) {
    const next: Point = [-3 + i * 0.5, top + Math.sin((i / 12) * Math.PI) * 0.9, 0];
    strut(b, last, next, 0.09, IRON, 3);
    if (i % 2 === 0 && i < 12) ball(b, next[0], next[1] + 0.12, 0, [0.16, 0.24, 0.05], paint(0x4d8a5a), 5, 3); // prettier-ignore
    last = next;
  }
  const body = putUp(host, 'garden-gate', b.finish(), at);
  return { meshes: [body.mesh], solids };
}

const siteFor = (name: string, at: Site, seenM: number, build: ParkSite['build']): ParkSite =>
  Object.freeze({ name, x: at.x, z: at.z, seenM, build });
export const MEADOW_SITES: readonly ParkSite[] = Object.freeze([
  siteFor('hill', HILL, 210, hill),
  siteFor('carousel', CAROUSEL, 220, carousel),
  siteFor('roses', ROSES, 170, roses),
  siteFor('gate', GATE, 170, gate),
]);
