/** Dial-Up: a corner diner that got the internet in 1996 and saw no reason to get another one. */

import {
  css,
  disc,
  fill,
  fontOf,
  HAND,
  MONO,
  pill,
  SANS,
  write,
  type ArtPainter,
} from '../cafe-art.js';
import type { CafePlan } from '../cafe-plan.js';
import { LATTE } from '../catalogue.js';
import type { Paint, PlaceBuilder } from '../place-builder.js';
import { WARM, WHITE, type RoomKit } from '../room-kit.js';

const WIDTH = 10.2;
const DEPTH = 7.8;
const HEIGHT = 3.5;

const CREAM = 0xf6ead0;
const CHERRY = 0xcb3a42;
const MINT = 0x86cdbb;
const TEAL = 0x2b7f80;
const CHROME = 0xd3dadd;
const DARK = 0x2a2b33;
const BEIGE = 0xd9cfb4;
const PINK = 0xff6fa3;
const CYAN = 0x6fe6e0;

const BAR = Object.freeze({ x: -0.6, z: 5.5, w: 5.4, d: 0.7, h: 1.05 });
/** Middles of the booths down the window side, as a z. */
const BOOTHS = [1.95, 4.05, 6.15] as const;
const BOOTH_X = 4.45;

/** Flat and round, on a wall, facing the room. */
function plate(b: PlaceBuilder, x: number, y: number, z: number, r: number, paint: Paint): void {
  const sides = 16;
  const at = (i: number): readonly [number, number, number] => {
    const angle = (i / sides) * Math.PI * 2;
    return [x - Math.sin(angle) * r, y + Math.cos(angle) * r, z];
  };
  for (let i = 0; i < sides; i += 1) b.triangle([x, y, z], at(i), at(i + 1), paint);
}

/** A monitor as deep as it is wide, and what is on it. */
function monitor(kit: RoomKit, line: number): void {
  const { b } = kit;
  b.box(0, 0, 0, 0.3, 0.04, 0.26, { hex: 0xc4b998 });
  b.box(0, 0.04, 0.06, 0.42, 0.36, 0.14, { hex: BEIGE });
  b.box(0, 0.08, -0.1, 0.32, 0.27, 0.22, { hex: 0xcabf9f });
  b.panel(0, 0.09, 0.132, 0.34, 0.26, { hex: 0x10202a, glow: 1 });
  for (let i = 0; i < 4; i += 1) {
    const wide = 0.12 + ((i * 7 + line) % 5) * 0.035;
    b.panel(-0.14 + wide / 2, 0.3 - i * 0.05, 0.134, wide, 0.018, { hex: 0x74f09a, glow: 1.2 });
  }
}

/** A pie on a stand with some of it missing, the way a download is. */
function pie(b: PlaceBuilder, x: number, y: number, z: number, slices: number, hex: number): void {
  b.tin(x, y, z, 0.1, 0.03, 0.02, { hex: CHROME }, { sides: 10 });
  b.tin(x, y + 0.02, z, 0.02, 0.02, 0.1, { hex: CHROME });
  b.tin(x, y + 0.12, z, 0.17, 0.18, 0.015, { hex: CHROME }, { sides: 16 });
  const [low, high] = [y + 0.135, y + 0.2];
  const rim = (i: number, r: number, up: number): readonly [number, number, number] => {
    const angle = (i / 8) * Math.PI * 2;
    return [x + Math.sin(angle) * r, up, z + Math.cos(angle) * r];
  };
  const crust = { hex: 0xd99a52 };
  const filling = { hex };
  for (let i = 0; i < slices; i += 1) {
    b.quad(
      rim(i, 0.13, low),
      rim(i + 1, 0.13, low),
      rim(i + 1, 0.16, high),
      rim(i, 0.16, high),
      crust,
    );
    b.triangle(
      [x, high, z],
      rim(i, 0.16, high),
      rim(i + 1, 0.16, high),
      i % 2 === 0 ? crust : filling,
    );
  }
  if (slices === 8) return;
  const middle = [x, low, z] as const;
  const top = [x, high, z] as const;
  b.quad(rim(0, 0.13, low), middle, top, rim(0, 0.16, high), filling);
  b.quad(middle, rim(slices, 0.13, low), rim(slices, 0.16, high), top, filling);
  b.quad(middle, rim(0, 0.13, low), rim(0, 0.16, high), top, filling);
  b.quad(rim(slices, 0.13, low), middle, top, rim(slices, 0.16, high), filling);
}

