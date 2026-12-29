/**
 * The houses that look at the bay across the Boulevard: joined at the sides, a garage below and
 * bays above, tiled eaves, and no two neighbours alike.
 */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { choose, dice } from '../places/sheet.js';
import { ball, layOut, lathe, strut } from '../sights/shapes.js';
import { DARK, WHITE } from '../wharf/decking.js';
import type { Spot2 } from '../wharf/wharf-plan.js';
import type { Blocker } from '../world/blockers.js';
import { gableRoof, litPanel, painted, TILES } from './kit.js';
import { ART } from './north-art.js';
import { BOULEVARD, FRONTS } from './shore-plan.js';

type Style = 'bay' | 'mission' | 'timber' | 'tower' | 'modern';
const STYLES: readonly Style[] = ['bay', 'mission', 'bay', 'tower', 'modern', 'bay', 'timber'];
const WALLS = [
  0xe9d3a4, 0x9fb6c4, 0xe0a58e, 0xf0e8d6, 0xc9cfae, 0xd9b7a0, 0xf2dfb2, 0xb9b0a6, 0xe8c4b4,
  0xd6dfe0,
] as const;
const TRIMS = [0xf4efe2, 0x6d3a2e, 0x3e5a56, 0xf4efe2, 0x4a3a34] as const;
const ROOF: Paint = Object.freeze({ hex: 0xa9a496 });
const DRIVE: Paint = Object.freeze({ hex: 0xc4bfb2 });
const LEAVES = [0x4a6a38, 0x587a40, 0x3f5d34] as const;

/** One house of the row, on the city's axes. */
export interface Front {
  readonly x: number;
  readonly z: number;
  /** Which way it looks. */
  readonly yaw: number;
  readonly wide: number;
  readonly style: Style;
  readonly seed: number;
}

/** Where streets come down between the houses, and how much of the row they take. */
const CORNERS: readonly Spot2[] = [
  [-1843, 9],
  [-1785, 12],
  [-1612, 20],
];
const ROW: Spot2 = [-1976, -1498];

/** The whole row, from the west. */
export const HOUSE_ROW: readonly Front[] = Object.freeze(
  (() => {
    const roll = dice(1923);
    const all: Front[] = [];
    const segments = BOULEVARD.slice(1).map((to, i) => ({ from: BOULEVARD[i] ?? to, to }));
    let style = 0;
    for (let x = ROW[0]; x < ROW[1];) {
      const wide = 8.6 + Math.floor(roll() * 5) * 0.8;
      const street = CORNERS.find(([at, half]) => x < at + half && x + wide > at - half);
      if (street !== undefined) {
        x = street[0] + street[1];
        continue;
      }
      const mid = x + wide / 2;
      const on = segments.find(({ from, to }) => mid >= from[0] && mid < to[0]);
      if (on === undefined) break;
      const { from, to } = on;
      const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const [ux, uz] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
      // The row is measured along the front, which lies square to the road's right.
      const t = (mid - from[0]) / (to[0] - from[0]);
      const front = {
        x: mid - uz * FRONTS.backM,
        z: from[1] + (to[1] - from[1]) * t + ux * FRONTS.backM,
      };
      // Where the road bends towards the houses their fronts come closer together than it says.
      const last = all.at(-1);
      const apart = last === undefined ? Infinity : Math.hypot(front.x - last.x, front.z - last.z);
      const short = ((last?.wide ?? 0) + wide / ux) / 2 - apart;
      if (short > 0.05) {
        x += short;
        continue;
      }
      all.push({
        ...front,
        yaw: Math.atan2(uz, -ux),
        wide: wide / ux,
        style: STYLES[style % STYLES.length] ?? 'bay',
        seed: Math.floor(roll() * 1e6),
      });
      style += 1 + Math.floor(roll() * 2);
      x += wide;
    }
    return all;
  })(),
);

type Pair = readonly [day: Paint, lit: Paint];
const SASHES = (hex: number): Pair => [painted(ART.oriel, hex), painted(ART.orielLit, hex)];
const ARCHED = (hex: number): Pair => [painted(ART.arch, hex), painted(ART.archLit, hex)];
const PANES = (hex: number): Pair => [painted(ART.pane, hex), painted(ART.paneLit, hex)];

function glazed(
  b: PlaceBuilder,
  [x, y, z]: Point,
  wide: number,
  high: number,
  pair: Pair,
  isLit: boolean,
): void {
  if (isLit) litPanel(b, x, y, z, wide, high, pair);
  else b.panel(x, y, z, wide, high, pair[0]);
}

