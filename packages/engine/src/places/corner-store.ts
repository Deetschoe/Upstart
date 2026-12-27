/** Runway Market: everything within reach, including the building kits. */

import { WHITE, type RoomKit, type RoomPlan } from './room-kit.js';
import type { RegionName } from './sheet.js';

const WIDTH = 9;
const DEPTH = 9.6;
const HEIGHT = 3.1;
const COUNTER_X = 2.55;
const COUNTER_Z = 3.1;

const RACK = 0xe8ebe4;

/** A free-standing shelf with goods both ways. Runs along z. */
function gondola(
  kit: RoomKit,
  x: number,
  z: number,
  long: number,
  rows: readonly RegionName[],
): void {
  const { b } = kit;
  for (const yaw of [Math.PI / 2, -Math.PI / 2]) {
    b.at(x, 0, z, yaw, () => {
      b.box(0, 0, 0.2, long, 0.16, 0.4, { hex: 0xc23b32 });
      rows.forEach((region, i) => {
        const y = 0.16 + i * 0.4;
        kit.goods(0, y, 0.15, long - 0.06, 0.3, 0.22, { region });
        b.box(0, y + 0.31, 0.17, long, 0.03, 0.34, { hex: RACK });
        b.panel(0, y + 0.285, 0.345, long, 0.065, { region: 'priceRail' });
      });
    });
  }
  const top = 0.16 + rows.length * 0.4;
  for (const end of [-1, 1]) {
    b.box(x, 0, z + end * (long / 2 + 0.02), 0.8, top + 0.03, 0.04, { hex: 0xc23b32 });
  }
  kit.solid(x - 0.4, z - long / 2 - 0.04, x + 0.4, z + long / 2 + 0.04, 1.4);
}

function cat(kit: RoomKit, x: number, y: number, z: number): void {
  const { b } = kit;
  const ginger = 0xe09a4a;
  b.at(x, y, z, Math.PI + 0.5, () => {
    b.tin(0, 0, 0, 0.13, 0.08, 0.2, { hex: ginger }, { sides: 9 });
    b.tin(0, 0.18, 0.06, 0.075, 0.07, 0.1, { hex: ginger }, { sides: 8 });
    b.box(0, 0.19, 0.125, 0.06, 0.04, 0.03, { hex: 0xfaf0df });
    for (const side of [-1, 1]) {
      b.tin(side * 0.045, 0.27, 0.06, 0.028, 0.003, 0.05, { hex: ginger }, { sides: 4 });
      b.box(side * 0.03, 0.235, 0.13, 0.014, 0.014, 0.01, { hex: 0x2a3a24 });
      b.box(side * 0.05, 0, 0.12, 0.045, 0.05, 0.08, { hex: 0xfaf0df });
    }
    for (let i = 0; i < 5; i += 1) {
      b.box(0.13 + i * 0.045, 0.01, -0.06 + i * 0.03, 0.05, 0.04, 0.045, {
        hex: i === 4 ? 0xfaf0df : i % 2 === 0 ? ginger : 0xc67f35,
      });
    }
  });
}

