/**
 * Builds the hall under the dome of City Hall: the marble floor, the stairs that spread out over it,
 * the galleries, the four great arches and the dome with its coffers.
 *
 * It is far more stone than any other room in the game, so it is cut into {@link SECTIONS}: each is
 * worked out by itself, in its own frame, and becomes one mesh. What they are cut along is what a
 * look from the floor can leave out, never mind how they are joined.
 *
 * Coordinates are from the middle of the hall: `x` to the south, `z` towards the stairs.
 */

import { PlaceBuilder, type Paint, type Point } from '../places/place-builder.js';
import type { BufferGeometry } from 'three';
import {
  BACK_M,
  BAY_M,
  CROSSING_M,
  FAN_STEPS,
  FLIGHT_FROM_M,
  FLIGHT_HALF_M,
  FLIGHT_STEPS,
  FLIGHT_TO_M,
  GALLERY_M,
  PASSAGE_M,
  PASSAGE_TOP_M,
  PORCH_COLUMNS,
  RISE_M,
  SIDE_COLUMNS,
  SOFFIT_M,
  fanStep,
} from './hall-plan.js';
import { furnish } from './hall-things.js';
import { LAMPLIGHT, hallBake, windowPaint } from './hall-light.js';
import {
  GILT,
  MOULDING,
  RECESS,
  SHADOW,
  STONE,
  UPPER,
  WOOD,
  balustrade,
  coffer,
  column,
  dentils,
  moulding,
  onWall,
  panes,
  pilaster,
  reveal,
  stoneRail,
  wall,
  type Opening,
  type Spot,
} from './mason.js';

/** The foot of the mouldings over the pilasters, the springing of the arches, and the dome. */
const FRIEZE_M = 16.4;
const SPRING_M = 19;
const RING_M = 28.5;
const DRUM_TOP_M = 37;
const DRUM_R = 13.4;
const DOME_RISE = 11.4;
const EYE_R = 3.4;

const PALE: Paint = Object.freeze({ hex: 0xdccbbd });
const ROSE: Paint = Object.freeze({ hex: 0x9c726a });
const DARK: Paint = Object.freeze({ hex: 0x74544f });
const TREAD: Paint = Object.freeze({ hex: 0xd6c4b6 });
const RISER: Paint = Object.freeze({ hex: 0xa48b7e });
const WARM: Paint = Object.freeze({ hex: 0xd8b988 });

/** Gold leaf that has been up there for a hundred years. */
const ROSETTE: Paint = Object.freeze({ hex: 0xd0b06c });

const QUARTER = Math.PI / 2;
/** The bays, by how far they are turned from the one with the stairs. */
const SIDES = Object.freeze({ stairs: 0, south: QUARTER, door: Math.PI, north: -QUARTER });

/** Puts one part of the hall into a mesh. It stops wherever the next frame may take over. */
type Build = (b: PlaceBuilder, isNight: boolean) => Generator<void, void>;

const inBay = (b: PlaceBuilder, turn: number, build: () => void): void => {
  b.at(0, 0, 0, turn, build);
};

/** Every bay in turn, and every part of it by itself, so that none of them takes long. */
function* allBays(
  b: PlaceBuilder,
  ...parts: readonly ((turn: number) => void)[]
): Generator<void, void> {
  for (const turn of Object.values(SIDES)) {
    for (const part of parts) {
      inBay(b, turn, () => {
        part(turn);
      });
      yield;
    }
  }
}

/** The walls of a quarter of the hall, from a pier round its bay to the next pier. */
const QUARTER_LINE: readonly Spot[] = [
  [CROSSING_M, BAY_M],
  [BAY_M, CROSSING_M],
  [BAY_M, BACK_M],
  [-BAY_M, BACK_M],
  [-BAY_M, CROSSING_M],
];
/** All of them, in the order in which somebody turning to his right sees them. */
const WHOLE_LINE: readonly Spot[] = [0, -QUARTER, Math.PI, QUARTER].flatMap((turn) => {
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  // Each quarter ends on the pier where the next one begins.
  return QUARTER_LINE.slice(0, -1).map(([x, z]): Spot => [x * cos + z * sin, z * cos - x * sin]);
});

// --- the floor and the stairs ----------------------------------------------------------------

const onFloor = (x: number, z: number): boolean => {
  const [across, along] = [Math.abs(x), Math.abs(z)];
  const edge = 0.55;
  if (across < CROSSING_M - edge && along < CROSSING_M - edge) {
    return across + along < CROSSING_M + BAY_M - edge * 1.4;
  }
  return z < 0 && across < BAY_M - edge && along < BACK_M - edge;
};

/** A point on an oval round the foot of the stairs, `off` metres outside the lowest step. */
function oval(off: number, turn: number, y: number): Point {
  const { across, out } = fanStep(1);
  return [Math.sin(turn) * (across + off), y, FLIGHT_FROM_M - Math.cos(turn) * (out + off)];
}

function inlay(
  b: PlaceBuilder,
  from: number,
  to: number,
  count: number,
  gap: number,
  paint: Paint,
  lift = 0.008,
): void {
  const arc = (Math.PI * 2) / count;
  for (let i = 0; i < count; i += 1) {
    const [l, r] = [(i + gap / 2) * arc, (i + 1 - gap / 2) * arc];
    const corners = [
      oval(from, r, lift),
      oval(from, l, lift),
      oval(to, l, lift),
      oval(to, r, lift),
    ] as const;
    if (!corners.every(([x, , z]) => onFloor(x, z))) continue;
    b.quad(corners[1], corners[0], corners[3], corners[2], paint);
  }
}

