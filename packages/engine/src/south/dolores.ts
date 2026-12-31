/**
 * Mission Dolores: the little adobe church, which is the oldest building of the city, its three
 * bells, which anybody may ring, the graveyard beside it, and the big basilica next door.
 */

import { bench, DARK_WOOD, paint, parkBuilder, STONE, WHITE } from '../park/parts.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { archedWall, ball, lathe, layOut, strut } from '../sights/shapes.js';
import { pillar, under as groundUnder, type Site } from '../squares/kit.js';
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import { DOLORES } from './south-plan.js';
import { archWindow, mirrored, under } from './walls.js';

const LIME = paint(0xf4eee0);
const SHADE = paint(0xd9cfba);
const CREAM = paint(0xf0e4cb);
const TRIM = paint(0xfbf5e6);
const TILE = paint(0xb85a3c);
const TILE_EDGE = paint(0x96442d);
const DOME = paint(0xd8c9a6);
const DOOR = paint(0x5b3a24);
const DARK = paint(0x2f2a2c);
const BELL = paint(0x6d7f5e);
const GOLD = paint(0xe2b23f);
const LEAF = paint(0x3f6b3a);
const CYPRESS = paint(0x2f5334);
const ROSES: readonly Paint[] = [0xd8435a, 0xf0a3b4, 0xf3e2c0, 0xe9803f].map(paint);
const GLOW: Paint = Object.freeze({ hex: 0xe9b35c, glow: 0.75 });
const PANE = paint(0x6f8792);

const ADOBE = Object.freeze({ half: 5.9, eaves: 6.5, ridge: 9.6, long: 45 });
const BIG = Object.freeze({
  half: 10.5,
  nave: 7.6,
  aisle: 8.2,
  eaves: 14.6,
  ridge: 19.4,
  long: 52,
});
/** Where the three bells hang, under the gable. */
const BELLS = Object.freeze({ xs: [-2.5, 0, 2.5] as const, top: 7.35, out: 0.12 });

/** A roof of clay tiles over a house whose front is at z 0, and rows of them down both slopes. */
function tiles(
  b: PlaceBuilder,
  half: number,
  eaves: number,
  ridge: number,
  z0: number,
  z1: number,
): void {
  for (const side of [-1, 1]) {
    const [near, far] = side > 0 ? [z0, z1] : [z1, z0];
    b.quad([side * half, eaves, near], [side * half, eaves, far], [0, ridge, far], [0, ridge, near], TILE); // prettier-ignore
    b.box(side * half, eaves - 0.16, (z0 + z1) / 2, 0.34, 0.2, Math.abs(z1 - z0), TILE_EDGE);
    const rows = Math.round(Math.abs(z1 - z0) / 3.2);
    for (let i = 1; i < rows; i += 1) {
      const z = z0 + ((z1 - z0) * i) / rows;
      strut(b, [side * half, eaves + 0.05, z], [0, ridge + 0.05, z], 0.16, TILE_EDGE, 3);
    }
  }
  b.box(0, ridge - 0.08, (z0 + z1) / 2, 0.4, 0.26, Math.abs(z1 - z0), TILE_EDGE);
}

/** A column that swells towards the middle, as whoever built it had only been told of columns. */
const column = (
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  high: number,
  wears: Paint,
): void => {
  lathe(b, x, y, z, [[r * 1.5, 0], [r * 1.5, high * 0.05], [r, high * 0.08], [r * 1.12, high * 0.45], [r * 0.88, high * 0.92], [r * 1.45, high * 0.95], [r * 1.45, high]], wears, 8); // prettier-ignore
};

