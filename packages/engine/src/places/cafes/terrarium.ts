/** Terrarium: a conservatory. Glass overhead, a fig tree in a pond, and tables among the pots. */

import { css, dice, disc, fill, fontOf, SANS, write, type ArtPainter } from '../cafe-art.js';
import type { CafePlan } from '../cafe-plan.js';
import { LATTE } from '../catalogue.js';
import type { Paint } from '../place-builder.js';
import { WARM, WHITE, type RoomKit } from '../room-kit.js';

const WIDTH = 10;
const DEPTH = 10.8;
/** Of the walls. The glass roof goes up from there to a ridge down the middle. */
const EAVES = 3.4;
const RIDGE = 5.1;

const FRAME = 0xf4f6ee;
const TERRACOTTA = 0xc8703f;
const STONE = 0xcfc8b6;
const SAGE = 0x7fa07a;
const ZINC = 0xb9c4c4;
const RATTAN = 0xd9b27a;
const SOIL = 0x3b2a20;
const BARK = 0x8a6a4c;
const MOSS = 0x5f9a58;
const PINK = 0xe58aa0;

const POND = Object.freeze({ x: 0, z: 5.1, outerM: 1.5, treeM: 0.55 });
const COUNTER = Object.freeze({ x: 2.3, z: 8.6, w: 4 });
const EGG = Object.freeze({ x: -3.3, z: 8.75 });

const frame: Paint = { hex: FRAME };

/** How high the glass is over a point, which falls away to both sides of the ridge. */
const roofY = (x: number): number =>
  RIDGE - (Math.min(Math.abs(x), WIDTH / 2) / (WIDTH / 2)) * (RIDGE - EAVES);

function glassRoof(kit: RoomKit): void {
  const { b, night } = kit;
  const panes = night ? [0x1c2c4c, 0x21345a, 0x182644] : [0xbfe2ee, 0xcdeaf1, 0xb2dbeb];
  const [from, to] = [-4.2, DEPTH + 4.2];
  const rows = 14;
  const step = (to - from) / rows;
  const cuts = [-WIDTH / 2 - 4.2, -WIDTH / 2, -WIDTH / 3, -WIDTH / 6, 0] as const;
  for (let row = 0; row < rows; row += 1) {
    const [z0, z1] = [from + row * step, from + (row + 1) * step];
    for (const side of [-1, 1]) {
      for (let i = 0; i + 1 < cuts.length; i += 1) {
        const [xa, xb] = [(cuts[i] ?? 0) * side, (cuts[i + 1] ?? 0) * side];
        const [x0, x1] = [Math.min(xa, xb), Math.max(xa, xb)];
        const paint = { hex: panes[(row * 5 + i * 2 + (side > 0 ? 1 : 0)) % 3] ?? FRAME, glow: 1 };
        b.quad(
          [x0, roofY(x0), z0],
          [x1, roofY(x1), z0],
          [x1, roofY(x1), z1],
          [x0, roofY(x0), z1],
          paint,
        );
      }
    }
  }
  // Rafters: only their undersides and flanks are ever seen.
  for (let row = 0; row <= rows; row += 1) {
    const z = from + row * step;
    if (z < 0.1 || z > DEPTH - 0.1) continue;
    for (const side of [-1, 1]) {
      const foot = [(side * WIDTH) / 2, EAVES] as const;
      const [half, deep] = [0.035, 0.1];
      const at = (
        x: number,
        y: number,
        dz: number,
        down: number,
      ): readonly [number, number, number] => [x, y - down, z + dz];
      const [lx, ly, rx, ry] =
        side < 0 ? [foot[0], foot[1], 0, RIDGE] : [0, RIDGE, foot[0], foot[1]];
      b.quad(
        at(lx, ly, -half, deep),
        at(rx, ry, -half, deep),
        at(rx, ry, half, deep),
        at(lx, ly, half, deep),
        frame,
      );
      b.quad(
        at(lx, ly, half, deep),
        at(rx, ry, half, deep),
        at(rx, ry, half, 0),
        at(lx, ly, half, 0),
        frame,
      );
      b.quad(
        at(rx, ry, -half, deep),
        at(lx, ly, -half, deep),
        at(lx, ly, -half, 0),
        at(rx, ry, -half, 0),
        frame,
      );
    }
  }
  for (const x of [-WIDTH / 3, -WIDTH / 6, 0, WIDTH / 6, WIDTH / 3]) {
    b.box(x, roofY(x) - 0.12, DEPTH / 2, 0.07, 0.12, DEPTH, frame);
  }
  // The gables, front and back, which only have an inside like every other wall.
  const dusk = { hex: night ? 0x1c2c4c : 0xd3ecf2, glow: 1 };
  b.triangle([-WIDTH / 2, EAVES, 0], [WIDTH / 2, EAVES, 0], [0, RIDGE, 0], dusk);
  b.triangle([WIDTH / 2, EAVES, DEPTH], [-WIDTH / 2, EAVES, DEPTH], [0, RIDGE, DEPTH], dusk);
  for (const x of [-3.3, -1.65, 0, 1.65, 3.3]) {
    b.box(x, EAVES, DEPTH - 0.05, 0.06, roofY(x) - EAVES, 0.06, frame);
    b.box(x, EAVES, 0.05, 0.06, roofY(x) - EAVES, 0.06, frame);
  }
}

