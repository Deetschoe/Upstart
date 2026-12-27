/**
 * Quiet Car: the last streetcar of a line that used to run to the water. It was left on the sand,
 * and somebody built a café round it out of what the tide brought in.
 */

import { css, disc, fill, fontOf, pill, SANS, SERIF, write, type ArtPainter } from '../cafe-art.js';
import { limb } from '../cafe-limb.js';
import type { CafePlan } from '../cafe-plan.js';
import { LATTE } from '../catalogue.js';
import type { Point } from '../place-builder.js';
import { WARM, type RoomKit } from '../room-kit.js';

const WIDTH = 8.8;
const DEPTH = 9.8;
const HEIGHT = 3.5;
/** Where the arch of the roof springs from the walls. */
const SPRING = 2.95;

const SEAFOAM = 0x5f9c94;
const CORAL = 0xe4735a;
const CREAM = 0xf3ecdb;
const BLEACHED = 0xd8cdb8;
const DRIFT = 0xb9a88f;
const DRIFT_DARK = 0x94836d;
const BRASS = 0xc9a050;
const LEATHER = 0x8a5a3a;

const BOOTHS = [2.55, 4.6, 6.65] as const;
const BOOTH = Object.freeze({ x: -3.62, wide: 1.45, seatX: -3.2 });
const BOAT = Object.freeze({ x: 2.45, z: 4.7, long: 4.2 });
/** The plank along the big window. */
const PLANK = Object.freeze({ x: -0.4, z: 9.28, w: 4.7, d: 0.64 });
const STUMPS = [-2.3, 0.15, 1.1] as const;

/**
 * The sea. It starts under the deck and climbs to eye level a stone's throw out, because the
 * room is in a box and the horizon is not.
 */
function sea(kit: RoomKit): void {
  const { b, night } = kit;
  const [cz, near, far] = [DEPTH / 2, 7.5, 19];
  const horizon = 1.95;
  const sides = 24;
  const angle = (i: number): number => 1.75 - (i / sides) * 4.65;
  const at = (i: number, r: number, y: number): Point => [
    Math.sin(angle(i)) * r,
    y,
    cz + Math.cos(angle(i)) * r,
  ];
  const height = (t: number): number => -1.5 + (horizon + 1.5) * t ** 1.45;
  const water = night
    ? [0x1a3345, 0x1f3b50, 0x24455c, 0x2a4e68, 0x315873]
    : [0x3d8f97, 0x4b9fa5, 0x5bb0b2, 0x74bfbd, 0x97cfc8];
  const foam = night ? 0x7d93a8 : 0xf2f7f0;
  const rows = 10;
  for (let row = 0; row < rows; row += 1) {
    const [t0, t1] = [row / rows, (row + 1) / rows];
    const [r0, r1] = [near + (far - near) * t0, near + (far - near) * t1];
    for (let i = 0; i < sides; i += 1) {
      const hex = water[Math.min(4, Math.floor((row + ((i + row) % 2)) / 2.3))] ?? 0x4b9fa5;
      b.quad(
        at(i, r0, height(t0)),
        at(i + 1, r0, height(t0)),
        at(i + 1, r1, height(t1)),
        at(i, r1, height(t1)),
        {
          hex,
          glow: 1,
        },
      );
      // White horses, here and there.
      if ((i * 5 + row * 3) % 7 < 2) {
        const y = height(t0) + 0.02;
        const lift = 0.05 + 0.05 * t0;
        b.triangle(
          at(i + 0.15, r0 + 0.1, y),
          at(i + 0.95, r0 + 0.1, y),
          at(i + 0.5, r0 + 0.12, y + lift),
          {
            hex: foam,
            glow: 1,
          },
        );
      }
    }
  }
  for (let i = 0; i < sides; i += 1) {
    const [u0, u1] = [i / sides, (i + 1) / sides];
    b.quad(
      at(i, far, horizon),
      at(i + 1, far, horizon),
      at(i + 1, far, 13),
      at(i, far, 13),
      { art: 'mural', glow: 1 },
      [u0, 0, u1, 1],
    );
  }
  // The sun, going the way the streetcar used to.
  const facing = (x: number, y: number, r: number, hex: number, back: number, squash = 1): void => {
    const z = cz + Math.sqrt(far * far - x * x) - back;
    for (let i = 0; i < 18; i += 1) {
      const [p, q] = [(i / 18) * Math.PI * 2, ((i + 1) / 18) * Math.PI * 2];
      b.triangle(
        [x, y, z],
        [x - Math.cos(p) * r, Math.max(horizon, y + Math.sin(p) * r * squash), z],
        [x - Math.cos(q) * r, Math.max(horizon, y + Math.sin(q) * r * squash), z],
        { hex, glow: 1.15 },
      );
    }
  };
  facing(-1.5, 2.65, 1.25, night ? 0x9fb2cf : 0xffe2a6, 0.5);
  facing(-1.5, 2.65, 0.95, night ? 0xe6edf5 : 0xfff6d8, 0.6);
  // Rocks with a view, and a ship that has been about to arrive since Tuesday.
  const rock = { hex: night ? 0x26323d : 0x6b6a68, glow: 1 };
  const pale = { hex: night ? 0x3a4854 : 0x8d8a84, glow: 1 };
  for (const [x, z, r, h] of [
    [4.4, 19.2, 1.1, 1.9],
    [5.9, 18.7, 0.8, 1.2],
    [3.3, 19.6, 0.5, 0.7],
    [-9.5, 16.5, 1.2, 1.6],
    [-11, 15.1, 0.7, 0.9],
  ] as const) {
    b.tin(x, 0.1, z, r, r * 0.45, h + 0.4, rock, { sides: 6, top: pale });
  }
  const hull = { hex: night ? 0x3b2f3a : 0xa5483d, glow: 1 };
  b.box(-6.2, 1.62, 21, 2.6, 0.3, 0.2, hull);
  [0x3d6f93, 0xd9a441, 0x5f9c94, 0xc65f3c, 0x3d6f93].forEach((hex, i) => {
    b.box(-7.1 + i * 0.4, 1.92, 21, 0.38, i % 2 === 0 ? 0.34 : 0.2, 0.18, {
      hex,
      glow: night ? 0.35 : 0.95,
    });
  });
  b.box(-5.1, 1.92, 21, 0.26, 0.55, 0.18, { hex: CREAM, glow: night ? 0.4 : 1 });
}

