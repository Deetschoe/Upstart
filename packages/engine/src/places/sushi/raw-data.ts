/** Raw Data: eight things to eat, one person with a knife, and a cat that waves at everybody. */

import { ball } from '../../sights/shapes.js';
import type { CafePlan } from '../cafe-plan.js';
import { limb } from '../cafe-limb.js';
import type { Ware } from '../catalogue.js';
import type { Paint, PlaceBuilder, Point } from '../place-builder.js';
import type { RoomKit } from '../room-kit.js';
import { SUSHI_ART } from './art.js';
import { BAR, type SushiKind } from './kinds.js';
import { rowOf } from './pieces.js';

const WIDTH = 7;
const DEPTH = 7.5;
const HEIGHT = 3.15;

const INDIGO = 0x243352;
const RED = 0xd8462f;
const PLASTER: Paint = { hex: 0xefe0c4 };
const hinoki = { region: 'wood', hex: 0xffdca6 } as const;
const cedar = { region: 'wood', hex: 0x8a5a3c } as const;
const INK: Paint = { hex: 0x2a2422 };
const STEEL: Paint = { hex: 0xcfd6da };
const ICE: Paint = { hex: 0xe4f1f6 };
const GOLD: Paint = { hex: 0xe8b84a };

const CASE = Object.freeze({ x: -1.65, z: 4.95, long: 2.9, deep: 0.52, high: 0.33 });
const CUTTING = Object.freeze({ x: 0.42, z: 5.02 });
const CAT: Point = Object.freeze([1.83, BAR.y + 0.02, 4.9]);
const STOOLS: readonly number[] = Object.freeze([-2.85, -1.95, -1.05, -0.15]);
const STOOL_Z = BAR.ledgeZ - 0.67;

const ware = (piece: SushiKind, name: string, line: string, price: number): Ware =>
  Object.freeze({ item: 'sushi', art: piece, name, line, price });

const MENU: readonly Ware[] = Object.freeze([
  ware('salmon-nigiri', 'Salmon nigiri', 'Two. They are never sold apart.', 8),
  ware('tuna-nigiri', 'Tuna nigiri', 'Cut while you look at it.', 9),
  ware('tamago', 'Tamago', 'Egg, folded eleven times. She counts.', 6),
  ware('uni', 'Uni', 'Tastes like the bay on a good day.', 14),
  ware('hand-roll', 'Hand roll', 'You have forty seconds before it goes soft.', 9),
  ware('rainbow-roll', 'Rainbow roll', 'All of the fish. In order.', 18),
  ware('dragon-roll', 'Dragon roll', 'It looks back at you.', 19),
  ware('sushi-boat', 'The boat', 'To share. In theory.', 48),
]);

/** A low round stool with a cushion, for the height of somebody sitting. */
function stool(kit: RoomKit, x: number): void {
  const { b } = kit;
  kit.seat(x, STOOL_Z, 0);
  b.tin(x, 0.36, STOOL_Z, 0.2, 0.21, 0.05, hinoki, { sides: 12 });
  b.tin(x, 0.41, STOOL_Z, 0.19, 0.17, 0.04, { hex: x === STOOLS[1] ? INDIGO : RED }, { sides: 12 });
  for (let i = 0; i < 4; i += 1) {
    const turn = Math.PI / 4 + (i * Math.PI) / 2;
    const [sx, sz] = [Math.sin(turn), Math.cos(turn)];
    limb(
      b,
      [x + sx * 0.21, 0, STOOL_Z + sz * 0.21],
      [x + sx * 0.14, 0.37, STOOL_Z + sz * 0.14],
      [0.018, 0.022],
      cedar,
    );
  }
}

