/** A terminal from outside, in its own plan: roofs, glass, name, kerb, and a bridge to every plane. */

import { DARK, FACES_DOOR, label, planShape, put, stand, STEEL, WHITE, YELLOW } from './draw.js';
import { BOLLARD_A, BOLLARDS, COLUMN_A, COLUMNS, GLASS_WALLS, wingsOf } from './hall-plan.js';
import { TERRACE } from './heights.js';
import { drawTerrace } from './heights-mesh.js';
import { SKIN, type Shape } from './shape.js';
import { panel } from './signs.js';
import {
  atGate, BRIDGE, CLAIM_WAY, DOOR_HALF, HALL, headingOut, PIER_HIGH, roofAt, wallsOf, type Gate, type Terminal,
} from './terminals.js'; // prettier-ignore

const WINDOW = 0x5d7f8c;
const ROOF = 0xc9cfd0;
const CEILING = 0xeeece5;
const FASCIA = 0xe3e5e3;
/** Under the glass of the piers, and where it stops. */
const SILL = 0.45;
const HEAD = 4.7;
const PANE_M = 4;

function wings(shape: Shape, t: Terminal): void {
  for (const w of t.wings) {
    if (!t.hasClaim || w.b0 < 0) stand(shape, w, WHITE, SKIN.plain);
    // There is a hall in this one, so it has no wall of its own on the side of the way in.
    else
      for (const part of wingsOf(t).filter(({ b1 }) => b1 === w.b1))
        stand(shape, part, WHITE, SKIN.plain);
    const [long, wide] = [w.a1 - w.a0, w.b1 - w.b0];
    const [midA, midB] = [(w.a0 + w.a1) / 2, (w.b0 + w.b1) / 2];
    const outer = midB < 0 ? w.b0 : w.b1;
    for (const y of [1.4, 5.4]) {
      for (const a of [w.a0, w.a1]) put(shape, a, y, midB, 0.24, 2.4, wide - 4, WINDOW);
      put(shape, midA, y, outer, long - 6, 2.4, 0.24, WINDOW);
      for (let n = 1; n < 11; n += 1) {
        put(shape, w.a0 - 0.1, y, midB + (wide - 4) * (n / 11 - 0.5), 0.2, 2.4, 0.16, WHITE);
      }
    }
    put(shape, midA, w.high, midB, long + 1.2, 0.5, wide + 0.8, ROOF, SKIN.plain, 0, true);
    for (let a = w.a0 + 14; a < w.a1 - 6; a += 24) {
      // People stand there.
      if (t.id === 't2' && midB < 0 && a > TERRACE.a0 - 4) continue;
      put(shape, a, w.high + 0.5, midB, 6, 2.2, 9, STEEL, SKIN.plain);
    }
  }
}

/** The high roof is one long wing. Its underside is what you look up at. */
function highRoof(shape: Shape): void {
  const steps = 22;
  const from = -9;
  const to = HALL.deep + 4;
  const reach = HALL.half + 1;
  const thick = 0.7;
  for (let n = 0; n < steps; n += 1) {
    const a0 = from + ((to - from) * n) / steps;
    const a1 = from + ((to - from) * (n + 1)) / steps;
    const y0 = roofAt(a0);
    const y1 = roofAt(a1);
    const lit = n % 2 === 0 ? 0xf4f2ec : 0xe6e3da;
    shape.quad([a0, y0 + thick, reach], [a1, y1 + thick, reach], [a1, y1 + thick, -reach], [a0, y0 + thick, -reach], 0xd9dfe0);
    shape.quad([a0, y0, -reach], [a1, y1, -reach], [a1, y1, reach], [a0, y0, reach], lit, SKIN.ceiling);
    shape.quad([a0, y0, reach], [a1, y1, reach], [a1, y1 + thick, reach], [a0, y0 + thick, reach], WHITE);
    shape.quad([a1, y1, -reach], [a0, y0, -reach], [a0, y0 + thick, -reach], [a1, y1 + thick, -reach], WHITE);
    if (a1 <= 0 || a0 >= HALL.deep) continue;
    // Between the tops of the walls and the roof, seen from both sides.
    const [f0, f1] = [Math.max(0, a0), Math.min(HALL.deep, a1)];
    const low = f0 < HALL.gates - 1 ? HALL.eaves : PIER_HIGH;
    for (const b of [-HALL.half, HALL.half]) {
      const [p, q, r, s] = [
        [f0, low, b], [f1, low, b], [f1, roofAt(f1), b], [f0, roofAt(f0), b],
      ] as const; // prettier-ignore
      shape.quad(p, q, r, s, 0xcfd9da, SKIN.sign);
      shape.quad(q, p, s, r, 0xcfd9da, SKIN.sign);
    }
  }
  for (const [a, side] of [[from, -1], [to, 1]] as const) {
    const y = roofAt(a);
    shape.quad([a, y, side * reach], [a, y, -side * reach], [a, y + thick, -side * reach], [a, y + thick, side * reach], WHITE);
  }
} // prettier-ignore