/** The deck outside, as much of it as there is a floor for. */
function deck(kit: RoomKit): void {
  const { b } = kit;
  const post = { hex: DRIFT };
  const z = DEPTH + 2.9;
  for (let i = 0; i < 7; i += 1) {
    const x = -6.6 + i * 2.2;
    b.tin(x, 0, z, 0.09, 0.075, 0.92 + (i % 3) * 0.07, post, { sides: 6 });
    if (i > 0) {
      limb(b, [x - 2.2, 0.82, z], [x, 0.8, z], [0.03, 0.03], { hex: BLEACHED }, 4);
      limb(b, [x - 2.2, 0.46, z], [x, 0.48, z], [0.03, 0.03], { hex: BLEACHED }, 4);
    }
  }
  for (let i = 0; i < 4; i += 1) {
    const side = -WIDTH / 2 - 2.6;
    const at = 1.6 + i * 2.6;
    b.tin(side, 0, at, 0.09, 0.075, 0.95, post, { sides: 6 });
    if (i > 0) limb(b, [side, 0.82, at - 2.6], [side, 0.8, at], [0.03, 0.03], { hex: BLEACHED }, 4);
  }
  // A gull, on the good post.
  b.at(2.2, 0.95, z, 2.5, () => {
    b.tin(0, 0.1, 0, 0.05, 0.1, 0.1, { hex: 0xf6f6f2 }, { sides: 7 });
    limb(b, [0, 0.2, 0.08], [0, 0.17, -0.24], [0.1, 0.02], { hex: 0x9aa5ab }, 6);
    b.tin(0, 0.2, 0.09, 0.05, 0.045, 0.13, { hex: 0xf6f6f2 }, { sides: 6 });
    b.box(0, 0.26, 0.17, 0.025, 0.025, 0.08, { hex: 0xf0a030 });
    for (const x of [-0.035, 0.035]) b.box(x, 0, 0, 0.012, 0.1, 0.012, { hex: 0xf0a030 });
  });
}

/** Planks off the beach, no two of them bleached the same. */
function boards(kit: RoomKit, x: number, y: number, w: number, h: number): void {
  const tints = [0xe6dfce, 0xdad1bd, 0xeae4d6, 0xd2c8b3, 0xe0d8c6] as const;
  const rows = Math.max(1, Math.round(h / 0.24));
  for (let i = 0; i < rows; i += 1) {
    const hex = tints[(i * 3) % tints.length] ?? BLEACHED;
    kit.b.tiledPanel(x, y + (i * h) / rows, 0, w, h / rows, 1.2, { hex });
  }
}

