/** Fog Lamp: navy boards, brass, a bench down one side, and the lens of a lighthouse at the end. */

import { css, disc, fill, fontOf, SANS, write, type ArtPainter } from '../cafe-art.js';
import type { CafePlan } from '../cafe-plan.js';
import { LATTE } from '../catalogue.js';
import { WARM, type RoomKit } from '../room-kit.js';

const WIDTH = 8.8;
const DEPTH = 10.6;
const HEIGHT = 3.9;

const NAVY = 0x24405c;
const DEEP = 0x18293d;
const BRASS = 0xd9a441;
const CREAM = 0xf2ead8;
const RUST = 0xc65f3c;

/** The counter runs along the left-hand wall, so its middle is a line of x and not of z. */
const COUNTER_X = 2.55;
const COUNTER_Z = 5.5;
const BENCH_TABLES = [3.1, 5.1, 7.1] as const;
const LENS = Object.freeze({ x: -0.3, z: 9.3 });

function lens(kit: RoomKit): void {
  const { b } = kit;
  const { x, z } = LENS;
  const glass = { hex: 0xffe2a0, glow: 1.25 };
  const brass = { hex: BRASS };
  b.tin(x, 0, z, 0.62, 0.55, 0.5, { hex: DEEP }, { sides: 14 });
  b.tin(x, 0.5, z, 0.58, 0.58, 0.06, brass, { sides: 14 });
  // Rings of glass, widest in the middle, with a brass band under each: a Fresnel lens.
  const rings = [0.34, 0.44, 0.5, 0.5, 0.44, 0.34];
  rings.forEach((radius, i) => {
    const y = 0.6 + i * 0.27;
    b.tin(x, y, z, radius, radius - 0.03, 0.22, glass, { sides: 14, top: null });
    b.tin(x, y + 0.22, z, radius + 0.03, radius + 0.03, 0.05, brass, { sides: 14 });
  });
  b.tin(x, 2.22, z, 0.42, 0.06, 0.3, brass, { sides: 14 });
  for (let i = 0; i < 4; i += 1) {
    const angle = Math.PI / 4 + (i * Math.PI) / 2;
    b.box(x + Math.sin(angle) * 0.55, 0.55, z + Math.cos(angle) * 0.55, 0.05, 1.7, 0.05, brass);
  }
  kit.solid(x - 0.6, z - 0.6, x + 0.6, z + 0.6);
}

function counter(kit: RoomKit): void {
  const { b, wood } = kit;
  // Customers on local +z, which is -x in the room: they stand with the bench behind them.
  b.at(COUNTER_X, 0, COUNTER_Z, -Math.PI / 2, () => {
    kit.counter(4.6, 0.7, 1.08, { hex: NAVY }, 0xe9dfc8);
    for (let i = 0; i < 8; i += 1) {
      b.box(-2.02 + i * 0.577, 0.14, 0.36, 0.5, 0.82, 0.03, { hex: i % 2 === 0 ? 0x2d4d6d : NAVY });
    }
    b.box(0, 0.98, 0.37, 4.6, 0.035, 0.04, { hex: BRASS });
    b.at(1.35, 1.09, -0.05, 0, () => {
      b.box(0, 0.08, 0, 0.92, 0.38, 0.42, { hex: BRASS });
      b.box(0, 0, 0, 0.84, 0.08, 0.36, { hex: wood.dark });
      b.box(0, 0.46, 0, 0.96, 0.03, 0.46, { hex: wood.chrome });
      for (const x of [-0.3, -0.1, 0.1, 0.3]) kit.cup(x, 0.49, 0, 0x9fc0cf);
    });
    b.at(-1.45, 1.09, 0, 0, () => {
      b.box(0, 0, 0, 1.3, 0.05, 0.5, { hex: wood.dark });
      b.box(0, 0.05, 0, 1.26, 0.18, 0.44, { hex: CREAM }, { art: 'strip', glow: 1 });
      b.box(0, 0.25, 0, 1.26, 0.18, 0.4, { hex: CREAM }, { art: 'stripTwo', glow: 1 });
      b.box(0, 0.45, 0, 1.3, 0.04, 0.46, { hex: BRASS });
    });
    kit.till(0.1, 1.09, 0, 0);
  });
  kit.solid(COUNTER_X - 0.42, COUNTER_Z - 2.32, COUNTER_X + 0.42, COUNTER_Z + 2.32);
}

