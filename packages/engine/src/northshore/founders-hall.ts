/**
 * Founders, Inc. at Fort Mason, from within: one long hall under the old timber roof of a port
 * house, with benches of people building down the middle, a lab along one side and play on the
 * other. What a visitor can do here is in founders-plays.ts.
 *
 * The place is real, and so are the kinds of things in it. The room, the people and their work
 * are invented, and so is which of the five houses it is in.
 */

import type { Mesh } from 'three';

import { type Bake, type Paint, PlaceBuilder, type Point } from '../places/place-builder.js';
import { innerDoor } from '../sights/inner-door.js';
import type { Building, Hall, SightHost, Spot } from '../sights/scene.js';
import { armThrough, ball, layOut, meshesOf, solid, strut, type Origin } from '../sights/shapes.js';
import { createEcho, createMurmur } from '../sights/sounds.js';
import { createCrowd, type Role } from '../wharf/crowd.js';
import { DARK, IRON, WARM, WHITE } from '../wharf/decking.js';
import {
  createGym,
  createLab,
  createLunch,
  createPool,
  createRace,
  createStage,
  GYM,
  LAB,
  LUNCH,
  POOL,
  RIGS,
  STAGE,
} from './founders-plays.js';
import { ART, SCREENS } from './north-art.js';

const HALF_W = 11;
const DEEP = 44;
const TOP = 5.4;
const RIDGE = 7.6;
const TIMBER: Paint = Object.freeze({ hex: 0x9b6a42 });
const TOP_WOOD: Paint = Object.freeze({ hex: 0xd9b07c });
const STEEL: Paint = Object.freeze({ hex: 0xb4babd });
const PALE: Paint = Object.freeze({ hex: 0xf1ede2 });

/** The four long benches down the middle, by the middle of each. */
const BENCHES = Object.freeze([
  { x: -2.6, z: 12 },
  { x: 2.6, z: 12 },
  { x: -2.6, z: 22 },
  { x: 2.6, z: 22 },
] as const);
const BENCH_LONG = 7.4;
const SEATS = Object.freeze([-2.7, -0.9, 0.9, 2.7] as const);

const bakeFor =
  (night: boolean): Bake =>
  ([x, y, z], [, ny], out) => {
    // Daylight comes in high up on both sides; at night there are only the lamps.
    const edge = Math.min(1, 0.72 + Math.min(HALF_W - Math.abs(x), z, DEEP - z) * 0.09);
    const high = 0.86 + Math.min(1, Math.max(0, y) / 4) * 0.16;
    const level = (ny < -0.5 ? 0.72 : high) * edge * (night ? 0.86 : 1);
    out.r = level * (night ? 1.08 : 1.02);
    out.g = level;
    out.b = level * (night ? 0.84 : 0.95);
  };

function shell(b: PlaceBuilder, night: boolean): void {
  b.tiledFloor(0, 0, DEEP / 2, HALF_W * 2, DEEP, 4, { uv: ART.floor });
  innerDoor(b, { half: HALF_W, top: TOP, paint: PALE, mat: 0x2f3a44 }, night);
  // By the door, at the height of the eyes, as in every real company's office in the game.
  b.box(2.1, 1.42, 0.02, 1.5, 0.4, 0.04, { hex: 0x3a3430 });
  b.panel(2.1, 1.45, 0.05, 1.44, 0.34, { uv: ART.notice });
  const day: Paint = { hex: night ? 0x25324a : 0xe6f2f8, glow: night ? 1 : 1.3 };
  for (const s of [-1, 1])
    b.at(s * HALF_W, 0, DEEP / 2, (-s * Math.PI) / 2, () => {
      b.tiledPanel(0, 0, 0, DEEP, TOP, 4, { uv: ART.wall });
      b.box(0, 0, 0.03, DEEP, 0.28, 0.06, IRON);
      for (let i = 0; i < 9; i += 1) {
        const x = (i - 4) * 4.7;
        b.box(x, 3.1, 0.02, 2.5, 1.62, 0.1, { hex: 0x7b2b26 });
        b.panel(x, 3.18, 0.08, 2.34, 1.46, day);
        for (const k of [-1, 0, 1]) b.box(x + k * 0.6, 3.18, 0.1, 0.05, 1.46, 0.05, { hex: 0x7b2b26 }); // prettier-ignore
        b.box(x, 3.88, 0.1, 2.34, 0.05, 0.05, { hex: 0x7b2b26 });
      }
    });
  b.at(0, 0, DEEP, Math.PI, () => {
    b.tiledPanel(0, 0, 0, HALF_W * 2, TOP, 4, { uv: ART.wall });
    b.triangle([-HALF_W, TOP, 0], [HALF_W, TOP, 0], [0, RIDGE, 0], PALE);
  });
  b.triangle([-HALF_W, TOP, 0], [HALF_W, TOP, 0], [0, RIDGE, 0], PALE);
  const boards: Paint = { hex: 0xc9a47a };
  for (const s of [-1, 1]) {
    const [wall, ridge] = [s * HALF_W, 0];
    const four: readonly [Point, Point, Point, Point] =
      s > 0
        ? [[ridge, RIDGE, 0], [wall, TOP, 0], [wall, TOP, DEEP], [ridge, RIDGE, DEEP]] // prettier-ignore
        : [[wall, TOP, 0], [ridge, RIDGE, 0], [ridge, RIDGE, DEEP], [wall, TOP, DEEP]]; // prettier-ignore
    b.quad(four[0], four[1], four[2], four[3], boards);
  }
}

