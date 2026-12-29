/**
 * Fisherman's Wharf: the crab stands along Taylor Street, the great ship's wheel on its corner,
 * the stop of the old streetcars, and the gate the railway ferries used to leave through.
 */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Spot, Step } from '../sights/scene.js';
import { archedWall, ball, layOut, lathe, solid, strut, type Origin } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import {
  bench,
  DARK,
  IRON,
  joints,
  lampPost,
  lay,
  patch,
  planter,
  railing,
  TIMBER,
  underneath,
  WARM,
  WHITE,
} from './decking.js';
import type { Role } from './crowd.js';
import type { Pot } from './lively.js';
import { lantern, roundBoard } from './fronts.js';
import { clad, hipRoof, raiseHouse } from './village.js';
import { ART } from './wharf-art.js';
import {
  ARCH,
  BIG_WHEEL,
  PIER_41,
  PIER_43,
  RESTAURANTS,
  SHORE_Y,
  STANDS,
  STOP,
  STREETCAR,
  WATER_Y,
  WHEEL,
  type Rect,
  type Spot2,
} from './wharf-plan.js';

const STEEL: Paint = Object.freeze({ hex: 0xb8bfc0 });
const RED = 0xb23327;
const CRAB_DOLLARS = 12;
const CHOWDER_DOLLARS = 9;
/** Paved by whoever looks after the wharf, and not by the city. */
const APRONS: readonly Rect[] = Object.freeze([
  [279.6, -3345, 299, -3278],
  [490, -3332, 522, -3311],
] as const);
/** Where the pots stand along a counter. */
const POTS_X = [-2.15, -1.2] as const;
const FRONT = STANDS.wide / 2 - 0.12;

/** One stand, looking along +z, with its middle at nought. */
function stand(b: PlaceBuilder, index: number): void {
  const wide = STANDS.wide;
  b.box(0, 0, 0.3, wide - 0.2, 0.86, 0.95, { hex: index % 2 === 0 ? RED : 0x23394a });
  b.box(0, 0.86, 0.3, wide - 0.1, 0.06, 1.05, STEEL);
  // The ice slopes towards whoever walks by.
  b.quad([-0.55, 0.93, 0.82], [2.7, 0.93, 0.82], [2.7, 1.24, -0.12], [-0.55, 1.24, -0.12], {
    uv: ART.stall,
  });
  b.quad([2.7, 0.93, 0.82], [2.7, 0.93, -0.12], [2.7, 1.24, -0.12], [2.7, 0.93, 0.82], STEEL);
  for (const x of POTS_X) {
    b.tin(x, 0.92, 0.28, 0.4, 0.4, 0.52, STEEL, { sides: 9, top: { hex: 0xc9784a } });
    lathe(
      b,
      x,
      1.38,
      0.28,
      [
        [0.4, 0],
        [0.45, 0.06],
      ],
      STEEL,
      9,
    );
    // The claws of whoever is in it.
    for (const [cx, cz] of [
      [0.12, 0.1],
      [-0.16, -0.04],
      [0.05, -0.18],
    ] as const)
      ball(b, x + cx, 1.47, 0.28 + cz, [0.12, 0.05, 0.09], { hex: 0xd9481f }, 6, 3);
  }
  for (const s of [-1, 1]) strut(b, [s * FRONT, 0, 1.2], [s * FRONT, 2.75, 1.2], 0.1, WHITE);
  const blind = index % 2 === 0 ? 0xd23b2e : 0x2f5f94;
  const [l, r] = [-wide / 2, wide / 2];
  patch(
    b,
    [
      [l, 2.5, 1.75],
      [r, 2.5, 1.75],
      [r, 3.25, -1.6],
      [l, 3.25, -1.6],
    ],
    4,
    1,
    { uv: ART.stripe, hex: blind },
  );
  b.quad([r, 2.48, 1.75], [l, 2.48, 1.75], [l, 3.23, -1.6], [r, 3.23, -1.6], { hex: 0xe8ddc8 });
  patch(
    b,
    [
      [l, 2.24, 1.76],
      [r, 2.24, 1.76],
      [r, 2.5, 1.75],
      [l, 2.5, 1.75],
    ],
    4,
    1,
    { uv: ART.stripe, hex: blind },
  );
  b.shining(() => {
    // What there is, over what it is made on.
    b.panel(-1.45, 2.58, 1.8, 2.1, 0.86, { uv: ART.crabBoard });
    b.panel(1.45, 2.62, 1.8, 1.7, 0.78, { uv: ART.harbour });
    for (const x of [-1.6, 0.1, 1.8]) ball(b, x, 2.36, 0.5, [0.1, 0.13, 0.1], WARM, 6, 4);
  });
  // Loaves on a board at the end.
  for (let i = 0; i < 3; i += 1)
    ball(b, 1.5 + i * 0.42, 1.24, -0.32, [0.2, 0.15, 0.2], { hex: 0xc88a42 }, 7, 4);
}

