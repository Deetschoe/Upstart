/**
 * The stairwell of the player's house: in at the street door, past the letter boxes, up one
 * narrow flight, round the landing with the window, up the other, and there is the door.
 *
 * Its floor is not flat, so it says itself how high it is, and which of the two storeys over one
 * another is meant by where the player's feet are.
 */

import type { BufferGeometry } from 'three';

import type { Origin } from '../career/office-room.js';
import { addPane } from '../career/office-view.js';
import { PlaceBuilder, type Built, type Paint } from '../places/place-builder.js';
import { bakeFor, WARM, WHITE, type Lamp, type Spot } from '../places/room-kit.js';
import { addShell } from '../places/rooms.js';
import { dice } from '../places/sheet.js';
import type { Room } from '../runtime/world-layer.js';
import { armThrough } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';

const SIZE = Object.freeze({ width: 2.8, depth: 8.2, height: 8.6 });
const HALF = SIZE.width / 2;
/** Where the flights begin and end. */
const FOOT_Z = 2.2;
const LANDING_Z = 6.7;
const STOREY = 2.9;
/** The floor the player lives on. */
export const TOP_M = STOREY * 2;
const STEPS = 16;
const RISE = STOREY / STEPS;
const RUN = (LANDING_Z - FOOT_Z) / STEPS;
/** From the middle of the well to the edge of a flight. */
const WELL = 0.05;
const LANE = HALF - WELL;
const LANE_X = WELL + LANE / 2;
/** Under the upper flight only a bicycle goes. */
const HEAD_ROOM_M = 1.7;
/** How thick a landing and a flight are, for the camera, which must not end up inside of one. */
const SLAB_M = 0.34;
const RAIL_M = 0.92;
/** The side walls go on past the front one, for a camera with its back through it. */
const BEHIND_M = 1.6;

/** The street door is on the side of the flight up, so that straight on is the way home. */
export const STREET_DOOR_X = -0.52;
/** In at the street door. */
export const STAIRS_IN: Spot = Object.freeze({ x: -0.62, z: 0.95, headingRad: 0 });
/** Out of the flat, at the top, with the way down in front. */
export const STAIRS_TOP: Spot = Object.freeze({ x: LANE_X, z: 0.95, headingRad: 0 });
/** The flat's door, straight ahead of whoever comes up. */
export const FLAT_DOOR = Object.freeze({ x: LANE_X, z: 0, y: TOP_M });

const WOOD = 0x8a5a36;
const WOOD_DARK = 0x5d3a24;
const DADO = 0x2f5a53;
const TRIM = 0xe9e0cc;
const WALL = 0xf0e4c8;
const RUNNER = 0x9c3f35;
const WORN = 0xb5695a;
const IRON = 0x2b2c2f;
const BRASS = 0xd6a94a;

/**
 * How high the floor is under a point, for feet that are at `y`. Room coordinates throughout.
 * `null` outside the walls.
 */
export function stairFloorAt(x: number, z: number, y: number): number | null {
  if (Math.abs(x) > HALF + 0.5 || z < -0.5 || z > SIZE.depth + 0.5) return null;
  if (z >= LANDING_Z) return STOREY;
  if (z <= FOOT_Z) return y > STOREY ? TOP_M : 0;
  const up = (z - FOOT_Z) / (LANDING_Z - FOOT_Z);
  if (x < 0) return up * STOREY;
  return y < HEAD_ROOM_M ? 0 : TOP_M - up * STOREY;
}

/** Whether a point is in the air of the stairwell and not in a wall, a landing or a flight. */
export function isStairAir(x: number, y: number, z: number): boolean {
  if (Math.abs(x) > HALF - 0.24 || z < 0.16 || z > SIZE.depth - 0.16) return false;
  if (y < 0.12 || y > SIZE.height - 0.2) return false;
  const inSlab = (top: number): boolean => y < top + 0.1 && y > top - SLAB_M;
  if (z > LANDING_Z) return !inSlab(STOREY);
  if (z < FOOT_Z) return !inSlab(TOP_M);
  const up = ((z - FOOT_Z) / (LANDING_Z - FOOT_Z)) * STOREY;
  return !inSlab(x < 0 ? up : TOP_M - up);
}