/** Seen from the room only, so that a camera outside looks in between nothing at all. */
function glazingBar(b: RoomKit['b'], x: number, y: number, wide: number, tall: number): void {
  const [half, out] = [wide / 2, 0.07];
  b.panel(x, y, out, wide, tall, frame);
  for (const side of [-1, 1]) {
    const [near, far] = side > 0 ? [out, 0] : [0, out];
    const at = x + side * half;
    b.quad([at, y, near], [at, y, far], [at, y + tall, far], [at, y + tall, near], frame);
  }
}

/** A dwarf wall of whitewashed brick with glass on it, and the garden behind the glass. */
function glassWall(kit: RoomKit, long: number, bays: number): void {
  const { b } = kit;
  const sill = 0.72;
  b.tiledPanel(0, 0, 0, long, sill, 1, { region: 'brick', hex: 0xf2dccb });
  const each = long / bays;
  for (let i = 0; i < bays; i += 1) {
    const x = -long / 2 + each * (i + 0.5);
    b.panel(x, sill, -0.02, each, EAVES - sill, { art: 'mural', glow: 1 });
    for (const part of [-0.5, -0.25, 0, 0.25]) {
      const thick = part === -0.5 ? 0.12 : 0.05;
      glazingBar(b, x + part * each, sill, thick, EAVES - sill);
    }
  }
  b.box(0, sill - 0.02, 0.08, long, 0.06, 0.24, frame);
  b.panel(0, 2.38, 0.07, long, 0.06, frame);
  b.box(0, EAVES - 0.1, 0.05, long, 0.12, 0.14, frame);
}

/** Long arching leaves with a fold down the middle: palms, bananas, whatever survived. */
function fronds(
  kit: RoomKit,
  at: readonly [number, number, number],
  how: {
    readonly long: number;
    readonly wide: number;
    readonly count: number;
    readonly rise: number;
    readonly hexes: readonly number[];
    readonly turn?: number;
  },
): void {
  const { b } = kit;
  const [x, y, z] = at;
  for (let i = 0; i < how.count; i += 1) {
    const angle = (how.turn ?? 0) + i * 2.399;
    const lift = how.rise * (0.65 + ((i * 5) % 4) * 0.15);
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const paint = { hex: how.hexes[i % how.hexes.length] ?? MOSS };
    const point = (out: number, up: number, across: number): readonly [number, number, number] => [
      x + sin * out * how.long + cos * across,
      y + up,
      z + cos * out * how.long - sin * across,
    ];
    const spine = [point(0, 0, 0), point(0.45, lift, 0), point(1, lift * 0.62, 0)] as const;
    for (const side of [-1, 1]) {
      const edge = point(0.5, lift - how.wide * 0.35, side * how.wide);
      for (const [p, q] of [
        [spine[0], spine[1]],
        [spine[1], spine[2]],
      ] as const) {
        b.triangle(p, q, edge, paint);
        b.triangle(q, p, edge, paint);
      }
    }
  }
}

const GREENS = [0x4f8f52, 0x6cab5b, 0x3f7a4c, 0x86bd66] as const;
const BANANA = [0x7fbf58, 0x5fa04c, 0x97cc6a] as const;
const RED = [0xa8485a, 0x7f3a50, 0xc46a6a] as const;

function pot(kit: RoomKit, x: number, y: number, z: number, size: number, hex = TERRACOTTA): void {
  const { b } = kit;
  b.tin(x, y, z, size * 0.7, size, size * 1.5, { hex }, { sides: 9, top: { hex: SOIL } });
  b.tin(
    x,
    y + size * 1.35,
    z,
    size * 1.1,
    size * 1.1,
    size * 0.3,
    { hex },
    { sides: 9, top: null },
  );
}

function cactus(kit: RoomKit, x: number, y: number, z: number, tall: number): void {
  const { b } = kit;
  const skin = { hex: 0x5f9f6c };
  pot(kit, x, y, z, 0.1);
  const from = y + 0.14;
  b.tin(x, from, z, 0.055, 0.065, tall, skin, { sides: 7, top: null });
  b.tin(x, from + tall, z, 0.065, 0.02, 0.05, skin, { sides: 7 });
  b.box(x + 0.09, from + tall * 0.4, z, 0.1, 0.045, 0.05, skin);
  b.box(x + 0.13, from + tall * 0.4, z, 0.05, tall * 0.32, 0.05, skin);
  b.tin(x, from + tall + 0.05, z, 0.02, 0.04, 0.03, { hex: PINK }, { sides: 5 });
}

/** Out of the rafters, trailing. */
function basket(kit: RoomKit, x: number, z: number, y: number): void {
  const { b } = kit;
  b.box(x, y + 0.2, z, 0.02, roofY(x) - y - 0.2, 0.02, { hex: 0x4a4a42 });
  b.tin(
    x,
    y,
    z,
    0.1,
    0.2,
    0.2,
    { hex: RATTAN },
    { sides: 8, top: { hex: SOIL }, under: { hex: RATTAN } },
  );
  fronds(kit, [x, y + 0.16, z], {
    long: 0.42,
    wide: 0.07,
    count: 9,
    rise: 0.2,
    hexes: GREENS,
    turn: x,
  });
  for (let i = 0; i < 5; i += 1) {
    const angle = i * 1.257 + z;
    const [px, pz] = [x + Math.sin(angle) * 0.22, z + Math.cos(angle) * 0.22];
    const long = 0.3 + (i % 3) * 0.16;
    b.box(px, y + 0.12 - long, pz, 0.018, long, 0.018, { hex: 0x4f8f52 });
    for (let leaf = 0; leaf < 3; leaf += 1) {
      b.box(px, y - (leaf * long) / 3, pz, 0.07, 0.045, 0.07, {
        hex: GREENS[(i + leaf) % 4] ?? MOSS,
      });
    }
  }
}

