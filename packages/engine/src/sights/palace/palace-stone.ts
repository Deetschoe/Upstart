/**
 * The carving of the Palace of Fine Arts, which only shows from close by: fluted shafts and leafy
 * capitals round the plain ones the city is baked with, the coffers of the dome, the reliefs, the
 * floor and the stairs, and the women who stand with their faces to the great boxes and weep.
 */

import type { Paint, PlaceBuilder, Point } from '../../places/place-builder.js';
import { onRing, PALACE_PLAN as P } from '../../world/landmarks/palace-plan.js';
import type { Building } from '../scene.js';
import { ball, lathe } from '../shapes.js';
import { PALACE_ART as ART } from './palace-art.js';
import {
  FLOOR_Y,
  groundUnder,
  LEVEL_R,
  PALACE_LAID,
  PAVED_BY_M,
  PAVED_M,
  stairAt,
  STAIRS,
  STAIRS_R,
} from './palace-land.js';

const EIGHTH = Math.PI / 4;
const TERRACOTTA: Paint = Object.freeze({ hex: 0xc98d5c });
const DEEP: Paint = Object.freeze({ hex: 0xa96c42 });
const PALE: Paint = Object.freeze({ hex: 0xe9d2a8 });
const STONE: Paint = Object.freeze({ hex: 0xd8bb8e });
const SHADE: Paint = Object.freeze({ hex: 0xb2905f });
const LEAF: Paint = Object.freeze({ hex: 0xf0dcb4 });
const TREAD: Paint = Object.freeze({ hex: 0xd3bf9b });
const RISER: Paint = Object.freeze({ hex: 0xa0855f });
const LAMP: Paint = Object.freeze({ hex: 0xffd592 });

/** Turns local +z from the middle of the rotunda out over face `index`. */
const faceYaw = (index: number): number => Math.PI / 2 + index * EIGHTH;

/** Where every column stands, in metres of the plan with north at minus z. */
export interface Column {
  readonly x: number;
  readonly z: number;
  readonly r: number;
  readonly base: number;
  readonly top: number;
  /** `-1` or `1` in the colonnade, `0` in the rotunda. */
  readonly wing: number;
}

export const COLUMNS: readonly Column[] = Object.freeze([
  ...Array.from({ length: 16 }, (_, i): Column => {
    const [turn, side] = [Math.floor(i / 2) * EIGHTH, i % 2 === 0 ? -P.columnSide : P.columnSide];
    const out = P.columnOut - 0.6;
    return {
      x: Math.cos(turn) * out - Math.sin(turn) * side,
      z: -(Math.sin(turn) * out + Math.cos(turn) * side),
      r: 1.02,
      base: 2.6,
      top: P.beam,
      wing: 0,
    };
  }),
  // Eight more inside, each with somebody standing on it.
  ...Array.from({ length: 8 }, (_, i): Column => {
    const turn = (i + 0.5) * EIGHTH;
    return {
      x: Math.cos(turn) * 14.1,
      z: -Math.sin(turn) * 14.1,
      r: 0.62,
      base: 1.6,
      top: 15,
      wing: 0,
    };
  }),
  ...[-1, 1].flatMap((wing) =>
    Array.from({ length: P.columns * 2 }, (_, i): Column => {
      const turn = wing * (P.from + ((P.to - P.from) * Math.floor(i / 2)) / (P.columns - 1));
      const [along, across] = onRing(i % 2 === 0 ? P.ringIn : P.ringOut, turn);
      return { x: along, z: -across, r: 0.86, base: 1.4, top: P.wingBeam, wing };
    }),
  ),
]);