function bar(kit: RoomKit): void {
  const { b } = kit;
  const { from, to, ledgeZ, ledgeY, z, y } = BAR;
  const [middle, long] = [(from + to) / 2, to - from];
  b.box(middle, 0, z, long, y - 0.05, 0.8, cedar);
  // Slats down the front, the light catching every edge.
  for (let x = from + 0.06; x < to; x += 0.115) b.box(x, 0.1, z - 0.42, 0.06, 0.58, 0.05, hinoki);
  b.box(middle, 0, z - 0.42, long, 0.1, 0.06, INK);
  b.box(middle, ledgeY - 0.05, ledgeZ, long, 0.055, 0.38, hinoki);
  b.box(middle, ledgeY, z - 0.41, long, y - ledgeY - 0.04, 0.03, { hex: INDIGO });
  b.box(middle, y - 0.05, z, long + 0.06, 0.055, 0.86, hinoki);
  kit.solid(from, ledgeZ - 0.19, to + 0.05, z + 0.42);
  kit.tableTop(middle, ledgeY, ledgeZ, long, 0.38);
  for (const x of STOOLS) {
    // Everything one person needs, and nothing else.
    b.box(x, ledgeY + 0.006, ledgeZ + 0.02, 0.4, 0.006, 0.24, { hex: INDIGO });
    for (const dz of [0, 0.022]) {
      limb(
        b,
        [x - 0.12, ledgeY + 0.025, ledgeZ - 0.12 - dz],
        [x + 0.12, ledgeY + 0.022, ledgeZ - 0.12 - dz],
        [0.004, 0.006],
        { hex: RED },
      );
    }
    b.tin(
      x + 0.26,
      ledgeY + 0.005,
      ledgeZ + 0.07,
      0.03,
      0.045,
      0.02,
      { hex: 0x35507f },
      { sides: 9, top: { hex: 0x2b1712 } },
    );
    b.tin(
      x - 0.27,
      ledgeY + 0.005,
      ledgeZ + 0.09,
      0.028,
      0.034,
      0.085,
      { hex: 0x8fb39a },
      { sides: 9, top: { hex: 0x9cb24a } },
    );
  }
}

/** A side of a fish, cut clean, with the stripes across. */
function fillet(b: PlaceBuilder, x: number, z: number, hex: number, fat: number): void {
  const y = BAR.y + 0.06;
  const cuts = 7;
  for (let i = 0; i < cuts; i += 1) {
    const at = z - 0.17 + (i + 0.5) * (0.34 / cuts);
    const wide = 0.15 - Math.abs(i - 2.4) * 0.012;
    b.box(x, y, at, wide, 0.055 - i * 0.003, 0.34 / cuts, { hex });
    b.box(x, y, at + 0.02, wide + 0.002, 0.057 - i * 0.003, 0.008, { hex: fat });
  }
}

/** Head, tail and stripes, lying on its side and looking at whoever is ordering. */
function mackerel(b: PlaceBuilder, x: number, z: number, yaw: number): void {
  b.at(x, BAR.y + 0.085, z, yaw, () => {
    ball(b, 0, 0, 0, [0.19, 0.035, 0.058], { hex: 0xc9d8e2 }, 9, 6);
    ball(b, 0.01, 0.012, 0.012, [0.17, 0.03, 0.046], { hex: 0x3f7391 }, 9, 6);
    for (let i = 0; i < 6; i += 1)
      b.box(-0.09 + i * 0.036, 0.036, 0.022, 0.01, 0.006, 0.05, { hex: 0x1f4058 });
    for (const s of [1, -1]) {
      b.triangle([-0.16, 0.004, 0], [-0.26, 0.012, s * 0.07], [-0.21, 0.008, 0], { hex: 0x5f90a8 });
      b.triangle([-0.21, 0.008, 0], [-0.26, 0.012, s * 0.07], [-0.16, 0.004, 0], { hex: 0x5f90a8 });
    }
    b.tin(0.145, 0.024, -0.008, 0.014, 0.013, 0.006, { hex: 0xe9e1cd }, { sides: 8, top: INK });
  });
}