function adobe(b: PlaceBuilder): void {
  const { half, eaves, ridge, long } = ADOBE;
  under(b, [[-half, eaves], [0, ridge], [half, eaves]], -2, 0, 1.1, LIME, SHADE); // prettier-ignore
  b.box(0, -2, -long / 2 - 0.5, half * 2 - 0.5, eaves + 2, long, LIME);
  tiles(b, half + 0.75, eaves - 0.25, ridge + 0.3, 1.15, -long - 0.6);
  // Under the eaves of the gable, the wood that carries them.
  for (const side of [-1, 1])
    strut(b, [side * (half + 0.6), eaves - 0.3, 1.02], [0, ridge + 0.12, 1.02], 0.24, DARK_WOOD, 4);

  // The step that the big columns stand on, and the door between them.
  for (const side of [-1, 1]) b.box(side * 3.75, -2, 0.75, 3.9, 3.1, 1.5, SHADE);
  for (const x of [-4.95, -2.65, 2.65, 4.95]) column(b, x, 1.1, 0.72, 0.4, 3.3, LIME);
  b.box(0, 4.4, 0.6, half * 2 - 0.1, 0.42, 1.2, LIME);
  b.box(0, 4.82, 0.66, half * 2 + 0.2, 0.14, 1.4, SHADE);
  b.at(0, 0, 0.06, 0, () => {
    archedWall(b, { wall: 2.5, top: 3.9, wide: 1.9, spring: 2.5, rise: 0.95, deep: 0 }, LIME, SHADE, { paint: SHADE, wide: 0.2, out: 0.16 }); // prettier-ignore
  });
  b.box(0, -0.6, 0.02, 1.9, 4, 0.05, DOOR);
  for (const x of [-0.7, -0.24, 0.24, 0.7]) b.box(x, 0, 0.06, 0.06, 3.1, 0.04, DARK);
  for (const y of [0.5, 1.5, 2.4]) b.box(0, y, 0.07, 1.8, 0.09, 0.05, DARK);

  // The gallery of short columns, and behind it the openings with the bells.
  for (const x of [-4.95, -3.75, -1.25, 1.25, 3.75, 4.95])
    column(b, x, 4.96, 0.42, 0.21, 1.75 + (5.2 - Math.abs(x)) * 0.16, LIME);
  b.box(0, 7.42, 0.1, 6.6, 0.16, 0.34, DARK_WOOD);
  for (const x of BELLS.xs) {
    b.box(x, 5.1, 0.03, 1.5, 2.3, 0.06, DARK);
    for (const side of [-1, 1]) b.box(x + side * 0.8, 5.1, 0.08, 0.14, 2.3, 0.16, SHADE);
  }
  b.box(0, 8.5, 0.1, 0.12, 0.95, 0.12, DARK_WOOD);
  b.box(0, 9.02, 0.1, 0.5, 0.12, 0.12, DARK_WOOD);
  // Small windows high up in walls that are more than a metre thick.
  for (const side of [-1, 1])
    for (const z of [-9, -20, -31, -40]) b.box(side * (half - 0.22), 3.9, z, 0.12, 1.2, 0.95, DARK);
}

/** A belfry on a tower: `sides` open arches round it, and what is on top. */
function belfry(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  high: number,
  isDomed: boolean,
): void {
  lathe(b, x, y, z, [[r * 1.12, 0], [r * 1.12, 0.35], [r, 0.4], [r, high], [r * 1.16, high + 0.12], [r * 1.16, high + 0.5], [r * 0.9, high + 0.55]], CREAM, 8); // prettier-ignore
  for (let i = 0; i < 8; i += 1) {
    const turn = ((i + 0.5) / 8) * Math.PI * 2;
    const out = r * Math.cos(Math.PI / 8);
    b.at(x + Math.sin(turn) * out, y + 0.55, z + Math.cos(turn) * out, turn, () => {
      const wide = r * 0.44;
      b.box(0, 0, 0.02, wide, high * 0.66, 0.05, DARK);
      for (const side of [-1, 1]) b.box(side * wide * 0.66, 0, 0.09, 0.16, high * 0.8, 0.18, TRIM);
      b.triangle([-wide * 0.75, high * 0.74, 0.08], [wide * 0.75, high * 0.74, 0.08], [0, high * 0.92, 0.08], TRIM); // prettier-ignore
    });
  }
  if (!isDomed) return;
  const up = y + high + 0.55;
  lathe(b, x, up, z, [[r * 0.95, 0], [r * 0.9, r * 0.35], [r * 0.68, r * 0.72], [r * 0.3, r * 0.98], [r * 0.2, r * 1.02]], (row) => (row === 0 ? GOLD : DOME), 8); // prettier-ignore
  lathe(b, x, up + r, z, [[r * 0.24, 0], [r * 0.24, r * 0.5], [r * 0.32, r * 0.55], [0.05, r * 0.95]], TRIM, 6); // prettier-ignore
  b.box(x, up + r * 1.9, z, 0.09, 1.15, 0.09, GOLD);
  b.box(x, up + r * 1.9 + 0.68, z, 0.6, 0.09, 0.09, GOLD);
}

