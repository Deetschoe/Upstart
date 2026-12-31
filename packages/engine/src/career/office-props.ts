/**
 * The furniture that says what a company does: what stands along the back wall, straight ahead of
 * whoever comes out of the elevator, and next to the sofas.
 *
 * Every thing is built with its back at z 0, its front towards +z and its middle at x 0. It is one
 * more part of the one mesh of the room, so what counts is only how many triangles it has.
 */

import type { RoomKit } from '../places/room-kit.js';
import type { PlaceBuilder } from '../places/place-builder.js';
import { createPen, hangArt, type ArtColours, type ArtName } from './office-art.js';

export interface PropHow extends ArtColours {
  readonly kit: RoomKit;
  readonly trim: number;
  readonly top: number;
  /** What this company has on its screens, the first one biggest. */
  readonly screens: readonly ArtName[];
}

/** Where somebody is at a thing: on it, or in front of it. In its own metres. */
export interface PropPost {
  readonly x: number;
  readonly z: number;
  /** At the thing itself, or at the room. */
  readonly looks: 'at' | 'away';
  readonly seated?: boolean;
}

export interface Prop {
  readonly w: number;
  readonly d: number;
  /** Lower than a hip is no wall for a camera. */
  readonly tallM?: number;
  /** When it is not one solid lump: x0, z0, x1, z1 and how high. */
  readonly solids?: readonly (readonly [number, number, number, number, number])[];
  readonly posts?: readonly PropPost[];
  readonly build: (b: PlaceBuilder, how: PropHow) => void;
}

const DARK = 0x2c2a2b;
const STEEL = 0xaeb6bb;
const PALE = 0xf1efe8;
const OAK = 0xc99a64;
const BOARD = 0xc79a63;
const GREEN = 0x4f9a5c;
const LIT = 0xffe3a0;
const BITS: readonly number[] = [0xe8b04a, 0x6f9fb8, 0xb8604f, 0x7a9a62, 0x8d7bb0, 0xe9e2d0];

const pick = (list: readonly number[], random: () => number): number =>
  list[Math.floor(random() * list.length)] ?? PALE;
/** The company's own two colours, and now and then something somebody brought from home. */
const mixed = ({ accent, second, random }: ArtColours): number => {
  const roll = random();
  return roll < 0.4 ? accent : roll < 0.65 ? second : pick(BITS, random);
};

/** A disc standing up, seen from the front, and a ring of the same. */
function disc(b: PlaceBuilder, x: number, y: number, z: number, r: number, hex: number): void {
  const rim = (i: number): readonly [number, number, number] => [
    x + Math.cos((i / 14) * Math.PI * 2) * r,
    y + Math.sin((i / 14) * Math.PI * 2) * r,
    z,
  ];
  for (let i = 1; i < 13; i += 1) b.triangle(rim(0), rim(i), rim(i + 1), { hex });
}
export function ring(
  b: PlaceBuilder,
  at: readonly [number, number, number],
  r: number,
  wide: number,
  paint: { readonly hex: number; readonly glow?: number },
): void {
  const [x, y, z] = at;
  const sides = 16;
  for (let i = 0; i < sides; i += 1) {
    const [a, c] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
    const on = (turn: number, out: number): readonly [number, number, number] => [
      x + Math.cos(turn) * out,
      y + Math.sin(turn) * out,
      z,
    ];
    b.quad(on(a, r - wide), on(a, r), on(c, r), on(c, r - wide), paint);
    b.quad(on(a, r), on(a, r - wide), on(c, r - wide), on(c, r), paint);
  }
}
/** A flat bar between two points of one upright plane, with both its sides. */
function bar(
  b: PlaceBuilder,
  from: readonly [number, number],
  to: readonly [number, number],
  z: number,
  thick: number,
  hex: number,
): void {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const long = Math.hypot(dx, dy) || 1;
  const [nx, ny] = [((-dy / long) * thick) / 2, ((dx / long) * thick) / 2];
  const corner = (p: readonly [number, number], way: 1 | -1): readonly [number, number, number] => [
    p[0] + nx * way,
    p[1] + ny * way,
    z,
  ];
  b.quad(corner(from, -1), corner(to, -1), corner(to, 1), corner(from, 1), { hex });
  b.quad(corner(to, -1), corner(from, -1), corner(from, 1), corner(to, 1), { hex });
}

export function bicycle(b: PlaceBuilder, y: number, z: number, hex: number): void {
  const r = 0.33;
  for (const x of [-0.52, 0.52]) {
    ring(b, [x, y + r, z], r, 0.035, { hex: DARK });
    for (const turn of [0, 1.05, 2.09]) {
      const [c, s] = [Math.cos(turn) * r, Math.sin(turn) * r];
      bar(b, [x - c, y + r - s], [x + c, y + r + s], z, 0.008, STEEL);
    }
  }
  const [seat, pedals, head] = [
    [-0.16, y + 0.86],
    [-0.06, y + 0.3],
    [0.36, y + 0.84],
  ] as const;
  bar(b, [-0.52, y + r], pedals, z + 0.01, 0.035, hex);
  bar(b, [-0.52, y + r], [-0.14, y + 0.78], z + 0.01, 0.03, hex);
  bar(b, pedals, seat, z + 0.01, 0.04, hex);
  bar(b, pedals, [0.38, y + 0.7], z + 0.01, 0.045, hex);
  bar(b, [-0.13, y + 0.76], head, z + 0.01, 0.04, hex);
  bar(b, [0.52, y + r], head, z + 0.01, 0.04, hex);
  b.box(-0.18, y + 0.86, z, 0.24, 0.05, 0.12, { hex: DARK });
  b.box(0.4, y + 0.88, z + 0.02, 0.12, 0.04, 0.42, { hex: DARK });
}

/** Boards on two ends. `fill` puts something on each: x of its middle, y it stands on. */
function shelving(
  b: PlaceBuilder,
  how: { readonly w: number; readonly d: number; readonly h: number; readonly rows: number },
  hex: number,
  fill: (row: number, y: number) => void,
): void {
  const { w, d, h, rows } = how;
  for (const side of [-1, 1]) b.box(side * (w / 2 - 0.025), 0, d / 2, 0.05, h, d, { hex });
  for (let row = 0; row < rows; row += 1) {
    const y = 0.1 + (row * (h - 0.1)) / rows;
    b.box(0, y, d / 2, w - 0.1, 0.035, d, { hex });
    fill(row, y + 0.035);
  }
  b.box(0, h, d / 2, w, 0.035, d, { hex });
}

function mannequin(b: PlaceBuilder, x: number, hex: number, skirt: number | null): void {
  b.tin(x, 0, 0.36, 0.2, 0.18, 0.03, { hex: DARK }, { sides: 10 });
  b.box(x, 0.03, 0.36, 0.035, 0.85, 0.035, { hex: STEEL });
  if (skirt === null) b.tin(x, 0.86, 0.36, 0.15, 0.14, 0.16, { hex }, { sides: 10 });
  else b.tin(x, 0.45, 0.36, 0.3, 0.13, 0.55, { hex: skirt }, { sides: 12 });
  b.tin(x, 1, 0.36, 0.14, 0.2, 0.36, { hex }, { sides: 10 });
  b.tin(x, 1.36, 0.36, 0.2, 0.05, 0.08, { hex }, { sides: 10 });
  b.tin(x, 1.44, 0.36, 0.045, 0.045, 0.1, { hex: OAK }, { sides: 7 });
}

function arcadeCabinet(b: PlaceBuilder, x: number, hex: number, how: PropHow): void {
  b.at(x, 0, 0.36, 0, () => {
    b.box(0, 0, 0, 0.7, 0.9, 0.7, { hex });
    b.box(0, 0.9, -0.12, 0.7, 0.95, 0.46, { hex: DARK });
    b.box(0, 1.85, -0.06, 0.74, 0.24, 0.58, { hex }, { hex: LIT, glow: 1.15 });
    b.box(0, 0.9, 0.2, 0.66, 0.07, 0.34, { hex: DARK });
    for (const [px, tone] of [
      [-0.2, how.second],
      [0.08, 0xe2584e],
      [0.2, 0xf0b83c],
    ] as const) {
      b.box(px, 0.97, 0.22, 0.05, px < 0 ? 0.12 : 0.03, 0.05, { hex: tone, glow: 1 });
    }
    b.at(0, 1.08, 0.115, 0, () => {
      hangArt(b, 'game', { x: 0, y: 0, w: 0.56, h: 0.62 }, how, { frame: DARK, glow: 1.15 });
    });
    for (const side of [-1, 1]) {
      b.panel(side * 0.33, 0.05, 0.352, 0.03, 0.8, { hex: how.second, glow: 1.2 });
    }
  });
}