function prawn(b: PlaceBuilder, x: number, z: number, yaw: number): void {
  b.at(x, BAR.y + 0.07, z, yaw, () => {
    let last: Point = [0.05, 0.02, 0];
    for (let i = 1; i <= 6; i += 1) {
      const turn = i * 0.52;
      const next: Point = [Math.cos(turn) * 0.055, 0.02, Math.sin(turn) * 0.055];
      const thick = 0.024 - i * 0.0022;
      limb(b, last, next, [thick + 0.002, thick], { hex: i % 2 === 0 ? 0xffb39a : 0xff8463 }, 6);
      last = next;
    }
    b.triangle(last, [last[0] - 0.02, 0.03, -0.035], [last[0] - 0.05, 0.02, -0.02], {
      hex: 0xe2502f,
    });
    b.triangle([last[0] - 0.05, 0.02, -0.02], [last[0] - 0.02, 0.03, -0.035], last, {
      hex: 0xe2502f,
    });
  });
}

/** Glass is what is not drawn: the edges of it, and two streaks of light. */
function fishCase(kit: RoomKit): void {
  const { b } = kit;
  const { x, z, long, deep, high } = CASE;
  const y = BAR.y + 0.005;
  b.box(x, y, z, long, 0.05, deep, { hex: 0x8d979c });
  b.box(x, y + 0.045, z, long - 0.05, 0.012, deep - 0.05, ICE);
  for (let i = 0; i < 44; i += 1) {
    const [px, pz] = [((i * 0.618) % 1) - 0.5, ((i * 0.381) % 1) - 0.5];
    b.at(x + px * (long - 0.16), y + 0.052, z + pz * (deep - 0.14), i, () => {
      b.box(0, 0, 0, 0.035, 0.014, 0.028, { hex: i % 3 === 0 ? 0xffffff : 0xcfe6ef });
    });
  }
  const edges: readonly (readonly [Point, Point])[] = [-1, 1].flatMap((s) => [
    [
      [x + (s * long) / 2, y, z - deep / 2],
      [x + (s * long) / 2, y + high * 0.72, z - deep / 2],
    ],
    [
      [x + (s * long) / 2, y, z + deep / 2],
      [x + (s * long) / 2, y + high, z + deep / 2],
    ],
    [
      [x + (s * long) / 2, y + high * 0.72, z - deep / 2],
      [x + (s * long) / 2, y + high, z + deep / 2],
    ],
  ]);
  for (const [from, to] of edges) limb(b, from, to, [0.008, 0.008], STEEL, 4);
  const along = (up: number, dz: number): void => {
    limb(
      b,
      [x - long / 2, y + up, z + dz],
      [x + long / 2, y + up, z + dz],
      [0.008, 0.008],
      STEEL,
      4,
    );
  };
  along(high * 0.72, -deep / 2);
  along(high, deep / 2);
  for (const [at, wide] of [
    [-1.02, 0.05],
    [-0.93, 0.018],
    [0.66, 0.05],
  ] as const) {
    const [f, t] = [x + at, x + at + 0.13];
    const front = z - deep / 2 - 0.002;
    const shine: Paint = { hex: 0xffffff, glow: 0.95 };
    b.quad(
      [t + wide, y + 0.05, front],
      [t, y + 0.05, front],
      [f, y + high * 0.7, front],
      [f + wide, y + high * 0.7, front],
      shine,
    );
  }

  b.shining(() => {
    b.box(x, y + high - 0.03, z + deep / 2 - 0.02, long - 0.06, 0.018, 0.03, {
      hex: 0xfff4d6,
      glow: 1.3,
    });
  });

  // From the left: what swims, then what is ready.
  mackerel(b, x - 1.18, z - 0.09, Math.PI + 0.12);
  mackerel(b, x - 1.13, z + 0.1, Math.PI - 0.1);
  fillet(b, x - 0.74, z, 0xff8245, 0xffcda8);
  fillet(b, x - 0.55, z, 0xcf3346, 0xe8737c);
  b.box(x - 0.33, y + 0.055, z, 0.2, 0.012, 0.36, { hex: 0x3f7a4c });
  for (const [dx, dz, yaw] of [
    [-0.045, -0.11, 0.3],
    [0.045, -0.02, 0.9],
    [-0.045, 0.06, 0.2],
    [0.04, 0.13, 1.2],
  ] as const) {
    prawn(b, x - 0.33 + dx, z + dz, yaw);
  }
  const rows: readonly (readonly [number, SushiKind])[] = [
    [-0.1, 'salmon-nigiri'],
    [0.08, 'tuna-nigiri'],
    [0.26, 'tamago'],
    [0.44, 'uni'],
  ];
  for (const [dx, kind] of rows) {
    b.box(x + dx, y + 0.055, z, 0.17, 0.014, 0.42, hinoki);
    b.at(x + dx, y + 0.07, z, 0, () => {
      rowOf(b, kind, 4, 0.095);
    });
  }
  b.box(x + 0.96, y + 0.055, z, 0.76, 0.014, 0.42, { hex: 0x2f4470 });
  for (const [dz, kind] of [
    [-0.09, 'rainbow-roll'],
    [0.1, 'dragon-roll'],
  ] as const) {
    for (let i = 0; i < 9; i += 1) {
      b.at(x + 0.66 + i * 0.075, y + 0.07, z + dz, 0, () => {
        rowOf(b, kind, 1, 0);
      });
    }
  }
}

