/** The rows somebody can walk along, the walk behind them, and the rail and the stairs to the grass. */

import type { Paint, PlaceBuilder, Point } from '../../places/place-builder.js';
import { innerDoor } from '../inner-door.js';
import { strut } from '../shapes.js';
import { BALL_ART, SEATS } from './ball-art.js';
import {
  BACK,
  DOOR,
  FIELD_Y,
  GATES,
  GATE_HALF_M,
  inStand,
  OPEN,
  postAt,
  RAIL_Y,
  rowShare,
  rowY,
  ROWS,
  STEPS,
  WALK,
  WALK_Y,
  type Flat,
} from './ball-plan.js';

const CONCRETE: Paint = Object.freeze({ hex: 0xb9b2a6 });
const RISER: Paint = Object.freeze({ hex: 0x9a948a });
const WALKWAY: Paint = Object.freeze({ hex: 0xa79f94 });
const STEEL: Paint = Object.freeze({ hex: 0x25443b });
const SEAT: Paint = Object.freeze({ hex: 0x2c6a50 });
const SEAT_BACK: Paint = Object.freeze({ hex: 0x1a4032 });
const NOSING: Paint = Object.freeze({ hex: 0xe0b63a });
const DARK: Paint = Object.freeze({ hex: 0x23211f });
const TEAL: Paint = Object.freeze({ hex: 0x1f5a63 });
const SEAT_M = 0.54;
const AISLE_HALF_M = 0.85;
const WALL_M = 4.2;

const metres = (a: Flat, b: Flat): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const up = ([x, z]: Flat, y: number): Point => [x, y, z];

export interface Block {
  readonly stand: number;
  readonly from: number;
  readonly to: number;
}

/** Between two aisles. Where a stand is wide there is another aisle up the middle of it. */
export const BLOCKS: readonly Block[] = Object.freeze(
  Array.from({ length: OPEN.to - OPEN.from }, (_, i) => OPEN.from + i).flatMap((stand) =>
    metres(postAt(stand).into, postAt(stand + 1).into) > 17
      ? [
          { stand, from: 0, to: 0.5 },
          { stand, from: 0.5, to: 1 },
        ]
      : [{ stand, from: 0, to: 1 }],
  ),
);

/** The two ends of a row of a block, clear of the aisles. */
export function rowEnds({ stand, from, to }: Block, share: number): readonly [number, number] {
  const long = metres(inStand(stand, 0, share), inStand(stand, 1, share));
  return [from + AISLE_HALF_M / long, to - AISLE_HALF_M / long];
}

/** Yaw of something that looks down at the field from there. */
export function towardsField(stand: number, t: number): number {
  const [from, to] = [inStand(stand, t, BACK), inStand(stand, t, 1)];
  return Math.atan2(to[0] - from[0], to[1] - from[1]);
}

export function* rows(b: PlaceBuilder): Generator<void, void, void> {
  for (let stand = OPEN.from; stand < OPEN.to; stand += 1) {
    for (let row = 0; row < ROWS; row += 1) {
      const [low, high] = [rowShare(row), rowShare(row + 1)];
      const y = rowY(row);
      const [a, c] = [inStand(stand, 0, low), inStand(stand, 1, low)];
      const [d, e] = [inStand(stand, 0, high), inStand(stand, 1, high)];
      b.quad(up(d, y), up(e, y), up(c, y), up(a, y), CONCRETE);
      const under = row === 0 ? RAIL_Y - 0.5 : rowY(row - 1);
      b.quad(up(c, under), up(a, under), up(a, y), up(c, y), RISER);
    }
    const [a, c] = [inStand(stand, 0, WALK), inStand(stand, 1, WALK)];
    const [d, e] = [inStand(stand, 0, BACK), inStand(stand, 1, BACK)];
    b.quad(up(d, WALK_Y), up(e, WALK_Y), up(c, WALK_Y), up(a, WALK_Y), WALKWAY);
    yield;
  }
  for (const block of BLOCKS) {
    for (let row = 0; row < ROWS; row += 1) {
      const [low, high] = [rowShare(row), rowShare(row + 1)];
      const y = rowY(row);
      const at = low + (high - low) * 0.78;
      const [from, to] = rowEnds(block, at);
      const [a, c] = [inStand(block.stand, from, at), inStand(block.stand, to, at)];
      const front = low + (high - low) * 0.3;
      const [d, e] = [inStand(block.stand, from, front), inStand(block.stand, to, front)];
      const long = metres(a, c);
      const strip = SEATS * SEAT_M;
      const copies = Math.ceil(long / strip - 0.02);
      for (let i = 0; i < copies; i += 1) {
        const [t0, t1] = [i / (long / strip), Math.min(1, (i + 1) / (long / strip))];
        const mix = (t: number): Flat => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
        b.quad(
          up(mix(t1), y + 0.38),
          up(mix(t0), y + 0.38),
          up(mix(t0), y + 0.86),
          up(mix(t1), y + 0.86),
          { uv: BALL_ART.seats },
          [0, 0, Math.min(1, (t1 - t0) * (long / strip)), 1],
        );
      }
      b.quad(up(a, y + 0.1), up(c, y + 0.1), up(c, y + 0.86), up(a, y + 0.86), SEAT_BACK);
      b.quad(up(a, y + 0.42), up(c, y + 0.42), up(e, y + 0.42), up(d, y + 0.42), SEAT);
    }
    yield;
  }
  // Yellow noses on the steps of the aisles.
  for (const { stand, from } of BLOCKS) {
    for (let row = 0; row < ROWS; row += 1) {
      const share = rowShare(row);
      const y = rowY(row) + 0.012;
      const long = metres(inStand(stand, 0, share), inStand(stand, 1, share));
      const half = (AISLE_HALF_M - 0.12) / long;
      const [t0, t1] = [Math.max(0, from - half), from + half];
      const deep = share - 0.0012;
      b.quad(
        up(inStand(stand, t0, deep), y),
        up(inStand(stand, t1, deep), y),
        up(inStand(stand, t1, share), y),
        up(inStand(stand, t0, share), y),
        NOSING,
      );
    }
  }
}