function furnish(kit: RoomKit): void {
  const { b } = kit;
  const boards = { region: 'wood', hex: 0x9db4c6 } as const;
  const plaster = { hex: CREAM };

  // Right-hand wall: the bench, and the bay in fog over it.
  kit.onWall('west', () => {
    b.tiledPanel(0, 0, 0, DEPTH, 1.15, 1, boards);
    b.tiledPanel(0, 1.15, 0, DEPTH, HEIGHT - 1.15, 1, plaster);
    b.box(0, 1.13, 0.03, DEPTH, 0.06, 0.06, { hex: BRASS });
    b.box(0.2, 1.36, 0.02, 3.44, 2.19, 0.05, { hex: BRASS });
    b.panel(0.2, 1.4, 0.05, 3.36, 2.1, { art: 'mural', glow: 0.95 });
    kit.poster(3.4, 1.45, 'posterFog', 0.66);
  });
  // The bench. Local x of the wall is z of the room.
  const long = 5.7;
  b.box(-WIDTH / 2 + 0.28, 0, 5.1, 0.56, 0.36, long, boards);
  b.box(-WIDTH / 2 + 0.29, 0.36, 5.1, 0.54, 0.07, long, { hex: RUST });
  b.box(-WIDTH / 2 + 0.07, 0.43, 5.1, 0.12, 0.52, long, { hex: RUST });
  kit.solid(-WIDTH / 2, 5.1 - long / 2, -WIDTH / 2 + 0.5, 5.1 + long / 2, 0.45);
  for (const z of BENCH_TABLES) {
    kit.table(-3.38, z, { w: 0.7, d: 0.74, hex: 0xd8c4a4 });
    kit.seat(-WIDTH / 2 + 0.36, z, Math.PI / 2);
    kit.chair(-2.71, z, -Math.PI / 2, NAVY);
    kit.pendant(-3.38, z, 2.0, BRASS);
  }
  kit.laptop(-3.45, 0.755, 7.1, Math.PI / 2, 0x5a6270);
  kit.cup(-3.18, 0.755, 7.32, 0x9fc0cf);
  kit.cup(-3.2, 0.755, 3.36, 0x9fc0cf);

  // Left-hand wall: the back bar and the menu, behind the counter.
  kit.onWall('east', () => {
    b.tiledPanel(0, 0, 0, DEPTH, 1.5, 1, { region: 'tile', hex: 0xbfd4de });
    b.tiledPanel(0, 1.5, 0, DEPTH, HEIGHT - 1.5, 1, { hex: NAVY });
    // Seen from inside, +x of this wall runs deeper into the room.
    b.box(0.6, 1.7, 0.03, 2.72, 1.72, 0.05, { hex: BRASS });
    b.panel(0.6, 1.73, 0.06, 2.66, 1.66, { art: 'menu', glow: 1.05 });
    for (const y of [1.75, 2.35]) {
      b.box(-1.9, y, 0.15, 1.7, 0.05, 0.3, { region: 'wood' });
      kit.goods(-1.9, y + 0.05, 0.14, 1.6, 0.27, 0.2, { region: 'jars' });
    }
    b.at(0, 0, 0.3, 0, () => {
      kit.counter(5, 0.52, 0.92, { hex: 0x3b2c22 }, 0xe9dfc8);
      for (let i = 0; i < 6; i += 1) kit.cup(-1.9 + i * 0.13, 0.93, 0, 0xf6f1e4);
      for (let i = 0; i < 6; i += 1) kit.cup(-1.9 + i * 0.13, 1.02, 0, 0x9fc0cf);
    });
  });
  kit.solid(WIDTH / 2 - 0.58, DEPTH / 2 - 2.5, WIDTH / 2, DEPTH / 2 + 2.5);
  counter(kit);

  // The end wall is deep blue, so that the lens is the first thing seen from the door.
  kit.onWall('back', () => {
    b.tiledPanel(0, 0, 0, WIDTH, HEIGHT, 1, { hex: NAVY });
    b.box(0, 0, 0.03, WIDTH, 0.16, 0.06, { hex: DEEP });
    kit.poster(2.7, 1.35, 'posterMeetup', 0.8);
    b.box(-2.6, 1.32, 0.02, 0.99, 1.27, 0.05, { hex: BRASS });
    b.panel(-2.6, 1.36, 0.05, 0.9, 1.2, { art: 'poster', glow: 1 });
  });
  lens(kit);
  kit.armchair(-2.1, 9.0, Math.PI * 0.62, 0x35556f, BRASS);
  kit.armchair(1.6, 9.0, -Math.PI * 0.62, 0x35556f, RUST);

  // By the window: a table for two in the light.
  kit.table(2.55, 1.75, { w: 0.74, d: 0.74, hex: 0xd8c4a4 });
  kit.chair(1.88, 1.75, Math.PI / 2, NAVY);
  kit.chair(3.22, 1.75, -Math.PI / 2, NAVY);
  kit.pendant(2.55, 1.75, 2.05, BRASS);
  kit.cup(2.4, 0.755, 1.98, 0x9fc0cf);
  kit.plant(-3.95, 0.75, 1.3, BRASS);
  kit.plant(3.95, 0.6, 1.0, RUST);

  for (const z of [3.9, 5.5, 7.1]) kit.pendant(COUNTER_X - 0.1, z, 2.2, BRASS);
  // Ribs across the ceiling, like the inside of a boat.
  for (const z of [1.8, 3.9, 6, 8.1]) b.box(0, HEIGHT - 0.2, z, WIDTH, 0.2, 0.16, boards);

  kit.shopfront(plaster);
  kit.ceiling(0xdfe4e4);
  kit.floor(2, { region: 'wood', hex: 0xc9b79c });
}

