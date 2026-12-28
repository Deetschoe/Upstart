/**
 * St Mary's from inside. The way in is at nought and the church runs from there towards +z, to
 * the altar. The roof is four saddles of folded concrete that stand on four piers and close to a
 * cross; the light comes down the cross and up from the city in the tall windows.
 */

import type { Bake, Paint, PlaceBuilder, Point } from '../../places/place-builder.js';
import { dice } from '../../places/sheet.js';
import { innerDoor } from '../inner-door.js';
import { ball, lathe, strut } from '../shapes.js';
import { MARY_ART, stripUv } from './mary-art.js';
import { MARY, roofAt } from './mary-plan.js';

/** The middle of the church, from its door. */
export const MIDDLE = MARY.half;
/** The altar's platform: its middle, half its width and depth at the foot, steps and their rise. */
export const PLATFORM = Object.freeze({
  z: 49.6,
  w: 9.5,
  d: 7.6,
  steps: 4,
  rise: 0.17,
  tread: 0.55,
});
export const ORGAN = Object.freeze({ x: -14.2, z: 45.5, yaw: 2.6 });
export const CANDLES = Object.freeze({ x: 13.6, z: 44.6, yaw: -2.6 });
export const FONT = Object.freeze({ z: 8.2, r: 1.35 });

const RIB: Paint = Object.freeze({ hex: 0xe4dfd3 });
const PANEL: Paint = Object.freeze({ hex: 0xbdb7aa });
const SMOOTH: Paint = Object.freeze({ hex: 0xd6d0c3 });
const SOFFIT: Paint = Object.freeze({ hex: 0xcdbfb0 });
const DARK_WOOD: Paint = Object.freeze({ hex: 0x4b2c20 });
const BRONZE: Paint = Object.freeze({ hex: 0x5a4636 });
const GOLD: Paint = Object.freeze({ hex: 0xd6a84a });
const WHITE_STONE: Paint = Object.freeze({ hex: 0xe9e3d6 });

/** Which way each arm of the cross points: the altar, east, the doors, west. */
const ARMS = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;

export function bakeFor(night: boolean): Bake {
  return ([x, y, z], [nx, ny, nz], out) => {
    const dz = z - MIDDLE;
    const far = Math.max(Math.abs(x), Math.abs(dz));
    let strips = 0;
    for (const [ax, az] of ARMS) {
      const away = Math.hypot(x - ax * 19.5, dz - az * 19.5);
      strips += 1 / (1 + away * away * 0.012);
    }
    // The folds of the roof are read by how they turn from the light over them.
    const fold = 1 + ny * 0.26 + nx * 0.05 - nz * 0.05;
    const high = Math.min(1, y / MARY.top);
    const low = Math.max(0, 1 - y / 14);
    const glass = Math.max(0, (far - 10) / 22) * low;
    const day = 0.5 + strips * 0.22 + high * 0.16 + glass * 0.42;
    // After dark lamps on the piers shine up into it, and the top is lost.
    const lamps = 0.62 + low * 0.3 - high * 0.36;
    const level = (night ? lamps : day) * fold;
    out.r = level * (night ? 1.08 : 1);
    out.g = level * (night ? 0.94 : 0.985);
    out.b = level * (night ? 0.76 : 0.95);
  };
}

type Tri = readonly [Point, Point, Point];

const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mixed = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
function squareTo([a, b, c]: Tri): Point {
  const [u, v] = [minus(b, a), minus(c, a)];
  const n: Point = [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];
  const long = Math.hypot(...n) || 1;
  return [n[0] / long, n[1] / long, n[2] / long];
}

/** A four-sided piece whose front is towards `to`, whichever way round its corners are given. */
function facing(
  b: PlaceBuilder,
  corners: readonly [Point, Point, Point, Point],
  to: Point,
  paint: Paint,
): void {
  const [p, q, r, s] = corners;
  const n = squareTo([p, q, s]);
  const d = minus(to, p);
  if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] >= 0) b.quad(p, q, r, s, paint);
  else b.quad(q, p, s, r, paint);
}

