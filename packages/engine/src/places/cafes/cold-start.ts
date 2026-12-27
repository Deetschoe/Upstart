/** Cold Start: one long counter, five tables, and nobody here is just having a coffee. */

import type { CafePlan } from '../cafe-plan.js';
import { LATTE } from '../catalogue.js';
import { WARM, type RoomKit } from '../room-kit.js';

const WIDTH = 10;
const DEPTH = 9.6;
const HEIGHT = 3.5;
const COUNTER_Z = 7.1;

/** Two tables kept free, both with the room in front of them rather than a wall. */
const TABLES = [
  { x: 2.2, z: 2.62 },
  { x: -2.75, z: 4.42 },
] as const;

function furnish(kit: RoomKit): void {
  const { b, wood } = kit;
  const brick = { region: 'brick' } as const;
  const cream = { hex: 0xf3e4c8 };
  const green = 0x2b5550;

  kit.onWall('west', () => {
    b.tiledPanel(0, 0, 0, DEPTH, HEIGHT, 1, brick);
    kit.poster(-1.1, 1.35, 'posterFog');
    kit.poster(-0.1, 1.35, 'posterMeetup');
    kit.poster(0.9, 1.35, 'posterAgents');
    // A shelf of plants, trailing. Not behind the armchair, where the camera would be in it.
    b.box(1.78, 1.7, 0.12, 0.9, 0.04, 0.24, { region: 'wood' });
    for (const x of [1.52, 2.04]) {
      b.tin(x, 1.74, 0.13, 0.07, 0.09, 0.15, { hex: 0xd97b4f }, { sides: 7 });
      kit.leaves(x, 1.86, 0.14, 0.32, 6);
    }
  });
  kit.onWall('east', () => {
    b.tiledPanel(0, 0, 0, DEPTH, HEIGHT, 1, cream);
    b.box(0, 0.95, 0.02, DEPTH, 0.06, 0.05, { hex: green });
    b.tiledPanel(0, 0, 0.012, DEPTH, 0.95, 1, { hex: green });
    // The bookshelf: read by nobody, photographed by everybody.
    b.box(-0.2, 0, 0.17, 2.1, 0.1, 0.34, { region: 'wood', hex: 0xb98a62 });
    b.box(-0.2, 0.1, 0.16, 2.1, 0.66, 0.32, { region: 'wood', hex: 0xb98a62 }, { region: 'books' });
    b.box(
      -0.2,
      0.76,
      0.16,
      2.1,
      0.66,
      0.32,
      { region: 'wood', hex: 0xb98a62 },
      { region: 'books' },
    );
    b.tin(-0.9, 1.42, 0.16, 0.08, 0.1, 0.16, { hex: 0xf3e4c8 }, { sides: 7 });
    kit.leaves(-0.9, 1.54, 0.16, 0.4, 7);
    b.box(0.35, 1.42, 0.16, 0.34, 0.24, 0.05, { hex: 0xd9b25c }, { region: 'posterCofounder' });
    kit.poster(2.1, 1.4, 'posterCofounder');
    b.panel(-2.5, 1.45, 0.02, 0.44, 0.44, { region: 'noteOne' });
    b.panel(-1.98, 1.38, 0.02, 0.4, 0.4, { region: 'noteTwo' });
  });
  kit.solid(WIDTH / 2 - 0.36, 3.55, WIDTH / 2, 5.7);

  kit.onWall('back', () => {
    b.tiledPanel(0, 0, 0, WIDTH, 1.6, 1, { region: 'tile' });
    b.tiledPanel(0, 1.6, 0, WIDTH, HEIGHT - 1.6, 1, { hex: green });
    b.box(0, 1.6, 0.02, WIDTH, 0.05, 0.05, { region: 'wood' });
    // The menu is the brightest thing in the room, because it is what you came in to read.
    b.box(0.35, 1.78, 0.03, 2.62, 1.64, 0.05, { region: 'wood', hex: 0x9b7048 });
    b.panel(0.35, 1.8, 0.065, 2.56, 1.6, { art: 'menu', glow: 1.05 });
    for (const [x, region] of [
      [-2.6, 'jars'],
      [3.3, 'jars'],
    ] as const) {
      for (const y of [1.78, 2.4]) {
        b.box(x, y, 0.15, 2.3, 0.05, 0.3, { region: 'wood' });
        kit.goods(x, y + 0.05, 0.14, 2.2, 0.27, 0.2, { region });
      }
    }
    // Back bar.
    b.at(0.2, 0, 0.32, 0, () => {
      kit.counter(7.4, 0.55, 0.92, { hex: 0x6f4c33 }, 0xe9e2d2);
      for (let i = 0; i < 6; i += 1) {
        b.box(-3 + i * 1.2, 0.18, 0.28, 1.08, 0.58, 0.02, { hex: 0x845c3f });
        b.box(-3 + i * 1.2, 0.66, 0.3, 0.2, 0.025, 0.03, { hex: 0xd9b25c });
      }
      for (let i = 0; i < 5; i += 1) kit.cup(2.2 + i * 0.13, 0.93, 0, 0xf6f1e4);
      for (let i = 0; i < 5; i += 1) kit.cup(2.2 + i * 0.13, 1.02, 0, 0xe0a458);
      // Drip towers. They have been going since the seed round.
      for (const x of [-2.6, -2.25]) {
        b.box(x, 0.93, 0, 0.2, 0.03, 0.2, { region: 'wood' });
        b.tin(x, 0.96, 0, 0.07, 0.05, 0.14, { hex: 0x5a3a26 }, { sides: 8 });
        b.tin(x, 1.14, 0, 0.03, 0.08, 0.1, { hex: 0xf6f1e4 }, { sides: 8 });
      }
    });
  });
  kit.solid(-3.9, DEPTH - 0.62, 3.6, DEPTH);

  // The counter. Customers on local +z, which is towards the door.
  b.at(0.3, 0, COUNTER_Z, Math.PI, () => {
    kit.counter(6, 0.7, 1.08, { region: 'wood', hex: 0xa87a52 }, 0xf0e8d8);
    for (let i = 0; i < 9; i += 1) {
      b.box(-2.7 + i * 0.675, 0.12, 0.36, 0.56, 0.84, 0.03, {
        hex: i % 2 === 0 ? green : 0x356660,
      });
    }
    // Espresso machine, with the group heads on the barista's side.
    b.at(1.3, 1.09, -0.05, 0, () => {
      b.box(0, 0.08, 0, 0.9, 0.36, 0.42, { hex: 0xd8473a });
      b.box(0, 0, 0, 0.82, 0.08, 0.36, { hex: wood.dark });
      b.box(0, 0.44, 0, 0.94, 0.03, 0.46, { hex: wood.chrome });
      b.box(0, 0.2, 0.215, 0.6, 0.12, 0.01, { hex: wood.chrome });
      for (const x of [-0.3, -0.1, 0.1, 0.3]) kit.cup(x, 0.47, 0);
      b.tin(0.62, 0, 0, 0.08, 0.1, 0.34, { hex: wood.dark }, { sides: 8 });
      b.tin(0.62, 0.34, 0, 0.07, 0.11, 0.16, { hex: 0x5a3a26 }, { sides: 8 });
    });
    // The pastry case.
    b.at(-1.85, 1.09, 0, 0, () => {
      b.box(0, 0, 0, 1.5, 0.05, 0.5, { hex: wood.dark });
      b.box(0, 0.05, 0, 1.46, 0.16, 0.44, { hex: 0xf6ead2 }, { region: 'pastry', glow: 1 });
      b.box(0, 0.23, 0, 1.46, 0.16, 0.4, { hex: 0xf6ead2 }, { region: 'pastry', glow: 1 });
      b.box(0, 0.41, 0, 1.5, 0.04, 0.46, { hex: 0xd9b25c });
    });
    kit.till(0.05, 1.09, 0, 0);
    b.at(0.55, 1.09, 0.2, 0, () => {
      b.tin(0, 0, 0, 0.05, 0.06, 0.15, { hex: 0xcfe6ea }, { sides: 8, top: { hex: 0x69b578 } });
    });
    b.panel(0.05, 0.4, 0.38, 0.4, 0.4, { region: 'noteThree' });
  });
  kit.solid(-2.75, COUNTER_Z - 0.4, 3.35, COUNTER_Z + 0.4);

  const seatHex = 0xd97b4f;
  // The player's two tables.
  for (const { x, z } of TABLES) {
    kit.table(x, z, { w: 1.15, d: 0.72 });
    kit.chair(x, z - 0.67, 0, 0xe0a458);
    kit.chair(x, z + 0.67, Math.PI, seatHex);
    kit.cup(x + 0.42, 0.755, z + 0.12);
  }
  // Everybody else's.
  kit.table(3.2, 4.9, { w: 0.8, d: 0.8 });
  kit.chair(2.5, 4.9, Math.PI / 2, seatHex);
  kit.laptop(3.05, 0.755, 4.9, Math.PI / 2, 0x5a6270);
  kit.cup(3.35, 0.755, 5.18);
  kit.cup(3.42, 0.755, 5.06);
  kit.table(-3.75, 6.1, { w: 0.8, d: 0.8 });
  kit.chair(-3.75, 5.42, 0, seatHex);
  kit.laptop(-3.75, 0.755, 5.98, 0);
  kit.cup(-3.45, 0.755, 6.2, 0xe0a458);

  // The window end: a rug and two armchairs that swallow founders whole.
  b.quad([-4.5, 0.012, 2.9], [-1.7, 0.012, 2.9], [-1.7, 0.012, 0.75], [-4.5, 0.012, 0.75], {
    region: 'rug',
  });
  for (const [x, yaw] of [
    [-4.1, Math.PI / 2],
    [-2.1, -Math.PI / 2],
  ] as const) {
    kit.armchair(x, 1.8, yaw, 0x4f7d86, 0xe0a458);
  }
  b.tin(-3.1, 0, 1.8, 0.05, 0.05, 0.42, { hex: wood.dark });
  b.tin(-3.1, 0.42, 1.8, 0.33, 0.33, 0.04, { region: 'white', hex: 0xb98a62 }, { sides: 12 });
  kit.solid(-3.36, 1.54, -2.84, 2.06, 0.46);
  kit.cup(-3.2, 0.46, 1.72);
  b.box(-2.98, 0.46, 1.88, 0.22, 0.03, 0.16, { hex: 0xc2574a });

  kit.plant(4.4, 0.75, 1.25, 0xd97b4f);
  kit.plant(-4.5, 7.4, 1.15, 0xf3e4c8);
  kit.plant(4.45, 8.2, 1.35, 0x4c9aa8);

  // Either side of the menu, which has to be read from the door and from every chair.
  for (const x of [-1.95, 2.65]) kit.pendant(x, COUNTER_Z - 0.1, 2.18, 0xe0a458);
  kit.pendant(2.2, 2.6, 2.05, green);
  kit.pendant(-2.75, 4.4, 2.05, green);
  kit.pendant(3.2, 4.9, 2.05, green);
  // Beams.
  for (const z of [2.2, 4.8]) {
    b.box(0, HEIGHT - 0.24, z, WIDTH, 0.24, 0.2, { region: 'wood', hex: 0x9b7048 });
  }
  kit.bulbs([-4.9, 3.05, 0.4], [4.9, 3.05, 0.4], 0.1);

  kit.shopfront(brick);
  kit.ceiling(0xe9dcc2);
  kit.floor(2, { region: 'wood' });
}