/** The sign everybody walks up to: a ship's wheel as high as two men. Seen from both sides. */
function shipsWheel(b: PlaceBuilder): void {
  const [y, r] = [4.6, 1.95];
  for (const s of [-1, 1]) {
    strut(b, [s * 1.35, 0, 0], [s * 1.35, 3.6, 0], 0.42, TIMBER);
    b.tin(s * 1.35, 3.55, 0, 0.3, 0.2, 0.22, { hex: 0xe9e2d0 }, { sides: 6 });
  }
  strut(b, [0, 0, -0.06], [0, 2.9, -0.06], 0.5, TIMBER);
  strut(b, [-1.7, 2.35, 0], [1.7, 2.35, 0], 0.34, TIMBER);
  const sides = 24;
  const on = (i: number, radius: number, z: number): Point => {
    const a = (i / sides) * Math.PI * 2;
    return [Math.sin(a) * radius, y + Math.cos(a) * radius, z];
  };
  for (const face of [0, Math.PI]) {
    b.at(0, 0, 0, face, () => {
      b.shining(() => {
        for (let i = 0; i < sides; i += 1) {
          const cut = [on(i + 1, 1, 0), on(i, 1, 0)].map(
            ([x, up]) => [0.5 + x * 0.5, 0.5 + (up - y) * 0.5] as const,
          );
          const [p = [0, 0] as const, q = [0, 0] as const] = cut;
          b.triangle([0, y, 0.17], on(i + 1, r, 0.17), on(i, r, 0.17), { uv: ART.wheel }, [
            [0.5, 0.5],
            p,
            q,
          ]);
        }
      });
    });
  }
  for (let i = 0; i < sides; i += 1) {
    strut(b, on(i, r + 0.1, 0), on(i + 1, r + 0.1, 0), 0.4, { hex: 0x7a4a26 });
    if (i % 3 !== 0) continue;
    strut(b, on(i, r + 0.2, 0), on(i, r + 0.62, 0), 0.17, { hex: 0x9a6636 });
    const [x, up] = on(i, r + 0.74, 0);
    ball(b, x, up, 0, [0.16, 0.16, 0.14], { hex: 0x7a4a26 }, 6, 4);
  }
}