/** Where the light is, for a piece of the roof to turn to. */
const HEART: Point = [0, 22, MIDDLE];

/**
 * Half of one side of the roof. `s` runs from the window at the end of the arm to the corner
 * between two arms, and `u` from the lower edge up.
 */
function shellAt(arm: number, side: number, s: number, u: number): Point {
  const [ax, az] = ARMS[arm] ?? ARMS[0];
  const low = MARY.peak + (MARY.pier - MARY.peak) * s;
  const y = low + (MARY.top - low) * u;
  const { arm: far, corner } = roofAt(y);
  const out = far + (corner - far) * s;
  const off = (MARY.wide + (corner - MARY.wide) * s) * side;
  return [ax * out + az * off, y, MIDDLE + az * out - ax * off];
}

const COLUMNS = 7;
const ROWS = 18;
/** The smooth concrete under the first row of triangles. */
const BARE = 0.085;

/** One triangle of the roof: a rib along each edge, and the panel sunk between them. */
function coffer(b: PlaceBuilder, corners: Tri): void {
  const [p] = corners;
  let [, q, r] = corners;
  const towards = minus(HEART, p);
  let n = squareTo([p, q, r]);
  if (n[0] * towards[0] + n[1] * towards[1] + n[2] * towards[2] < 0) {
    [q, r] = [r, q];
    n = [-n[0], -n[1], -n[2]];
  }
  const middle: Point = [
    (p[0] + q[0] + r[0]) / 3,
    (p[1] + q[1] + r[1]) / 3,
    (p[2] + q[2] + r[2]) / 3,
  ];
  const outer = [p, q, r];
  const rim = outer.map((one) => mixed(one, middle, 0.17));
  const sunk = outer.map((one): Point => {
    const at = mixed(one, middle, 0.3);
    return [at[0] - n[0] * 0.5, at[1] - n[1] * 0.5, at[2] - n[2] * 0.5];
  });
  for (let i = 0; i < 3; i += 1) {
    const k = (i + 1) % 3;
    const [o0, o1, r0, r1, s0, s1] = [outer[i], outer[k], rim[i], rim[k], sunk[i], sunk[k]];
    if (!o0 || !o1 || !r0 || !r1 || !s0 || !s1) continue;
    b.quad(o0, o1, r1, r0, RIB);
    b.quad(r0, r1, s1, s0, SMOOTH);
  }
  const [s0, s1, s2] = sunk;
  if (s0 && s1 && s2) b.triangle(s0, s1, s2, PANEL);
}

/** One side of the roof between its window and the two folds beside it. */
export function* roofSide(b: PlaceBuilder, arm: number): Generator<void, void, void> {
  for (const side of [-1, 1]) {
    for (let i = 0; i < COLUMNS; i += 1) {
      const [s0, s1] = [i / COLUMNS, (i + 1) / COLUMNS];
      facing(
        b,
        [
          shellAt(arm, side, s0, 0),
          shellAt(arm, side, s1, 0),
          shellAt(arm, side, s1, BARE),
          shellAt(arm, side, s0, BARE),
        ],
        HEART,
        SMOOTH,
      );
    }
    yield;
    for (let row = 0; row < ROWS; row += 1) {
      const [u0, u1] = [row, row + 1].map((k) => BARE + ((1 - BARE) * k) / ROWS) as [
        number,
        number,
      ];
      // Every other row starts half a triangle on, so that the ribs run through.
      const shift = (row % 2) * 0.5;
      const at = (k: number, u: number, off: number): Point =>
        shellAt(arm, side, Math.min(1, Math.max(0, (k + off) / COLUMNS)), u);
      const next = 0.5 - shift;
      for (let k = -1; k <= COLUMNS; k += 1) {
        const [a0, a1] = [at(k, u0, shift), at(k + 1, u0, shift)];
        const over = shift === 0 ? k : k + 1;
        const [c0, c1] = [at(over, u1, next), at(over + 1, u1, next)];
        if (Math.hypot(...minus(a0, a1)) > 0.2) coffer(b, [a0, a1, c0]);
        if (Math.hypot(...minus(c0, c1)) > 0.2) coffer(b, [a1, c1, c0]);
      }
      if (row % 5 === 4) yield;
    }
  }
}