function booth(kit: RoomKit, z: number): void {
  const { b } = kit;
  const vinyl = { hex: CHERRY };
  const long = 1.3;
  for (const side of [-1, 1]) {
    // Built facing the table, which is at local +z.
    b.at(BOOTH_X, 0, z + side * 0.7, side < 0 ? 0 : Math.PI, () => {
      b.box(0, 0, 0, long - 0.06, 0.34, 0.46, { hex: TEAL });
      b.box(0, 0.34, 0.01, long, 0.1, 0.5, vinyl);
      b.box(0, 0.44, -0.25, long, 0.62, 0.12, vinyl);
      for (let i = 0; i < 5; i += 1) {
        b.box(-0.5 + i * 0.25, 0.5, -0.18, 0.2, 0.5, 0.03, { hex: 0xdc5058 });
      }
      b.box(0, 1.06, -0.26, long + 0.02, 0.05, 0.16, { hex: CREAM });
    });
    const inner = z + side * 0.47;
    const outer = z + side * 1.02;
    kit.solid(BOOTH_X - 0.65, Math.min(inner, outer), WIDTH / 2, Math.max(inner, outer), 0.5);
    kit.seat(BOOTH_X - 0.33, z + side * 0.69, side < 0 ? 0 : Math.PI);
  }
  chromeTable(kit, BOOTH_X + 0.02, z, 1.2, 0.72);
  // Napkins, ketchup, and the little jukebox that only plays the handshake.
  b.box(BOOTH_X + 0.42, 0.76, z, 0.2, 0.26, 0.3, { hex: CHROME });
  b.box(BOOTH_X + 0.31, 0.8, z, 0.03, 0.16, 0.24, { hex: PINK, glow: 1 });
  b.tin(BOOTH_X + 0.2, 0.76, z + 0.24, 0.03, 0.02, 0.15, { hex: 0xb8262d });
  b.tin(BOOTH_X + 0.13, 0.76, z + 0.26, 0.03, 0.02, 0.15, { hex: 0xe8b83a });
}

/** Cream laminate with a chrome edge. */
function chromeTable(kit: RoomKit, x: number, z: number, w: number, d: number): void {
  const { b } = kit;
  b.box(x, 0.7, z, w + 0.03, 0.045, d + 0.03, { hex: CHROME });
  b.box(x, 0.745, z, w, 0.012, d, { hex: CREAM });
  b.tin(x, 0, z, 0.24, 0.2, 0.04, { hex: CHROME }, { sides: 12 });
  b.tin(x, 0.04, z, 0.045, 0.045, 0.66, { hex: CHROME });
  kit.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0.76);
  kit.tableTop(x, 0.757, z, w, d);
}

function dinerChair(kit: RoomKit, x: number, z: number, headingRad: number): void {
  const { b } = kit;
  const chrome = { hex: CHROME };
  kit.seat(x, z, headingRad);
  b.at(x, 0, z, headingRad, () => {
    b.box(0, 0.36, 0, 0.42, 0.03, 0.42, chrome);
    b.box(0, 0.39, 0, 0.4, 0.06, 0.4, { hex: CHERRY });
    b.box(0, 0.6, -0.2, 0.4, 0.28, 0.05, { hex: CHERRY });
    for (const px of [-0.19, 0.19]) {
      b.box(px, 0, -0.2, 0.03, 0.86, 0.03, chrome);
      b.box(px, 0, 0.18, 0.03, 0.38, 0.03, chrome);
    }
  });
}