function* floor(b: PlaceBuilder): Generator<void, void> {
  const lay = (x: number, z: number, w: number, d: number): void => {
    b.tiledFloor(x, 0, z, w, d, 1, PALE);
  };
  lay(0, 0, CROSSING_M * 2, CROSSING_M * 2);
  yield;
  lay(0, -(CROSSING_M + BACK_M) / 2, BAY_M * 2, BACK_M - CROSSING_M);
  lay(0, (CROSSING_M + FLIGHT_TO_M) / 2, BAY_M * 2, FLIGHT_TO_M - CROSSING_M);
  // A dark line along every wall.
  const edge: readonly Spot[] = [
    [CROSSING_M, -BAY_M],
    [CROSSING_M, BAY_M],
    [BAY_M, CROSSING_M],
    [BAY_M, FLIGHT_TO_M],
    [-BAY_M, FLIGHT_TO_M],
    [-BAY_M, CROSSING_M],
    [-CROSSING_M, BAY_M],
    [-CROSSING_M, -BAY_M],
    [-BAY_M, -CROSSING_M],
    [-BAY_M, -BACK_M],
    [BAY_M, -BACK_M],
    [BAY_M, -CROSSING_M],
  ];
  moulding(
    b,
    edge,
    [
      [0.5, 0.009],
      [0.24, 0.0091],
    ],
    ROSE,
    true,
  );
  yield;
  inlay(b, 0.12, 0.3, 72, 0, ROSE);
  yield;
  inlay(b, 2.35, 2.6, 80, 0, ROSE);
  yield;
  // The chain of rings that lies about the lowest step.
  const rings = 22;
  for (let i = 0; i < rings; i += 1) {
    const turn = ((i + 0.5) / rings) * Math.PI * 2;
    const [x, , z] = oval(1.32, turn, 0);
    const big = i % 2 === 0;
    if (!onFloor(x + 0.6, z) || !onFloor(x - 0.6, z)) continue;
    ring(b, x, z, big ? 0.86 : 0.4, big ? 0.16 : 0.13, 20, big ? ROSE : DARK);
    if (big) ring(b, x, z, 0.3, 0.3, 10, DARK);
    if (i % 6 === 5) yield;
  }
  // Then the net of dark squares, which grows towards the door.
  let from = 2.95;
  let count = 48;
  for (let row = 0; from < 24; row += 1) {
    const { across, out } = fanStep(1);
    const around = Math.PI * (across + out + 2 * from);
    if (around / count > 2.7) count *= 2;
    const deep = Math.min(1.5, (around / count) * 0.72);
    inlay(b, from, from + deep, count, 0.26, row % 3 === 1 ? DARK : ROSE);
    from += deep + 0.42;
    yield;
  }
  // The stairs: round steps first, one lying on the other.
  const cuts = 44;
  for (let step = 1; step <= FAN_STEPS; step += 1) {
    const [size, above] = [
      fanStep(step),
      step < FAN_STEPS ? fanStep(step + 1) : { across: 0.01, out: 0.01 },
    ];
    const y = step * RISE_M;
    const at = (turn: number, { across, out }: typeof size, high: number, more = 0): Point => {
      const deep = Math.cos(turn) * (out + more);
      return [Math.sin(turn) * (across + more), high, FLIGHT_FROM_M - deep * (deep < 0 ? 0.4 : 1)];
    };
    for (let i = 0; i < cuts; i += 1) {
      const [t0, t1] = [(i / cuts) * Math.PI * 2, ((i + 1) / cuts) * Math.PI * 2];
      b.quad(
        at(t1, size, y - RISE_M),
        at(t0, size, y - RISE_M),
        at(t0, size, y - 0.045),
        at(t1, size, y - 0.045),
        RISER,
      );
      b.quad(
        at(t1, size, y - 0.045, 0.03),
        at(t0, size, y - 0.045, 0.03),
        at(t0, size, y, 0.03),
        at(t1, size, y, 0.03),
        MOULDING,
      );
      b.quad(
        at(t1, size, y, 0.03),
        at(t0, size, y, 0.03),
        at(t0, above, y),
        at(t1, above, y),
        TREAD,
      );
    }
    if (step % 2 === 0) yield;
  }
  yield;
  yield* flight(b);
}

function ring(
  b: PlaceBuilder,
  x: number,
  z: number,
  radius: number,
  wide: number,
  sides: number,
  paint: Paint,
): void {
  for (let i = 0; i < sides; i += 1) {
    const [t0, t1] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
    const at = (turn: number, r: number): Point => [
      x + Math.sin(turn) * r,
      0.009,
      z + Math.cos(turn) * r,
    ];
    b.quad(at(t0, radius), at(t1, radius), at(t1, radius - wide), at(t0, radius - wide), paint);
  }
}

function* flight(b: PlaceBuilder): Generator<void, void> {
  const tread = (FLIGHT_TO_M - FLIGHT_FROM_M) / FLIGHT_STEPS;
  const parts = [-FLIGHT_HALF_M, -1.2, 1.2, FLIGHT_HALF_M];
  for (let step = 0; step < FLIGHT_STEPS; step += 1) {
    const z = FLIGHT_FROM_M + step * tread;
    const y = (FAN_STEPS + step) * RISE_M;
    for (let i = 1; i < parts.length; i += 1) {
      const [x0, x1] = [parts[i] ?? 0, parts[i - 1] ?? 0];
      b.quad(
        [x0, y, z],
        [x1, y, z],
        [x1, y + RISE_M - 0.045, z],
        [x0, y + RISE_M - 0.045, z],
        RISER,
      );
      b.quad(
        [x0, y + RISE_M - 0.045, z - 0.03],
        [x1, y + RISE_M - 0.045, z - 0.03],
        [x1, y + RISE_M, z - 0.03],
        [x0, y + RISE_M, z - 0.03],
        MOULDING,
      );
      b.quad(
        [x0, y + RISE_M, z - 0.03],
        [x1, y + RISE_M, z - 0.03],
        [x1, y + RISE_M, z + tread],
        [x0, y + RISE_M, z + tread],
        TREAD,
      );
    }
    if (step % 8 === 7) yield;
  }
  // The stone the steps lie between, rising with them.
  const base = FAN_STEPS * RISE_M;
  const climb = FLIGHT_STEPS * RISE_M;
  const pieces = 8;
  const long = FLIGHT_TO_M - FLIGHT_FROM_M;
  for (const side of [-1, 1]) {
    const [near, far] = [side * FLIGHT_HALF_M, side * (FLIGHT_HALF_M + 0.36)];
    for (let i = 0; i < pieces; i += 1) {
      const [z0, z1] = [
        FLIGHT_FROM_M + (long * i) / pieces,
        FLIGHT_FROM_M + (long * (i + 1)) / pieces,
      ];
      const [y0, y1] = [
        base + (climb * i) / pieces + 0.24,
        base + (climb * (i + 1)) / pieces + 0.24,
      ];
      const flip = (p: Point, q: Point, r: Point, s: Point, paint: Paint): void => {
        if (side > 0) b.quad(p, q, r, s, paint);
        else b.quad(q, p, s, r, paint);
      };
      flip([far, 0, z1], [far, 0, z0], [far, y0 - 0.5, z0], [far, y1 - 0.5, z1], STONE);
      flip(
        [far + side * 0.06, y1 - 0.5, z1],
        [far + side * 0.06, y0 - 0.5, z0],
        [far + side * 0.06, y0, z0],
        [far + side * 0.06, y1, z1],
        MOULDING,
      );
      flip(
        [far + side * 0.06, y1, z1],
        [far + side * 0.06, y0, z0],
        [near, y0, z0],
        [near, y1, z1],
        MOULDING,
      );
      flip([near, y0 - 0.5, z0], [near, y1 - 0.5, z1], [near, y1, z1], [near, y0, z0], MOULDING);
    }
    b.box((near + far) / 2, 0, FLIGHT_FROM_M - 0.02, 0.62, base + 1.05, 0.62, STONE);
    b.box((near + far) / 2, base + 1.05, FLIGHT_FROM_M - 0.02, 0.74, 0.14, 0.74, MOULDING);
    const x = (near + far) / 2;
    const [foot, head]: [Point, Point] = [
      [x, base + 0.24, FLIGHT_FROM_M + 0.3],
      [x, GALLERY_M + 0.05, FLIGHT_TO_M],
    ];
    yield;
    balustrade(b, foot, head, 0.96);
    yield;
  }
}