/** A streamlined old streetcar in cream, orange and green, looking along +z. */
function streetcar(b: PlaceBuilder): void {
  const long = 14.2;
  const half = long / 2;
  /** Half its width at a height, and how far its nose reaches there. */
  const belt = [
    [0.42, 1.2, half - 0.25],
    [0.95, 1.29, half],
    [1.5, 1.29, half],
    [2.4, 1.22, half - 0.35],
    [2.85, 1.0, half - 0.8],
    [3.02, 0.55, half - 1.4],
  ] as const;
  const round = 8;
  const ring = ([y, w, l]: readonly [number, number, number]): Point[] => {
    const out: Point[] = [];
    for (const end of [1, -1])
      for (let i = 0; i <= round; i += 1) {
        const a = (i / round) * Math.PI - Math.PI / 2;
        out.push([end * Math.sin(a) * w, y, end * (l - 1.3 + Math.cos(a) * 1.3)]);
      }
    return out;
  };
  const paints = [0xe8702c, 0x2f7a5c, 0x2b3f4b, 0xf3e8cd, 0xf3e8cd] as const;
  for (let k = 0; k + 1 < belt.length; k += 1) {
    const [low, high] = [ring(belt[k] ?? belt[0]), ring(belt[k + 1] ?? belt[0])];
    low.forEach((p, i) => {
      const j = (i + 1) % low.length;
      b.quad(p, low[j] ?? p, high[j] ?? p, high[i] ?? p, { hex: paints[k] ?? 0xf3e8cd });
    });
  }
  const top = ring(belt[5]);
  for (let i = 0; i + 1 < top.length / 2; i += 1) {
    const [p, q]: readonly [Point, Point] = [top[i] ?? [0, 0, 0], top[i + 1] ?? [0, 0, 0]];
    b.triangle([0, 3.02, half - 2.7], p, q, { hex: 0xe5dabd });
    b.triangle([0, 3.02, 2.7 - half], [-p[0], p[1], -p[2]], [-q[0], q[1], -q[2]], {
      hex: 0xe5dabd,
    });
  }
  b.quad(
    [-0.55, 3.02, half - 2.7],
    [0.55, 3.02, half - 2.7],
    [0.55, 3.02, 2.7 - half],
    [-0.55, 3.02, 2.7 - half],
    { hex: 0xe5dabd },
  );
  // The posts between its windows, its doors, and the lamp in front.
  for (const s of [-1, 1]) {
    for (let z = -5.2; z <= 5.3; z += 1.05)
      b.box(s * 1.27, 1.5, z, 0.07, 0.9, 0.16, { hex: 0xf3e8cd });
    b.at(s * 1.3, 0, 0, (s * Math.PI) / 2, () => {
      for (const z of [-4.6, 0.4]) b.panel(z, 0.45, 0.02, 1.35, 1.95, { hex: 0x3a5563 });
    });
  }
  b.shining(() => {
    ball(b, 0, 1.28, half + 0.02, [0.19, 0.19, 0.08], { hex: 0xfff6cf }, 8, 4);
    b.panel(0, 2.42, half - 0.32, 1, 0.28, { hex: 0xfff0b8 });
  });
  for (const z of [-4.3, 4.3]) {
    b.box(0, 0.08, z, 2.2, 0.5, 2.4, DARK);
  }
  strut(b, [0, 3.05, -1.4], [0, 5.6, -6.4], 0.06, IRON);
}

/** Grey boards, a high arch, a gable over it and a lamp on both sides. */
function ferryArch(b: PlaceBuilder): void {
  const boards: Paint = { uv: ART.clap, hex: 0xaab3b2 };
  const deep = 3.2;
  for (const [z, yaw] of [
    [deep / 2, 0],
    [-deep / 2, Math.PI],
  ] as const) {
    b.at(0, 0, z, yaw, () => {
      archedWall(
        b,
        {
          wall: 9,
          top: 9.2,
          wide: 5.4,
          spring: 4.4,
          rise: 2.7,
          deep: yaw === 0 ? deep : 0,
          steps: 10,
        },
        { hex: 0xaab3b2 },
        { hex: 0x8c9594 },
        { paint: WHITE, wide: 0.32, out: 0.14 },
      );
      for (const s of [-1, 1]) {
        b.at(s * 6.6, 0, -0.4, 0, () => {
          clad(b, 4.2, 0, 7, boards);
          b.panel(0, 3.6, 0.04, 1.3, 1.9, { uv: ART.sash });
          b.box(0, 7, -0.6, 4.7, 0.3, 1.9, WHITE);
        });
        b.box(s * 4.5, 0, 0.05, 0.36, 9.2, 0.24, WHITE);
        b.shining(() => {
          b.tin(s * 3.6, 4.2, 0.34, 0.16, 0.24, 0.5, WARM, { sides: 6 });
        });
      }
      b.box(0, 9.2, -0.7, 9.8, 0.35, 2.1, WHITE);
      b.triangle([-4.7, 9.55, 0.1], [4.7, 9.55, 0.1], [0, 12.2, 0.1], { hex: 0xaab3b2 });
    });
  }
  b.quad([4.9, 9.5, 2], [4.9, 9.5, -2], [0, 12.3, -2], [0, 12.3, 2], { hex: 0x6b7476 });
  b.quad([-4.9, 9.5, -2], [-4.9, 9.5, 2], [0, 12.3, 2], [0, 12.3, -2], { hex: 0x6b7476 });
  for (const s of [-1, 1])
    b.at(s * 8.7, 0, 0, (s * Math.PI) / 2, () => {
      clad(b, 2.4, 0, 7, boards);
    });
  strut(b, [0, 12.2, 0], [0, 17, 0], 0.12, WHITE);
}