/** The low roofs of the arms and piers, each with a line of daylight down its middle. */
function lowRoofs(shape: Shape, t: Terminal): void {
  for (const floor of t.floors) {
    const isLounge = floor.a0 === HALL.gates;
    const parts = isLounge
      ? ([
          [floor.b0, -HALL.half],
          [HALL.half, floor.b1],
        ] as const)
      : ([[floor.b0, floor.b1]] as const);
    for (const [b0, b1] of parts) {
      if (b1 - b0 < 0.1) continue;
      const [midA, midB] = [(floor.a0 + floor.a1) / 2, (b0 + b1) / 2];
      const [long, wide] = [floor.a1 - floor.a0, b1 - b0];
      put(shape, midA, PIER_HIGH, midB, long, 0.05, wide, CEILING, SKIN.ceiling, 0, true);
      put(shape, midA, PIER_HIGH + 0.05, midB, long + 1.2, 0.6, wide + 1.2, ROOF, SKIN.plain, 0, true);
      const along = long > wide;
      const run = (along ? long : wide) - 6;
      put(shape, midA, PIER_HIGH + 0.65, midB, along ? run : 5, 0.9, along ? 5 : run, 0xa9c4cb);
      put(shape, midA, PIER_HIGH - 0.04, midB, along ? run : 3.2, 0.05, along ? 3.2 : run, 0xfff8e6, SKIN.sign, 0, true);
    }
  }
} // prettier-ignore

/** Solid round the hall; past security a sill, bars, and glass between them. */
function walls(shape: Shape, glass: Shape, t: Terminal): void {
  if (t.hasClaim) {
    const { a0, a1, high } = CLAIM_WAY;
    stand(shape, { a0, a1, b0: HALL.half, b1: HALL.half + 0.6, high: HALL.eaves }, WHITE, SKIN.plain, high);
  }
  for (const w of wallsOf(t)) {
    if (w.high > PIER_HIGH) {
      stand(shape, w, WHITE, SKIN.plain);
      continue;
    }
    stand(shape, { ...w, high: SILL }, STEEL, SKIN.plain);
    stand(shape, w, FASCIA, SKIN.sign, HEAD);
    const alongA = w.outB !== 0;
    const long = alongA ? w.a1 - w.a0 : w.b1 - w.b0;
    const bars = Math.max(1, Math.round(long / PANE_M));
    for (let n = 0; n <= bars; n += 1) {
      const at = (alongA ? w.a0 : w.b0) + (long * n) / bars;
      const a = alongA ? at : (w.a0 + w.a1) / 2;
      const b = alongA ? (w.b0 + w.b1) / 2 : at;
      put(shape, a, SILL, b, alongA ? 0.16 : 0.24, HEAD - SILL, alongA ? 0.24 : 0.16, STEEL, SKIN.plain);
    }
    if (alongA) paneAlongA(glass, (w.b0 + w.b1) / 2, SILL, HEAD, w.a0, w.a1);
    else pane(glass, (w.a0 + w.a1) / 2, SILL, HEAD, w.b0, w.b1);
  }
} // prettier-ignore

function pane(shape: Shape, a: number, y0: number, y1: number, b0: number, b1: number): void {
  shape.quad([a, y0, b0], [a, y0, b1], [a, y1, b1], [a, y1, b0], WHITE);
  shape.quad([a, y0, b1], [a, y0, b0], [a, y1, b0], [a, y1, b1], WHITE);
}