function furnish(kit: RoomKit): void {
  const { b, wood } = kit;
  const wall = { hex: 0xf4efdc };

  kit.onWall('back', () => {
    b.tiledPanel(0, 0, 0, WIDTH, HEIGHT, 1, wall);
    // Five doors of cold drinks, humming in different keys.
    for (let i = 0; i < 5; i += 1) {
      const x = -2.8 + i * 1.02;
      b.box(x, 0, 0.35, 1, 0.16, 0.7, { hex: wood.dark });
      b.box(x, 0.16, 0.35, 1, 1.9, 0.7, { hex: 0xd3d9da }, { region: 'fridge', glow: 1.12 });
    }
    b.box(-0.76, 2.06, 0.37, 5.12, 0.34, 0.74, { hex: 0x2f6f9c });
    b.panel(-0.76, 2.12, 0.745, 2.4, 0.24, { region: 'priceRail', glow: 1 });
    // The ice-cream chest takes the corner that is left.
    b.box(3.15, 0, 0.45, 1.5, 0.85, 0.75, { hex: 0xfafcfb });
    b.box(3.15, 0.85, 0.45, 1.5, 0.04, 0.75, { hex: 0x9fd6e8 });
    b.box(3.15, 0.3, 0.835, 1.2, 0.34, 0.01, { hex: 0xe889a8 });
    kit.poster(3.1, 1.35, 'posterMeetup', 0.66);
  });
  kit.solid(-WIDTH / 2, DEPTH - 0.84, WIDTH / 2, DEPTH);

  kit.onWall('west', () => {
    b.tiledPanel(0, 0, 0, DEPTH, HEIGHT, 1, wall);
    // Snacks from floor to ceiling. The far end is by the fridges, so it stops short.
    b.at(0.7, 0, 0, 0, () => {
      b.box(0, 0, 0.2, 6, 0.16, 0.4, { hex: 0xc23b32 });
      const rows = ['boxes', 'snacks', 'jars', 'boxes'] as const;
      rows.forEach((region, i) => {
        const y = 0.16 + i * 0.44;
        for (const x of [-1.5, 1.5]) kit.goods(x, y, 0.14, 2.96, 0.33, 0.24, { region });
        b.box(0, y + 0.35, 0.18, 6, 0.03, 0.36, { hex: RACK });
        for (const x of [-1.5, 1.5]) {
          b.panel(x, y + 0.32, 0.365, 3, 0.07, { region: 'priceRail' });
        }
      });
    });
    b.panel(0.6, 2.15, 0.02, 1.7, 0.85, { region: 'storeBoard', glow: 1 });
  });
  kit.solid(-WIDTH / 2, 1.1, -WIDTH / 2 + 0.44, 7.15);

  kit.onWall('east', () => {
    b.tiledPanel(0, 0, 0, DEPTH, HEIGHT, 1, wall);
    // Behind the till: the things you have to ask for.
    b.at(-1.7, 0, 0, 0, () => {
      for (let i = 0; i < 3; i += 1) {
        const y = 1.15 + i * 0.48;
        b.box(0, y, 0.14, 3.2, 0.04, 0.28, { region: 'wood' });
        const region = (['jars', 'cans', 'boxes'] as const)[i] ?? 'cans';
        kit.goods(0, y + 0.04, 0.13, 3.1, 0.3, 0.18, { region });
      }
    });
    kit.poster(1.2, 1.3, 'posterCofounder');
    kit.poster(2.2, 1.3, 'posterFog');
    b.panel(3.1, 1.5, 0.02, 0.4, 0.4, { region: 'noteThree' });
    // Building kits, flat packed, stacked by the door to nowhere.
    for (const [x, y, w] of [
      [1.3, 0, 0.62],
      [2.0, 0, 0.62],
      [1.62, 0.5, 0.62],
    ] as const) {
      b.box(x, y, 0.42, w, 0.48, 0.56, { hex: 0xc49a62 });
      b.box(x, y + 0.2, 0.42, w + 0.01, 0.07, 0.57, { hex: 0x4d8fc7 });
      b.box(x, y + 0.1, 0.705, 0.26, 0.2, 0.004, { hex: 0xf6f1e4 });
      b.box(x, y + 0.3, 0.705, 0.16, 0.08, 0.004, { hex: 0xc23b32 });
    }
  });
  kit.solid(WIDTH / 2 - 0.74, 5.75, WIDTH / 2, 7.2, 1.1);

  // The till runs along the east wall and faces into the shop.
  b.at(COUNTER_X, 0, COUNTER_Z, -Math.PI / 2, () => {
    kit.counter(3, 0.66, 1.02, { hex: 0xc23b32 }, 0xf0e8d8);
    kit.goods(-0.85, 0.12, 0.36, 1.15, 0.36, 0.14, { region: 'snacks' });
    kit.goods(0.85, 0.12, 0.36, 1.15, 0.36, 0.14, { region: 'cans' });
    kit.goods(-0.85, 0.54, 0.36, 1.15, 0.3, 0.12, { region: 'boxes' });
    kit.goods(0.85, 0.54, 0.36, 1.15, 0.3, 0.12, { region: 'jars' });
    kit.till(0.1, 1.03, 0, 0);
    b.panel(0.1, 0.42, 0.345, 0.46, 0.46, { region: 'noteTwo' });
    b.tin(
      -1.1,
      1.03,
      0.1,
      0.09,
      0.09,
      0.24,
      { hex: 0xf2d35b },
      { sides: 9, top: { hex: 0xe2574c } },
    );
    b.tin(
      -0.85,
      1.03,
      0.12,
      0.07,
      0.07,
      0.18,
      { hex: 0x9fd6c4 },
      { sides: 9, top: { hex: 0x69b578 } },
    );
  });
  // Mr. Whiskers, head of security.
  cat(kit, COUNTER_X, 1.04, COUNTER_Z + 1.15);
  kit.solid(COUNTER_X - 0.44, COUNTER_Z - 1.55, COUNTER_X + 0.4, COUNTER_Z + 1.55);

  gondola(kit, -2.0, 4.7, 3.0, ['cans', 'boxes', 'snacks']);
  gondola(kit, 0.1, 5.6, 3.0, ['jars', 'snacks', 'cans']);

  // Fruit by the door, tilted at the customer.
  b.at(-2.9, 0, 1.75, 0, () => {
    b.box(0, 0, 0, 1.6, 0.55, 0.7, { region: 'wood', hex: 0xb98a62 });
    const heaps = [0xe2574c, 0xf0a24b, 0x9bc65a];
    heaps.forEach((hex, i) => {
      for (let k = 0; k < 9; k += 1) {
        const [px, pz] = [-0.68 + i * 0.52 + (k % 3) * 0.15, -0.2 + Math.floor(k / 3) * 0.18];
        b.tin(px, 0.54, pz, 0.035, 0.066, 0.05, { hex }, { sides: 7 });
        b.tin(px, 0.59, pz, 0.066, 0.03, 0.05, { hex }, { sides: 7 });
      }
    });
  });
  kit.solid(-3.7, 1.4, -2.1, 2.1, 0.7);

  // Strip lights, which nobody has ever looked good under.
  for (const x of [-2.1, 1.1]) {
    for (const z of [2.4, 6.2]) {
      b.box(x, HEIGHT - 0.1, z, 0.2, 0.06, 2.2, { hex: 0xffffff, glow: 1.25 });
      b.box(x, HEIGHT - 0.04, z, 0.32, 0.04, 2.3, { hex: 0xdfe3e2 });
    }
  }
  kit.bulbs([4.3, 2.8, 1.4], [4.3, 2.8, 4.9], 0.16);

  kit.shopfront(wall);
  kit.ceiling(0xf0ede2);
  kit.floor(2, { region: 'checker' });
}