// --- the walls round the floor -----------------------------------------------------------------

const JOINT_M = 0.62;

/** A lit passage behind an opening, as deep as it can be seen from the floor. */
function passage(b: PlaceBuilder, p: Spot, q: Spot, hole: Opening, deep: number): void {
  const { at } = onWall(p, q);
  const [l, r] = [hole.at - hole.wide / 2, hole.at + hole.wide / 2];
  const top = hole.to + (hole.isArched === true ? hole.wide / 2 : 0);
  const low = hole.from ?? 0;
  const [near, far] = [-0.7, -deep];
  for (let i = 0; i < 2; i += 1) {
    const [a, c] = [near + ((far - near) * i) / 2, near + ((far - near) * (i + 1)) / 2];
    // The floor of the passage is that of the doorway as well.
    const lip = i === 0 ? 0.02 : a;
    b.quad(at(l, low, lip), at(r, low, lip), at(r, low, c), at(l, low, c), PALE);
    b.quad(at(l, low, a), at(l, low, c), at(l, top, c), at(l, top, a), WARM);
    b.quad(at(r, low, c), at(r, low, a), at(r, top, a), at(r, top, c), WARM);
  }
  b.quad(at(l, low, far), at(r, low, far), at(r, top, far), at(l, top, far), WARM);
  b.quad(at(l, top, far), at(r, top, far), at(r, top, near + 0.1), at(l, top, near + 0.1), WARM);
  // A double door at its end, and the lamp over it.
  const [mid, half, high] = [hole.at, hole.wide * 0.32, low + Math.min(3, (top - low) * 0.66)];
  b.quad(
    at(mid - half, low, far + 0.05),
    at(mid + half, low, far + 0.05),
    at(mid + half, high, far + 0.05),
    at(mid - half, high, far + 0.05),
    WOOD,
  );
  b.quad(
    at(mid - 0.03, low, far + 0.07),
    at(mid + 0.03, low, far + 0.07),
    at(mid + 0.03, high, far + 0.07),
    at(mid - 0.03, high, far + 0.07),
    GILT,
  );
  b.shining(() => {
    b.quad(
      at(mid - 0.3, high + 0.14, far + 0.09),
      at(mid + 0.3, high + 0.14, far + 0.09),
      at(mid + 0.24, high + 0.44, far + 0.09),
      at(mid - 0.24, high + 0.44, far + 0.09),
      LAMPLIGHT,
    );
  });
}

function opened(
  b: PlaceBuilder,
  p: Spot,
  q: Spot,
  low: number,
  high: number,
  holes: readonly Opening[],
  joints: number,
  paint = STONE,
): void {
  wall(b, p, q, low, high, paint, { holes, joints, hasPlinth: joints > 0 });
  for (const hole of holes) reveal(b, p, q, low, hole, 0.7, paint);
}

function* lower(b: PlaceBuilder, isNight: boolean): Generator<void, void> {
  const top = GALLERY_M - 0.5;
  yield* allBays(
    b,
    () => {
      wall(b, [CROSSING_M, BAY_M], [BAY_M, CROSSING_M], 0, top, STONE, {
        joints: JOINT_M,
        hasPlinth: true,
      });
    },
    (turn) => {
      if (turn === SIDES.south || turn === SIDES.north) {
        const [p, q]: [Spot, Spot] = [
          [BAY_M, CROSSING_M],
          [-BAY_M, CROSSING_M],
        ];
        const holes = [4, 13].map((at) => ({ at, wide: 3, to: 2.7, isArched: true }));
        opened(b, p, q, 0, top, holes, JOINT_M);
        for (const hole of holes) passage(b, p, q, hole, 4.4);
      } else if (turn === SIDES.stairs) {
        for (const side of [-1, 1]) {
          const [x0, x1] = [side * BAY_M, side * (FLIGHT_HALF_M + 0.36)];
          const [p, q]: [Spot, Spot] =
            side > 0
              ? [
                  [x0, FLIGHT_TO_M],
                  [x1, FLIGHT_TO_M],
                ]
              : [
                  [x1, FLIGHT_TO_M],
                  [x0, FLIGHT_TO_M],
                ];
          const hole = { at: Math.abs(x0 - x1) / 2, wide: 2.7, to: 2.9, isArched: true };
          opened(b, p, q, 0, top, [hole], JOINT_M);
          passage(b, p, q, hole, 3.6);
          const [n, f]: [Spot, Spot] = [
            [side * BAY_M, CROSSING_M],
            [side * BAY_M, FLIGHT_TO_M],
          ];
          wall(b, side > 0 ? n : f, side > 0 ? f : n, 0, top, STONE, {
            joints: JOINT_M,
            hasPlinth: true,
          });
        }
      } else entrance(b, isNight);
    },
  );
  // The band at the height of the galleries, on every wall below them.
  const band: readonly (readonly [number, number])[] = [
    [0, top],
    [0.14, top + 0.06],
    [0.16, top + 0.3],
    [0.3, top + 0.36],
    [0.3, GALLERY_M],
    [0, GALLERY_M],
  ];
  moulding(
    b,
    [
      [BAY_M, CROSSING_M],
      [BAY_M, FLIGHT_TO_M],
      [FLIGHT_HALF_M + 0.36, FLIGHT_TO_M],
    ],
    band,
    MOULDING,
  );
  moulding(
    b,
    [
      [-FLIGHT_HALF_M - 0.36, FLIGHT_TO_M],
      [-BAY_M, FLIGHT_TO_M],
      [-BAY_M, CROSSING_M],
      [-CROSSING_M, BAY_M],
      [-CROSSING_M, -BAY_M],
      [-BAY_M, -CROSSING_M],
      [BAY_M, -CROSSING_M],
      [CROSSING_M, -BAY_M],
      [CROSSING_M, BAY_M],
      [BAY_M, CROSSING_M],
    ],
    band,
    MOULDING,
  );
}

