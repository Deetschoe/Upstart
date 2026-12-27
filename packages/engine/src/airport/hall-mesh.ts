/**
 * The terminal, drawn. Everything indoors is painted as a lit sign is, so the hall stays bright
 * at three in the morning, which is when most of these flights are delayed until.
 */

import {
  ARCH, BACK_ROOMS, BELT, BENCHES, CHECK, DESKS, DESK_A, DOOR_HALF, GATE_DESK, GLASS_WALLS, HALL, KIOSKS,
  PODIUM, RIDE_STAND, roofAt, ROPES, SANDWICHES, SHOPS, TUNNEL, worldX, worldZ, type Box,
} from './hall-plan.js'; // prettier-ignore
import { Shape, SKIN } from './shape.js';
import { panel, writeOn } from './signs.js';
import { DOOR_Z, FLOOR_Y, FRONT_X } from './site.js';

const WHITE = 0xf1efe9;
const WALL = 0xdcd8cd;
const STEEL = 0x9aa3a8;
const DARK = 0x23282e;
const TEAL = 0x2f7f86;
const WAY = 0xf2c230;
const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;

export const FLIGHTS: readonly {
  readonly code: string;
  readonly to: string;
  readonly status: string;
}[] = Object.freeze([
  { code: 'KA 001', to: 'TOKYO', status: 'DELAYED: FOG' },
  { code: 'KA 014', to: 'NEW YORK', status: 'DELAYED: FOG' },
  { code: 'KA 089', to: 'PARIS', status: 'FOG, BUT CHIC' },
  { code: 'KA 110', to: 'MEXICO CITY', status: 'DELAYED: KARL' },
  { code: 'KA 300', to: 'HONOLULU', status: 'SUNNY THERE' },
  { code: 'KA 405', to: 'LOS ANGELES', status: 'WHY' },
  { code: 'KA 996', to: 'SHENZHEN', status: 'CREW WORKING' },
]);

export function newHallShape(): Shape {
  return new Shape(FRONT_X, FLOOR_Y, DOOR_Z);
}

/** A box from the plan, standing on the floor. */
function stand(
  shape: Shape,
  plan: Box,
  hex: number,
  skin: number = SKIN.sign,
  y = 0,
  high = plan.high - y,
): void {
  shape.box(
    worldX((plan.a0 + plan.a1) / 2), FLOOR_Y + y, worldZ((plan.b0 + plan.b1) / 2),
    plan.a1 - plan.a0, high, plan.b1 - plan.b0, hex, skin,
  ); // prettier-ignore
}

/** A small box anywhere in the hall, by its middle and its foot. */
function put(
  shape: Shape,
  a: number,
  y: number,
  b: number,
  wide: number,
  high: number,
  deep: number,
  hex: number,
  skin: number = SKIN.sign,
  turn = 0,
  base = false,
): void {
  // prettier-ignore
  shape.box(worldX(a), FLOOR_Y + y, worldZ(b), wide, high, deep, hex, skin, turn, base);
}

function sign(
  shape: Shape,
  lines: readonly string[],
  a: number,
  y: number,
  b: number,
  wide: number,
  high: number,
  facing: number,
  board: number,
  ink: number,
): void {
  // prettier-ignore
  panel(shape, lines, worldX(a), FLOOR_Y + y, worldZ(b), wide, high, facing, board, ink, 0.18);
}

function label(
  shape: Shape,
  text: string,
  a: number,
  y: number,
  b: number,
  size: number,
  facing: number,
  ink: number,
): void {
  // prettier-ignore
  writeOn(shape, text, worldX(a), FLOOR_Y + y, worldZ(b), size, facing, ink);
}

