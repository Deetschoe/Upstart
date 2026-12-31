/** The terrace on the roof of Terminal 2 and the room in the tower, for whoever goes up. */

import {
  blob, board, DARK, FACES_DOOR, FACES_IN, put, stand, STEEL, WHITE,
} from './draw.js'; // prettier-ignore
import {
  CAB_REACH, CAB_UP, DECK_BENCHES, EXHIBITS, HATCH, LIFT_HOUSE, PERGOLA, PLANTERS, TELESCOPES, TERRACE, TERRACE_UP,
} from './heights.js'; // prettier-ignore
import { SKIN, type Shape } from './shape.js';
import { FLOOR_Y, TOWER } from './site.js';

const WOOD = [0xa9835a, 0x9c774f, 0xb48e64] as const;
const LEAVES = [0x5f8a4e, 0x4d7a48, 0x7a9a4f] as const;
const LAMP = 0xffdf9e;
const PLANK_M = 1.7;

const AGES: readonly (readonly [year: string, line: string, hex: number])[] = Object.freeze([
  ['1927', 'COWS. ONE RUNWAY.', 0x7a5a3a],
  ['1954', 'SMOKING: ROWS 1 TO 40', 0xb8452f],
  ['TODAY', 'SHOES OFF', 0x2a8494],
]);