/** The glass up the ends of the arms and across the top, in its frames of concrete. */
export function crossOfGlass(b: PlaceBuilder, night: boolean): void {
  const glow = night ? 0.2 : 1.5;
  const pane = MARY.wide - 0.3;
  ARMS.forEach(([ax, az], arm) => {
    const at = (off: number, y: number, back = 0): Point => {
      const out = roofAt(y).arm + back;
      return [ax * out + az * off, y, MIDDLE + az * out - ax * off];
    };
    const cuts = 11;
    for (let i = 0; i < cuts; i += 1) {
      const [t0, t1] = [i / cuts, (i + 1) / cuts];
      const [y0, y1] = [t0, t1].map((t) => MARY.peak + 0.5 + (MARY.top - MARY.peak - 0.5) * t) as [
        number,
        number,
      ];
      // Seen from inside, what is on the right of the arm is on the left.
      b.quad(
        at(pane, y0, 0.25),
        at(-pane, y0, 0.25),
        at(-pane, y1, 0.25),
        at(pane, y1, 0.25),
        { uv: stripUv(arm), glow },
        [0, t0, 1, t1],
      );
      for (const side of [-1, 1]) {
        facing(
          b,
          [
            at(side * MARY.wide, y0),
            at(side * pane, y0),
            at(side * pane, y1),
            at(side * MARY.wide, y1),
          ],
          HEART,
          RIB,
        );
        facing(
          b,
          [
            at(side * pane, y0),
            at(side * pane, y0, 0.25),
            at(side * pane, y1, 0.25),
            at(side * pane, y1),
          ],
          [0, (y0 + y1) / 2, MIDDLE],
          SMOOTH,
        );
      }
      strut(b, at(-MARY.wide, y0), at(MARY.wide, y0), 0.34, RIB);
    }
    // Across the top.
    const y = MARY.top;
    const flat = (out: number, off: number): Point => [
      ax * out + az * off,
      y,
      MIDDLE + az * out - ax * off,
    ];
    const [from, to] = [MARY.wide, MARY.waist];
    for (let i = 0; i < 3; i += 1) {
      const [o0, o1] = [from + ((to - from) * i) / 3, from + ((to - from) * (i + 1)) / 3];
      b.quad(flat(o0, pane), flat(o1, pane), flat(o1, -pane), flat(o0, -pane), {
        uv: MARY_ART.crossing,
        glow,
      });
      strut(b, flat(o0, -MARY.wide), flat(o0, MARY.wide), 0.34, RIB);
      for (const side of [-1, 1]) {
        facing(
          b,
          [
            flat(o0, side * pane),
            flat(o1, side * pane),
            flat(o1, side * MARY.wide),
            flat(o0, side * MARY.wide),
          ],
          HEART,
          RIB,
        );
      }
    }
  });
  const w = MARY.wide;
  b.quad(
    [-w, MARY.top, MIDDLE - w],
    [w, MARY.top, MIDDLE - w],
    [w, MARY.top, MIDDLE + w],
    [-w, MARY.top, MIDDLE + w],
    {
      hex: 0xfdf6dc,
      glow: night ? 0.3 : 1.6,
    },
  );
}

