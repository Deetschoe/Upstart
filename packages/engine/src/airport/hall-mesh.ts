/**
 * A terminal from inside, in its own plan. Everything indoors is painted as a lit sign is, so
 * that the halls are as bright at three in the morning as they are at noon.
 */

import { arrivalsAt } from './arrivals.js';
import {
  blob, board, BOARD, DARK, FACES_DOOR, FACES_IN, FACES_LEFT, FACES_RIGHT, label, lineLong, planShape, put, stand, STEEL,
  WALL, WHITE, YELLOW,
} from './draw.js'; // prettier-ignore
import {
  airlinesOf,
  boardOf,
  clockOf,
  minuteOf,
  serviceAt,
  SERVICES,
  servicesFrom,
  type Departure,
} from './flights.js';
import {
  ARCH, backRoomsOf, BAR, BELT, benchesOf, CAFE, CHECK, DESK_A, DESKS, gateDesk, KIOSKS, OPEN_DESK, pierShops, PODIUM,
  RIDE_STAND, ROOF_LIFT_A, ropesOf, SHOP_FRONTS, TRAIN_LIFT_A, TUNNEL, type Rope,
} from './hall-plan.js'; // prettier-ignore
import { drawClaim, drawClaimBoards, drawCrewDoor } from './claim-mesh.js';
import { drawCases, drawYoga } from './museum.js';
import { passengersOf } from './passengers.js';
import { SKIN, type Shape } from './shape.js';
import type { TerminalId } from './site.js';
import {
  atGate, BRIDGE, HALL, headingOut, PIER_HIGH, roofAt, wallsOf, type Box, type Gate, type Terminal,
} from './terminals.js'; // prettier-ignore

/** What makes one hall not the next: its carpet, its walls, and what hangs from its roof. */
interface Manner {
  readonly main: number;
  readonly carpet: readonly [number, number];
  readonly art: readonly number[];
}

const MANNERS: Readonly<Record<TerminalId, Manner>> = Object.freeze({
  intlA: { main: 0x9a5a2c, carpet: [0x7a5a48, 0x836250], art: [0xd9903d, 0xf0c35a, 0xc65b2e] },
  t1: { main: 0xb8452f, carpet: [0x6d4350, 0x774b58], art: [0xd8402f, 0xef8b2c, 0xf6cf3a, 0x4a9d57, 0x2f6fb8, 0x7a4fa8] },
  t2: { main: 0x2f7f86, carpet: [0x3f5f73, 0x456a7e], art: [0xf7f8fa, 0xe3ecef, 0xcfe0e6] },
  t3: { main: 0x2c4f86, carpet: [0x3d4a63, 0x44536e], art: [0x6fc3d8, 0x3b7fc0, 0xf1efe9] },
  intlG: { main: 0x2f6e4f, carpet: [0x48604f, 0x506a58], art: [0x5fae7f, 0xb9d77c, 0xf1efe9] },
}); // prettier-ignore

const TILE_M = 4;

function floors(shape: Shape, t: Terminal, manner: Manner): void {
  const { gates, half } = HALL;
  const tiles = (f: Box, soft: boolean): void => {
    for (let a = f.a0; a < f.a1 - 0.01; a += TILE_M) {
      for (let b = f.b0; b < f.b1 - 0.01; b += TILE_M) {
        const odd = (Math.round(a / TILE_M) + Math.round((b - f.b0) / TILE_M)) % 2 === 0;
        const hex = soft ? (manner.carpet[odd ? 0 : 1] ?? WALL) : odd ? 0xd2cfc6 : 0xc5c2b9;
        shape.slab(a, Math.min(f.a1, a + TILE_M), b, Math.min(f.b1, b + TILE_M), 0.02, hex, SKIN.sign);
      }
    }
  };
  tiles({ a0: 0, a1: gates, b0: -half, b1: half, high: 0 }, false);
  for (const f of t.floors) {
    tiles(f, true);
    // Hard floor down the middle, where everybody's suitcase goes.
    const isLounge = f.a0 === gates;
    const [midA, midB] = [(f.a0 + f.a1) / 2, (f.b0 + f.b1) / 2];
    if (isLounge) shape.slab(midA - 4, midA + 4, f.b0 + 1, f.b1 - 1, 0.035, 0xd2cfc6, SKIN.sign);
    else shape.slab(f.a0 - 8, f.a1 - 3, midB - 3, midB + 3, 0.035, 0xd2cfc6, SKIN.sign);
  }
} // prettier-ignore