function bar(kit: RoomKit): void {
  const { b } = kit;
  const { x, z, w, d, h } = BAR;
  b.at(x, 0, z, Math.PI, () => {
    b.box(0, 0, 0, w, h - 0.06, d, { hex: MINT });
    b.box(0, 0, d / 2 - 0.02, w, 0.14, 0.06, { hex: DARK });
    for (const y of [0.3, 0.42, 0.54]) b.box(0, y, d / 2, w, 0.05, 0.03, { hex: CHROME });
    b.box(0, h - 0.06, 0.02, w, 0.06, d + 0.12, { hex: CREAM });
    b.box(0, h - 0.09, d / 2 + 0.08, w, 0.07, 0.03, { hex: CHROME });
    // Both ends are round, because a corner is where people get stuck.
    for (const side of [-1, 1]) {
      b.tin((side * w) / 2, 0, 0, d / 2, d / 2, h - 0.06, { hex: MINT }, { sides: 16 });
      b.tin(
        (side * w) / 2,
        h - 0.09,
        0.02,
        0.42,
        0.42,
        0.09,
        { hex: CHROME },
        {
          sides: 16,
          top: { hex: CREAM },
        },
      );
      for (const y of [0.3, 0.42, 0.54]) {
        b.tin((side * w) / 2, y, 0, 0.365, 0.365, 0.05, { hex: CHROME }, { sides: 16 });
      }
    }
    pie(b, 1.95, h, 0.02, 8, 0xb5333f);
    pie(b, 1.5, h, -0.02, 6, 0xb5333f);
    pie(b, 1.05, h, 0.02, 3, 0x6b4ba0);
    // Somebody picked up. Everybody is offline until he hangs up.
    b.at(-0.55, h, 0, 0.3, () => {
      b.box(0, 0, 0, 0.24, 0.07, 0.22, { hex: CHERRY });
      b.box(0, 0.07, -0.02, 0.17, 0.06, 0.13, { hex: 0xb02d35 });
      b.box(0.3, 0, 0.05, 0.06, 0.05, 0.26, { hex: CHERRY });
      b.box(0.2, 0.01, -0.04, 0.16, 0.012, 0.012, { hex: DARK });
    });
    b.at(-1.05, h, -0.12, 0, () => monitor(kit, 3));
  });
  const half = w / 2 + 0.3;
  kit.solid(x - half, z - d / 2, x + half, z + d / 2);

  for (const at of [-3, -2.2, -1.4, -0.6]) {
    b.tin(at, 0, 4.72, 0.2, 0.18, 0.04, { hex: CHROME }, { sides: 12 });
    b.tin(at, 0.04, 4.72, 0.04, 0.04, 0.62, { hex: CHROME });
    b.tin(at, 0.64, 4.72, 0.19, 0.2, 0.05, { hex: CHROME }, { sides: 14 });
    b.tin(at, 0.69, 4.72, 0.2, 0.17, 0.07, { hex: CHERRY }, { sides: 14 });
    kit.solid(at - 0.16, 4.56, at + 0.16, 4.88, 0.76);
  }
  b.tin(-1.4, h, 5.34, 0.05, 0.085, 0.2, { hex: 0xf4b8c8 }, { sides: 10, top: { hex: 0xffffff } });
  b.box(-1.38, h + 0.2, 5.34, 0.012, 0.12, 0.012, { hex: CHERRY });
  kit.cup(-2.25, h, 5.36, 0xffffff);
}

function backBar(kit: RoomKit): void {
  const { b } = kit;
  b.at(0.6, 0, 0.29, 0, () => {
    kit.counter(6.2, 0.55, 0.95, { hex: 0xaab4b8 }, CHROME);
    for (let i = 0; i < 5; i += 1)
      b.box(-2.5 + i * 1.25, 0.2, 0.285, 1.1, 0.6, 0.02, { hex: 0xc2cbce });
    // Two urns: regular, and the other kind.
    for (const [x, band] of [
      [-0.2, CHERRY],
      [0.25, 0x3f8a5a],
    ] as const) {
      b.tin(x, 0.96, 0, 0.17, 0.17, 0.5, { hex: CHROME }, { sides: 12 });
      b.tin(x, 1.46, 0, 0.17, 0.06, 0.08, { hex: CHROME }, { sides: 12 });
      b.tin(x, 1.2, 0, 0.175, 0.175, 0.06, { hex: band }, { sides: 12 });
      b.box(x, 1.04, 0.19, 0.03, 0.08, 0.08, { hex: DARK });
    }
    // The server. It is a computer with a lamp on it, and it is older than the cook.
    b.at(2.35, 0.96, 0, 0, () => {
      b.box(0, 0, 0, 0.5, 0.16, 0.42, { hex: BEIGE });
      b.box(0.13, 0.08, 0.212, 0.16, 0.02, 0.01, { hex: DARK });
      b.at(0, 0.16, 0, 0, () => monitor(kit, 1));
    });
    b.box(1.72, 0.96, 0.05, 0.34, 0.07, 0.24, { hex: DARK });
    for (let i = 0; i < 6; i += 1) {
      b.box(1.6 + i * 0.05, 0.98, 0.172, 0.02, 0.02, 0.006, {
        hex: i % 3 === 2 ? 0x5a2020 : 0xff5a4a,
        glow: 1.2,
      });
    }
    for (let i = 0; i < 7; i += 1)
      kit.cup(-2.8 + i * 0.13, 0.96, 0.05, i % 2 === 0 ? 0xffffff : MINT);
  });
}