function paneAlongA(shape: Shape, b: number, y0: number, y1: number, a0: number, a1: number): void {
  shape.quad([a0, y0, b], [a1, y0, b], [a1, y1, b], [a0, y1, b], WHITE);
  shape.quad([a1, y0, b], [a0, y0, b], [a0, y1, b], [a1, y1, b], WHITE);
}

function ends(shape: Shape, glass: Shape): void {
  const { half, deep } = HALL;
  const top = roofAt(0);
  for (let n = 0; n <= 16; n += 1) {
    const b = -half + n * 4;
    const foot = b === 0 ? 3.4 : 0;
    put(shape, 0, foot, b, 0.22, top - foot, 0.16, STEEL, SKIN.plain, 0, foot > 0);
    put(shape, deep, PIER_HIGH, b, 0.22, roofAt(deep) - PIER_HIGH, 0.16, STEEL, SKIN.plain, 0, true);
  }
  for (const y of [3.4, 7]) put(shape, 0, y, 0, 0.18, 0.14, half * 2, STEEL, SKIN.plain, 0, true);
  put(shape, deep, PIER_HIGH, 0, 0.4, 0.5, half * 2, FASCIA, SKIN.sign, 0, true);
  for (const side of [-1, 1]) {
    const long = half - DOOR_HALF;
    put(shape, 0, 0, side * (DOOR_HALF + long / 2), 0.3, 0.4, long, STEEL, SKIN.plain);
    put(shape, 0, 0, side * DOOR_HALF, 0.3, 3.4, 0.2, DARK, SKIN.plain);
  }
  pane(glass, 0, 0, top, -half, -DOOR_HALF);
  pane(glass, 0, 0, top, DOOR_HALF, half);
  pane(glass, 0, 3.4, top, -DOOR_HALF, DOOR_HALF);
  pane(glass, deep, PIER_HIGH, roofAt(deep), -half, half);
  for (const wall of GLASS_WALLS) pane(glass, (wall.a0 + wall.a1) / 2, 0, wall.high, wall.b0, wall.b1);
} // prettier-ignore

function kerb(shape: Shape, t: Terminal): void {
  for (const b of COLUMNS) put(shape, COLUMN_A, 0, b, 0.7, roofAt(COLUMN_A), 0.7, WHITE, SKIN.plain);
  for (const b of BOLLARDS) {
    put(shape, BOLLARD_A, 0, b, 0.26, 0.95, 0.26, 0xe0b13c, SKIN.plain);
    put(shape, BOLLARD_A, 0.72, b, 0.28, 0.12, 0.28, DARK, SKIN.plain);
  }
  // Read from the car, over the doors: the number as large as it will go, then the rest.
  label(shape, t.name.toUpperCase(), -8.9, roofAt(-9) + 0.95, 0, 2, FACES_DOOR, 0x2a8494);
  panel(shape, ['DEPARTURES'], -0.4, 3.62, 0, 9, 1.3, FACES_DOOR, 0x15181c, WHITE);
  for (const side of [-1, 1]) {
    panel(shape, [t.short], COLUMN_A - 0.55, 4.6, side * 14, 2.6, 2.6, FACES_DOOR, YELLOW, 0x15181c);
  }
} // prettier-ignore

