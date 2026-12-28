/**
 * The two towers and the cables they carry. Each leg is a stack of five fluted shafts, every one a
 * little slimmer than the one under it, and between the legs are four portals with pleated faces.
 */

import type { Building } from '../sights/scene.js';
import { DECK, SPAN, TOWER, cableY, over } from './bridge-plan.js';
import { block } from './deck.js';
import { PAINT } from './paint.js';
import type { Point, Shine, Steel } from './steel.js';

/** From the water up: heights, and half of its width along the bridge and across it. */
const STAGES = [
  { from: 13, to: 65, along: 8, across: 4.9 },
  { from: 66.5, to: 113, along: 5.7, across: 3.3 },
  { from: 114.2, to: 151.5, along: 5.4, across: 3 },
  { from: 152.6, to: 186.5, along: 5, across: 2.75 },
  { from: 187.4, to: 221, along: 4.3, across: 2.45 },
] as const;
const PORTALS = [
  { from: 109, to: 120.5, stage: 1 },
  { from: 148, to: 158.5, stage: 2 },
  { from: 183, to: 192.5, stage: 3 },
  { from: 213, to: 222.5, stage: 4 },
] as const;
const FLUTE_DEEP = 0.38;

interface Ring {
  /** Metres north and east of the leg's middle, anticlockwise from above. */
  readonly points: readonly (readonly [number, number])[];
  readonly hexes: readonly number[];
}

/** The outline of a leg, with stepped corners and grooves up its faces. */
function outline(along: number, across: number): Ring {
  const points: (readonly [number, number])[] = [];
  const hexes: number[] = [];
  const step = Math.min(along, across) * 0.15;
  const faces = [
    { half: across, out: along, flutes: 2, put: (u: number, v: number) => [-v, u] as const },
    { half: along, out: across, flutes: 3, put: (u: number, v: number) => [u, v] as const },
    { half: across, out: along, flutes: 2, put: (u: number, v: number) => [v, -u] as const },
    { half: along, out: across, flutes: 3, put: (u: number, v: number) => [-u, -v] as const },
  ];
  for (const { half, out, flutes, put } of faces) {
    const flat = half - step * 2;
    const add = (u: number, v: number, hex: number): void => {
      points.push(put(u, v));
      hexes.push(hex);
    };
    add(-flat, out, PAINT.orange);
    const pitch = (flat * 2) / flutes;
    for (let n = 0; n < flutes; n += 1) {
      const mid = -flat + pitch * (n + 0.5);
      const wide = pitch * 0.23;
      add(mid - wide, out, PAINT.orangeDeep);
      add(mid - wide * 0.7, out - FLUTE_DEEP, PAINT.orangeDeep);
      add(mid + wide * 0.7, out - FLUTE_DEEP, PAINT.orangeDeep);
      add(mid + wide, out, PAINT.orange);
    }
    add(flat, out, PAINT.orange);
    add(flat, out - step, PAINT.orange);
    add(flat + step, out - step, PAINT.orange);
    add(flat + step, out - step * 2, PAINT.orange);
  }
  return { points, hexes };
}

function leg(steel: Steel, s: number, off: number): void {
  const ringAt = (ring: Ring, y: number): Point[] =>
    ring.points.map(([n, e]) => over(s + n, off + e, y));
  STAGES.forEach(({ from, to, along, across }, i) => {
    const ring = outline(along, across);
    steel.walls(ringAt(ring, from), ringAt(ring, to), ring.hexes);
    const next = STAGES[i + 1];
    if (next === undefined) return;
    const above = outline(next.along, next.across);
    steel.walls(ringAt(ring, to), ringAt(above, next.from), PAINT.orangePale);
  });
  // The top steps in twice, and the cable lies over it.
  const { along, across } = STAGES[4];
  const cap = (shrink: number, y0: number, y1: number): void => {
    block(
      steel,
      [s - along + shrink, s + along - shrink],
      [off - across + shrink, off + across - shrink],
      [y0, y1],
      PAINT.orange,
      PAINT.orangePale,
    );
  };
  cap(0.25, 221, 223.6);
  cap(0.8, 223.6, 225.6);
  cap(1.4, 225.6, TOWER.top);
}