/** Records behind glass, and an arch of light round them. */
function jukebox(kit: RoomKit): void {
  const { b } = kit;
  b.at(-WIDTH / 2 + 0.33, 0, 3.25, Math.PI / 2, () => {
    b.box(0, 0, 0, 0.96, 0.95, 0.56, { hex: 0x7a3524 });
    b.box(0, 0.95, -0.04, 0.96, 0.32, 0.46, { hex: 0x7a3524 });
    for (const [y, w] of [
      [1.27, 0.86],
      [1.36, 0.7],
      [1.44, 0.46],
    ] as const) {
      b.box(0, y, -0.04, w, 0.09, 0.46, { hex: 0x7a3524 });
    }
    for (const side of [-1, 1]) {
      b.box(side * 0.42, 0.08, 0.29, 0.08, 1.16, 0.05, { hex: PINK, glow: 1.15 });
      b.box(side * 0.33, 0.08, 0.29, 0.05, 1.16, 0.04, { hex: CYAN, glow: 1.15 });
    }
    b.box(0, 1.24, 0.21, 0.9, 0.06, 0.05, { hex: PINK, glow: 1.15 });
    b.box(0, 1.34, 0.21, 0.62, 0.05, 0.05, { hex: 0xffd36a, glow: 1.15 });
    b.box(0, 0.93, 0.2, 0.6, 0.31, 0.03, { hex: DARK }, { region: 'records' });
    b.box(0, 0.14, 0.285, 0.58, 0.44, 0.02, { hex: CHROME });
    for (let i = 0; i < 5; i += 1)
      b.box(-0.2 + i * 0.1, 0.18, 0.298, 0.04, 0.36, 0.01, { hex: DARK });
    b.box(0, 0.68, 0.31, 0.6, 0.16, 0.12, { hex: CREAM });
    for (let i = 0; i < 8; i += 1) {
      b.box(-0.24 + i * 0.07, 0.75, 0.375, 0.04, 0.05, 0.01, { hex: i % 2 === 0 ? CHERRY : TEAL });
    }
  });
  kit.solid(-WIDTH / 2, 2.75, -WIDTH / 2 + 0.7, 3.75, 1.45);
}

/** Twenty-five cents a minute. The queue is mostly him. */
function netBooth(kit: RoomKit): void {
  const { b } = kit;
  const red = { hex: CHERRY };
  b.at(-4.55, 0, 1.25, Math.PI / 2, () => {
    b.box(0, 0, 0, 1, 0.06, 1, { hex: DARK });
    for (const px of [-0.46, 0.46])
      for (const pz of [-0.46, 0.46]) b.box(px, 0.06, pz, 0.08, 2.2, 0.08, red);
    b.box(0, 2.26, 0, 1.06, 0.34, 1.06, red);
    b.box(0, 2.6, 0, 0.86, 0.07, 0.86, red);
    for (const yaw of [0, Math.PI / 2, -Math.PI / 2]) {
      b.at(0, 0, 0, yaw, () => {
        b.panel(0, 2.31, 0.535, 0.9, 0.24, { hex: CREAM, glow: 1.05 });
        // Four letters' worth of modem noise: up, down, up, and then nothing.
        [0.06, 0.15, 0.09, 0.18, 0.05, 0.13, 0.17, 0.07, 0.03, 0.03].forEach((tall, i) => {
          b.panel(-0.36 + i * 0.08, 2.43 - tall / 2, 0.538, 0.04, tall, { hex: CHERRY, glow: 1 });
        });
      });
    }
    for (const side of [-1, 1]) b.box(side * 0.47, 0.06, 0, 0.03, 0.85, 0.86, red);
    b.box(0, 0.06, -0.47, 0.86, 2.2, 0.03, { hex: 0xa82f37 });
    b.box(0, 0.86, -0.22, 0.86, 0.05, 0.46, { hex: CREAM });
    b.at(-0.08, 0.91, -0.22, 0, () => monitor(kit, 2));
    b.box(-0.08, 0.91, 0.02, 0.36, 0.03, 0.13, { hex: BEIGE });
    b.box(0.3, 1.2, -0.42, 0.16, 0.26, 0.08, { hex: DARK });
    b.box(0.3, 1.24, -0.36, 0.06, 0.2, 0.05, { hex: 0x44454f });
  });
  kit.solid(-WIDTH / 2, 0.73, -4.03, 1.77);
}