function hallWalls(shape: Shape, t: Terminal, manner: Manner): void {
  const { gates, security, partition } = HALL;
  for (const w of wallsOf(t)) {
    // The solid ones are painted on the inside; past security they are glass.
    if (w.high <= PIER_HIGH) continue;
    const [a, b] = [(w.a0 + w.a1) / 2 - w.outA * 0.28, (w.b0 + w.b1) / 2 - w.outB * 0.28];
    const alongA = w.outB !== 0;
    const long = alongA ? w.a1 - w.a0 : w.b1 - w.b0;
    put(shape, a, 0, b, alongA ? long : 0.16, w.high, alongA ? 0.16 : long, WALL);
    put(shape, a, 0, b, alongA ? long : 0.24, 0.35, alongA ? 0.24 : long, 0x6b7378);
  }
  for (const room of backRoomsOf(t)) {
    stand(shape, room, WALL);
    // Stands a little proud of the wall, or the two flicker against each other.
    const { a0, a1, b0, b1 } = room;
    put(shape, (a0 + a1) / 2, 0, (b0 + b1) / 2, a1 - a0 + 0.1, 0.35, b1 - b0 + 0.1, 0x6b7378);
  }
  for (const [a, b0, b1] of [[security, 20, 28], [gates, 20, 28], [security, -13, 9], [gates, -13, 9]] as const) {
    const at = a + (a === security ? 0.25 : -0.25);
    put(shape, at, 3.3, (b0 + b1) / 2, 0.5, partition - 3.3, b1 - b0, manner.main, SKIN.sign, 0, true);
  }
  const letters = t.letters.join(' ');
  label(shape, `SECURITY   GATES ${letters}`, security - 0.05, 3.7, -2, 0.8, FACES_DOOR);
  label(shape, 'NO ENTRY', security - 0.05, 3.8, 24, 0.6, FACES_DOOR);
  label(shape, 'EXIT', gates + 0.05, 3.7, 24, 0.85, FACES_IN);
  for (const b of [-24, -12, 12, 24]) {
    for (let a = 6; a < HALL.deep; a += 10) {
      put(shape, a, roofAt(a) - 1.4, b, 5.4, 0.14, 0.5, 0xfff6de, SKIN.sign, 0, true);
    }
  }
  // Overhead, on the way in.
  board(shape, ['< CHECK-IN', '^ ALL GATES'], 20, 5.2, -14, 7, 1.9, FACES_DOOR);
  put(shape, 20, 7.1, -14, 0.1, roofAt(20) - 7.1, 0.1, STEEL, SKIN.sign, 0, true);
} // prettier-ignore