/** The old frames that hold the roof up, on posts, with long lamps hung between them. */
function frames(b: PlaceBuilder): void {
  for (let z = 4; z < DEEP; z += 6) {
    b.box(0, TOP - 0.36, z, HALF_W * 2, 0.36, 0.26, TIMBER);
    for (const s of [-1, 1]) {
      strut(b, [s * HALF_W, TOP + 0.05, z], [0, RIDGE - 0.12, z], 0.24, TIMBER);
      strut(b, [s * 3.6, TOP, z], [s * 1.7, RIDGE - 0.5, z], 0.16, TIMBER);
      b.box(s * 6, 0, z, 0.3, TOP - 0.3, 0.3, TIMBER);
      strut(b, [s * 6, TOP - 1.4, z], [s * 4.9, TOP - 0.3, z], 0.16, TIMBER);
    }
    strut(b, [0, TOP, z], [0, RIDGE - 0.1, z], 0.18, TIMBER);
  }
  for (const x of [-8.6, -2.6, 2.6, 8.6])
    for (let z = 7; z < DEEP - 6; z += 6) {
      for (const s of [-1, 1]) strut(b, [x, TOP - 0.4, z + s], [x, 4.12, z + s], 0.02, DARK, 3);
      b.box(x, 4.05, z, 0.16, 0.08, 2.6, DARK);
      b.shining(() => {
        b.quad([x - 0.07, 4.04, z - 1.28], [x + 0.07, 4.04, z - 1.28], [x + 0.07, 4.04, z + 1.28], [x - 0.07, 4.04, z + 1.28], { hex: 0xfff3da, glow: 1.9 }); // prettier-ignore
      });
    }
}

/** What lies on a bench where somebody builds: a screen, and something half finished. */
function work(b: PlaceBuilder, kind: number): void {
  b.box(0, 1.02, -0.12, 0.36, 0.02, 0.25, STEEL);
  b.at(0, 1.03, 0.02, Math.PI, () => {
    b.box(0, 0, -0.012, 0.4, 0.26, 0.018, STEEL);
    b.shining(() => {
      b.panel(0, 0.015, 0.002, 0.37, 0.23, { uv: SCREENS[kind % SCREENS.length] ?? ART.slide, glow: 1.3 }); // prettier-ignore
    });
  });
  b.at(0.55, 1.02, 0, 0.3, () => {
    switch (kind % 5) {
      case 0: // An arm that takes hold of things.
        b.tin(0, 0, 0, 0.11, 0.09, 0.08, DARK, { sides: 8 });
        strut(b, [0, 0.08, 0], [0.05, 0.34, -0.03], 0.06, { hex: 0xf08a3c });
        strut(b, [0.05, 0.34, -0.03], [0.2, 0.42, 0.12], 0.05, { hex: 0xf08a3c });
        for (const s of [-1, 1]) strut(b, [0.2, 0.42, 0.12], [0.25, 0.34, 0.15 + s * 0.04], 0.02, DARK, 3); // prettier-ignore
        break;
      case 1: // A flyer with four rotors.
        b.box(0, 0.08, 0, 0.13, 0.06, 0.18, WHITE);
        for (const s of [-1, 1])
          for (const t of [-1, 1]) {
            strut(b, [0, 0.11, 0], [s * 0.19, 0.12, t * 0.19], 0.025, DARK, 3);
            b.tin(s * 0.19, 0.14, t * 0.19, 0.1, 0.1, 0.008, { hex: 0x2f8f86 }, { sides: 8 });
            strut(b, [s * 0.06, 0.08, t * 0.05], [s * 0.1, 0, t * 0.08], 0.018, DARK, 3);
          }
        break;
      case 2: // A board full of parts, with one light on.
        b.box(0, 0.01, 0, 0.34, 0.015, 0.24, { hex: 0x1f7a4a });
        for (const [x, z, w] of [
          [-0.09, 0.03, 0.08],
          [0.08, -0.05, 0.06],
          [0.06, 0.07, 0.04],
        ] as const)
          // prettier-ignore
          b.box(x, 0.025, z, w, 0.025, w, DARK);
        b.box(-0.13, 0.025, -0.08, 0.02, 0.03, 0.02, { hex: 0x7dff9a, glow: 2.2 });
        break;
      case 3: // Something on wheels.
        b.box(0, 0.09, 0, 0.18, 0.09, 0.3, { hex: 0x4a5fa8 });
        for (const s of [-1, 1])
          for (const z of [-0.11, 0.11])
            ball(b, s * 0.11, 0.06, z, [0.025, 0.06, 0.06], DARK, 7, 5);
        strut(b, [0, 0.18, 0], [0, 0.34, 0], 0.02, DARK, 3);
        ball(b, 0, 0.35, 0, [0.04, 0.03, 0.04], { hex: 0xe4574a }, 7, 5);
        break;
      default: // Boxes of screws, and a mug.
        b.box(0, 0, 0, 0.3, 0.09, 0.2, { hex: 0xefb23c });
        b.tin(0.24, 0, 0.05, 0.04, 0.045, 0.1, { hex: 0xe4574a }, { sides: 8, top: DARK });
    }
  });
}