/** The fig came with the lease. The pond is what the fig wanted. */
function pondAndTree(kit: RoomKit): void {
  const { b } = kit;
  const { x, z, outerM, treeM } = POND;
  const round = { sides: 14 } as const;
  b.tin(x, 0, z, outerM, outerM, 0.34, { hex: STONE }, { ...round, top: null });
  // The kerb's top, as a ring, with water down inside it.
  for (let i = 0; i < 14; i += 1) {
    const [a0, a1] = [(i / 14) * Math.PI * 2, ((i + 1) / 14) * Math.PI * 2];
    const ring = (angle: number, r: number, y: number): readonly [number, number, number] => [
      x + Math.sin(angle) * r,
      y,
      z + Math.cos(angle) * r,
    ];
    const inner = outerM - 0.24;
    const hex = i % 2 === 0 ? STONE : 0xdcd6c6;
    b.quad(
      ring(a0, outerM, 0.34),
      ring(a1, outerM, 0.34),
      ring(a1, inner, 0.34),
      ring(a0, inner, 0.34),
      { hex },
    );
    b.quad(
      ring(a1, inner, 0.2),
      ring(a0, inner, 0.2),
      ring(a0, inner, 0.34),
      ring(a1, inner, 0.34),
      { hex: 0xa9a28f },
    );
    b.triangle([x, 0.22, z], ring(a0, inner, 0.22), ring(a1, inner, 0.22), {
      hex: i % 3 === 0 ? 0x4f9fa0 : 0x458f95,
    });
  }
  // Lilies, and three fish that have seen four owners.
  for (const [angle, r, size] of [
    [0.5, 0.95, 0.15],
    [0.95, 1.06, 0.11],
    [2.6, 0.92, 0.16],
    [3.9, 1.03, 0.13],
    [5.4, 0.95, 0.15],
  ] as const) {
    const [lx, lz] = [x + Math.sin(angle) * r, z + Math.cos(angle) * r];
    b.tin(lx, 0.225, lz, size, size, 0.012, { hex: 0x6cab5b }, { sides: 7 });
    if (size > 0.14) b.tin(lx, 0.237, lz, 0.025, 0.06, 0.06, { hex: PINK }, { sides: 6 });
  }
  for (const [angle, hex] of [
    [1.7, 0xf08a3c],
    [3.25, 0xf4efe2],
    [4.6, 0xe8653a],
  ] as const) {
    b.at(x + Math.sin(angle) * 0.92, 0.232, z + Math.cos(angle) * 0.92, angle + 1.2, () => {
      b.triangle([0, 0, 0.14], [0.05, 0, 0], [-0.05, 0, 0], { hex });
      b.triangle([-0.05, 0, 0], [0.05, 0, 0], [0, 0, -0.1], { hex });
      b.triangle([0, 0, -0.08], [0.05, 0, -0.17], [-0.05, 0, -0.17], { hex });
    });
  }
  b.tin(x, 0.1, z, treeM + 0.1, treeM, 0.36, { hex: 0x9c9682 }, { sides: 10, top: { hex: MOSS } });
  // Two trunks that lean apart and put up with each other.
  const lean = (dx: number, dz: number, low: number, high: number): void => {
    const [steps, sides] = [6, 7];
    const ring = (t: number, i: number): readonly [number, number, number] => {
      const angle = (i / sides) * Math.PI * 2;
      const r = low + (high - low) * t;
      return [
        x + dx * t * t + Math.sin(angle) * r,
        0.42 + t * 2.75,
        z + dz * t * t + Math.cos(angle) * r,
      ];
    };
    for (let step = 0; step < steps; step += 1) {
      const [t0, t1] = [step / steps, (step + 1) / steps];
      for (let i = 0; i < sides; i += 1) {
        b.quad(ring(t0, i), ring(t0, i + 1), ring(t1, i + 1), ring(t1, i), {
          hex: (step + i) % 3 === 0 ? 0x7d5f43 : BARK,
        });
      }
    }
  };
  lean(0.6, 0.25, 0.15, 0.09);
  lean(-0.65, -0.2, 0.13, 0.08);
  lean(0.05, 0.6, 0.1, 0.06);
  // The crown, in lumps. All of it is above anybody's eye.
  const lumps = [
    [0.7, 3.0, 0.25, 0.75],
    [-0.75, 2.95, -0.25, 0.78],
    [0.05, 2.9, 0.85, 0.62],
    [0.1, 3.45, 0, 0.85],
    [0.15, 3.05, -0.85, 0.55],
    [-0.75, 3.25, 0.6, 0.5],
    [1.1, 3.25, -0.45, 0.45],
  ] as const;
  lumps.forEach(([dx, y, dz, r], i) => {
    const leaf = { hex: GREENS[i % 4] ?? MOSS };
    const how = { sides: 8, top: null } as const;
    b.tin(x + dx, y, z + dz, r * 0.55, r, r * 0.42, leaf, { ...how, under: leaf });
    b.tin(x + dx, y + r * 0.42, z + dz, r, r * 0.85, r * 0.35, leaf, how);
    b.tin(x + dx, y + r * 0.77, z + dz, r * 0.85, r * 0.3, r * 0.4, leaf, { sides: 8 });
  });
  for (const [fx, fz] of [
    [0.62, -0.45],
    [-0.5, 0.35],
    [0.2, 1.1],
    [-1.05, -0.35],
  ] as const) {
    b.tin(
      x + fx,
      2.86,
      z + fz,
      0.02,
      0.05,
      0.08,
      { hex: 0x7a4a72 },
      { sides: 6, under: { hex: 0x7a4a72 } },
    );
  }
  fronds(kit, [x + 0.25, 0.44, z - 0.3], {
    long: 0.42,
    wide: 0.08,
    count: 8,
    rise: 0.34,
    hexes: GREENS,
  });
  fronds(kit, [x - 0.3, 0.44, z + 0.15], {
    long: 0.38,
    wide: 0.07,
    count: 7,
    rise: 0.28,
    hexes: RED,
  });
  kit.solid(x - outerM, z - 0.62, x + outerM, z + 0.62, 1.2);
  kit.solid(x - 1.06, z - 1.06, x + 1.06, z + 1.06, 1.2);
  // The trunk as far as the crown, so that the view stops short of it and not inside.
  kit.solid(x - 0.6, z - 0.55, x + 0.6, z + 0.55, 3);
  kit.solid(x - 0.62, z - outerM, x + 0.62, z + outerM, 1.2);
}