/** The bridge, or as much of it as there is that day. */
const bay: ArtPainter = (c, w, h) => {
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#f0b67a');
  sky.addColorStop(0.45, '#e9d3b4');
  sky.addColorStop(1, '#6f93a8');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  disc(c, '#fff0c8', w * 0.74, h * 0.3, 15);
  c.strokeStyle = '#b4452f';
  c.fillStyle = '#b4452f';
  for (const x of [66, 176]) {
    c.fillRect(x - 5, 26, 4, 94);
    c.fillRect(x + 3, 26, 4, 94);
    for (const y of [34, 54, 74]) c.fillRect(x - 5, y, 12, 4);
  }
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(0, 70);
  c.quadraticCurveTo(34, 62, 66, 27);
  c.quadraticCurveTo(121, 150, 176, 27);
  c.quadraticCurveTo(210, 66, w, 74);
  c.stroke();
  c.fillRect(0, 96, w, 4);
  for (let x = 6; x < w; x += 9) c.fillRect(x, 90, 1, 7);
  // Fog, in banks, over everything below the deck.
  [0.68, 0.78, 0.9].forEach((level, i) => {
    for (let x = -20; x < w + 40; x += 26) {
      disc(c, 'rgba(246,242,233,0.62)', x + i * 11, h * level + Math.sin(x + i) * 5, 24, 0.5);
    }
  });
};

const lampPoster: ArtPainter = (c, w, h, { plan }) => {
  fill(c, css(DEEP), 0, 0, w, h);
  c.fillStyle = 'rgba(255,214,130,0.35)';
  c.beginPath();
  c.moveTo(w * 0.5, 36);
  c.lineTo(0, 14);
  c.lineTo(0, 62);
  c.lineTo(w * 0.5, 36);
  c.lineTo(w, 8);
  c.lineTo(w, 66);
  c.fill();
  c.fillStyle = css(CREAM);
  c.beginPath();
  c.moveTo(w * 0.41, 44);
  c.lineTo(w * 0.59, 44);
  c.lineTo(w * 0.66, 86);
  c.lineTo(w * 0.34, 86);
  c.fill();
  fill(c, css(RUST), w * 0.385, 56, w * 0.23, 10);
  disc(c, '#ffe2a0', w * 0.5, 36, 8);
  write(c, 'LEAVE IT ON', w / 2, h - 12, {
    font: `700 11px ${fontOf(plan)}`,
    colour: css(BRASS),
    align: 'center',
    max: w - 10,
  });
};