/** The carved stone round the door of the basilica, tier over tier, as if somebody could not stop. */
function carving(b: PlaceBuilder): void {
  const tiers = [
    { y: 0, high: 5.6, half: 3.9, out: 0.75 },
    { y: 6.1, high: 4.6, half: 3.3, out: 0.55 },
    { y: 11.2, high: 2.7, half: 2.3, out: 0.4 },
  ];
  for (const { y, high, half, out } of tiers) {
    for (const side of [-1, 1])
      for (const inner of [0, 0.95]) {
        const x = side * (half - inner);
        b.box(x, y, out / 2, 0.66, 0.5, out, TRIM);
        lathe(b, x, y + 0.5, out * 0.6, [[0.2, 0], [0.3, high * 0.16], [0.17, high * 0.3], [0.27, high * 0.48], [0.17, high * 0.68], [0.3, high * 0.84], [0.2, high * 0.9]], TRIM, 6); // prettier-ignore
      }
    b.box(0, y + high - 0.02, out / 2 + 0.1, half * 2 + 1.1, 0.42, out + 0.2, TRIM);
    for (const side of [-1, 1])
      lathe(b, side * half, y + high + 0.4, out * 0.5, [[0.16, 0], [0.34, 0.35], [0.2, 0.7], [0.04, 1.25]], DOME, 6); // prettier-ignore
  }
  // A shell, scrolls and a crown.
  b.at(0, 14.2, 0.2, 0, () => {
    for (let i = 0; i < 7; i += 1) {
      const turn = ((i - 3) / 7) * Math.PI * 0.95;
      strut(b, [0, 0, 0.1], [Math.sin(turn) * 1.5, Math.cos(turn) * 1.5, 0.05], 0.26, TRIM, 4);
    }
    ball(b, 0, 0, 0.12, [0.45, 0.4, 0.2], GOLD, 8, 5);
  });
  for (const side of [-1, 1])
    for (const [x, y, r] of [
      [4.7, 6.5, 0.5],
      [4, 11.6, 0.42],
      [3, 14.2, 0.36],
    ] as const)
      lathe(b, side * x, y - 0.4, 0.2, [[r * 0.5, 0], [r, r * 0.7], [r * 0.6, r * 1.6], [0.04, r * 2.1]], TRIM, 6); // prettier-ignore
}

/** A tower: where across the front, how high, and the belfries stacked on it. */
type Tower = readonly [
  x: number,
  high: number,
  tiers: readonly (readonly [r: number, tall: number])[],
];

/** Where nave and transept meet, how wide the transept is, and the dome over it. */
const CROSS = Object.freeze({ z: -37, half: 5.4, foot: 16.4, r: 5.3, drum: 6.6 });

/** A round pane that looks out of the wall. */
function disc(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  wears: Paint,
  sides: number,
): void {
  const at = (i: number): Point => {
    const turn = (i / sides) * Math.PI * 2;
    return [x + Math.cos(turn) * r, y + Math.sin(turn) * r, z];
  };
  for (let i = 0; i < sides; i += 1) b.triangle([x, y, z], at(i), at(i + 1), wears);
}