function shell(kit: RoomKit): void {
  const { b } = kit;
  const paint = { hex: CREAM };
  const teal = { hex: SEAFOAM };

  // Right-hand side: the streetcar's own flank, windows and all.
  kit.onWall('west', () => {
    const at = (z: number): number => DEPTH / 2 - z;
    const [low, high, wide] = [0.92, 2.2, 1.5];
    b.tiledPanel(0, 0, 0, DEPTH, low, 1, teal);
    b.tiledPanel(0, high, 0, DEPTH, HEIGHT - high, 1, paint);
    b.box(0, low - 0.05, 0.05, DEPTH, 0.06, 0.12, { hex: BRASS });
    b.box(0, high, 0.03, DEPTH, 0.07, 0.07, { hex: BRASS });
    let from = 0;
    for (const z of [...BOOTHS, DEPTH + wide / 2]) {
      const to = Math.min(DEPTH, z - wide / 2);
      b.tiledPanel(at((from + to) / 2), low, 0, to - from, high - low, 1, paint);
      from = z + wide / 2;
    }
    for (const z of BOOTHS) {
      for (const side of [-1, 1]) {
        b.box(at(z) + side * (wide / 2 - 0.03), low, 0.02, 0.07, high - low, 0.07, {
          hex: LEATHER,
        });
        // Rounded at the top corners, as they were in 1914.
        b.triangle(
          [at(z) + side * 0.69, high - 0.2, 0.03],
          [at(z) + side * 0.69, high, 0.03],
          [at(z) + side * 0.47, high, 0.03],
          { hex: LEATHER },
        );
        b.triangle(
          [at(z) + side * 0.69, high - 0.2, 0.03],
          [at(z) + side * 0.47, high, 0.03],
          [at(z) + side * 0.69, high, 0.03],
          { hex: LEATHER },
        );
      }
      b.box(at(z), low + 0.86, 0.02, wide, 0.05, 0.05, { hex: LEATHER });
    }
    // What used to be advertised: standing up, facing forwards.
    b.box(at(1.0), 1.12, 0.02, 0.76, 0.98, 0.04, { hex: LEATHER });
    b.panel(at(1.0), 1.15, 0.045, 0.69, 0.92, { art: 'posterTwo', glow: 1 });
  });

  kit.onWall('east', () => {
    boards(kit, 0, 0, DEPTH, HEIGHT);
    b.box(-0.2, 1.42, 0.03, 2.5, 1.44, 0.05, { hex: DRIFT });
    b.panel(-0.2, 1.46, 0.06, 2.24, 1.36, { art: 'menu', glow: 1.05 });
    for (const y of [1.42, 1.95]) {
      b.box(2.15, y, 0.16, 1.7, 0.06, 0.3, { hex: BLEACHED });
      kit.goods(2.15, y + 0.06, 0.15, 1.56, 0.27, 0.2, { region: 'jars' });
    }
    b.box(-0.1, 0, 0.29, 4.6, 0.9, 0.5, teal);
    b.box(-0.1, 0.9, 0.3, 4.7, 0.05, 0.56, { hex: BLEACHED });
    for (let i = 0; i < 7; i += 1) {
      kit.cup(1.1 + i * 0.13, 0.95, 0.24, i % 2 === 0 ? CORAL : CREAM);
      if (i < 6) kit.cup(1.16 + i * 0.13, 1.04, 0.24, CREAM);
    }
    lifebelt(kit, -2.75, 2.05);
    // The tide's lost property.
    b.box(-3.55, 1.06, 0.02, 0.86, 1.13, 0.04, { hex: DRIFT });
    b.panel(-3.55, 1.1, 0.045, 0.78, 1.04, { art: 'poster', glow: 1 });
    // A pair of oars, crossed under the roof at the street end.
    limb(b, [3.1, 1.2, 0.08], [4.3, 2.85, 0.08], [0.025, 0.025], { hex: DRIFT }, 5);
    limb(b, [4.3, 1.2, 0.11], [3.1, 2.85, 0.11], [0.025, 0.025], { hex: DRIFT }, 5);
    limb(b, [4.12, 2.6, 0.08], [4.36, 2.93, 0.08], [0.07, 0.09], { hex: CORAL }, 4);
    limb(b, [3.28, 2.6, 0.11], [3.04, 2.93, 0.11], [0.07, 0.09], { hex: CORAL }, 4);
  });
  kit.solid(WIDTH / 2 - 0.56, DEPTH / 2 - 2.2, WIDTH / 2, DEPTH / 2 + 2.4);

  kit.onWall('back', () => {
    const [low, high, wide] = [0.72, 2.72, WIDTH - 0.5];
    boards(kit, 0, 0, WIDTH, low);
    boards(kit, 0, high, WIDTH, HEIGHT - high);
    for (const side of [-1, 1]) boards(kit, side * (WIDTH / 2 - 0.125), low, 0.25, high - low);
    b.box(0, high - 0.02, 0.04, wide + 0.1, 0.14, 0.12, { hex: DRIFT });
    b.box(0, low - 0.04, 0.04, wide + 0.1, 0.07, 0.14, { hex: DRIFT });
    for (const x of [-wide / 2, -1.45, 1.45, wide / 2]) {
      b.box(x, low, 0.03, 0.11, high - low, 0.1, { hex: DRIFT });
    }
  });

  // The roof of the car, arched, with a rib over every window post.
  const steps = 10;
  const arch = (i: number, drop = 0): readonly [number, number] => {
    const angle = Math.PI * (i / steps);
    return [-Math.cos(angle) * (WIDTH / 2), SPRING + Math.sin(angle) * (HEIGHT - SPRING) - drop];
  };
  for (let i = 0; i < steps; i += 1) {
    const [[x0, y0], [x1, y1]] = [arch(i), arch(i + 1)];
    const hex = i === 4 || i === 5 ? 0xbfd8d0 : i % 2 === 0 ? 0xf3ecdb : 0xe9e1cd;
    for (let j = 0; j < 10; j += 1) {
      const [z0, z1] = [(j * DEPTH) / 10, ((j + 1) * DEPTH) / 10];
      b.quad([x0, y0, z0], [x1, y1, z0], [x1, y1, z1], [x0, y0, z1], { hex });
    }
    for (const z of [1.52, 3.58, 5.62, 7.7]) {
      const [[a0, b0], [a1, b1]] = [arch(i, 0.05), arch(i + 1, 0.05)];
      limb(b, [a0, b0, z], [a1, b1, z], [0.055, 0.055], { hex: LEATHER }, 4);
    }
  }
}