/** The free hours that came in the post, every week, for eleven years. */
function freeHours(b: PlaceBuilder, from: number, count: number): void {
  const shine = [0xdfe7ea, 0xc9dff0, 0xf0d6e4, 0xd8f0dc];
  for (let i = 0; i < count; i += 1) {
    const x = from + i * 0.4;
    plate(b, x, 2.98, 0.015, 0.16, { hex: shine[i % 4] ?? 0xdfe7ea });
    plate(b, x, 2.98, 0.018, 0.09, { hex: [CHERRY, TEAL, 0xe8b83a][i % 3] ?? CHERRY });
    plate(b, x, 2.98, 0.021, 0.03, { hex: CREAM });
  }
}

function furnish(kit: RoomKit): void {
  const { b } = kit;
  const cream = { hex: CREAM };
  const tile = { region: 'tile', hex: 0xa9dccd } as const;
  const rail = (long: number): void => {
    b.box(0, 1.05, 0.02, long, 0.07, 0.04, { hex: CHROME });
  };

  // Left of the door the café turns the corner, and so do the windows.
  kit.onWall('east', () => {
    b.tiledPanel(0, 0, 0, DEPTH, 1.08, 1, tile);
    b.tiledPanel(0, 2.5, 0, DEPTH, HEIGHT - 2.5, 1, cream);
    for (const side of [-1, 1]) b.tiledPanel(side * 3.6, 1.08, 0, 0.6, 1.42, 1, cream);
    for (const x of [-1.65, 1.65]) {
      b.panel(x, 1.08, -0.02, 3.3, 1.42, { art: 'view', glow: kit.night ? 0.85 : 1.05 });
    }
    for (const x of [-3.3, -1.1, 1.1, 3.3]) b.box(x, 1.08, 0.03, 0.07, 1.42, 0.08, { hex: CHROME });
    b.box(0, 1.05, 0.06, 6.8, 0.06, 0.16, { hex: CHROME });
    b.box(0, 2.46, 0.03, 6.8, 0.08, 0.1, { hex: CHROME });
    freeHours(b, -3.6, 19);
  });
  kit.onWall('west', () => {
    b.tiledPanel(0, 0, 0, DEPTH, 1.05, 1, tile);
    b.tiledPanel(0, 1.05, 0, DEPTH, HEIGHT - 1.05, 1, cream);
    rail(DEPTH);
    freeHours(b, -3.6, 19);
    // The dial that the place is named after, off the front of the old exchange.
    const [x, y] = [1.35, 1.95];
    plate(b, x, y, 0.03, 0.62, { hex: DARK });
    plate(b, x, y, 0.035, 0.57, { hex: CHROME });
    for (let i = 0; i < 10; i += 1) {
      const angle = 0.5 + (i / 12) * Math.PI * 2;
      plate(b, x + Math.sin(angle) * 0.42, y + Math.cos(angle) * 0.42, 0.04, 0.085, { hex: DARK });
    }
    plate(b, x, y, 0.045, 0.24, { hex: CHERRY });
    plate(b, x, y, 0.05, 0.16, { hex: CREAM });
    b.box(-1.55, 1.42, 0.02, 0.79, 1.02, 0.04, { hex: CHROME });
    b.panel(-1.55, 1.45, 0.045, 0.72, 0.96, { art: 'poster', glow: 1 });
  });
  kit.onWall('back', () => {
    b.tiledPanel(0, 0, 0, WIDTH, 1.05, 1, tile);
    b.tiledPanel(0, 1.05, 0, WIDTH, HEIGHT - 1.05, 1, { hex: TEAL });
    rail(WIDTH);
    b.box(-1.1, 1.72, 0.05, 2.36, 1.5, 0.1, { hex: CHROME });
    b.panel(-1.1, 1.76, 0.104, 2.26, 1.42, { art: 'menu', glow: 1.08 });
    b.box(1.75, 1.6, 0.04, 2.84, 1.82, 0.08, { hex: DARK });
    b.panel(1.75, 1.64, 0.084, 2.76, 1.74, { art: 'mural', glow: 1.12 });
    b.box(-4, 1.42, 0.02, 0.79, 1.02, 0.04, { hex: CHROME });
    b.panel(-4, 1.45, 0.045, 0.72, 0.96, { art: 'posterTwo', glow: 1 });
    backBar(kit);
  });
  kit.solid(-3.7, DEPTH - 0.6, 2.5, DEPTH);

  bar(kit);
  for (const z of BOOTHS) booth(kit, z);
  jukebox(kit);
  netBooth(kit);

  chromeTable(kit, -2.35, 2.7, 0.74, 0.74);
  dinerChair(kit, -3.02, 2.7, Math.PI / 2);
  dinerChair(kit, -1.68, 2.7, -Math.PI / 2);
  b.tin(-2.35, 0.757, 2.7, 0.03, 0.02, 0.15, { hex: 0xb8262d });

  // What the guests have in front of them.
  kit.laptop(BOOTH_X - 0.05, 0.757, BOOTHS[0] - 0.12, 0, 0x4a4f5a);
  kit.cup(BOOTH_X - 0.4, 0.757, BOOTHS[2] + 0.15, 0xffffff);

  // Neon round the ceiling, one tube of each.
  for (const [inset, hex] of [
    [0.12, PINK],
    [0.3, CYAN],
  ] as const) {
    const tube = { hex, glow: 1.15 };
    const [w, d] = [WIDTH - inset * 2, DEPTH - inset * 2];
    const y = HEIGHT - 0.1;
    b.box(0, y, DEPTH - inset, w, 0.045, 0.045, tube);
    for (const side of [-1, 1]) b.box((side * w) / 2, y, DEPTH / 2, 0.045, 0.045, d, tube);
  }
  // Saucer lamps over the booths, clear of the menu.
  const saucer = (x: number, z: number, y: number, hex: number): void => {
    kit.hung.push({ x, y, z });
    b.box(x, y + 0.2, z, 0.02, HEIGHT - y - 0.2, 0.02, { hex: DARK });
    b.tin(x, y + 0.08, z, 0.28, 0.05, 0.14, { hex }, { sides: 14 });
    b.tin(
      x,
      y,
      z,
      0.12,
      0.28,
      0.08,
      { hex: 0xfff0cc, glow: 1.2 },
      {
        sides: 14,
        top: null,
        under: { hex: 0xfff0cc, glow: 1.25 },
      },
    );
  };
  for (const z of BOOTHS) saucer(BOOTH_X, z, 2.05, CHERRY);

  kit.shopfront(cream);
  kit.ceiling(0xf7efdd);
  kit.floor(2, { region: 'checker', hex: 0xf4e6dc });
}