/** Grooves all the way up, a moulded foot, and two rows of leaves with four curls over them. */
function column(b: PlaceBuilder, { x, z, r, base, top }: Column): void {
  const sides = r > 1 ? 24 : 16;
  const neck = top - r * 2.1;
  const at = (i: number, up: number, wide: number): Point => {
    const turn = (i / sides) * Math.PI * 2;
    const radius = wide * (i % 2 === 0 ? 1.05 : 0.93);
    return [x + Math.sin(turn) * radius, up, z + Math.cos(turn) * radius];
  };
  for (let i = 0; i < sides; i += 1) {
    b.quad(
      at(i, base, r),
      at(i + 1, base, r),
      at(i + 1, neck, r * 0.9),
      at(i, neck, r * 0.9),
      i % 2 === 0 ? TERRACOTTA : DEEP,
    );
  }
  if (r < 0.7) {
    // These are in the city only from here on, so they need the rest of themselves as well.
    b.box(x, 0, z, r * 2.7, base, r * 2.7, STONE);
    lathe(
      b,
      x,
      neck,
      z,
      [
        [r * 0.9, 0],
        [r * 1.4, r * 2.1],
      ],
      STONE,
      10,
    );
  }
  lathe(
    b,
    x,
    base,
    z,
    [
      [r * 1.34, 0],
      [r * 1.36, r * 0.22],
      [r * 1.16, r * 0.34],
      [r * 1.22, r * 0.52],
      [r * 1.02, r * 0.6],
    ],
    PALE,
    r > 1 ? 14 : 8,
  );
  // The bell under the leaves is in the city already. The leaves curl out and over at the tip.
  const leaves = (count: number, foot: number, high: number, wide: number, from: number): void => {
    for (let i = 0; i < count; i += 1) {
      b.at(x, 0, z, ((i + from) / count) * Math.PI * 2, () => {
        const [w, tip] = [wide / 2, foot + high];
        const [z0, z1, z2] = [r * 0.94, r * 1.12, r * 1.42];
        const half = foot + high * 0.62;
        b.quad([-w * 0.7, foot, z0], [w * 0.7, foot, z0], [w, half, z1], [-w, half, z1], PALE);
        b.quad([-w, half, z1], [w, half, z1], [w * 0.55, tip, z2], [-w * 0.55, tip, z2], LEAF);
        b.triangle(
          [-w * 0.55, tip, z2],
          [w * 0.55, tip, z2],
          [0, tip - high * 0.2, z2 + r * 0.1],
          LEAF,
        );
        if (r > 1)
          b.quad([w, half, z1], [-w, half, z1], [-w * 0.55, tip, z2], [w * 0.55, tip, z2], SHADE);
      });
    }
  };
  leaves(r > 1 ? 9 : 6, neck, r * 0.95, r * 0.66, 0);
  leaves(r > 1 ? 9 : 6, neck + r * 0.5, r * 1.05, r * 0.66, 0.5);
  for (let i = 0; i < 4; i += 1) {
    b.at(x, 0, z, ((i + 0.5) / 4) * Math.PI * 2, () => {
      b.box(0, top - r * 0.72, r * 1.34, r * 0.34, r * 0.5, r * 0.5, LEAF, PALE);
      if (r > 1) b.box(0, top - r * 0.6, r * 1.44, r * 0.42, r * 0.26, r * 0.36, SHADE);
    });
  }
  b.box(x, top - r * 0.24, z, r * 2.9, r * 0.24, r * 2.9, PALE);
}