function benches(b: PlaceBuilder): void {
  BENCHES.forEach(({ x, z }, k) => {
    b.at(x, 0, z, Math.PI / 2, () => {
      b.box(0, 0.94, 0, BENCH_LONG, 0.07, 1.7, TOP_WOOD);
      b.box(0, 0.86, 0, BENCH_LONG - 0.2, 0.08, 1.5, DARK);
      for (const s of [-1, 1])
        for (const t of [-1, 0, 1]) b.box(t * (BENCH_LONG / 2 - 0.2), 0, s * 0.68, 0.08, 0.88, 0.08, DARK); // prettier-ignore
      // A shelf over the middle, for parts and a strip of light.
      for (const t of [-1, 1]) b.box(t * 3.2, 1, 0, 0.06, 0.72, 0.06, DARK);
      b.box(0, 1.7, 0, 6.6, 0.04, 0.3, TOP_WOOD);
      for (let i = 0; i < 9; i += 1)
        b.box(-2.9 + i * 0.72, 1.74, 0, 0.42, 0.15 + (i % 3) * 0.05, 0.2, {
          hex: [0xe4574a, 0x2f8f86, 0xf0b53a, 0x4a5fa8, 0xf1ede2][(i + k) % 5] ?? 0xffffff,
        });
      SEATS.forEach((at, i) => {
        for (const s of [-1, 1])
          b.at(at, 0, s * 0.45, s > 0 ? 0 : Math.PI, () => {
            work(b, i * 2 + k * 3 + (s > 0 ? 1 : 0));
            b.tin(0, 0, 0.98, 0.16, 0.05, 0.04, DARK, { sides: 6 });
            b.tin(0, 0.04, 0.98, 0.03, 0.03, 0.68, IRON, { sides: 5 });
            b.tin(0, 0.7, 0.98, 0.17, 0.17, 0.06, { hex: 0x2b2f34 }, { sides: 8 });
          });
      });
    });
  });
}

