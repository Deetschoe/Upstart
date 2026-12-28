/** The grass, the fence with its hoardings, the scoreboard, the lamps, and two very large things. */

import type { Paint, PlaceBuilder, Point } from '../../places/place-builder.js';
import type { Uv } from '../scene.js';
import { ball, strut } from '../shapes.js';
import { BALL_ART, digitUv, DIGITS_AT, HOARDING_LONG, HOARDINGS } from './ball-art.js';
import {
  BASE_M,
  concreteAt,
  DIRT_M,
  DIRT_Y,
  FIELD_Y,
  INFIELD_Y,
  inStand,
  MOUND,
  onDiamond,
  OPEN,
  postAt,
  STAND_COUNT,
  isInBowl,
  type Flat,
} from './ball-plan.js';

const MOWN: readonly Paint[] = [{ hex: 0x5f9340 }, { hex: 0x73a94c }];
const EARTH: Paint = Object.freeze({ hex: 0xb07a52 });
const TRACK: Paint = Object.freeze({ hex: 0xa06c48 });
const CHALK: Paint = Object.freeze({ hex: 0xf4f1e8 });
const FENCE: Paint = Object.freeze({ hex: 0x1d4a38 });
const YELLOW: Paint = Object.freeze({ hex: 0xf0c33a });
const LEATHER: Paint = Object.freeze({ hex: 0xb4773f });
const PALM: Paint = Object.freeze({ hex: 0xcf9558 });
const LACE: Paint = Object.freeze({ hex: 0x6a3f1e });
const STEEL: Paint = Object.freeze({ hex: 0x4b5557 });
/** Squares the mower leaves. */
const MOWN_M = 6.4;
const HIGH_FENCE_M = 7.2;
const LOW_FENCE_M = 3;
/** Behind right field the wall is brick with arches, and high. */
const HIGH_FENCE = Object.freeze({ from: 18, to: 22 });

const up = ([x, z]: Flat, y: number): Point => [x, y, z];

/** Flat on the ground, its corners counted against the clock from above. */
const patch = (b: PlaceBuilder, corners: readonly Flat[], y: number, paint: Paint): void => {
  const [mx, mz] = corners.reduce(
    ([x, z], [cx, cz]) => [x + cx / corners.length, z + cz / corners.length] as const,
    [0, 0] as readonly [number, number],
  );
  corners.forEach((corner, i) => {
    b.triangle(
      [mx, y, mz],
      up(corner, y),
      up(corners[(i + 1) % corners.length] ?? corner, y),
      paint,
    );
  });
};