/** The board where it happens, with something always half done on it. */
function cutting(kit: RoomKit): void {
  const { b } = kit;
  const { x, z } = CUTTING;
  const y = BAR.y + 0.005;
  b.box(x, y, z, 0.66, 0.05, 0.42, { hex: 0xe6cda0 });
  b.at(0, 0.02, 0, 0, () => {
    fillet(b, x - 0.15, z, 0xff8245, 0xffcda8);
  });
  for (let i = 0; i < 4; i += 1) {
    b.at(x + 0.06 + i * 0.05, y + 0.05, z - 0.06, 0.2, () => {
      b.box(0, 0, 0, 0.03, 0.012 + i * 0.001, 0.13, { hex: i % 2 === 0 ? 0xff8245 : 0xff9a64 });
    });
  }
  // Rice in its tub with the paddle standing in it, and a wet cloth folded exactly.
  b.tin(x + 0.62, y, z + 0.1, 0.17, 0.19, 0.13, hinoki, { sides: 14, top: { hex: 0xe9e1cd } });
  b.tin(x + 0.62, y + 0.035, z + 0.1, 0.182, 0.186, 0.018, GOLD, { sides: 14, top: null });
  limb(b, [x + 0.66, y + 0.12, z + 0.12], [x + 0.8, y + 0.32, z + 0.18], [0.024, 0.012], hinoki);
  b.box(x + 0.44, y, z - 0.16, 0.13, 0.03, 0.09, { hex: 0xf7f7f2 });
}