/** Walls and rails for feet at `y`. They are only ever knee high: the camera looks over them. */
function solids(origin: Origin, y: number, out: Blocker[]): readonly Blocker[] {
  out.length = 0;
  const add = (x0: number, z0: number, x1: number, z1: number): void => {
    out.push({
      minX: origin.x + x0,
      maxX: origin.x + x1,
      minZ: origin.z + z0,
      maxZ: origin.z + z1,
      maxY: origin.y + y + 0.7,
    });
  };
  const t = 0.6;
  add(-HALF - t, -t, HALF + t, 0);
  add(-HALF - t, SIZE.depth, HALF + t, SIZE.depth + t);
  add(-HALF - t, 0, -HALF, SIZE.depth);
  add(HALF, 0, HALF + t, SIZE.depth);
  add(-WELL, FOOT_Z, WELL, LANDING_Z);
  if (y < HEAD_ROOM_M) add(0, FOOT_Z, HALF, LANDING_Z);
  // The rail at the top, over the flight one came up first.
  if (y > STOREY * 1.5) add(-HALF, FOOT_Z, 0, FOOT_Z + 0.1);
  return out;
}

export interface Stairs {
  readonly body: BufferGeometry;
  readonly room: Room;
  /** Turns the bulb on the landing up and down. */
  light: Built['light'];
}

type Point = readonly [number, number, number];
type Slope = readonly [readonly [y: number, z: number], readonly [y: number, z: number]];

/** A board from one end of a flight to the other: its top, its underside and both edges. */
function beam(
  b: PlaceBuilder,
  x: number,
  // By z, the smaller first.
  [[y0, z0], [y1, z1]]: Slope,
  w: number,
  h: number,
  paint: Paint,
): void {
  const [l, r] = [x - w / 2, x + w / 2];
  b.quad([r, y0 + h, z0], [l, y0 + h, z0], [l, y1 + h, z1], [r, y1 + h, z1], paint);
  b.quad([l, y0, z0], [r, y0, z0], [r, y1, z1], [l, y1, z1], paint);
  b.quad([l, y0, z0], [l, y1, z1], [l, y1 + h, z1], [l, y0 + h, z0], paint);
  b.quad([r, y1, z1], [r, y0, z0], [r, y0 + h, z0], [r, y1 + h, z1], paint);
}

/** `low` and `high` over the floor along one side wall, following it from z to z. */
function band(
  b: PlaceBuilder,
  side: -1 | 1,
  line: readonly (readonly [z: number, y: number])[],
  low: number,
  high: number,
  off: number,
  paint: Paint,
): void {
  const x = side * (HALF - off);
  for (let i = 0; i + 1 < line.length; i += 1) {
    const from = line[i];
    const to = line[i + 1];
    if (from === undefined || to === undefined) continue;
    const cuts = Math.max(1, Math.ceil(Math.abs(to[0] - from[0]) / 0.9));
    for (let cut = 0; cut < cuts; cut += 1) {
      const at = (t: number): readonly [number, number] => [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
      ];
      const [za, ya] = at(cut / cuts);
      const [zb, yb] = at((cut + 1) / cuts);
      // From the front the west wall runs against z, and the east wall with it.
      const [l, r] =
        side < 0 === za > zb
          ? [
              [za, ya],
              [zb, yb],
            ]
          : [
              [zb, yb],
              [za, ya],
            ];
      const [zl = 0, yl = 0] = l ?? [];
      const [zr = 0, yr = 0] = r ?? [];
      b.quad([x, yl + low, zl], [x, yr + low, zr], [x, yr + high, zr], [x, yl + high, zl], paint);
    }
  }
}