/** The low bay with the street door in it, under the gallery. */
function entrance(b: PlaceBuilder, isNight: boolean): void {
  const [p, q]: [Spot, Spot] = [
    [BAY_M, BACK_M],
    [-BAY_M, BACK_M],
  ];
  const door: Opening = { at: BAY_M, wide: 1.6, to: 2.5 };
  const windows = [3, 14].map((at): Opening => ({
    at,
    wide: 2.4,
    from: 0.9,
    to: 2.7,
    isArched: true,
  }));
  const holes = [windows[0], door, windows[1]].filter(
    (hole): hole is Opening => hole !== undefined,
  );
  opened(b, p, q, 0, SOFFIT_M, holes, JOINT_M);
  const paint = windowPaint(isNight);
  for (const hole of windows) panes(b, p, q, 0, hole, 0.5, paint, WOOD, [3, 4]);
  const { at } = onWall(p, q);
  // The street through the open door.
  b.shining(() => {
    b.quad(
      at(BAY_M - 0.8, 0, -0.68),
      at(BAY_M + 0.8, 0, -0.68),
      at(BAY_M + 0.8, 2.5, -0.68),
      at(BAY_M - 0.8, 2.5, -0.68),
      paint(1),
    );
  });
  wall(b, [BAY_M, CROSSING_M], [BAY_M, BACK_M], 0, SOFFIT_M, STONE, {
    joints: JOINT_M,
    hasPlinth: true,
  });
  wall(b, [-BAY_M, BACK_M], [-BAY_M, CROSSING_M], 0, SOFFIT_M, STONE, {
    joints: JOINT_M,
    hasPlinth: true,
  });
  b.tiledFloor(
    0,
    SOFFIT_M,
    (CROSSING_M + BACK_M) / 2,
    BAY_M * 2,
    BACK_M - CROSSING_M,
    2,
    UPPER,
    'down',
  );
  for (const x of [-5.6, 0, 5.6]) {
    b.tiledFloor(x, SOFFIT_M - 0.06, 16.4, 3.2, 3, 1.5, MOULDING, 'down');
    b.shining(() => {
      b.tin(x, SOFFIT_M - 0.3, 16.4, 0.16, 0.42, 0.22, LAMPLIGHT, {
        sides: 10,
        top: null,
        under: LAMPLIGHT,
      });
    });
  }
  // The beam over the columns.
  wall(b, [BAY_M, CROSSING_M], [-BAY_M, CROSSING_M], SOFFIT_M, GALLERY_M - 0.5, STONE, {});
  wall(b, [-BAY_M, CROSSING_M + 1], [BAY_M, CROSSING_M + 1], SOFFIT_M - 0.4, SOFFIT_M, STONE, {});
  wall(
    b,
    [BAY_M, CROSSING_M + 0.2],
    [-BAY_M, CROSSING_M + 0.2],
    SOFFIT_M - 0.4,
    SOFFIT_M,
    STONE,
    {},
  );
  b.tiledFloor(0, SOFFIT_M - 0.4, CROSSING_M + 0.6, BAY_M * 2, 0.8, 2, UPPER, 'down');
  for (const x of PORCH_COLUMNS) column(b, x, CROSSING_M + 0.6, 0, SOFFIT_M - 0.4, 0.38);
}

// --- the galleries -----------------------------------------------------------------------------

const MEZZANINE_M = 11.4;

function* galleries(b: PlaceBuilder): Generator<void, void> {
  const lay = (
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    y: number,
    facing: 'up' | 'down',
  ): void => {
    b.tiledFloor(
      (x0 + x1) / 2,
      y,
      (z0 + z1) / 2,
      x1 - x0,
      z1 - z0,
      1,
      facing === 'up' ? PALE : UPPER,
      facing,
    );
  };
  yield* allBays(
    b,
    (turn) => {
      const from = turn === SIDES.stairs ? FLIGHT_TO_M : CROSSING_M;
      lay(-BAY_M, BAY_M, from, BACK_M, GALLERY_M, 'up');
      // The passage behind the pier on the left, and half of the corner beyond it.
      for (const [y, facing] of [
        [GALLERY_M, 'up'],
        [PASSAGE_TOP_M, 'down'],
      ] as const) {
        lay(BAY_M, BACK_M, PASSAGE_M, BACK_M, y, facing);
        lay(-PASSAGE_M, -BAY_M, PASSAGE_M, BACK_M, y, facing);
      }
    },
    () => {
      wall(b, [BACK_M, BACK_M], [BAY_M, BACK_M], GALLERY_M, PASSAGE_TOP_M, STONE);
      wall(b, [-BAY_M, BACK_M], [-BACK_M, BACK_M], GALLERY_M, PASSAGE_TOP_M, STONE);
      wall(b, [BAY_M, PASSAGE_M], [PASSAGE_M, PASSAGE_M], GALLERY_M, PASSAGE_TOP_M, STONE);
      wall(b, [-PASSAGE_M, PASSAGE_M], [-BAY_M, PASSAGE_M], GALLERY_M, PASSAGE_TOP_M, STONE);
      // A strip of dark marble down the middle of the gallery.
      b.tiledFloor(0, GALLERY_M + 0.008, 17.4, 15.6, 0.3, 1.5, ROSE);
    },
    (turn) => {
      const mid = GALLERY_M;
      if (turn === SIDES.stairs) {
        balustrade(b, [BAY_M, mid, FLIGHT_TO_M], [FLIGHT_HALF_M + 0.2, mid, FLIGHT_TO_M]);
        balustrade(b, [-FLIGHT_HALF_M - 0.2, mid, FLIGHT_TO_M], [-BAY_M, mid, FLIGHT_TO_M]);
        return;
      }
      balustrade(b, [BAY_M, mid, CROSSING_M], [-BAY_M, mid, CROSSING_M]);
    },
    (turn) => {
      if (turn === SIDES.door || turn === SIDES.stairs) return;
      // At the sides a second gallery of stone stands on columns over the first.
      lay(-BAY_M, BAY_M, CROSSING_M + 0.2, BACK_M, MEZZANINE_M, 'down');
      lay(-BAY_M, BAY_M, CROSSING_M + 0.2, BACK_M, MEZZANINE_M + 0.7, 'up');
      moulding(
        b,
        [
          [BAY_M, CROSSING_M + 0.2],
          [-BAY_M, CROSSING_M + 0.2],
        ],
        [
          [0, MEZZANINE_M],
          [0, MEZZANINE_M + 0.42],
          [0.2, MEZZANINE_M + 0.5],
          [0.2, MEZZANINE_M + 0.7],
          [0, MEZZANINE_M + 0.7],
        ],
        MOULDING,
      );
    },
    (turn) => {
      if (turn === SIDES.door || turn === SIDES.stairs) return;
      stoneRail(b, [BAY_M, CROSSING_M + 0.35], [-BAY_M, CROSSING_M + 0.35], MEZZANINE_M + 0.7);
      for (const x of SIDE_COLUMNS) {
        column(b, x, CROSSING_M + 0.7, GALLERY_M, MEZZANINE_M, 0.36);
      }
    },
  );
}

// --- the giant order ---------------------------------------------------------------------------