export function* mowField(b: PlaceBuilder): Generator<void, void, void> {
  for (let i = -8; i < 24; i += 1) {
    for (let j = -8; j < 24; j += 1) {
      const corners = [
        onDiamond(i * MOWN_M, j * MOWN_M),
        onDiamond((i + 1) * MOWN_M, j * MOWN_M),
        onDiamond((i + 1) * MOWN_M, (j + 1) * MOWN_M),
        onDiamond(i * MOWN_M, (j + 1) * MOWN_M),
      ] as const;
      // What runs on under the seats is not seen there.
      const inside = corners.filter(([x, z]) => isInBowl(x, z)).length;
      if (inside === 0) continue;
      const paint = MOWN[(i + j) & 1] ?? CHALK;
      // At the rail in smaller pieces: a stand can be narrower there than one of these is wide.
      const parts = inside === 4 ? 1 : 6;
      for (let part = 0; part < parts * parts; part += 1) {
        const [u, v] = [part % parts, Math.floor(part / parts)];
        const on = (du: number, dv: number): Flat =>
          onDiamond((i + (u + du) / parts) * MOWN_M, (j + (v + dv) / parts) * MOWN_M);
        if (parts > 1 && !isInBowl(...on(0.5, 0.5))) continue;
        const [a, c, d, e] = [on(0, 0), on(1, 0), on(1, 1), on(0, 1)];
        b.quad(up(a, FIELD_Y), up(c, FIELD_Y), up(d, FIELD_Y), up(e, FIELD_Y), paint);
      }
    }
    if (i % 6 === 0) yield;
  }
  for (let stand = 0; stand < STAND_COUNT; stand += 1) {
    const [p, q] = [inStand(stand, 0, 1), inStand(stand, 1, 1)];
    const inner = ([x, z]: Flat): Flat => [15 + (x - 15) * 0.93, 5 + (z - 5) * 0.93];
    b.quad(up(p, 0.86), up(q, 0.86), up(inner(q), 0.86), up(inner(p), 0.86), TRACK);
  }
  const arc = Array.from({ length: 19 }, (_, i): Flat => {
    const turn = Math.PI / 4 + (i / 18 - 0.5) * 1.34;
    return onDiamond(Math.cos(turn) * DIRT_M, Math.sin(turn) * DIRT_M);
  });
  patch(b, [onDiamond(-3, -3), onDiamond(30, -3), ...arc, onDiamond(-3, 30)], DIRT_Y, EARTH);
  for (let i = 0; i < 4; i += 1) {
    for (let j = 0; j < 4; j += 1) {
      const at = (k: number): number => 3 + k * 5.5;
      const paint = MOWN[(i + j) & 1] ?? CHALK;
      const corner = (k: number, l: number): Point => up(onDiamond(at(k), at(l)), INFIELD_Y);
      b.quad(corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1), paint);
    }
  }
  b.tin(MOUND[0], INFIELD_Y - 0.05, MOUND[1], 2.8, 0.8, 0.24, EARTH, { sides: 16 });
  b.at(MOUND[0], DIRT_Y + 0.25, MOUND[1], 0, () => {
    b.box(0, 0, 0, 0.62, 0.03, 0.16, CHALK);
  });
  yield;
  // Chalk: the two lines out to the poles, the boxes to bat from, and home.
  const line = (from: Flat, to: Flat, wide: number): void => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [sx, sz] = [
      (-(to[1] - from[1]) / long) * wide * 0.5,
      ((to[0] - from[0]) / long) * wide * 0.5,
    ];
    b.quad(
      [from[0] + sx, 0.975, from[1] + sz],
      [to[0] + sx, 0.975, to[1] + sz],
      [to[0] - sx, 0.975, to[1] - sz],
      [from[0] - sx, 0.975, from[1] - sz],
      CHALK,
    );
  };
  line(onDiamond(1.4, 0), onDiamond(94, 0), 0.16);
  line(onDiamond(0, 1.4), onDiamond(0, 97), 0.16);
  const half = Math.SQRT1_2;
  for (const side of [-1, 1]) {
    const box = (out: number, along: number): Flat =>
      onDiamond((out * side + along) * half, (-out * side + along) * half);
    const corners = [box(0.4, -0.95), box(1.6, -0.95), box(1.6, 0.95), box(0.4, 0.95)] as const;
    corners.forEach((corner, i) => {
      line(corner, corners[(i + 1) % 4] ?? corner, 0.09);
    });
  }
  const home = onDiamond(0, 0);
  b.at(home[0], DIRT_Y, home[1], 0, () => {
    b.tin(0, 0, 0, 0.3, 0.3, 0.1, CHALK, { sides: 5 });
  });
  for (const [first, third] of [
    [BASE_M, 0],
    [BASE_M, BASE_M],
    [0, BASE_M],
  ] as const) {
    const [x, z] = onDiamond(first, third);
    b.at(x, DIRT_Y, z, Math.PI / 4 + 0.72, () => {
      b.box(0, 0, 0, 0.46, 0.14, 0.46, CHALK);
    });
  }
  for (const at of [onDiamond(95.5, 0), onDiamond(0, 98.5)]) {
    strut(b, up(at, FIELD_Y), up(at, 17), 0.32, YELLOW);
  }
}

