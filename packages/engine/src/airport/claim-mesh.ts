/** The hall the bags come back in: two belts, a desk for lost ones, and a counter for cars. */

import { arrivalsAt } from './arrivals.js';
import { board, BOARD, DARK, FACES_IN, FACES_LEFT, FACES_RIGHT, label, put, stand, STEEL, WALL, WHITE, YELLOW } from './draw.js'; // prettier-ignore
import {
  BELT_ROUND,
  BELTS,
  CLAIM_BENCHES,
  CLAIM_COLUMNS,
  CREW_DOOR,
  LOST_DESK,
  RENTAL_DESK,
} from './hall-plan.js';
import { SKIN, type Shape } from './shape.js';
import { CLAIM, CLAIM_WAY, HALL, type Terminal } from './terminals.js';

type Corner = readonly [number, number, number];

/** A ring of flat pieces round a belt, from one distance out to another. */
function ring(shape: Shape, a: number, b: number, r0: number, r1: number, y0: number, y1: number, hex: number): void {
  const { half } = BELT_ROUND;
  const steps = 8;
  const around = (r: number, y: number): Corner[] => {
    const out: Corner[] = [];
    for (const side of [1, -1]) {
      for (let n = 0; n <= steps; n += 1) {
        const by = (n / steps) * Math.PI;
        out.push([a + side * (half + Math.sin(by) * r), y, b - side * Math.cos(by) * r]);
      }
    }
    return out;
  };
  const [p, q] = [around(r0, y0), around(r1, y1)];
  p.forEach((from, n) => {
    const m = (n + 1) % p.length;
    const [next, over, far] = [p[m], q[m], q[n]];
    if (next !== undefined && over !== undefined && far !== undefined) shape.quad(from, next, over, far, hex, SKIN.sign);
  });
} // prettier-ignore

const BELT_Y = 0.42;

function belt(shape: Shape, n: 0 | 1, main: number): void {
  const { a, b } = BELTS[n];
  const { half, outer } = BELT_ROUND;
  ring(shape, a, b, 0.72, outer, BELT_Y, BELT_Y, 0x2b3035);
  // A steel skirt, with a rail at knee height for whoever leans in for a heavy one.
  ring(shape, a, b, outer, outer, BELT_Y + 0.06, 0, STEEL);
  ring(shape, a, b, outer - 0.06, outer, BELT_Y + 0.06, BELT_Y + 0.06, WHITE);
  put(shape, a, 0, b, half * 2, 0.95, 1.4, 0xc9cdce, SKIN.sign);
  put(shape, a, 0.95, b, half * 2 - 0.5, 0.06, 1.1, main, SKIN.sign);
  put(shape, a, 0.46, b - 0.71, 1.7, 0.46, 0.04, DARK, SKIN.sign);
  for (let k = -3; k <= 3; k += 1) put(shape, a + k * 0.24, 0.46, b - 0.74, 0.03, 0.44, 0.02, 0x59636a, SKIN.sign);
  // Its number stands up out of the middle, to be read from all over the hall.
  for (const d of [-2.4, 2.4]) put(shape, a + d, 0.95, b, 0.12, 1.36, 0.12, STEEL);
  for (const facing of [FACES_LEFT, FACES_RIGHT]) {
    const out = facing === FACES_LEFT ? -0.12 : 0.12;
    board(shape, [String(n + 1)], a - 2.6, 2.3, b + out, 1.2, 1.5, facing, YELLOW, DARK);
  }
  put(shape, a + 0.7, 2.3, b, 5.2, 1.5, 0.16, 0x0d1115, SKIN.sign, 0, true);
} // prettier-ignore