export const ARCH_FLAG = Object.freeze({ x: ARCH.x, y: SHORE_Y + 16.9, z: ARCH.z });

const STREET_LAMPS: readonly Spot2[] = Object.freeze([
  [287.4, -3346],
  [287.4, -3312],
  [287.4, -3274.5],
  [309, -3286],
  [318, -3282.6],
  [350, -3284],
  [388, -3291],
  [430, -3299],
  [474, -3313],
  [536, -3341],
  [560, -3340],
  [612, -3313],
  [654, -3306],
  [694, -3298],
  [734, -3290],
] as const);
const TUBS: readonly (readonly [number, number, number])[] = Object.freeze([
  [299.6, -3281, 0xe8553d],
  [306.4, -3281, 0xf2b134],
  [344, -3283.4, 0xf4a6bf],
  [488, -3313, 0xe8553d],
  [524, -3313, 0xf2b134],
] as const);

export const POTS: readonly Pot[] = Object.freeze(
  STANDS.at.flatMap((z) =>
    // Turned to look east, what is on the left of a counter is north of its middle.
    POTS_X.map((along) => ({ x: STANDS.x + 0.28, y: SHORE_Y + 1.55, z: z - along })),
  ),
);

/** Puts the street up. `b` stands at sea level at `at`, unturned. */
export function* raiseStreet(b: PlaceBuilder, at: Origin, night: boolean): Building<void> {
  const put = (x: number, z: number, yaw: number, build: () => void): void => {
    b.at(x - at.x, SHORE_Y - at.y, z - at.z, yaw, build);
  };
  for (const [i, one] of RESTAURANTS.entries()) {
    const [x0, z0, x1, z1] = one;
    put(0, 0, 0, () => {
      raiseHouse(
        b,
        {
          at: [x0, z0, x1, z1],
          high: i === 0 ? 7.6 : 8.8,
          walls: i === 0 ? 0xefe7d3 : 0xf4f0e6,
          roof: 0xb4513a,
          shops: [],
          dines: i === 0 ? 0x2f5f94 : 0xd23b2e,
        },
        i + 3,
        night,
        () => 'crab',
      );
    });
    put(x1, (z0 + z1) / 2, Math.PI / 2, () => {
      b.box(0, 3.3, 0.1, z1 - z0, 0.9, 0.2, { hex: i === 0 ? 0x23394a : RED });
      // Lit from over it, and what there is to eat on the roof.
      for (const x of [-9.4, -4.7, 4.7, 9.4]) lantern(b, x, 3.4);
      roundBoard(b, i === 0 ? 7.6 : 8.8, i === 0 ? ART.fishRound : ART.crabRound);
    });
    // What it is called stands on the end towards Jefferson, clear of the boards of the stands.
    put((x0 + x1) / 2, z1, 0, () => {
      b.box(0, 3.3, 0.1, x1 - x0, 0.9, 0.2, { hex: i === 0 ? 0x23394a : RED });
      b.shining(() => {
        b.panel(0, 3.36, 0.22, 6.2, 0.78, { uv: i === 0 ? ART.fishLong : ART.crabLong });
      });
    });
    yield;
  }
  // Warm paving before the stands and round the great wheel.
  b.at(-at.x, SHORE_Y - at.y, -at.z, 0, () => {
    for (const [px0, pz0, px1, pz1] of APRONS) {
      b.quad([px0, 0.024, pz1], [px1, 0.024, pz1], [px1, 0.024, pz0], [px0, 0.024, pz0], {
        hex: 0xb7a48e,
      });
      joints(b, [px0, pz0, px1, pz1], 3.9, 3.9);
    }
  });
  for (const [i, z] of STANDS.at.entries()) {
    put(STANDS.x, z, Math.PI / 2, () => {
      stand(b, i);
    });
    if (i % 2 === 1) yield;
  }
  put(WHEEL.x, WHEEL.z, 0.35, () => {
    shipsWheel(b);
  });
  yield;
  put(STREETCAR.x, STREETCAR.z, STREETCAR.yawRad, () => {
    streetcar(b);
  });
  put(STOP.x, STOP.z, 0.16, () => {
    b.box(-3.4, 0, 0.6, 0.1, 3.1, 0.1, IRON);
    b.shining(() => {
      b.panel(-3.4, 1.75, 0.66, 0.66, 1.32, { uv: ART.stop });
    });
    b.at(-3.4, 0, 0.54, Math.PI, () => {
      b.panel(0, 1.75, 0, 0.66, 1.32, { uv: ART.stop });
    });
    for (const x of [-2.4, 2.4]) for (const z of [-0.7, 0.7]) b.box(x, 0, z, 0.1, 2.5, 0.1, IRON);
    b.box(0, 2.5, 0.1, 5.4, 0.12, 2, { hex: 0x2f7a5c });
    b.panel(0, 0.5, -0.7, 4.7, 1.8, { hex: 0x9db9c2 });
    b.at(0, 0, -0.72, Math.PI, () => {
      b.panel(0, 0.5, 0, 4.7, 1.8, { hex: 0x9db9c2 });
    });
    bench(b, 0, -0.2, 0);
  });
  yield;
  for (const ring of [PIER_41, PIER_43]) {
    const local = ring.map(([x, z]): Spot2 => [x - at.x, z - at.z]);
    yield* lay(b, local, 8, { uv: ART.planks }, () => SHORE_Y - at.y + 0.02);
    b.at(0, SHORE_Y - at.y, 0, 0, () => {
      underneath(b, local, 0, local.length - 1, WATER_Y - SHORE_Y);
    });
    yield;
  }
  for (const [from, to] of QUAY_RAILS)
    railing(b, [from[0] - at.x, from[1] - at.z], [to[0] - at.x, to[1] - at.z], SHORE_Y - at.y);
  yield;
  put(ARCH.x, ARCH.z, 0, () => {
    ferryArch(b);
  });
  yield;
  b.at(-at.x, SHORE_Y - at.y, -at.z, 0, () => {
    for (const [x, z] of STREET_LAMPS) lampPost(b, x, z);
    for (const [x, z, hex] of TUBS) planter(b, x, z, hex);
    // The house of whoever rents out boats on the narrow pier.
    const hut = [627, -3417, 636, -3408] as const;
    b.at((hut[0] + hut[2]) / 2, 0, (hut[1] + hut[3]) / 2, 0, () => {
      for (const [x, z, yaw] of [
        [0, 4.5, 0],
        [0, -4.5, Math.PI],
        [4.5, 0, Math.PI / 2],
        [-4.5, 0, -Math.PI / 2],
      ] as const)
        b.at(x, 0, z, yaw, () => {
          clad(b, 9, 0, 3.4, { uv: ART.clap, hex: 0xcfd6d4 });
          b.panel(0, 0.9, 0.04, 3.4, 1.5, { uv: ART.sashLit });
        });
      hipRoof(b, [-4.5, -4.5, 4.5, 4.5], 3.4, { uv: ART.shingle, hex: 0x5f6f78 });
    });
  });
}