/** Everything of the cat but the arm it waves with. */
function luckyCat(b: PlaceBuilder): void {
  const white: Paint = { hex: 0xe8dfcf };
  const [x, y, z] = CAT;
  // It looks at whoever comes in.
  b.at(x, y, z, Math.PI, () => {
    b.tin(0, 0, 0, 0.13, 0.13, 0.025, { hex: RED }, { sides: 14 });
    ball(b, 0, 0.12, 0, [0.1, 0.12, 0.09], white, 12, 7);
    ball(b, 0, 0.27, 0.01, [0.098, 0.083, 0.082], white, 12, 7);
    for (const s of [1, -1]) {
      b.tin(s * 0.06, 0.325, 0.005, 0.034, 0.002, 0.052, white, { sides: 5 });
      b.tin(s * 0.06, 0.327, 0.014, 0.02, 0.002, 0.036, { hex: 0xf08a7a }, { sides: 5 });
      // Shut, and very pleased.
      limb(b, [s * 0.056, 0.276, 0.081], [s * 0.038, 0.288, 0.087], [0.005, 0.005], INK, 4);
      limb(b, [s * 0.038, 0.288, 0.087], [s * 0.02, 0.276, 0.092], [0.005, 0.005], INK, 4);
      ball(b, s * 0.05, 0.02, 0.07, [0.035, 0.025, 0.04], white, 7, 4);
      for (const up of [0.255, 0.244]) {
        limb(
          b,
          [s * 0.05, up, 0.081],
          [s * 0.1, up + (up - 0.25) * 2.4, 0.062],
          [0.002, 0.002],
          INK,
          3,
        );
      }
    }
    ball(b, 0, 0.262, 0.093, [0.01, 0.008, 0.006], { hex: 0xf08a7a }, 6, 3);
    b.tin(0, 0.196, 0.004, 0.083, 0.083, 0.02, { hex: RED }, { sides: 14, top: null });
    ball(b, 0, 0.188, 0.088, [0.018, 0.018, 0.014], GOLD, 8, 4);
    // The coin it has, and the arm that holds it.
    b.at(0.02, 0.1, 0.095, 0, () => {
      ball(b, 0, 0, 0, [0.044, 0.056, 0.01], GOLD, 10, 5);
      b.box(0, -0.028, 0.009, 0.008, 0.056, 0.004, { hex: 0xa8741e });
    });
    limb(b, [0.09, 0.16, 0.03], [0.055, 0.09, 0.09], [0.026, 0.022], white, 7);
  });
}

/** The other arm, hung at its shoulder. */
function paw(b: PlaceBuilder): void {
  const white: Paint = { hex: 0xe8dfcf };
  limb(b, [0, 0, 0], [0, 0.13, 0.012], [0.026, 0.028], white, 8);
  ball(b, 0, 0.145, 0.016, [0.034, 0.034, 0.03], white, 8, 5);
  ball(b, 0, 0.14, 0.04, [0.014, 0.014, 0.01], { hex: 0xf08a7a }, 6, 3);
}

/** Paper round a light, with a black lid at both ends and a tassel. */
function lantern(kit: RoomKit, x: number, z: number, y: number, hex: number): void {
  const { b } = kit;
  kit.hung.push({ x, y, z });
  b.box(x, y + 0.34, z, 0.012, HEIGHT - y - 0.34, 0.012, INK);
  const rings: readonly (readonly [number, number])[] = [
    [0.085, 0],
    [0.135, 0.06],
    [0.155, 0.15],
    [0.135, 0.24],
    [0.085, 0.3],
  ];
  b.shining(() => {
    for (let i = 0; i + 1 < rings.length; i += 1) {
      const [low, from] = rings[i] ?? [0, 0];
      const [high, to] = rings[i + 1] ?? [0, 0];
      b.tin(
        x,
        y + from,
        z,
        low,
        high,
        to - from,
        { hex, glow: i % 2 === 0 ? 1.15 : 1.28 },
        { sides: 12, top: null },
      );
      b.tin(
        x,
        y + to - 0.004,
        z,
        high + 0.004,
        high + 0.004,
        0.008,
        { hex: 0x9a2f20 },
        { sides: 12, top: null },
      );
    }
  });
  b.tin(x, y - 0.03, z, 0.07, 0.088, 0.035, INK, { sides: 12, under: INK });
  b.tin(x, y + 0.295, z, 0.088, 0.06, 0.04, INK, { sides: 12 });
  b.box(x, y - 0.17, z, 0.02, 0.14, 0.02, { hex: RED });
}