/** What can be seen from the road: walls, roof, name. */
export function* drawShell(shape: Shape): Generator<void> {
  const { deep, half, wingHalf, wingHigh } = HALL;
  for (const side of [-1, 1]) {
    const b0 = side < 0 ? -wingHalf : half;
    const b1 = side < 0 ? -half : wingHalf;
    const y1 = FLOOR_Y + wingHigh;
    const [x0, x1, z0, z1] = [worldX(0), worldX(deep), worldZ(b0), worldZ(b1)];
    shape.box(
      (x0 + x1) / 2,
      FLOOR_Y,
      (z0 + z1) / 2,
      deep,
      wingHigh,
      wingHalf - half,
      WHITE,
      SKIN.plain,
    );
    // Long bands of window, which is what an office above a baggage hall looks like.
    const across = (z0 + z1) / 2;
    const wide = wingHalf - half - 4;
    for (const y of [1.4, 5.4]) {
      shape.box(x0 - 0.06, FLOOR_Y + y, across, 0.12, 2.4, wide, 0x5d7f8c, SKIN.sign);
      shape.box(x1 + 0.06, FLOOR_Y + y, across, 0.12, 2.4, wide, 0x5d7f8c, SKIN.sign);
      for (let n = 1; n < 11; n += 1) {
        const z = across - wide / 2 + (wide * n) / 11;
        shape.box(x0 - 0.1, FLOOR_Y + y, z, 0.2, 2.4, 0.16, WHITE);
      }
      shape.box(
        (x0 + x1) / 2,
        FLOOR_Y + y,
        side < 0 ? z0 - 0.06 : z1 + 0.06,
        deep - 8,
        2.4,
        0.12,
        0x5d7f8c,
        SKIN.sign,
      );
    }
    shape.box(
      (x0 + x1) / 2,
      y1,
      across,
      deep + 1.2,
      0.5,
      wingHalf - half + 0.8,
      0xc9cfd0,
      SKIN.plain,
      0,
      true,
    );
    for (const a of [18, 44, 70]) shape.box(worldX(a), y1 + 0.5, across, 6, 2.2, 9, STEEL);
  }
  yield;
  // The roof is one long wing. Its underside is what you look up at.
  const steps = 22;
  const from = -9;
  const to = deep + 4;
  const reach = half + 1;
  for (let n = 0; n < steps; n += 1) {
    const a0 = from + ((to - from) * n) / steps;
    const a1 = from + ((to - from) * (n + 1)) / steps;
    const y0 = FLOOR_Y + roofAt(a0);
    const y1 = FLOOR_Y + roofAt(a1);
    const t = 0.7;
    const [x0, x1, z0, z1] = [worldX(a0), worldX(a1), worldZ(-reach), worldZ(reach)];
    shape.quad([x0, y0 + t, z1], [x1, y1 + t, z1], [x1, y1 + t, z0], [x0, y0 + t, z0], 0xd9dfe0);
    shape.quad(
      [x0, y0, z0],
      [x1, y1, z0],
      [x1, y1, z1],
      [x0, y0, z1],
      n % 2 === 0 ? 0xf4f2ec : 0xe6e3da,
      SKIN.sign,
    );
    shape.quad([x0, y0, z1], [x1, y1, z1], [x1, y1 + t, z1], [x0, y0 + t, z1], WHITE);
    shape.quad([x1, y1, z0], [x0, y0, z0], [x0, y0 + t, z0], [x1, y1 + t, z0], WHITE);
    // Between the wings' tops and the roof.
    if (a0 >= 0 && a1 <= deep + 1) {
      for (const side of [-1, 1]) {
        const z = worldZ(side * half);
        const low = FLOOR_Y + wingHigh;
        const walls: readonly [number, number] = side < 0 ? [x0, x1] : [x1, x0];
        const tops: readonly [number, number] = side < 0 ? [y0, y1] : [y1, y0];
        shape.quad(
          [walls[0], low, z],
          [walls[1], low, z],
          [walls[1], tops[1], z],
          [walls[0], tops[0], z],
          0xcfd9da,
          SKIN.sign,
        );
        shape.quad(
          [walls[1], low, z],
          [walls[0], low, z],
          [walls[0], tops[0], z],
          [walls[1], tops[1], z],
          0xcfd9da,
          SKIN.sign,
        );
      }
    }
  }
  const lip = FLOOR_Y + roofAt(from);
  shape.quad([worldX(from), lip, worldZ(-reach)], [worldX(from), lip, worldZ(reach)], [worldX(from), lip + 0.7, worldZ(reach)], [worldX(from), lip + 0.7, worldZ(-reach)], WHITE); // prettier-ignore
  const tail = FLOOR_Y + roofAt(to);
  shape.quad([worldX(to), tail, worldZ(reach)], [worldX(to), tail, worldZ(-reach)], [worldX(to), tail + 0.7, worldZ(-reach)], [worldX(to), tail + 0.7, worldZ(reach)], WHITE); // prettier-ignore
  writeOn(
    shape,
    'SAN FRANCISCO INTERNATIONAL',
    worldX(from) + 0.6,
    lip + 0.9,
    worldZ(0),
    2.1,
    WEST,
    0x2a8494,
  );
  yield;
  // Glazing bars, front and back. The glass itself is its own mesh.
  for (const [a, face] of [
    [0, -1],
    [deep, 1],
  ] as const) {
    // prettier-ignore
    const top = roofAt(a);
    for (let n = 0; n <= 16; n += 1) {
      const b = -half + n * 4;
      if (a === 0 && b === 0)
        put(shape, a, 3.4, b, 0.22, top - 3.4, 0.16, STEEL, SKIN.plain, 0, true);
      else put(shape, a, 0, b, 0.22, top, 0.16, STEEL, SKIN.plain);
    }
    for (const y of [3.4, 7]) put(shape, a, y, 0, 0.18, 0.14, half * 2, STEEL, SKIN.plain, 0, true);
    if (a !== 0) put(shape, a, 0, 0, 0.3, 0.5, half * 2, STEEL, SKIN.plain);
    else {
      for (const side of [-1, 1]) {
        const long = half - DOOR_HALF;
        put(shape, a, 0, side * (DOOR_HALF + long / 2), 0.3, 0.4, long, STEEL, SKIN.plain);
        put(shape, a, 0, side * DOOR_HALF, 0.3, 3.4, 0.2, DARK, SKIN.plain);
      }
    }
    if (face < 0) sign(shape, ['DEPARTURES'], -0.4, 3.62, 0, 11, 1.3, WEST, 0x14323d, WHITE);
  }
}