/** Four seats wide enough for three. */
export function sofa(b: PlaceBuilder, w: number, hex: number, cushion: number): void {
  b.box(0, 0.08, 0.45, w, 0.34, 0.8, { hex });
  b.box(0, 0.42, 0.14, w, 0.44, 0.2, { hex });
  for (const side of [-1, 1]) {
    b.box(side * (w / 2 - 0.08), 0.42, 0.48, 0.16, 0.18, 0.72, { hex });
    b.box(side * (w / 2 - 0.34), 0.44, 0.34, 0.34, 0.3, 0.12, { hex: cushion });
  }
}

/** The picture of the {@link PROPS.arena}, and how far off the wall it is. */
export const ARENA_SCREEN = Object.freeze({ w: 3.2, h: 1.8, y: 0.98, z: 0.115 });

export const PROPS = Object.freeze({
  /** One screen as wide as a car, with what everybody here looks at anyway. */
  screen: {
    w: 3,
    d: 0.42,
    build(b, how): void {
      b.box(0, 0, 0.2, 2.6, 0.45, 0.4, { hex: how.trim });
      b.box(-0.7, 0.45, 0.2, 0.5, 0.1, 0.2, { hex: DARK });
      b.box(0.8, 0.45, 0.2, 0.24, 0.3, 0.2, { hex: how.accent });
      const at = { x: 0, y: 0.95, w: 2.8, h: 1.5 };
      hangArt(b, how.screens[0] ?? 'chart', at, how, { frame: DARK, glow: 1.05 });
    },
  },
  /** Nine cameras. One of them looks at the other eight. */
  watch: {
    w: 3,
    d: 0.75,
    build(b, how): void {
      b.box(0, 0.72, 0.4, 2.9, 0.05, 0.66, { hex: how.top });
      for (const side of [-1, 1]) b.box(side * 1.35, 0, 0.4, 0.06, 0.72, 0.6, { hex: how.trim });
      for (let i = 0; i < 6; i += 1) {
        const at = { x: ((i % 3) - 1) * 0.96, y: i < 3 ? 1.68 : 0.98, w: 0.86, h: 0.56 };
        const art = how.screens[i % how.screens.length] ?? 'shield';
        hangArt(b, art, at, how, { frame: DARK, glow: 1 });
      }
      b.box(0.2, 0.77, 0.45, 0.5, 0.03, 0.18, { hex: DARK });
    },
  },
  arcade: {
    w: 1.7,
    d: 0.8,
    build(b, how): void {
      arcadeCabinet(b, -0.42, how.accent, how);
      arcadeCabinet(b, 0.42, how.second, how);
    },
  },
  sofa: {
    w: 2.2,
    d: 0.9,
    tallM: 0.5,
    build(b, { accent, second }): void {
      sofa(b, 2.1, accent, second);
    },
  },
  easels: {
    w: 2.8,
    d: 0.8,
    build(b, how): void {
      for (const [i, x] of [-0.85, 0.15].entries()) {
        for (const side of [-1, 1]) {
          bar(b, [x + side * 0.34, 0], [x + side * 0.06, 1.95], 0.42, 0.045, OAK);
        }
        b.box(x, 0.72, 0.45, 0.9, 0.04, 0.09, { hex: OAK });
        b.at(x, 0, 0.42, 0, () => {
          const at = { x: 0, y: 0.78, w: 0.84, h: 0.8 };
          hangArt(b, i === 0 ? 'picture' : 'gears', at, how, { frame: PALE });
        });
      }
      b.box(1.05, 0, 0.4, 0.6, 0.62, 0.5, { hex: how.top });
      for (let i = 0; i < 6; i += 1) {
        const [x, z] = [0.86 + (i % 3) * 0.18, 0.28 + Math.floor(i / 3) * 0.22];
        b.tin(x, 0.62, z, 0.05, 0.05, 0.11, { hex: PALE }, { sides: 7, top: { hex: mixed(how) } });
      }
    },
  },
  /** A sheet of paper with nothing on it, which took a morning to light. */
  backdrop: {
    w: 3.1,
    d: 1,
    build(b, how): void {
      const { accent } = how;
      b.box(0, 2.35, 0.14, 2.3, 0.1, 0.1, { hex: PALE });
      b.panel(0, 0.25, 0.12, 2, 2.1, { hex: accent });
      b.quad([-1, 0.03, 0.42], [1, 0.03, 0.42], [1, 0.25, 0.12], [-1, 0.25, 0.12], { hex: accent });
      b.quad([-1, 0.012, 1], [1, 0.012, 1], [1, 0.03, 0.42], [-1, 0.03, 0.42], { hex: accent });
      b.tin(0, 0, 0.55, 0.2, 0.17, 0.45, { hex: OAK }, { sides: 10 });
      for (const side of [-1, 1]) {
        b.box(side * 1.35, 0, 0.5, 0.04, 1.75, 0.04, { hex: DARK });
        b.at(side * 1.32, 1.6, 0.5, -side * 0.7, () => {
          b.box(0, 0, 0, 0.55, 0.65, 0.16, { hex: DARK }, { hex: 0xfff4dc, glow: 1.3 });
        });
      }
    },
  },
  /** A curtain, a lamp and a microphone: enough for a show. */
  stage: {
    w: 3,
    d: 1,
    tallM: 0.5,
    build(b, how): void {
      b.box(0, 0, 0.5, 3, 0.22, 1, { hex: OAK });
      for (let i = 0; i < 12; i += 1) {
        const hex = i % 2 === 0 ? how.accent : how.second;
        b.box((i - 5.5) * 0.25, 0.22, i % 2 === 0 ? 0.08 : 0.12, 0.25, 2.2, 0.12, { hex });
      }
      b.tin(0, 0.22, 0.66, 0.16, 0.14, 0.03, { hex: DARK }, { sides: 9 });
      b.box(0, 0.25, 0.66, 0.025, 1.2, 0.025, { hex: STEEL });
      b.tin(0, 1.45, 0.66, 0.035, 0.055, 0.13, { hex: DARK }, { sides: 8 });
      b.tin(0.75, 0.22, 0.55, 0.17, 0.17, 0.5, { hex: PALE }, { sides: 10 });
      for (const x of [-1.2, -0.4, 0.4, 1.2]) {
        b.box(x, 0.22, 0.94, 0.14, 0.09, 0.08, { hex: LIT, glow: 1.3 });
      }
    },
  },
  racks: {
    w: 2.4,
    d: 0.85,
    build(b, how): void {
      for (let i = 0; i < 3; i += 1) {
        const x = (i - 1) * 0.78;
        b.box(x, 0, 0.42, 0.72, 2.15, 0.8, { hex: 0x23262d });
        b.panel(x, 0.08, 0.825, 0.62, 1.98, { hex: 0x15181d });
        for (let row = 0; row < 9; row += 1) {
          const y = 0.18 + row * 0.21;
          b.panel(x, y, 0.828, 0.58, 0.13, { hex: 0x333943 });
          for (let led = 0; led < 4; led += 1) {
            const roll = how.random();
            const hex = roll > 0.93 ? 0xe2584e : roll > 0.45 ? how.accent : how.second;
            b.panel(x - 0.22 + led * 0.08, y + 0.05, 0.831, 0.04, 0.035, { hex, glow: 1.25 });
          }
        }
      }
      b.box(0, 2.25, 0.5, 2.3, 0.1, 0.3, { hex: how.second });
    },
  },
  /** It is warm, it is thinking, and it is not to be leaned on. */
  core: {
    w: 2.2,
    d: 1,
    build(b, { accent, second }): void {
      b.tin(0, 0, 0.5, 0.48, 0.46, 0.28, { hex: DARK }, { sides: 14 });
      for (let i = 0; i < 8; i += 1) {
        const r = 0.2 + Math.sin(((i + 0.5) / 8) * Math.PI) * 0.17;
        const hex = i % 2 === 0 ? accent : second;
        b.tin(0, 0.36 + i * 0.2, 0.5, r, r, 0.12, { hex, glow: 1.15 }, { sides: 14 });
      }
      b.box(0, 0.28, 0.5, 0.12, 1.75, 0.12, { hex: DARK });
      b.tin(0, 2.02, 0.5, 0.3, 0.36, 0.14, { hex: DARK }, { sides: 14 });
      for (const side of [-1, 1]) {
        b.box(side * 0.85, 0, 0.5, 0.36, 1.1, 0.5, { hex: 0x3a3f49 });
        b.box(side * 0.6, 0.12, 0.5, 0.5, 0.05, 0.08, { hex: DARK });
        for (const y of [0.4, 0.6, 0.8]) {
          b.panel(side * 0.85, y, 0.752, 0.24, 0.05, { hex: accent, glow: 1.2 });
        }
      }
    },
  },
  /** Empty. It came with the building. */
  vault: {
    w: 2.6,
    d: 0.62,
    build(b, how): void {
      b.box(0, 0, 0.2, 2.6, 2.4, 0.4, { hex: how.trim });
      disc(b, 0, 1.18, 0.41, 1.02, 0x6f777d);
      disc(b, 0, 1.18, 0.43, 0.9, STEEL);
      ring(b, [0, 1.18, 0.45], 0.72, 0.06, { hex: how.accent });
      for (let i = 0; i < 8; i += 1) {
        const turn = (i / 8) * Math.PI * 2;
        const [x, y] = [Math.cos(turn), Math.sin(turn)];
        b.box(x * 0.8, 1.15 + y * 0.8, 0.45, 0.09, 0.09, 0.06, { hex: how.trim });
        if (i < 3)
          bar(b, [-x * 0.34, 1.18 - y * 0.34], [x * 0.34, 1.18 + y * 0.34], 0.56, 0.05, DARK);
      }
      b.box(0, 1.1, 0.5, 0.16, 0.16, 0.14, { hex: how.accent });
    },
  },
  lockers: {
    w: 2.2,
    d: 0.48,
    build(b, how): void {
      for (let i = 0; i < 4; i += 1) {
        const x = (i - 1.5) * 0.54;
        b.box(x, 0, 0.24, 0.52, 1.7, 0.46, { hex: how.random() > 0.5 ? how.accent : 0xcfcabd });
        b.box(x + 0.17, 0.9, 0.48, 0.03, 0.14, 0.03, { hex: DARK });
        for (const y of [1.44, 1.5]) b.panel(x, y, 0.473, 0.24, 0.02, { hex: DARK });
      }
    },
  },
  whiteboard: {
    w: 2.3,
    d: 0.5,
    build(b, how): void {
      for (const side of [-1, 1]) {
        b.box(side * 1.05, 0.04, 0.25, 0.05, 1.95, 0.05, { hex: how.trim });
        b.box(side * 1.05, 0, 0.25, 0.06, 0.05, 0.5, { hex: how.trim });
      }
      b.at(0, 0, 0.26, 0, () => {
        const art = how.screens[1] ?? 'cards';
        hangArt(b, 'cards', { x: -0.5, y: 0.78, w: 1.05, h: 1.1 }, how, { frame: PALE });
        hangArt(b, art, { x: 0.55, y: 0.78, w: 0.95, h: 1.1 }, how, { frame: PALE });
      });
    },
  },
  beanbags: {
    w: 2.2,
    d: 0.84,
    tallM: 0.46,
    build(b, how): void {
      for (const [i, x] of [-0.74, 0, 0.74].entries()) {
        const hex = i === 1 ? how.accent : i === 0 ? how.second : pick(BITS, how.random);
        b.tin(x, 0, 0.44, 0.36, 0.3, 0.26, { hex }, { sides: 9, top: null });
        b.tin(x, 0.26, 0.42, 0.3, 0.12, 0.2, { hex }, { sides: 9 });
      }
    },
  },
  shelves: {
    w: 2.3,
    d: 0.45,
    build(b, how): void {
      shelving(b, { w: 2.3, d: 0.42, h: 1.95, rows: 4 }, how.trim, (_, y) => {
        for (let i = 0; i < 5; i += 1) {
          if (how.random() < 0.18) continue;
          const tall = 0.2 + how.random() * 0.18;
          b.box(-0.86 + i * 0.43, y, 0.22, 0.34, tall, 0.32, { hex: mixed(how) });
        }
      });
    },
  },
  /** An arm on a post, stopped halfway through a wave. */
  robot: {
    w: 1.6,
    d: 0.85,
    build(b, how): void {
      const lean = 0.25 + how.random() * 0.4;
      b.tin(-0.2, 0, 0.42, 0.3, 0.26, 0.5, { hex: how.trim }, { sides: 10 });
      b.tin(-0.2, 0.5, 0.42, 0.12, 0.1, 0.6, { hex: how.accent }, { sides: 8 });
      b.box(0.02, 1.02, 0.42, 0.6, 0.14, 0.14, { hex: how.accent });
      b.box(0.3, 1.08, 0.42, 0.12, 0.3 + lean, 0.12, { hex: 0xe8ecee });
      b.box(0.3, 1.38 + lean, 0.5, 0.2, 0.05, 0.2, { hex: DARK });
      for (const side of [-1, 1]) {
        b.box(0.3 + side * 0.08, 1.43 + lean, 0.52, 0.03, 0.14, 0.06, { hex: DARK });
      }
      for (const [x, y] of [
        [-0.55, 0],
        [-0.3, 0.012],
        [0.5, 0],
      ] as const) {
        b.box(x, y, 0.72, 0.24, 0.012, 0.18, { hex: 0xf0b83c });
      }
    },
  },
  workbench: {
    w: 2.8,
    d: 0.8,
    build(b, how): void {
      b.box(0, 0.86, 0.4, 2.8, 0.06, 0.78, { hex: OAK });
      for (const x of [-1.3, 0, 1.3]) b.box(x, 0, 0.4, 0.08, 0.86, 0.7, { hex: how.trim });
      b.box(0, 1.2, 0.03, 2.7, 1, 0.06, { hex: how.second });
      for (let i = 0; i < 9; i += 1) {
        const x = -1.15 + i * 0.29;
        const long = 0.2 + how.random() * 0.34;
        b.box(x, 2 - long, 0.08, 0.05, long, 0.04, { hex: i % 3 === 0 ? how.accent : STEEL });
        b.box(x, 1.98, 0.08, 0.12, 0.07, 0.05, { hex: i % 2 === 0 ? DARK : 0xe2584e });
      }
      for (const x of [-0.8, 0.75]) {
        // A machine that has been printing the same bracket since Tuesday.
        for (const side of [-1, 1])
          b.box(x + side * 0.24, 0.92, 0.4, 0.04, 0.56, 0.4, { hex: DARK });
        b.box(x, 1.44, 0.4, 0.52, 0.06, 0.42, { hex: DARK });
        b.box(x, 0.92, 0.4, 0.44, 0.03, 0.36, { hex: STEEL });
        b.box(x, 0.95, 0.4, 0.16, 0.14, 0.14, { hex: how.accent });
        b.box(x, 1.16, 0.4, 0.09, 0.14, 0.09, { hex: LIT, glow: 1.1 });
      }
    },
  },
  treadmill: {
    w: 2,
    d: 0.9,
    tallM: 0.9,
    build(b, how): void {
      b.box(0, 0.06, 0.46, 1.8, 0.14, 0.74, { hex: DARK });
      b.box(-0.08, 0.2, 0.46, 1.5, 0.012, 0.5, { hex: 0x4a4e57 });
      for (const z of [0.16, 0.76]) {
        b.box(-0.08, 0.2, z, 1.6, 0.03, 0.07, { hex: how.accent });
        b.box(0.82, 0.2, z, 0.07, 1.05, 0.07, { hex: STEEL });
        b.box(0.6, 0.98, z, 0.5, 0.05, 0.05, { hex: STEEL });
      }
      b.box(0.86, 1.2, 0.46, 0.08, 0.36, 0.66, { hex: DARK });
      b.at(0.815, 1.24, 0.46, -Math.PI / 2, () => {
        b.panel(0, 0, 0, 0.5, 0.26, { hex: how.second, glow: 1.1 });
        b.panel(0, 0.1, 0.002, 0.36, 0.05, { hex: PALE, glow: 1.1 });
      });
    },
  },
  bikes: {
    w: 2.6,
    d: 0.7,
    tallM: 1,
    build(b, how): void {
      b.box(0, 0, 0.35, 2.5, 0.05, 0.6, { hex: how.trim });
      b.at(-0.35, 0, 0, 0, () => {
        bicycle(b, 0.05, 0.24, how.accent);
      });
      b.at(0.4, 0, 0, 0, () => {
        bicycle(b, 0.05, 0.5, how.second);
      });
      b.box(0, 1.55, 0.03, 2.4, 0.08, 0.06, { hex: how.trim });
      for (let i = 0; i < 5; i += 1) {
        // Helmets, on pegs.
        const hex = i % 2 === 0 ? how.accent : PALE;
        b.tin(-1 + i * 0.5, 1.6, 0.17, 0.13, 0.05, 0.12, { hex }, { sides: 8 });
      }
    },
  },
  weights: {
    w: 2.2,
    d: 0.6,
    tallM: 1,
    build(b, how): void {
      for (const side of [-1, 1]) b.box(side * 1, 0, 0.3, 0.07, 1, 0.5, { hex: DARK });
      for (const y of [0.3, 0.64, 0.98]) {
        b.box(0, y, 0.3, 2, 0.05, 0.42, { hex: DARK });
        for (let i = 0; i < 5; i += 1) {
          const [x, size] = [-0.76 + i * 0.38, 0.12 + i * 0.012];
          for (const z of [0.16, 0.44]) {
            b.box(x, y + 0.05, z, size, size, 0.1, { hex: i % 2 === 0 ? how.accent : 0x3d4149 });
          }
          b.box(x, y + 0.09, 0.3, 0.035, 0.035, 0.2, { hex: STEEL });
        }
      }
    },
  },
  /** One in fifty. The real one does not fit in the elevator. */
  rocket: {
    w: 1.7,
    d: 0.95,
    build(b, how): void {
      b.box(0, 0, 0.48, 1.3, 0.26, 0.9, { hex: how.trim });
      b.tin(0, 0.44, 0.48, 0.2, 0.2, 1.25, { hex: PALE }, { sides: 12, top: null });
      b.tin(0, 1.69, 0.48, 0.2, 0.02, 0.5, { hex: how.accent }, { sides: 12, top: null });
      b.tin(0, 0.3, 0.48, 0.17, 0.11, 0.16, { hex: DARK }, { sides: 10 });
      b.tin(0, 1.2, 0.48, 0.205, 0.205, 0.12, { hex: how.second }, { sides: 12, top: null });
      for (const turn of [0, 1.571, 3.142, 4.712]) {
        b.at(0, 0, 0.48, turn + 0.4, () => {
          b.box(0.27, 0.3, 0, 0.16, 0.44, 0.03, { hex: how.accent });
        });
      }
      b.box(0.55, 0.26, 0.48, 0.12, 1.55, 0.12, { hex: 0xb8503f });
      for (const y of [0.8, 1.3]) b.box(0.38, y, 0.48, 0.3, 0.05, 0.06, { hex: 0xb8503f });
    },
  },
  /** The whole quarter, before anybody asked the neighbours. */
  cityModel: {
    w: 2.6,
    d: 1,
    tallM: 1,
    build(b, how): void {
      b.box(0, 0.78, 0.5, 2.5, 0.08, 0.98, { hex: OAK });
      for (const x of [-1.05, 1.05]) b.box(x, 0, 0.5, 0.08, 0.78, 0.8, { hex: how.trim });
      b.box(0, 0.86, 0.5, 2.4, 0.012, 0.9, { hex: 0xb9c6a8 });
      for (let i = 0; i < 24; i += 1) {
        const [x, z] = [-1.08 + (i % 8) * 0.31, 0.22 + Math.floor(i / 8) * 0.28];
        if (i === 12) {
          b.box(x, 0.87, z, 0.2, 0.72, 0.18, { hex: how.accent });
          continue;
        }
        if (how.random() < 0.15) {
          b.tin(x, 0.87, z, 0.07, 0.01, 0.16, { hex: GREEN }, { sides: 6, top: null });
          continue;
        }
        b.box(x, 0.87, z, 0.22, 0.08 + how.random() * 0.34, 0.18, { hex: PALE });
      }
    },
  },
  /** A wall as it is before it is a wall. */
  timber: {
    w: 2.8,
    d: 0.6,
    build(b, how): void {
      for (const y of [0, 2.3]) b.box(0, y, 0.14, 2.7, 0.09, 0.14, { hex: BOARD });
      for (const x of [-1.3, -0.65, 0, 0.65, 1.3]) {
        b.box(x, 0.09, 0.14, 0.08, 2.21, 0.13, { hex: BOARD });
      }
      b.box(-0.98, 0.09, 0.1, 0.56, 1.5, 0.05, { hex: how.second });
      b.box(0.33, 1.2, 0.14, 0.58, 0.09, 0.12, { hex: BOARD });
      // A ladder, and two hats on a nail.
      for (const x of [0.75, 1.15]) bar(b, [x, 0], [x, 2.1], 0.4, 0.05, how.accent);
      for (let i = 0; i < 6; i += 1)
        b.box(0.95, 0.25 + i * 0.32, 0.4, 0.4, 0.035, 0.05, { hex: how.accent });
      for (const x of [-0.35, 0.3]) {
        b.tin(x, 1.3, 0.3, 0.17, 0.15, 0.03, { hex: 0xf0b83c }, { sides: 9 });
        b.tin(x, 1.33, 0.3, 0.13, 0.07, 0.1, { hex: 0xf0b83c }, { sides: 9 });
      }
    },
  },
  parcels: {
    w: 2.4,
    d: 0.62,
    build(b, how): void {
      shelving(b, { w: 2.4, d: 0.6, h: 2.2, rows: 4 }, how.trim, (_, y) => {
        let x = -1.08;
        while (x < 0.8) {
          const [w, tall] = [0.24 + how.random() * 0.22, 0.18 + how.random() * 0.24];
          b.box(x + w / 2, y, 0.32, w, tall, 0.44, { hex: how.random() > 0.8 ? PALE : BOARD });
          b.panel(x + w / 2, y + tall * 0.42, 0.542, w, 0.05, { hex: how.accent });
          x += w + 0.05;
        }
      });
    },
  },
  /** How it got up here is a story the facilities manager tells every new person. */
  container: {
    w: 3.2,
    d: 1.05,
    build(b, how): void {
      b.box(0, 0, 0.5, 3.1, 2.3, 1, { hex: how.accent });
      for (let i = 0; i < 9; i += 1) {
        b.box(-1.4 + i * 0.35, 0.12, 1, 0.16, 2.06, 0.07, { hex: how.accent });
      }
      for (const y of [0, 2.2]) b.box(0, y, 1.01, 3.14, 0.12, 0.08, { hex: how.trim });
      for (const x of [-0.5, -0.2, 0.25, 0.55]) b.box(x, 0.14, 1.05, 0.04, 2, 0.05, { hex: STEEL });
      b.panel(1.1, 1.6, 1.042, 0.6, 0.26, { hex: PALE });
      b.panel(-1.1, 1.2, 1.042, 0.5, 0.5, { hex: how.second });
    },
  },
  cargo: {
    w: 2.2,
    d: 1,
    tallM: 1,
    build(b, how): void {
      b.box(-0.45, 0, 0.5, 1.1, 0.12, 0.9, { hex: BOARD });
      for (let i = 0; i < 7; i += 1) {
        const [x, y] = [-0.8 + (i % 3) * 0.35, 0.12 + Math.floor(i / 3) * 0.36];
        b.box(x, y, 0.5, 0.33, 0.35, 0.7, { hex: i % 3 === 1 ? how.second : BOARD });
        b.panel(x, y + 0.14, 0.853, 0.33, 0.06, { hex: how.accent });
      }
      // The hand truck nobody has brought back.
      for (const x of [0.55, 0.85]) bar(b, [x, 0.1], [x, 1.3], 0.5, 0.05, how.accent);
      for (const y of [0.4, 0.8, 1.27]) b.box(0.7, y, 0.5, 0.3, 0.04, 0.04, { hex: how.accent });
      b.box(0.7, 0.03, 0.64, 0.36, 0.03, 0.3, { hex: STEEL });
      for (const x of [0.5, 0.9]) b.box(x, 0, 0.44, 0.05, 0.2, 0.2, { hex: DARK });
    },
  },
  suitcases: {
    w: 1.8,
    d: 0.7,
    tallM: 1,
    build(b, how): void {
      const hues = [how.accent, 0x8a5a3c, how.second, 0x4a6a7a, how.accent];
      for (const [i, [x, y, w, h]] of (
        [
          [-0.35, 0, 0.95, 0.3],
          [-0.3, 0.31, 0.8, 0.26],
          [-0.38, 0.58, 0.62, 0.22],
          [0.5, 0, 0.5, 0.74],
          [-0.35, 0.81, 0.4, 0.17],
        ] as const
      ).entries()) {
        b.box(x, y, 0.36, w, h, 0.5, { hex: hues[i] ?? PALE });
        for (const at of [-0.28, 0.28]) {
          b.box(x + at * w, y, 0.36, 0.05, h + 0.006, 0.52, { hex: 0x5a3f2a });
        }
      }
      b.box(0.5, 0.74, 0.36, 0.22, 0.34, 0.04, { hex: DARK });
    },
  },
  /** Everything is on time, because nothing on it goes anywhere. */
  departures: {
    w: 3.1,
    d: 0.45,
    build(b, how): void {
      b.box(0, 1, 0.1, 3, 1.45, 0.2, { hex: 0x1b1e24 });
      for (let row = 0; row < 6; row += 1) {
        const y = 2.18 - row * 0.21;
        let x = -1.36;
        for (let letter = 0; letter < 15; letter += 1) {
          x += letter === 4 || letter === 11 ? 0.24 : 0.16;
          if (letter > 4 && letter < 11 && how.random() < 0.18) continue;
          const hex = letter > 10 ? how.accent : letter < 4 ? 0xf0b83c : PALE;
          b.panel(x, y, 0.204, 0.13, 0.15, { hex: 0x2c313a });
          b.panel(x, y + 0.045, 0.207, 0.075, 0.06, { hex, glow: 0.95 });
        }
      }
      b.box(0, 0.38, 0.22, 2.6, 0.08, 0.4, { hex: how.second });
      for (const x of [-1.1, 1.1]) b.box(x, 0, 0.22, 0.07, 0.38, 0.34, { hex: how.trim });
    },
  },
  bed: {
    w: 2.3,
    d: 2.1,
    tallM: 0.7,
    build(b, how): void {
      b.box(0, 0, 0.06, 1.9, 1.25, 0.12, { hex: OAK });
      b.box(0, 0.12, 1.1, 1.75, 0.22, 1.95, { hex: OAK });
      b.box(0, 0.34, 1.1, 1.7, 0.2, 1.9, { hex: PALE });
      b.box(0, 0.36, 1.45, 1.78, 0.2, 1.25, { hex: how.accent });
      b.box(0, 0.565, 1.82, 1.8, 0.03, 0.42, { hex: how.second });
      for (const x of [-0.42, 0.42]) b.box(x, 0.54, 0.38, 0.62, 0.16, 0.36, { hex: 0xfdfbf5 });
      for (const x of [-1.08, 1.08]) {
        b.box(x, 0, 0.28, 0.32, 0.5, 0.36, { hex: OAK });
        b.tin(x, 0.5, 0.28, 0.05, 0.03, 0.2, { hex: PALE }, { sides: 7 });
        b.tin(x, 0.7, 0.28, 0.13, 0.08, 0.17, { hex: LIT, glow: 1.2 }, { sides: 9 });
      }
    },
  },
  kitchen: {
    w: 3.1,
    d: 0.72,
    build(b, how): void {
      b.box(0, 0, 0.34, 3.1, 0.86, 0.64, { hex: how.accent });
      b.box(0, 0.86, 0.36, 3.14, 0.05, 0.7, { hex: how.top });
      for (let i = 0; i < 5; i += 1) {
        b.box(-1.24 + i * 0.62, 0.66, 0.68, 0.3, 0.03, 0.03, { hex: STEEL });
        b.panel(-0.93 + i * 0.62, 0.06, 0.663, 0.012, 0.76, { hex: DARK });
      }
      for (let i = 0; i < 24; i += 1) {
        const hex = (i + Math.floor(i / 12)) % 2 === 0 ? PALE : how.second;
        b.panel(-1.42 + (i % 12) * 0.258, 0.93 + Math.floor(i / 12) * 0.26, 0.012, 0.25, 0.25, {
          hex,
        });
      }
      b.box(-0.8, 0.91, 0.36, 0.66, 0.02, 0.5, { hex: DARK });
      b.tin(-0.95, 0.93, 0.4, 0.13, 0.14, 0.17, { hex: 0xb8503f }, { sides: 10 });
      b.tin(-0.65, 0.93, 0.36, 0.15, 0.16, 0.06, { hex: DARK }, { sides: 10 });
      b.box(-0.8, 1.62, 0.26, 0.8, 0.16, 0.5, { hex: STEEL });
      b.box(-0.8, 1.78, 0.16, 0.34, 0.75, 0.3, { hex: STEEL });
      b.box(0.72, 1.62, 0.17, 1.5, 0.05, 0.32, { hex: OAK });
      for (let i = 0; i < 7; i += 1) {
        const x = 0.1 + i * 0.2;
        b.tin(
          x,
          1.67,
          0.17,
          0.05,
          0.06,
          0.1 + how.random() * 0.16,
          { hex: mixed(how) },
          { sides: 7 },
        );
      }
      b.box(0.5, 0.91, 0.36, 0.44, 0.02, 0.3, { hex: 0xa9713f });
      b.tin(1.05, 0.91, 0.4, 0.09, 0.16, 0.1, { hex: PALE }, { sides: 9 });
      for (const [x, hex] of [
        [1, 0xe2584e],
        [1.1, 0xf0b83c],
        [1.05, GREEN],
      ] as const) {
        b.box(x, 0.99, 0.4, 0.09, 0.09, 0.09, { hex });
      }
    },
  },
  fridge: {
    w: 1.9,
    d: 0.72,
    build(b, how): void {
      for (const x of [-0.47, 0.47]) {
        b.box(x, 0, 0.34, 0.9, 2.05, 0.68, { hex: how.trim });
        b.panel(x, 0.14, 0.684, 0.78, 1.66, { hex: 0xe9f4f6, glow: 1 });
        for (let row = 0; row < 4; row += 1) {
          b.panel(x, 0.16 + row * 0.41, 0.687, 0.78, 0.025, { hex: STEEL });
          for (let i = 0; i < 6; i += 1) {
            const tall = 0.18 + how.random() * 0.12;
            b.panel(x - 0.31 + i * 0.124, 0.185 + row * 0.41, 0.69, 0.085, tall, {
              hex: mixed(how),
              glow: 0.9,
            });
          }
        }
        b.box(x, 1.84, 0.69, 0.86, 0.17, 0.03, { hex: how.accent, glow: 1 });
        b.box(x - Math.sign(x) * 0.36, 0.8, 0.71, 0.03, 0.5, 0.04, { hex: STEEL });
      }
    },
  },
  crates: {
    w: 2.4,
    d: 0.85,
    tallM: 1,
    build(b, how): void {
      const fruit = [0xe2584e, 0xf0923c, GREEN, 0xf0c83c, 0x8a4f8f, 0x9fc45a];
      for (let i = 0; i < 6; i += 1) {
        const [x, low] = [((i % 3) - 1) * 0.8, i < 3];
        const [y, z] = low ? [0.24, 0.6] : [0.66, 0.26];
        b.box(x, y, z, 0.78, 0.2, 0.42, { hex: BOARD });
        b.box(x, 0, z, 0.7, y, 0.36, { hex: how.trim });
        const hex = fruit[i] ?? GREEN;
        for (let n = 0; n < 10; n += 1) {
          const [fx, fz] = [x - 0.3 + (n % 5) * 0.15, z - 0.09 + Math.floor(n / 5) * 0.18];
          b.tin(fx, y + 0.17, fz, 0.07, 0.035, 0.11, { hex }, { sides: 6 });
        }
      }
      b.box(0, 1.6, 0.05, 2.4, 0.4, 0.06, { hex: how.accent });
      for (let i = 0; i < 4; i += 1) b.panel(-0.9 + i * 0.6, 1.7, 0.082, 0.36, 0.2, { hex: PALE });
    },
  },
  /** Ready since ten past. */
  bags: {
    w: 2.4,
    d: 0.5,
    build(b, how): void {
      shelving(b, { w: 2.4, d: 0.48, h: 2.1, rows: 3 }, STEEL, (row, y) => {
        for (let i = 0; i < 6; i += 1) {
          if (how.random() < 0.15) continue;
          const x = -0.95 + i * 0.38;
          const tall = 0.32 + how.random() * 0.1;
          b.box(x, y, 0.25, 0.27, tall, 0.2, { hex: row === 1 ? how.accent : 0xc9a06c });
          b.panel(x, y + tall * 0.3, 0.352, 0.12, 0.12, { hex: row === 1 ? PALE : how.accent });
          b.box(x, y + tall, 0.25, 0.13, 0.05, 0.02, { hex: 0xa9824f });
        }
      });
    },
  },
  mannequins: {
    w: 2.6,
    d: 0.65,
    build(b, how): void {
      b.box(0, 0, 0.33, 2.6, 0.06, 0.62, { hex: OAK });
      b.at(0, 0.06, 0, 0, () => {
        mannequin(b, -0.85, how.accent, null);
        mannequin(b, 0, PALE, how.accent);
        mannequin(b, 0.85, how.second, null);
      });
    },
  },
  rail: {
    w: 2.2,
    d: 0.6,
    build(b, how): void {
      for (const x of [-1.02, 1.02]) {
        b.box(x, 0.06, 0.3, 0.04, 1.6, 0.04, { hex: STEEL });
        b.box(x, 0, 0.3, 0.05, 0.06, 0.55, { hex: DARK });
      }
      b.box(0, 1.64, 0.3, 2.08, 0.035, 0.035, { hex: STEEL });
      for (let i = 0; i < 15; i += 1) {
        const long = 0.6 + how.random() * 0.45;
        const x = -0.9 + i * 0.128;
        b.box(x, 1.58 - long, 0.3, 0.07, long, 0.4 + how.random() * 0.08, { hex: mixed(how) });
        b.box(x, 1.58, 0.3, 0.012, 0.07, 0.012, { hex: DARK });
      }
    },
  },
  /** Thirty shades of the same trousers. */
  denim: {
    w: 2.6,
    d: 0.5,
    build(b, how): void {
      const blues = [0x2f4a72, 0x3f6496, 0x5d86b4, 0x8fb0cf, 0x26344f];
      shelving(b, { w: 2.6, d: 0.48, h: 2.2, rows: 5 }, OAK, (row, y) => {
        for (let i = 0; i < 5; i += 1) {
          const x = -1 + i * 0.5;
          const pile = 3 + Math.floor(how.random() * 3);
          for (let n = 0; n < pile; n += 1) {
            const hex = blues[(row + n) % blues.length] ?? 0x3f6496;
            b.box(x, y + n * 0.055, 0.25, 0.4, 0.05, 0.38, { hex });
          }
          b.panel(x + 0.12, y + 0.02, 0.443, 0.07, 0.08, { hex: 0xa9713f });
        }
      });
    },
  },
  sewing: {
    w: 2.2,
    d: 0.8,
    tallM: 1,
    build(b, how): void {
      b.box(0, 0.76, 0.4, 2.2, 0.05, 0.76, { hex: OAK });
      for (const x of [-1, 1]) b.box(x, 0, 0.4, 0.06, 0.76, 0.66, { hex: how.trim });
      b.box(-0.55, 0.81, 0.4, 0.5, 0.07, 0.2, { hex: DARK });
      b.box(-0.36, 0.88, 0.4, 0.1, 0.2, 0.12, { hex: DARK });
      b.box(-0.56, 1.06, 0.4, 0.5, 0.1, 0.12, { hex: DARK });
      b.box(-0.77, 0.94, 0.4, 0.06, 0.12, 0.08, { hex: STEEL });
      b.box(0.1, 0.812, 0.46, 1, 0.012, 0.5, { hex: how.accent });
      for (let i = 0; i < 4; i += 1) {
        // Rolls of cloth, on end.
        const hex = i % 2 === 0 ? how.second : mixed(how);
        b.tin(
          0.62 + i * 0.13,
          0.81,
          0.2,
          0.055,
          0.055,
          0.6 + how.random() * 0.2,
          { hex },
          { sides: 8 },
        );
      }
    },
  },
  batteries: {
    w: 3,
    d: 0.6,
    build(b, how): void {
      for (let i = 0; i < 5; i += 1) {
        const x = (i - 2) * 0.58;
        b.box(x, 0.1, 0.28, 0.5, 2.05, 0.5, { hex: PALE });
        b.box(x, 0, 0.28, 0.44, 0.1, 0.44, { hex: DARK });
        const full = 3 + Math.floor(how.random() * 5);
        for (let n = 0; n < 7; n += 1) {
          const isFull = n < full;
          b.panel(x, 0.45 + n * 0.2, 0.533, 0.26, 0.15, {
            hex: isFull ? (n < 1 ? 0xe2584e : how.accent) : 0xc9cdc9,
            glow: isFull ? 1.15 : 0.7,
          });
        }
        b.box(x, 2.15, 0.28, 0.06, 0.5, 0.06, { hex: how.second });
      }
    },
  },
  solar: {
    w: 2.6,
    d: 1,
    tallM: 1,
    build(b, how): void {
      const [low, high] = [0.35, 1.45];
      const at = (x: number, t: number): readonly [number, number, number] => [
        x,
        low + (high - low) * t,
        0.95 - 0.75 * t,
      ];
      b.quad(at(-1.25, 0), at(1.25, 0), at(1.25, 1), at(-1.25, 1), { hex: 0xd6dbde });
      for (let i = 0; i < 18; i += 1) {
        const [x, t] = [-1.2 + (i % 6) * 0.405, 0.04 + Math.floor(i / 6) * 0.32];
        const lift = (p: readonly [number, number, number]): readonly [number, number, number] => [
          p[0],
          p[1] + 0.008,
          p[2] + 0.012,
        ];
        b.quad(
          lift(at(x, t)),
          lift(at(x + 0.375, t)),
          lift(at(x + 0.375, t + 0.28)),
          lift(at(x, t + 0.28)),
          { hex: i % 4 === 1 ? 0x3a5f96 : 0x27457a },
        );
      }
      for (const x of [-1.1, 1.1]) {
        b.box(x, 0, 0.25, 0.06, 1.35, 0.06, { hex: how.trim });
        b.box(x, 0, 0.88, 0.06, 0.4, 0.06, { hex: how.trim });
      }
    },
  },
  books: {
    w: 2.4,
    d: 0.42,
    build(b, how): void {
      shelving(b, { w: 2.4, d: 0.4, h: 2.35, rows: 6 }, 0x7b5234, (row, y) => {
        let x = -1.12;
        while (x < 1) {
          const wide = 0.045 + how.random() * 0.05;
          if (how.random() < 0.05) {
            x += 0.16;
            continue;
          }
          const hex = how.random() < 0.35 ? how.accent : pick(BITS, how.random);
          b.box(x + wide / 2, y, 0.2, wide - 0.006, 0.2 + how.random() * 0.1, 0.24, { hex });
          x += wide + (row % 3 === 0 ? 0.004 : 0);
        }
      });
    },
  },
  blackboard: {
    w: 3,
    d: 0.9,
    build(b, how): void {
      hangArt(b, 'lesson', { x: 0, y: 1, w: 2.8, h: 1.3 }, how, { frame: 0x9a6a42 });
      b.box(0, 0.95, 0.1, 2.6, 0.03, 0.12, { hex: 0x9a6a42 });
      for (const [i, x] of [-0.4, 0, 0.3].entries()) {
        b.box(x, 0.98, 0.1, 0.09, 0.025, 0.025, { hex: i === 1 ? how.accent : PALE });
      }
      b.box(-0.75, 0.62, 0.55, 0.9, 0.05, 0.5, { hex: OAK });
      for (const side of [-1, 1])
        b.box(-0.75 + side * 0.4, 0, 0.55, 0.04, 0.62, 0.44, { hex: how.trim });
      b.box(-0.8, 0.67, 0.55, 0.24, 0.05, 0.3, { hex: how.accent });
      b.box(-0.8, 0.72, 0.55, 0.2, 0.04, 0.27, { hex: how.second });
    },
  },
  files: {
    w: 2.2,
    d: 0.6,
    build(b, how): void {
      for (let i = 0; i < 4; i += 1) {
        const x = (i - 1.5) * 0.53;
        const hex = i === 2 ? how.accent : how.trim;
        b.box(x, 0, 0.3, 0.5, 1.36, 0.56, { hex });
        for (let n = 0; n < 4; n += 1) {
          b.panel(x, 0.06 + n * 0.325, 0.583, 0.45, 0.29, { hex: i === 2 ? how.second : 0x7d858c });
          b.box(x, 0.22 + n * 0.325, 0.6, 0.16, 0.03, 0.03, { hex: PALE });
        }
      }
      for (const x of [-0.8, 0.3]) {
        b.box(x, 1.36, 0.3, 0.34, 0.2 + how.random() * 0.2, 0.26, { hex: pick(BITS, how.random) });
      }
    },
  },
  /** For calls that begin with "so". */
  booth: {
    w: 1.3,
    d: 1,
    build(b, how): void {
      b.box(0, 0, 0.5, 1.24, 2.25, 0.96, { hex: how.accent });
      b.panel(0, 0.12, 0.985, 0.96, 1.96, { hex: how.trim });
      b.panel(0, 0.16, 0.988, 0.88, 1.88, { hex: LIT, glow: 0.8 });
      b.panel(0, 0.62, 0.99, 0.7, 0.05, { hex: OAK });
      b.panel(-0.02, 0.86, 0.991, 0.34, 0.24, { hex: DARK });
      b.box(0.4, 1, 1, 0.03, 0.3, 0.03, { hex: STEEL });
    },
  },
  /** Struck whenever somebody signs. It has been quiet since Thursday. */
  gong: {
    w: 1.8,
    d: 0.6,
    build(b, how): void {
      for (const x of [-0.72, 0.72]) b.box(x, 0, 0.3, 0.09, 1.9, 0.09, { hex: how.trim });
      b.box(0, 1.9, 0.3, 1.7, 0.1, 0.12, { hex: how.trim });
      for (const x of [-0.72, 0.72]) b.box(x, 0, 0.3, 0.14, 0.05, 0.56, { hex: how.trim });
      disc(b, 0, 1.06, 0.31, 0.58, 0xd9a03c);
      disc(b, 0, 1.06, 0.33, 0.46, 0xb87f28);
      disc(b, 0, 1.06, 0.35, 0.16, 0xf0c25a);
      for (const x of [-0.25, 0.25]) bar(b, [x, 1.55], [x * 1.3, 1.92], 0.3, 0.02, DARK);
      bar(b, [0.55, 0.1], [0.82, 0.95], 0.5, 0.035, OAK);
      b.box(0.82, 0.92, 0.5, 0.14, 0.14, 0.14, { hex: how.accent });
    },
  },
  trophies: {
    w: 2.2,
    d: 0.42,
    build(b, how): void {
      shelving(b, { w: 2.2, d: 0.4, h: 1.9, rows: 3 }, how.trim, (row, y) => {
        for (let i = 0; i < 5; i += 1) {
          if ((i + row) % 4 === 3) continue;
          const x = -0.84 + i * 0.42;
          const [hex, tall] = [i % 2 === 0 ? 0xf0b83c : 0xc9ccd6, 0.12 + how.random() * 0.12];
          b.box(x, y, 0.2, 0.15, 0.07, 0.15, { hex: how.accent });
          b.tin(x, y + 0.07, 0.2, 0.025, 0.025, 0.06, { hex }, { sides: 6 });
          b.tin(x, y + 0.13, 0.2, 0.04, 0.09, tall, { hex }, { sides: 9 });
        }
      });
    },
  },
  /** Now serving a number. Nobody has the number. */
  queue: {
    w: 2.6,
    d: 0.6,
    build(b, how): void {
      b.box(0, 1.5, 0.08, 2.4, 0.85, 0.16, { hex: DARK });
      // Two digits in seven strokes each, as the machine has them.
      const strokes: readonly (readonly [number, number, number, number])[] = [
        [0, 0.54, 0.26, 0.05],
        [0, 0.27, 0.26, 0.05],
        [0, 0, 0.26, 0.05],
        [-0.13, 0.3, 0.05, 0.26],
        [0.13, 0.3, 0.05, 0.26],
        [-0.13, 0.03, 0.05, 0.26],
        [0.13, 0.03, 0.05, 0.26],
      ];
      for (const x of [-0.62, -0.14]) {
        const off = Math.floor(how.random() * 7);
        for (const [i, [sx, sy, w, h]] of strokes.entries()) {
          if (i !== off) b.panel(x + sx, 1.63 + sy, 0.165, w, h, { hex: 0xe2584e, glow: 1.2 });
        }
      }
      b.box(0.7, 1.72, 0.17, 0.5, 0.1, 0.02, { hex: how.accent, glow: 1.1 });
      b.box(0.7, 1.98, 0.17, 0.7, 0.1, 0.02, { hex: PALE, glow: 0.9 });
      b.box(-0.9, 0, 0.3, 0.3, 1.05, 0.3, { hex: how.accent });
      b.box(-0.9, 0.82, 0.47, 0.12, 0.14, 0.05, { hex: PALE });
      for (let i = 0; i < 3; i += 1) {
        const x = 0 + i * 0.55;
        b.box(x, 0.42, 0.3, 0.46, 0.05, 0.42, { hex: how.second });
        b.box(x, 0.6, 0.09, 0.46, 0.36, 0.04, { hex: how.second });
        b.box(x, 0, 0.3, 0.05, 0.42, 0.3, { hex: STEEL });
      }
    },
  },
  /** A fish, three pebbles and a castle. Its wait time is excellent. */
  aquarium: {
    w: 1.9,
    d: 0.6,
    build(b, how): void {
      b.box(0, 0, 0.3, 1.8, 0.7, 0.56, { hex: how.trim });
      b.box(0, 0.7, 0.3, 1.7, 0.85, 0.5, { hex: 0x4fa3b8 }, { hex: 0x5fb8cc, glow: 1 });
      b.box(0, 1.55, 0.3, 1.76, 0.08, 0.56, { hex: DARK });
      b.panel(0, 0.7, 0.553, 1.7, 0.12, { hex: 0xe2cf9c, glow: 1 });
      b.at(0, 0.7, 0.556, 0, () => {
        const p = createPen(b, 1.7, 0.85, how, 1);
        for (const [x, y, hex] of [
          [0.25, 0.55, 0xf0923c],
          [0.6, 0.75, how.accent],
          [0.72, 0.4, 0xf0c83c],
          [0.4, 0.3, how.second],
        ] as const) {
          p.disc(x, y, 0.07, hex, 9);
          p.tri([x - 0.075, y - 0.07], [x - 0.02, y], [x - 0.075, y + 0.07], hex);
          p.disc(x + 0.018, y + 0.015, 0.014, DARK, 5);
        }
        for (const x of [0.12, 0.5, 0.88]) p.line(x, 0.12, x + 0.02, 0.6, 0.04, GREEN);
      });
    },
  },
  /** The row where everybody pretends not to look at each other. */
  chairs: {
    w: 3,
    d: 0.6,
    tallM: 0.9,
    build(b, how): void {
      for (let i = 0; i < 5; i += 1) {
        const x = (i - 2) * 0.6;
        const hex = i % 2 === 0 ? how.accent : how.second;
        b.box(x, 0.42, 0.32, 0.48, 0.05, 0.44, { hex });
        b.box(x, 0.6, 0.1, 0.48, 0.38, 0.04, { hex });
        for (const side of [-1, 1]) b.box(x + side * 0.2, 0, 0.3, 0.035, 0.42, 0.4, { hex: STEEL });
        if (how.random() > 0.5) b.box(x, 0.47, 0.32, 0.22, 0.012, 0.3, { hex: PALE });
      }
      hangArt(b, 'faces', { x: 0, y: 1.25, w: 2.3, h: 0.95 }, how, { frame: how.trim });
    },
  },
  greens: {
    w: 2.7,
    d: 0.35,
    build(b, how): void {
      b.box(0, 0.35, 0.05, 2.6, 2, 0.1, { hex: 0x3f6b46 });
      b.box(0, 0.25, 0.12, 2.7, 0.12, 0.24, { hex: OAK });
      for (let i = 0; i < 24; i += 1) {
        const [x, y] = [-1.1 + (i % 6) * 0.44, 0.45 + Math.floor(i / 6) * 0.48];
        how.kit.leaves(x, y, 0.14, 0.34 + how.random() * 0.14, 5);
      }
    },
  },
  /** Hills of paper and wood, for whoever cannot see the real ones past the monitor. */
  hearth: {
    w: 2.6,
    d: 0.6,
    build(b, how): void {
      b.box(0, 0, 0.22, 2.2, 1.15, 0.44, { hex: 0xb0664c });
      b.box(0, 1.15, 0.26, 2.4, 0.09, 0.56, { hex: OAK });
      b.panel(0, 0.06, 0.445, 1.1, 0.8, { hex: 0x241c1a });
      b.at(0, 0.08, 0.45, 0, () => {
        const p = createPen(b, 1, 0.7, how, 1.25);
        p.tri([0.2, 0.1], [0.62, 0.1], [0.36, 0.86], 0xe2683c);
        p.tri([0.42, 0.1], [0.84, 0.1], [0.66, 0.72], 0xf0923c);
        p.tri([0.38, 0.1], [0.66, 0.1], [0.52, 0.5], 0xffd98a);
        p.rect(0.12, 0.02, 0.88, 0.13, 0x5a3f2a);
      });
      hangArt(b, 'picture', { x: 0, y: 1.42, w: 1.1, h: 0.8 }, how, { frame: OAK });
      for (const x of [-0.85, 0.85]) {
        b.tin(x, 1.24, 0.26, 0.05, 0.05, 0.2, { hex: PALE }, { sides: 7 });
        b.box(x, 1.44, 0.26, 0.02, 0.05, 0.02, { hex: LIT, glow: 1.3 });
      }
    },
  },
  /** A thousand small lamps, one for every place something is quicker than it was. */
  lamps: {
    w: 3.3,
    d: 0.3,
    build(b, how): void {
      b.box(0, 0.3, 0.05, 3.2, 2.2, 0.1, { hex: 0x2a2320 });
      for (let i = 0; i < 160; i += 1) {
        const [column, row] = [i % 20, Math.floor(i / 20)];
        const wave = Math.sin(column * 0.55 + row * 0.8) + Math.cos(column * 0.23 - row);
        const lit = wave + how.random() * 0.8 > 0.5;
        b.box(-1.5 + column * 0.158, 0.42 + row * 0.26, 0.12, 0.07, 0.07, 0.05, {
          hex: lit ? (row % 3 === 0 ? how.second : how.accent) : 0x5a4a40,
          glow: lit ? 1.3 : 0.6,
        });
      }
    },
  },
  mosaic: {
    w: 3.3,
    d: 0.3,
    build(b, how): void {
      hangArt(b, 'pins', { x: 0, y: 0.3, w: 3.2, h: 2.3 }, how, { frame: OAK });
    },
  },
  /**
   * What everybody here has come to see: a screen, two loudspeakers and the sofa in front of it.
   * The picture is not here. It moves, so it is a mesh of its own: see `rally-screen.ts`.
   */
  arena: {
    w: 4.6,
    d: 3.2,
    solids: [
      [-2.3, 0, 2.3, 0.6, 2.4],
      [-1.4, 2.25, 1.4, 3.15, 0.5],
    ],
    posts: [
      { x: -0.75, z: 2.6, looks: 'at', seated: true },
      { x: 0.1, z: 2.6, looks: 'at', seated: true },
      { x: -2.05, z: 1.7, looks: 'at' },
      { x: 2.1, z: 1.9, looks: 'at' },
    ],
    build(b, how): void {
      const { accent, second } = how;
      b.box(0, 0, 0.3, 3.4, 0.5, 0.56, { hex: DARK });
      b.panel(0, 0.42, 0.585, 3.3, 0.03, { hex: accent, glow: 1.35 });
      b.box(0, ARENA_SCREEN.y - 0.06, 0.06, ARENA_SCREEN.w + 0.14, ARENA_SCREEN.h + 0.12, 0.1, {
        hex: 0x15161c,
      });
      for (const y of [ARENA_SCREEN.y - 0.1, ARENA_SCREEN.y + ARENA_SCREEN.h + 0.06]) {
        b.panel(0, y, 0.12, ARENA_SCREEN.w + 0.14, 0.035, { hex: second, glow: 1.35 });
      }
      for (const side of [-1, 1]) {
        b.box(side * 2, 0, 0.32, 0.5, 1.75, 0.5, { hex: 0x15161c });
        disc(b, side * 2, 0.5, 0.575, 0.19, 0x3a3d4a);
        disc(b, side * 2, 1.02, 0.575, 0.19, 0x3a3d4a);
        disc(b, side * 2, 0.5, 0.58, 0.08, accent);
        disc(b, side * 2, 1.02, 0.58, 0.08, accent);
        disc(b, side * 2, 1.45, 0.575, 0.09, second);
        b.panel(side * 2.28, 0.05, 0.572, 0.03, 1.65, { hex: accent, glow: 1.35 });
      }
      // The console, two pads and what is left of the crisps.
      b.box(-0.7, 0.5, 0.3, 0.42, 0.07, 0.3, { hex: 0xe9e6f2 });
      b.panel(-0.7, 0.52, 0.452, 0.2, 0.015, { hex: accent, glow: 1.4 });
      b.box(0, 0, 1.5, 3.6, 0.014, 2.1, { hex: 0x4a3f86 });
      b.box(0, 0.014, 1.5, 3.2, 0.004, 1.7, { hex: 0x342c66 });
      b.box(0.1, 0.06, 1.55, 1.1, 0.3, 0.5, { hex: 0x23242c });
      b.tin(
        0.4,
        0.36,
        1.5,
        0.08,
        0.13,
        0.08,
        { hex: second },
        { sides: 9, top: { hex: 0xe8b04a } },
      );
      for (const x of [-0.2, 0.05]) b.box(x, 0.36, 1.6, 0.16, 0.04, 0.09, { hex: PALE });
      b.at(0, 0, 3.15, Math.PI, () => {
        sofa(b, 2.8, accent, second);
      });
    },
  },
  /** Blocks. Some of them hold something up. */
  cubes: {
    w: 3,
    d: 0.95,
    build(b, how): void {
      const size = 0.42;
      for (let i = 0; i < 19; i += 1) {
        const [column, row] = [i % 7, Math.floor(i / 7)];
        if (row > 0 && Math.abs(column - 3) > 3 - row) continue;
        const hex = [how.accent, how.second, PALE, how.trim][Math.floor(how.random() * 4)] ?? PALE;
        b.at((column - 3) * size, row * size, 0.42, (how.random() - 0.5) * 0.22, () => {
          b.box(0, 0, 0, size - 0.03, size - 0.01, size - 0.03, { hex });
        });
      }
      hangArt(b, 'gears', { x: 0, y: 1.45, w: 1.5, h: 1.05 }, how, { frame: how.trim });
    },
  },
  /** Asked to come off at the door. Nobody remembers who asked. */
  shoes: {
    w: 1.8,
    d: 0.42,
    tallM: 1,
    build(b, how): void {
      shelving(b, { w: 1.8, d: 0.4, h: 1, rows: 3 }, OAK, (_, y) => {
        for (let i = 0; i < 5; i += 1) {
          if (how.random() < 0.15) continue;
          const hex = mixed(how);
          for (const side of [-1, 1]) {
            const x = -0.68 + i * 0.34 + side * 0.055;
            b.box(x, y, 0.22, 0.08, 0.05, 0.26, { hex: PALE });
            b.box(x, y + 0.05, 0.17, 0.08, 0.07, 0.15, { hex });
          }
        }
      });
    },
  },
  /** What the satellite over the desks has been looking at. */
  earth: {
    w: 3.2,
    d: 0.35,
    build(b, how): void {
      const at = { x: 0, y: 0.35, w: 3.1, h: 2.1 };
      b.box(0, 0.3, 0.04, 3.2, 2.2, 0.08, { hex: 0x12162a });
      b.at(at.x, at.y, 0.085, 0, () => {
        const p = createPen(b, at.w, at.h, how, 1);
        for (let i = 0; i < 26; i += 1) p.disc(how.random(), how.random(), 0.008, PALE, 5);
        p.disc(0.5, 0.48, 0.44, 0x9fd0e6, 24);
        p.disc(0.5, 0.48, 0.42, 0x2f7fb0, 24);
        p.tri([0.32, 0.56], [0.5, 0.5], [0.42, 0.84], 0x6fae5c);
        p.tri([0.4, 0.78], [0.54, 0.6], [0.52, 0.86], 0x8bb573);
        p.tri([0.46, 0.44], [0.6, 0.36], [0.5, 0.12], 0x6fae5c);
        p.tri([0.6, 0.62], [0.68, 0.4], [0.72, 0.62], 0xd9c08a);
        for (const [x, y] of [
          [0.36, 0.4],
          [0.56, 0.7],
          [0.62, 0.3],
        ] as const) {
          p.rect(x, y, x + 0.12, y + 0.02, PALE);
        }
        p.rect(0.44, 0.52, 0.56, 0.68, how.accent);
        p.rect(0.448, 0.532, 0.552, 0.668, 0x8bb573);
      });
    },
  },
} satisfies Readonly<Record<string, Prop>>);
export type PropName = keyof typeof PROPS;