/** Where the rail along the field has a gap, as shares of a stand's front. */
export function railEnds(stand: number): readonly [number, number] {
  const [p, q] = [postAt(stand).into, postAt(stand + 1).into];
  const gap = GATE_HALF_M / metres(p, q);
  const isGate = (at: Flat): boolean => GATES.some((gate) => metres(gate.at, at) < 0.1);
  return [isGate(p) ? gap : 0, isGate(q) ? 1 - gap : 1];
}

function fence(b: PlaceBuilder, from: Point, to: Point): void {
  for (const y of [1.02, 0.55]) {
    strut(b, [from[0], from[1] + y, from[2]], [to[0], to[1] + y, to[2]], 0.06, STEEL);
  }
  const long = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const posts = Math.max(1, Math.round(long / 2.4));
  for (let i = 0; i <= posts; i += 1) {
    const t = i / posts;
    const at = (k: 0 | 1 | 2): number => from[k] + (to[k] - from[k]) * t;
    strut(b, [at(0), at(1) - 0.1, at(2)], [at(0), at(1) + 1.02, at(2)], 0.06, STEEL);
  }
}

export function rails(b: PlaceBuilder): void {
  for (let stand = OPEN.from; stand < OPEN.to; stand += 1) {
    const [t0, t1] = railEnds(stand);
    fence(b, up(inStand(stand, t0, 0.997), rowY(0)), up(inStand(stand, t1, 0.997), rowY(0)));
  }
  // At either end the rest of the bowl goes on without a way to it.
  for (const post of [OPEN.from, OPEN.to]) {
    fence(b, up(inStand(post, 0, 0.997), rowY(0)), up(inStand(post, 0, WALK), WALK_Y));
    fence(b, up(inStand(post, 0, WALK), WALK_Y), up(inStand(post, 0, BACK), WALK_Y));
  }
  for (const { at, into } of GATES) {
    b.at(at[0], 0, at[1], Math.atan2(into[0], into[1]), () => {
      const drop = (rowY(0) - FIELD_Y) / STEPS.count;
      for (let i = 0; i < STEPS.count; i += 1) {
        const top = rowY(0) - drop * (i + 0.5);
        b.box(
          0,
          FIELD_Y - 0.1,
          (i + 0.5) * STEPS.deep,
          1.9,
          top - FIELD_Y + 0.1,
          STEPS.deep,
          CONCRETE,
        );
        b.box(0, top, (i + 0.94) * STEPS.deep, 1.7, 0.012, 0.05, NOSING);
      }
      for (const side of [-1, 1]) {
        const end = STEPS.count * STEPS.deep;
        strut(b, [side, rowY(0) + 1.02, 0], [side, FIELD_Y + 1, end], 0.06, NOSING);
        strut(b, [side, FIELD_Y, end], [side, FIELD_Y + 1, end], 0.06, NOSING);
      }
    });
  }
}