/** Rails along the water, where nobody is to walk off by mistake. */
const QUAY_RAILS: readonly (readonly [Spot2, Spot2])[] = Object.freeze([
  [
    [256.4, -3269.4],
    [256.2, -3263],
  ],
  [
    [261.4, -3310.4],
    [256.8, -3272.6],
  ],
  [
    [262.4, -3338],
    [261.8, -3313.6],
  ],
  [
    [553.6, -3522.4],
    [633.8, -3392],
  ],
  [
    [566, -3531],
    [651.2, -3403.4],
  ],
  [
    [553.6, -3522.4],
    [566, -3531],
  ],
  [
    [496.6, -3376],
    [514.2, -3397],
  ],
  [
    [514.2, -3397],
    [535.6, -3386.4],
  ],
  [
    [535.6, -3386.4],
    [584.2, -3359.6],
  ],
  [
    [584.2, -3359.6],
    [582.4, -3348.6],
  ],
  [
    [497, -3375],
    [503.4, -3351.4],
  ],
  [
    [649.6, -3402],
    [647.4, -3385.6],
  ],
  [
    [647.4, -3385.6],
    [665, -3385],
  ],
  [
    [665, -3385],
    [667, -3378],
  ],
  [
    [667, -3378],
    [661.2, -3374.4],
  ],
  [
    [661.2, -3374.4],
    [663.6, -3365],
  ],
  [
    [663.6, -3365],
    [680.4, -3342.6],
  ],
  [
    [680.4, -3342.6],
    [757, -3327.6],
  ],
  [
    [336, -3371.4],
    [355, -3370],
  ],
  [
    [355, -3370],
    [385, -3383.2],
  ],
  [
    [385, -3383.2],
    [415, -3381],
  ],
  [
    [415, -3381],
    [446, -3353],
  ],
  [
    [446, -3353],
    [498, -3353],
  ],
] as const);