/** A woman of stone, `high` metres, looking along local +z. She bows her head if she weeps. */
function woman(b: PlaceBuilder, high: number, weeps: boolean): void {
  const s = high / 3;
  lathe(
    b,
    0,
    0,
    0,
    [
      [0.52 * s, 0],
      [0.4 * s, 0.9 * s],
      [0.3 * s, 1.65 * s],
      [0.4 * s, 2.25 * s],
      [0.12 * s, 2.5 * s],
    ],
    (_, side) => (side % 2 === 0 ? PALE : STONE),
    6,
  );
  const [y, z] = weeps ? [2.62 * s, 0.24 * s] : [2.74 * s, 0.03 * s];
  ball(b, 0, y, z, [0.17 * s, 0.21 * s, 0.19 * s], PALE, 5, 3);
  ball(b, 0, y + 0.06 * s, z - 0.1 * s, [0.2 * s, 0.17 * s, 0.17 * s], SHADE, 5, 3);
  for (const side of [-1, 1]) {
    const [sx, ex] = [side * 0.36 * s, side * 0.46 * s];
    const elbow: Point = [ex, (weeps ? 2.3 : 1.7) * s, 0.4 * s];
    const hand: Point = weeps
      ? [side * 0.12 * s, 2.5 * s, 0.62 * s]
      : [side * 0.1 * s, 1.62 * s, 0.5 * s];
    for (const [from, to] of [
      [[sx, 2.24 * s, 0], elbow],
      [elbow, hand],
    ] as const) {
      const w = 0.1 * s;
      b.quad(
        [from[0] - w, from[1], from[2]],
        [from[0] + w, from[1], from[2]],
        [to[0] + w, to[1], to[2]],
        [to[0] - w, to[1], to[2]],
        PALE,
      );
      b.quad(
        [to[0] - w, to[1], to[2]],
        [to[0] + w, to[1], to[2]],
        [from[0] + w, from[1], from[2]],
        [from[0] - w, from[1], from[2]],
        STONE,
      );
      b.quad(
        [to[0], to[1] - w, to[2]],
        [to[0], to[1] + w, to[2]],
        [from[0], from[1] + w, from[2]],
        [from[0], from[1] - w, from[2]],
        PALE,
      );
      b.quad(
        [from[0], from[1] - w, from[2]],
        [from[0], from[1] + w, from[2]],
        [to[0], to[1] + w, to[2]],
        [to[0], to[1] - w, to[2]],
        STONE,
      );
    }
  }
}

/** One of the great boxes on the colonnade, hung with garlands, and the four who stand at it. */
function chest(b: PlaceBuilder): void {
  const [foot, top] = [P.wingTop, P.wingTop + 3.4];
  b.box(0, foot, 0, 4.9, 0.36, 4.9, PALE);
  b.box(0, top - 0.02, 0, 3.9, 0.34, 3.9, PALE);
  for (let i = 0; i < 4; i += 1) {
    b.at(0, 0, 0, (i * Math.PI) / 2, () => {
      b.panel(0, top - 1.02, 1.74, 3.4, 0.86, { uv: ART.garland });
      b.panel(0, foot + 0.4, 1.73, 1.5, 1.6, SHADE);
      b.panel(0, foot + 0.5, 1.75, 1.3, 1.4, STONE);
    });
    b.at(0, foot + 0.36, 0, (i * Math.PI) / 2 + Math.PI / 4, () => {
      b.at(0, 0, 2.62, Math.PI, () => {
        woman(b, 3.15, true);
      });
    });
  }
}

function rotunda(b: PlaceBuilder): void {
  const { cornice, attic, face, inner, spring, open } = P;
  for (let i = 0; i < 8; i += 1) {
    b.at(0, 0, 0, faceYaw(i), () => {
      const out = face - 0.6;
      // A carved scene over every arch, between two pilasters.
      b.box(0, cornice + 1.5, out + 0.1, 12, 5.9, 0.35, PALE);
      b.panel(0, cornice + 1.85, out + 0.3, 11.2, 5.2, { uv: ART.reliefs[i % 3] ?? ART.garland });
      for (const side of [-1, 1]) {
        b.box(side * 6.75, cornice, out + 0.14, 0.9, attic - cornice - 0.9, 0.5, STONE);
        // Leaves up the sides of the arch.
        b.box(side * (open + 0.42), 2.6, face + 0.06, 0.5, spring - 2.6, 0.26, PALE);
      }
      const ring = 9;
      for (let k = 0; k < ring; k += 1) {
        const [t0, t1] = [k, k + 1].map((n) => (n / ring) * Math.PI) as [number, number];
        const on = (t: number, r: number): Point => [
          -Math.cos(t) * r,
          spring + Math.sin(t) * r,
          face + 0.16,
        ];
        b.quad(
          on(t0, open + 0.12),
          on(t1, open + 0.12),
          on(t1, open + 0.72),
          on(t0, open + 0.72),
          k % 2 === 0 ? PALE : LEAF,
        );
      }
      b.box(0, spring + open - 0.1, face + 0.2, 1.1, 1.5, 0.7, PALE);
      // Teeth under the cornice.
      for (let k = -8; k <= 8; k += 1)
        b.box(k * 1.02, cornice - 1.62, P.columnOut + 1.45, 0.5, 0.42, 0.6, PALE);
    });
    // Inside, the key running round over the arches.
    b.at(0, 0, 0, faceYaw(i) + Math.PI, () => {
      const wide = 2 * inner * Math.tan(EIGHTH / 2);
      b.panel(0, 22.6, -inner + 0.08, wide, 1.3, { uv: ART.key });
      b.panel(0, 19.4, -inner + 0.06, 8.2, 2.6, { uv: ART.reliefs[(i + 1) % 3] ?? ART.key });
      b.box(0, 22.2, -inner + 0.2, wide, 0.34, 0.5, PALE);
      b.box(0, 23.95, -inner + 0.25, wide, 0.5, 0.6, PALE);
    });
    // Out at the corners, over the pairs of columns.
    b.at(0, 0, 0, faceYaw(i) + EIGHTH / 2, () => {
      b.at(0, cornice, face + 2.3, 0, () => {
        b.box(0, 0, 0, 1.7, 1.1, 1.7, STONE);
        b.at(0, 1.1, 0, 0, () => {
          woman(b, 4.2, false);
        });
      });
      b.at(0, 15, 14.1, Math.PI, () => {
        b.box(0, 0, 0, 1.3, 0.5, 1.3, PALE);
        b.at(0, 0.5, 0, 0, () => {
          woman(b, 3.4, false);
        });
      });
    });
  }
}