/** Printers in a rack, a laser under glass, and a bench to solder at. */
function lab(b: PlaceBuilder): void {
  const { x, printers, laser, solder } = LAB;
  b.at(x, 0, printers, Math.PI / 2, () => {
    b.box(0, 0.78, 0, 4.4, 0.06, 1, TOP_WOOD);
    b.box(0, 1.72, -0.1, 4.4, 0.05, 0.8, TOP_WOOD);
    for (const s of [-1, 0, 1]) b.box(s * 2.15, 0, -0.2, 0.07, 2.6, 0.7, DARK);
    b.box(0, 0.2, 0, 4.2, 0.05, 0.8, DARK);
    for (let i = 0; i < 8; i += 1)
      b.box(-1.8 + i * 0.5, 0.25, 0, 0.34, 0.34, 0.12, { hex: [0xe4574a, 0xf4efe4, 0x2f8f86, 0xf0b53a][i % 4] ?? 0xffffff }); // prettier-ignore
    for (const up of [0, 1])
      for (let i = 0; i < 4; i += 1) {
        const [y, px] = [0.85 + up * 0.93, (i - 1.5) * 1.02];
        const [hw, hh] = [0.4, 0.68];
        b.box(px, y, 0, hw * 2, 0.09, 0.7, DARK);
        b.box(px, y + hh, 0, hw * 2, 0.06, 0.7, DARK);
        for (const s of [-1, 1])
          for (const t of [-1, 1]) b.box(px + s * (hw - 0.02), y, t * 0.32, 0.05, hh, 0.05, DARK);
        b.panel(px, y + 0.09, -0.33, hw * 2, hh - 0.09, { hex: 0x33404a, glow: 1.2 });
        b.box(px, y + 0.1, 0, 0.56, 0.02, 0.56, STEEL);
        b.box(px, y + 0.46, 0, hw * 2 - 0.1, 0.03, 0.03, STEEL);
        if (up === 1 || i !== 1)
          b.tin(px + 0.05, y + 0.12, 0.02, 0.12, 0.05 + (i % 3) * 0.03, 0.1 + i * 0.05, { hex: [0xf4b52c, 0x58a56b, 0xf29bd0, 0x4a8fd0][i] ?? 0xffffff }, { sides: 5 + i }); // prettier-ignore
        b.box(px + 0.26, y + hh - 0.02, 0.36, 0.05, 0.03, 0.02, { hex: 0x7dff9a, glow: 2.2 });
      }
  });
  b.at(x, 0, laser, Math.PI / 2, () => {
    b.box(0, 0, 0, 2, 0.9, 1.2, { hex: 0xe8e8e4 });
    b.box(0, 0.9, 0, 1.7, 0.08, 0.95, DARK);
    b.box(0, 0.99, 0.05, 0.9, 0.02, 0.74, TOP_WOOD);
    for (const s of [-1, 1]) b.box(s * 0.94, 0.9, 0, 0.12, 0.34, 1.2, { hex: 0xe8e8e4 });
    // Its lid stands open, orange, for one does not look into a laser without.
    b.quad([-0.9, 1.24, -0.55], [0.9, 1.24, -0.55], [0.9, 2.1, -0.8], [-0.9, 2.1, -0.8], { hex: 0xf08a3c, glow: 1.2 }); // prettier-ignore
    b.panel(0.5, 0.45, 0.61, 0.5, 0.3, { uv: SCREENS[3] ?? ART.slide });
    strut(b, [-0.7, 0.9, -0.6], [-0.7, TOP - 0.3, -0.7], 0.24, STEEL);
  });
  b.at(x, 0, solder, Math.PI / 2, () => {
    b.box(0, 0.94, 0, 3.4, 0.07, 1, TOP_WOOD);
    b.box(0, 0, -0.1, 3.2, 0.94, 0.7, { hex: 0x4b545c });
    b.panel(0, 1.25, -0.6, 3.4, 1.5, { uv: ART.pegs });
    for (const at of [-1.1, 0, 1.1]) {
      strut(b, [at, 1, -0.4], [at + 0.15, 1.6, -0.3], 0.04, DARK, 3);
      strut(b, [at + 0.15, 1.6, -0.3], [at, 1.62, 0.05], 0.04, DARK, 3);
      b.shining(() => {
        b.tin(at, 1.52, 0.05, 0.13, 0.05, 0.12, { ...WARM, glow: 1.7 }, { sides: 8 });
      });
      b.box(at, 1.01, 0.12, 0.3, 0.015, 0.24, { hex: 0x1f7a4a });
      b.box(at + 0.4, 1.01, -0.1, 0.22, 0.17, 0.26, { hex: 0x2f4a63 });
    }
  });
}