function checkIn(shape: Shape, t: Terminal): void {
  const lines = airlinesOf(t.id);
  const spans = lines.length > 1 ? ([[-31.8, -22.9], [-22.9, -10.6]] as const) : ([[-31.8, -10.6]] as const);
  spans.forEach(([b0, b1], n) => {
    const by = lines[n] ?? lines[0];
    if (by === undefined) return;
    const mid = (b0 + b1) / 2;
    put(shape, 35.3, 0, mid, 0.6, 7.4, b1 - b0, by.main);
    put(shape, 34.97, 6.3, mid, 0.08, 0.24, b1 - b0 - 0.6, by.accent, SKIN.sign, 0, true);
    const size = Math.min(1.15, ((b1 - b0 - 1.4) * 6) / (by.name.length * 5.8));
    label(shape, by.name.toUpperCase(), 34.93, 4.6, mid, size, FACES_DOOR);
  });
  put(shape, 33, 0, -10.9, 5.2, 1.12, 0.6, 0x4c565c);
  DESKS.forEach((b, n) => {
    const by = (lines.length > 1 && n < 2 ? lines[0] : lines.at(-1)) ?? null;
    const open = n === OPEN_DESK;
    put(shape, DESK_A + 0.5, 0, b, 1, 1.02, 3.2, by?.main ?? STEEL);
    put(shape, DESK_A + 0.45, 1.02, b, 1.2, 0.1, 3.4, WHITE, SKIN.sign, 0, true);
    put(shape, DESK_A + 0.62, 1.12, b + 0.9, 0.08, 0.5, 0.7, DARK);
    put(shape, DESK_A + 0.5, 1.12, b - 1.5, 0.08, 2, 0.08, STEEL);
    board(shape, [open ? 'TICKETS' : 'BAG DROP'], DESK_A + 0.5, 2.9, b, 2.6, 0.62, FACES_DOOR, open ? 0x2f8f5b : BOARD);
    put(shape, DESK_A - 0.2, 0, b + 2.05, 1.6, 0.35, 0.7, DARK);
  });
  const by = lines[0];
  for (const { a, b } of KIOSKS) {
    put(shape, a + 0.3, 0, b, 0.4, 1.05, 0.5, 0x4c565c);
    put(shape, a + 0.27, 1.05, b, 0.24, 0.62, 0.86, 0x2b3338, SKIN.sign, 0, true);
    put(shape, a + 0.13, 1.12, b, 0.06, 0.48, 0.74, 0x9fdbe2);
    put(shape, a + 0.27, 1.67, b, 0.3, 0.3, 0.86, by?.main ?? BOARD, SKIN.sign, 0, true);
    label(shape, 'TICKETS', a + 0.1, 1.75, b, 0.12, FACES_DOOR);
    label(shape, 'START', a + 0.09, 1.3, b, 0.1, FACES_DOOR, 0x14323d);
  }
} // prettier-ignore

const GOODS: readonly number[] = [0xd8402f, 0xf0c35a, 0x4a9d57, 0x2f6fb8, 0xf1efe9, 0xe07b39];

/** A shop open to one side: lit shelves, a counter, and its name over it. */
function shop(shape: Shape, name: string, plan: Box, facing: number, front: number): void {
  const along = facing === FACES_LEFT || facing === FACES_RIGHT;
  const outA = Math.round(Math.sin(facing));
  const outB = Math.round(Math.cos(facing));
  const [midA, midB] = [(plan.a0 + plan.a1) / 2, (plan.b0 + plan.b1) / 2];
  const long = along ? plan.a1 - plan.a0 : plan.b1 - plan.b0;
  const deep = along ? plan.b1 - plan.b0 : plan.a1 - plan.a0;
  /** `out` from the middle towards the reader, `side` along the front. */
  const piece = (out: number, side: number, y: number, thick: number, high: number, wide: number, hex: number): void => {
    put(shape, midA + outA * out + (along ? side : 0), y, midB + outB * out + (along ? 0 : side),
      along ? wide : thick, high, along ? thick : wide, hex, SKIN.sign, 0, y > 0);
  };
  piece(-deep / 2 + 0.15, 0, 0, 0.3, plan.high, long, 0xe9dcc3);
  piece(0, 0, plan.high - 0.25, deep, 0.25, long, 0xf6efdf);
  piece(0, 0, 0, deep, 0.06, long, 0xa98a66);
  for (const side of [-1, 1]) piece(0, side * (long / 2 - 0.12), 0, deep, plan.high, 0.24, 0xcdbb9c);
  piece(deep / 2 - 0.3, long * 0.12, 0, 0.6, 1.05, long * 0.6, front);
  piece(deep / 2 - 0.3, long * 0.12, 1.05, 0.75, 0.08, long * 0.62, WHITE);
  for (const y of [0.7, 1.35, 2]) {
    piece(-deep / 2 + 0.5, 0, y, 0.5, 0.06, long - 1, 0x8c6f4e);
    for (let n = 0; n < long * 1.4; n += 1) {
      const hex = GOODS[(n * 7 + Math.round(y * 10)) % GOODS.length] ?? WHITE;
      piece(-deep / 2 + 0.5, (n - long * 0.7 + 0.5) * 0.62, y + 0.06, 0.3, 0.26 + ((n * 5) % 3) * 0.07, 0.38, hex);
    }
  }
  const [sa, sb] = [midA + outA * (deep / 2 + 0.05), midB + outB * (deep / 2 + 0.05)];
  board(shape, [name], sa, plan.high - 0.95, sb, long, 0.95, facing, front, WHITE);
} // prettier-ignore