function* upper(b: PlaceBuilder, isNight: boolean): Generator<void, void> {
  const light = windowPaint(isNight);
  const pier: [Spot, Spot] = [
    [CROSSING_M, BAY_M],
    [BAY_M, CROSSING_M],
  ];
  const wide = Math.hypot(CROSSING_M - BAY_M, CROSSING_M - BAY_M);
  // The two sides of a bay, with the way into the passages, and its back.
  const gap: Opening = { at: 4.5, wide: 2.5, to: PASSAGE_TOP_M - 0.5 };
  const mirrored = { ...gap, at: 6 - gap.at };
  const [n, f, m, e]: [Spot, Spot, Spot, Spot] = [
    [BAY_M, CROSSING_M],
    [BAY_M, BACK_M],
    [-BAY_M, BACK_M],
    [-BAY_M, CROSSING_M],
  ];
  const windows = (from: number, to: number): readonly Opening[] =>
    [3.1, 8.5, 13.9].map((at) => ({ at, wide: 2.6, from, to, isArched: true }));
  const row =
    (holes: readonly Opening[], low: number, top: number, bars: number) => (turn: number) => {
      if (turn === SIDES.stairs) return;
      wall(b, f, m, low, top, UPPER, { holes });
      for (const hole of holes) {
        reveal(b, f, m, low, hole, 0.5, UPPER, 0.22);
        panes(b, f, m, low, hole, 0.45, light, WOOD, [3, bars]);
      }
    };
  yield* allBays(
    b,
    () => {
      wall(b, ...pier, GALLERY_M, FRIEZE_M, UPPER, {});
      for (const u of [0.75, wide - 0.75]) pilaster(b, ...pier, u, GALLERY_M, FRIEZE_M);
      panel(b, ...pier, wide / 2, 2.7, GALLERY_M + 1.6, FRIEZE_M - 2);
    },
    () => {
      wall(b, n, f, GALLERY_M, FRIEZE_M, UPPER, { holes: [gap] });
      reveal(b, n, f, GALLERY_M, gap, 0.5, STONE, 0.24);
      wall(b, m, e, GALLERY_M, FRIEZE_M, UPPER, { holes: [mirrored] });
      reveal(b, m, e, GALLERY_M, mirrored, 0.5, STONE, 0.24);
      pilaster(b, n, f, 0.75, GALLERY_M, FRIEZE_M);
      pilaster(b, m, e, 5.25, GALLERY_M, FRIEZE_M);
    },
    row(windows(GALLERY_M + 1, GALLERY_M + 3.2), GALLERY_M, 11.6, 5),
    row(windows(12.7, 14.1), 11.6, FRIEZE_M, 3),
    (turn) => {
      if (turn === SIDES.stairs) state(b, f, m);
      else
        for (const u of [0.75, 5.8, 11.2, 16.25]) pilaster(b, f, m, u, GALLERY_M, FRIEZE_M, 0.95);
    },
  );
}

/** A shallow frame on a wall. */
function panel(
  b: PlaceBuilder,
  p: Spot,
  q: Spot,
  u: number,
  wide: number,
  low: number,
  high: number,
): void {
  const { at } = onWall(p, q);
  const edge = (l: number, r: number, y0: number, y1: number): void => {
    b.quad(at(l, y0, 0.05), at(r, y0, 0.05), at(r, y1, 0.05), at(l, y1, 0.05), MOULDING);
    b.quad(at(l, y0, 0), at(r, y0, 0), at(r, y0, 0.05), at(l, y0, 0.05), SHADOW);
  };
  const [l, r] = [u - wide / 2, u + wide / 2];
  edge(l, r, low, low + 0.14);
  edge(l, r, high - 0.14, high);
  edge(l, l + 0.14, low, high);
  edge(r - 0.14, r, low, high);
}

/** The wall at the head of the stairs: a tall arch between two doors, and garlands over them. */
function state(b: PlaceBuilder, p: Spot, q: Spot): void {
  const arch: Opening = { at: BAY_M, wide: 4.2, to: GALLERY_M + 5, isArched: true };
  const doors = [2.6, 14.4].map((at): Opening => ({ at, wide: 1.9, to: GALLERY_M + 4 }));
  const holes = [doors[0], arch, doors[1]].filter((hole): hole is Opening => hole !== undefined);
  opened(b, p, q, GALLERY_M, FRIEZE_M, holes, 0, UPPER);
  for (const hole of holes)
    passage(b, p, q, { ...hole, from: GALLERY_M }, hole === arch ? 3.4 : 2.2);
  const { at } = onWall(p, q);
  // Two columns stand in the arch and carry it.
  for (const side of [-1, 1])
    column(b, side * 1.86, BACK_M + 0.42, GALLERY_M, GALLERY_M + 5, 0.24, 10);
  b.quad(
    at(BAY_M - 0.3, GALLERY_M + 7, 0.16),
    at(BAY_M + 0.3, GALLERY_M + 7, 0.16),
    at(BAY_M + 0.42, GALLERY_M + 8.1, 0.3),
    at(BAY_M - 0.42, GALLERY_M + 8.1, 0.3),
    MOULDING,
  );
  for (const u of [0.75, 5, 12, 16.25]) pilaster(b, p, q, u, GALLERY_M, FRIEZE_M, 0.95);
  for (const u of [2.6, 14.4]) {
    panel(b, p, q, u + (u < BAY_M ? 0.25 : -0.25), 2.3, GALLERY_M + 5.2, FRIEZE_M - 1);
    garland(b, at, u + (u < BAY_M ? 0.25 : -0.25), GALLERY_M + 7.6, 1.6);
  }
}

/** A hanging chain of leaves. */
function garland(
  b: PlaceBuilder,
  at: (u: number, y: number, out?: number) => Point,
  u: number,
  y: number,
  wide: number,
): void {
  const beads = 9;
  for (let i = 0; i < beads; i += 1) {
    const t = (i / (beads - 1)) * 2 - 1;
    const [x, high] = [u + (t * wide) / 2, y - (1 - t * t) * wide * 0.36];
    const size = 0.1 + (1 - Math.abs(t)) * 0.08;
    const tip = at(x, high, size);
    const ringAt = (k: number): Point =>
      at(x + Math.cos((k * Math.PI) / 2) * size, high + Math.sin((k * Math.PI) / 2) * size, 0.01);
    for (let k = 0; k < 4; k += 1) b.triangle(tip, ringAt(k), ringAt(k + 1), MOULDING);
  }
}

// --- arches and the ring they carry ------------------------------------------------------------