/** The sign over the bar: the name, and the noise it makes. */
const neon: ArtPainter = (c, w, h) => {
  fill(c, '#17151f', 0, 0, w, h);
  const glow = (colour: string, wide: number, draw: () => void): void => {
    c.strokeStyle = colour;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const [alpha, more] of [
      [0.18, 9],
      [0.35, 4],
      [1, 0],
    ] as const) {
      c.globalAlpha = alpha;
      c.lineWidth = wide + more;
      draw();
    }
    c.globalAlpha = 1;
  };
  // A handset, lifted, and the wave coming out of it.
  glow(css(PINK), 5, () => {
    c.beginPath();
    c.arc(w / 2, 92, 82, Math.PI * 1.17, Math.PI * 1.83);
    c.stroke();
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(w / 2 + side * 60, 58);
      c.lineTo(w / 2 + side * 84, 45);
      c.stroke();
    }
  });
  glow(css(CYAN), 3, () => {
    c.beginPath();
    for (let x = 22; x <= w - 22; x += 5) {
      const loud = x < 110 ? 8 : x < 170 ? 17 : 5;
      const y = 137 + (Math.round(x / 5) % 2 === 0 ? 1 : -1) * loud * Math.abs(Math.sin(x * 0.05));
      if (x === 22) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
  });
  c.globalAlpha = 0.3;
  write(c, 'Dial-Up', w / 2 + 1, 92, {
    font: `700 52px ${HAND}`,
    colour: '#ffd36a',
    align: 'center',
  });
  c.globalAlpha = 1;
  write(c, 'Dial-Up', w / 2, 90, { font: `700 50px ${HAND}`, colour: '#fff0c0', align: 'center' });
};