export function drawGlass(shape: Shape): void {
  const pane = (a: number, y0: number, y1: number, b0: number, b1: number): void => {
    const x = worldX(a);
    shape.quad(
      [x, FLOOR_Y + y0, worldZ(b0)],
      [x, FLOOR_Y + y0, worldZ(b1)],
      [x, FLOOR_Y + y1, worldZ(b1)],
      [x, FLOOR_Y + y1, worldZ(b0)],
      WHITE,
    );
    shape.quad(
      [x, FLOOR_Y + y0, worldZ(b1)],
      [x, FLOOR_Y + y0, worldZ(b0)],
      [x, FLOOR_Y + y1, worldZ(b0)],
      [x, FLOOR_Y + y1, worldZ(b1)],
      WHITE,
    );
  };
  const { half, deep } = HALL;
  pane(0, 0, roofAt(0), -half, -DOOR_HALF);
  pane(0, 0, roofAt(0), DOOR_HALF, half);
  pane(0, 3.4, roofAt(0), -DOOR_HALF, DOOR_HALF);
  pane(deep, 0, roofAt(deep), -half, half);
  for (const wall of GLASS_WALLS) pane((wall.a0 + wall.a1) / 2, 0, wall.high, wall.b0, wall.b1);
}

/** Everything behind the glass. Only drawn when somebody is close enough to look in. */
export function* drawInside(shape: Shape): Generator<void> {
  const { deep, half, security, gates, partition } = HALL;
  // Terrazzo, in slabs of two near whites, with a darker border along the walls.
  for (let a = 0; a < deep; a += 4) {
    for (let b = -half; b < half; b += 4) {
      const odd = (a + b + half) % 8 === 0;
      const rim = b === -half || b === half - 4;
      const carpet = a >= 68 && !rim;
      const hex = carpet ? (odd ? 0x3f5f73 : 0x456a7e) : rim ? 0xa9a79f : odd ? 0xd2cfc6 : 0xc5c2b9;
      shape.slab(
        worldX(a),
        worldX(Math.min(deep, a + 4)),
        worldZ(b),
        worldZ(b + 4),
        FLOOR_Y + 0.02,
        hex,
        SKIN.sign,
      );
    }
  }
  // The yellow line everybody is told to follow.
  const line = (a0: number, a1: number, b0: number, b1: number): void => {
    shape.slab(worldX(a0), worldX(a1), worldZ(b0), worldZ(b1), FLOOR_Y + 0.05, WAY, SKIN.sign);
  };
  line(2, 39.5, 3.4, 3.7);
  line(39.2, 39.5, -0.6, 3.4);
  line(39.5, 53, -0.6, -0.3);
  line(55, 84, -0.6, -0.3);
  yield;

  // --- Walls ---------------------------------------------------------------------------------
  for (const side of [-1, 1]) {
    put(shape, deep / 2, 0, side * (half - 0.1), deep, HALL.wingHigh, 0.2, WALL);
    put(shape, deep / 2, 0, side * (half - 0.24), deep, 0.35, 0.1, 0x6b7378);
  }
  for (const room of BACK_ROOMS) {
    stand(shape, room, WALL);
    // Stands a little proud of the wall, or the two flicker against each other.
    const { a0, a1, b0, b1 } = room;
    put(shape, (a0 + a1) / 2, 0, (b0 + b1) / 2, a1 - a0 + 0.1, 0.35, b1 - b0 + 0.1, 0x6b7378);
  }
  for (const [a, b0, b1] of [
    [security, 20, 28],
    [gates, 20, 28],
    [security, -13, 9],
    [gates, -13, 9],
  ] as const) {
    // prettier-ignore
    put(shape, a + (a === security ? 0.25 : -0.25), 3.3, (b0 + b1) / 2, 0.5, partition - 3.3, b1 - b0, TEAL, SKIN.sign, 0, true);
  }
  label(shape, 'SECURITY', security - 0.05, 3.7, -2, 0.85, WEST, WHITE);
  label(shape, 'EXIT ONLY. EMOTIONALLY TOO', security - 0.05, 3.95, 24, 0.27, WEST, WHITE);
  label(shape, 'WAY OUT', gates + 0.05, 3.8, 24, 0.75, EAST, WHITE);
  label(shape, 'NO WAY BACK. OK, ONE WAY', gates + 0.05, 3.95, -2, 0.5, EAST, WHITE);
  // Lights in long rows, hung from the roof.
  for (const b of [-24, -12, 12, 24]) {
    for (let a = 6; a < deep; a += 10) {
      put(shape, a, roofAt(a) - 1.4, b, 5.4, 0.14, 0.5, 0xfff6de, SKIN.sign, 0, true);
    }
  }
  yield;

  // --- Check-in ----------------------------------------------------------------------------------
  put(shape, 35.3, 0, -21.3, 0.6, 7.4, 21.4, 0x24505f);
  label(shape, 'KARL AIR', 34.95, 5.15, -21.3, 1.5, WEST, WHITE);
  label(shape, 'WE WAIT WITH YOU', 34.95, 4.2, -21.3, 0.5, WEST, 0xa9d5dc);
  put(shape, 33, 0, -10.9, 5.2, 1.12, 0.6, 0x24505f);
  for (const { b, sign: lines } of DESKS) {
    const open = lines[0] === 'OPEN';
    put(shape, DESK_A + 0.5, 0, b, 1, 1.02, 3.2, open ? TEAL : 0x7f8a8e);
    put(shape, DESK_A + 0.45, 1.02, b, 1.2, 0.1, 3.4, WHITE, SKIN.sign, 0, true);
    put(shape, DESK_A + 0.62, 1.12, b + 0.9, 0.08, 0.5, 0.7, DARK);
    put(shape, DESK_A + 0.5, 1.9, b - 1.5, 0.08, 1.2, 0.08, STEEL);
    put(shape, DESK_A + 0.5, 1.12, b - 1.5, 0.08, 0.9, 0.08, STEEL);
    sign(shape, lines, DESK_A + 0.5, 2.7, b, 3.2, 0.95, WEST, open ? 0x2f8f5b : 0x59636a, WHITE);
    // Scales for the bags, which lie.
    put(shape, DESK_A - 0.2, 0, b + 2.05, 1.6, 0.35, 0.7, DARK);
  }
  yield;
  for (const { a, b } of KIOSKS) {
    put(shape, a + 0.3, 0, b, 0.4, 1.05, 0.5, 0x4c565c);
    put(shape, a + 0.27, 1.05, b, 0.24, 0.62, 0.86, 0x2b3338, SKIN.sign, 0, true);
    put(shape, a + 0.13, 1.12, b, 0.06, 0.48, 0.74, 0x9fdbe2);
    label(shape, 'TICKETS', a + 0.09, 1.42, b, 0.085, WEST, 0x14323d);
    label(shape, 'TAP HERE', a + 0.09, 1.24, b, 0.07, WEST, 0x14323d);
  }
  // The departures board, in sight of the doors but not over the way to security: its underside
  // passing above the camera reads as a black hole in the ceiling.
  const boardA = 25;
  const boardB = 13.4;
  put(shape, boardA, 4, boardB, 0.4, 4.9, 13.6, 0x11161b, SKIN.sign, 0, true);
  put(shape, boardA, 3.86, boardB, 0.5, 0.14, 13.8, TEAL, SKIN.sign, 0, true);
  for (const b of [-5, 5]) put(shape, boardA, 8.9, boardB + b, 0.12, 6, 0.12, STEEL);
  label(shape, 'DEPARTURES', boardA - 0.25, 8.25, boardB, 0.46, WEST, WAY);
  FLIGHTS.forEach((flight, n) => {
    const y = 7.55 - n * 0.55;
    const size = 0.31;
    const cell = (text: string, from: number, ink: number): void => {
      const wide = (text.length * 5.8 * size) / 6;
      label(shape, text, boardA - 0.25, y, boardB - 6.4 + from + wide / 2, size, WEST, ink);
    };
    cell(flight.code, 0, 0xf4f1e8);
    cell(flight.to, 2.7, 0xf4f1e8);
    cell(flight.status, 7.4, n === 4 ? 0x8fe3a0 : 0xffb547);
  });
  yield;
  for (const { a0, a1, name, line: sub } of SHOPS) {
    const mid = (a0 + a1) / 2;
    const wide = a1 - a0;
    put(shape, mid, 0, 30.3, wide, 4.4, 3.4, 0xb9a98f);
    put(shape, mid, 3.3, 28.52, wide, 1.1, 0.16, 0x3b2f2a);
    for (let y = 0.1; y < 3.2; y += 0.26) put(shape, mid, y, 28.56, wide - 1, 0.2, 0.08, 0x9ea4a6);
    label(shape, name, mid, 3.55, 28.42, 0.58, Math.PI, 0xffe3a8);
    sign(shape, [sub], mid, 1.5, 28.42, wide - 3, 0.55, Math.PI, WHITE, DARK);
  }
  yield;
  for (const bench of BENCHES) {
    const midA = (bench.a0 + bench.a1) / 2;
    const long = bench.b1 - bench.b0;
    put(shape, midA, 0.38, (bench.b0 + bench.b1) / 2, 1.4, 0.1, long, 0x35424a, SKIN.sign, 0, true);
    put(shape, midA, 0.45, (bench.b0 + bench.b1) / 2, 0.12, 0.5, long, TEAL, SKIN.sign, 0, true);
    for (const b of [bench.b0 + 0.4, bench.b1 - 0.4]) put(shape, midA, 0, b, 1.1, 0.38, 0.1, STEEL);
    // An armrest between every two seats, so that nobody lies down.
    for (let b = bench.b0 + 1; b < bench.b1; b += 1)
      put(shape, midA, 0.48, b, 1.2, 0.2, 0.06, STEEL);
  }
  for (const run of ROPES) {
    for (let n = 0; n + 1 < run.length; n += 1) {
      const p = run[n];
      const q = run[n + 1];
      if (p === undefined || q === undefined) continue;
      const posts = Math.max(1, Math.round((q[0] - p[0]) / 2));
      for (let post = 0; post <= posts; post += 1) {
        const a = p[0] + ((q[0] - p[0]) * post) / posts;
        put(shape, a, 0, p[1], 0.32, 0.04, 0.32, DARK);
        put(shape, a, 0, p[1], 0.07, 0.98, 0.07, STEEL);
      }
      put(
        shape,
        (p[0] + q[0]) / 2,
        0.84,
        p[1],
        q[0] - p[0],
        0.07,
        0.03,
        0xb0332c,
        SKIN.sign,
        0,
        true,
      );
    }
  }
  // Public art. It cost more than the building.
  const cloud = (a: number, y: number, b: number, size: number): void => {
    for (const [da, dy, db, s] of [
      [0, 0, 0, 1],
      [1.1, -0.1, 0.5, 0.75],
      [-1.1, -0.15, -0.4, 0.8],
      [0.3, 0.5, -0.8, 0.65],
      [-0.3, 0.45, 0.8, 0.6],
    ] as const) {
      // prettier-ignore
      blob(shape, worldX(a + da * size), FLOOR_Y + y + dy * size, worldZ(b + db * size), s * size, 0xf7f8fa);
    }
    put(shape, a, y + size * 0.8, b, 0.03, 14 - y - size, 0.03, STEEL);
  };
  cloud(10, 7, -16, 1.9);
  cloud(15, 8.6, -23, 1.3);
  cloud(6, 8.8, -9, 1.1);
  put(shape, 10, 0, -16, 1, 1.05, 0.5, DARK);
  sign(
    shape,
    ['KARL, 2017', 'WATER ON AIR. NOT FOR SALE'],
    9.4,
    1.05,
    -16,
    2.6,
    0.6,
    WEST,
    WHITE,
    DARK,
  );
  yield;

  // --- Security ------------------------------------------------------------------------------------
  stand(shape, PODIUM, 0x2a3c63);
  put(shape, 43.8, 1.15, -3, 0.9, 0.08, 1.3, WHITE, SKIN.sign, 0, true);
  sign(
    shape,
    ['HAVE YOUR PASS READY', 'SHOES ON. ACTUALLY, OFF', 'ACTUALLY, ON'],
    45.4,
    2.7,
    -4.2,
    4.2,
    1.5,
    WEST,
    0x2a3c63,
    WHITE,
  );
  put(
    shape,
    (BELT.a0 + BELT.a1) / 2,
    0.35,
    4.8,
    BELT.a1 - BELT.a0,
    0.5,
    1.2,
    STEEL,
    SKIN.sign,
    0,
    true,
  );
  put(shape, (BELT.a0 + BELT.a1) / 2, 0.86, 4.8, BELT.a1 - BELT.a0 - 0.1, 0.03, 0.9, DARK);
  for (let a = BELT.a0 + 0.5; a < BELT.a1; a += 2.2)
    put(shape, a, 0, 4.8, 0.14, 0.4, 0.9, 0x59636a);
  for (const [b, wide] of [
    [3.95, 0.3],
    [5.65, 0.3],
  ] as const)
    put(shape, 54.1, 0, b, 3, 1.9, wide, 0xc7cdd0);
  put(shape, 54.1, 1.35, 4.8, 3, 0.55, 2, 0xc7cdd0, SKIN.sign, 0, true);
  label(shape, 'BURRITO-VISION', 54.1, 1.52, 3.76, 0.2, Math.PI, DARK);
  for (const a of [TUNNEL.a0, TUNNEL.a1]) put(shape, a, 0.9, 4.8, 0.04, 0.45, 1.3, 0x14181c);
  for (const [a, b] of [
    [48.6, 4.8],
    [50, 4.8],
    [57.4, 4.8],
    [59, 4.8],
  ] as const) {
    put(shape, a, 0.89, b, 0.9, 0.05, 0.7, 0xb9bfc2);
    for (const side of [-1, 1]) {
      put(shape, a, 0.89, b + side * 0.34, 0.9, 0.16, 0.04, 0xb9bfc2);
      put(shape, a + side * 0.44, 0.89, b, 0.04, 0.16, 0.7, 0xb9bfc2);
    }
  }
  // Somebody else's things, still coming out of the other end.
  put(shape, 57.4, 0.95, 4.75, 0.42, 0.34, 0.3, 0xc9583a);
  put(shape, 59, 0.94, 4.9, 0.5, 0.05, 0.36, 0x9aa3a8);
  sign(
    shape,
    ['LAPTOPS OUT', 'LAPTOPS IN', 'ASK AGAIN IN AN HOUR'],
    48.6,
    2.3,
    8.86,
    4,
    1.7,
    Math.PI,
    0x2a3c63,
    WHITE,
  );
  for (const b of [ARCH.b0 - 0.16, ARCH.b1 + 0.16]) {
    put(shape, ARCH.a, 0, b, 0.7, 2.35, 0.32, 0xe4e7e8);
    put(shape, ARCH.a, 0.4, b + (b < 0 ? 0.17 : -0.17), 0.5, 1.6, 0.02, 0x8fe3a0);
  }
  put(shape, ARCH.a, 2.35, 0, 0.7, 0.36, 2.64, 0xe4e7e8, SKIN.sign, 0, true);
  label(shape, 'THINK LIGHT THOUGHTS', ARCH.a - 0.37, 2.46, 0, 0.13, WEST, DARK);
  for (const b of [CHECK.b0, CHECK.b1]) put(shape, CHECK.a, 0, b, 0.2, 2.6, 0.14, STEEL);
  yield;

  // --- The gate --------------------------------------------------------------------------------------
  stand(shape, GATE_DESK, TEAL, SKIN.sign, 0, 1.02);
  put(shape, 80.85, 1.02, -8, 1.2, 0.1, 3.8, WHITE, SKIN.sign, 0, true);
  put(shape, 80.9, 1.12, -9.2, 0.35, 0.22, 0.3, 0x8fe3a0);
  put(shape, 85.4, 3.5, -8, 0.3, 3.1, 11, 0x11161b, SKIN.sign, 0, true);
  label(shape, 'GATE A1   ALL FLIGHTS', 85.2, 5.85, -8, 0.42, WEST, WAY);
  label(shape, 'DELAYED: FOG', 85.2, 4.95, -8, 0.62, WEST, 0xffb547);
  label(shape, 'NEW TIME: LATER', 85.2, 4.2, -8, 0.42, WEST, 0xf4f1e8);
  label(shape, 'BOARDING GROUP: VIBES', 85.2, 3.7, -8, 0.24, WEST, 0xa9d5dc);
  // The door to the jet bridge. Locked, warmly.
  put(shape, 85.6, 0, -15.5, 0.4, 3, 3.4, 0x24505f);
  sign(shape, ['A1'], 85.3, 1.9, -15.5, 1.4, 0.9, WEST, WAY, DARK);
  put(shape, 85.36, 1, -14.3, 0.06, 0.12, 0.4, STEEL);
  stand(shape, SANDWICHES, 0xb9a98f);
  put(shape, SANDWICHES.a1 + 0.1, 2.5, -25, 0.16, 0.9, 10, 0x3b2f2a);
  for (let y = 0.1; y < 2.4; y += 0.26)
    put(shape, SANDWICHES.a1 + 0.06, y, -25, 0.08, 0.2, 9, 0x9ea4a6);
  label(shape, 'SANDWICH $24', SANDWICHES.a1 + 0.22, 2.7, -25, 0.5, EAST, 0xffe3a8);
  sign(shape, ['SHUT. IT WAS THE $24'], SANDWICHES.a1 + 0.2, 1.3, -25, 5, 0.5, EAST, WHITE, DARK);
  stand(shape, RIDE_STAND, 0x2b3a44);
  sign(
    shape,
    ['HOME', 'WAYMORE OR BART', 'BOTH LEAVE NOW'],
    RIDE_STAND.a1 + 0.1,
    0.7,
    16,
    2.5,
    1.5,
    EAST,
    0x9fdbe2,
    0x14323d,
  );
  sign(shape, ['QUIET AREA', 'NO PITCHING'], 78.5, 2.4, -31.7, 5, 1.6, 0, 0x24505f, WHITE);
  sign(
    shape,
    ['LOUNGE', 'FOUNDERS WITH REVENUE ONLY'],
    74,
    2.2,
    31.7,
    7,
    1.8,
    Math.PI,
    DARK,
    0xffe3a8,
  );
}