/** White wire and a round top, as in every garden with a gift shop. */
function gardenTable(kit: RoomKit, x: number, z: number): void {
  const { b } = kit;
  b.tin(x, 0.72, z, 0.4, 0.4, 0.035, frame, { sides: 14 });
  b.tin(x, 0.68, z, 0.36, 0.38, 0.04, { hex: 0xd9ddd2 }, { sides: 14, top: null });
  b.tin(x, 0.1, z, 0.03, 0.03, 0.6, frame, { sides: 6, top: null });
  for (let i = 0; i < 3; i += 1) {
    b.at(x, 0, z, i * 2.094, () => {
      b.box(0, 0, 0.17, 0.04, 0.05, 0.3, frame);
      b.box(0, 0.05, 0.04, 0.04, 0.09, 0.1, frame);
    });
  }
  kit.solid(x - 0.32, z - 0.32, x + 0.32, z + 0.32, 0.76);
  kit.tableTop(x, 0.755, z, 0.68, 0.68);
}

/** Round-backed rattan, with a cushion somebody's aunt chose. */
function rattan(kit: RoomKit, x: number, z: number, headingRad: number, cushion: number): void {
  const { b } = kit;
  const cane = { hex: RATTAN };
  kit.seat(x, z, headingRad);
  b.at(x, 0, z, headingRad, () => {
    b.tin(0, 0, 0, 0.19, 0.24, 0.36, cane, { sides: 9 });
    b.tin(0, 0.36, 0, 0.23, 0.23, 0.06, { hex: cushion }, { sides: 9 });
    // The back wraps round behind the sitter, in slats, both faces.
    const slats = 7;
    for (let i = 0; i < slats; i += 1) {
      const angle = Math.PI + (i - (slats - 1) / 2) * 0.4;
      const tall = 0.84 - Math.abs(i - 3) * 0.055;
      b.at(0, 0, 0, angle, () => {
        b.box(0, 0.3, 0.26, 0.095, tall - 0.3, 0.025, cane);
        b.box(0, tall, 0.26, 0.115, 0.045, 0.045, { hex: 0xb98d55 });
      });
    }
  });
}

/** A chair in the shape of an egg, on a chain. The laptop goes on the knees. */
function eggChair(kit: RoomKit): void {
  const { b } = kit;
  const { x, z } = EGG;
  const cane = { hex: RATTAN };
  const heading = Math.PI;
  kit.seat(x, z, heading);
  b.at(x, 0, z, heading, () => {
    const levels = [
      [0.2, 0.2],
      [0.34, 0.46],
      [0.62, 0.6],
      [0.98, 0.64],
      [1.34, 0.58],
      [1.64, 0.42],
      [1.86, 0.12],
    ] as const;
    const sides = 14;
    for (let level = 0; level + 1 < levels.length; level += 1) {
      const [[y0, r0], [y1, r1]] = [levels[level] ?? [0, 0], levels[level + 1] ?? [0, 0]];
      for (let i = 0; i < sides; i += 1) {
        const [a0, a1] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
        // Open in front, from the lap to over the head.
        const middle = Math.abs(Math.atan2(Math.sin((a0 + a1) / 2), Math.cos((a0 + a1) / 2)));
        if (middle < 0.95 && level > 0 && level < 5) continue;
        const p = (angle: number, r: number, y: number): readonly [number, number, number] => [
          Math.sin(angle) * r,
          y,
          Math.cos(angle) * r,
        ];
        const paint = (i + level) % 2 === 0 ? cane : { hex: 0xc79c62 };
        // Like the walls, the back has only an inside: the camera of whoever sits here is behind it.
        if (middle < 1.9 || level === 0) {
          b.quad(p(a0, r0, y0), p(a1, r0, y0), p(a1, r1, y1), p(a0, r1, y1), paint);
        }
        b.quad(p(a1, r0, y0), p(a0, r0, y0), p(a0, r1, y1), p(a1, r1, y1), { hex: 0xb98d55 });
      }
    }
    b.tin(0, 0.33, -0.02, 0.42, 0.44, 0.09, { hex: 0x4f8f86 }, { sides: 12 });
    b.box(0, 0.42, -0.36, 0.5, 0.4, 0.1, { hex: PINK });
  });
  b.box(x, 1.86, z, 0.035, roofY(x) - 1.86, 0.035, { hex: 0x4a4a42 });
  kit.solid(x - 0.45, z - 0.45, x + 0.45, z + 0.45, 0.6);
}