function* arches(b: PlaceBuilder, isNight: boolean): Generator<void, void> {
  const light = windowPaint(isNight);
  // The mouldings over the pilasters, all the way round.
  moulding(
    b,
    WHOLE_LINE,
    [
      [0, FRIEZE_M],
      [0.3, FRIEZE_M],
      [0.34, FRIEZE_M + 0.5],
      [0.24, FRIEZE_M + 0.55],
      [0.24, FRIEZE_M + 1.35],
      [0.36, FRIEZE_M + 1.45],
    ],
    UPPER,
    true,
  );
  moulding(
    b,
    WHOLE_LINE,
    [
      [0.36, FRIEZE_M + 1.45],
      [0.2, FRIEZE_M + 1.46],
      [0.2, FRIEZE_M + 1.76],
      [0.62, FRIEZE_M + 1.86],
      [0.78, FRIEZE_M + 2.16],
      [0.74, FRIEZE_M + 2.26],
      [0, FRIEZE_M + 2.4],
    ],
    MOULDING,
    true,
  );
  moulding(
    b,
    WHOLE_LINE,
    [
      [0.02, FRIEZE_M + 2.3],
      [0, SPRING_M],
    ],
    UPPER,
    true,
  );
  yield;
  yield* allBays(
    b,
    () => {
      for (let i = 1; i < QUARTER_LINE.length; i += 1) {
        const [p, q] = [QUARTER_LINE[i - 1], QUARTER_LINE[i]];
        if (p !== undefined && q !== undefined) dentils(b, p, q, FRIEZE_M + 1.45);
      }
    },
    () => {
      vault(b, 0, 4);
    },
    () => {
      vault(b, 4, 8);
    },
    () => {
      vault(b, 8, VAULT_ROWS);
    },
    (turn) => {
      lunette(b, turn === SIDES.stairs ? null : light);
    },
    () => {
      pendentive(b);
    },
    () => {
      medallion(b);
    },
  );
}

const VAULT_ROWS = 11;

/** The vault over a bay, or the part of it between two of its rows of coffers. */
function vault(b: PlaceBuilder, first: number, last: number): void {
  const deep = 3;
  const on = (turnRad: number, z: number, into: number): Point => {
    const r = BAY_M + into;
    return [Math.cos(turnRad) * r, SPRING_M + Math.sin(turnRad) * r, z];
  };
  const [front, back] = [CROSSING_M + 0.6, BACK_M - 0.2];
  for (let row = first; row < last; row += 1) {
    const [t0, t1] = [(row / VAULT_ROWS) * Math.PI, ((row + 1) / VAULT_ROWS) * Math.PI];
    const mid = (t0 + t1) / 2;
    for (const [a, c] of [
      [t0, mid],
      [mid, t1],
    ] as const) {
      b.quad(
        on(a, CROSSING_M, -0.16),
        on(a, front, -0.16),
        on(c, front, -0.16),
        on(c, CROSSING_M, -0.16),
        MOULDING,
      );
      b.quad(on(a, front, -0.16), on(a, front, 0), on(c, front, 0), on(c, front, -0.16), RECESS);
      b.quad(
        on(c, CROSSING_M, -0.16),
        on(c, CROSSING_M, 0.5),
        on(a, CROSSING_M, 0.5),
        on(a, CROSSING_M, -0.16),
        MOULDING,
      );
    }
    for (let i = 0; i < deep; i += 1) {
      const [z0, z1] = [
        front + ((back - front) * i) / deep,
        front + ((back - front) * (i + 1)) / deep,
      ];
      coffer(b, (u, v, into) => on(t0 + (t1 - t0) * v, z0 + (z1 - z0) * u, into));
    }
  }
}

/** The half round at the back of a vault: a window, or the city's arms over the stairs. */
function lunette(b: PlaceBuilder, light: ((high: number) => Paint) | null): void {
  const [p, q]: [Spot, Spot] = [
    [BAY_M, BACK_M - 0.2],
    [-BAY_M, BACK_M - 0.2],
  ];
  const { at } = onWall(p, q);
  const cuts = 18;
  const polar = (turn: number, r: number, out: number): Point =>
    at(BAY_M - Math.cos(turn) * r, SPRING_M + Math.sin(turn) * r, out);
  const band = (r0: number, r1: number, out0: number, out1: number, paint: Paint): void => {
    for (let i = 0; i < cuts; i += 1) {
      const [t0, t1] = [(i / cuts) * Math.PI, ((i + 1) / cuts) * Math.PI];
      b.quad(
        polar(t0, r0, out0),
        polar(t1, r0, out0),
        polar(t1, r1, out1),
        polar(t0, r1, out1),
        paint,
      );
    }
  };
  band(7.4, BAY_M + 0.4, 0, 0, UPPER);
  band(7.0, 7.4, 0.22, 0.22, MOULDING);
  band(7.4, 7.55, 0.22, 0, MOULDING);
  band(7, 7, -0.14, 0.22, MOULDING);
  if (light !== null) {
    b.shining(() => {
      for (const [r0, r1] of [
        [0.01, 2.4],
        [2.4, 4.7],
        [4.7, 7.1],
      ] as const)
        band(r0, r1, -0.1, -0.1, light(r1 / 7.1));
    });
    band(2.32, 2.48, -0.05, -0.05, WOOD);
    band(4.62, 4.78, -0.05, -0.05, WOOD);
    for (let i = 1; i < 9; i += 1) {
      const turn = (i / 9) * Math.PI;
      const wide = 0.006;
      b.quad(
        polar(turn - wide * 3, 2.4, -0.04),
        polar(turn + wide * 3, 2.4, -0.04),
        polar(turn + wide, 7.1, -0.04),
        polar(turn - wide, 7.1, -0.04),
        WOOD,
      );
    }
    return;
  }
  band(0.01, 3.6, -0.02, -0.02, STONE);
  band(3.6, 7.1, -0.02, -0.02, UPPER);
  band(3.5, 3.75, 0.1, 0.1, MOULDING);
  for (let i = 0; i < 7; i += 1) {
    const [t0, t1] = [((i + 0.14) / 7) * Math.PI, ((i + 0.86) / 7) * Math.PI];
    for (const [r0, r1] of [
      [4.1, 4.24],
      [6.5, 6.64],
    ] as const)
      b.quad(
        polar(t0, r0, 0.05),
        polar(t1, r0, 0.05),
        polar(t1, r1, 0.05),
        polar(t0, r1, 0.05),
        MOULDING,
      );
    for (const t of [t0, t1])
      b.quad(
        polar(t - 0.012, 4.1, 0.05),
        polar(t + 0.012, 4.1, 0.05),
        polar(t + 0.009, 6.64, 0.05),
        polar(t - 0.009, 6.64, 0.05),
        MOULDING,
      );
  }
  arms(b, at);
}