/** The four piers, the folds that go up from them, and the ceiling round the outside. */
export function piers(b: PlaceBuilder): void {
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const [x, z] = [sx * MARY.reach, MIDDLE + sz * MARY.reach];
      lathe(
        b,
        x,
        0,
        z,
        [
          [2.7, 0],
          [1.15, MARY.pier],
          [1.9, MARY.pier + 1.2],
        ],
        SMOOTH,
        4,
      );
      let before: Point = [x, MARY.pier, z];
      for (let i = 1; i <= 8; i += 1) {
        const y = MARY.pier + ((MARY.top - MARY.pier) * i) / 8;
        const { corner } = roofAt(y);
        const next: Point = [sx * corner, y, MIDDLE + sz * corner];
        strut(b, before, next, 0.75, RIB);
        before = next;
      }
      // A quarter of the outer ceiling, spread from the pier like a fan.
      const [ex, ez] = [sx * MARY.half, MIDDLE + sz * MARY.half];
      const under: Point = [x + sx, -40, z + sz];
      facing(
        b,
        [
          [x, MARY.pier, z],
          [ex, MARY.glass, z],
          [ex, MARY.glass, ez],
          [x, MARY.glass, ez],
        ],
        under,
        SOFFIT,
      );
    }
  }
  for (const [ax, az] of ARMS) {
    const at = (out: number, off: number, y: number): Point => [
      ax * out + az * off,
      y,
      MIDDLE + az * out - ax * off,
    ];
    const cuts = 14;
    for (let i = 0; i < cuts; i += 1) {
      const [o0, o1] = [i, i + 1].map((k) => (k / cuts - 0.5) * 2 * MARY.reach) as [number, number];
      const edge = (off: number): number =>
        MARY.peak +
        (MARY.pier - MARY.peak) *
          Math.max(0, (Math.abs(off) - MARY.wide) / (MARY.reach - MARY.wide));
      // Daylight would come in between the arch and the foot of the glass.
      const sunk = (off: number): number =>
        edge(off) - (0.3 * (edge(off) - MARY.glass)) / (MARY.half - MARY.reach);
      facing(
        b,
        [
          at(MARY.reach + 0.3, o0, sunk(o0)),
          at(MARY.reach + 0.3, o1, sunk(o1)),
          at(MARY.reach + 0.3, o1, edge(o1) + 1),
          at(MARY.reach + 0.3, o0, edge(o0) + 1),
        ],
        HEART,
        RIB,
      );
      for (let k = 0; k < 3; k += 1) {
        const [t0, t1] = [k / 3, (k + 1) / 3];
        const out = (t: number): number => MARY.reach + (MARY.half - MARY.reach) * t;
        const up = (off: number, t: number): number => edge(off) + (MARY.glass - edge(off)) * t;
        facing(
          b,
          [
            at(out(t0), o0, up(o0, t0)),
            at(out(t0), o1, up(o1, t0)),
            at(out(t1), o1, up(o1, t1)),
            at(out(t1), o0, up(o0, t1)),
          ],
          [0, -60, MIDDLE],
          SOFFIT,
        );
      }
    }
  }
}