/** The transept, and over the crossing the big dome with its four-leaved windows. */
function crossing(b: PlaceBuilder): void {
  const { half, eaves, ridge } = BIG;
  const { z, foot, r, drum } = CROSS;
  b.at(0, 0, z, Math.PI / 2, () => {
    b.box(0, -3, 0, CROSS.half * 2, eaves + 3, half * 2 + 0.8, CREAM);
    tiles(b, CROSS.half + 0.4, eaves, ridge - 1.2, half + 0.7, -half - 0.7);
  });
  for (const side of [-1, 1])
    b.at(side * (half + 0.4), 0, z, (side * Math.PI) / 2, () => {
      const top = ridge - 1.2;
      b.triangle([-CROSS.half, eaves, 0], [CROSS.half, eaves, 0], [0, top, 0], CREAM);
      b.at(0, 5.2, 0, 0, () => {
        archWindow(b, { wide: 4.6, spring: 3.4, rise: 2, bars: [4, 3] }, GLOW, TRIM);
      });
    });
  lathe(b, 0, foot, z, [[r, 0], [r, drum], [r + 0.45, drum + 0.15], [r + 0.45, drum + 0.6], [r + 0.1, drum + 0.65]], (row) => (row === 0 ? CREAM : TRIM), 16); // prettier-ignore
  for (let i = 0; i < 8; i += 1) {
    const turn = ((i + 0.5) / 8) * Math.PI * 2;
    b.at(Math.sin(turn) * r, foot + drum - 1.7, z + Math.cos(turn) * r, turn, () => {
      disc(b, 0, 0, 0.02, 1.02, TRIM, 10);
      for (const [x, y] of [
        [0, 0.4],
        [0.4, 0],
        [0, -0.4],
        [-0.4, 0],
      ] as const)
        // prettier-ignore
        disc(b, x, y, 0.05, 0.42, DARK, 7);
    });
  }
  const up = foot + drum + 0.6;
  const shell = [[r, 0], [r * 0.93, 1.5], [r * 0.74, 2.9], [r * 0.46, 3.9], [0.95, 4.35]] as const; // prettier-ignore
  lathe(b, 0, up, z, shell, TILE, 16);
  for (let i = 0; i < 8; i += 1) {
    const turn = (i / 8) * Math.PI * 2;
    shell.slice(1).forEach(([r1, y1], k) => {
      const [r0, y0] = shell[k]!;
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
      strut(b, [sin * r0, up + y0, z + cos * r0], [sin * r1, up + y1, z + cos * r1], 0.24, TILE_EDGE, 3); // prettier-ignore
    });
  }
  lathe(b, 0, up + 4.3, z, [[0.95, 0], [0.95, 1.9], [1.2, 2], [1.2, 2.2], [0.8, 2.7], [0.08, 3.2]], (row) => (row > 2 ? TILE : TRIM), 8); // prettier-ignore
  b.box(0, up + 7.4, z, 0.12, 1.8, 0.12, GOLD);
  b.box(0, up + 8.45, z, 0.95, 0.12, 0.12, GOLD);
}

