/**
 * What stands along the back wall of a laboratory besides the freezers, because eleven of them share
 * one building and not all of them can be about what is cold. One bay is as wide as a freezer.
 */

import type { PlaceBuilder } from '../places/place-builder.js';
import type { RoomKit } from '../places/room-kit.js';

const STEEL = 0xb9c1c5;
const DARK = 0x2c2a2b;
const ENAMEL = 0xeef1f0;
const WATER = 0x58b4c9;
const LEAF = 0x5a9e4a;
/** The light plants like, and nobody else. */
const GROW = 0xf08ae0;

export const BAY_M = Object.freeze({ w: 0.86, d: 0.8 });
const { w: W, d: D } = BAY_M;

interface How {
  readonly accent: number;
  readonly random: () => number;
}
type Bay = (b: PlaceBuilder, how: How) => void;

function rack(b: PlaceBuilder, h: number): void {
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      b.box(x * (W / 2 - 0.03), 0, z * (D / 2 - 0.05), 0.04, h, 0.04, { hex: STEEL });
    }
  }
}

/** A tank with a porthole. Something in it is alive, warm, and costs more than the rent. */
const reactor: Bay = (b, { accent, random }) => {
  rack(b, 0.5);
  b.tin(0, 0.3, 0, 0.12, 0.36, 0.22, { hex: STEEL }, { sides: 14, top: null });
  b.tin(0, 0.52, 0, 0.36, 0.36, 1.05, { hex: 0xcdd5d8 }, { sides: 14, top: null });
  b.tin(0, 0.92, 0, 0.368, 0.368, 0.1, { hex: accent }, { sides: 14, top: null });
  b.tin(0, 1.57, 0, 0.36, 0.14, 0.16, { hex: STEEL }, { sides: 14 });
  b.tin(0, 1.73, 0, 0.09, 0.09, 0.26, { hex: accent }, { sides: 8 });
  for (const x of [-0.2, 0.2]) b.box(x, 1.6, 0, 0.03, 0.5, 0.03, { hex: STEEL });
  const brew = random() > 0.5 ? 0xe8b04a : 0xd97a86;
  b.box(0, 1.14, 0.33, 0.24, 0.24, 0.06, { hex: DARK });
  b.panel(0, 1.17, 0.365, 0.18, 0.18, { hex: brew, glow: 1.05 });
  b.box(0.27, 0.6, 0.3, 0.2, 0.26, 0.06, { hex: ENAMEL });
  b.panel(0.27, 0.7, 0.335, 0.14, 0.1, { hex: 0x9fe3b4, glow: 1.1 });
};

/** Four storeys of seedlings under pink light. */
const plants: Bay = (b, { random }) => {
  rack(b, 2);
  for (const y of [0.18, 0.66, 1.14, 1.62]) {
    b.box(0, y, 0, W, 0.05, D - 0.06, { hex: ENAMEL });
    b.box(0, y + 0.4, 0, W - 0.1, 0.025, 0.3, { hex: GROW, glow: 1.25 });
    b.panel(0, y + 0.06, -D / 2 + 0.05, W - 0.08, 0.36, { hex: 0xa85fa8, glow: 0.8 });
    for (let i = 0; i < 10; i += 1) {
      const [x, z] = [((i % 5) - 2) * 0.165, i < 5 ? 0.2 : -0.08];
      const tall = 0.09 + random() * 0.15;
      b.box(x, y + 0.05, z, 0.1, 0.05, 0.1, { hex: 0x4a3a30 });
      b.tin(x, y + 0.1, z, 0.012, 0.07, tall, { hex: LEAF }, { sides: 5 });
    }
  }
};

/** Small striped fish, a few to a tank. They are the only ones here on a fixed schedule. */
const fish: Bay = (b, { accent, random }) => {
  rack(b, 1.95);
  for (const y of [0.3, 0.84, 1.38]) {
    b.box(0, y - 0.05, 0, W, 0.05, D - 0.06, { hex: STEEL });
    for (const x of [-0.215, 0.215]) {
      b.box(x, y, 0.02, 0.4, 0.36, D - 0.16, { hex: WATER, glow: 0.92 });
      b.box(x, y + 0.36, 0.02, 0.41, 0.03, D - 0.14, { hex: accent });
      const front = 0.02 + (D - 0.16) / 2 + 0.004;
      for (let i = 0; i < 3; i += 1) {
        const [fx, fy] = [x - 0.12 + random() * 0.2, y + 0.06 + i * 0.09];
        b.panel(fx, fy, front, 0.07, 0.024, { hex: 0xf4e7b0, glow: 1 });
        b.panel(fx, fy + 0.008, front + 0.002, 0.07, 0.006, { hex: 0x3a4a78, glow: 1 });
      }
    }
  }
};

/** The model everybody has, a head taller than anybody, on a plinth because it was not cheap. */
const helix: Bay = (b, { accent }) => {
  b.box(0, 0, 0, 0.72, 0.4, 0.66, { hex: DARK });
  b.box(0, 0.4, 0, 0.76, 0.03, 0.7, { hex: accent });
  b.tin(0, 0.43, 0, 0.02, 0.02, 1.85, { hex: STEEL }, { sides: 6 });
  const pairs = [0xe8b04a, 0x4fa3c7, 0xc9576a, 0x6fae7c];
  for (let i = 0; i < 17; i += 1) {
    const turn = i * 0.52;
    const y = 0.5 + i * 0.105;
    b.at(0, y, 0, turn, () => {
      b.box(0.14, 0, 0, 0.26, 0.03, 0.035, { hex: pairs[i % 4] ?? accent });
      b.box(-0.14, 0, 0, 0.26, 0.03, 0.035, { hex: pairs[(i + 1) % 4] ?? accent });
      for (const x of [-0.3, 0.3]) {
        b.tin(x, -0.03, 0, 0.055, 0.055, 0.1, { hex: x > 0 ? accent : ENAMEL }, { sides: 7 });
      }
    });
  }
};

/** By what the laboratory is about. The first one is only about what is cold. */
const BAYS: readonly (readonly Bay[])[] = Object.freeze([
  [],
  [reactor, reactor],
  [plants, plants],
  [fish, helix],
  [helix, reactor],
]);

/** How many of the places for freezers are something else in the laboratory with this number. */
export const baysOf = (neighbour: number): readonly Bay[] => BAYS[neighbour % BAYS.length] ?? [];

export function addBay(kit: RoomKit, bay: Bay, x: number, wall: number, how: How): void {
  kit.solid(x - W / 2, wall - D, x + W / 2, wall);
  kit.b.at(x, 0, wall - D / 2, Math.PI, () => {
    bay(kit.b, how);
  });
}