function kitchenWall(kit: RoomKit): void {
  const { b } = kit;
  kit.onWall('back', () => {
    // Seen from inside: x runs the other way along this one.
    b.tiledPanel(0, 0, 0, WIDTH, HEIGHT, 1, PLASTER);
    b.box(0, 2.62, 0.05, WIDTH, 0.1, 0.1, cedar);
    b.box(0, 0, 0.26, WIDTH, 0.86, 0.5, cedar);
    b.box(0, 0.86, 0.27, WIDTH, 0.05, 0.56, STEEL);
    // The wave.
    b.box(-0.3, 1.24, 0.03, 2.2, 1.32, 0.05, cedar);
    b.panel(-0.3, 1.29, 0.062, 2.1, 1.22, { art: 'mural', glow: 0.95 });
    // Bottles over cups, on two shelves each side.
    for (const [x, wide, above, below] of [
      [2.35, 1.7, 'strip', 'stripTwo'],
      [-2.35, 1.3, 'stripTwo', 'strip'],
    ] as const) {
      for (const [y, art] of [
        [1.3, below],
        [1.9, above],
      ] as const) {
        b.box(x, y - 0.04, 0.16, wide + 0.1, 0.04, 0.3, hinoki);
        b.box(x, y, 0.13, wide, 0.42, 0.16, INK, { art, glow: 0.9 });
      }
    }
    // Knives on a magnet, longest first.
    b.box(-0.3, 1.02, 0.03, 1.5, 0.05, 0.03, INK);
    for (let i = 0; i < 6; i += 1) {
      const tall = 0.3 - i * 0.03;
      b.box(-0.9 + i * 0.22, 1.06, 0.05, 0.034, tall * 0.52, 0.008, STEEL);
      b.box(-0.9 + i * 0.22, 0.93, 0.052, 0.024, 0.12, 0.02, cedar);
    }
    // The rice, which has been on since noon.
    b.tin(1.5, 0.91, 0.3, 0.17, 0.18, 0.22, { hex: 0xf4f6f8 }, { sides: 12 });
    b.tin(1.5, 1.13, 0.3, 0.18, 0.1, 0.06, STEEL, { sides: 12 });
    b.box(1.5, 0.97, 0.48, 0.09, 0.06, 0.02, { hex: 0x6fd08a, glow: 1.1 });
  });
}

function walls(kit: RoomKit): void {
  const { b } = kit;
  for (const side of ['west', 'east'] as const) {
    kit.onWall(side, () => {
      b.tiledPanel(0, 1.05, 0, DEPTH, HEIGHT - 1.05, 1, PLASTER);
      b.tiledPanel(0, 0, 0, DEPTH, 1.05, 1, { region: 'wood', hex: 0x7a4d35 });
      b.box(0, 1.03, 0.03, DEPTH, 0.06, 0.06, cedar);
      for (let i = 0; i <= 4; i += 1)
        b.box(-DEPTH / 2 + (i * DEPTH) / 4, 0, 0.04, 0.1, HEIGHT, 0.08, cedar);
    });
  }
  // The slats with everything on them, where the queue can read it. East is on the left.
  kit.onWall('east', () => {
    b.box(0.95, 1.33, 0.03, 1.72, 1.12, 0.05, cedar);
    b.panel(0.95, 1.38, 0.06, 1.62, 1.02, { art: 'menu', glow: 1 });
  });
  kit.onWall('west', () => {
    b.box(-1.85, 1.28, 0.02, 0.84, 1.1, 0.04, INK);
    b.panel(-1.85, 1.32, 0.045, 0.76, 1.02, { art: 'posterTwo' });
  });
  kit.shopfront(PLASTER);
}

/** Blue cloth in three pieces over the end of the bar, which is the way to the kitchen. */
function noren(kit: RoomKit): void {
  const { b } = kit;
  b.box(2.82, 2.2, 5.0, 1.36, 0.05, 0.05, hinoki);
  for (const yaw of [Math.PI, 0]) {
    b.at(2.82, 1.36, 5.0, yaw, () => {
      b.panel(0, 0, 0.012, 1.18, 0.86, { art: 'poster', glow: 0.8 });
    });
  }
  for (const dx of [-0.2, 0.2]) b.box(2.82 + dx, 1.36, 5.0, 0.012, 0.62, 0.03, { hex: 0x131b30 });
}