export interface Stall {
  readonly stand: number;
  readonly t: number;
  readonly sign: readonly [number, number, number, number];
  readonly hex: number;
}
export const STALLS: readonly Stall[] = Object.freeze([
  { stand: 9, t: 0.17, sign: BALL_ART.fries, hex: 0xf0c24c },
  { stand: 10, t: 0.42, sign: BALL_ART.dogs, hex: 0xd9502f },
  { stand: 12, t: 0.5, sign: BALL_ART.fog, hex: 0x3a4f78 },
]);
/** Off the wall: the counter's middle, and where the one behind it stands. */
export const COUNTER_M = 1.9;

/** The wall under the upper deck: brick, dark doorways, stalls with lit signs, and the way out. */
export function* backWall(b: PlaceBuilder, night: boolean): Generator<void, void, void> {
  for (let stand = OPEN.from; stand < OPEN.to; stand += 1) {
    const [p, q] = [inStand(stand, 0, BACK + 0.002), inStand(stand, 1, BACK + 0.002)];
    const long = metres(p, q);
    const yaw = towardsField(stand, 0.5);
    // Square to the wall, which is not quite the way to the field.
    const square = Math.atan2(-(q[1] - p[1]), q[0] - p[0]) + Math.PI;
    const face = Math.cos(square - yaw) > 0 ? square : square + Math.PI;
    // An odd number of bays, or a column would stand in the way out.
    const pieces = Math.floor(long / WALL_M / 2) * 2 + 1;
    b.at((p[0] + q[0]) / 2, WALK_Y, (p[1] + q[1]) / 2, face, () => {
      const wide = long / pieces;
      for (let i = 0; i < pieces; i += 1) {
        const x = (i + 0.5) * wide - long / 2;
        const isDoor = stand === DOOR.stand && Math.abs(x) < 0.1;
        if (!isDoor) {
          b.panel(x, 0, 0, wide, WALL_M, { uv: BALL_ART.brick });
          if (i % 3 === 1) b.panel(x, 0, 0.03, 2.1, 3, { uv: BALL_ART.door });
        }
        b.box(x - wide / 2, 0, 0.1, 0.4, WALL_M + 0.7, 0.24, STEEL);
      }
      if (stand === DOOR.stand) {
        innerDoor(b, { half: wide / 2, top: WALL_M, paint: TEAL, mat: 0x1f5a63 }, night);
      }
      // A roof over the walk, with a line of lamps along its edge.
      const deep = 3.4;
      const y = WALL_M + 0.7;
      b.quad(
        [-long / 2, y, 0],
        [long / 2, y, 0],
        [long / 2, y, deep],
        [-long / 2, y, deep],
        SEAT_BACK,
      );
      b.quad(
        [-long / 2, y + 0.3, deep],
        [long / 2, y + 0.3, deep],
        [long / 2, y + 0.3, 0],
        [-long / 2, y + 0.3, 0],
        SEAT,
      );
      b.panel(0, y, deep, long, 0.3, TEAL);
      for (let i = 0; i < pieces; i += 1) {
        const x = (i + 0.5) * wide - long / 2;
        b.box(x, y - 0.12, deep - 0.6, 0.9, 0.1, 0.18, { hex: 0xffe9b8, glow: 1.6 });
      }
    });
    yield;
  }
  for (const { stand, t, sign, hex } of STALLS) {
    const [x, z] = inStand(stand, t, BACK + 0.004);
    b.at(x, WALK_Y, z, towardsField(stand, t), () => {
      b.box(0, 0, COUNTER_M, 3.4, 1.02, 0.6, { hex }, { hex });
      b.box(0, 1.02, COUNTER_M, 3.6, 0.07, 0.75, { hex: 0xe8ddc4 });
      b.panel(0, 0.12, COUNTER_M + 0.31, 3.1, 0.75, { uv: sign });
      b.panel(0, 1.2, 0.06, 3.3, 1.5, { uv: BALL_ART.crate });
      for (const side of [-1, 1]) b.box(side * 1.72, 0, COUNTER_M, 0.1, 3, 0.1, DARK);
      b.quad(
        [-1.9, 2.75, COUNTER_M + 0.7],
        [1.9, 2.75, COUNTER_M + 0.7],
        [1.9, 3.35, COUNTER_M - 0.5],
        [-1.9, 3.35, COUNTER_M - 0.5],
        { hex },
      );
      b.panel(0, 3.1, COUNTER_M + 0.1, 3, 0.94, { uv: sign, glow: 1.25 });
      b.panel(0, 3.1, COUNTER_M + 0.08, 3.1, 1, DARK);
    });
  }
}
