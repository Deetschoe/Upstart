/**
 * The five terminals on paper: which floors join which, where the gates are, and where a wall has
 * to be because no floor carries on. In metres from the middle of a terminal's own front doors:
 * `a` runs into the building and `b` to the right of whoever walks in.
 *
 * Drawing it, walking into it and using it all read this file, so they cannot disagree.
 */

import type { Blocker } from '../world/blockers.js';

import { FLOOR_Y, PLACINGS, type Placing, type TerminalId } from './site.js';

export interface Box {
  readonly a0: number;
  readonly a1: number;
  readonly b0: number;
  readonly b1: number;
  readonly high: number;
}

export const box = (a0: number, a1: number, b0: number, b1: number, high: number): Box =>
  Object.freeze({ a0, a1, b0, b1, high });

export const HALL = Object.freeze({
  /** The high hall: check-in, security, and the first of the lounge. */
  deep: 86,
  half: 32,
  /** Where the check-in hall ends and where the lounge begins. */
  security: 40,
  gates: 62,
  eaves: 10.5,
  crown: 14.5,
  partition: 5,
});
/** The low roof over the arms and the piers. */
export const PIER_HIGH = 6;
export const DOOR_HALF = 2.5;
export const WALL_THICK = 0.4;
export const GATE_HALF = 1.3;

/** The jet bridge: from the wall out to the aircraft door, uphill all the way. */
export const BRIDGE = Object.freeze({ long: 17.6, half: 1.45, rise: 2.5 });
/** From the wall to the middle of a plane, and how far its middle is to the side of the bridge. */
const PLANE_OUT_M = 27;
const PLANE_ASIDE_M = -3.6;

export interface Gate {
  /** What the sign says: A1, B4. */
  readonly id: string;
  readonly a: number;
  readonly b: number;
  /** Out through the wall, towards the plane. */
  readonly outA: number;
  readonly outB: number;
}

export interface Terminal extends Placing {
  /** Over the kerb. */
  readonly name: string;
  /** On the signs: `1`, `2`, `3`, `A`, `G`. */
  readonly short: string;
  readonly letters: readonly string[];
  readonly international: boolean;
  /** The floors past security. They touch where you can walk from one to the next. */
  readonly floors: readonly Box[];
  readonly gates: readonly Gate[];
  /** Offices either side of the hall, which nobody is let into. */
  readonly wings: readonly Box[];
  /** Whether bags come back here, in the wing on the right. */
  readonly hasClaim: boolean;
}

/** The hall the bags come back in, and the way to it off the way out from the gates. */
export const CLAIM = box(30, 58, 33, 74, 4.6);
export const CLAIM_WAY = box(46, 52, 28, 33, 3.4);

const gate = (id: string, a: number, b: number, outA: number, outB: number): Gate =>
  Object.freeze({ id, a, b, outA, outB });

const lounge = (b0: number, b1: number): Box => box(HALL.gates, HALL.deep, b0, b1, PIER_HIGH);
const placing = (id: TerminalId): Placing => {
  const found = PLACINGS.find((one) => one.id === id);
  if (found === undefined) throw new Error(`The airport has no place for ${id}`);
  return found;
};

/** Two piers on two arms. The letters are for the arm on the left and the one on the right. */
function forked(
  id: TerminalId,
  name: string,
  short: string,
  left: string,
  right: string,
): Terminal {
  const gates = (letter: string, side: 1 | -1): Gate[] => [
    gate(`${letter}1`, 108, side * 54, 0, -side),
    gate(`${letter}2`, 108, side * 80, 0, side),
    gate(`${letter}3`, 148, side * 54, 0, -side),
    gate(`${letter}4`, 148, side * 80, 0, side),
  ];
  return Object.freeze({
    ...placing(id),
    name,
    short,
    letters: Object.freeze([left, right]),
    international: false,
    floors: Object.freeze([
      lounge(-80, 80),
      box(86, 170, -80, -54, PIER_HIGH),
      box(86, 170, 54, 80, PIER_HIGH),
    ]),
    gates: Object.freeze([...gates(left, -1), ...gates(right, 1)]),
    wings: Object.freeze([box(0, 60, -80, -32.6, 9.5), box(0, 60, 32.6, 80, 9.5)]),
    hasClaim: true,
  });
}

/** One long pier along the edge of the field, leading away from the road that runs between. */
function alongside(id: TerminalId, letter: string, side: 1 | -1): Terminal {
  return Object.freeze({
    ...placing(id),
    name: `International Terminal ${letter}`,
    short: letter,
    letters: Object.freeze([letter]),
    international: true,
    floors: Object.freeze([side < 0 ? lounge(-165, 32) : lounge(-32, 165)]),
    gates: Object.freeze([
      gate(`${letter}1`, 86, side * 52, 1, 0),
      gate(`${letter}2`, 86, side * 92, 1, 0),
      gate(`${letter}3`, 62, side * 106, -1, 0),
      gate(`${letter}4`, 86, side * 132, 1, 0),
      gate(`${letter}5`, 62, side * 146, -1, 0),
    ]),
    wings: Object.freeze([]),
    hasClaim: false,
  });
}