/** Round the outfield. `closed` stands only: the rest has a rail. */
export function putUpFence(b: PlaceBuilder): void {
  let next = 0;
  for (let stand = 0; stand < STAND_COUNT; stand += 1) {
    if (stand >= OPEN.from && stand < OPEN.to) continue;
    const isHigh = stand >= HIGH_FENCE.from && stand < HIGH_FENCE.to;
    const top = FIELD_Y + (isHigh ? HIGH_FENCE_M : LOW_FENCE_M);
    const [p, q] = [inStand(stand, 0, 1), inStand(stand, 1, 1)];
    const [r, s] = [inStand(stand, 0, 0.985), inStand(stand, 1, 0.985)];
    // Seen from the field the next post is on the left.
    const at = (t: number, y: number): Point => [
      q[0] + (p[0] - q[0]) * t,
      y,
      q[1] + (p[1] - q[1]) * t,
    ];
    const long = Math.hypot(p[0] - q[0], p[1] - q[1]);
    b.quad(up(r, 0), up(s, 0), up(s, top), up(r, top), FENCE);
    b.quad(up(q, top), up(p, top), up(r, top), up(s, top), YELLOW);
    const foot = isHigh ? top - 3 : FIELD_Y;
    if (isHigh) {
      const bays = Math.max(1, Math.round(long / 4.4));
      for (let i = 0; i < bays; i += 1) {
        const [t0, t1] = [i / bays, (i + 1) / bays];
        b.quad(at(t0, FIELD_Y - 0.2), at(t1, FIELD_Y - 0.2), at(t1, foot), at(t0, foot), {
          uv: BALL_ART.brick,
        });
      }
    }
    const boards = Math.max(1, Math.round(long / (LOW_FENCE_M * HOARDING_LONG)));
    for (let i = 0; i < boards; i += 1) {
      const [t0, t1] = [i / boards, (i + 1) / boards];
      const uv = HOARDINGS[next % HOARDINGS.length];
      next += 1;
      if (uv !== undefined) b.quad(at(t0, foot), at(t1, foot), at(t1, top), at(t0, top), { uv });
    }
  }
}

/** The face of the building's own scoreboard, from its left as it is read, a hand before it. */
const BOARD = Object.freeze({ from: [62.75, -69.75], to: [87.75, -44.75], low: 12.1, high: 26.9 });
const onBoard = (t: number, y: number, off = 0): Point => [
  (BOARD.from[0] ?? 0) + ((BOARD.to[0] ?? 0) - (BOARD.from[0] ?? 0)) * t - off,
  y,
  (BOARD.from[1] ?? 0) + ((BOARD.to[1] ?? 0) - (BOARD.from[1] ?? 0)) * t + off,
];

export function lightBoards(b: PlaceBuilder, night: boolean): void {
  const { low, high } = BOARD;
  b.quad(onBoard(0, low), onBoard(1, low), onBoard(1, high), onBoard(0, high), {
    uv: BALL_ART.board,
    glow: night ? 1.5 : 1.15,
  });
  for (const post of [6, 8, 10, 13, 15, 17]) {
    const { out } = postAt(post);
    const [x, z] = [out[0] * 0.96, out[1] * 0.96];
    const yaw = Math.atan2(-x, -z);
    b.at(x, 0, z, yaw, () => {
      b.panel(0, 39.1, 1.15, 13.8, 5.8, { uv: BALL_ART.lamps, glow: night ? 2.6 : 1 });
    });
  }
}

/** Where on the board's picture the two figures go, in its pixels. */
const FIGURES = Object.freeze({ x: 486, y: 180, high: 72, across: 640, down: 272 });
export function drawCount(b: PlaceBuilder, count: number): void {
  const { low, high } = BOARD;
  const y = (px: number): number => high - (px / FIGURES.down) * (high - low);
  for (const [i, digit] of [Math.floor(count / 10) % 10, count % 10].entries()) {
    const x = FIGURES.x + i * (DIGITS_AT.w + 6);
    const [t0, t1] = [x / FIGURES.across, (x + DIGITS_AT.w) / FIGURES.across];
    const [y0, y1] = [y(FIGURES.y + FIGURES.high), y(FIGURES.y)];
    const uv: Uv = digitUv(digit);
    b.quad(
      onBoard(t0, y0, 0.12),
      onBoard(t1, y0, 0.12),
      onBoard(t1, y1, 0.12),
      onBoard(t0, y1, 0.12),
      {
        uv,
        glow: 1.5,
      },
    );
  }
}