function pool(b: PlaceBuilder): void {
  const { x, z, wide, long, rim, deep } = POOL;
  b.at(x, 0, z, 0, () => {
    const side: Paint = { hex: 0x2f6f8c };
    const tile: Paint = { hex: 0x63c4d8, glow: 1.12 };
    const [hx, hz] = [wide / 2, long / 2];
    // Outside in panels with ribs, inside in the blue of every pool.
    for (let i = 0; i < 4; i += 1) {
      const [half, out] = i % 2 === 0 ? [hx, hz] : [hz, hx];
      b.at(0, 0, 0, (i * Math.PI) / 2, () => {
        b.panel(0, 0, out + 0.12, half * 2 + 0.24, rim, side);
        for (let k = -half; k <= half + 0.01; k += (half * 2) / Math.round(half * 2))
          b.box(k, 0, out + 0.15, 0.09, rim, 0.08, STEEL);
        b.box(0, rim - 0.06, out + 0.06, half * 2 + 0.4, 0.1, 0.26, WHITE);
        b.quad([half, deep, out], [-half, deep, out], [-half, rim, out], [half, rim, out], tile);
      });
    }
    b.quad([-hx, deep, hz], [hx, deep, hz], [hx, deep, -hz], [-hx, deep, -hz], { uv: ART.pool, glow: 1.1 }); // prettier-ignore
    b.shining(() => {
      for (const at of [-1.8, 0, 1.8])
        ball(b, -hx + 0.03, 0.75, at, [0.02, 0.09, 0.09], { hex: 0xeffcff, glow: 1.8 }, 7, 5);
    });
    // Steps up to the rim, and the box with the stick on it.
    for (const k of [0, 1]) b.box(hx + 0.75 - k * 0.28, k * 0.28, 0, 0.6, 0.28, 1.3, TIMBER);
    b.box(hx + 0.3, 0.56, 1.1, 0.16, 0.62, 0.16, DARK);
    b.box(hx + 0.3, 1.18, 1.1, 0.34, 0.09, 0.42, { hex: 0xf4b52c });
    strut(b, [hx + 0.3, 1.27, 1.1], [hx + 0.24, 1.42, 1.1], 0.03, DARK);
  });
}

function rigs(b: PlaceBuilder): void {
  RIGS.z.forEach((z, i) => {
    b.at(RIGS.x, 0, z, Math.PI / 2, () => {
      const red: Paint = { hex: i === 0 ? 0xc23b32 : 0x2f6fa8 };
      b.box(0, 0.05, 0.5, 0.7, 0.1, 2, IRON);
      b.box(0, 0.3, 0, 0.56, 0.14, 0.62, red);
      b.quad([-0.28, 0.4, -0.24], [0.28, 0.4, -0.24], [0.24, 1.2, -0.48], [-0.24, 1.2, -0.48], red);
      b.quad([0.28, 0.4, -0.3], [-0.28, 0.4, -0.3], [-0.24, 1.2, -0.56], [0.24, 1.2, -0.56], DARK);
      for (const s of [-1, 1]) b.box(s * 0.31, 0.15, 0.02, 0.07, 0.42, 0.66, DARK);
      strut(b, [0, 0.15, 1.1], [0, 0.86, 0.86], 0.07, IRON);
      for (let k = 0; k < 10; k += 1) {
        const on = (j: number): Point => {
          const a = (j / 10) * Math.PI * 2;
          return [Math.sin(a) * 0.17, 0.94 + Math.cos(a) * 0.16, 0.8 - Math.cos(a) * 0.06];
        };
        strut(b, on(k), on(k + 1), 0.035, DARK, 3);
      }
      b.box(0, 0.93, 0.82, 0.3, 0.05, 0.03, DARK);
      const at = RIGS.screen - RIGS.x;
      b.box(0, 0.76, at + 0.06, 2.66, 1.34, 0.1, DARK);
      b.box(0, 0, at + 0.1, 0.3, 0.8, 0.12, DARK);
      b.at(0, 0, at, Math.PI, () => {
        b.panel(0, 0.82, 0.012, 2.5, 1.2, { hex: 0x8fc9e8, glow: 1.2 });
        // The other screen shows a still, and nobody at its wheel.
        if (i > 0) b.panel(0, 0.82, 0.02, 2.5, 1.2, { uv: ART.race, glow: 1.2 });
      });
    });
  });
  // A couch to wait on, out of the way between the seats and the gym.
  b.at(8.6, 0, 27.4, 2.9, () => {
    const cloth: Paint = { hex: 0x4a6b5c };
    b.box(0, 0.12, 0, 2, 0.32, 0.85, cloth);
    b.box(0, 0.4, -0.36, 2, 0.45, 0.2, cloth);
    for (const s of [-1, 1]) b.box(s * 0.98, 0.12, 0, 0.2, 0.52, 0.85, cloth);
    b.box(-0.45, 0.44, 0.05, 0.4, 0.13, 0.4, { hex: 0xf0b53a });
  });
}