/** The floor, the glass all round with the city in it, the doors, and the wall of the altar. */
export function walls(b: PlaceBuilder, night: boolean): void {
  b.tiledFloor(0, 0, MIDDLE, MARY.half * 2, MARY.half * 2, 3.14, { uv: MARY_ART.brick });
  const outlook: Paint = { uv: night ? MARY_ART.night : MARY_ART.day, glow: night ? 0.9 : 1.25 };
  const window = (long: number, from: number, to: number): void => {
    const cuts = Math.max(1, Math.round(long / 5.2));
    for (let i = 0; i < cuts; i += 1) {
      const [x0, x1] = [(i / cuts - 0.5) * long, ((i + 1) / cuts - 0.5) * long];
      const [u0, u1] = [from + ((to - from) * i) / cuts, from + ((to - from) * (i + 1)) / cuts];
      b.quad([x0, 0.5, 0], [x1, 0.5, 0], [x1, MARY.glass, 0], [x0, MARY.glass, 0], outlook, [
        u0,
        0,
        u1,
        1,
      ]);
      b.box(x0, 0, 0.06, 0.16, MARY.glass, 0.2, BRONZE);
    }
    b.box(0, 0, 0.12, long, 0.5, 0.4, WHITE_STONE);
    b.box(0, 2.2, 0.08, long, 0.14, 0.14, { hex: 0x8a4f33 });
    b.box(0, 5.6, 0.08, long, 0.1, 0.12, BRONZE);
  };
  for (const [x, yaw, from] of [
    [-MARY.half, Math.PI / 2, 0],
    [MARY.half, -Math.PI / 2, 0.5],
  ] as const) {
    b.at(x, 0, MIDDLE, yaw, () => {
      window(MARY.half * 2, from, from + 0.5);
    });
  }
  const porch = 6.4;
  for (const side of [-1, 1]) {
    const long = MARY.half - porch;
    b.at(side * (porch + long / 2), 0, 0, 0, () => {
      window(long, side < 0 ? 0.55 : 0.1, side < 0 ? 0.75 : 0.3);
    });
  }
  // The doors, and the wall of amber glass over them.
  innerDoor(b, { half: 1.6, top: 3.2, paint: BRONZE, mat: 0x8a3b2f }, night);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i += 1) {
      const x = side * (2.4 + i * 1.6);
      b.panel(x, 0, 0, 1.6, 2.7, { uv: MARY_ART.grille, glow: night ? 0.35 : 1 });
      b.box(x + 0.8, 0, 0.05, 0.12, 2.7, 0.14, BRONZE);
      b.box(x - 0.5, 1.05, 0.08, 0.05, 0.5, 0.06, GOLD);
    }
    b.box(side * 4, 2.7, 0.02, 4.8, 0.5, 0.12, BRONZE);
  }
  b.panel(0, 3.2, 0.02, porch * 2, MARY.glass - 3.2, {
    uv: MARY_ART.amber,
    glow: night ? 0.35 : 1.45,
  });
  for (const side of [-1, 1]) b.box(side * porch, 0, 0.1, 0.5, MARY.glass, 0.4, BRONZE);
  b.at(0, 0, MIDDLE * 2, Math.PI, () => {
    for (const side of [-1, 1]) {
      const long = MARY.half - 11;
      b.at(side * (11 + long / 2), 0, 0, 0, () => {
        window(long, side < 0 ? 0.3 : 0.75, side < 0 ? 0.5 : 0.95);
      });
      b.box(side * 11, 0, 0.1, 0.5, MARY.glass, 0.4, BRONZE);
      for (const x of [4.6, 7, 9.4]) {
        b.panel(side * x, 1.2, 0.35, 2, 4.6, { uv: MARY_ART.drape });
      }
      b.box(side * 7, 5.8, 0.32, 7.4, 0.1, 0.14, GOLD);
    }
    b.tiledPanel(0, 0, 0, 22, MARY.glass, 2.2, { uv: MARY_ART.wood });
    // Blue glass in the wood, in the shape of the window over it.
    for (const [y, w] of [
      [6.9, 1.6],
      [6.2, 3.2],
      [5.5, 5.2],
    ] as const) {
      b.panel(0, y, 0.05, w, 0.5, { uv: MARY_ART.blue, glow: night ? 0.7 : 1.5 });
    }
  });
}