/** Somebody's hand luggage was not enough. */
export function drawClaim(shape: Shape, main: number): void {
  const { a0, a1, b0, b1, high } = CLAIM;
  const [midA, midB] = [(a0 + a1) / 2, (b0 + b1) / 2];
  const way = CLAIM_WAY;
  for (let a = way.a0; a < way.a1; a += 3) {
    shape.slab(a, a + 3, way.b0, way.b1, 0.02, a % 2 === 0 ? 0xd2cfc6 : 0xc5c2b9, SKIN.sign);
  }
  for (let a = a0; a < a1; a += 4) {
    for (let b = b0; b < b1; b += 4) {
      const odd = (Math.round((a - a0) / 4) + Math.round((b - b0) / 4)) % 2 === 0;
      shape.slab(a, Math.min(a1, a + 4), b, Math.min(b1, b + 4), 0.02, odd ? 0xb9bcb8 : 0xaeb2ae, SKIN.sign);
    }
  }
  const wall = (a: number, b: number, longA: number, longB: number, y = 0): void => {
    put(shape, a, y, b, longA, high - y, longB, WALL, SKIN.sign, 0, y > 0);
    if (y === 0) put(shape, a, 0, b, longA + 0.06, 0.3, longB + 0.06, 0x6b7378);
  };
  wall(a0 + 0.08, midB, 0.16, b1 - b0);
  wall(a1 - 0.08, midB, 0.16, b1 - b0);
  wall(midA, b1 - 0.08, a1 - a0, 0.16);
  wall((a0 + way.a0) / 2, b0 + 0.08, way.a0 - a0, 0.16);
  wall((way.a1 + a1) / 2, b0 + 0.08, a1 - way.a1, 0.16);
  wall((way.a0 + way.a1) / 2, b0 + 0.08, way.a1 - way.a0, 0.16, way.high);
  // Over the way in, from the corridor to here, and the jambs that hide how thick the walls are.
  put(shape, (way.a0 + way.a1) / 2, way.high, 30.5, 6, HALL.partition - way.high, 5, main, SKIN.sign, 0, true);
  for (const a of [way.a0 - 0.04, way.a1 + 0.04]) put(shape, a, 0, 32.5, 0.12, way.high, 1.1, WALL);
  board(shape, ['BAGGAGE CLAIM'], 49, 3.55, 27.9, 5.4, 0.9, FACES_LEFT, main);
  board(shape, ['^ EXIT  TAXIS  TRAINS'], 49, 3.5, b0 + 0.2, 5.6, 0.8, FACES_RIGHT, 0x2f8f5b);
  shape.box(midA, high, midB, a1 - a0, 0.1, b1 - b0, 0xeceae2, SKIN.ceiling, 0, true);
  for (let b = b0 + 4; b < b1; b += 8) {
    for (const a of [36, 44, 52]) shape.box(a, high - 0.06, b, 4.4, 0.06, 0.5, 0xffffff, SKIN.ceiling, 0, true);
  }
  // A band of the house colour all round, and columns where a hall as wide as this needs them.
  put(shape, a0 + 0.2, 3.7, midB, 0.1, 0.5, b1 - b0, main, SKIN.sign, 0, true);
  put(shape, a1 - 0.2, 3.7, midB, 0.1, 0.5, b1 - b0, main, SKIN.sign, 0, true);
  put(shape, midA, 3.7, b1 - 0.2, a1 - a0, 0.5, 0.1, main, SKIN.sign, 0, true);
  for (const { a, b } of CLAIM_COLUMNS) {
    put(shape, a, 0, b, 0.7, high, 0.7, WHITE);
    put(shape, a, 0, b, 0.78, 0.9, 0.78, main);
  }
  for (const plan of CLAIM_BENCHES) {
    const [a, b] = [(plan.a0 + plan.a1) / 2, (plan.b0 + plan.b1) / 2];
    const long = plan.b1 - plan.b0;
    put(shape, a, 0.38, b, 0.66, 0.1, long, 0x35424a, SKIN.sign, 0, true);
    put(shape, a + 0.3, 0.48, b, 0.08, 0.47, long, main, SKIN.sign, 0, true);
    for (const end of [-1, 1]) put(shape, a, 0, b + end * (long / 2 - 0.3), 0.6, 0.38, 0.1, STEEL);
  }
  // Four long pictures of where people have been, one colour of sky each.
  [0x3f7f9c, 0xe08a4a, 0x7a5a94, 0x4c8f62].forEach((sky, n) => {
    const b = 38 + n * 7;
    put(shape, a1 - 0.2, 1.3, b, 0.08, 2.2, 5.2, WHITE, SKIN.sign, 0, true);
    put(shape, a1 - 0.26, 1.4, b, 0.06, 2, 5, sky, SKIN.sign, 0, true);
    for (let k = 0; k < 5; k += 1) {
      const tall = 0.35 + ((k * 5 + n * 3) % 4) * 0.22;
      shape.tri([a1 - 0.3, 1.4, b - 2.4 + k], [a1 - 0.3, 1.4, b - 1 + k], [a1 - 0.3, 1.4 + tall, b - 1.7 + k], 0x2c3a40, SKIN.sign);
      shape.tri([a1 - 0.3, 1.4, b - 1 + k], [a1 - 0.3, 1.4, b - 2.4 + k], [a1 - 0.3, 1.4 + tall, b - 1.7 + k], 0x2c3a40, SKIN.sign);
    }
    put(shape, a1 - 0.31, 2.7, b + 1.4 - n * 0.7, 0.03, 0.34, 0.34, 0xffe9b0, SKIN.sign, 0, true);
  });
  for (const n of [0, 1] as const) belt(shape, n, main);
  // Trolleys nested in one another, for four dollars.
  for (let k = 0; k < 7; k += 1) {
    const b = 35 + k * 0.42;
    put(shape, 33.4, 0.22, b, 0.62, 0.06, 0.9, STEEL, SKIN.sign, 0, true);
    for (const s of [-0.29, 0.29]) put(shape, 33.4 + s, 0.05, b, 0.05, 0.95, 0.06, 0x7d868c);
    put(shape, 33.4, 0.98, b, 0.66, 0.06, 0.06, main, SKIN.sign, 0, true);
  }
  board(shape, ['CARTS $4'], 31.6, 2.4, 36.6, 2.4, 0.7, FACES_IN, BOARD);

  const lost = LOST_DESK;
  const lostB = (lost.b0 + lost.b1) / 2;
  stand(shape, lost, main);
  put(shape, (lost.a0 + lost.a1) / 2, 1.1, lostB, 1, 0.08, 6.2, WHITE, SKIN.sign, 0, true);
  board(shape, ['LOST AND DELAYED BAGS'], a1 - 0.3, 3, lostB, 6.6, 0.8, -Math.PI / 2, 0x7d2f2f);
  // What has been handed in and never asked for, on two shelves behind.
  for (const [k, y] of [0.5, 1.5].entries()) {
    put(shape, a1 - 0.6, y - 0.06, lostB, 0.8, 0.06, 6, STEEL, SKIN.sign, 0, true);
    for (let n = 0; n < 8; n += 1) {
      const tall = 0.3 + ((n * 7 + k * 3) % 5) * 0.1;
      const hex = [0xb8452f, 0x2f7a78, 0x4b5a68, 0xd9a13a, 0x6a4a7a, 0x7b5a3a][(n * 5 + k) % 6] ?? STEEL;
      put(shape, a1 - 0.6, y, lost.b0 + 0.4 + n * 0.74, 0.5, tall, 0.5, hex, SKIN.sign, (n % 3) * 0.12);
    }
  }
  // Among them, a surfboard and a cello.
  put(shape, a1 - 0.5, 2.15, lostB - 1, 0.1, 0.42, 2.2, 0xf6cf3a, SKIN.sign, 0, true);
  put(shape, a1 - 0.8, 0, lost.b0 - 0.9, 0.35, 1.15, 0.55, 0x3a2a20, SKIN.sign);
  put(shape, a1 - 0.8, 1.15, lost.b0 - 0.9, 0.2, 0.5, 0.18, 0x3a2a20, SKIN.sign);

  const rent = RENTAL_DESK;
  const rentB = (rent.b0 + rent.b1) / 2;
  stand(shape, rent, 0x2f8f5b);
  put(shape, (rent.a0 + rent.a1) / 2, 1.1, rentB, 1, 0.08, 8.2, WHITE, SKIN.sign, 0, true);
  board(shape, ['KARL RENTS CARS'], a0 + 0.3, 2.9, rentB, 7, 0.95, FACES_IN, 0x2f8f5b);
  for (const d of [-2.4, 0, 2.4]) put(shape, 32.5, 1.18, rentB + d, 0.08, 0.42, 0.6, DARK, SKIN.sign, 0, true);
} // prettier-ignore