/** In the order the loop passes them, which is the order of the letters. */
export const TERMINALS: readonly Terminal[] = Object.freeze([
  alongside('intlA', 'A', -1),
  forked('t1', 'Harvey Milk Terminal 1', '1', 'C', 'B'),
  Object.freeze({
    ...placing('t2'),
    name: 'Terminal 2',
    short: '2',
    letters: Object.freeze(['D']),
    international: false,
    floors: Object.freeze([lounge(-32, 32), box(86, 200, -13, 13, PIER_HIGH)]),
    gates: Object.freeze([
      gate('D1', 108, -13, 0, -1),
      gate('D2', 108, 13, 0, 1),
      gate('D3', 147, -13, 0, -1),
      gate('D4', 147, 13, 0, 1),
      gate('D5', 184, -13, 0, -1),
      gate('D6', 184, 13, 0, 1),
    ]),
    wings: Object.freeze([box(0, 86, -80, -32.6, 9.5), box(0, 86, 32.6, 80, 9.5)]),
    hasClaim: true,
  }),
  forked('t3', 'Terminal 3', '3', 'F', 'E'),
  alongside('intlG', 'G', 1),
]);

export function terminalOf(id: TerminalId): Terminal {
  const found = TERMINALS.find((one) => one.id === id);
  if (found === undefined) throw new Error(`There is no terminal ${id}`);
  return found;
}

/** The gate with this name, and whose it is. */
export function findGate(id: string): { readonly terminal: Terminal; readonly gate: Gate } | null {
  for (const terminal of TERMINALS) {
    const found = terminal.gates.find((one) => one.id === id);
    if (found !== undefined) return { terminal, gate: found };
  }
  return null;
}

// --- From paper to the world ---------------------------------------------------------------------

export const worldX = (t: Placing, a: number, b: number): number => t.x + t.inX * a - t.inZ * b;
export const worldZ = (t: Placing, a: number, b: number): number => t.z + t.inZ * a + t.inX * b;
export const localA = (t: Placing, x: number, z: number): number =>
  (x - t.x) * t.inX + (z - t.z) * t.inZ;
export const localB = (t: Placing, x: number, z: number): number =>
  (z - t.z) * t.inX - (x - t.x) * t.inZ;
/** How far a terminal is turned from the one that lies square with the world. */
export const turnOf = (t: Placing): number => Math.atan2(-t.inZ, t.inX);

export function toBlocker(t: Placing, { a0, a1, b0, b1, high }: Box): Blocker {
  const [x0, x1] = [worldX(t, a0, b0), worldX(t, a1, b1)];
  const [z0, z1] = [worldZ(t, a0, b0), worldZ(t, a1, b1)];
  return Object.freeze({
    minX: Math.min(x0, x1),
    maxX: Math.max(x0, x1),
    minZ: Math.min(z0, z1),
    maxZ: Math.max(z0, z1),
    maxY: FLOOR_Y + high,
  });
}

// --- Walls -----------------------------------------------------------------------------------------

export interface Wall extends Box {
  /** Out of the building. */
  readonly outA: number;
  readonly outB: number;
}

const HALL_FLOOR = box(0, HALL.gates, -HALL.half, HALL.half, HALL.eaves);
const NEAR = 0.01;

/** Cuts the holes out of a stretch, and gives what is left. */
export function without(
  from: number,
  to: number,
  holes: readonly (readonly [number, number])[],
): (readonly [number, number])[] {
  let left: (readonly [number, number])[] = [[from, to]];
  for (const [h0, h1] of holes) {
    left = left.flatMap(([s0, s1]) => {
      if (h1 <= s0 || h0 >= s1) return [[s0, s1] as const];
      const pieces: (readonly [number, number])[] = [];
      if (h0 > s0) pieces.push([s0, h0]);
      if (h1 < s1) pieces.push([h1, s1]);
      return pieces;
    });
  }
  return left.filter(([s0, s1]) => s1 - s0 > NEAR);
}