function lifebelt(kit: RoomKit, x: number, y: number): void {
  const { b } = kit;
  const [inner, outer, sides] = [0.2, 0.36, 16];
  const ring = (i: number, r: number, z: number): Point => {
    const angle = (i / sides) * Math.PI * 2;
    return [x + Math.sin(angle) * r, y + Math.cos(angle) * r, z];
  };
  for (let i = 0; i < sides; i += 1) {
    const hex = Math.floor(i / 2) % 2 === 0 ? CORAL : 0xffffff;
    const middle = (inner + outer) / 2;
    b.quad(
      ring(i + 1, outer, 0.03),
      ring(i, outer, 0.03),
      ring(i, middle, 0.12),
      ring(i + 1, middle, 0.12),
      { hex },
    );
    b.quad(
      ring(i + 1, middle, 0.12),
      ring(i, middle, 0.12),
      ring(i, inner, 0.03),
      ring(i + 1, inner, 0.03),
      { hex },
    );
  }
}

/** Two of the old benches and a table: they faced each other then too, and nobody spoke. */
function booths(kit: RoomKit): void {
  const { b } = kit;
  const { x, wide, seatX } = BOOTH;
  const wood = { region: 'wood', hex: 0xa9764c } as const;
  for (const z of BOOTHS) {
    for (const side of [-1, 1]) {
      const at = z + side * 0.72;
      b.box(x, 0, at, wide, 0.34, 0.5, wood);
      b.box(x, 0.34, at, wide, 0.09, 0.5, { hex: SEAFOAM });
      b.box(x, 0.43, at + side * 0.2, wide, 0.6, 0.1, { hex: SEAFOAM });
      b.box(x, 1.03, at + side * 0.2, wide, 0.06, 0.13, { hex: BRASS });
      b.box(x + wide / 2, 0, at + side * 0.2, 0.05, 1.12, 0.14, wood);
      kit.seat(seatX, z + side * 0.67, side < 0 ? 0 : Math.PI);
      kit.solid(x - wide / 2 - 0.1, at - 0.25, x + wide / 2, at + 0.25, 0.45);
    }
    b.box(x + 0.02, 0.71, z, wide - 0.1, 0.045, 0.62, { hex: BLEACHED });
    b.box(x + 0.02, 0.7, z, wide - 0.06, 0.03, 0.66, { hex: BRASS });
    b.box(x + 0.35, 0, z, 0.07, 0.7, 0.07, { hex: BRASS });
    kit.solid(x - wide / 2, z - 0.31, x + wide / 2 - 0.05, z + 0.31, 0.76);
    kit.tableTop(x, 0.755, z, wide, 0.62);
    // A lamp on the wall, a shell to put the spoon in.
    b.tin(
      -WIDTH / 2 + 0.16,
      2.32,
      z,
      0.12,
      0.06,
      0.16,
      { hex: 0xffe9bd, glow: 1.2 },
      { sides: 8, under: { hex: 0xfff0cf, glow: 1.25 } },
    );
    b.tin(x + 0.1, 0.756, z - 0.17, 0.03, 0.06, 0.03, { hex: 0xf1cdbb }, { sides: 6 });
  }
  // The rail, and what people held on to.
  const rail = x + wide / 2 + 0.06;
  limb(b, [rail, 2.52, 0.4], [rail, 2.52, 8.1], [0.018, 0.018], { hex: BRASS }, 6);
  for (const z of [0.4, 3.58, 5.62, 8.1]) b.box(rail, 2.52, z, 0.02, 0.66, 0.02, { hex: BRASS });
  for (let i = 0; i < 6; i += 1) {
    const z = 1.4 + i * 1.23;
    b.box(rail, 2.38, z, 0.012, 0.14, 0.035, { hex: LEATHER });
    b.box(rail, 2.28, z, 0.02, 0.02, 0.13, { hex: CREAM });
    for (const end of [-1, 1])
      limb(b, [rail, 2.29, z + end * 0.06], [rail, 2.39, z], [0.01, 0.01], { hex: CREAM }, 4);
  }
}