function* basilica(b: PlaceBuilder): Building<void> {
  const { half, nave, aisle, eaves, ridge, long } = BIG;
  // Hall and aisles, with a rounded end that looks at the school.
  b.box(0, -3, -long / 2, nave * 2, eaves + 3, long - 1, CREAM);
  for (const side of [-1, 1]) {
    const x = side * (nave + half - 0.1) * 0.5;
    b.box(x, -3, -long / 2 - 1, half - nave + 0.1, aisle + 3, long - 8, CREAM);
    const [near, far] = side > 0 ? [-3, -long + 3] : [-long + 3, -3];
    b.quad([side * (half + 0.3), aisle, near], [side * (half + 0.3), aisle, far], [side * (nave - 0.1), aisle + 1.5, far], [side * (nave - 0.1), aisle + 1.5, near], TILE); // prettier-ignore
  }
  tiles(b, nave + 0.5, eaves, ridge, -0.6, -long + 0.5);
  lathe(b, 0, -3, -long + 0.8, [[5.6, 0], [5.6, 13.6], [5.9, 13.7], [0.1, 16.4]], (row) => (row === 2 ? TILE : CREAM), 12); // prettier-ignore
  yield;
  crossing(b);
  yield;
  for (const side of [-1, 1])
    for (let i = 0; i < 6; i += 1) {
      const z = -8.6 - i * 7;
      // There the transept stands before the wall.
      if (Math.abs(z - CROSS.z) < CROSS.half + 1) continue;
      b.box(side * (half + 0.2), -3, z + 3.5, 0.55, aisle + 2.4, 0.9, TRIM);
      b.at(side * half, 2, z, (side * Math.PI) / 2, () => {
        archWindow(b, { wide: 1.5, spring: 2.6, rise: 0.75, bars: [2, 1] }, PANE, TRIM, false);
      });
      b.at(side * nave, 10.3, z, (side * Math.PI) / 2, () => {
        archWindow(b, { wide: 1.8, spring: 1.8, rise: 0.9, bars: [1, 1] }, GLOW, TRIM);
      });
    }
  yield;

  // The front, between two towers that never agreed on a height.
  const gable = mirrored([
    [-5.4, 15.6],
    [-4.6, 15.8],
    [-4.2, 17.4],
    [-2.9, 17.7],
    [-2.2, 19.4],
    [-0.9, 20.3],
    [0, 20.5],
  ]);
  under(b, gable, -3, 0, 1.2, CREAM, TRIM);
  gable.slice(1).forEach(([x1, y1], i) => {
    const [x0, y0] = gable[i]!;
    strut(b, [x0, y0 - 0.1, 0.12], [x1, y1 - 0.1, 0.12], 0.32, TRIM, 4);
  });
  b.box(0, 20.4, -0.3, 0.14, 1.9, 0.14, GOLD);
  b.box(0, 21.4, -0.3, 0.9, 0.14, 0.14, GOLD);
  carving(b);
  b.at(0, 0, 0.12, 0, () => {
    archedWall(b, { wall: 3.6, top: 5.5, wide: 2.7, spring: 3.3, rise: 1.35, deep: 0 }, TRIM, TRIM, { paint: DOME, wide: 0.24, out: 0.2 }); // prettier-ignore
  });
  b.box(0, -0.8, 0.05, 2.7, 5.4, 0.08, DOOR);
  for (const x of [-0.66, 0, 0.66]) b.box(x, 0, 0.1, 0.07, 4.3, 0.05, DARK);
  b.at(0, 6.9, 0.02, 0, () => {
    archWindow(b, { wide: 2.2, spring: 2, rise: 1.1, bars: [2, 3] }, GLOW, TRIM);
  });
  b.at(0, 11.7, 0.02, 0, () => {
    archWindow(b, { wide: 1.2, spring: 1, rise: 0.6, bars: [0, 1] }, GLOW, TRIM);
  });
  yield;

  for (const [x, high, tiers] of [
    [-7.9, 16.4, [[2.05, 4]]],
    [
      7.9,
      19.6,
      [
        [2.1, 4.4],
        [1.65, 3.5],
        [1.2, 2.6],
      ],
    ],
  ] as const satisfies readonly Tower[]) {
    b.box(x, -3, -2.2, 5.2, high + 3, 5.2, CREAM);
    for (const y of [5.6, 11.2, high - 0.3]) b.box(x, y, -2.2, 5.6, 0.36, 5.6, TRIM);
    for (const side of [-1, 1])
      for (const z of [0.42, -4.82]) b.box(x + side * 2.4, -3, z, 0.6, high + 2.8, 0.3, TRIM);
    b.at(x, 7, 0.4, 0, () => {
      archWindow(b, { wide: 1.3, spring: 2.1, rise: 0.65, bars: [2, 1] }, PANE, TRIM, false);
    });
    b.at(x, 1.2, 0.4, 0, () => {
      archWindow(b, { wide: 1.5, spring: 2.2, rise: 0.75, bars: [2, 1] }, PANE, TRIM, false);
    });
    for (const cx of [-1, 1])
      for (const cz of [-1, 1])
        lathe(b, x + cx * 2.35, high + 0.05, -2.2 + cz * 2.35, [[0.3, 0], [0.42, 0.5], [0.2, 1], [0.04, 1.8]], TRIM, 5); // prettier-ignore
    let foot = high;
    tiers.forEach(([r, tall], i) => {
      belfry(b, x, foot, -2.2, r, tall, i === tiers.length - 1);
      foot += tall + 0.5;
    });
    yield;
  }
}

/** Steps over the whole width of a front, down to whatever the pavement does there. */
function steps(b: PlaceBuilder, half: number, lowY: number, wears: Paint): void {
  const many = Math.max(2, Math.ceil(-lowY / 0.17) + 1);
  for (let i = 0; i < many; i += 1)
    b.box(0, lowY - 0.4, 0.34 * (i + 1) * 0.5, half * 2, 0.4 + (-lowY * (many - i)) / many, 0.34 * (i + 1), wears); // prettier-ignore
}