function gym(b: PlaceBuilder): void {
  const { x, lift, bag } = GYM;
  b.quad([x - 1.9, 0.015, bag + 1.7], [x + 2.7, 0.015, bag + 1.7], [x + 2.7, 0.015, lift - 2], [x - 1.9, 0.015, lift - 2], { uv: ART.rubber }); // prettier-ignore
  b.at(x + 0.55, 0, lift, 0, () => {
    b.box(-0.55, 0.38, 0, 1.3, 0.1, 0.32, { hex: 0xc23b32 });
    for (const s of [-1, 1]) b.box(-0.55 + s * 0.5, 0, 0, 0.08, 0.38, 0.4, IRON);
    for (const s of [-1, 1]) {
      b.box(0.08, 0, s * 0.62, 0.08, 1.9, 0.08, IRON);
      b.box(0, 1, s * 0.62, 0.2, 0.06, 0.06, IRON);
      b.box(0.08, 0, s * 0.62, 0.7, 0.07, 0.08, IRON);
    }
    b.box(0.08, 1.86, 0, 0.07, 0.07, 1.3, IRON);
  });
  b.box(x + 0.4, 3.1, bag, 0.1, 0.1, 1.6, IRON);
  for (const s of [-1, 1]) strut(b, [x + 0.4, 3.15, bag + s * 0.7], [HALF_W, 3.9, bag + s * 0.7], 0.07, IRON); // prettier-ignore
  b.at(HALF_W - 0.4, 0, lift + 1.9, -Math.PI / 2, () => {
    for (const up of [0.35, 0.8]) {
      b.box(0, up, 0, 1.5, 0.05, 0.35, IRON);
      for (let i = 0; i < 4; i += 1) {
        const at = -0.56 + i * 0.37;
        for (const s of [-1, 1])
          ball(b, at + s * 0.1, up + 0.12, 0, [0.05, 0.08, 0.08], DARK, 6, 4);
        strut(b, [at - 0.1, up + 0.12, 0], [at + 0.1, up + 0.12, 0], 0.03, STEEL, 3);
      }
    }
    for (const s of [-1, 1]) b.box(s * 0.74, 0, 0, 0.06, 0.95, 0.35, IRON);
  });
}

function stage(b: PlaceBuilder): void {
  const { z, deep, wide, high } = STAGE;
  b.box(0, 0, z, wide, high, deep, { hex: 0x3a3f45 });
  b.box(0, high, z, wide, 0.03, deep, TOP_WOOD);
  b.box(0, 0, z - deep / 2 - 0.3, 1.6, high / 2, 0.6, TOP_WOOD);
  b.shining(() => {
    b.at(0, 0, z - deep / 2, Math.PI, () => {
      b.panel(0, high - 0.09, 0.02, wide, 0.05, { ...WARM, glow: 1.8 });
    });
  });
  b.at(0, 0, DEEP - 0.15, Math.PI, () => {
    b.box(0, 1.55, -0.02, 6.2, 3.55, 0.12, DARK);
    b.shining(() => {
      b.panel(0, 1.62, 0.05, 6, 3.38, { uv: ART.slide, glow: 1.25 });
    });
    b.panel(-7.6, 2.2, 0.04, 3.4, 0.64, { uv: ART.founders });
    b.panel(7.4, 1.4, 0.04, 1.5, 2, { uv: ART.poster });
    b.panel(9.2, 1.4, 0.04, 1.5, 2, { uv: ART.posterTwo });
  });
  for (const s of [-1, 1]) {
    b.box(s * (wide / 2 - 0.4), high, z + 1.5, 0.55, 1.5, 0.5, DARK);
    b.at(s * 3.5, TOP - 0.7, z - 3.4, s * 0.3, () => {
      b.tin(0, 0, 0, 0.11, 0.16, 0.34, DARK, { sides: 8 });
      b.shining(() => {
        b.tin(0, -0.02, 0, 0.1, 0.1, 0.02, { ...WARM, glow: 2 }, { sides: 8, under: { ...WARM, glow: 2 } }); // prettier-ignore
      });
    });
  }
  for (const row of ROWS) b.box(0, 0.38, row, 6.4, 0.07, 0.4, TOP_WOOD);
  for (const row of ROWS) for (const x of [-2.9, 0, 2.9]) b.box(x, 0, row, 0.08, 0.38, 0.36, DARK);
}
/** Where the benches before the stage are. */
const ROWS = Object.freeze([34.2, 35.9] as const);