const fascia: ArtPainter = (c, w, h, { plan }) => {
  const { ink, ground } = plan.front.sign;
  fill(c, ground, 0, 0, w, h);
  fill(c, css(BRASS), 0, 0, w, 4);
  fill(c, css(BRASS), 0, h - 4, w, 4);
  // A lamp at either end, each throwing its beam at the name.
  for (const side of [-1, 1]) {
    const x = w / 2 + side * 222;
    c.fillStyle = 'rgba(255,214,130,0.25)';
    c.beginPath();
    c.moveTo(x, h / 2);
    c.lineTo(x - side * 150, 8);
    c.lineTo(x - side * 150, h - 8);
    c.fill();
    disc(c, css(BRASS), x, h / 2, 15);
    disc(c, '#fff0c0', x, h / 2, 9);
  }
  write(c, plan.name, w / 2, h / 2 - 5, {
    font: `700 44px ${fontOf(plan)}`,
    colour: ink,
    align: 'center',
    max: 320,
  });
  write(c, 'COFFEE UNTIL IT LIFTS', w / 2, h - 16, {
    font: `600 12px ${SANS}`,
    colour: css(BRASS),
    align: 'center',
  });
};

export const CAFE_PLAN: CafePlan = Object.freeze({
  id: 'fog-lamp',
  name: 'Fog Lamp',
  size: Object.freeze({ width: WIDTH, depth: DEPTH, height: HEIGHT }),
  ambient: [0.5, 0.49, 0.5] as const,
  lamps: Object.freeze([
    { x: LENS.x, y: 1.5, z: LENS.z - 0.7, reachM: 2.6, power: 0.9, tint: WARM },
    ...BENCH_TABLES.map((z) => ({ x: -3.38, y: 2, z, reachM: 1.5, power: 0.6, tint: WARM })),
    ...[3.9, 5.5, 7.1].map((z) => ({ x: 2.3, y: 2.2, z, reachM: 1.6, power: 0.5, tint: WARM })),
    { x: 2.55, y: 2.1, z: 1.75, reachM: 1.5, power: 0.5, tint: WARM },
    { x: 0, y: 2.2, z: 0.5, reachM: 2.4, power: 0.45, tint: [0.9, 0.95, 1] as const },
  ]),
  counter: Object.freeze({ x: COUNTER_X - 0.95, z: COUNTER_Z, reachM: 1.7 }),
  counterPrompt: 'to order at the counter',
  staff: Object.freeze([
    {
      id: 'fogWatcher',
      x: COUNTER_X + 0.8,
      z: COUNTER_Z,
      headingRad: -Math.PI / 2,
      says: Object.freeze([
        'Welcome to Fog Lamp. The lens is real. The lighthouse got a better offer.',
        'A latte is six dollars and the bench is yours until it lifts.',
        'Visibility is two blocks. Same as most roadmaps.',
      ]),
    },
  ] as const),
  guests: Object.freeze([
    { id: 'infraEngineer', x: -4.04, z: 7.1, headingRad: Math.PI / 2, seated: true },
    { id: 'newcomer', x: -2.71, z: 3.1, headingRad: -Math.PI / 2, seated: true },
    { id: 'tourist', x: -0.5, z: 8.05, headingRad: 0.05 },
  ] as const),
  tagline: 'Coffee until it lifts. It does not lift.',
  menu: Object.freeze([
    LATTE,
    { item: 'coffee', name: 'Karl', line: 'Cold brew under a bank of foam.', price: 7 },
    { item: 'coffee', name: 'Low beam', line: 'Half caff. For driving in this.', price: 5 },
    {
      item: 'food',
      art: 'bun',
      name: 'Cinnamon foghorn',
      line: 'You will hear about it all morning.',
      price: 6,
    },
    {
      item: 'food',
      art: 'toast',
      name: 'Harbour toast',
      line: 'Smoked trout, or a very good carrot.',
      price: 13,
    },
  ] as const),
  front: Object.freeze({
    width: 6.4,
    body: DEEP,
    trim: BRASS,
    door: RUST,
    awning: null,
    posts: 2,
    planters: true,
    sign: { ink: '#f8efd9', ground: '#18293d' },
    lettering: 'serif',
  } as const),
  art: Object.freeze({ mural: bay, poster: lampPoster, fascia }),
  furnish,
});