export function drawTerrace(shape: Shape, glass: Shape): void {
  const { a0, a1, b0, b1 } = TERRACE;
  const y = TERRACE_UP;
  const at = (a: number, up: number, b: number, long: number, high: number, wide: number, hex: number, skin: number = SKIN.plain): void =>
    put(shape, a, y + up, b, long, high, wide, hex, skin, 0, up > 0);
  for (let a = a0, n = 0; a < a1 - 0.01; a += PLANK_M, n += 1) {
    shape.slab(a, Math.min(a1, a + PLANK_M), b0, b1, y, WOOD[n % WOOD.length] ?? WOOD[0]);
  }
  // The rail: posts, a bar to lean on, and glass down to the planks.
  const rail = (fromA: number, fromB: number, toA: number, toB: number): void => {
    const alongA = fromB === toB;
    const long = Math.max(toA - fromA, toB - fromB);
    const [midA, midB] = [(fromA + toA) / 2, (fromB + toB) / 2];
    at(midA, 1.12, midB, alongA ? long : 0.12, 0.08, alongA ? 0.12 : long, WOOD[1]);
    at(midA, 0.02, midB, alongA ? long : 0.1, 0.1, alongA ? 0.1 : long, STEEL);
    const posts = Math.round(long / 3.4);
    for (let n = 0; n <= posts; n += 1) {
      at(fromA + ((toA - fromA) * n) / posts, 0, fromB + ((toB - fromB) * n) / posts, 0.08, 1.14, 0.08, STEEL);
    }
    const p = [fromA, y + 0.12, fromB] as const;
    const q = [toA, y + 0.12, toB] as const;
    const r = [toA, y + 1.12, toB] as const;
    const s = [fromA, y + 1.12, fromB] as const;
    glass.quad(p, q, r, s, WHITE);
    glass.quad(q, p, s, r, WHITE);
  };
  rail(a0, b0, a1, b0);
  rail(a0, b1, a1, b1);
  rail(a0, b0, a0, b1);
  rail(a1, b0, a1, b1);

  stand(shape, { ...LIFT_HOUSE, high: y + LIFT_HOUSE.high }, 0xe9e6de, SKIN.plain, y);
  const midB = (LIFT_HOUSE.b0 + LIFT_HOUSE.b1) / 2;
  at((LIFT_HOUSE.a0 + LIFT_HOUSE.a1) / 2, LIFT_HOUSE.high, midB, 5.2, 0.25, 7, 0x2f7f86);
  for (const side of [-1, 1]) at(LIFT_HOUSE.a1 + 0.04, 0.04, midB + side * 0.56, 0.1, 2.3, 1.08, side < 0 ? 0xb4bcc0 : 0xaab2b6, SKIN.sign);
  board(shape, ['TO THE HALL'], LIFT_HOUSE.a1 + 0.12, y + 2.45, midB, 3.4, 0.56, FACES_IN, 0x2f8f5b);
  board(shape, ['SKYTERRACE'], LIFT_HOUSE.a0 - 0.1, y + 1.5, midB, 5.4, 1.1, FACES_DOOR, 0x2f7f86);

  PLANTERS.forEach((one, n) => {
    stand(shape, { ...one, high: y + one.high }, 0x6b7378, SKIN.plain, y);
    const alongA = one.a1 - one.a0 > 2;
    for (let k = 0; k < 4; k += 1) {
      const along = (k + 0.5) / 4;
      const a = alongA ? one.a0 + (one.a1 - one.a0) * along : (one.a0 + one.a1) / 2;
      const b = alongA ? (one.b0 + one.b1) / 2 : one.b0 + (one.b1 - one.b0) * along;
      blob(shape, a, y + 1 + ((n + k) % 3) * 0.12, b, 0.52 + ((n * 3 + k) % 3) * 0.1, LEAVES[(n + k) % 3] ?? LEAVES[0], SKIN.plain);
    }
  });
  for (const one of DECK_BENCHES) {
    const b = (one.b0 + one.b1) / 2;
    at(77.7, 0.42, b, 0.62, 0.09, 4, WOOD[2]);
    at(77.36, 0.75, b, 0.07, 0.34, 4, WOOD[2]);
    for (const side of [-1.6, 1.6]) {
      at(77.7, 0, b + side, 0.5, 0.42, 0.1, STEEL);
      at(77.36, 0.42, b + side, 0.06, 0.4, 0.08, STEEL);
    }
  }
  for (const [a, b] of TELESCOPES) {
    at(a, 0, b, 0.4, 0.06, 0.4, DARK);
    at(a, 0.06, b, 0.12, 1.1, 0.12, STEEL);
    at(a, 1.16, b, 0.62, 0.3, 0.34, 0x2f7f86);
    at(a + 0.36, 1.22, b, 0.12, 0.2, 0.22, DARK);
    at(a - 0.34, 1.24, b, 0.08, 0.14, 0.24, DARK);
  }
  // What stood here before. Said on the back as well, for whoever comes from the rail.
  EXHIBITS.forEach(([a, b], n) => {
    const [year, line, hex] = AGES[n] ?? AGES[0] ?? ['', '', 0];
    for (const side of [-1.5, 1.5]) at(a, 0, b + side, 0.1, 2.3, 0.1, STEEL);
    for (const facing of [FACES_DOOR, FACES_IN]) {
      board(shape, [year, line], a + (facing > 0 ? 0.08 : -0.08), y + 0.9, b, 3.2, 1.3, facing, hex);
    }
  });
  // Slats over the middle, and a string of lamps round them.
  const { a0: p0, a1: p1, b0: q0, b1: q1, high } = PERGOLA;
  const [pa, pb] = [(p0 + p1) / 2, (q0 + q1) / 2];
  for (const a of [p0, p1]) {
    for (const b of [q0, q1]) at(a, 0, b, 0.2, high, 0.2, WHITE);
    at(a, high, pb, 0.18, 0.24, q1 - q0 + 1, WHITE);
    for (let b = q0 + 1; b < q1; b += 1.9) at(a, high - 0.22, b, 0.13, 0.17, 0.13, LAMP, SKIN.sign);
  }
  for (let b = q0; b <= q1 + 0.01; b += (q1 - q0) / 16) at(pa, high + 0.24, b, p1 - p0 + 1.4, 0.16, 0.12, WHITE);
  // Two tables with something left on them.
  for (const b of [q0 + 6, q1 - 6]) {
    at(pa, 0, b, 0.14, 0.72, 0.14, STEEL);
    at(pa, 0.72, b, 1.3, 0.06, 1.3, WHITE);
    at(pa + 0.2, 0.78, b - 0.2, 0.09, 0.14, 0.09, 0xf4f1e8);
    for (const side of [-1, 1]) at(pa, 0, b + side * 1.1, 0.42, 0.46, 0.42, 0x2f7f86);
  }
} // prettier-ignore