/** A shield between two scrolls under a crest, swelling out of the wall. */
function arms(b: PlaceBuilder, at: (u: number, y: number, out?: number) => Point): void {
  const swell = (
    u: number,
    y: number,
    w: number,
    h: number,
    out: number,
    paint: Paint,
    sides = 12,
  ): void => {
    const rim = (i: number, size: number, forth: number): Point => {
      const turn = (i / sides) * Math.PI * 2;
      return at(
        BAY_M + u + Math.cos(turn) * w * size,
        SPRING_M + y + Math.sin(turn) * h * size,
        forth,
      );
    };
    for (let i = 0; i < sides; i += 1) {
      b.quad(
        rim(i, 1, 0),
        rim(i + 1, 1, 0),
        rim(i + 1, 0.82, out * 0.8),
        rim(i, 0.82, out * 0.8),
        paint,
      );
      b.triangle(
        at(BAY_M + u, SPRING_M + y, out),
        rim(i, 0.82, out * 0.8),
        rim(i + 1, 0.82, out * 0.8),
        paint,
      );
    }
  };
  swell(0, 1.9, 1.35, 1.7, 0.5, MOULDING, 16);
  swell(0, 1.9, 0.95, 1.25, 0.72, GILT, 16);
  swell(0, 1.9, 0.78, 1.05, 0.78, STONE, 16);
  swell(0, 3.85, 0.42, 0.5, 0.6, MOULDING);
  for (const side of [-1, 1]) {
    // Somebody leans on it from either side.
    swell(side * 2.05, 2.35, 0.55, 0.85, 0.62, MOULDING);
    swell(side * 1.95, 3.42, 0.27, 0.32, 0.6, MOULDING);
    swell(side * 2.7, 1.45, 0.95, 0.36, 0.55, MOULDING);
    swell(side * 3.6, 1.05, 0.7, 0.27, 0.4, MOULDING);
    swell(side * 1.45, 0.4, 0.72, 0.3, 0.4, RECESS);
    swell(side * 4.4, 0.62, 0.5, 0.34, 0.3, RECESS);
  }
}

const LEANING_ROWS = 10;

/** A point of the wall between two arches, which leans in until all four meet in a circle. */
function leaning(row: number, s: number, out = 0): Point {
  const t = (row / LEANING_ROWS) * QUARTER;
  const reach = Math.hypot(CROSSING_M, BAY_M * Math.cos(t));
  const start = Math.atan2(BAY_M * Math.cos(t), CROSSING_M);
  const turn = start + (QUARTER - 2 * start) * s;
  const straight = 1 - Math.cos(t) * 0.0215 * 4 * s * (1 - s);
  const r = reach * straight - out;
  return [Math.cos(turn) * r, SPRING_M + BAY_M * Math.sin(t), Math.sin(turn) * r];
}

function pendentive(b: PlaceBuilder): void {
  const across = 8;
  for (let row = 0; row < LEANING_ROWS; row += 1) {
    for (let i = 0; i < across; i += 1) {
      const [s0, s1] = [i / across, (i + 1) / across];
      b.quad(leaning(row, s0), leaning(row, s1), leaning(row + 1, s1), leaning(row + 1, s0), UPPER);
    }
  }
}

/** The round picture in stone in the middle of a pendentive. */
function medallion(b: PlaceBuilder): void {
  const middle = leaning(4.6, 0.5, 0.1);
  const [below, over] = [leaning(3, 0.5), leaning(6, 0.5)];
  const lean = Math.atan2(below[0] - over[0], over[1] - below[1]) * 1.2;
  const spot = (x: number, y: number, out: number): Point => {
    // Its own right, up and towards the hall, turned to the corner it hangs in.
    const [back, high] = [
      y * Math.sin(lean) + out * Math.cos(lean),
      y * Math.cos(lean) - out * Math.sin(lean),
    ];
    const s = Math.SQRT1_2;
    return [middle[0] - x * s - back * s, middle[1] + high, middle[2] + x * s - back * s];
  };
  const sides = 24;
  const disc = (r0: number, r1: number, out0: number, out1: number, paint: Paint): void => {
    for (let i = 0; i < sides; i += 1) {
      const [t0, t1] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
      b.quad(
        spot(Math.cos(t0) * r0, Math.sin(t0) * r0, out0),
        spot(Math.cos(t1) * r0, Math.sin(t1) * r0, out0),
        spot(Math.cos(t1) * r1, Math.sin(t1) * r1, out1),
        spot(Math.cos(t0) * r1, Math.sin(t0) * r1, out1),
        paint,
      );
    }
  };
  disc(2.35, 2.2, -0.5, 0.34, MOULDING);
  disc(2.2, 1.95, 0.34, 0.34, MOULDING);
  disc(1.95, 1.85, 0.34, 0.12, RECESS);
  disc(1.85, 0.01, 0.12, 0.12, STONE);
  const relief = (x: number, y: number, w: number, h: number, out: number, turnRad = 0): void => {
    const [sin, cos] = [Math.sin(turnRad), Math.cos(turnRad)];
    const rim = (k: number): Point => {
      const [u, v] = [Math.cos((k * Math.PI) / 4) * w, Math.sin((k * Math.PI) / 4) * h];
      return spot(x + u * cos - v * sin, y + u * sin + v * cos, 0.12);
    };
    for (let k = 0; k < 8; k += 1) b.triangle(spot(x, y, 0.12 + out), rim(k), rim(k + 1), UPPER);
  };
  // A seated figure, as a mason would rough it out: head, trunk, lap, shin, and what it holds.
  relief(0.05, 1.1, 0.24, 0.3, 0.26);
  relief(-0.05, 0.4, 0.42, 0.62, 0.3);
  relief(0.35, -0.3, 0.66, 0.27, 0.34, -0.2);
  relief(0.8, -0.9, 0.2, 0.66, 0.26, 0.1);
  relief(0.3, -1, 0.2, 0.62, 0.22, -0.12);
  relief(-0.62, 0.5, 0.14, 0.5, 0.24, 0.5);
  relief(-0.95, -0.1, 0.09, 1.25, 0.2, 0.06);
}

// --- the dome ----------------------------------------------------------------------------------

/** A course of a ring, seen from inside. */
function hoop(
  b: PlaceBuilder,
  sides: number,
  low: readonly [r: number, y: number],
  high: readonly [r: number, y: number],
  paint: Paint,
): void {
  for (let i = 0; i < sides; i += 1) {
    const [t0, t1] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
    const at = (turn: number, [r, y]: readonly [number, number]): Point => [
      Math.cos(turn) * r,
      y,
      Math.sin(turn) * r,
    ];
    b.quad(at(t0, low), at(t1, low), at(t1, high), at(t0, high), paint);
  }
}

const BAYS = 24;