/** Benches of stepped shelves with everything that is not on a table on them. */
function staging(kit: RoomKit, x: number, z: number, yaw: number, wide: number): void {
  const { b } = kit;
  b.at(x, 0, z, yaw, () => {
    [
      [0.34, 0.3],
      [0.68, 0.02],
      [1.02, -0.26],
    ].forEach(([y = 0, dz = 0], tier) => {
      b.box(0, y, dz, wide, 0.04, 0.27, { region: 'wood', hex: 0xd9dcc8 });
      for (const side of [-1, 1]) b.box(side * (wide / 2 - 0.05), 0, dz, 0.05, y, 0.24, frame);
      const count = Math.floor(wide / 0.36);
      for (let i = 0; i < count; i += 1) {
        const px = -wide / 2 + 0.2 + i * ((wide - 0.4) / Math.max(1, count - 1));
        const kind = (i * 2 + tier) % 4;
        if (kind === 0) {
          cactus(kit, px, y + 0.04, dz, 0.16 + (i % 3) * 0.05);
          continue;
        }
        pot(kit, px, y + 0.04, dz, 0.09, [TERRACOTTA, 0xe3d8c2, 0x5b8f8a][(i + tier) % 3]);
        const hexes = kind === 1 ? GREENS : kind === 2 ? RED : BANANA;
        fronds(kit, [px, y + 0.17, dz], {
          long: 0.2,
          wide: 0.045,
          count: 7,
          rise: 0.2,
          hexes,
          turn: i,
        });
      }
    });
  });
}

function counter(kit: RoomKit): void {
  const { b } = kit;
  const slats = { hex: 0xc3d3b6 } as const;
  b.at(COUNTER.x, 0, COUNTER.z, Math.PI, () => {
    // A potting bench that was asked to do more: open below, with pots stacked on their sides.
    kit.counter(COUNTER.w, 0.7, 1.04, { hex: SAGE }, ZINC);
    for (let i = 0; i < 9; i += 1) {
      b.box(-1.78 + i * 0.445, 0.12, 0.365, 0.4, 0.84, 0.03, slats);
    }
    for (const side of [-1, 1]) b.box(side * 1.96, 0, 0.36, 0.1, 1, 0.08, frame);
    // Under a little awning of its own.
    for (const side of [-1, 1]) b.box(side * 1.92, 1.05, 0.28, 0.05, 1.7, 0.05, frame);
    const stripes = 12;
    for (let i = 0; i < stripes; i += 1) {
      const [x0, x1] = [-2.1 + (i * 4.2) / stripes, -2.1 + ((i + 1) * 4.2) / stripes];
      const paint = { hex: i % 2 === 0 ? SAGE : 0xf4f0e0 };
      b.quad([x0, 2.76, 0.62], [x1, 2.76, 0.62], [x1, 3.0, -0.3], [x0, 3.0, -0.3], paint);
      b.quad([x1, 2.76, 0.62], [x0, 2.76, 0.62], [x0, 3.0, -0.3], [x1, 3.0, -0.3], paint);
      b.quad([x0, 2.63, 0.62], [x1, 2.63, 0.62], [x1, 2.76, 0.62], [x0, 2.76, 0.62], paint);
      b.quad([x1, 2.63, 0.62], [x0, 2.63, 0.62], [x0, 2.76, 0.62], [x1, 2.76, 0.62], paint);
    }
    b.box(0, 2.72, 0.28, 4, 0.05, 0.05, frame);
    kit.till(-0.35, 1.05, 0, 0);
    // The machine is pale green and hums at the plants.
    b.at(1.15, 1.05, -0.04, 0, () => {
      b.box(0, 0.07, 0, 0.8, 0.36, 0.42, { hex: 0xa9cdb4 });
      b.box(0, 0, 0, 0.72, 0.07, 0.36, { hex: 0x4a4a42 });
      b.box(0, 0.43, 0, 0.84, 0.03, 0.46, { hex: ZINC });
      for (const x of [-0.26, 0, 0.26]) kit.cup(x, 0.46, 0, FRAME);
    });
    cactus(kit, -1.72, 1.05, 0.1, 0.2);
    b.box(-1.15, 1.05, 0, 0.7, 0.03, 0.34, { region: 'wood', hex: 0xe2c79c });
    for (let i = 0; i < 6; i += 1) {
      const at = [-1.38 + (i % 3) * 0.22, i < 3 ? 0.08 : -0.08] as const;
      b.tin(
        at[0],
        1.08,
        at[1],
        0.075,
        0.04,
        0.09,
        { hex: i % 2 === 0 ? 0xc98a4b : 0x8fa85a },
        { sides: 7 },
      );
    }
  });
  kit.solid(
    COUNTER.x - COUNTER.w / 2,
    COUNTER.z - 0.42,
    COUNTER.x + COUNTER.w / 2,
    COUNTER.z + 0.36,
  );
}