/** Steps of white stone, the table, the red marble behind it, candles and winter flowers. */
export function sanctuary(b: PlaceBuilder): void {
  const { z, w, d, steps, rise, tread } = PLATFORM;
  for (let i = 0; i < steps; i += 1) {
    const [hw, hd] = [w - i * tread, d - i * tread];
    const y = i * rise;
    for (const [x, zz, yaw, long] of [
      [0, z - hd, Math.PI, hw],
      [0, z + hd, 0, hw],
      [-hw, z, -Math.PI / 2, hd],
      [hw, z, Math.PI / 2, hd],
    ] as const) {
      b.at(x, y, zz, yaw, () => {
        b.panel(0, 0, 0, long * 2, rise, { hex: 0xb9b2a4 });
      });
    }
    const flat: Paint = i === steps - 1 ? { uv: MARY_ART.boards } : WHITE_STONE;
    if (i === steps - 1) b.tiledFloor(0, y + rise, z, hw * 2, hd * 2, 2.4, flat);
    else
      b.quad(
        [-hw, y + rise, z + hd],
        [hw, y + rise, z + hd],
        [hw, y + rise, z - hd],
        [-hw, y + rise, z - hd],
        flat,
      );
  }
  const y = steps * rise;
  b.at(0, y, z - 1.2, Math.PI, () => {
    // The table: one long slab on a tapered foot.
    lathe(
      b,
      0,
      0,
      0,
      [
        [1.25, 0],
        [0.95, 0.5],
        [1.5, 0.86],
      ],
      WHITE_STONE,
      4,
      false,
      0.125,
      1.125,
    );
    b.box(0, 0.86, 0, 3.6, 0.16, 1.4, WHITE_STONE);
    b.box(0, 1.02, 0.1, 1.3, 0.012, 1.42, { hex: 0xf6f2ea });
    b.box(0, 1.03, 0.1, 0.42, 0.06, 0.3, { hex: 0x9c2f33 });
    for (const side of [-1, 1]) {
      for (const x of [2.5, 3.1, 3.7]) {
        b.tin(side * x, 0, 0, 0.16, 0.05, 0.12, GOLD, { sides: 6 });
        b.tin(side * x, 0.12, 0, 0.035, 0.035, 0.95, GOLD, { sides: 5 });
        b.tin(side * x, 1.07, 0, 0.09, 0.12, 0.05, GOLD, { sides: 6 });
        b.tin(side * x, 1.12, 0, 0.04, 0.04, 0.42, { hex: 0xf7f2e4 }, { sides: 5 });
        b.tin(side * x, 1.55, 0, 0.032, 0, 0.12, { hex: 0xffd27a, glow: 2 }, { sides: 4 });
      }
    }
  });
  // A thin gold cross, standing.
  b.box(0, y, z + 1.6, 0.5, 0.12, 0.5, WHITE_STONE);
  b.box(0, y, z + 1.6, 0.06, 4.4, 0.06, GOLD);
  b.box(0, y + 3.4, z + 1.6, 1.7, 0.06, 0.06, GOLD);
  b.at(0, y, z + 4.6, Math.PI, () => {
    b.box(0, 0, 0, 3.4, 1.2, 1, { uv: MARY_ART.marble });
    b.box(0, 1.2, -0.1, 2.8, 2.5, 0.7, { uv: MARY_ART.marble });
    b.box(0, 3.7, -0.1, 3.3, 0.35, 0.9, { uv: MARY_ART.marble });
    b.box(0, 1.5, 0.28, 1.1, 1.8, 0.1, GOLD);
    for (const side of [-0.27, 0.27]) b.box(side, 1.62, 0.34, 0.42, 1.55, 0.03, { hex: 0xe9c169 });
    for (const side of [-1, 1]) {
      b.box(side * 3.6, 0, 0, 2.4, 0.46, 0.55, DARK_WOOD);
      b.box(side * 3.6, 0.46, -0.24, 2.4, 0.7, 0.1, DARK_WOOD);
    }
  });
  const roll = dice(12);
  for (const side of [-1, 1]) {
    for (const [x, zz] of [
      [8.4, z - 6.4],
      [7.3, z - 5.9],
      [8.7, z - 5.2],
      [6.2, z - 6.6],
      [8.5, z + 5.6],
    ] as const) {
      const foot = Math.abs(x) > 8 ? rise : rise * 2;
      b.tin(side * x, foot, zz, 0.16, 0.22, 0.26, GOLD, { sides: 6 });
      for (let i = 0; i < 6; i += 1) {
        const [turn, r] = [roll() * 6.28, 0.1 + roll() * 0.2];
        ball(
          b,
          side * x + Math.sin(turn) * r,
          foot + 0.4 + roll() * 0.22,
          zz + Math.cos(turn) * r,
          [0.15, 0.05, 0.15],
          { hex: i % 3 === 2 ? 0x2f5b34 : 0xc2242e },
          5,
          2,
        );
      }
    }
  }
}

export interface PewRow {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly long: number;
}

/** Two blocks either side of the aisle, and one on each wing, turned to the altar. */
export const PEW_BLOCKS = Object.freeze([
  { x: -5.1, z: 25, yaw: 0, long: 7.2, rows: 15 },
  { x: 5.1, z: 25, yaw: 0, long: 7.2, rows: 15 },
  { x: -15.4, z: 29.5, yaw: 0.62, long: 7.6, rows: 9 },
  { x: 15.4, z: 29.5, yaw: -0.62, long: 7.6, rows: 9 },
]);
export const PEW_STEP = 1.22;