/** A rowing boat that came in on the same storm as the roof. It holds the till quite well. */
function boat(kit: RoomKit): void {
  const { b, wood } = kit;
  const stations = 12;
  const strakes = [
    [0.08, 0.3, 0xb5533f],
    [0.3, 0.52, 0xf0e9d9],
    [0.52, 0.75, 0x4f8a86],
    [0.75, 0.98, 0xf0e9d9],
  ] as const;
  const beam = (s: number, y: number): number =>
    0.44 * Math.sqrt(Math.max(0, 1 - Math.abs(s) ** 2.6)) * (0.45 + 0.6 * (y / 0.98));
  const reach = (y: number): number => (BOAT.long / 2) * (0.84 + 0.16 * (y / 0.98));
  b.at(BOAT.x, 0, BOAT.z, -Math.PI / 2, () => {
    for (const [low, high, hex] of strakes) {
      for (let i = 0; i < stations; i += 1) {
        const [s0, s1] = [-1 + (2 * i) / stations, -1 + (2 * (i + 1)) / stations];
        for (const side of [-1, 1]) {
          // Each plank laps a little over the one below it.
          const [lip, foot] = [side * 0.012, side * 0.03];
          const p = (s: number, y: number, out: number): Point => [
            s * reach(y),
            y,
            side * beam(s, y) + out,
          ];
          const quad = [
            p(s0, low, foot),
            p(s1, low, foot),
            p(s1, high, lip),
            p(s0, high, lip),
          ] as const;
          if (side > 0) b.quad(quad[0], quad[1], quad[2], quad[3], { hex });
          else b.quad(quad[1], quad[0], quad[3], quad[2], { hex });
        }
      }
    }
    for (const x of [-1.2, 0, 1.2]) b.box(x, 0, 0, 0.12, 0.2, 0.7, { hex: DRIFT_DARK });
    // One slab of a tree on top, with the bark still on.
    b.box(0, 1, 0, 3.9, 0.075, 0.82, { hex: BLEACHED });
    b.box(0.25, 0.985, 0.03, 3.3, 0.06, 0.92, { hex: DRIFT });
    b.at(1.2, 1.075, -0.04, 0, () => {
      b.box(0, 0.06, 0, 0.86, 0.38, 0.4, { hex: CORAL });
      b.box(0, 0, 0, 0.8, 0.06, 0.36, { hex: wood.dark });
      b.box(0, 0.44, 0, 0.9, 0.03, 0.44, { hex: wood.chrome });
      for (const x of [-0.28, -0.1, 0.08, 0.26]) kit.cup(x, 0.47, 0, CREAM);
    });
    b.at(-1.18, 1.075, 0, 0, () => {
      b.box(0, 0, 0, 1.24, 0.05, 0.46, { hex: DRIFT });
      b.box(0, 0.05, 0, 1.16, 0.34, 0.4, { hex: CREAM }, { art: 'strip', glow: 1 });
      b.box(0, 0.39, 0, 1.22, 0.03, 0.44, { hex: DRIFT });
    });
    kit.till(0.12, 1.075, 0, 0);
  });
  kit.solid(BOAT.x - 0.45, BOAT.z - 1.98, BOAT.x + 0.42, BOAT.z + 1.98);
}

/** The table by the water, and logs to sit on. */
function plank(kit: RoomKit): void {
  const { b } = kit;
  const { x, z, w, d } = PLANK;
  b.box(x, 0.68, z, w, 0.075, d, { hex: BLEACHED });
  b.box(x - 0.5, 0.685, z - 0.04, w - 1.4, 0.05, d + 0.02, { hex: DRIFT });
  for (const at of [x - w / 2 + 0.35, x + 0.02, x + w / 2 - 0.35]) {
    b.tin(at, 0, z + 0.08, 0.19, 0.14, 0.68, { hex: DRIFT }, { sides: 7 });
  }
  kit.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0.76);
  kit.tableTop(x, 0.755, z, w, d);
  STUMPS.forEach((at, i) => {
    kit.seat(at, z - 0.67, 0);
    b.tin(
      at,
      0,
      z - 0.67,
      0.25,
      0.22,
      0.39,
      { hex: i % 2 === 0 ? DRIFT : DRIFT_DARK },
      { sides: 9, top: null },
    );
    b.tin(at, 0.37, z - 0.67, 0.23, 0.225, 0.05, { hex: BLEACHED }, { sides: 9 });
  });
  kit.cup(-1.95, 0.755, z - 0.02, CORAL);
  // Binoculars, on a string so that they stay.
  b.at(0.62, 0.755, z + 0.05, 0.5, () => {
    for (const side of [-1, 1])
      limb(
        b,
        [side * 0.045, 0.045, -0.09],
        [side * 0.045, 0.045, 0.09],
        [0.03, 0.044],
        { hex: 0x2c2f33 },
        7,
      );
  });
  b.tin(1.72, 0.755, z + 0.12, 0.05, 0.065, 0.12, { hex: 0x9fd0c5 }, { sides: 8 });
  kit.leaves(1.72, 0.85, z + 0.12, 0.3, 6);
}