/** From a gate to the side of its plane, uphill, with a hood at the end that closes on the hull. */
function bridge(shape: Shape, glass: Shape, g: Gate): void {
  const { long, half, rise } = BRIDGE;
  const turn = headingOut(g);
  const end = long + 0.8;
  const at = (out: number, side: number, y: number): readonly [number, number, number] => {
    const [a, b] = atGate(g, out, side);
    return [a, y, b];
  };
  const floor = (out: number): number => bridgeFloor(out);
  const tall = 2.75;
  const face = (
    p: readonly [number, number, number], q: readonly [number, number, number],
    r: readonly [number, number, number], s: readonly [number, number, number], hex: number,
  ): void => {
    shape.quad(p, q, r, s, hex, SKIN.sign);
    shape.quad(q, p, s, r, hex, SKIN.sign);
  };
  const steps = [0.4, LEVEL_M, 9.1, LEVEL_M + SLOPE_M, end];
  for (let n = 0; n + 1 < steps.length; n += 1) {
    const o0 = steps[n] ?? 0;
    const o1 = steps[n + 1] ?? end;
    const [y0, y1] = [floor(o0), floor(o1)];
    face(at(o0, -half, y0), at(o1, -half, y1), at(o1, half, y1), at(o0, half, y0), 0x59656c);
    face(at(o0, -half, y0 + tall), at(o1, -half, y1 + tall), at(o1, half, y1 + tall), at(o0, half, y0 + tall), 0xe7e8e4);
    for (const side of [-half, half]) {
      // The last stretch on the plane's side is the way in.
      if (side < 0 && n === steps.length - 2) continue;
      face(at(o0, side, y0 - 0.25), at(o1, side, y1 - 0.25), at(o1, side, y1 + 0.95), at(o0, side, y0 + 0.95), 0xd5d9d8);
      face(at(o0, side, y0 + 2.05), at(o1, side, y1 + 2.05), at(o1, side, y1 + tall + 0.15), at(o0, side, y0 + tall + 0.15), 0xd5d9d8);
      face(at(o0, side, y0 + 0.95), at(o0 + 0.18, side, y0 + 0.95), at(o0 + 0.18, side, y0 + 2.05), at(o0, side, y0 + 2.05), STEEL);
      glass.quad(at(o0, side, y0 + 0.95), at(o1, side, y1 + 0.95), at(o1, side, y1 + 2.05), at(o0, side, y0 + 2.05), WHITE);
      glass.quad(at(o1, side, y1 + 0.95), at(o0, side, y0 + 0.95), at(o0, side, y0 + 2.05), at(o1, side, y1 + 2.05), WHITE);
    }
  }
  // The blind end, the hood towards the hull, and the leg it all stands on.
  const y = floor(end);
  face(at(end, -half, y - 0.25), at(end, half, y - 0.25), at(end, half, y + tall), at(end, -half, y + tall), 0xd5d9d8);
  for (const out of [15.2, end]) {
    face(at(out, -half, y - 0.1), at(out, -half - 0.5, y - 0.1), at(out, -half - 0.5, y + tall), at(out, -half, y + tall), DARK);
  }
  face(at(15.2, -half, y + tall), at(15.2, -half - 0.5, y + tall), at(end, -half - 0.5, y + tall), at(end, -half, y + tall), DARK);
  const [la, lb] = atGate(g, 13.4, 0);
  shape.box(la, -0.2, lb, 0.7, rise + 0.1, 0.5, STEEL, SKIN.plain, turn);
  shape.box(la, -0.2, lb, 2.6, 0.7, 0.9, DARK, SKIN.plain, turn);
  // Its number, for the pilots.
  const [na, nb] = atGate(g, 1.2, -half - 1.6);
  panel(shape, [g.id], na, 5, nb, 2.2, 1.4, turn, YELLOW, 0x15181c);
} // prettier-ignore

/** Level just past the door, where people wait, and again beside the plane. */
const LEVEL_M = 3;
const SLOPE_M = 12.2;

/** How high the floor of a bridge is above the terminal's, so far out. */
export function bridgeFloor(out: number): number {
  return BRIDGE.rise * Math.min(1, Math.max(0, (out - LEVEL_M) / SLOPE_M));
}

export function* drawShell(t: Terminal): Generator<void, { solid: Shape; glass: Shape }> {
  const solid = planShape();
  const glass = planShape();
  wings(solid, t);
  highRoof(solid);
  yield;
  lowRoofs(solid, t);
  walls(solid, glass, t);
  yield;
  ends(solid, glass);
  kerb(solid, t);
  if (t.id === 't2') drawTerrace(solid, glass);
  yield;
  for (const g of t.gates) bridge(solid, glass, g);
  return { solid, glass };
}

/** One leaf of the front doors, drawn round its own middle. */
export function drawLeaf(shape: Shape): void {
  const wide = DOOR_HALF;
  put(shape, 0, 0.02, 0, 0.1, 0.22, wide, STEEL, SKIN.plain);
  put(shape, 0, 3.1, 0, 0.1, 0.2, wide, STEEL, SKIN.plain, 0, true);
  for (const side of [-1, 1]) {
    put(shape, 0, 0.02, side * (wide / 2 - 0.07), 0.1, 3.26, 0.14, STEEL, SKIN.plain);
  }
  put(shape, 0, 1.25, 0, 0.05, 0.14, wide - 0.2, 0x2f7f86, SKIN.sign, 0, true);
}