export const CORNER_STORE: RoomPlan = Object.freeze({
  id: 'corner-store',
  name: 'Runway Market',
  size: Object.freeze({ width: WIDTH, depth: DEPTH, height: HEIGHT }),
  ambient: [0.55, 0.55, 0.53] as const,
  lamps: Object.freeze([
    { x: -2.1, y: 2.9, z: 2.4, reachM: 2.2, power: 0.5, tint: WHITE },
    { x: 1.1, y: 2.9, z: 2.4, reachM: 2.2, power: 0.5, tint: WHITE },
    { x: -2.1, y: 2.9, z: 6.2, reachM: 2.2, power: 0.5, tint: WHITE },
    { x: 1.1, y: 2.9, z: 6.2, reachM: 2.2, power: 0.5, tint: WHITE },
    { x: -0.4, y: 1.4, z: 8.1, reachM: 1.4, power: 0.28, tint: [0.75, 0.92, 1] as const },
    { x: 3.9, y: 2.6, z: 3.1, reachM: 1.4, power: 0.3, tint: [1, 0.85, 0.6] as const },
  ]),
  counter: Object.freeze({ x: COUNTER_X - 0.95, z: COUNTER_Z, reachM: 1.7 }),
  counterPrompt: 'to shop at the till',
  staff: Object.freeze([
    {
      id: 'grocer',
      x: COUNTER_X + 0.95,
      z: COUNTER_Z,
      headingRad: -Math.PI / 2,
      says: Object.freeze([
        'Runway Market. We extend yours. Eleven dollars at a time.',
        'The building kit does not come with a permit. Nothing here does.',
        'That is Mr. Whiskers. He is head of security and he is post-economic.',
      ]),
    },
  ] as const),
  guests: Object.freeze([
    { id: 'funemployed', x: 1.35, z: 7.7, headingRad: 0.1 },
    { id: 'biohacker', x: -3.2, z: 3.9, headingRad: -Math.PI / 2 },
  ] as const),
  tagline: 'Everything you need, eleven dollars at a time.',
  menu: Object.freeze([
    {
      item: 'food',
      name: 'Counter burrito',
      line: 'Still warm. Do not ask since when.',
      price: 11,
    },
    {
      item: 'food',
      art: 'chips',
      name: 'Family bag of chips',
      line: 'For one founder. No family.',
      price: 5,
    },
    { item: 'drink', name: 'Tall can, hazy', line: 'Hazy like the roadmap.', price: 5 },
    { item: 'coffee', name: 'Canned cold brew', line: 'A 996 in a tin.', price: 6 },
    {
      item: 'building',
      name: 'Building kit',
      line: 'Some assembly. No permit. Do not tell the block.',
      price: 35,
    },
  ] as const),
  front: Object.freeze({
    width: 8.2,
    body: 0xc23b32,
    trim: 0xf6ecd2,
    door: 0xc23b32,
    awning: [0xf8f2df, 0xd8473a] as const,
    posts: 1,
    planters: true,
  } as const),
  furnish,
});