/** One of four labels off the strip. */
function tag(kit: RoomKit, x: number, y: number, z: number, which: number): void {
  const { b } = kit;
  const [w, h] = [0.5, 0.19];
  const from = which / 4;
  b.box(x, y - 0.015, z - 0.015, w + 0.03, h + 0.03, 0.02, { hex: 0x8a6a4c });
  b.quad(
    [x - w / 2, y, z],
    [x + w / 2, y, z],
    [x + w / 2, y + h, z],
    [x - w / 2, y + h, z],
    { art: 'strip' },
    [(which % 2) / 2, which < 2 ? 0.5 : 0, (which % 2) / 2 + 0.5, which < 2 ? 1 : 0.5],
  );
  b.box(x, y - 0.25 - from * 0.01, z - 0.03, 0.025, 0.25, 0.02, { hex: 0x8a6a4c });
}

function planter(kit: RoomKit, x: number, z: number, which: number, tall: number): void {
  const { b } = kit;
  b.box(x, 0, z, 0.74, 0.46, 0.74, { region: 'wood', hex: 0xe0d3b4 });
  b.box(x, 0.44, z, 0.8, 0.05, 0.8, { hex: FRAME });
  b.box(x, 0.49, z, 0.66, 0.01, 0.66, { hex: SOIL });
  b.tin(x, 0.49, z, 0.07, 0.05, tall * 0.5, { hex: 0x8fa85a }, { sides: 6, top: null });
  fronds(kit, [x, 0.49 + tall * 0.45, z], {
    long: tall * 0.62,
    wide: 0.17,
    count: 9,
    rise: tall * 0.5,
    hexes: which % 2 === 0 ? BANANA : GREENS,
    turn: which,
  });
  kit.solid(x - 0.38, z - 0.38, x + 0.38, z + 0.38, 0.55);
}

function furnish(kit: RoomKit): void {
  const { b } = kit;
  kit.onWall('west', () => {
    glassWall(kit, DEPTH, 3);
  });
  kit.onWall('east', () => {
    glassWall(kit, DEPTH, 3);
  });
  kit.onWall('back', () => {
    glassWall(kit, WIDTH, 3);
    // The menu stands in front of the glass behind the counter.
    b.box(-2.3, 1.22, 0.14, 2.0, 1.29, 0.05, { hex: 0x8a6a4c });
    b.panel(-2.3, 1.25, 0.17, 1.92, 1.22, { art: 'menu', glow: 1 });
    b.at(-2.3, 0, 0.32, 0, () => {
      kit.counter(4.2, 0.46, 0.88, { hex: SAGE }, ZINC);
      for (let i = 0; i < 8; i += 1) kit.cup(1.0 + i * 0.12, 0.89, 0, i % 3 === 0 ? PINK : FRAME);
      for (const x of [-1.8, -1.45]) {
        pot(kit, x, 0.89, 0, 0.1);
        fronds(kit, [x, 1.04, 0], {
          long: 0.3,
          wide: 0.06,
          count: 8,
          rise: 0.3,
          hexes: GREENS,
          turn: x,
        });
      }
    });
  });
  kit.solid(0.1, DEPTH - 0.6, WIDTH / 2, DEPTH);
  glassRoof(kit);
  pondAndTree(kit);
  counter(kit);

  gardenTable(kit, -3.45, 2.35);
  rattan(kit, -4.12, 2.35, Math.PI / 2, 0x4f8f86);
  rattan(kit, -2.78, 2.35, -Math.PI / 2, PINK);
  gardenTable(kit, 3.45, 2.35);
  rattan(kit, 4.12, 2.35, -Math.PI / 2, 0xe9b23c);
  rattan(kit, 2.78, 2.35, Math.PI / 2, 0x4f8f86);
  gardenTable(kit, -3.75, 5.35);
  rattan(kit, -3.75, 4.68, 0, 0xe9b23c);
  rattan(kit, -3.75, 6.02, Math.PI, 0x4f8f86);
  gardenTable(kit, 3.75, 5.35);
  rattan(kit, 3.75, 4.68, 0, PINK);
  rattan(kit, 3.75, 6.02, Math.PI, 0xe9b23c);
  kit.cup(-3.6, 0.755, 2.5, FRAME);
  kit.cup(3.3, 0.755, 2.2, PINK);
  kit.cup(-3.62, 0.755, 5.5, FRAME);
  for (const [x, z] of [
    [-3.5, 2.2],
    [3.55, 2.5],
    [-3.85, 5.25],
    [3.85, 5.3],
  ] as const) {
    pot(kit, x, 0.755, z, 0.05);
    fronds(kit, [x, 0.83, z], {
      long: 0.12,
      wide: 0.03,
      count: 6,
      rise: 0.13,
      hexes: RED,
      turn: x,
    });
  }
  eggChair(kit);

  planter(kit, -4.5, 0.55, 0, 1.75);
  planter(kit, 4.5, 0.55, 1, 1.8);
  planter(kit, -4.5, 3.75, 2, 1.45);
  planter(kit, 4.5, 3.75, 3, 1.4);
  planter(kit, 4.5, 7.0, 4, 1.5);
  planter(kit, -4.5, 10.2, 5, 1.9);
  tag(kit, -4.5, 0.62, 4.17, 0);
  tag(kit, 4.42, 0.62, 0.98, 1);
  staging(kit, -4.5, 7.35, Math.PI / 2, 1.5);
  kit.solid(-WIDTH / 2, 6.6, -4.05, 8.1, 1.1);
  staging(kit, -1.75, DEPTH - 0.42, Math.PI, 2.6);
  kit.solid(-3.05, DEPTH - 0.85, -0.45, DEPTH, 1.1);

  // The ward: one plant, on a drip, with its chart.
  b.at(-1.75, 0, 1.0, 0, () => {
    b.box(0, 0, -0.12, 0.6, 0.5, 0.42, { region: 'wood', hex: 0xf0ead8 });
    pot(kit, 0.02, 0.5, -0.12, 0.13, 0xe3e6e0);
    b.box(0.02, 0.58, 0.012, 0.13, 0.04, 0.012, { hex: 0xe2574c });
    b.box(0.02, 0.535, 0.012, 0.04, 0.13, 0.013, { hex: 0xe2574c });
    fronds(kit, [0.02, 0.7, -0.12], {
      long: 0.34,
      wide: 0.05,
      count: 6,
      rise: -0.12,
      hexes: [0xb9a45a, 0x9c8a4c],
    });
    b.box(0.24, 0.5, -0.2, 0.02, 0.85, 0.02, { hex: ZINC });
    b.box(0.17, 1.33, -0.2, 0.16, 0.02, 0.02, { hex: ZINC });
    b.box(0.1, 1.12, -0.2, 0.1, 0.18, 0.05, { hex: 0x6b4327 });
    b.box(0.1, 0.72, -0.2, 0.012, 0.4, 0.012, { hex: 0x6b4327 });
  });
  kit.solid(-2.06, 0.66, -1.44, 1.1, 0.7);
  kit.onWall('front', () => {
    b.box(-3.9, 2.52, 0.03, 0.02, 0.02, 0.02, frame);
  });
  // The two notices stand on easels, since there is no wall to hang them on.
  for (const [x, z, yaw, art] of [
    [1.75, 1.05, Math.PI + 0.25, 'poster'],
    [-1.1, 7.35, Math.PI - 0.1, 'posterTwo'],
  ] as const) {
    b.at(x, 0, z, yaw, () => {
      b.box(0, 0.5, 0, 0.62, 0.83, 0.04, { hex: 0x8a6a4c });
      b.panel(0, 0.54, 0.024, 0.55, 0.74, { art });
      for (const side of [-1, 1]) b.box(side * 0.24, 0, -0.02, 0.04, 0.52, 0.04, { hex: 0x8a6a4c });
      b.box(0, 0, -0.22, 0.04, 1.1, 0.04, { hex: 0x8a6a4c });
    });
    kit.solid(x - 0.3, z - 0.18, x + 0.3, z + 0.18, 0.9);
  }
  // A watering can, put down in the middle of something.
  b.at(-2.0, 0, 6.3, 0.7, () => {
    b.tin(0, 0, 0, 0.13, 0.12, 0.24, { hex: 0x4f8f86 }, { sides: 9 });
    b.box(0, 0.16, 0.2, 0.035, 0.035, 0.2, { hex: 0x4f8f86 });
    b.tin(0, 0.17, 0.32, 0.03, 0.06, 0.05, { hex: 0x4f8f86 }, { sides: 7 });
    b.box(0, 0.24, -0.02, 0.025, 0.1, 0.16, { hex: 0x4f8f86 });
  });

  for (const [x, z, y] of [
    [-3.4, 3.8, 2.75],
    [3.4, 3.8, 2.7],
    [-2.2, 1.35, 2.8],
    [2.3, 1.35, 2.85],
    [-2.3, 7.0, 2.9],
    [4.3, 6.5, 2.75],
  ] as const) {
    basket(kit, x, z, y);
  }
  kit.bulbs([-WIDTH / 2, EAVES, 3.1], [WIDTH / 2, EAVES, 3.1], -0.55);
  kit.bulbs([-WIDTH / 2, EAVES, 7.4], [WIDTH / 2, EAVES, 7.4], -0.55);

  kit.shopfront({ hex: 0xe6e3d2 });
  kit.floor(2, { region: 'tile', hex: 0xe6cfae });
}