/** Turned on a lathe that lies any way it likes. */
function leaning(
  b: PlaceBuilder,
  from: Point,
  way: Point,
  rings: readonly (readonly [along: number, radius: number])[],
  paint: (ring: number, side: number) => Paint,
  sides: number,
): void {
  const flat = Math.hypot(way[0], way[2]) || 1;
  const side: Point = [way[2] / flat, 0, -way[0] / flat];
  const over: Point = [
    side[1] * way[2] - side[2] * way[1],
    side[2] * way[0] - side[0] * way[2],
    side[0] * way[1] - side[1] * way[0],
  ];
  const at = (ring: number, turn: number): Point => {
    const [along, radius] = rings[ring] ?? [0, 0];
    const [s, c] = [Math.sin((turn / sides) * Math.PI * 2), Math.cos((turn / sides) * Math.PI * 2)];
    const on = (k: 0 | 1 | 2): number =>
      from[k] + way[k] * along + (side[k] * s + over[k] * c) * radius;
    return [on(0), on(1), on(2)];
  };
  for (let ring = 0; ring + 1 < rings.length; ring += 1) {
    for (let i = 0; i < sides; i += 1) {
      b.quad(at(ring, i + 1), at(ring, i), at(ring + 1, i), at(ring + 1, i + 1), paint(ring, i));
    }
  }
}