/** Two bottles' worth of glass net float: green, and glad to be indoors. */
function float(kit: RoomKit, x: number, y: number, z: number, r: number, hex: number): void {
  const { b } = kit;
  const glass = { hex, glow: 0.95 };
  b.tin(x, y - r, z, r * 0.45, r * 0.95, r * 0.6, glass, { sides: 9, under: glass });
  b.tin(x, y - r * 0.4, z, r * 0.95, r * 0.95, r * 0.55, glass, { sides: 9, top: null });
  b.tin(x, y + r * 0.15, z, r * 0.95, r * 0.35, r * 0.75, glass, { sides: 9 });
}

/** One very large branch, hung from the roof with bulbs in it. */
function branch(kit: RoomKit): void {
  const { b } = kit;
  const bark = { hex: BLEACHED };
  const spine: readonly Point[] = [
    [-1.5, 2.62, 3.4],
    [-0.95, 2.78, 4.5],
    [-0.75, 2.7, 5.6],
    [-0.15, 2.84, 6.6],
    [0.1, 2.72, 7.7],
  ];
  const thick = [0.05, 0.1, 0.115, 0.085, 0.03] as const;
  for (let i = 0; i < 4; i += 1) {
    const [from, to] = [spine[i], spine[i + 1]];
    if (from !== undefined && to !== undefined)
      limb(b, from, to, [thick[i] ?? 0.05, thick[i + 1] ?? 0.05], bark, 7);
  }
  for (const [from, to, r] of [
    [spine[1], [-0.1, 2.95, 4.0], 0.055],
    [spine[1], [-1.7, 2.95, 5.05], 0.045],
    [spine[2], [0.35, 2.82, 5.4], 0.06],
    [spine[2], [-1.55, 2.9, 6.3], 0.05],
    [spine[3], [0.75, 2.92, 6.9], 0.05],
    [spine[3], [-0.8, 3, 7.35], 0.04],
  ] as const) {
    if (from !== undefined) limb(b, from, to, [r, 0.015], bark, 5);
  }
  for (const [x, z] of [
    [-0.95, 4.5],
    [-0.15, 6.6],
  ] as const)
    b.box(x, 2.8, z, 0.02, 0.68, 0.02, { hex: DRIFT_DARK });
  for (const [x, y, z] of [
    [-1.35, 2.5, 3.7],
    [-0.2, 2.56, 4.1],
    [-0.8, 2.42, 5.3],
    [0.2, 2.5, 5.45],
    [-0.4, 2.5, 6.25],
    [0.6, 2.56, 6.85],
    [0.02, 2.46, 7.3],
  ] as const) {
    b.box(x, y + 0.1, z, 0.012, 0.32, 0.012, { hex: DRIFT_DARK });
    b.tin(
      x,
      y,
      z,
      0.05,
      0.045,
      0.11,
      { hex: 0xffefc6, glow: 1.3 },
      { sides: 7, under: { hex: 0xffefc6, glow: 1.3 } },
    );
  }
}

function furnish(kit: RoomKit): void {
  const { b } = kit;
  sea(kit);
  shell(kit);
  deck(kit);
  booths(kit);
  boat(kit);
  plank(kit);
  branch(kit);

  // In the corner by the window: the rest of the tree, and what was tangled in it.
  const wood = { hex: BLEACHED };
  limb(b, [3.75, 0, 8.7], [3.5, 1.25, 8.85], [0.2, 0.12], wood, 7);
  limb(b, [3.5, 1.2, 8.85], [3.05, 2.35, 8.7], [0.12, 0.04], wood, 6);
  limb(b, [3.52, 1.15, 8.85], [4, 2.5, 9], [0.09, 0.03], wood, 6);
  limb(b, [3.3, 1.7, 8.8], [2.65, 2.0, 8.45], [0.06, 0.015], wood, 5);
  for (const [x, y, z, r, hex] of [
    [2.8, 1.62, 8.5, 0.15, 0x7fc4b4],
    [3.12, 1.95, 8.6, 0.11, 0x5aa6b8],
    [3.95, 2.05, 8.9, 0.13, 0xa8d5a2],
    [3.42, 0.17, 8.42, 0.18, 0x5aa6b8],
  ] as const) {
    float(kit, x, y, z, r, hex);
    if (y > 1) b.box(x, y + r * 0.8, z, 0.01, 0.3, 0.01, { hex: DRIFT_DARK });
  }
  kit.solid(3.35, 8.3, WIDTH / 2, DEPTH);

  // By the street: an armchair with its back to all that, for the ones who came for the quiet.
  kit.armchair(3.35, 1.35, -Math.PI * 0.42, 0x6f8f9a, CORAL);
  b.tin(2.5, 0, 1.0, 0.2, 0.17, 0.4, { hex: DRIFT }, { sides: 8, top: { hex: BLEACHED } });
  kit.solid(2.32, 0.82, 2.68, 1.18, 0.4);
  kit.cup(2.5, 0.4, 1.0, CORAL);
  // The bell cord's brass bell, which is not to be rung.
  b.tin(BOAT.x, 2.5, 6.9, 0.11, 0.05, 0.14, { hex: BRASS }, { sides: 9, under: { hex: 0x5b4524 } });

  b.box(BOAT.x, 2.62, 6.9, 0.014, 0.75, 0.014, { hex: DRIFT_DARK });

  kit.shopfront({ hex: 0xe6dfce });
  // Deck boards, running down to the water. Every third one is the floor itself.
  const across = 0.4;
  for (let i = 0; i < WIDTH / across; i += 1) {
    if (i % 3 === 0) continue;
    const x = -WIDTH / 2 + (i + 0.5) * across;
    const paint = { hex: i % 3 === 1 ? 0xb8a88c : 0xcabb9f };
    b.tiledFloor(x, 0.006, DEPTH / 2, across, DEPTH, 0.5, paint);
  }
  kit.floor(2, { hex: 0xc1b195 });
}