/** Two leaves of steel in the hall's left wall, a button that is lit, and where it goes. */
function liftDoor(shape: Shape, a: number, name: string, hex: number): void {
  const b = -HALL.half + 0.42;
  put(shape, a, 0, b, 3, 2.75, 0.16, hex);
  for (const side of [-1, 1]) {
    put(shape, a + side * 0.56, 0.04, b + 0.08, 1.08, 2.34, 0.08, side < 0 ? 0xb4bcc0 : 0xaab2b6);
  }
  put(shape, a + 1.95, 1.05, b - 0.05, 0.16, 0.26, 0.06, STEEL, SKIN.sign, 0, true);
  put(shape, a + 1.95, 1.14, b, 0.07, 0.07, 0.06, 0xffc45a, SKIN.sign, 0, true);
  board(shape, [name], a, 2.95, b + 0.1, 4.6, 0.85, FACES_RIGHT, hex);
}

const HALL_SHOPS = [
  ['BAY NEWS', 0x2a3c63],
  ['HARBOR COFFEE', 0x5a3a28],
  ['EMBARCADERO BOOKS', 0x7a2f2f],
] as const;

function bench(shape: Shape, plan: Box, hex: number): void {
  const alongB = plan.b1 - plan.b0 > plan.a1 - plan.a0;
  const long = alongB ? plan.b1 - plan.b0 : plan.a1 - plan.a0;
  const [midA, midB] = [(plan.a0 + plan.a1) / 2, (plan.b0 + plan.b1) / 2];
  const piece = (along: number, y: number, wide: number, high: number, run: number, c: number, base = true): void =>
    put(shape, midA + (alongB ? 0 : along), y, midB + (alongB ? along : 0), alongB ? wide : run, high, alongB ? run : wide, c, SKIN.sign, 0, base);
  piece(0, 0.38, 1.4, 0.1, long, 0x35424a);
  piece(0, 0.45, 0.12, 0.5, long, hex);
  for (const end of [-1, 1]) piece(end * (long / 2 - 0.4), 0, 1.1, 0.38, 0.1, STEEL, false);
  for (let n = 1; n < long; n += 1) piece(n - long / 2, 0.48, 1.2, 0.2, 0.06, STEEL);
} // prettier-ignore

function rope(shape: Shape, [a0, b0, a1, b1]: Rope): void {
  const long = Math.hypot(a1 - a0, b1 - b0);
  const posts = Math.max(1, Math.round(long / 2));
  for (let n = 0; n <= posts; n += 1) {
    const [a, b] = [a0 + ((a1 - a0) * n) / posts, b0 + ((b1 - b0) * n) / posts];
    put(shape, a, 0, b, 0.32, 0.04, 0.32, DARK);
    put(shape, a, 0, b, 0.07, 0.98, 0.07, STEEL);
  }
  const alongA = Math.abs(a1 - a0) > Math.abs(b1 - b0);
  put(shape, (a0 + a1) / 2, 0.84, (b0 + b1) / 2, alongA ? long : 0.03, 0.07, alongA ? 0.03 : long, 0x2a3c63, SKIN.sign, 0, true);
} // prettier-ignore