/** Over left field: somebody very big has left his glove and his drink there. */
export function* leaveThings(b: PlaceBuilder): Generator<void, void, void> {
  const glove = inStand(3, 0.62, 0.36);
  const home = onDiamond(0, 0);
  b.at(
    glove[0],
    concreteAt(3, 0.62, 0.36) - 0.4,
    glove[1],
    Math.atan2(home[0] - glove[0], home[1] - glove[1]),
    () => {
      b.box(0, -3, 0, 7, 3.4, 4, STEEL);
      ball(b, 0, 3.5, 0, [3.3, 3.3, 1.5], LEATHER, 12, 8);
      ball(b, 0.2, 3.7, 0.95, [2.3, 2.3, 0.9], PALM, 10, 6);
      // Four fingers, a thumb, and the web between that and the first of them.
      for (const [x, y, lean, long] of [
        [-2.5, 5.6, -0.42, 3.7],
        [-0.95, 6.3, -0.14, 4.3],
        [0.7, 6.3, 0.1, 4.3],
        [2.2, 5.7, 0.34, 3.7],
      ] as const) {
        leaning(
          b,
          [x, y - 1, 0],
          [lean / Math.hypot(lean, 1), 1 / Math.hypot(lean, 1), 0],
          [
            [0, 0.8],
            [long * 0.5, 0.92],
            [long * 0.8, 0.78],
            [long, 0.05],
          ],
          () => LEATHER,
          8,
        );
      }
      leaning(
        b,
        [3, 2.6, 0.2],
        [0.72, 0.69, 0.08],
        [
          [-0.6, 0.6],
          [1.4, 1],
          [3, 0.85],
          [3.9, 0.05],
        ],
        () => LEATHER,
        8,
      );
      for (const y of [5.2, 5.9, 6.6]) strut(b, [3.1, y, 0.2], [5.3, y - 0.3, 0.3], 0.16, LACE);
      for (const x of [-1.8, -0.1, 1.5]) strut(b, [x, 5.6, 1], [x, 7.4, 0.95], 0.13, LACE);
      ball(b, 0.3, 3.9, 1.9, [1.15, 1.15, 1.15], CHALK, 10, 7);
    },
  );
  yield;
  // In the gap between the glove and the scoreboard, and steep, or it would cover one of them.
  const [x0, z0] = inStand(3, 0, 0.36);
  const [x1, z1] = inStand(3, 0.6, 0.3);
  const long = Math.hypot(x1 - x0, z1 - z0);
  const rise = 1.18;
  const way: Point = [
    ((x1 - x0) / long) * Math.cos(rise),
    Math.sin(rise),
    ((z1 - z0) / long) * Math.cos(rise),
  ];
  const foot = concreteAt(3, 0, 0.36) + 0.6;
  const [glass, cap]: readonly Paint[] = [{ hex: 0x7a2f1c }, { hex: 0xf0c33a }];
  const sides = 14;
  leaning(
    b,
    [x0, foot, z0],
    way,
    [
      [0, 0.1],
      [0.05, 2.1],
      [0.5, 2.4],
      [4, 2.4],
      [10.5, 2.4],
      [13, 2],
      [16.5, 1],
      [20, 0.86],
      [20.05, 1.12],
      [21.3, 1.12],
      [21.4, 0.05],
    ],
    (ring) => (ring >= 7 ? (cap ?? CHALK) : ring === 3 ? CHALK : (glass ?? CHALK)),
    sides,
  );
  // Its label goes round the straight part.
  const flat = Math.hypot(way[0], way[2]);
  const side: Point = [way[2] / flat, 0, -way[0] / flat];
  const over: Point = [-side[2] * way[1], side[2] * way[0] - side[0] * way[2], side[0] * way[1]];
  const wrapped = (along: number, turn: number): Point => {
    const [s, c] = [Math.sin(turn) * 2.44, Math.cos(turn) * 2.44];
    return [
      x0 + way[0] * along + side[0] * s + over[0] * c,
      foot + way[1] * along + side[1] * s + over[1] * c,
      z0 + way[2] * along + side[2] * s + over[2] * c,
    ];
  };
  for (let i = 0; i < sides; i += 1) {
    const [t0, t1] = [i / sides, (i + 1) / sides];
    const turn = (t: number): number => t * Math.PI * 2;
    b.quad(
      wrapped(4.1, turn(t1)),
      wrapped(4.1, turn(t0)),
      wrapped(10.3, turn(t0)),
      wrapped(10.3, turn(t1)),
      { uv: BALL_ART.label },
      [1 - t1, 0, 1 - t0, 1],
    );
  }
  for (const along of [3, 11.5]) {
    const [x, y, z] = [x0 + way[0] * along, foot + way[1] * along, z0 + way[2] * along];
    for (const s of [-1.6, 1.6]) {
      strut(
        b,
        [x + side[0] * s, foot - 6, z + side[2] * s],
        [x + side[0] * s, y - 1.2, z + side[2] * s],
        0.4,
        STEEL,
      );
    }
  }
}