/** Seen through the glass by whoever stands in it: the outside of the tower has no inside of its own. */
export function drawCab(shape: Shape): void {
  const sides = 20;
  const y = FLOOR_Y + CAB_UP;
  const spot = (angle: number, reach: number, up: number): readonly [number, number, number] => [
    TOWER.x + Math.sin(angle) * reach, y + up, TOWER.z + Math.cos(angle) * reach,
  ]; // prettier-ignore
  const middle = [TOWER.x, y, TOWER.z] as const;
  for (let k = 0; k < sides; k += 1) {
    const [p, q] = [(k / sides) * Math.PI * 2, ((k + 1) / sides) * Math.PI * 2];
    const odd = k % 2 === 0;
    shape.tri(spot(p, 6.3, 0), spot(q, 6.3, 0), middle, odd ? 0x3d4a55 : 0x44525e, SKIN.sign);
    shape.tri(spot(q, 7.4, 4.2), spot(p, 7.4, 4.2), [TOWER.x, y + 4.2, TOWER.z], odd ? 0x2c343b : 0x313a42, SKIN.sign);
    // The desks: a front, a top that slopes up to the glass, and a screen in every other one.
    const [near, far] = [CAB_REACH + 0.2, 5.5];
    shape.quad(spot(q, near, 0), spot(p, near, 0), spot(p, near, 0.82), spot(q, near, 0.82), 0x59636a, SKIN.sign);
    shape.quad(spot(q, near, 0.82), spot(p, near, 0.82), spot(p, far, 1.02), spot(q, far, 1.02), 0x23282e, SKIN.sign);
    if (!odd) {
      const [a, b] = [p + 0.05, q - 0.05];
      shape.quad(spot(b, 5.2, 1), spot(a, 5.2, 1), spot(a, 5.42, 1.5), spot(b, 5.42, 1.5), 0x0f2a24, SKIN.sign);
      for (let n = 0; n < 3; n += 1) {
        const angle = a + ((((k * 7 + n * 5) % 9) + 0.5) / 9) * (b - a);
        const up = 1.12 + ((k * 3 + n * 4) % 5) * 0.07;
        const reach = 5.2 + ((up - 1) / 0.5) * 0.22 - 0.02;
        shape.quad(spot(angle + 0.008, reach, up), spot(angle - 0.008, reach, up), spot(angle - 0.008, reach + 0.01, up + 0.04), spot(angle + 0.008, reach + 0.01, up + 0.04), 0x8fe3a0, SKIN.sign);
      }
    }
  }
  // The bars between the panes, which lean out as they go up.
  for (let k = 0; k < 10; k += 1) {
    const angle = (k / 10) * Math.PI * 2;
    const [a, b] = [angle - 0.014, angle + 0.014];
    shape.quad(spot(b, 6.02, 0), spot(a, 6.02, 0), spot(a, 7.42, 4.3), spot(b, 7.42, 4.3), 0x59636a, SKIN.sign);
  }
  // The stairs down.
  const [hx, hz] = [TOWER.x + HATCH.x, TOWER.z + HATCH.z];
  shape.box(hx, y, hz, HATCH.half * 2, 0.03, HATCH.half * 2, 0x10161c, SKIN.sign);
  for (let n = 0; n < 3; n += 1) shape.box(hx - 0.5 + n * 0.45, y + 0.03, hz, 0.12, 0.02, 1.3, 0xf6c62d, SKIN.sign);
  for (const side of [-1, 1]) {
    shape.box(hx, y + 0.95, hz + side * HATCH.half, HATCH.half * 2, 0.06, 0.06, 0xf6c62d, SKIN.sign, 0, true);
    for (const end of [-1, 1]) shape.box(hx + end * HATCH.half, y, hz + side * HATCH.half, 0.06, 0.98, 0.06, 0xf6c62d, SKIN.sign);
  }
  board(shape, ['DOWN'], hx - HATCH.half, y + 1.1, hz, 1.1, 0.36, FACES_IN, 0x2f8f5b);
  // The door at the bottom, and a path to it.
  shape.box(TOWER.x - 5.1, FLOOR_Y, TOWER.z, 0.5, 2.7, 2.6, 0x14456b, SKIN.sign);
  for (const side of [-0.56, 0.56]) shape.box(TOWER.x - 5.37, FLOOR_Y, TOWER.z + side, 0.08, 2.3, 1.06, 0xaab2b6, SKIN.sign);
  board(shape, ['TOWER'], TOWER.x - 5.5, FLOOR_Y + 2.9, TOWER.z, 3, 0.7, FACES_DOOR, 0x14456b);
  shape.box(TOWER.x - 5.4, FLOOR_Y + 3.9, TOWER.z, 1.4, 0.14, 3.4, WHITE, SKIN.plain, 0, true);
} // prettier-ignore