export function streetSolids(): readonly Blocker[] {
  const here: Origin = { x: 0, y: SHORE_Y, z: 0 };
  const laid = layOut(here, 0);
  const car = layOut({ x: STREETCAR.x, y: SHORE_Y, z: STREETCAR.z }, STREETCAR.yawRad);
  return [
    ...RESTAURANTS.map(([x0, z0, x1, z1]) => laid.solid(x0, z0, x1, z1, 8)),
    ...STANDS.at.map((z) => solid(here, STANDS.x + 0.3, z, 1.1, STANDS.wide, 1.15)),
    ...STANDS.at.flatMap((z) =>
      [-1, 1].map((s) => solid(here, STANDS.x + 1.2, z + s * FRONT, 0.16, 0.16, 2.6)),
    ),
    solid(here, WHEEL.x, WHEEL.z, 3.3, 1.4, 7),
    car.solid(-1.35, -7.1, 1.35, 7.1, 3.1),
    solid(here, STOP.x, STOP.z - 0.6, 5, 0.3, 2.6),
    solid(here, ARCH.x - 5.75, ARCH.z, 6.1, 3.2, 9),
    solid(here, ARCH.x + 5.75, ARCH.z, 6.1, 3.2, 9),
    solid(here, 631.5, -3412.5, 9.2, 9.2, 4),
    solid(here, BIG_WHEEL.x, BIG_WHEEL.z, 13, 5.2, 1),
    ...[-1, 1].flatMap((s) => [
      solid(here, BIG_WHEEL.x + s * 11, BIG_WHEEL.z, 0.2, 12, 1.1),
      solid(here, BIG_WHEEL.x + s * 6.3, BIG_WHEEL.z + 6, 9.4, 0.2, 1.1),
    ]),
    solid(here, BIG_WHEEL.x, BIG_WHEEL.z - 6, 22, 0.2, 1.1),
    solid(here, BIG_WHEEL.x + 3.4, BIG_WHEEL.z + 7.4, 1.7, 1.5, 2.8),
    ...STREET_LAMPS.map(([x, z]) => solid(here, x, z, 0.36, 0.36, 4)),
    ...TUBS.map(([x, z]) => solid(here, x, z, 1, 1, 0.75)),
    ...QUAY_RAILS.map(([[x0, z0], [x1, z1]]) => laid.fence(x0, z0, x1, z1, 1.12, 0.24)),
  ];
}