/** Boats on the far side of the wall, waiting. Round `(0, 0)`, on the water. */
export function floatKayaks(b: PlaceBuilder): void {
  const boats = [
    [-15, 3, 0.4, 0xf0a030],
    [-6.5, -4, -0.5, 0x2f86c9],
    [3, 5, 1.1, 0xd9502f],
    [11, -2.5, 0.2, 0x4fa86a],
    [19, 5.5, -0.9, 0xefd13c],
  ] as const;
  for (const [i, [x, z, yaw, hex]] of boats.entries()) {
    b.at(x, 0, z, yaw, () => {
      // The hull, pointed at both ends.
      const [w, l, h] = [0.38, 2.1, 0.3];
      for (const s of [-1, 1]) {
        const side: readonly Point[] = [
          [s * w, h, 0],
          [0, h + 0.08, l],
          [0, 0, l * 0.8],
          [s * w * 0.6, -0.1, 0],
          [0, 0, -l * 0.8],
          [0, h + 0.08, -l],
        ];
        const at = (k: number): Point => side[k] ?? [0, 0, 0];
        const face = (a: number, c: number, d: number, e: number): void => {
          if (s > 0) b.quad(at(a), at(c), at(d), at(e), { hex });
          else b.quad(at(e), at(d), at(c), at(a), { hex });
        };
        face(3, 2, 1, 0);
        face(4, 3, 0, 5);
      }
      b.quad([-w, h, 0], [0, h + 0.08, l], [w, h, 0], [0, h + 0.08, -l], { hex: 0xf3ead6 });
      b.box(0, h - 0.05, -0.15, 0.4, 0.55, 0.26, {
        hex: [0x2f6b7a, 0xd96a4a, 0x55606a][i % 3] ?? 0,
      });
      b.box(0, h + 0.53, -0.13, 0.21, 0.25, 0.22, {
        hex: [0xc98f62, 0x7c4c2f, 0xe0b08a][i % 3] ?? 0,
      });
      b.box(0, h + 0.72, -0.12, 0.26, 0.08, 0.32, { hex: 0xf4f1e8 });
      const tilt = i % 2 === 0 ? 0.35 : -0.35;
      strut(b, [-1, h + 0.5 - tilt, 0.3], [1, h + 0.5 + tilt, 0.3], 0.05, CHALK);
      for (const s of [-1, 1]) b.box(s * 1.05, h + 0.42 + s * tilt, 0.3, 0.3, 0.16, 0.05, YELLOW);
      // A net on a pole, for what comes over the wall.
      if (i % 2 === 0) strut(b, [0.25, h + 0.4, 0], [0.9, h + 1.9, 0.5], 0.05, STEEL);
      if (i % 2 === 0) ball(b, 1, h + 2.05, 0.55, [0.26, 0.26, 0.08], CHALK, 8, 4);
    });
  }
}

/** A machine that throws, as there is nobody else to. In front of it is +z. */
export function pitchingMachine(b: PlaceBuilder): void {
  for (const [x, z] of [
    [-0.5, -0.4],
    [0.5, -0.4],
    [0, 0.55],
  ] as const) {
    strut(b, [x, 0, z], [0, 0.9, 0], 0.07, STEEL);
  }
  b.box(0, 0.88, 0, 0.3, 0.34, 0.7, { hex: 0x1f5a63 });
  for (const y of [0.78, 1.32]) {
    b.at(0, y, 0.36, 0, () => {
      ball(b, 0, 0, 0, [0.09, 0.26, 0.26], { hex: 0x22252a }, 8, 6);
      ball(b, 0, 0, 0, [0.12, 0.1, 0.1], YELLOW, 6, 4);
    });
  }
  // The hopper, with the next few in it.
  b.tin(0, 1.42, -0.15, 0.1, 0.34, 0.34, YELLOW, { sides: 8, top: null });
  for (const [x, z] of [
    [0.1, -0.1],
    [-0.12, -0.2],
    [0.02, -0.32],
  ] as const) {
    ball(b, x, 1.74, z, [0.09, 0.09, 0.09], CHALK, 6, 4);
  }
}

/** A dugout under the rail. Its open side is +z, and it is `long` from end to end. */
export function dugout(b: PlaceBuilder, long: number): void {
  const [w, deep, high] = [long / 2, 2.5, 2.35];
  const dark: Paint = { hex: 0x24443f };
  b.box(0, high, deep / 2, long + 0.3, 0.22, deep + 0.3, { hex: 0x1f5a63 }, YELLOW);
  b.panel(0, 0, 0.12, long, high, dark);
  b.panel(0, 0.7, 0.14, 2.2, 1.5, { uv: BALL_ART.crest });
  for (const s of [-1, 1]) b.box(s * w, 0, deep / 2, 0.16, high, deep, dark);
  b.box(0, 0, 0.75, long - 0.6, 0.45, 0.5, { hex: 0xa8794a });
  const posts = Math.round(long / 3.4);
  for (let i = 1; i < posts; i += 1)
    b.box(-w + (i * long) / posts, 0, deep - 0.08, 0.09, high, 0.09, STEEL);
  // Bats in a rack.
  for (let i = 0; i < 6; i += 1)
    b.tin(w - 0.7 - i * 0.16, 0.3, 0.3, 0.02, 0.045, 0.85, { hex: 0xd9ab68 }, { sides: 5 });
}