/** Every edge of a floor that does not carry on into the next one, less the ways to the planes. */
export function wallsOf(t: Terminal): readonly Wall[] {
  const rooms = [HALL_FLOOR, ...t.floors];
  const walls: Wall[] = [];
  for (const room of rooms) {
    for (const side of [-1, 1] as const) {
      const a = side < 0 ? room.a0 : room.a1;
      // The front of the hall has doors in it, and is a wall of its own.
      if (a > 0) {
        const holes = [
          ...rooms
            .filter((next) => next !== room && next.a0 <= a + NEAR && next.a1 >= a - NEAR)
            .map((next) => [next.b0, next.b1] as const),
          ...t.gates
            .filter((one) => one.outA === side && Math.abs(one.a - a) < NEAR)
            .map((one) => [one.b - GATE_HALF, one.b + GATE_HALF] as const),
        ];
        for (const [b0, b1] of without(room.b0, room.b1, holes)) {
          const [a0, a1] = side < 0 ? [a - WALL_THICK, a] : [a, a + WALL_THICK];
          walls.push(Object.freeze({ ...box(a0, a1, b0, b1, room.high), outA: side, outB: 0 }));
        }
      }
      const b = side < 0 ? room.b0 : room.b1;
      const holes = [
        ...rooms
          .filter((next) => next !== room && next.b0 <= b + NEAR && next.b1 >= b - NEAR)
          .map((next) => [next.a0, next.a1] as const),
        ...t.gates
          .filter((one) => one.outB === side && Math.abs(one.b - b) < NEAR)
          .map((one) => [one.a - GATE_HALF, one.a + GATE_HALF] as const),
        ...(t.hasClaim && room === HALL_FLOOR && side > 0
          ? [[CLAIM_WAY.a0, CLAIM_WAY.a1] as const]
          : []),
      ];
      for (const [a0, a1] of without(room.a0, room.a1, holes)) {
        const [b0, b1] = side < 0 ? [b - WALL_THICK, b] : [b, b + WALL_THICK];
        walls.push(Object.freeze({ ...box(a0, a1, b0, b1, room.high), outA: 0, outB: side }));
      }
    }
  }
  return Object.freeze(walls);
}

// --- At a gate ---------------------------------------------------------------------------------------

/** A point `out` metres outside the wall at a gate and `side` metres to the right on the way out. */
export function atGate(g: Gate, out: number, side: number): readonly [number, number] {
  return [g.a + g.outA * out - g.outB * side, g.b + g.outB * out + g.outA * side];
}

/** The box between two such points. */
export function gateBox(
  g: Gate,
  out0: number,
  out1: number,
  side0: number,
  side1: number,
  high: number,
): Box {
  const [a0, b0] = atGate(g, out0, side0);
  const [a1, b1] = atGate(g, out1, side1);
  return box(Math.min(a0, a1), Math.max(a0, a1), Math.min(b0, b1), Math.max(b0, b1), high);
}

/** Which way a plan heading looks: 0 along `b`, a quarter turn along `a`. */
export const headingOut = (g: Gate): number => Math.atan2(g.outA, g.outB);

/** Where a plane stands, nose to the gate, with its left front door at the end of the bridge. */
export function planeAt(g: Gate): readonly [number, number] {
  return atGate(g, PLANE_OUT_M, PLANE_ASIDE_M);
}

/** How far out along a bridge and how far off its middle, or `null` when it is not on one. */
export function onBridge(t: Terminal, a: number, b: number): { gate: Gate; out: number } | null {
  for (const one of t.gates) {
    const out = (a - one.a) * one.outA + (b - one.b) * one.outB;
    if (out < 0 || out > BRIDGE.long + 0.6) continue;
    const side = (b - one.b) * one.outA - (a - one.a) * one.outB;
    if (Math.abs(side) <= BRIDGE.half + 0.3) return { gate: one, out };
  }
  return null;
}

/** Whether a point is on a floor of this terminal, the bridges not counted. */
export function insideTerminal(t: Terminal, a: number, b: number): boolean {
  if (a > 0.4 && a <= HALL.gates && Math.abs(b) < HALL.half) return true;
  if (
    t.hasClaim &&
    [CLAIM, CLAIM_WAY].some((f) => a >= f.a0 && a <= f.a1 && b >= f.b0 && b <= f.b1)
  )
    return true;
  return t.floors.some((f) => a >= f.a0 && a <= f.a1 && b >= f.b0 && b <= f.b1);
}

/** How far a point in the world is from a terminal, nothing on its floors. */
export function awayFrom(t: Terminal, x: number, z: number): number {
  const [a, b] = [localA(t, x, z), localB(t, x, z)];
  if (insideTerminal(t, a, b) || onBridge(t, a, b) !== null) return 0;
  return Math.hypot(Math.max(0, -a, a - 60), Math.max(0, Math.abs(b) - 32));
}

/** Height of the underside of the high roof above the floor. */
export function roofAt(a: number): number {
  const t = (a + 9) / (HALL.deep + 13);
  return (
    HALL.eaves +
    (HALL.crown - HALL.eaves) * Math.sin(Math.PI * Math.min(1, Math.max(0, t * 0.86 + 0.07)))
  );
}