function dome(b: PlaceBuilder): void {
  const rows = 5;
  const at = (n: number): readonly [number, number] => {
    const turn = (n / rows) * (Math.PI / 2) * 0.86;
    return [15.6 * Math.cos(turn), Math.sin(turn) * 10.7];
  };
  // Painted as if a lamp stood under it, which after dark one does.
  b.shining(() => {
    lathe(
      b,
      0,
      P.cornice,
      0,
      Array.from({ length: rows + 1 }, (_, n) => at(n)),
      { uv: ART.coffer, hex: 0xd8d0c8 },
      24,
      true,
    );
    b.tiledFloor(0, P.cornice + at(rows)[1] - 0.1, 0, 7.2, 7.2, 7.2, { uv: ART.star }, 'down');
  });
}

/** The floor under the dome and the stairs round it, that go down as far as the ground does. */
function* ground(b: PlaceBuilder): Building<void> {
  const sectors = 40;
  const on = (sector: number, r: number, up: number): Point => {
    const turn = (sector / sectors) * Math.PI * 2;
    return [Math.sin(turn) * r, up, Math.cos(turn) * r];
  };
  for (let i = 0; i < sectors; i += 1) {
    b.triangle(on(i, LEVEL_R, 0), on(i + 1, LEVEL_R, 0), [0, 0, 0], TREAD);
  }
  for (let k = -2; k < 2; k += 1) {
    for (let n = -2; n < 2; n += 1) {
      const [x, z, m] = [k * 6.6, n * 6.6, 6.6];
      b.quad(
        [x, 0.02, z + m],
        [x + m, 0.02, z + m],
        [x + m, 0.02, z],
        [x, 0.02, z],
        { uv: ART.floor },
        [(k + 2) / 4, 1 - (n + 3) / 4, (k + 3) / 4, 1 - (n + 2) / 4],
      );
    }
  }
  yield;
  const wide = (STAIRS_R - LEVEL_R) / STAIRS;
  for (let i = 0; i < sectors; i += 1) {
    const [t0, t1] = [i, i + 1].map((n) => (n / sectors) * Math.PI * 2) as [number, number];
    let [before0, before1] = [0, 0];
    // Where there is nothing to go down, half the stairs would only be stripes.
    const by = Math.min(stairAt(t0, STAIRS), stairAt(t1, STAIRS)) > -0.5 ? 6 : 1;
    for (let step = 1; step <= STAIRS; step += by) {
      const last = Math.min(STAIRS, step + by - 1);
      const [r0, r1] = [LEVEL_R + (step - 1) * wide, LEVEL_R + last * wide];
      const [y0, y1] = [stairAt(t0, last), stairAt(t1, last)];
      if (Math.max(Math.abs(before0 - y0), Math.abs(before1 - y1)) > 0.01)
        b.quad(on(i, r0, y0), on(i + 1, r0, y1), on(i + 1, r0, before1), on(i, r0, before0), RISER);
      b.quad(on(i, r1, y0), on(i + 1, r1, y1), on(i + 1, r0, y1), on(i, r0, y0), TREAD);
      [before0, before1] = [y0, y1];
    }
    b.quad(
      on(i, STAIRS_R, before0 - 0.5),
      on(i + 1, STAIRS_R, before1 - 0.5),
      on(i + 1, STAIRS_R, before1),
      on(i, STAIRS_R, before0),
      RISER,
    );
    if (i % 8 === 7) yield;
  }
}