function addFlight(b: PlaceBuilder, isUpper: boolean): void {
  const x = isUpper ? LANE_X : -LANE_X;
  const base = isUpper ? STOREY : 0;
  for (let i = 0; i < STEPS; i += 1) {
    const low = base + i * RISE;
    const z = isUpper ? LANDING_Z - (i + 0.5) * RUN : FOOT_Z + (i + 0.5) * RUN;
    // Turned so that the riser is the front.
    b.at(x, 0, z, isUpper ? 0 : Math.PI, () => {
      b.box(0, low - 0.12, 0, LANE, RISE + 0.12, RUN, { hex: WOOD_DARK });
      b.box(0, low + RISE - 0.035, 0.015, LANE, 0.037, RUN + 0.03, {
        region: 'wood',
        hex: 0xd9a676,
      });
      b.panel(0, low, RUN / 2 + 0.004, 0.74, RISE - 0.03, { hex: RUNNER });
      b.panel(0, low, RUN / 2 + 0.006, 0.3, RISE - 0.03, { hex: WORN });
      const top = low + RISE + 0.008;
      const [near, far] = [RUN / 2 + 0.03, -RUN / 2];
      const lay = (w: number, y: number, hex: number): void => {
        b.quad([-w, y, near], [w, y, near], [w, y, far], [-w, y, far], { hex });
      };
      lay(0.37, top, RUNNER);
      lay(0.15 + (i % 3) * 0.02, top + 0.002, WORN);
      b.box(0, low + RISE, far + 0.012, 0.8, 0.018, 0.018, { hex: BRASS });
      // One baluster a step, on the side of the well.
      b.box(0.03 - LANE / 2, low + RISE, 0, 0.026, RAIL_M - 0.04, 0.026, { hex: TRIM });
    });
  }
  const slope = (over: number): Slope =>
    isUpper
      ? [
          [TOP_M + over, FOOT_Z],
          [STOREY + over, LANDING_Z],
        ]
      : [
          [over, FOOT_Z],
          [STOREY + over, LANDING_Z],
        ];
  const railX = isUpper ? WELL + 0.03 : -WELL - 0.03;
  beam(b, railX, slope(RAIL_M + RISE * 0.6), 0.06, 0.055, { hex: WOOD });
  beam(b, railX, slope(-0.2), 0.035, 0.26, { hex: TRIM });
  // The underside, which is what one sees over one's head.
  const [[y0, z0], [y1, z1]] = slope(-0.13);
  const [l, r] = isUpper ? [WELL, HALF] : [-HALF, -WELL];
  b.quad([l, y0, z0], [r, y0, z0], [r, y1, z1], [l, y1, z1], { hex: 0xe2d6bd });
}

/** A ring in the plane of y and z, seen from both sides. */
function addWheel(b: PlaceBuilder, x: number, y: number, z: number): void {
  const parts = 14;
  const at = (i: number, r: number, dx: number): Point => {
    const a = (i / parts) * Math.PI * 2;
    return [x + dx, y + Math.sin(a) * r, z + Math.cos(a) * r];
  };
  for (let i = 0; i < parts; i += 1) {
    for (const [r0, r1, hex] of [
      [0.3, 0.335, 0x1d1e20],
      [0.285, 0.3, 0xc9d0d4],
    ] as const) {
      b.quad(at(i, r0, 0.012), at(i, r1, 0.012), at(i + 1, r1, 0.012), at(i + 1, r0, 0.012), {
        hex,
      });
      b.quad(at(i, r1, -0.012), at(i, r0, -0.012), at(i + 1, r0, -0.012), at(i + 1, r1, -0.012), {
        hex,
      });
    }
    b.quad(
      at(i, 0.335, -0.012),
      at(i + 1, 0.335, -0.012),
      at(i + 1, 0.335, 0.012),
      at(i, 0.335, 0.012),
      {
        hex: 0x1d1e20,
      },
    );
  }
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI;
    const [s, c] = [Math.sin(a) * 0.29, Math.cos(a) * 0.29];
    b.quad(
      [x, y - s, z - c],
      [x, y - s + 0.006, z - c - 0.006],
      [x, y + s + 0.006, z + c - 0.006],
      [x, y + s, z + c],
      { hex: 0x9aa2a6 },
    );
  }
}

/** A tube between two points in the plane of y and z. */
function addTube(
  b: PlaceBuilder,
  x: number,
  from: readonly [number, number],
  to: readonly [number, number],
  hex: number,
): void {
  const [y0, z0] = from;
  const [y1, z1] = to;
  const long = Math.hypot(y1 - y0, z1 - z0) || 1;
  const [ny, nz] = [((z1 - z0) / long) * 0.016, (-(y1 - y0) / long) * 0.016];
  for (const dx of [0.014, -0.014]) {
    const corners: readonly [Point, Point, Point, Point] = [
      [x + dx, y0 - ny, z0 - nz],
      [x + dx, y1 - ny, z1 - nz],
      [x + dx, y1 + ny, z1 + nz],
      [x + dx, y0 + ny, z0 + nz],
    ];
    const [a, c, d, e] = corners;
    if (dx > 0) b.quad(c, a, e, d, { hex });
    else b.quad(a, c, d, e, { hex });
  }
}