/** Three straw barrels, one on two others. */
function barrels(kit: RoomKit, x: number, z: number): void {
  const { b } = kit;
  for (const [dx, y, hex] of [
    [0, 0, 0xf1e2bd],
    [0, 0.5, 0xf7ecd0],
  ] as const) {
    b.tin(x + dx, y, z, 0.25, 0.28, 0.24, { hex }, { sides: 14, top: null });
    b.tin(x + dx, y + 0.24, z, 0.28, 0.25, 0.24, { hex }, { sides: 14 });
    for (const up of [0.06, 0.4]) {
      b.tin(x + dx, y + up, z, 0.275, 0.275, 0.03, { hex: 0xb9814a }, { sides: 14, top: null });
    }
    b.at(x + dx, y + 0.12, z, 0, () => {
      for (const turn of [Math.PI / 2, 0.4]) {
        b.at(0, 0, 0, turn, () => {
          b.box(0, 0, 0.27, 0.22, 0.24, 0.02, { hex: RED });
          b.box(0, 0.05, 0.283, 0.13, 0.14, 0.004, { hex: 0xfbf1dc });
          b.box(0, 0.07, 0.287, 0.05, 0.1, 0.004, INK);
        });
      }
    });
  }
  kit.solid(x - 0.28, z - 0.28, x + 0.28, z + 0.28, 0.98);
}

function bamboo(kit: RoomKit, x: number, z: number): void {
  const { b } = kit;
  b.box(x, 0, z, 0.46, 0.38, 0.46, { hex: INDIGO });
  b.box(x, 0.38, z, 0.4, 0.01, 0.4, { hex: 0x9a8f82 });
  for (const [dx, dz, tall, lean] of [
    [-0.12, 0.05, 2.2, 0.05],
    [0.1, 0.1, 2.5, -0.03],
    [0.02, -0.12, 1.9, 0.07],
    [0.13, -0.08, 2.05, 0.02],
  ] as const) {
    const parts = 6;
    for (let i = 0; i < parts; i += 1) {
      const at = (t: number): Point => [x + dx + lean * t * 2, 0.36 + tall * t, z + dz + lean * t];
      limb(
        b,
        at(i / parts),
        at((i + 1) / parts),
        [0.026, 0.023],
        { hex: i % 2 === 0 ? 0x86b35a : 0x79a64f },
        6,
      );
      if (i > 2) kit.leaves(...at((i + 0.6) / parts), 0.34, 4);
    }
  }
  kit.solid(x - 0.24, z - 0.24, x + 0.24, z + 0.24, 0.6);
}

function seats(kit: RoomKit): void {
  const { b } = kit;
  STOOLS.forEach((x) => {
    stool(kit, x);
  });
  luckyCat(b);
  kit.till(1.4, BAR.y + 0.005, 5.08, Math.PI);
  noren(kit);
}

/** A table for two under the window, for people who came to talk. */
function byTheWindow(kit: RoomKit): void {
  const { b } = kit;
  kit.table(-2.5, 1.62, { w: 0.8, d: 0.66, hex: 0xffdca6 });
  kit.chair(-2.5, 0.95, 0, INDIGO);
  kit.chair(-2.5, 2.29, Math.PI, INDIGO);
  b.tin(-2.5, 0.755, 1.62, 0.035, 0.028, 0.15, { hex: 0x35507f }, { sides: 9, top: null });
  kit.leaves(-2.5, 0.88, 1.62, 0.26, 6);
  barrels(kit, 3.05, 0.62);
  bamboo(kit, 3.1, 3.7);
}