/** Letters pushed into a felt board, with a lamp behind it. */
const menu: ArtPainter = (c, w, h, { plan }) => {
  fill(c, '#fff6df', 0, 0, w, h);
  fill(c, css(CHERRY), 0, 0, w, 34);
  write(c, 'NOW CONNECTING YOU TO', w / 2, 18, {
    font: `700 15px ${SANS}`,
    colour: '#fff6df',
    align: 'center',
    max: w - 20,
  });
  const step = 118 / plan.menu.length;
  plan.menu.forEach(({ name, price }, i) => {
    const y = 48 + i * step;
    write(c, name, 14, y, { font: `700 15px ${SANS}`, colour: '#2a2b33', max: 180 });
    write(c, `$${String(price)}`, w - 14, y, {
      font: `700 15px ${SANS}`,
      colour: css(CHERRY),
      align: 'right',
    });
  });
};

const hours: ArtPainter = (c, w, h) => {
  fill(c, css(MINT), 0, 0, w, h);
  disc(c, '#e9eef0', w / 2, 46, 31);
  disc(c, css(CHERRY), w / 2, 46, 18);
  disc(c, css(CREAM), w / 2, 46, 6);
  write(c, '1000', w / 2, 88, { font: `700 20px ${SANS}`, colour: css(CHERRY), align: 'center' });
  write(c, 'FREE HOURS', w / 2, 103, {
    font: `700 10px ${SANS}`,
    colour: '#1d4a4a',
    align: 'center',
  });
};

const quiet: ArtPainter = (c, w, h) => {
  fill(c, css(CREAM), 0, 0, w, h);
  fill(c, css(CHERRY), 0, 0, w, 24);
  write(c, 'PLEASE', w / 2, 13, { font: `700 13px ${SANS}`, colour: '#fff', align: 'center' });
  ['do not', 'pick up', 'the phone'].forEach((words, i) => {
    write(c, words, w / 2, 42 + i * 17, {
      font: `700 14px ${SANS}`,
      colour: '#2a2b33',
      align: 'center',
    });
  });
  write(c, 'Mum', w / 2 + 10, h - 14, {
    font: `600 14px ${HAND}`,
    colour: css(TEAL),
    align: 'center',
  });
};

const fascia: ArtPainter = (c, w, h, { plan }) => {
  const { ink, ground } = plan.front.sign;
  fill(c, ground, 0, 0, w, h);
  c.strokeStyle = css(CYAN);
  c.lineWidth = 3;
  c.strokeRect(6, 6, w - 12, h - 12);
  for (const side of [-1, 1]) {
    // Lamps on a modem. The last one is thinking.
    for (let i = 0; i < 4; i += 1) {
      disc(c, i === 3 ? '#5a2430' : css(PINK), w / 2 + side * (150 + i * 24), h / 2, 6);
    }
  }
  write(c, plan.name, w / 2, h / 2, {
    font: `700 54px ${fontOf(plan)}`,
    colour: ink,
    align: 'center',
    max: 270,
  });
};

const windowArt: ArtPainter = (c, w, h) => {
  fill(c, '#f1dfb8', 0, 0, w, h);
  fill(c, css(TEAL), 0, 0, w, 58);
  fill(c, '#17151f', 76, 10, 104, 40);
  write(c, 'Dial-Up', 128, 31, { font: `700 26px ${HAND}`, colour: css(PINK), align: 'center' });
  for (const x of [36, 220]) {
    fill(c, '#2a2b33', x, 0, 1.5, 20);
    disc(c, css(CHERRY), x + 1, 24, 15, 0.45);
    disc(c, '#fff0cc', x + 1, 29, 8, 0.6);
  }
  fill(c, css(MINT), 0, 92, w, 34);
  for (const y of [100, 107, 114]) fill(c, css(CHROME), 0, y, w, 3);
  fill(c, css(CREAM), 0, 86, w, 7);
  for (const [x, coat, hair] of [
    [52, '#4d6db0', '#2b211d'],
    [152, '#d9924a', '#8a8a8a'],
  ] as const) {
    pill(c, coat, x - 16, 76, 32, 42, 12);
    disc(c, '#d9a27c', x, 66, 10);
    disc(c, hair, x, 60, 10, 0.7);
  }
  for (const x of [22, 88, 118, 188, 222]) {
    fill(c, css(CHROME), x - 2, 122, 4, 26);
    pill(c, css(CHERRY), x - 13, 114, 26, 9, 4);
  }
  for (let i = 0; i < 16; i += 1)
    fill(c, i % 2 === 0 ? '#2a2b33' : '#f6ead0', i * 16, 148, 16, h - 148);
};