/** The oldest graves of the city lie under roses. */
function* graveyard(site: Site): Building<void> {
  const { b, ground, roll } = site;
  const yaw = DOLORES.yaw;
  const laid = layOut({ ...DOLORES.adobe, y: 0 }, yaw);
  const spot = (x: number, out: number): readonly [number, number, number] => {
    const [px, pz] = laid.out(x, out);
    return [px, groundUnder(ground, px, pz, 0.4)[0], pz];
  };
  // The wall along the street, with a gate of iron in it.
  for (let i = 0; i < 6; i += 1) {
    const x = -7.6 - i * 2.8;
    const [px, y, pz] = spot(x, -0.6);
    b.at(px, y, pz, yaw, () => {
      b.box(0, -0.8, 0, 2.86, 2.5, 0.42, LIME);
      b.box(0, 1.7, 0, 2.86, 0.16, 0.62, TILE);
    });
  }
  site.solids.push(laid.solid(-23.1, -0.85, -6, -0.35, 60));
  yield;
  for (let row = 0; row < 4; row += 1)
    for (let i = 0; i < 6; i += 1) {
      const [px, y, pz] = spot(-8.6 - row * 3.6 - roll() * 0.7, -5.5 - i * 5.2 - roll() * 1.6);
      const kind = Math.floor(roll() * 4);
      b.at(px, y, pz, yaw + (roll() - 0.5) * 0.35, () => {
        const stone = roll() < 0.4 ? SHADE : STONE;
        if (kind === 0) {
          b.box(0, -0.3, 0, 0.7, 0.55, 0.4, stone);
          b.box(0, 0.25, 0, 0.15, 1.15, 0.13, stone);
          b.box(0, 0.95, 0, 0.62, 0.15, 0.13, stone);
        } else if (kind === 3) {
          b.box(0, -0.3, 0, 0.8, 0.7, 0.8, stone);
          b.tin(0, 0.4, 0, 0.3, 0.12, 1.6, stone, { sides: 4 });
        } else {
          b.box(0, -0.3, 0, 0.75, 1.05, 0.16, stone);
          b.tin(0, 0.52, 0, 0.36, 0.3, 0.42, stone, { sides: 6 });
        }
      });
      if (i % 2 === row % 2) {
        const [rx, ry, rz] = spot(-7.2 - row * 3.6, -7.5 - i * 5.2);
        ball(b, rx, ry + 0.35, rz, [0.6, 0.5, 0.6], LEAF, 6, 4);
        for (let k = 0; k < 7; k += 1) {
          const turn = roll() * Math.PI * 2;
          ball(b, rx + Math.sin(turn) * 0.5, ry + 0.4 + roll() * 0.42, rz + Math.cos(turn) * 0.5, [0.12, 0.11, 0.12], ROSES[Math.floor(roll() * ROSES.length)]!, 5, 3); // prettier-ignore
        }
      }
    }
  yield;
  for (const [x, out] of [
    [-22, -4],
    [-22.5, -14],
    [-21.5, -26],
    [-8, -38],
    [-15, -38.5],
  ] as const) {
    const [px, y, pz] = spot(x, out);
    b.tin(px, y - 0.2, pz, 0.14, 0.12, 1, DARK_WOOD, { sides: 5 });
    lathe(b, px, y + 0.6, pz, [[0.1, 0], [0.85, 0.9], [0.75, 2.8], [0.35, 5], [0.03, 6.4]], CYPRESS, 7); // prettier-ignore
    pillar(site, [px, pz], 0.3, 4);
  }
  const [bx, by, bz] = spot(-13.4, -3);
  bench(b, bx, by, bz, yaw + Math.PI);
}

/** What the three bells play, low to high and back, each time another way round. */
const PEALS: readonly (readonly number[])[] = [
  [392, 494, 587],
  [587, 494, 392, 494],
  [494, 392, 587, 392, 494],
  [587, 587, 494, 392],
];