function lanterns(kit: RoomKit): void {
  for (let i = 0; i < 6; i += 1)
    lantern(kit, -3 + i * 1, 4.05, 2.13, i % 2 === 0 ? 0xff7a4a : 0xffe2b0);
  lantern(kit, -2.5, 1.62, 2.05, 0xffe2b0);
}

/** Beams, a plank ceiling between them, and the floor. */
function aboveAndBelow(kit: RoomKit): void {
  for (const z of [1.1, 2.9, 5.9]) kit.b.box(0, HEIGHT - 0.16, z, WIDTH, 0.16, 0.14, cedar);
  kit.ceiling(0x6b4632);
  kit.floor(1, { region: 'tile', hex: 0x59606c });
}

export const RAW_DATA: CafePlan = Object.freeze({
  id: 'raw-data',
  name: 'Raw Data',
  size: Object.freeze({ width: WIDTH, depth: DEPTH, height: HEIGHT }),
  ambient: [0.52, 0.47, 0.44] as const,
  lamps: Object.freeze([
    { x: -2.2, y: 2.2, z: 3.9, reachM: 1.7, power: 0.62, tint: [1, 0.78, 0.55] },
    { x: 0, y: 2.2, z: 3.9, reachM: 1.7, power: 0.62, tint: [1, 0.78, 0.55] },
    { x: 2, y: 2.2, z: 3.9, reachM: 1.6, power: 0.5, tint: [1, 0.78, 0.55] },
    { x: -1.6, y: 2.3, z: 5.9, reachM: 1.7, power: 0.6, tint: [1, 0.96, 0.88] },
    { x: 1.2, y: 2.3, z: 5.9, reachM: 1.7, power: 0.6, tint: [1, 0.96, 0.88] },
    { x: -2.2, y: 2.1, z: 1.6, reachM: 1.4, power: 0.5, tint: [1, 0.82, 0.6] },
    { x: 1.6, y: 2.4, z: 1.4, reachM: 1.8, power: 0.35, tint: [1, 0.9, 0.75] },
  ] as const),
  counter: Object.freeze({ x: 1.35, z: 3.72, reachM: 1.05 }),
  counterPrompt: 'to order sushi',
  staff: Object.freeze([
    { id: 'sushiChef', x: 0.42, z: 5.86, headingRad: Math.PI, hands: 'cut' },
  ] as const),
  guests: Object.freeze([
    {
      id: 'nightCoder',
      x: STOOLS[0] ?? 0,
      z: STOOL_Z,
      headingRad: 0,
      seated: true,
      says: [
        'I come down here when the build breaks. I have tried everything on the wall.',
        'The cat has never missed a deploy. Look at her. Up, down, up.',
      ],
    },
  ] as const),
  tagline: 'Open late. Nothing is cooked.',
  menu: MENU,
  front: Object.freeze({
    width: 6,
    body: INDIGO,
    trim: 0xd9a565,
    door: RED,
    awning: [INDIGO, 0xfbf1dc] as const,
    posts: 1,
    planters: false,
    sign: Object.freeze({ ink: '#fbf1dc', ground: '#1f2d52' }),
    lettering: 'sans',
  }),
  art: SUSHI_ART,
  moving: Object.freeze([
    Object.freeze({
      name: 'paw',
      // Its right shoulder, which is on the left for whoever it waves at.
      at: [CAT[0] + 0.095, CAT[1] + 0.17, CAT[2]] as const,
      build: paw,
      turn: (seconds: number): Point => [
        // Forward and back, with a rest at the top.
        -0.15 - 0.5 * (0.5 - 0.5 * Math.cos(seconds * 4.4)) ** 1.6,
        Math.PI,
        0,
      ],
    }),
  ]),
  furnish: walls,
  // In pieces: the street door is one that people drive past.
  furnishMore: Object.freeze([
    kitchenWall,
    bar,
    fishCase,
    cutting,
    seats,
    byTheWindow,
    lanterns,
    aboveAndBelow,
  ]),
});