function addBicycle(b: PlaceBuilder, x: number, z: number): void {
  const hex = 0x2f8f86;
  const [back, front] = [z, z + 1.02];
  const y = 0.34;
  addWheel(b, x, y, back);
  addWheel(b, x, y, front);
  const crank: readonly [number, number] = [0.3, z + 0.42];
  const seat: readonly [number, number] = [0.84, z + 0.27];
  const head: readonly [number, number] = [0.86, z + 0.84];
  addTube(b, x, [y, back], crank, hex);
  addTube(b, x, [y, back], seat, hex);
  addTube(b, x, crank, seat, hex);
  addTube(b, x, crank, [0.72, z + 0.87], hex);
  addTube(b, x, seat, head, hex);
  addTube(b, x, [1, z + 0.8], [y, front], hex);
  b.box(x, 0.84, z + 0.24, 0.13, 0.05, 0.24, { hex: 0x6e4327 });
  b.box(x, 0.99, z + 0.82, 0.46, 0.028, 0.03, { hex: IRON });
  for (const side of [-0.2, 0.2])
    b.box(x + side, 0.985, z + 0.77, 0.03, 0.036, 0.11, { hex: 0x6e4327 });
  // A crate on the front, as every bicycle here has.
  b.box(x, 1.02, z + 1.02, 0.3, 0.17, 0.26, { hex: 0xc58f4e });
}

function addMailboxes(b: PlaceBuilder): void {
  b.box(0, 1.02, 0.05, 1.06, 0.56, 0.1, { hex: 0x9a7431 });
  for (let i = 0; i < 6; i += 1) {
    const x = ((i % 3) - 1) * 0.34;
    const y = 1.05 + Math.floor(i / 3) * 0.265;
    b.box(x, y, 0.105, 0.31, 0.235, 0.012, { hex: BRASS });
    b.panel(x, y + 0.15, 0.113, 0.2, 0.024, { hex: 0x33291a });
    b.box(x + 0.09, y + 0.05, 0.114, 0.02, 0.03, 0.01, { hex: 0x6f5722 });
  }
  // One of them has not been emptied for a while.
  for (const [dx, hex] of [
    [-0.03, 0xf4f0e4],
    [0.01, 0xcfe0ea],
    [0.04, 0xf2c9b8],
  ] as const) {
    b.box(0.34 + dx, 1.44, 0.15 + dx * 0.4, 0.15, 0.13, 0.008, { hex });
  }
}

/** A door in a wall, with panels, a frame and a knob. x along the wall, z out into the room. */
function addDoor(b: PlaceBuilder, hex: number, w: number, h: number, knobSide: -1 | 1): void {
  b.panel(0, 0, 0.02, w, h, { hex });
  const deep = 0x000000;
  for (const [y, tall] of [
    [0.16, 0.62],
    [0.92, h - 1.08],
  ] as const) {
    for (const side of [-1, 1]) {
      const at = side * w * 0.215;
      b.panel(at, y, 0.022, w * 0.31, tall, { hex: deep, glow: 0.05 });
      // Flat, for a box has a back: just inside the door the camera stands behind it.
      b.panel(at, y + 0.02, 0.03, w * 0.28, tall - 0.04, { hex });
    }
  }
  for (const side of [-1, 1])
    b.box(side * (w / 2 + 0.05), 0, 0.03, 0.1, h + 0.1, 0.08, { hex: TRIM });
  b.box(0, h, 0.035, w + 0.24, 0.12, 0.1, { hex: TRIM });
  b.tin(knobSide * (w / 2 - 0.09), 0.98, 0.06, 0.03, 0.03, 0.045, { hex: BRASS }, { sides: 7 });
  b.panel(0, h * 0.7, 0.036, 0.024, 0.024, { hex: BRASS });
}

