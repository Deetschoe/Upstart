/**
 * What stands in Alamo Square, built: lamps, steps between low walls, the playground, the tennis
 * court, tables, flowers and a garden of old shoes. Where it all is says `park-plan.ts`.
 *
 * It goes into the one mesh the houses are in, so none of it is a draw call of its own.
 */

import type { BufferGeometry } from 'three';

import { type Flat, Kit, type Paint, paint, type Spot } from './kit.js';
import type { HeightAt } from './park-ground.js';
import {
  beside,
  COURT,
  CURB,
  fencePosts,
  FLIGHTS,
  DOGS,
  FLOWER_BEDS,
  GROUPS,
  LAMPS,
  PICNIC,
  type Place,
  PLAYGROUND,
  SHOES,
  SIGNS,
} from './park-plan.js';
import { stepsOf } from './park-steps.js';
import { dog, picnic } from './picnic.js';
import { beam, board } from './timber.js';

export interface Piece {
  readonly x: number;
  readonly z: number;
  readonly nearM: number;
  /** Nearest first. Where two are one and the same, it is only stored once. */
  readonly copies: readonly BufferGeometry[];
}

const GREEN = 0x2c4a39;
const STONE = 0x8d8472;
const TIMBER = 0x8a6240;
const LEAST_M = 0.3;

export function buildPark(groundAt: HeightAt): readonly Piece[] {
  /** `draw` has the world's own x and z for `u` and `w`. */
  const piece = ([x, z]: Place, nearM: number, draw: (kit: Kit) => void): Piece => {
    const stand = { x: 0, z: 0, y: groundAt(x, z), headingRad: 0 };
    const fine = new Kit(stand);
    draw(fine);
    const plain = new Kit(stand, LEAST_M);
    draw(plain);
    const near = fine.geometry();
    const far = plain.triangles > 0 && plain.triangles < fine.triangles ? plain.geometry() : near;
    return { x, z, nearM, copies: [near, far, far] };
  };

  return [
    ...LAMPS.map((at) =>
      piece(at, 40, (kit) => {
        lamp(kit, at, groundAt);
      }),
    ),
    ...FLIGHTS.map((flight) =>
      piece(flight.from, 70, (kit) => {
        steps(kit, flight, groundAt);
      }),
    ),
    ...PICNIC.map(([x, z, turn]) =>
      piece([x, z], 45, (kit) => {
        table(kit, [x, z], turn, groundAt);
      }),
    ),
    ...FLOWER_BEDS.map(([x, z, long, turn], i) =>
      piece([x, z], 60, (kit) => {
        bed(kit, [x, z], turn, long, groundAt, i);
      }),
    ),
    ...SIGNS.map(([x, z, turn]) =>
      piece([x, z], 50, (kit) => {
        sign(kit, [x, z], turn, groundAt);
      }),
    ),
    ...GROUPS.map((group) =>
      piece([group.x, group.z], 38, (kit) => {
        picnic(kit, group, groundAt);
      }),
    ),
    ...DOGS.map(([x, z, turn], i) =>
      piece([x, z], 38, (kit) => {
        dog(kit, [x, z], turn, groundAt, i);
      }),
    ),
    piece([-1321, 289], 90, (kit) => {
      court(kit, groundAt);
    }),
    piece([PLAYGROUND.x, PLAYGROUND.z], 70, (kit) => {
      playground(kit, groundAt);
    }),
    piece([SHOES.x, SHOES.z], 45, (kit) => {
      shoes(kit, groundAt);
    }),
  ];
}

function lamp(kit: Kit, [x, z]: Place, groundAt: HeightAt): void {
  const y = groundAt(x, z);
  const green = paint('paint', GREEN);
  if (!kit.isFine) {
    beam(kit, [x, y - 0.1, z], [x, y + 3.1, z], 0.07, green);
    kit.box([x - 0.17, x + 0.17], [y + 3.1, y + 3.6], [z - 0.17, z + 0.17], LIT, 'nothing under');
    kit.wall([x + 0.17, z - 0.17], [x - 0.17, z - 0.17], y + 3.1, y + 3.6, LIT);
    return;
  }
  const post = [
    [0.2, y - 0.15],
    [0.2, y + 0.12],
    [0.13, y + 0.2],
    [0.12, y + 0.55],
    [0.06, y + 0.7],
    [0.05, y + 2.85],
    [0.1, y + 2.95],
    [0.13, y + 3.08],
  ] as const;
  kit.turned([x, z], post, 7, green);
  const glass = [
    [0.12, y + 3.08],
    [0.21, y + 3.28],
    [0.19, y + 3.5],
    [0.08, y + 3.64],
  ] as const;
  kit.turned([x, z], glass, 8, LIT);
  kit.turned(
    [x, z],
    [
      [0.1, y + 3.62],
      [0.03, y + 3.74],
      [0, y + 3.86],
    ],
    6,
    green,
  );
}
const LIT = paint('lamp', 0xffe3b4);