export function* dolores(site: Site, { host, hang }: SquareTools): Building<SquareLife> {
  const { b, ground, solids } = site;
  const { adobe: small, basilica: big, yaw } = DOLORES;
  const floorOf = (at: { readonly x: number; readonly z: number }, half: number) => {
    const walk = layOut({ ...at, y: 0 }, yaw);
    const ys = [-half, -half / 2, 0, half / 2, half].map((x) => ground(...walk.out(x, 3.2)));
    return [Math.min(...ys), Math.max(...ys)] as const;
  };
  const [smallLow, smallHigh] = floorOf(small, ADOBE.half);
  const [bigLow, bigHigh] = floorOf(big, BIG.half);
  const smallY = smallHigh + 0.12;
  const bigY = bigHigh + 0.85;

  b.at(small.x, smallY, small.z, yaw, () => {
    adobe(b);
    b.at(0, 0, 1.5, 0, () => {
      steps(b, 5.8, smallLow - smallY, SHADE);
    });
  });
  yield;
  // `yield*` cannot stand in a callback, so the frame is asked for again for every piece.
  const pieces = basilica(b);
  for (let done = false; !done;) {
    b.at(big.x, bigY, big.z, yaw, () => {
      done = pieces.next().done === true;
    });
    yield;
  }
  b.at(big.x, bigY, big.z, yaw, () => {
    b.at(0, 0, 0.7, 0, () => {
      steps(b, 5.2, bigLow - bigY, STONE);
    });
    // The arch between the two churches, and a wall that keeps the cat out.
    b.box(-12.6, -3, -2.4, 4.4, 6.6, 0.5, LIME);
    b.box(-12.6, 3.6, -2.4, 4.4, 0.18, 0.8, TILE);
    b.at(-12.6, -0.7, -2.14, 0, () => {
      archWindow(b, { wide: 1.6, spring: 2, rise: 0.8, bars: [3, 4] }, DARK, TRIM, false);
    });
  });
  const laid = layOut({ ...small, y: smallY }, yaw);
  const church = layOut({ ...big, y: bigY }, yaw);
  solids.push(
    laid.solid(-ADOBE.half, -ADOBE.long, ADOBE.half, 1.5, 9),
    church.solid(-BIG.half, -BIG.long, BIG.half, 0.5, 14),
    church.solid(-BIG.half - 4.4, -2.7, -BIG.half, -2.1, 3.6),
  );
  yield;
  yield* graveyard(site);
  yield;

  const bells = parkBuilder();
  for (const [i, x] of BELLS.xs.entries()) {
    const size = 1 - i * 0.12;
    lathe(bells, x, -1.25 * size, 0, [[0.5 * size, 0], [0.42 * size, 0.16], [0.3 * size, 0.55 * size], [0.24 * size, 0.85 * size], [0.05, 0.98 * size]], BELL, 10); // prettier-ignore
    lathe(bells, x, -1.42 * size, 0, [[0.02, 0], [0.1, 0.1], [0.05, 0.2]], DARK, 5); // prettier-ignore
    bells.box(x, -0.3, 0, 0.08, 0.3, 0.08, WHITE);
  }
  const rung = hang('dolores-bells', 'the three bells of Mission Dolores', bells.finish());
  const [bellX, bellZ] = laid.out(0, BELLS.out + 0.55);
  rung.position.set(bellX, smallY + BELLS.top, bellZ);
  rung.rotation.order = 'YXZ';
  rung.rotation.y = yaw;
  let swing = 0;
  let sinceS = 0;
  let peal = 0;
  const [doorX, doorZ] = laid.out(0, 1.9);
  const pull = {
    prompt: 'Ring the bells',
    run(): void {
      swing = 1;
      sinceS = 0;
      const notes = PEALS[peal % PEALS.length]!;
      peal += 1;
      host.mixer.musicBox(notes.map((hz, i) => ({ hz: hz / 2, atS: 0.12 + i * 0.42 })));
      host.haptics.play('menuConfirm');
    },
  };
  return {
    above: { solids: [], fromY: Infinity },
    inSeat: false,
    landAt: () => null,
    step({ deltaS, held }) {
      if (held || swing === 0) return;
      sinceS += deltaS;
      swing *= Math.exp(-deltaS * 0.55);
      if (swing < 0.01) swing = 0;
      rung.rotation.x = Math.sin(sinceS * 4.6) * 0.62 * swing;
    },
    offer: ({ onFoot, x, z }) => (onFoot && Math.hypot(x - doorX, z - doorZ) < 2.6 ? pull : null),
    leave: () => undefined,
  };
}