/** A lumpy stone of fog: an octahedron, cut once. */
function blob(shape: Shape, x: number, y: number, z: number, size: number, hex: number): void {
  const ring = 7;
  const at = (n: number, level: number): readonly [number, number, number] => {
    const tilt = [0.62, 1, 0.55][level] ?? 1;
    const angle = ((n + level * 0.5) / ring) * Math.PI * 2;
    return [
      x + Math.sin(angle) * size * tilt,
      y + (level - 1) * size * 0.55,
      z + Math.cos(angle) * size * tilt,
    ];
  };
  for (let n = 0; n < ring; n += 1) {
    for (let level = 0; level < 2; level += 1) {
      shape.quad(
        at(n, level),
        at(n + 1, level),
        at(n + 1, level + 1),
        at(n, level + 1),
        hex,
        SKIN.sign,
      );
    }
    shape.tri(at(n, 2), at(n + 1, 2), [x, y + size * 0.85, z], hex, SKIN.sign);
    shape.tri(at(n + 1, 0), at(n, 0), [x, y - size * 0.8, z], hex, SKIN.sign);
  }
}

/** One leaf of the front doors, drawn round its own middle. */
export function drawLeaf(shape: Shape): void {
  const wide = DOOR_HALF;
  shape.box(0, 0.02, 0, 0.1, 0.22, wide, STEEL, SKIN.plain);
  shape.box(0, 3.1, 0, 0.1, 0.2, wide, STEEL, SKIN.plain, 0, true);
  for (const side of [-1, 1])
    shape.box(0, 0.02, side * (wide / 2 - 0.07), 0.1, 3.26, 0.14, STEEL, SKIN.plain);
  shape.box(0, 1.25, 0, 0.05, 0.14, wide - 0.2, TEAL, SKIN.sign, 0, true);
}