/** Paving under the colonnade, laid on whatever slope there is. */
function* walk(b: PlaceBuilder, wing: number): Building<void> {
  const along = 26;
  const [r0, r1] = [P.ringIn - PAVED_BY_M, P.ringOut + PAVED_BY_M];
  const across = 4;
  const at = (i: number, j: number, over = PAVED_M): Point => {
    const turn = wing * (P.from - 0.05 + ((P.to - P.from + 0.09) * i) / along);
    const [a, c] = onRing(r0 + ((r1 - r0) * j) / across, turn);
    const [wx, wz] = PALACE_LAID.out(a, -c);
    return [a, groundUnder(wx, wz) - FLOOR_Y + over, -c];
  };
  const quad = (p: Point, q: Point, r: Point, s: Point, paint: Paint): void => {
    if (wing > 0) b.quad(p, q, r, s, paint);
    else b.quad(q, p, s, r, paint);
  };
  for (let i = 0; i < along; i += 1) {
    for (let j = 0; j < across; j += 1)
      quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), { uv: ART.paving });
    quad(at(i + 1, 0, -0.4), at(i, 0, -0.4), at(i, 0), at(i + 1, 0), RISER);
    quad(at(i, across, -0.4), at(i + 1, across, -0.4), at(i + 1, across), at(i, across), RISER);
    if (i % 9 === 8) yield;
  }
  for (const i of [0, along])
    for (let j = 0; j < across; j += 1) {
      const [p, q] = i === 0 ? [j + 1, j] : [j, j + 1];
      quad(at(i, p, -0.5), at(i, q, -0.5), at(i, q), at(i, p), RISER);
    }
}

/**
 * Everything of stone, in the metres of the plan, over the floor of the rotunda. The two wings
 * get builders of their own: whoever stands under the dome sees one of them at most.
 */
export function* carvePalace(
  b: PlaceBuilder,
  wings: readonly [south: PlaceBuilder, north: PlaceBuilder],
): Building<void> {
  yield* ground(b);
  yield* walk(wings[0], -1);
  yield* walk(wings[1], 1);
  rotunda(b);
  yield;
  dome(b);
  yield;
  for (const [i, one] of COLUMNS.entries()) {
    column(one.wing === 0 ? b : wings[one.wing < 0 ? 0 : 1], one);
    if (i % 6 === 5) yield;
  }
  for (const [k, wing] of [-1, 1].entries()) {
    const own = wings[k === 0 ? 0 : 1];
    for (let i = 0; i < P.columns; i += 3) {
      const turn = wing * (P.from + ((P.to - P.from) * i) / (P.columns - 1));
      for (const radius of [P.ringIn, P.ringOut]) {
        const [a, c] = onRing(radius, turn);
        own.at(a, 0, -c, Math.atan2(-Math.cos(turn), -Math.sin(turn)), () => {
          chest(own);
        });
      }
      yield;
    }
  }
  // The lamps at the foot of the columns that light the stone from below after dark.
  b.shining(() => {
    for (const { x, z, r } of COLUMNS) {
      if (r < 1) continue;
      const out = 1 + 1.9 / Math.hypot(x, z);
      b.box(x * out, 0.02, z * out, 0.5, 0.2, 0.5, LAMP);
    }
  });
}