function steps(kit: Kit, flight: (typeof FLIGHTS)[number], groundAt: HeightAt): void {
  const { foot, turn, longM, halfM, levels } = stepsOf(flight, groundAt);
  const at = (u: number, w: number, y: number): Spot => {
    const [x, z] = beside(foot, turn, u, w);
    return [x, y, z];
  };
  const stone = paint('steps', 0xc2b9a8);
  // The front of each is darker than its top, or from above a flight is a ramp.
  const front = paint('steps', 0x837a6c);
  const sill = [-halfM, 0, halfM].map((u) => groundAt(...beside(foot, turn, u, 0)));
  let below = Math.min(...sill) - 0.3;
  levels.forEach((level, i) => {
    const [w0, w1] = [(-longM * i) / levels.length, (-longM * (i + 1)) / levels.length];
    kit.piece(
      [at(-halfM, w0, below), at(halfM, w0, below), at(halfM, w0, level), at(-halfM, w0, level)],
      front,
    );
    kit.piece(
      [at(-halfM, w0, level), at(halfM, w0, level), at(halfM, w1, level), at(-halfM, w1, level)],
      stone,
    );
    below = level;
  });
  for (const side of [-1, 1]) {
    const u = side * (halfM + CURB.thickM / 2);
    curb(kit, beside(foot, turn, u, 0.2), beside(foot, turn, u, -longM - 0.2), groundAt);
  }
}