/** What hangs over the check-in hall. In Terminal 2 it is fog; elsewhere it is sails. */
function art(shape: Shape, t: Terminal, manner: Manner): void {
  const hung = (a: number, y: number, b: number): void =>
    put(shape, a, y, b, 0.03, roofAt(a) - y, 0.03, STEEL, SKIN.sign, 0, true);
  if (t.id === 't2') {
    for (const [a, y, b, size] of [[9, 7, -17, 1.9], [14, 8.6, -24, 1.3], [5, 8.8, -8, 1.1], [12, 8.8, 23, 1.4]] as const) {
      for (const [da, dy, db, s] of [[0, 0, 0, 1], [1.1, -0.1, 0.5, 0.75], [-1.1, -0.15, -0.4, 0.8], [0.3, 0.5, -0.8, 0.65], [-0.3, 0.45, 0.8, 0.6]] as const) {
        blob(shape, a + da * size, y + dy * size, b + db * size, s * size, 0xf7f8fa);
      }
      hung(a, y + size * 0.8, b);
    }
    return;
  }
  const count = manner.art.length * (t.id === 't1' ? 2 : 4);
  for (let n = 0; n < count; n += 1) {
    const share = (n + 0.5) / count;
    const b = -30 + share * 60;
    const a = 9 + Math.sin(share * Math.PI * 2.4) * 4.5;
    const y = 8 + Math.sin(share * Math.PI * 3.1 + 1) * 1.1;
    const hex = manner.art[n % manner.art.length] ?? WHITE;
    const [half, drop] = t.id === 't1' ? [2.1, 1.7] : [1.1, 2.3];
    const p = [a - 1.4, y, b - half] as const;
    const q = [a + 1.4, y + 0.9, b + half * 0.2] as const;
    const r = [a + 0.2, y - drop, b + half] as const;
    shape.tri(p, q, r, hex, SKIN.sign);
    shape.tri(q, p, r, hex, SKIN.sign);
    hung(a + 1.4, y + 0.9, b + half * 0.2);
  }
} // prettier-ignore

function security(shape: Shape): void {
  const NAVY = 0x2a3c63;
  stand(shape, PODIUM, NAVY);
  put(shape, 43.8, 1.15, -3, 0.9, 0.08, 1.3, WHITE, SKIN.sign, 0, true);
  // What is wanted, as a picture of it: a pass with a tick beside it.
  board(shape, ['BOARDING PASS'], 45.4, 2.75, -4.6, 4.4, 0.8, FACES_DOOR, NAVY);
  put(shape, 45.36, 1.5, -5.4, 0.1, 1.15, 2, WHITE, SKIN.sign, 0, true);
  put(shape, 45.32, 2.32, -5.4, 0.1, 0.33, 2, 0x2f7f86, SKIN.sign, 0, true);
  for (let n = 0; n < 9; n += 1) put(shape, 45.32, 1.62, -6.2 + n * 0.2, 0.1, 0.4, 0.05 + (n % 3) * 0.03, DARK, SKIN.sign, 0, true);
  const long = BELT.a1 - BELT.a0;
  const mid = (BELT.a0 + BELT.a1) / 2;
  put(shape, mid, 0.35, 4.8, long, 0.5, 1.2, STEEL, SKIN.sign, 0, true);
  put(shape, mid, 0.86, 4.8, long - 0.1, 0.03, 0.9, DARK, SKIN.sign, 0, true);
  for (let a = BELT.a0 + 0.5; a < BELT.a1; a += 2.2) put(shape, a, 0, 4.8, 0.14, 0.4, 0.9, 0x59636a);
  for (const b of [3.95, 5.65]) put(shape, 54.1, 0, b, 3, 1.9, 0.3, 0xc7cdd0);
  put(shape, 54.1, 1.35, 4.8, 3, 0.55, 2, 0xc7cdd0, SKIN.sign, 0, true);
  for (const a of [TUNNEL.a0, TUNNEL.a1]) put(shape, a, 0.9, 4.8, 0.04, 0.45, 1.3, 0x14181c);
  for (const a of [48.6, 50, 57.4, 59]) {
    put(shape, a, 0.89, 4.8, 0.9, 0.05, 0.7, 0xb9bfc2, SKIN.sign, 0, true);
    for (const side of [-1, 1]) {
      put(shape, a, 0.89, 4.8 + side * 0.34, 0.9, 0.16, 0.04, 0xb9bfc2, SKIN.sign, 0, true);
      put(shape, a + side * 0.44, 0.89, 4.8, 0.04, 0.16, 0.7, 0xb9bfc2, SKIN.sign, 0, true);
    }
  }
  // Somebody else's things, still coming out of the other end.
  put(shape, 57.4, 0.95, 4.75, 0.42, 0.34, 0.3, 0xc9583a);
  put(shape, 59, 0.94, 4.9, 0.5, 0.05, 0.36, STEEL);
  board(shape, ['LAPTOPS AND', 'LIQUIDS OUT'], 48.6, 2.3, 8.86, 4, 1.4, FACES_LEFT, NAVY);
  for (const b of [ARCH.b0 - 0.16, ARCH.b1 + 0.16]) {
    put(shape, ARCH.a, 0, b, 0.7, 2.35, 0.32, 0xe4e7e8);
    put(shape, ARCH.a, 0.4, b + (b < 0 ? 0.17 : -0.17), 0.5, 1.6, 0.02, 0x8fe3a0);
  }
  put(shape, ARCH.a, 2.35, 0, 0.7, 0.36, 2.64, 0xe4e7e8, SKIN.sign, 0, true);
  for (const b of [CHECK.b0, CHECK.b1]) put(shape, CHECK.a, 0, b, 0.2, 2.6, 0.14, STEEL);
} // prettier-ignore