/** All sky, and wrapped a long way round the room. The sun in it is made of card. */
const sky: ArtPainter = (c, w, h, { night }) => {
  const all = c.createLinearGradient(0, 0, 0, h);
  const stops = night
    ? ['#0c1430', '#18244a', '#2e3d68', '#51608a']
    : ['#8dc3dc', '#bfdce0', '#f6e3bd', '#f7c795'];
  [0, 0.45, 0.82, 1].forEach((at, i) => {
    all.addColorStop(at, stops[i] ?? '#ffffff');
  });
  c.fillStyle = all;
  c.fillRect(0, 0, w, h);
  // Fog, waiting outside like everybody else.
  for (let i = 0; i < 26; i += 1) {
    const [x, y] = [(i * 73) % w, h * (0.38 + ((i * 37) % 50) / 100)];
    disc(
      c,
      night ? 'rgba(130,145,185,0.13)' : 'rgba(255,250,238,0.4)',
      x,
      y,
      26 + (i % 4) * 7,
      0.16,
    );
  }
  if (night)
    for (let i = 0; i < 40; i += 1) fill(c, '#dfe6f7', (i * 97) % w, ((i * 61) % 90) + 2, 1, 1);
};

const returned: ArtPainter = (c, w, h) => {
  fill(c, '#f6efdd', 0, 0, w, h);
  fill(c, css(SEAFOAM), 0, 0, w, 21);
  write(c, 'LOST PROPERTY', w / 2, 11, {
    font: `700 9px ${SANS}`,
    colour: '#ffffff',
    align: 'center',
    max: w - 8,
  });
  [
    '1 streetcar',
    '14 left shoes',
    '1 oar, 1 oar',
    'a pitch deck, dry',
    '1 co-founder',
    '(collected)',
  ].forEach((line, i) => {
    write(c, line, 7, 31 + i * 14, {
      font: `${i === 5 ? 'italic ' : ''}600 10px ${SERIF}`,
      colour: i === 5 ? css(CORAL) : '#3b4a4c',
      max: w - 14,
    });
  });
};

const hush: ArtPainter = (c, w, h) => {
  fill(c, css(CORAL), 0, 0, w, h);
  fill(c, '#f6efdd', 4, 4, w - 8, h - 8);
  // A telephone, asleep.
  pill(c, css(SEAFOAM), w / 2 - 15, 18, 30, 44, 6);
  pill(c, '#2f4a4c', w / 2 - 11, 24, 22, 30, 2);
  write(c, 'z z', w / 2, 38, { font: `700 12px ${SERIF}`, colour: '#f6efdd', align: 'center' });
  write(c, 'QUIET CAR', w / 2, 76, {
    font: `700 13px ${SERIF}`,
    colour: '#2f4a4c',
    align: 'center',
    max: w - 14,
  });
  write(c, 'calls to be', w / 2, 90, {
    font: `600 9px ${SANS}`,
    colour: '#2f4a4c',
    align: 'center',
  });
  write(c, 'taken by the sea', w / 2, 101, {
    font: `600 9px ${SANS}`,
    colour: '#2f4a4c',
    align: 'center',
    max: w - 12,
  });
};

const cakes: ArtPainter = (c, w, h) => {
  fill(c, '#eaf0e6', 0, 0, w, h);
  fill(c, '#c9d2c4', 0, h - 9, w, 9);
  for (let i = 0; i < 6; i += 1) {
    const x = 18 + i * 30;
    if (i % 3 === 1) {
      // A slice of something with layers.
      fill(c, '#e4735a', x - 11, h - 32, 22, 6);
      fill(c, '#fff4df', x - 11, h - 26, 22, 7);
      fill(c, '#c58a55', x - 11, h - 19, 22, 9);
    } else {
      disc(c, '#cf9450', x, h - 18, 12, 0.72);
      disc(c, '#efc887', x, h - 22, 8, 0.5);
      disc(c, i % 2 === 0 ? '#5a6f9e' : '#e4735a', x, h - 23, 3);
    }
  }
};