export function buildStairs(origin: Origin, night: boolean, feet: () => number): Stairs {
  const day: Lamp[] = night
    ? []
    : [{ x: 0, y: STOREY + 1.5, z: SIZE.depth - 0.3, reachM: 3.4, power: 0.72, tint: WHITE }];
  const lamps: readonly Lamp[] = [
    { x: 0, y: 3.4, z: 1.1, reachM: 2.1, power: 0.62, tint: WARM },
    { x: 0, y: STOREY + 2.7, z: 7.5, reachM: 1.9, power: 0.5, tint: WARM },
    { x: 0, y: TOP_M + 2.2, z: 1.1, reachM: 2.1, power: 0.62, tint: WARM },
    ...day,
  ];
  const ambient: readonly [number, number, number] = night ? [0.42, 0.39, 0.36] : [0.52, 0.5, 0.46];
  const b = new PlaceBuilder(bakeFor({ ambient, lamps, size: SIZE }, []));
  const random = dice(17);
  addShell(b, SIZE.depth / 2);

  // -- The shell: walls, a dark band to the height of a hand that climbs with the stairs ---------
  const [w, d, h] = [SIZE.width, SIZE.depth, SIZE.height];
  b.at(-HALF, 0, (d - BEHIND_M) / 2, Math.PI / 2, () => {
    b.tiledPanel(0, 0, 0, d + BEHIND_M, h, 1, { hex: WALL });
  });
  b.at(HALF, 0, (d - BEHIND_M) / 2, -Math.PI / 2, () => {
    b.tiledPanel(0, 0, 0, d + BEHIND_M, h, 1, { hex: WALL });
  });
  b.at(0, 0, 0, 0, () => {
    b.tiledPanel(0, 0, 0, w, h, 1, { hex: WALL });
  });
  b.at(0, 0, d, Math.PI, () => {
    b.tiledPanel(0, 0, 0, w, h, 1, { hex: WALL });
  });
  b.tiledFloor(0, h, (d - BEHIND_M) / 2, w, d + BEHIND_M, 1, { hex: 0xefe6d2 }, 'down');
  const lower: Record<'west' | 'east', readonly (readonly [number, number])[]> = {
    west: [
      [-BEHIND_M, 0],
      [FOOT_Z, 0],
      [LANDING_Z, STOREY],
      [d, STOREY],
    ],
    east: [
      [-BEHIND_M, 0],
      [d, 0],
    ],
  };
  const upper: readonly (readonly [number, number])[] = [
    [-BEHIND_M, TOP_M],
    [FOOT_Z, TOP_M],
    [LANDING_Z, STOREY],
    [d, STOREY],
  ];
  const wainscot = (side: -1 | 1, line: readonly (readonly [number, number])[]): void => {
    band(b, side, line, -0.1, 1.02, 0.01, { hex: DADO });
    band(b, side, line, 1.02, 1.08, 0.022, { hex: TRIM });
    band(b, side, line, 0, 0.13, 0.018, { hex: 0x24443f });
  };
  wainscot(-1, lower.west);
  wainscot(1, lower.east);
  wainscot(1, upper);
  wainscot(-1, [
    [-BEHIND_M, TOP_M],
    [FOOT_Z, TOP_M],
  ]);

  // -- Floors ------------------------------------------------------------------------------------
  b.tiledFloor(0, 0, d / 2, w, d, 0.5, { region: 'checker', hex: 0xd8cdb8 });
  const landing = (y: number, z0: number, z1: number): void => {
    const [z, deep] = [(z0 + z1) / 2, z1 - z0];
    b.box(0, y - 0.2, z, w, 0.195, deep, { hex: TRIM });
    b.tiledFloor(0, y + 0.004, z, w, deep, 0.75, { region: 'wood', hex: 0xd9a676 });
    b.tiledFloor(0, y + 0.012, z, w - 0.75, deep - 0.5, 0.6, { hex: RUNNER });
    b.tiledFloor(0, y + 0.014, z, w - 1.5, deep - 0.95, 0.6, { hex: WORN });
  };
  landing(STOREY, LANDING_Z, d);
  landing(TOP_M, 0, FOOT_Z);
  addFlight(b, false);
  addFlight(b, true);

  // The rail round the hole at the top, and the posts everything ends in.
  b.box(-HALF / 2, TOP_M + RAIL_M, FOOT_Z + 0.03, HALF, 0.055, 0.06, { hex: WOOD });
  for (let i = 0; i < 9; i += 1) {
    b.box(-0.12 - i * 0.145, TOP_M, FOOT_Z + 0.03, 0.026, RAIL_M, 0.026, { hex: TRIM });
  }
  for (const [y, z] of [
    [0, FOOT_Z - 0.03],
    [STOREY, LANDING_Z + 0.03],
    [TOP_M, FOOT_Z + 0.03],
  ] as const) {
    b.box(0, y, z, 0.11, 1.08, 0.11, { hex: WOOD });
    b.tin(0, y + 1.08, z, 0.03, 0.065, 0.05, { hex: WOOD }, { sides: 8 });
    b.tin(0, y + 1.13, z, 0.065, 0.02, 0.07, { hex: WOOD }, { sides: 8 });
  }

  // -- The hall ----------------------------------------------------------------------------------
  b.at(STREET_DOOR_X, 0, 0, 0, () => {
    addDoor(b, 0xb4452f, 0.96, 2.2, 1);
    b.panel(0, 1.3, 0.04, 0.56, 0.74, {
      hex: night ? 0x3a4a6c : 0xd6ecf4,
      glow: night ? 0.9 : 1.15,
    });
    b.panel(0, 1.64, 0.045, 0.58, 0.03, { hex: 0x8d3322 });
    b.panel(0, 2.38, 0.02, 0.96, 0.36, {
      hex: night ? 0x3a4a6c : 0xd6ecf4,
      glow: night ? 0.9 : 1.15,
    });
    for (const x of [-0.24, 0, 0.24]) b.box(x, 2.38, 0.03, 0.025, 0.36, 0.03, { hex: TRIM });
    b.box(0, 2.74, 0.035, 1.2, 0.08, 0.09, { hex: TRIM });
  });
  b.box(STREET_DOOR_X, 0.002, 0.72, 0.95, 0.018, 0.6, { hex: 0x5b4a35 });
  b.at(-HALF, 0, 1.18, Math.PI / 2, () => {
    addMailboxes(b);
  });
  b.at(HALF, 0, 1.15, -Math.PI / 2, () => {
    b.box(0, 1.22, 0.015, 0.95, 0.66, 0.03, { hex: 0xb98a58 });
    b.panel(-0.27, 1.32, 0.033, 0.3, 0.3, { region: 'noteOne' });
    b.panel(0.05, 1.46, 0.034, 0.27, 0.27, { region: 'noteTwo' });
    b.panel(0.31, 1.29, 0.033, 0.27, 0.27, { region: 'noteThree' });
  });
  addBicycle(b, 0.86, 2.75);
  b.tin(0.4, 0, 2.5, 0.12, 0.13, 0.46, { hex: 0x77888c }, { sides: 9, top: { hex: 0x22282a } });
  b.box(0.38, 0.4, 2.5, 0.03, 0.42, 0.03, { hex: 0xc8553d });
  b.box(0.44, 0.4, 2.53, 0.03, 0.36, 0.03, { hex: 0x34414a });

  // -- The landing: a window on the yards, somebody else's door, and a lamp that needs seeing to -
  b.at(0, STOREY, d, Math.PI, () => {
    addPane(b, { x: 0, y: 0.98, w: 1.35, h: 1.35 }, { night, trim: TRIM, random });
  });
  b.at(-HALF, STOREY, 7.42, Math.PI / 2, () => {
    addDoor(b, 0x4b6f8a, 0.9, 2.1, 1);
  });
  b.box(-1.02, STOREY + 0.018, 7.42, 0.42, 0.016, 0.66, { hex: 0x6e5b41 });
  for (const [z, hex] of [
    [6.95, 0xe7e2d6],
    [7.02, 0xe7e2d6],
  ] as const) {
    b.box(-1.24, STOREY + 0.018, z - 0.06, 0.26, 0.09, 0.055, { hex });
  }
  const pot = (x: number, y: number, z: number): void => {
    b.tin(x, y, z, 0.1, 0.14, 0.22, { hex: 0xb7643f }, { sides: 9, top: { hex: 0x3b2a20 } });
    for (let i = 0; i < 9; i += 1) {
      const a = i * 2.399;
      const lean = 0.09 + (i % 4) * 0.05;
      const tip: Point = [
        x + Math.sin(a) * lean * 1.9,
        y + 0.62 - lean,
        z + Math.cos(a) * lean * 1.9,
      ];
      const l: Point = [
        x + Math.sin(a) * lean + Math.cos(a) * 0.05,
        y + 0.42,
        z + Math.cos(a) * lean - Math.sin(a) * 0.05,
      ];
      const r: Point = [
        x + Math.sin(a) * lean - Math.cos(a) * 0.05,
        y + 0.42,
        z + Math.cos(a) * lean + Math.sin(a) * 0.05,
      ];
      const hex = i % 2 === 0 ? 0x5d9a55 : 0x477f4a;
      b.triangle([x, y + 0.2, z], l, r, { hex });
      b.triangle([x, y + 0.2, z], r, l, { hex });
      b.triangle(l, tip, r, { hex });
      b.triangle(r, tip, l, { hex });
    }
  };
  pot(1.14, STOREY + 0.01, 7.9);
  pot(-1.14, TOP_M + 0.01, 1.85);

  // -- Home --------------------------------------------------------------------------------------
  b.at(LANE_X, TOP_M, 0, 0, () => {
    addDoor(b, 0x2f6f8c, 0.94, 2.12, -1);
    // Somebody is in, or has left the light on: it is one's own.
    b.panel(0, 0.004, 0.03, 0.9, 0.02, { hex: 0xffd98a, glow: 1.3 });
  });
  b.box(LANE_X, TOP_M + 0.018, 0.48, 0.84, 0.02, 0.5, { hex: 0xb9925a });
  b.box(LANE_X, TOP_M + 0.038, 0.48, 0.5, 0.004, 0.08, { hex: 0x7a4c2c });
  b.at(-LANE_X, TOP_M, 0, 0, () => {
    b.box(0, 1.3, 0.02, 0.66, 0.5, 0.04, { hex: IRON });
    b.panel(0, 1.33, 0.042, 0.6, 0.44, { hex: 0xf4a95b, glow: 0.9 });
    b.panel(0, 1.33, 0.043, 0.6, 0.2, { hex: 0x2f5d7c, glow: 0.9 });
    b.panel(0.14, 1.53, 0.044, 0.11, 0.11, { hex: 0xffe6a8, glow: 1 });
  });

  // -- Lamps -------------------------------------------------------------------------------------
  const shade = (y: number, z: number, topY: number): void => {
    b.box(0, y + 0.2, z, 0.02, topY - y - 0.2, 0.02, { hex: IRON });
    b.tin(0, y, z, 0.2, 0.05, 0.2, { hex: 0xe9dfc6 }, { sides: 10, top: null });
    b.tin(
      0,
      y - 0.03,
      z,
      0.07,
      0.09,
      0.08,
      { hex: 0xffe9b8, glow: 1.3 },
      {
        sides: 8,
        under: { hex: 0xffe9b8, glow: 1.35 },
      },
    );
  };
  shade(3.7, 1.1, TOP_M - 0.2);
  shade(TOP_M + 2.25, 1.1, h);
  b.shining(() => {
    b.tin(
      0,
      STOREY + 2.62,
      7.5,
      0.05,
      0.075,
      0.13,
      { hex: 0xffe9b8, glow: 1.4 },
      {
        sides: 8,
        under: { hex: 0xffe9b8, glow: 1.4 },
      },
    );
  });
  b.box(0, STOREY + 2.75, 7.5, 0.02, h - STOREY - 2.75, 0.02, { hex: IRON });

  const built = b.finish();
  const walls: Blocker[] = [];
  return {
    body: built.body,
    light: (boost, warmth) => {
      built.light(boost, warmth);
    },
    room: {
      id: 'home-stairs',
      floorAt(x, z) {
        const y = stairFloorAt(x - origin.x, z - origin.z, feet() - origin.y);
        return y === null ? null : origin.y + y;
      },
      get blockers() {
        return solids(origin, Math.max(0, feet() - origin.y), walls);
      },
      nearM: 0.12,
      armClear: (from, to) =>
        armThrough(from, to, (x, y, z) => isStairAir(x - origin.x, y - origin.y, z - origin.z)),
    },
  };
}