/** The overhead signs past security: which way the letters are. */
function wayfinding(shape: Shape, t: Terminal): void {
  const high = PIER_HIGH - 1.7;
  const names = (of: readonly Gate[]): string => {
    const [first, last] = [of[0], of.at(-1)];
    return first === undefined || last === undefined ? '' : `${first.id}-${last.id}`;
  };
  const left = t.gates.filter((g) => g.b < -HALL.half);
  const right = t.gates.filter((g) => g.b > HALL.half);
  if (left.length > 0) board(shape, [`< GATES ${names(left)}`], 70, 5, -9, 8.6, 1.3, FACES_DOOR, BOARD, YELLOW);
  if (right.length > 0) board(shape, [`GATES ${names(right)} >`], 70, 5, 9, 8.6, 1.3, FACES_DOOR, BOARD, YELLOW);
  if (left.length + right.length === 0) board(shape, [`^ GATES ${names(t.gates)}`], 70, 5, 0, 8.6, 1.3, FACES_DOOR, BOARD, YELLOW);
  board(shape, ['EXIT'], 66.5, 5, 24, 4, 1.1, FACES_IN, 0x2f8f5b);
  for (const f of t.floors) {
    if (f.a0 !== HALL.gates) {
      board(shape, [names(t.gates.filter((g) => g.b >= f.b0 - 1 && g.b <= f.b1 + 1))], f.a0 + 1, high, (f.b0 + f.b1) / 2, 5, 1.2, FACES_DOOR, BOARD, YELLOW);
      board(shape, ['^ EXIT'], f.a0 + 1.4, high, (f.b0 + f.b1) / 2, 4, 1, FACES_IN, BOARD);
    }
  }
} // prettier-ignore

/** One gate: a yellow number you can see from the far end, a desk, a door, somewhere to sit. */
function gateRoom(shape: Shape, g: Gate, manner: Manner): void {
  const out = headingOut(g);
  const back = out + Math.PI;
  const across = g.outA !== 0;
  const block = (
    o: number,
    side: number,
    y: number,
    thick: number,
    high: number,
    wide: number,
    hex: number,
  ): void => {
    const [a, b] = atGate(g, o, side);
    put(
      shape,
      a,
      y,
      b,
      across ? thick : wide,
      high,
      across ? wide : thick,
      hex,
      SKIN.sign,
      0,
      y > 0,
    );
  };
  // The number stands out from the wall, over the way in, and reads along the pier as well.
  const [na, nb] = atGate(g, -0.9, 0);
  board(shape, [g.id], na, 3.6, nb, 2, 1.25, back, YELLOW, DARK);
  for (const side of [-1, 1]) {
    const [sa, sb] = atGate(g, -1.7, side * 1.15);
    board(shape, [g.id], sa, 3.6, sb, 1.5, 1.25, back + (side * Math.PI) / 2, YELLOW, DARK);
  }
  for (const side of [-1, 1])
    block(0.2, side * (BRIDGE.half + 0.12), 0, 0.5, 3.1, 0.3, manner.main);
  block(0.2, 0, 2.8, 0.5, 0.4, BRIDGE.half * 2 + 0.5, manner.main);
  stand(shape, gateDesk(g), manner.main, SKIN.sign, 0, 1.02);
  block(-3.05, -3.9, 1.02, 1.1, 0.1, 3.2, WHITE);
  block(-2.95, -3.3, 1.12, 0.08, 0.42, 0.6, DARK);
  // The reader every pass is held against, green for go.
  block(-2.4, -1.75, 0, 0.3, 1.05, 0.3, 0x4c565c);
  block(-2.45, -1.75, 1.05, 0.34, 0.12, 0.34, 0x8fe3a0);
  // The screen behind the desk is a frame here; its words change, and are drawn elsewhere.
  block(-0.3, SCREEN_SIDE, SCREEN_Y, 0.16, SCREEN_HIGH, SCREEN_WIDE, 0x0d1115);
}