/** One portal: a tall flat beam, pleated on both faces, on stepped brackets. */
function portal(steel: Steel, s: number, y0: number, y1: number, stage: number): void {
  const size = STAGES[stage];
  if (size === undefined) return;
  const half = size.along * 0.62;
  const inner = DECK.side - size.across;
  block(steel, [s - half, s + half], [-inner, inner], [y0, y1], PAINT.orangeDeep, PAINT.orangePale);
  steel.quad(
    over(s + half, -inner, y0),
    over(s + half, inner, y0),
    over(s - half, inner, y0),
    over(s - half, -inner, y0),
    PAINT.steelUnder,
  );
  const pleats = 9;
  const wide = (inner * 2 - 1.6) / pleats;
  for (const face of [-1, 1]) {
    const out = (o: number, y: number, d: number): Point =>
      over(s + face * (half + d), face * o, y);
    // Seen from outside, `o` runs from right to left on the north face and the other way south.
    const plate = (a: number, da: number, b: number, db: number, hex: number): void => {
      const [p, q] = [out(a, y0 + 1.5, da), out(b, y0 + 1.5, db)];
      const [r, t] = [out(b, y1 - 1.7, db), out(a, y1 - 1.7, da)];
      steel.quad(q, p, t, r, hex);
    };
    for (let n = 0; n < pleats; n += 1) {
      const a = -inner + 0.8 + n * wide;
      plate(a, 0.05, a + wide / 2, 0.75, PAINT.orange);
      plate(a + wide / 2, 0.75, a + wide, 0.05, PAINT.orangePale);
    }
    const [low, high] = [s + face * half, s + face * (half + 0.95)].sort((a, b) => a - b) as [
      number,
      number,
    ];
    block(
      steel,
      [low, high],
      [-inner, inner],
      [y1 - 1.7, y1 - 0.5],
      PAINT.orange,
      PAINT.orangePale,
    );
    block(steel, [low, high], [-inner, inner], [y0, y0 + 1.5], PAINT.orange, PAINT.orangePale);
  }
  for (const side of [-1, 1]) {
    let top = y0;
    for (const [reach, deep] of [
      [4.6, 1.8],
      [3, 2.3],
      [1.5, 3.2],
    ] as const) {
      const span = [side * inner, side * (inner - reach)].sort((a, b) => a - b) as [number, number];
      const thick = half * (0.72 + reach * 0.05);
      block(steel, [s - thick, s + thick], span, [top - deep, top], PAINT.orange);
      steel.quad(
        over(s + thick, span[0], top - deep),
        over(s + thick, span[1], top - deep),
        over(s - thick, span[1], top - deep),
        over(s - thick, span[0], top - deep),
        PAINT.orangeDeep,
      );
      top -= deep;
    }
  }
}

function foot(steel: Steel, s: number, isInWater: boolean): void {
  const inner = DECK.side - STAGES[0].across;
  for (const y of [15.5, 40, 63.5]) {
    block(steel, [s - 3.6, s + 3.6], [-inner, inner], [y - 1.7, y + 1.7], PAINT.orange);
    steel.quad(
      over(s + 3.6, -inner, y - 1.7),
      over(s + 3.6, inner, y - 1.7),
      over(s - 3.6, inner, y - 1.7),
      over(s - 3.6, -inner, y - 1.7),
      PAINT.orangeDeep,
    );
  }
  for (const [low, high] of [
    [17.2, 38.3],
    [41.7, 61.8],
  ] as const) {
    for (const face of [-2.7, 2.7]) {
      steel.bar(over(s + face, -inner, low), over(s + face, inner, high), 1.9, PAINT.orange, 4);
      steel.bar(over(s + face, inner, low), over(s + face, -inner, high), 1.9, PAINT.orange, 4);
    }
  }
  block(steel, [s - 10.5, s + 10.5], [-21.5, 21.5], [-3, 10], PAINT.concrete, PAINT.concretePale);
  block(steel, [s - 9, s + 9], [-20, 20], [10, TOWER.foot], PAINT.concretePale);
  if (!isInWater) return;
  // The wall that keeps ships off, a long oval with the sea inside it.
  const ring = (grow: number, y: number): Point[] =>
    Array.from({ length: 28 }, (_, n) => {
      const turn = (n / 28) * Math.PI * 2;
      return over(s - Math.cos(turn) * (25 + grow), Math.sin(turn) * (45 + grow), y);
    });
  steel.walls(ring(0, -3), ring(0, 4.6), PAINT.concreteDeep);
  steel.walls(ring(0, 4.6), ring(-6, 4.6), PAINT.concretePale);
  steel.walls(ring(-6, 4.6), ring(-6, -3), PAINT.concreteDeep);
}

/** Lamps at the road shine up the towers, and up from the piers. The tops are lost in the night. */
const upTheTower: Shine = (_x, y) =>
  y < 66 ? 0.07 + 0.2 * Math.exp(-(y - 12) / 20) : 0.045 + 0.36 * Math.exp(-(y - 70) / 46);

function cable(steel: Steel, off: number): void {
  const sides = 5;
  const pieces = (from: number, to: number, stepM: number): void => {
    const count = Math.round((to - from) / stepM);
    const at = (n: number): Point => {
      const s = from + ((to - from) * n) / count;
      return over(s, off, cableY(s) ?? 0);
    };
    for (let n = 0; n < count; n += 1) steel.bar(at(n), at(n + 1), 0.98, PAINT.orange, sides);
  };
  pieces(SPAN.southEnd, SPAN.south, 21);
  pieces(SPAN.south, SPAN.north, 23);
  pieces(SPAN.north, SPAN.northEnd, 21);
}

export function* towers(steel: Steel): Building<void> {
  for (const s of [SPAN.south, SPAN.north]) {
    steel.lit(upTheTower, PAINT.floodlight, () => {
      for (const side of [-1, 1]) leg(steel, s, side * DECK.side);
    });
    yield;
    steel.lit(upTheTower, PAINT.floodlight, () => {
      for (const { from, to, stage } of PORTALS) portal(steel, s, from, to, stage);
      foot(steel, s, s === SPAN.south);
    });
    yield;
  }
  steel.lit(
    () => 0.07,
    PAINT.floodlight,
    () => {
      for (const side of [-1, 1]) cable(steel, side * DECK.side);
    },
  );
  yield;
}