function kitchen(b: PlaceBuilder): void {
  b.at(LUNCH.x, 0, LUNCH.z, -Math.PI / 2, () => {
    b.box(0, 0, 0, 5.6, 0.98, 0.9, { hex: 0x2f8f86 });
    b.box(0, 0.98, 0.05, 5.8, 0.06, 1.1, TOP_WOOD);
    for (let i = 0; i < 5; i += 1) {
      const x = -2.1 + i * 1.05;
      b.box(x, 1.04, -0.05, 0.8, 0.1, 0.5, STEEL);
      ball(b, x, 1.12, -0.05, [0.33, 0.09, 0.2], { hex: [0x7fae4a, 0xe9b04a, 0xc4522f, 0xf1e3c0, 0x8a5a34][i] ?? 0xffffff }, 9, 5); // prettier-ignore
    }
    for (let i = 0; i < 5; i += 1) b.tin(2.5, 1.04 + i * 0.025, 0.3, 0.14, 0.14, 0.02, WHITE, { sides: 10 }); // prettier-ignore
    b.panel(0, 0.3, 0.47, 1.9, 0.62, { uv: ART.lunch });
    b.panel(0, 1.4, -1.62, 4.6, 1.5, { uv: ART.shelf });
    for (const x of [-1.6, 0, 1.6]) {
      strut(b, [x, 4.8, 0], [x, 2.6, 0], 0.02, DARK, 3);
      b.shining(() => {
        b.tin(x, 2.35, 0, 0.24, 0.08, 0.26, { hex: 0xffc76a, glow: 1.6 }, { sides: 10 });
      });
    }
  });
  // On the other side of the way in: a board full of what is going on, and a table to meet at.
  b.at(-HALF_W + 0.05, 0, 5, Math.PI / 2, () => {
    b.panel(0, 1.1, 0.02, 3.6, 1.8, { uv: ART.board });
  });
  b.tin(-7.2, 0, 4.4, 0.35, 0.08, 0.06, DARK, { sides: 10 });
  b.tin(-7.2, 0.06, 4.4, 0.05, 0.05, 0.98, IRON, { sides: 6 });
  b.tin(-7.2, 1.04, 4.4, 0.62, 0.62, 0.05, TOP_WOOD, { sides: 14 });
  b.tin(-7.35, 1.09, 4.3, 0.04, 0.045, 0.1, { hex: 0xe4574a }, { sides: 8 });
  // A plant on each side of the door.
  for (const s of [-1, 1]) {
    b.tin(s * 1.8, 0, 0.7, 0.24, 0.3, 0.5, { hex: 0xd9c7a4 }, { sides: 8 });
    for (let i = 0; i < 7; i += 1) {
      const a = i * 2.4;
      strut(b, [s * 1.8, 0.5, 0.7], [s * 1.8 + Math.sin(a) * 0.4, 1.2 + (i % 3) * 0.2, 0.75 + Math.cos(a) * 0.32], 0.1, { hex: 0x4a7a45 }, 3); // prettier-ignore
    }
  }
}

/** Who is there. On a stool one faces the bench, which runs up and down the hall. */
const GUESTS: readonly Role[] = Object.freeze([
  ...BENCHES.flatMap(({ x, z }, k) =>
    SEATS.flatMap((at, i) =>
      [-1, 1]
        // Never everybody at once: some stools are for the player to think are his.
        .filter((s) => (i * 3 + k * 2 + (s > 0 ? 1 : 0)) % 4 !== 0)
        .map((s): Role => ({
          doing: 'serve',
          path: [[x + s * 1.43, z - at]],
          yaw: (-s * Math.PI) / 2,
          isSeated: true,
        })),
    ),
  ),
  { doing: 'watch', path: [[-6.7, 3.6]], yaw: -0.5 },
  { doing: 'watch', path: [[-8, 4.9]], yaw: 1.9 },
  { doing: 'serve', path: [[LUNCH.x + 1, LUNCH.z + 0.8]], yaw: -Math.PI / 2 },
  { doing: 'serve', path: [[LAB.x + 1, LAB.solder + 1.1]], yaw: -Math.PI / 2 },
  { doing: 'watch', path: [[-6.2, 31.8]], yaw: -1.4 },
  ...[-2.4, -1.5, 0.4, 1.4, 2.5].map((x): Role => ({
    doing: 'watch',
    path: [[x, ROWS[0]]],
    yaw: 0,
    isSeated: true,
  })),
  ...[-2, -0.4, 1.9].map((x): Role => ({
    doing: 'watch',
    path: [[x, ROWS[1]]],
    yaw: 0,
    isSeated: true,
  })),
  { doing: 'stroll', path: [[0, 3], [0, 30]], yaw: 0 }, // prettier-ignore
  { doing: 'stroll', path: [[5.2, 28.5], [5.2, 9], [-5.4, 7.2], [-5.4, 24]], yaw: 0 }, // prettier-ignore
] as const);