/** A low wall of rubble that goes up and down with the ground. */
function curb(kit: Kit, a: Place, b: Place, groundAt: HeightAt): void {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const parts = Math.max(1, Math.round(long / 2.5));
  const [dx, dz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const half = CURB.thickM / 2;
  const wall = paint('stone', STONE);
  const cap = paint('paint', 0xa9a08e);
  const spot = (i: number, side: number, up: number): Spot => {
    const [x, z] = [a[0] + (dx * long * i) / parts, a[1] + (dz * long * i) / parts];
    return [x - dz * half * side, groundAt(x, z) + up, z + dx * half * side];
  };
  const [y0, y1] = [-0.35, CURB.highM];
  for (let i = 0; i < parts; i += 1) {
    kit.piece([spot(i, 1, y0), spot(i + 1, 1, y0), spot(i + 1, 1, y1), spot(i, 1, y1)], wall);
    kit.piece([spot(i + 1, -1, y0), spot(i, -1, y0), spot(i, -1, y1), spot(i + 1, -1, y1)], wall);
    kit.piece([spot(i, 1, y1), spot(i + 1, 1, y1), spot(i + 1, -1, y1), spot(i, -1, y1)], cap);
  }
  kit.piece([spot(0, -1, y0), spot(0, 1, y0), spot(0, 1, y1), spot(0, -1, y1)], wall);
  const end = parts;
  kit.piece([spot(end, 1, y0), spot(end, -1, y0), spot(end, -1, y1), spot(end, 1, y1)], wall);
}

function table(kit: Kit, at: Place, turn: number, groundAt: HeightAt): void {
  const y = groundAt(...at);
  const wood = paint('paint', TIMBER);
  board(kit, at, turn, [0.9, 0.38], [y + 0.7, y + 0.76], wood);
  for (const w of [-0.66, 0.66])
    board(kit, at, turn, [0.9, 0.14], [y + 0.42, y + 0.47], wood, [0, w]);
  for (const u of [-0.62, 0.62]) {
    for (const side of [-1, 1]) {
      const foot = beside(at, turn, u, side * 0.7);
      const top = beside(at, turn, u, side * 0.2);
      beam(kit, [foot[0], y - 0.1, foot[1]], [top[0], y + 0.7, top[1]], 0.04, wood);
    }
  }
}

const BLOOMS = [0xe0567a, 0xf0b429, 0xb883dc, 0xf2ede2, 0xe5703a] as const;

function bed(
  kit: Kit,
  at: Place,
  turn: number,
  long: number,
  groundAt: HeightAt,
  index: number,
): void {
  const high = Math.max(...[-1, 1].map((s) => groundAt(...beside(at, turn, (s * long) / 2, 0))));
  const low = Math.min(...[-1, 1].map((s) => groundAt(...beside(at, turn, (s * long) / 2, 0))));
  board(kit, at, turn, [long / 2, 0.8], [low - 0.5, high + 0.14], paint('stone', STONE));
  const parts = 3;
  const halfU = (long - 0.3) / parts / 2;
  for (let i = 0; i < parts; i += 1) {
    const bloom = paint('flowers', BLOOMS[(index * 2 + i) % BLOOMS.length] ?? BLOOMS[0]);
    const middle = ((i + 0.5) / parts - 0.5) * (long - 0.3);
    // A heap, broad at the foot.
    const ring = (u: number, w: number, y: number): readonly Spot[] =>
      [
        [-u, w],
        [u, w],
        [u, -w],
        [-u, -w],
      ].map(([du = 0, dw = 0]): Spot => {
        const [x, z] = beside(at, turn, middle + du, dw);
        return [x, y, z];
      });
    const foot = ring(halfU + 0.04, 0.72, high + 0.1);
    const top = ring(halfU * 0.6, 0.34, high + 0.34 + 0.1 * ((index + i) % 2));
    kit.piece(top, bloom);
    foot.forEach((a, k) => {
      const [b, c, d] = [foot[(k + 1) % 4] ?? a, top[(k + 1) % 4] ?? a, top[k] ?? a];
      kit.piece([a, b, c, d], bloom);
    });
  }
}

function court(kit: Kit, groundAt: HeightAt): void {
  const [a, b, c, d] = COURT;
  if (a === undefined || b === undefined || c === undefined || d === undefined) return;
  /** `s` along it and `t` across, both from nought to one. */
  const place = (s: number, t: number): Place => [
    (a[0] * (1 - s) + d[0] * s) * (1 - t) + (b[0] * (1 - s) + c[0] * s) * t,
    (a[1] * (1 - s) + d[1] * s) * (1 - t) + (b[1] * (1 - s) + c[1] * s) * t,
  ];
  const strip = ([s0, s1]: Flat, [t0, t1]: Flat, up: number, look: Paint): void => {
    const [along, across] = [Math.ceil((s1 - s0) * 10), Math.ceil((t1 - t0) * 5)];
    for (let i = 0; i < along; i += 1) {
      for (let j = 0; j < across; j += 1) {
        const [p0, p1] = [s0 + ((s1 - s0) * i) / along, s0 + ((s1 - s0) * (i + 1)) / along];
        const [q0, q1] = [t0 + ((t1 - t0) * j) / across, t0 + ((t1 - t0) * (j + 1)) / across];
        const spots = [place(p0, q0), place(p0, q1), place(p1, q1), place(p1, q0)];
        kit.piece(
          spots.map(([x, z]): Spot => [x, groundAt(x, z) + up, z]),
          look,
        );
      }
    }
  };
  strip([0, 1], [0, 1], 0.07, paint('slabs', 0x3f6b52));
  strip([0.12, 0.88], [0.16, 0.84], 0.1, paint('slabs', 0x35689a));
  if (kit.isFine) {
    const white = paint('slabs', 0xf4f1e8);
    for (const t of [0.16, 0.25, 0.75, 0.84])
      strip([0.12, 0.88], [t - 0.004, t + 0.004], 0.13, white);
    for (const s of [0.12, 0.3, 0.7, 0.88]) {
      const wide: Flat = s === 0.3 || s === 0.7 ? [0.25, 0.75] : [0.16, 0.84];
      strip([s - 0.0025, s + 0.0025], wide, 0.13, white);
    }
    strip([0.3, 0.7], [0.497, 0.503], 0.13, white);
  }
  const steel = paint('paint', 0x2b332f);
  const up = (p: Place, y: number): Spot => [p[0], groundAt(...p) + y, p[1]];
  const [n0, n1] = [place(0.5, 0.12), place(0.5, 0.88)];
  beam(kit, up(n0, -0.2), up(n0, 1.05), 0.05, steel);
  beam(kit, up(n1, -0.2), up(n1, 1.05), 0.05, steel);
  for (const back of [false, true]) {
    const [p, q] = back ? [n1, n0] : [n0, n1];
    kit.piece([up(p, 0.1), up(q, 0.1), up(q, 1), up(p, 1)], paint('rail', 0xe8e6de, 1));
  }
  // The high fence, open: posts and two rails, for the wire between them would not be seen.
  const round = [
    ...[0, 0.2, 0.4, 0.6, 0.8].map((s) => place(s, 0)),
    ...[0, 0.5].map((t) => place(1, t)),
    ...[1, 0.8, 0.6, 0.4, 0.2].map((s) => place(s, 1)),
    ...[1, 0.5].map((t) => place(0, t)),
  ];
  round.forEach((from, i) => {
    const to = round[(i + 1) % round.length] ?? from;
    beam(kit, up(from, -0.2), up(from, 2.9), 0.045, steel);
    // The gate is the stretch nearest to the path.
    if (i === round.length - 1) return;
    for (const y of [1.45, 2.86]) beam(kit, up(from, y), up(to, y), 0.03, steel);
  });
}

function playground(kit: Kit, groundAt: HeightAt): void {
  const { x, z, radiusM, tower, swings } = PLAYGROUND;
  const steel = paint('paint', GREEN);
  // Soft ground, blue with a sandy rim.
  const sides = 20;
  const rings = [0, 2.6, 5.2, radiusM - 0.9, radiusM] as const;
  const spot = (i: number, r: number): Spot => {
    const turn = (i * 2 * Math.PI) / sides;
    const [px, pz] = [x + Math.sin(turn) * r, z + Math.cos(turn) * r];
    return [px, groundAt(px, pz) + 0.07, pz];
  };
  for (let k = 1; k < rings.length; k += 1) {
    const [r0, r1] = [rings[k - 1] ?? 0, rings[k] ?? 0];
    const look = paint('slabs', k === rings.length - 1 ? 0xcbb489 : k === 2 ? 0x4b8fa8 : 0x3d7a96);
    for (let i = 0; i < sides; i += 1) {
      const outer = [spot(i, r1), spot(i + 1, r1)];
      kit.piece(r0 === 0 ? [...outer, spot(i, 0)] : [...outer, spot(i + 1, r0), spot(i, r0)], look);
    }
  }
  for (const [a, b] of fencePosts()) {
    const [ya, yb] = [groundAt(...a), groundAt(...b)];
    beam(kit, [a[0], ya - 0.1, a[1]], [a[0], ya + 0.98, a[1]], 0.035, steel);
    beam(kit, [b[0], yb - 0.1, b[1]], [b[0], yb + 0.98, b[1]], 0.035, steel);
    for (const up of [0.3, 0.92])
      beam(kit, [a[0], ya + up, a[1]], [b[0], yb + up, b[1]], 0.025, steel);
  }

  // The tower: a deck on four posts under a pointed roof, a slide down one side of it.
  const turn = 0.5;
  const base = Math.max(...[-1, 1].map((s) => groundAt(...beside(tower, turn, s * 0.9, 0))));
  const at = (u: number, y: number, w: number): Spot => {
    const [px, pz] = beside(tower, turn, u, w);
    return [px, base + y, pz];
  };
  const wood = paint('paint', 0xb5803f);
  const red = paint('paint', 0xc8432f);
  const yellow = paint('paint', 0xe9b13a);
  for (const u of [-0.9, 0.9]) {
    for (const w of [-0.9, 0.9]) beam(kit, at(u, -0.5, w), at(u, 2.95, w), 0.07, wood);
  }
  board(kit, tower, turn, [1, 1], [base + 1.25, base + 1.37], wood);
  kit.level(
    [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ].map(([u = 0, w = 0]) => beside(tower, turn, u, w)),
    base + 1.25,
    wood,
    true,
  );
  const eaves: readonly Flat[] = [
    [-1.25, 1.25],
    [1.25, 1.25],
    [1.25, -1.25],
    [-1.25, -1.25],
  ];
  eaves.forEach(([u, w], i) => {
    const [u1, w1] = eaves[(i + 1) % 4] ?? [u, w];
    kit.piece([at(u, 2.8, w), at(u1, 2.8, w1), at(0, 4.5, 0)], paint('shingles', 0x2f7f76));
    kit.piece([at(u1, 2.8, w1), at(u, 2.8, w), at(0, 2.95, 0)], wood);
  });
  for (const [u, w, u1, w1] of [
    [-0.9, -0.9, 0.9, -0.9],
    [0.9, -0.9, 0.9, 0.9],
    [-0.9, 0.9, -0.9, -0.9],
  ] as const) {
    for (const up of [1.75, 2.1]) beam(kit, at(u, up, w), at(u1, up, w1), 0.04, red);
  }
  const chute: readonly Flat[] = [
    [0.9, 1.4],
    [2.7, 0.42],
    [3.4, 0.34],
  ];
  chute.forEach(([w1, y1], i) => {
    const before = chute[i - 1];
    if (before === undefined) return;
    const [w0, y0] = before;
    kit.piece([at(-0.32, y1, w1), at(0.32, y1, w1), at(0.32, y0, w0), at(-0.32, y0, w0)], yellow);
    kit.piece(
      [
        at(0.32, y1 - 0.05, w1),
        at(-0.32, y1 - 0.05, w1),
        at(-0.32, y0 - 0.05, w0),
        at(0.32, y0 - 0.05, w0),
      ],
      yellow,
    );
    for (const u of [-0.34, 0.34])
      beam(kit, at(u, y0 + 0.08, w0), at(u, y1 + 0.08, w1), 0.035, red, 0.12);
  });
  beam(kit, at(0, -0.4, 3), at(0, 0.36, 3), 0.05, steel);
  // Rungs up the other side.
  for (const u of [-0.4, 0.4]) beam(kit, at(u, -0.3, -1.7), at(u, 1.4, -0.95), 0.035, steel);
  if (kit.isFine) {
    for (const s of [0.2, 0.4, 0.6, 0.8]) {
      const [y, w] = [1.4 * s, -1.7 + 0.75 * s + 0.12];
      beam(kit, at(-0.4, y, w), at(0.4, y, w), 0.03, yellow);
    }
  }

  // Two swings under one bar.
  const swing = (u: number, y: number, w: number): Spot => {
    const [px, pz] = beside(swings, -0.7, u, w);
    return [px, groundAt(...swings) + y, pz];
  };
  for (const u of [-1.9, 1.9]) {
    for (const w of [-0.75, 0.75]) beam(kit, swing(u, -0.4, w), swing(u, 2.3, 0), 0.05, red);
  }
  beam(kit, swing(-2, 2.3, 0), swing(2, 2.3, 0), 0.05, red);
  for (const u of [-0.85, 0.85]) {
    for (const s of [-0.22, 0.22])
      beam(kit, swing(u + s, 2.28, 0), swing(u + s, 0.5, 0.12), 0.012, steel);
    if (kit.isFine)
      beam(kit, swing(u - 0.24, 0.48, 0.12), swing(u + 0.24, 0.48, 0.12), 0.1, wood, 0.025);
  }
}

const LEATHER = [
  0xb23a48, 0x2f6690, 0xe0a526, 0x5b3a29, 0x6d4a8c, 0x2f7f5f, 0xd9d2c5, 0xe07a3f,
] as const;

function shoes(kit: Kit, groundAt: HeightAt): void {
  const { x, z, turn, longM, count } = SHOES;
  for (let i = 0; i < count; i += 1) {
    const row = i % 2;
    const at = beside([x, z], turn, ((i + 0.5) / count - 0.5) * longM, row * 0.9 - 0.45);
    const y = groundAt(...at);
    const points = turn + 0.9 * Math.sin(i * 2.4) + row * Math.PI;
    const leather = paint('paint', LEATHER[(i * 3) % LEATHER.length] ?? LEATHER[0]);
    const sole = paint('paint', 0x2a2522);
    const bloom = paint('flowers', BLOOMS[(i * 2) % BLOOMS.length] ?? BLOOMS[0]);
    // Twice the size of a shoe that is worn, or nobody would see what they are.
    const boot = i % 3 === 0 ? 0.46 : 0.26;
    board(kit, at, points, [0.13, 0.34], [y - 0.05, y + 0.06], sole);
    board(kit, at, points, [0.115, 0.17], [y + 0.06, y + 0.17], leather, [0, 0.14]);
    board(kit, at, points, [0.115, 0.14], [y + 0.06, y + boot], leather, [0, -0.17]);
    board(kit, at, points, [0.17, 0.18], [y + boot, y + boot + 0.24], bloom, [0, -0.17]);
  }
  const ends = [-1, 1].map((s) => beside([x, z], turn, (s * (longM + 1)) / 2, 1.1));
  const [a, b] = ends;
  if (a === undefined || b === undefined) return;
  const parts = 8;
  for (let i = 0; i < parts; i += 1) {
    const p = [a[0] + ((b[0] - a[0]) * i) / parts, a[1] + ((b[1] - a[1]) * i) / parts] as Place;
    const q = [
      a[0] + ((b[0] - a[0]) * (i + 1)) / parts,
      a[1] + ((b[1] - a[1]) * (i + 1)) / parts,
    ] as Place;
    beam(
      kit,
      [p[0], groundAt(...p) + 0.06, p[1]],
      [q[0], groundAt(...q) + 0.06, q[1]],
      0.09,
      paint('stone', STONE),
    );
  }
}

/** Letters in strokes, on a grid two wide and four high: only those the board needs. */
const STROKES: Readonly<Record<string, readonly (readonly [number, number, number, number])[]>> =
  Object.freeze({
    A: [
      [0, 0, 1, 4],
      [1, 4, 2, 0],
      [0.4, 1.4, 1.6, 1.4],
    ],
    L: [
      [0, 4, 0, 0],
      [0, 0, 2, 0],
    ],
    M: [
      [0, 0, 0, 4],
      [0, 4, 1, 1.8],
      [1, 1.8, 2, 4],
      [2, 4, 2, 0],
    ],
    O: [
      [0, 0, 0, 4],
      [0, 4, 2, 4],
      [2, 4, 2, 0],
      [2, 0, 0, 0],
    ],
    S: [
      [2, 4, 0, 4],
      [0, 4, 0, 2],
      [0, 2, 2, 2],
      [2, 2, 2, 0],
      [2, 0, 0, 0],
    ],
    Q: [
      [0, 0, 0, 4],
      [0, 4, 2, 4],
      [2, 4, 2, 0],
      [2, 0, 0, 0],
      [1.2, 1, 2.3, -0.4],
    ],
    U: [
      [0, 4, 0, 0],
      [0, 0, 2, 0],
      [2, 0, 2, 4],
    ],
    R: [
      [0, 0, 0, 4],
      [0, 4, 2, 4],
      [2, 4, 2, 2],
      [2, 2, 0, 2],
      [0.8, 2, 2, 0],
    ],
    E: [
      [2, 4, 0, 4],
      [0, 4, 0, 0],
      [0, 2, 1.6, 2],
      [0, 0, 2, 0],
    ],
  });

function sign(kit: Kit, at: Place, turn: number, groundAt: HeightAt): void {
  const y = groundAt(...at);
  const green = paint('paint', GREEN);
  const spot = (u: number, up: number, w: number): Spot => {
    const [x, z] = beside(at, turn, u, w);
    return [x, y + up, z];
  };
  beam(kit, spot(0, -0.3, 0), spot(0, 2.75, 0), 0.09, green);
  beam(kit, spot(-0.1, 2.5, 0), spot(1.75, 2.5, 0), 0.05, green);
  for (const u of [0.4, 1.5]) beam(kit, spot(u, 2.5, 0), spot(u, 2.25, 0), 0.02, green);
  const [u0, u1, y0, y1] = [0.2, 1.7, 1.5, 2.26];
  const cream = paint('paint', 0xf3ead2);
  for (const side of [1, -1]) {
    const w = 0.035 * side;
    // From either side the first letter is at the left.
    const face = (u: number): number => (side === 1 ? u : u0 + u1 - u);
    const flat = (a: Flat, b: Flat, c: Flat, d: Flat, out: number, look: Paint): void => {
      kit.piece(
        [a, b, c, d].map(([u, up]) => spot(face(u), up, w + out * side)),
        look,
      );
    };
    flat([u0, y0], [u1, y0], [u1, y1], [u0, y1], 0, paint('paint', 0x1f5a3c));
    if (!kit.isFine) continue;
    ['ALAMO', 'SQUARE'].forEach((word, line) => {
      const cell = 0.062;
      const pitch = 3.1 * cell;
      const left = (u0 + u1) / 2 - (word.length * pitch - 1.1 * cell) / 2;
      const foot = line === 0 ? 1.94 : 1.6;
      [...word].forEach((letter, i) => {
        for (const [ax, ay, bx, by] of STROKES[letter] ?? []) {
          const [pu, pv] = [left + i * pitch + ax * cell, foot + ay * cell];
          const [qu, qv] = [left + i * pitch + bx * cell, foot + by * cell];
          const long = Math.hypot(qu - pu, qv - pv);
          const [eu, ev] = [((qu - pu) / long) * 0.016, ((qv - pv) / long) * 0.016];
          flat(
            [pu - eu + ev, pv - ev - eu],
            [qu + eu + ev, qv + ev - eu],
            [qu + eu - ev, qv + ev + eu],
            [pu - eu - ev, pv - ev + eu],
            0.012,
            cream,
          );
        }
      });
    });
  }
}