export function pews(b: PlaceBuilder): void {
  for (const { x, z, yaw, long, rows } of PEW_BLOCKS) {
    b.at(x, 0, z, yaw, () => {
      for (let i = 0; i < rows; i += 1) {
        // Whoever sits looks towards +z.
        const at = (i - (rows - 1) / 2) * PEW_STEP;
        b.box(0, 0.36, at, long, 0.07, 0.42, DARK_WOOD);
        b.box(0, 0.36, at - 0.24, long, 0.56, 0.07, DARK_WOOD);
        b.box(0, 0.92, at - 0.25, long, 0.05, 0.12, { hex: 0x6a4130 });
        for (const side of [-1, 1])
          b.box((side * long) / 2, 0, at - 0.04, 0.07, 0.86, 0.52, DARK_WOOD);
      }
    });
  }
}

/** Water in a block of golden stone, cut like a jewel. */
export function font(b: PlaceBuilder): void {
  const stone: Paint = { hex: 0xb39a72 };
  lathe(
    b,
    0,
    0,
    FONT.z,
    [
      [0.75, 0],
      [FONT.r, 0.62],
      [1.02, 0.98],
      [0.6, 0.98],
    ],
    (ring, side) => ({ hex: ring === 0 ? (side % 2 === 0 ? 0x9c835c : 0xb39a72) : 0xc6b08a }),
    8,
  );
  lathe(
    b,
    0,
    0,
    FONT.z,
    [
      [0, 0.93],
      [0.6, 0.93],
    ],
    { hex: 0x8fc0c4 },
    8,
    true,
  );
  lathe(
    b,
    0,
    0,
    FONT.z,
    [
      [0.6, 0.93],
      [0.6, 0.98],
    ],
    stone,
    8,
    true,
  );
}

/** Pipes on a pedestal like a stone flower, with the player's desk at its foot. */
export function organ(b: PlaceBuilder): void {
  b.at(ORGAN.x, 0, ORGAN.z, ORGAN.yaw, () => {
    lathe(
      b,
      0,
      0,
      0,
      [
        [1.1, 0],
        [0.85, 1.4],
        [2.6, 3],
      ],
      SMOOTH,
      8,
    );
    lathe(
      b,
      0,
      0,
      0,
      [
        [2.6, 3],
        [2.6, 3.25],
        [0, 3.25],
      ],
      WHITE_STONE,
      8,
    );
    // Fields of pipes, each shorter to the outside: the shape of the roof, upside down.
    const tin: Paint = { hex: 0xd9dbd6 };
    for (const [z, count, tall, wide] of [
      [1.5, 13, 3.4, 0.3],
      [0.8, 17, 5.4, 0.28],
      [0, 13, 7.6, 0.4],
    ] as const) {
      for (let i = 0; i < count; i += 1) {
        const off = i - (count - 1) / 2;
        const share = Math.abs(off) / ((count - 1) / 2);
        const high = tall * (1 - share * 0.42) * (i % 2 === 0 ? 1 : 0.93);
        const r = wide * 0.44 * (1 - share * 0.2);
        const [x, y] = [off * wide, 3.25];
        b.tin(x, y, z, r * 0.35, r, 0.45, tin, { sides: 6, top: null });
        b.tin(x, y + 0.45, z, r, r, high, tin, { sides: 6, top: { hex: 0x4d4d4b } });
        b.panel(x, y + 0.5, z + r + 0.004, r * 0.8, r * 0.6, { hex: 0x3a3632 });
      }
    }
    // Trumpets that point at the pews.
    for (let i = 0; i < 9; i += 1) {
      const x = (i - 4) * 0.34;
      const [y, z] = [6.1 - Math.abs(i - 4) * 0.12, 1.7];
      strut(b, [x, y, 0.8], [x, y + 0.12, z], 0.09, GOLD);
      b.at(x, y + 0.13, z, 0, () => {
        b.box(0, -0.13, 0.03, 0.26, 0.26, 0.08, GOLD, { hex: 0x5b3c18 });
      });
    }
    desk(b);
  });
}

/** Where its keys are, over the floor and out from the pedestal. */
export const DESK = Object.freeze({ z: 3.1, y: 0.86 });