const doorway: ArtPainter = (c, w, h) => {
  fill(c, css(TEAL), 0, 0, w, h * 0.5);
  fill(c, '#17151f', w * 0.2, h * 0.17, w * 0.6, h * 0.17);
  write(c, 'D-U', w / 2, h * 0.26, {
    font: `700 14px ${MONO}`,
    colour: css(PINK),
    align: 'center',
  });
  fill(c, css(CREAM), 0, h * 0.47, w, h * 0.04);
  fill(c, css(MINT), 0, h * 0.51, w, h * 0.14);
  for (const x of [0.2, 0.5, 0.8]) {
    fill(c, css(CHROME), w * x - 1, h * 0.58, 2, h * 0.1);
    pill(c, css(CHERRY), w * x - 7, h * 0.55, 14, 5, 2);
  }
  for (let row = 0; row < 5; row += 1) {
    for (let i = 0; i < 6; i += 1) {
      const [dark, tall] = [(row + i) % 2 === 0, (h * 0.35) / 5];
      fill(
        c,
        dark ? '#2a2b33' : '#f6ead0',
        (i * w) / 6,
        h * 0.65 + row * tall,
        w / 6 + 1,
        tall + 1,
      );
    }
  }
};

export const CAFE_PLAN: CafePlan = Object.freeze({
  id: 'dial-up',
  name: 'Dial-Up',
  size: Object.freeze({ width: WIDTH, depth: DEPTH, height: HEIGHT }),
  ambient: [0.6, 0.58, 0.58] as const,
  lamps: Object.freeze([
    ...BOOTHS.map((z) => ({ x: BOOTH_X, y: 2, z, reachM: 1.6, power: 0.5, tint: WARM })),
    ...[-2.6, -0.6, 1.4].map((x) => ({ x, y: 2.5, z: 5.2, reachM: 1.8, power: 0.45, tint: WARM })),
    { x: -4.3, y: 1.4, z: 3.25, reachM: 1.2, power: 0.6, tint: [1, 0.45, 0.65] as const },
    { x: 1.2, y: 2, z: 7, reachM: 1.3, power: 0.35, tint: [0.5, 1, 0.98] as const },
    { x: 0, y: 3, z: 2, reachM: 2.6, power: 0.45, tint: WHITE },
  ]),
  counter: Object.freeze({ x: 0.85, z: 4.5, reachM: 1.6 }),
  counterPrompt: 'to order at the bar',
  staff: Object.freeze([
    {
      id: 'vinylSeller',
      x: 0.75,
      z: 6.45,
      headingRad: Math.PI,
      says: Object.freeze([
        'Dial-Up. Sit anywhere. If the phone rings, we all go down.',
        'Latte is six dollars. It arrives top half first.',
        'The pie on the end is at 38 per cent. Do not touch it, it starts again.',
      ]),
    },
  ] as const),
  guests: Object.freeze([
    { id: 'growthHacker', x: BOOTH_X + 0.05, z: BOOTHS[0] - 0.69, headingRad: 0, seated: true },
    {
      id: 'robotaxiHater',
      x: BOOTH_X + 0.05,
      z: BOOTHS[2] + 0.69,
      headingRad: Math.PI,
      seated: true,
    },
    { id: 'nightCoder', x: -3.6, z: 1.25, headingRad: -Math.PI / 2 },
  ] as const),
  tagline: 'Bottomless coffee at 56 kilobits.',
  menu: Object.freeze([
    LATTE,
    {
      item: 'coffee',
      name: 'Bottomless cup',
      line: 'There is a bottom. We are honest here.',
      price: 4,
    },
    { item: 'coffee', name: 'Buffering shake', line: 'Thick. Give it a minute.', price: 8 },
    {
      item: 'food',
      name: 'Cherry pie, 75%',
      line: 'Resumes where it left off.',
      price: 7,
      art: 'bun',
    },
    { item: 'food', name: 'Patty melt.zip', line: 'Opens in your hands.', price: 12 },
  ] as const),
  front: Object.freeze({
    width: 6.4,
    body: TEAL,
    trim: CHROME,
    door: CHERRY,
    awning: [CHERRY, CREAM],
    posts: 1,
    planters: false,
    sign: { ink: '#ffe3ef', ground: '#1c1824' },
    lettering: 'hand',
  } as const),
  art: Object.freeze({
    mural: neon,
    menu,
    poster: hours,
    posterTwo: quiet,
    fascia,
    window: windowArt,
    doorway,
  }),
  furnish,
});