const SCREEN_SIDE = -4.6;
const SCREEN_Y = 2.5;
const SCREEN_HIGH = 1.9;
const SCREEN_WIDE = 4.6;

export function* drawInside(t: Terminal): Generator<void, Shape> {
  const shape = planShape();
  const manner = MANNERS[t.id];
  floors(shape, t, manner);
  yield;
  hallWalls(shape, t, manner);
  checkIn(shape, t);
  yield;
  // The board hangs in sight of the doors but not over the way to security: its underside
  // passing above the camera reads as a black hole in the ceiling.
  put(shape, BOARD_A, 3.9, BOARD_B, 0.4, 5, 15.4, 0x0d1115, SKIN.sign, 0, true);
  put(shape, BOARD_A, 3.76, BOARD_B, 0.5, 0.14, 15.6, manner.main, SKIN.sign, 0, true);
  for (const b of [-5, 5]) put(shape, BOARD_A, 8.9, BOARD_B + b, 0.12, 4.8, 0.12, STEEL, SKIN.sign, 0, true);
  SHOP_FRONTS.forEach(([a0, a1], n) => {
    const [name, hex] = HALL_SHOPS[n] ?? HALL_SHOPS[0];
    shop(shape, name, { a0, a1, b0: 28.6, b1: 31.7, high: 4.4 }, FACES_LEFT, hex);
  });
  shop(shape, 'SOURDOUGH AND CO', CAFE, FACES_IN, 0x7b4a2a);
  shop(shape, 'THE LAST CALL', BAR, FACES_DOOR, 0x33305a);
  for (let b = BAR.b0 + 2.6; b < BAR.b1 - 0.6; b += 1.2) {
    put(shape, BAR.a0 - 0.4, 0, b, 0.07, 0.7, 0.07, STEEL);
    put(shape, BAR.a0 - 0.4, 0.7, b, 0.38, 0.08, 0.38, 0x7a2f2f, SKIN.sign, 0, true);
  }
  liftDoor(shape, TRAIN_LIFT_A, 'AIRTRAIN', 0x14456b);
  if (t.id === 't2') {
    liftDoor(shape, ROOF_LIFT_A, 'SKYTERRACE', 0x2f8f5b);
    // On the way out, over the shoulder of whoever comes back from the claim hall.
    board(shape, ['< BART'], 0.6, 2.9, 6.2, 4, 0.9, FACES_IN, 0x1f5fa8);
  } else {
    board(shape, ['BART', 'AT TERMINAL 2'], TRAIN_LIFT_A + 5.4, 2.6, -HALL.half + 0.52, 4.6, 1.2, FACES_RIGHT, 0x1f5fa8);
  }
  drawCases(shape, t.id, manner.main);
  drawYoga(shape);
  pierShops(t).forEach((plan, n) => {
    shop(shape, n === 0 ? 'GOLDEN GATE GOODS' : 'BAY NEWS', plan, FACES_IN, n === 0 ? 0xb8452f : 0x2a3c63);
  });
  yield;
  for (const plan of benchesOf(t)) bench(shape, plan, manner.main);
  for (const { a, b, hex } of passengersOf(t).bags) {
    put(shape, a, 0.06, b, 0.26, 0.6, 0.42, hex, SKIN.sign, 0, true);
    put(shape, a, 0.66, b, 0.04, 0.3, 0.24, STEEL);
  }
  for (const run of ropesOf(t)) rope(shape, run);
  art(shape, t, manner);
  yield;
  security(shape);
  wayfinding(shape, t);
  stand(shape, RIDE_STAND, 0x2b3a44);
  board(shape, ['RIDES HOME', 'WAYMORE / BART'], RIDE_STAND.a1 + 0.1, 0.9, 16, 2.5, 1.1, FACES_IN, 0x9fdbe2, 0x14323d);
  yield;
  for (const g of t.gates) gateRoom(shape, g, manner);
  yield;
  drawCrewDoor(shape);
  if (t.hasClaim) drawClaim(shape, manner.main);
  return shape;
} // prettier-ignore