function desk(b: PlaceBuilder): void {
  const { z, y } = DESK;
  b.box(0, 0, z - 0.35, 1.9, 1.35, 0.55, DARK_WOOD);
  for (const side of [-1, 1]) b.box(side * 0.92, 0, z + 0.1, 0.1, 1.1, 0.75, DARK_WOOD);
  // Three rows of keys, one higher and further back than the other.
  b.quad(
    [-0.86, y - 0.05, z + 0.4],
    [0.86, y - 0.05, z + 0.4],
    [0.86, y + 0.28, z - 0.08],
    [-0.86, y + 0.28, z - 0.08],
    {
      uv: MARY_ART.keys,
    },
  );
  b.box(0, y - 0.12, z + 0.42, 1.8, 0.07, 0.06, DARK_WOOD);
  b.box(0, 1.35, z - 0.35, 0.9, 0.5, 0.04, { hex: 0xf4eedd });
  b.box(0, 0, z + 1.05, 1.4, 0.5, 0.36, { hex: 0x6a4130 });
}

/** An iron stand with candles in red glass. */
export const STAND = Object.freeze({ across: 8, rows: 4 });

/** Where candle `i` of it stands, on its own axes. */
export const candleAt = (i: number): Point => {
  const row = Math.floor(i / STAND.across);
  return [((i % STAND.across) - (STAND.across - 1) / 2) * 0.2, 0.72 + row * 0.15, 0.24 - row * 0.2];
};

export function candleStand(b: PlaceBuilder): void {
  const iron: Paint = { hex: 0x2c2826 };
  b.at(CANDLES.x, 0, CANDLES.z, CANDLES.yaw, () => {
    for (let row = 0; row < STAND.rows; row += 1) {
      const [, y, z] = candleAt(row * STAND.across);
      b.box(0, y - 0.03, z, 1.75, 0.03, 0.17, iron);
      for (const side of [-1, 1]) b.box(side * 0.84, 0, z, 0.04, y, 0.04, iron);
    }
    for (let i = 0; i < STAND.across * STAND.rows; i += 1) {
      const [x, y, z] = candleAt(i);
      b.tin(x, y, z, 0.045, 0.055, 0.09, { hex: 0xa8232c }, { sides: 5, top: { hex: 0xf3ecd8 } });
    }
    b.box(1.15, 0, 0, 0.3, 0.85, 0.3, DARK_WOOD);
  });
}

/** Everything the glass over the altar is hung with: thousands of thin rods, drawn as hundreds. */
export const SHIMMER = Object.freeze({
  z: 49,
  low: 8.2,
  tiers: 13,
  step: 1.75,
  half: 4.7,
  each: 34,
});

export function rods(b: PlaceBuilder): readonly Point[] {
  const roll = dice(99);
  const flecks: Point[] = [];
  const { tiers, step, half, each, low } = SHIMMER;
  for (let tier = 0; tier < tiers; tier += 1) {
    const w = half * (1 - tier / (tiers + 1.5));
    const count = Math.round(each * (1 - (tier / tiers) * 0.55));
    for (let i = 0; i < count; i += 1) {
      const [x, z] = [(roll() * 2 - 1) * w, (roll() * 2 - 1) * w];
      const long = 1.5 + roll() * 1.5;
      const y = low + tier * step + roll() * step + (Math.abs(x) + Math.abs(z)) * 0.12;
      const shade = 0.75 + roll() * 0.6;
      b.tin(x, y, z, 0.017, 0.017, long, { hex: 0xdde4e4, glow: shade }, { sides: 3, top: null });
      if (i % 5 === 0) flecks.push([x, y + long * roll(), z]);
    }
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      const y = low + tier * step + 1.8 + w * 0.24;
      strut(b, [sx * w, y, sz * w], [sz * -w, y, sx * w], 0.02, { hex: 0xc9a558 });
      if (tier === tiers - 1)
        strut(b, [sx * w, y, sz * w], [sx * 0.3, MARY.top - 0.2, sz * 0.3], 0.02, {
          hex: 0xc9a558,
        });
    }
  }
  return flecks;
}