/** Between the café and security: a door with a keypad, which only opens for a uniform. */
export function drawCrewDoor(shape: Shape): void {
  const { a, b } = CREW_DOOR;
  put(shape, a + 0.08, 0, b, 0.12, 2.5, 1.8, 0x4b5a68);
  put(shape, a + 0.12, 0, b, 0.12, 2.4, 0.04, DARK);
  put(shape, a + 0.14, 1.1, b + 1.2, 0.06, 0.24, 0.16, 0x8fe3a0, SKIN.sign, 0, true);
  board(shape, ['CREW'], a + 0.14, 2.9, b, 1.8, 0.5, FACES_IN, 0x2a3c63);
}

/** Where the bags on each belt have come from. */
export function drawClaimBoards(shape: Shape, t: Terminal, minute: number): void {
  const now = arrivalsAt(t, minute);
  for (const n of [0, 1] as const) {
    const { a, b } = BELTS[n];
    const one = now.find(({ belt: on }) => on === n);
    for (const facing of [FACES_LEFT, FACES_RIGHT]) {
      const out = b + (facing === FACES_LEFT ? -0.12 : 0.12);
      if (one === undefined) label(shape, 'NO BAGS', a + 0.7, 2.85, out, 0.34, facing, 0x7d868c);
      else {
        label(shape, one.service.to.name.toUpperCase(), a + 0.7, 3.15, out, 0.42, facing, YELLOW);
        label(shape, one.service.code, a + 0.7, 2.55, out, 0.34, facing);
      }
    }
  }
}