export function* foundersHall({ host }: SightHost, at: Origin, night: boolean): Building<Hall> {
  const b = new PlaceBuilder(bakeFor(night));
  for (const part of [
    () => {
      shell(b, night);
    },
    frames,
    benches,
    lab,
    pool,
    rigs,
    gym,
    stage,
    kitchen,
  ]) {
    part(b);
    yield;
  }
  const built = b.finish();
  yield;
  const crowd = yield* createCrowd(
    host,
    'founders-people',
    at,
    layOut(at, 0),
    GUESTS,
    undefined,
    undefined,
    'fort',
  );
  yield;
  const watched = { x: at.x, z: at.z + ROWS[0] };
  const plays = [
    createPool(host, at),
    createRace(host, at),
    createLab(host, at),
    createGym(host, at),
    createStage(host, at, () => {
      crowd.laugh(watched.x, watched.z);
    }),
    createLunch(host),
  ];
  const meshes: Mesh[] = [
    ...meshesOf(host, 'founders', built, at),
    ...crowd.meshes,
    ...plays.flatMap((one) => one.meshes),
  ];
  const echo = createEcho(host.mixer, 0.06);
  const murmur = createMurmur(host.mixer, [
    ['ambCafe', 0.7],
    ['worksite', 0.12],
  ]);
  const box = (x: number, z: number, w: number, d: number, high = 3) => solid(at, x, z, w, d, high);
  const posts = Array.from({ length: 7 }, (_, i) => 4 + i * 6);
  const blockers = [
    box(0, -0.5, HALF_W * 2, 1, 9),
    box(0, DEEP + 0.5, HALF_W * 2, 1, 9),
    box(-HALF_W - 0.5, DEEP / 2, 1, DEEP, 9),
    box(HALF_W + 0.5, DEEP / 2, 1, DEEP, 9),
    ...posts.flatMap((z) => [box(-6, z, 0.3, 0.3, 5), box(6, z, 0.3, 0.3, 5)]),
    ...BENCHES.map(({ x, z }) => box(x, z, 3.2, BENCH_LONG, 1.7)),
    box(LAB.x, LAB.printers, 1.1, 4.5),
    box(LAB.x, LAB.laser, 1.3, 2.1),
    box(LAB.x, LAB.solder, 1.1, 3.5),
    box(POOL.x, POOL.z, POOL.wide + 0.4, POOL.long + 0.4, POOL.rim),
    ...RIGS.z.map((z) => box(RIGS.x + 0.8, z, 2.4, 0.8)),
    ...RIGS.z.map((z) => box(RIGS.screen, z, 0.4, 2.7)),
    box(8.6, 27.4, 2.3, 1.3, 0.9),
    box(GYM.x + 0.4, GYM.lift, 1.7, 1.4),
    box(GYM.x + 0.4, GYM.bag, 0.5, 0.5),
    box(HALF_W - 0.4, GYM.lift + 1.9, 0.5, 1.6),
    ...ROWS.map((z) => box(0, z, 6.4, 0.6, 1)),
    box(LUNCH.x, LUNCH.z, 1.2, 5.8),
    box(-7.2, 4.4, 1.2, 1.2, 1.2),
  ];
  const isOnStage = (x: number, z: number): boolean =>
    Math.abs(x - at.x) < STAGE.wide / 2 && Math.abs(z - at.z - STAGE.z) < STAGE.deep / 2;

  return {
    meshes,
    light: { sky: 2.5, sun: 0.5 },
    farM: 60,
    room: {
      id: 'founders-inc',
      floorAt: (x, z) =>
        isOnStage(x, z)
          ? at.y + STAGE.high
          : Math.abs(x - at.x) < 0.8 && Math.abs(z - at.z - STAGE.z + STAGE.deep / 2 + 0.3) < 0.32
            ? at.y + STAGE.high / 2
            : at.y,
      blockers,
      armClear: (from, to) =>
        armThrough(
          from,
          to,
          (x, y, z) =>
            Math.abs(x - at.x) < HALF_W - 0.3 &&
            z - at.z > 0.25 &&
            z - at.z < DEEP - 0.3 &&
            y > at.y + 0.15 &&
            y < at.y + TOP - 0.5,
        ),
    },
    exits: [{ x: at.x, z: at.z, headingRad: Math.PI, door: 0 }],
    get inSeat(): boolean {
      return plays.some((one) => one.isOn);
    },
    get isSteering(): boolean {
      return plays.some((one) => one.isOn);
    },
    step(now): void {
      murmur.start();
      echo(now);
      crowd.step(now);
      for (const one of plays) one.step(now, now.x - at.x, now.z - at.z);
    },
    offer(now): Spot | null {
      const [x, z] = [now.x - at.x, now.z - at.z];
      const busy = plays.find((one) => one.isOn);
      if (busy !== undefined) return busy.offer(x, z);
      for (const one of plays) {
        const spot = one.offer(x, z);
        if (spot !== null) return spot;
      }
      return null;
    },
    leave(): void {
      murmur.stop();
      for (const one of plays) one.stop();
    },
  };
}