const BOARD_A = 25;
const BOARD_B = 13.6;
const BOARD_ROWS = 9;
const INKS: Readonly<Record<Departure['status'], number>> = Object.freeze({
  'ON TIME': 0xf4f1e8,
  BOARDING: 0x8fe3a0,
  'FINAL CALL': 0xffb547,
  DEPARTED: 0x7d868c,
});

/** What the boards say now. Changes with the hour, so it is a small mesh of its own. */
export function drawBoards(t: Terminal, skyMs: number, held: string | null): Shape {
  const shape = planShape();
  const a = BOARD_A - 0.24;
  const left = BOARD_B - 7.3;
  const cell = (text: string, from: number, y: number, size: number, ink: number): void =>
    label(shape, text, a, y, left + from + lineLong(text, size) / 2, size, FACES_DOOR, ink);
  cell('DEPARTURES', 0, 8.2, 0.46, YELLOW);
  const all = boardOf(SERVICES, skyMs, held);
  const mine = all.find((one) => one.flight.code === held);
  const rows = all.slice(0, BOARD_ROWS);
  // A traveller looks for their own line first, so it is always there, and at the top.
  if (mine !== undefined) {
    const at = rows.indexOf(mine);
    if (at >= 0) rows.splice(at, 1);
    else rows.pop();
    rows.unshift(mine);
  }
  rows.forEach((row, n) => {
    const y = 7.5 - n * 0.41;
    const ink = row === mine ? YELLOW : INKS[row.status];
    cell(clockOf(row.atMin), 0, y, 0.25, ink);
    cell(row.flight.to.name.toUpperCase(), 2.7, y, 0.25, ink);
    cell(row.flight.code, 6.2, y, 0.25, ink);
    cell(row.flight.gate, 8.6, y, 0.25, ink);
    cell(row.status, 10.2, y, 0.25, ink);
  });
  const here = new Map(
    boardOf(servicesFrom(t.id), skyMs, held).map((one) => [one.flight.gate, one] as const),
  );
  for (const g of t.gates) {
    const one = here.get(g.id);
    const back = headingOut(g) + Math.PI;
    const [sa, sb] = atGate(g, -0.4, SCREEN_SIDE);
    if (one === undefined) {
      const whose = serviceAt(g.id)?.airline ?? airlinesOf(t.id)[0];
      if (whose !== undefined) label(shape, whose.name.toUpperCase(), sa, SCREEN_Y + 0.95, sb, 0.26, back);
      label(shape, 'NO DEPARTURES', sa, SCREEN_Y + 0.45, sb, 0.22, back, 0x7d868c);
      continue;
    }
    label(shape, one.flight.to.name.toUpperCase(), sa, SCREEN_Y + 1.25, sb, 0.4, back);
    label(shape, `${one.flight.code}  ${clockOf(one.atMin)}`, sa, SCREEN_Y + 0.75, sb, 0.26, back, 0xb9c4c8);
    label(shape, one.status, sa, SCREEN_Y + 0.2, sb, 0.32, back, INKS[one.status]);
  }
  if (t.hasClaim) drawClaimBoards(shape, t, minuteOf(skyMs));
  return shape;
} // prettier-ignore

/** Whether the boards would say something else now, as a word to compare. */
export const boardsKey = (t: Terminal, skyMs: number, held: string | null): string =>
  [
    ...boardOf(SERVICES, skyMs, held).map(
      (one) => `${one.flight.code}${String(one.atMin)}${one.status}`,
    ),
    ...arrivalsAt(t, minuteOf(skyMs)).map((one) => `${one.service.code}${String(one.belt)}`),
  ].join();