/** Hedges, cypresses and Karl, out at the back of a building that has no back garden. */
const garden: ArtPainter = (c, w, h, { night }) => {
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, night ? '#16233f' : '#bfe2ee');
  sky.addColorStop(1, night ? '#33466a' : '#eef6ea');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  const roll = dice(31);
  const rows = night
    ? (['#24405a', '#1f3a48', '#1a3038'] as const)
    : (['#a9cdb4', '#7fb286', '#5a9660'] as const);
  rows.forEach((green, row) => {
    for (let x = -10; x < w + 20; x += 17) {
      const y = h * (0.5 + row * 0.17) + roll() * 14;
      disc(c, green, x + row * 6, y, 17 + roll() * 8, 1.1);
      fill(c, green, x - 14, y, 34, h - y);
    }
    if (row === 0) {
      for (const x of [38, 118, 206]) disc(c, night ? '#1d3648' : '#6fa583', x, h * 0.42, 10, 3.6);
    }
  });
  for (let i = 0; i < 26; i += 1) {
    const [x, y] = [roll() * w, h * (0.74 + roll() * 0.24)];
    disc(c, ['#e58aa0', '#f4efe2', '#f2c84a'][i % 3] ?? '#fff', x, y, 2.6);
  }
  for (let x = 0; x < w + 30; x += 34) {
    disc(c, night ? 'rgba(90,110,150,0.3)' : 'rgba(255,255,255,0.45)', x, h * 0.46, 26, 0.4);
  }
};