export const CAFE_PLAN: CafePlan = Object.freeze({
  id: 'cafe',
  name: 'Cold Start',
  size: Object.freeze({ width: WIDTH, depth: DEPTH, height: HEIGHT }),
  ambient: [0.5, 0.43, 0.36] as const,
  lamps: Object.freeze([
    { x: -1.7, y: 2.2, z: COUNTER_Z - 0.2, reachM: 1.7, power: 0.62, tint: WARM },
    { x: 0.3, y: 2.2, z: COUNTER_Z - 0.2, reachM: 1.7, power: 0.62, tint: WARM },
    { x: 2.3, y: 2.2, z: COUNTER_Z - 0.2, reachM: 1.7, power: 0.62, tint: WARM },
    { x: 2.2, y: 2.1, z: 2.6, reachM: 1.6, power: 0.7, tint: WARM },
    { x: -2.75, y: 2.1, z: 4.4, reachM: 1.6, power: 0.7, tint: WARM },
    { x: 3.2, y: 2.1, z: 4.9, reachM: 1.6, power: 0.7, tint: WARM },
    { x: 0, y: 2.2, z: 0.4, reachM: 2.2, power: 0.4, tint: [0.9, 0.95, 1] as const },
  ]),
  counter: Object.freeze({ x: 0.2, z: COUNTER_Z - 0.95, reachM: 1.9 }),
  counterPrompt: 'to order at the counter',
  staff: Object.freeze([
    {
      id: 'barista',
      x: 0.3,
      z: COUNTER_Z + 0.85,
      headingRad: Math.PI,
      says: Object.freeze([
        'Welcome to Cold Start. The pour-over takes four minutes. Yes, that is the name.',
        'You can sit anywhere. The table by the plug is in a stealth round.',
        'Somebody asked for the Wi-Fi in a system prompt. I respect it.',
      ]),
    },
  ] as const),
  guests: Object.freeze([
    { id: 'nightCoder', x: 2.5, z: 4.9, headingRad: Math.PI / 2, seated: true },
    { id: 'stealthFounder', x: -3.75, z: 5.42, headingRad: 0, seated: true },
    // At the far end of the counter: any nearer and Circle talks to her instead of ordering.
    { id: 'promptPoet', x: -2.5, z: 6.05, headingRad: 0.3 },
  ] as const),
  tagline: 'Order here. Sit anywhere. Ship something.',
  menu: Object.freeze([
    { item: 'coffee', name: 'Drip coffee', line: 'It was brewed today. We checked.', price: 4 },
    LATTE,
    {
      item: 'coffee',
      name: 'Oat flat white',
      line: 'Notes of cedar, citrus and Series B.',
      price: 7,
    },
    {
      item: 'food',
      art: 'bun',
      name: 'Morning bun',
      line: 'Load-bearing for the whole neighbourhood.',
      price: 6,
    },
    {
      item: 'food',
      art: 'toast',
      name: 'Avocado toast',
      line: 'Comes with a comment about mortgages.',
      price: 14,
    },
  ] as const),
  front: Object.freeze({
    width: 8.2,
    body: 0x2b5550,
    trim: 0xf0dfba,
    door: 0x2b5550,
    awning: [0xf3e7cf, 0x2f6b62] as const,
    posts: 1,
    planters: true,
    sign: { ink: '#f7efdd', ground: '#1f3a3a' },
    lettering: 'serif',
  } as const),
  furnish,
});