/** Three sides of windows that stand out of the wall, on a sill and under a lid. */
function bayOut(
  b: PlaceBuilder,
  x: number,
  [y0, y1]: Spot2,
  half: number,
  wall: Paint,
  trim: number,
  isLit: boolean,
  isTiled: boolean,
): void {
  const [out, cut] = [1.05, 0.75];
  const ring: Spot2[] = [
    [x - half, 0],
    [x - half + cut, out],
    [x + half - cut, out],
    [x + half, 0],
  ];
  for (let i = 0; i < 3; i += 1) {
    const [p, q] = [ring[i] ?? [0, 0], ring[i + 1] ?? [0, 0]];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    b.at((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, Math.atan2(-(q[1] - p[1]), q[0] - p[0]), () => {
      b.panel(0, y0, 0, long, y1 - y0, wall);
      const floors = Math.max(1, Math.round((y1 - y0) / 3.1));
      const each = (y1 - y0) / floors;
      for (let k = 0; k < floors; k += 1) {
        const y = y0 + k * each + 0.72;
        const pair = i === 1 ? SASHES(trim) : PANES(trim);
        glazed(b, [0, y, 0.05], long * (i === 1 ? 0.9 : 0.72), 1.75, pair, isLit && k === 0);
        b.box(0, y - 0.14, 0.04, long, 0.12, 0.14, { hex: trim });
      }
    });
  }
  const at = ([px, pz]: Spot2, y: number, grow: number): Point => [
    x + (px - x) * grow,
    y,
    pz * grow + (grow - 1) * 0.6,
  ];
  const [p, q, r, s] = ring;
  if (p === undefined || q === undefined || r === undefined || s === undefined) return;
  // Its foot draws back to the wall, and its lid comes down over the glass.
  const foot = y0 - 0.5;
  b.quad([x - half * 0.6, foot, 0.02], [x + half * 0.6, foot, 0.02], at(r, y0, 1), at(q, y0, 1), wall); // prettier-ignore
  b.triangle([x - half * 0.6, foot, 0.02], at(q, y0, 1), at(p, y0, 1), wall);
  b.triangle([x + half * 0.6, foot, 0.02], at(s, y0, 1), at(r, y0, 1), wall);
  const lid = isTiled ? TILES : { hex: trim };
  const up = isTiled ? 0.8 : 0.24;
  const back = isTiled ? 0.62 : 0.98;
  b.quad(at(q, y1, 1.12), at(r, y1, 1.12), [x + (half - cut) * back, y1 + up, isTiled ? 0.02 : out], [x - (half - cut) * back, y1 + up, isTiled ? 0.02 : out], lid); // prettier-ignore
  for (const side of [-1, 1]) {
    const [a, c] = side < 0 ? [p, q] : [s, r];
    const peak: Point = [x + side * (half - cut) * back, y1 + up, isTiled ? 0.02 : out];
    if (side < 0) b.triangle(at(a, y1, 1.12), at(c, y1, 1.12), peak, lid);
    else b.triangle(at(c, y1, 1.12), at(a, y1, 1.12), peak, lid);
  }
  if (!isTiled)
    b.quad([x - half + cut, y1 + up, out], [x + half - cut, y1 + up, out], [x + half - cut, y1 + up, 0], [x - half + cut, y1 + up, 0], lid); // prettier-ignore
}

/** A strip of tiles that falls towards the street along the top of a wall. */
function tiledEave(b: PlaceBuilder, y: number, wide: number, out = 0.75): void {
  const half = wide / 2;
  b.quad([-half, y, out], [half, y, out], [half, y + 1, -0.5], [-half, y + 1, -0.5], TILES);
  b.quad([-half, y - 0.02, 0], [half, y - 0.02, 0], [half, y - 0.02, out], [-half, y - 0.02, out], { hex: 0x6a4a38 }); // prettier-ignore
  b.panel(0, y - 0.12, out + 0.01, wide, 0.16, { hex: 0x8a4a34 });
}

function balcony(b: PlaceBuilder, x: number, y: number, wide: number): void {
  b.box(x, y - 0.12, 0.35, wide, 0.12, 0.7, WHITE);
  for (let i = 0; i <= 6; i += 1)
    b.box(x + (i / 6 - 0.5) * (wide - 0.06), y, 0.68, 0.035, 0.85, 0.035, DARK);
  b.box(x, y + 0.84, 0.68, wide, 0.06, 0.06, DARK);
}

/** The door and the garage, on the ground of every one of them. */
function below(b: PlaceBuilder, wide: number, trim: number, flip: number, isLit: boolean): void {
  const g = flip * (wide / 2 - 2.3);
  b.box(g, 0, 0.02, 3.5, 2.75, 0.16, { hex: trim });
  b.panel(g, 0.02, 0.11, 3, 2.45, painted(ART.garage, trim === 0xf4efe2 ? 0xe8dfca : trim));
  const d = -flip * (wide / 2 - 1.7);
  b.box(d, 0, 0.02, 1.9, 2.95, 0.12, { hex: trim });
  b.panel(d, 0.3, 0.09, 1.35, 2.4, painted(ART.door, 0x7c4a34));
  b.box(d, 0, 0.55, 2, 0.28, 1, { hex: 0xc9b9a2 });
  if (isLit)
    b.shining(() => {
      ball(b, d + 1.15, 2.2, 0.16, [0.11, 0.16, 0.11], { hex: 0xffdf9a }, 5, 3);
    });
}

const top = (b: PlaceBuilder, half: number, y: number, from: number, to: number): void => {
  b.quad([-half, y, from], [half, y, from], [half, y, to], [-half, y, to], ROOF);
};

/** One house, its front at nought and looking at +z. How high it is comes back. */
export function marinaHouse(
  b: PlaceBuilder,
  { wide, style, seed }: Pick<Front, 'wide' | 'style' | 'seed'>,
  night: boolean,
): number {
  const roll = dice(seed);
  const wall: Paint = { hex: choose(roll, WALLS, WALLS[0]) };
  const trim = choose(roll, TRIMS, TRIMS[0]);
  const flip = roll() < 0.5 ? -1 : 1;
  const half = wide / 2;
  const { deepM } = FRONTS;
  const high = style === 'modern' ? 10.6 : style === 'timber' ? 6.6 : 9.2 + Math.floor(roll() * 3) * 0.4; // prettier-ignore
  const isOn = (): boolean => night && roll() < 0.62;

  b.panel(0, -1.4, 0, wide, high + 1.4, wall);
  for (const s of [-1, 1])
    b.at(s * half, 0, -deepM / 2, (s * Math.PI) / 2, () => {
      b.panel(0, -1.4, 0, deepM, high + 1.4, wall);
    });
  b.at(0, 0, -deepM, Math.PI, () => {
    b.panel(0, -1.4, 0, wide, high + 1.4, wall);
    for (const x of [-half * 0.5, half * 0.5])
      for (const y of [3.7, 6.6])
        if (y + 2 < high) glazed(b, [x, y, 0.04], 2.6, 1.7, SASHES(trim), isOn());
  });
  below(b, wide, trim, flip, night);

  if (style === 'bay' || style === 'mission') {
    const isTiled = style === 'mission' || roll() < 0.5;
    if (style === 'bay' && wide > 10) {
      for (const s of [-1, 1])
        bayOut(b, s * half * 0.5, [3.5, 8.3], half * 0.4, wall, trim, isOn(), isTiled);
    } else bayOut(b, flip * half * 0.36, [3.5, style === 'bay' ? 8.3 : 5.9], half * 0.52, wall, trim, isOn(), isTiled); // prettier-ignore
    if (style === 'mission') {
      for (const x of [-half * 0.55, 0, half * 0.55])
        glazed(b, [x, 6.9, 0.05], 1.15, 1.75, ARCHED(trim), isOn());
      glazed(b, [-flip * half * 0.62, 3.9, 0.05], 1.3, 2, ARCHED(trim), isOn());
      balcony(b, -flip * half * 0.62, 3.8, 2);
    }
    tiledEave(b, high - 0.2, wide);
    top(b, half, high, -0.4, -deepM);
  } else if (style === 'timber') {
    b.at(0, 0, -deepM / 2, 0, () => {
      gableRoof(b, high - 0.4, wide - 0.5, deepM, wide * 0.52, 0.35, 4, { hex: 0x5d4a40 }, wall);
    });
    const beam: Paint = { hex: 0x5a3a28 };
    for (const y of [3.3, 6.1]) b.box(0, y, 0.05, wide, 0.26, 0.12, beam);
    for (const x of [-half + 0.15, -half * 0.45, half * 0.45, half - 0.15])
      b.box(x, 3.3, 0.05, 0.24, 2.9, 0.12, beam);
    for (const s of [-1, 1]) {
      strut(b, [s * half * 0.95, 3.5, 0.06], [s * half * 0.5, 6, 0.06], 0.2, beam);
      strut(b, [s * half * 0.62, 6.3, 0.06], [s * half * 0.1, 6.2 + wide * 0.36, 0.06], 0.2, beam);
    }
    b.box(0, 6.2, 0.05, 0.24, wide * 0.44, 0.12, beam);
    bayOut(b, 0, [3.7, 5.8], half * 0.44, wall, 0x5a3a28, isOn(), true);
    b.box(-flip * half * 0.7, high, -3, 1.3, wide * 0.52 + 1, 1.1, { hex: 0xa9674c });
  } else if (style === 'tower') {
    const x = flip * half * 0.42;
    const r = half * 0.5;
    lathe(b, x, 0, -0.6, [[r, -1], [r, high + 1.2]], wall, 12, false, -0.32, 0.32); // prettier-ignore
    lathe(b, x, 0, -0.6, [[r + 0.45, high + 1.1], [0.05, high + 3.1]], TILES, 12); // prettier-ignore
    for (const [turn, y] of [
      [-0.55, 3.8],
      [0.55, 3.8],
      [0, 6.9],
    ] as const)
      // prettier-ignore
      b.at(x + Math.sin(turn) * r, 0, -0.6 + Math.cos(turn) * r, turn, () => {
        glazed(b, [0, y, 0.08], 1.35, 2.1, ARCHED(trim), isOn());
      });
    glazed(b, [-flip * half * 0.5, 3.8, 0.05], 2.6, 2.2, SASHES(trim), isOn());
    glazed(b, [-flip * half * 0.5, 6.8, 0.05], 1.5, 2, ARCHED(trim), isOn());
    balcony(b, -flip * half * 0.5, 6.7, 2.4);
    tiledEave(b, high - 0.2, wide, 0.6);
    top(b, half, high, -0.4, -deepM);
  } else {
    // A flat front with large panes, and a floor set back behind a rail on the roof.
    for (const y of [3.6, 6.6])
      for (const s of [-1, 1])
        glazed(b, [s * half * 0.48, y, 0.05], half * 0.82, 2.3, SASHES(0x9aa3a4), isOn());
    b.box(0, 9.4, 0.12, wide, 0.35, 0.4, WHITE);
    top(b, half, high - 0.9, 0, -deepM);
    b.at(0, high - 0.9, -deepM / 2 - 2, 0, () => {
      b.box(0, 0, 0, wide - 1.6, 2.8, deepM - 5, wall);
      for (const s of [-1, 1])
        glazed(b, [s * half * 0.42, 0.3, (deepM - 5) / 2 + 0.05], half * 0.7, 2.1, SASHES(0x9aa3a4), isOn()); // prettier-ignore
    });
    b.box(0, high, -0.3, wide, 0.06, 0.06, { hex: 0xb9c0c0 });
  }
  if (style !== 'timber' && style !== 'modern')
    b.box(-flip * half * 0.72, high - 0.5, -5, 0.9, 2.3, 1.2, wall, undefined);
  frontGarden(b, wide, flip, roll);
  return high;
}

/** A way for the car, a hedge or two, and a tree cut into a ball. */
function frontGarden(b: PlaceBuilder, wide: number, flip: number, roll: () => number): void {
  const half = wide / 2;
  const g = flip * (half - 2.3);
  b.quad([g - 1.6, 0.06, 6.4], [g + 1.6, 0.06, 6.4], [g + 1.6, 0.06, 0], [g - 1.6, 0.06, 0], DRIVE);
  const d = -flip * (half - 1.7);
  b.quad([d - 0.7, 0.06, 6.4], [d + 0.7, 0.06, 6.4], [d + 0.7, 0.06, 1], [d - 0.7, 0.06, 1], DRIVE);
  const leaf: Paint = { hex: choose(roll, LEAVES, LEAVES[0]) };
  const mid = (g + d) / 2;
  b.box(mid, -0.3, 1.1, Math.max(1.2, wide - 7.2), 1.15 + roll() * 0.5, 0.9, leaf);
  if (roll() < 0.7) {
    const y = 2.9 + roll() * 0.6;
    b.tin(mid, -0.3, 4.6, 0.12, 0.09, y, { hex: 0x6b5644 }, { sides: 5, top: null });
    ball(b, mid, y + 0.5, 4.6, [1.35, 1.1, 1.35], leaf, 8, 5);
  }
}

/** All of them on the ground they stand on. */
export function* raiseRow(
  b: PlaceBuilder,
  ground: (x: number, z: number) => number,
  night: boolean,
): Generator<void, void, void> {
  for (const front of HOUSE_ROW) {
    b.at(front.x, ground(front.x, front.z), front.z, front.yaw, () => marinaHouse(b, front, night));
    yield;
  }
}

export const rowSolids = (): Blocker[] =>
  HOUSE_ROW.map(({ x, z, yaw, wide }) =>
    layOut({ x, y: 0, z }, yaw).solid(-wide / 2, -FRONTS.deepM, wide / 2, 0.2, 20),
  );