const labels: ArtPainter = (c, w, h) => {
  const names = ['MARGOT, 1987', 'KEVIN (new)', 'SERIES B', 'DO NOT PET'];
  names.forEach((name, i) => {
    const [x, y] = [((i % 2) * w) / 2, i < 2 ? 0 : h / 2];
    fill(c, '#f7f2df', x, y, w / 2, h / 2);
    fill(c, '#5a9660', x, y + h / 2 - 3, w / 2, 3);
    write(c, name, x + w / 4, y + h / 4, {
      font: `800 12px ${SANS}`,
      colour: '#2f4a36',
      align: 'center',
      max: w / 2 - 10,
    });
  });
};

function notice(
  ground: string,
  ink: string,
  lines: readonly (readonly [string, number])[],
): ArtPainter {
  return (c, w, h) => {
    fill(c, ground, 0, 0, w, h);
    c.strokeStyle = ink;
    c.lineWidth = 2;
    c.strokeRect(4, 4, w - 8, h - 8);
    const tall = lines.reduce((sum, [, size]) => sum + size * 1.35, 0);
    let y = (h - tall) / 2;
    for (const [text, size] of lines) {
      write(c, text, w / 2, y + size * 0.68, {
        font: `${size > 11 ? '800' : '600'} ${String(size)}px ${SANS}`,
        colour: ink,
        align: 'center',
        max: w - 16,
      });
      y += size * 1.35;
    }
  };
}

const fascia: ArtPainter = (c, w, h, { plan }) => {
  const { ink, ground } = plan.front.sign;
  fill(c, ground, 0, 0, w, h);
  // Leaves coming in from both ends, as if nobody had been in to cut them.
  const roll = dice(12);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 26; i += 1) {
      const out = roll() * 122;
      c.save();
      c.translate(w / 2 + side * (w / 2 - out), roll() * h);
      c.rotate(side * (0.4 + roll() * 1.2));
      disc(c, ['#5a9660', '#86bd66', '#3f7a4c', '#a9cd84'][i % 4] ?? '#5a9660', 0, 0, 17, 0.38);
      c.restore();
    }
  }
  write(c, plan.name, w / 2, h / 2 - 6, {
    font: `600 48px ${fontOf(plan)}`,
    colour: ink,
    align: 'center',
    max: 270,
  });
  write(c, 'COFFEE UNDER GLASS', w / 2, h - 14, {
    font: `600 12px ${SANS}`,
    colour: css(TERRACOTTA),
    align: 'center',
  });
};

export const CAFE_PLAN: CafePlan = Object.freeze({
  id: 'terrarium',
  name: 'Terrarium',
  size: Object.freeze({ width: WIDTH, depth: DEPTH, height: EAVES }),
  ambient: [0.66, 0.7, 0.66] as const,
  lamps: Object.freeze([
    { x: 0, y: 4.6, z: 2.4, reachM: 4, power: 0.42, tint: WHITE },
    { x: 0, y: 4.6, z: 7.6, reachM: 4, power: 0.42, tint: WHITE },
    { x: COUNTER.x, y: 2.2, z: COUNTER.z - 0.5, reachM: 1.8, power: 0.4, tint: WARM },
    { x: EGG.x, y: 2.2, z: EGG.z - 0.8, reachM: 1.5, power: 0.3, tint: WARM },
  ]),
  counter: Object.freeze({ x: COUNTER.x + 0.3, z: 7.6, reachM: 1.6 }),
  counterPrompt: 'to order at the potting bench',
  staff: Object.freeze([
    {
      id: 'plantDealer',
      x: COUNTER.x + 0.3,
      z: 9.5,
      headingRad: Math.PI,
      says: Object.freeze([
        'Mind the fig. It was here before the lease and it will be here after me.',
        'Latte is six dollars. The oxygen is included.',
        'If a leaf lands on your keyboard, that is feedback.',
      ]),
    },
  ] as const),
  guests: Object.freeze([
    { id: 'biohacker', x: 4.12, z: 2.35, headingRad: -Math.PI / 2, seated: true },
    { id: 'optimist', x: -3.75, z: 6.02, headingRad: Math.PI, seated: true },
    { id: 'tourist', x: -0.95, z: 3.35, headingRad: 0.45 },
  ] as const),
  tagline: 'Please speak to the plants. They are lonely.',
  menu: Object.freeze([
    LATTE,
    { item: 'coffee', name: 'Photosynthesis', line: 'Iced matcha. Best by a window.', price: 7 },
    { item: 'coffee', name: 'Compost', line: 'Yesterday’s drip, honestly labelled.', price: 2 },
    {
      item: 'food',
      art: 'bun',
      name: 'Fig roll',
      line: 'From the tree. Take it up with the tree.',
      price: 6,
    },
    {
      item: 'food',
      art: 'toast',
      name: 'Garden toast',
      line: 'Whatever was ready, on sourdough.',
      price: 12,
    },
  ] as const),
  front: Object.freeze({
    width: 6.4,
    body: 0x5f8a68,
    trim: FRAME,
    door: TERRACOTTA,
    awning: null,
    posts: 3,
    planters: true,
    sign: { ink: '#2f4a36', ground: '#f2f3e4' },
    lettering: 'serif',
  } as const),
  art: Object.freeze({
    mural: garden,
    strip: labels,
    poster: notice('#f2c84a', '#2f4a36', [
      ['PLANT', 17],
      ['HOSPITAL', 14],
      ['visiting', 11],
      ['2 to 4', 11],
      ['no crying', 11],
    ]),
    posterTwo: notice('#f7f2df', '#b3483a', [
      ['DO NOT', 16],
      ['FEED THE', 14],
      ['FIG', 24],
      ['it has had', 10],
      ['a latte', 10],
    ]),
    fascia,
  }),
  furnish,
});