function* drum(b: PlaceBuilder, isNight: boolean): Generator<void, void> {
  const light = windowPaint(isNight);
  // From under the arches to the ledge the columns stand on.
  const crown = SPRING_M + BAY_M;
  const ledge: readonly (readonly [number, number])[] = [
    [CROSSING_M + 0.02, crown - 0.02],
    [CROSSING_M - 0.2, crown + 0.1],
    [CROSSING_M - 0.2, crown + 0.42],
    [CROSSING_M - 0.55, crown + 0.6],
    [CROSSING_M - 0.6, crown + 0.86],
    [CROSSING_M - 0.3, RING_M],
    [CROSSING_M - 0.3, RING_M + 0.9],
    [DRUM_R + 1.2, RING_M + 0.92],
  ];
  for (let i = 1; i < ledge.length; i += 1) {
    const [low, high] = [ledge[i - 1], ledge[i]];
    if (low !== undefined && high !== undefined)
      hoop(b, 48, low, high, i % 2 === 0 ? UPPER : MOULDING);
  }
  const foot = RING_M + 0.92;
  const head = DRUM_TOP_M - 1.3;
  const wide = 2 * (DRUM_R + 1.2) * Math.tan(Math.PI / BAYS);
  for (let i = 0; i < BAYS; i += 1) {
    b.at(0, 0, 0, ((i + 0.5) / BAYS) * Math.PI * 2, () => {
      const back = DRUM_R + 1.2;
      const [p, q]: [Spot, Spot] = [
        [wide / 2, back],
        [-wide / 2, back],
      ];
      const hole: Opening = {
        at: wide / 2,
        wide: 2,
        from: foot + 0.7,
        to: foot + 3.6,
        isArched: true,
      };
      wall(b, p, q, foot, head, UPPER, { holes: [hole], step: 3 });
      reveal(b, p, q, foot, hole, 0.3, UPPER, 0.18);
      panes(b, p, q, foot, hole, 0.28, light, WOOD, [3, 5]);
    });
    b.at(0, 0, 0, (i / BAYS) * Math.PI * 2, () => {
      column(b, 0, DRUM_R - 0.25, foot, head, 0.36, 9);
    });
    if (i % 3 === 2) yield;
  }
  const cornice: readonly (readonly [number, number])[] = [
    [DRUM_R + 1.2, head],
    [DRUM_R - 0.7, head],
    [DRUM_R - 0.74, head + 0.4],
    [DRUM_R - 0.66, head + 0.8],
    [DRUM_R - 0.9, head + 0.95],
    [DRUM_R - 1, head + 1.15],
    [DRUM_R - 0.2, DRUM_TOP_M],
  ];
  for (let i = 1; i < cornice.length; i += 1) {
    const [low, high] = [cornice[i - 1], cornice[i]];
    if (low !== undefined && high !== undefined)
      hoop(b, 48, low, high, i % 2 === 0 ? UPPER : MOULDING);
  }
}

function* dome(b: PlaceBuilder, isNight: boolean): Generator<void, void> {
  const rows = 5;
  const top = Math.acos(EYE_R / (DRUM_R - 0.2));
  const on = (turn: number, up: number, into: number): Point => {
    const r = (DRUM_R - 0.2 + into) * Math.cos(up);
    return [
      Math.cos(turn) * r,
      DRUM_TOP_M + (DOME_RISE / Math.sin(top) + into) * Math.sin(up),
      Math.sin(turn) * r,
    ];
  };
  for (let row = 0; row < rows; row += 1) {
    // Smaller towards the eye, or they would seem to grow.
    const [u0, u1] = [(row / rows) ** 0.92 * top, ((row + 1) / rows) ** 0.92 * top];
    for (let i = 0; i < BAYS; i += 1) {
      const [t0, t1] = [(i / BAYS) * Math.PI * 2, ((i + 1) / BAYS) * Math.PI * 2];
      coffer(
        b,
        (u, v, into) => on(t0 + (t1 - t0) * u, u0 + (u1 - u0) * v, into),
        0.34,
        row < 4 ? ROSETTE : null,
      );
      if (i === 11) yield;
    }
    yield;
  }
  // Its eye, and the lit shell that floats over it.
  const eye = DRUM_TOP_M + DOME_RISE;
  hoop(b, 32, [EYE_R + 0.02, eye - 0.1], [EYE_R - 0.25, eye - 0.1], GILT);
  hoop(b, 32, [EYE_R - 0.25, eye - 0.1], [EYE_R - 0.2, eye + 1], MOULDING);
  b.shining(() => {
    const glow = (hex: number): Paint => ({ hex, glow: isNight ? 1.05 : 1.2 });
    hoop(b, 32, [EYE_R - 0.2, eye + 1], [EYE_R + 1.2, eye + 1.2], glow(0xffe9bd));
    hoop(b, 32, [EYE_R + 1.2, eye + 1.2], [EYE_R * 0.95, eye + 2.7], glow(0xfff0d2));
    hoop(b, 32, [EYE_R * 0.95, eye + 2.7], [1.5, eye + 3.8], glow(0xf3dcae));
    hoop(b, 32, [1.5, eye + 3.8], [0.01, eye + 4.1], glow(0xe9c98d));
  });
}

/** In the order in which somebody who has just come in gets to see them. */
export const SECTIONS: readonly Build[] = Object.freeze([
  floor,
  lower,
  furnish,
  galleries,
  upper,
  arches,
  drum,
  dome,
]);

/** The most corners lit before looking at the clock again. */
const LIT_AT_ONCE = 300;

/**
 * Makes one of the {@link SECTIONS}, in the coordinates of the middle of the hall. It gives way
 * after every little piece, and whoever runs it decides how many of those fit into a frame.
 */
export function* buildSection(index: number, isNight: boolean): Generator<void, BufferGeometry> {
  // Which corners the light falls on is only noted down, because the light is most of the work.
  const lit: number[] = [];
  const b: PlaceBuilder = new PlaceBuilder((_at, _normal, out) => {
    lit.push(b.triangles * 3 - 1);
    out.r = 1;
    out.g = 1;
    out.b = 1;
  });
  const build = SECTIONS[index];
  if (build !== undefined) yield* build(b, isNight);
  yield;
  const geometry = b.build();
  yield;
  const bake = hallBake(isNight);
  const [spots, normals, colours] = (['position', 'normal', 'color'] as const).map(
    (name) => geometry.getAttribute(name).array,
  );
  if (spots === undefined || normals === undefined || colours === undefined) return geometry;
  const out = { r: 1, g: 1, b: 1 };
  const read = (from: ArrayLike<number>, corner: number): Point => [
    from[corner * 3] ?? 0,
    from[corner * 3 + 1] ?? 0,
    from[corner * 3 + 2] ?? 0,
  ];
  let done = 0;
  for (const corner of lit) {
    bake(read(spots, corner), read(normals, corner), out);
    colours[corner * 3] = (colours[corner * 3] ?? 1) * out.r;
    colours[corner * 3 + 1] = (colours[corner * 3 + 1] ?? 1) * out.g;
    colours[corner * 3 + 2] = (colours[corner * 3 + 2] ?? 1) * out.b;
    done += 1;
    if (done % LIT_AT_ONCE === 0) yield;
  }
  return geometry;
}