/** Whoever sells, stands there, or waits for the streetcar, in metres of the city. */
export const STREET_ROLES: readonly Role[] = Object.freeze([
  ...STANDS.at.map((z, i): Role => ({
    doing: 'serve',
    path: [[STANDS.x - 0.95, z + (i % 2 === 0 ? 1.1 : -0.7)]],
    yaw: Math.PI / 2,
  })),
  ...[-3338.6, -3328, -3301.4, -3288.6, -3284.2].map((z, i): Role => ({
    doing: 'watch',
    path: [[STANDS.x + 2.3 + (i % 2) * 0.4, z]],
    yaw: -Math.PI / 2,
  })),
  { doing: 'watch', path: [[334.6, -3280.6]], yaw: 0.3 },
  { doing: 'watch', path: [[338.2, -3280.2]], yaw: -0.5 },
  { doing: 'rail', path: [[303.4, -3275]], yaw: Math.PI },
  { doing: 'watch', path: [[301.6, -3278.6]], yaw: 0 },
  { doing: 'watch', path: [[302.6, -3278.4]], yaw: 0 },
  {
    doing: 'stroll',
    path: [
      [288.4, -3346],
      [288.6, -3318],
      [289, -3276],
    ],
    yaw: 0,
  },
  {
    doing: 'stroll',
    path: [
      [289.6, -3276],
      [289, -3310],
      [289.2, -3345],
    ],
    yaw: 0,
  },
  {
    doing: 'stroll',
    path: [
      [312, -3283.8],
      [346, -3287],
      [392, -3293.6],
      [436, -3301],
    ],
    yaw: 0,
  },
  {
    doing: 'stroll',
    path: [
      [470, -3309.6],
      [440, -3302.4],
      [398, -3295],
      [352, -3288.4],
    ],
    yaw: 0,
  },
  {
    doing: 'stroll',
    path: [
      [480, -3311.4],
      [530, -3337],
      [560, -3337.6],
      [610, -3316],
    ],
    yaw: 0,
  },
  { doing: 'watch', path: [[504, -3313.4]], yaw: Math.PI },
  { doing: 'watch', path: [[506.4, -3313]], yaw: Math.PI, isChild: true },
  { doing: 'watch', path: [[508.2, -3313.6]], yaw: Math.PI },
]);

/** Food over the counter: into the bag, and out of it whenever it is wanted. */
export function createStalls(host: WorldHost): (now: Readonly<Step>) => Spot | null {
  const sell = (what: string, dollars: number): Spot => ({
    prompt: `to buy ${what}, $${String(dollars)}`,
    run: () => {
      if (host.inventory.full || !host.wallet.spend(dollars)) {
        host.mixer.cue('refused');
        return;
      }
      host.inventory.add('food');
      host.mixer.cue('till');
      host.mixer.cue('bagged', { delayS: 0.5 });
    },
  });
  const crab = sell('a crab', CRAB_DOLLARS);
  const chowder = sell('chowder in a loaf', CHOWDER_DOLLARS);
  return (now) => {
    const out = now.x - STANDS.x;
    if (out < 0.7 || out > 2.7) return null;
    for (const z of STANDS.at) {
      const along = z - now.z;
      if (Math.abs(along) < STANDS.wide / 2) return along < 0.2 ? crab : chowder;
    }
    return null;
  };
}