const fascia: ArtPainter = (c, w, h, { plan }) => {
  const { ink, ground } = plan.front.sign;
  fill(c, ground, 0, 0, w, h);
  // A streetcar at one end, and at the other all that is left of the line.
  pill(c, ink, 18, 20, 92, 36, 9);
  fill(c, css(CORAL), 18, 42, 92, 7);
  for (let i = 0; i < 5; i += 1) pill(c, ground, 25 + i * 16.5, 26, 11, 13, 3);
  for (const x of [36, 92]) disc(c, ink, x, 59, 6);
  fill(c, ink, 62, 9, 2, 12);
  c.strokeStyle = ink;
  c.lineWidth = 4;
  for (let row = 0; row < 3; row += 1) {
    c.beginPath();
    for (let x = 408; x <= 494; x += 2)
      c.lineTo(x, 26 + row * 15 + Math.sin((x + row * 9) * 0.22) * 4);
    c.stroke();
  }
  write(c, plan.name, w / 2 + 3, h / 2 - 8, {
    font: `700 46px ${fontOf(plan)}`,
    colour: ink,
    align: 'center',
    max: 270,
  });
  write(c, 'LAST STOP: THE SEA', w / 2 + 3, h - 15, {
    font: `700 13px ${SANS}`,
    colour: '#ffd9a8',
    align: 'center',
  });
};

export const CAFE_PLAN: CafePlan = Object.freeze({
  id: 'quiet-car',
  name: 'Quiet Car',
  size: Object.freeze({ width: WIDTH, depth: DEPTH, height: HEIGHT }),
  ambient: [0.62, 0.62, 0.62] as const,
  lamps: Object.freeze([
    // The window is most of the light.
    ...[-2.6, 0, 2.6].map((x) => ({
      x,
      y: 1.8,
      z: DEPTH - 0.1,
      reachM: 2.8,
      power: 0.42,
      tint: [1, 0.88, 0.7] as const,
    })),
    ...BOOTHS.map((z) => ({ x: -4.1, y: 2, z, reachM: 1.4, power: 0.4, tint: WARM })),
    { x: BOAT.x, y: 2.4, z: BOAT.z, reachM: 2, power: 0.35, tint: WARM },
    { x: 0, y: 2.2, z: 0.6, reachM: 2.2, power: 0.25, tint: [0.92, 0.97, 1] as const },
  ]),
  counter: Object.freeze({ x: BOAT.x - 0.98, z: BOAT.z, reachM: 1.7 }),
  counterPrompt: 'to order at the boat',
  staff: Object.freeze([
    {
      id: 'busDriver',
      x: BOAT.x + 0.9,
      z: BOAT.z,
      headingRad: -Math.PI / 2,
      says: Object.freeze([
        'Welcome aboard. She has not moved since 1948, so take your time.',
        'Latte is six dollars, exact change or not. Hold on to something.',
        'Phones to sleep, please. If it is urgent, go and tell the sea.',
      ]),
    },
  ] as const),
  guests: Object.freeze([
    { id: 'gateAgent', x: BOOTH.seatX, z: 6.65 + 0.67, headingRad: Math.PI, seated: true },
    { id: 'fogWatcher', x: STUMPS[0], z: PLANK.z - 0.67, headingRad: 0, seated: true },
    { id: 'dogWalker', x: 1.95, z: 8.15, headingRad: 0.25 },
  ] as const),
  tagline: 'This car terminates here. So did we.',
  menu: Object.freeze([
    LATTE,
    { item: 'coffee', name: 'High water', line: 'Filled to the brim. Walk slowly.', price: 5 },
    { item: 'coffee', name: 'Undertow', line: 'Tastes calm. Three shots down there.', price: 8 },
    {
      item: 'food',
      art: 'toast',
      name: 'Rye, slightly at sea',
      line: 'Smoked trout, dill, a mild list to port.',
      price: 12,
    },
    {
      item: 'food',
      art: 'bun',
      name: 'Return ticket',
      line: 'A bun you will come back for.',
      price: 6,
    },
  ] as const),
  front: Object.freeze({
    width: 6.4,
    body: 0x3f7f7a,
    trim: CREAM,
    door: CORAL,
    awning: null,
    posts: 2,
    planters: true,
    sign: { ink: '#f6efdd', ground: '#2f6662' },
    lettering: 'serif',
  } as const),
  art: Object.freeze({ mural: sky, poster: returned, posterTwo: hush, strip: cakes, fascia }),
  furnish,
});
