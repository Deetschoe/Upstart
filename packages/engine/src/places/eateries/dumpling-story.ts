/**
 * The dumpling shop: a dark, warm room that smells of ginger, with its kitchen in a glass box so
 * that nobody has to take anybody's word for it.
 */

import type { CafePlan } from '../cafe-plan.js';
import { css, disc, fill, fontOf, HAND, write, type ArtPainter } from '../cafe-art.js';
import type { Paint } from '../place-builder.js';
import { WARM, WHITE, type RoomKit } from '../room-kit.js';
import { chilliDish, chilliJar, dumpling, flour, steamer, STEAMER_M, steamerLid } from './food.js';

const WIDTH = 9.4;
const DEPTH = 11;
const HEIGHT = 3.6;
const COAL = 0x34302f;
const RED = 0xb3271f;
const WOOD = 0xb9824a;
const LAMP = 0xffdca0;

/** The glass box: it reaches from the back wall to here, and its counter to the wall's end. */
const GLASS_Z = 7.4;
const FOLDING_X = -1.9;
export const FOLDING = Object.freeze({ x: FOLDING_X, y: 0.92, z: GLASS_Z + 0.75 });
/** Stacks on the stove, the tops of which steam. */
export const STACKS = Object.freeze([
  { x: 0.55, z: GLASS_Z + 0.7, high: 5 },
  { x: 1, z: GLASS_Z + 1.05, high: 7 },
  { x: 1.45, z: GLASS_Z + 0.7, high: 4 },
] as const);
export const STOVE_Y = 0.9;

/** Every table: its middle, and which way its chair looks. The player may take any of them. */
export const TABLES = Object.freeze([
  { x: -3.75, z: 1.7, chair: 1 },
  { x: -3.75, z: 3.5, chair: 1 },
  { x: -3.75, z: 5.3, chair: 1 },
  { x: 3.75, z: 1.7, chair: -1 },
  { x: 3.75, z: 3.5, chair: -1 },
] as const);

const steel: Paint = Object.freeze({ hex: 0xaab1b5 });

function kitchen(kit: RoomKit): void {
  const { b } = kit;
  // The wall of the box: red up to the hip, then panes with thin bars, then a red header.
  const [x0, x1] = [-WIDTH / 2, 2.1];
  const middle = (x0 + x1) / 2;
  b.box(middle, 0, GLASS_Z, x1 - x0, 0.86, 0.12, { region: 'wood', hex: 0x8a3a28 });
  b.box(middle, 0.86, GLASS_Z, x1 - x0, 0.05, 0.2, { hex: WOOD });
  b.box(middle, 2.36, GLASS_Z, x1 - x0, 0.5, 0.12, { hex: RED });
  for (let k = 0; k <= 5; k += 1) {
    b.box(x0 + ((x1 - x0) * k) / 5, 0.9, GLASS_Z, 0.045, 1.46, 0.06, { hex: 0x1f1c1b });
  }
  b.at(middle, 0, GLASS_Z - 0.065, Math.PI, () => {
    b.panel(0, 2.38, 0, 1.46, 0.46, { art: 'strip', glow: 1.05 });
  });
  kit.solid(x0, GLASS_Z - 0.1, x1, GLASS_Z + 0.1);
  kit.solid(1.98, GLASS_Z, 2.2, DEPTH);

  // The bench of the folder: boards of finished ones, a bowl of filling, and flour everywhere.
  const f = FOLDING;
  b.box(f.x, 0.82, f.z, 2.8, 0.08, 0.85, { hex: 0xe8d2a6 });
  b.box(f.x, 0, f.z, 2.7, 0.82, 0.75, steel);
  flour(b, f.x, 0.9, f.z + 0.1, 1.1, 0.7);
  b.shining(() => {
    for (let k = 0; k < 24; k += 1) {
      dumpling(b, f.x - 1.24 + (k % 6) * 0.095, 0.912, f.z - 0.26 + Math.floor(k / 6) * 0.1, 0.036, k); // prettier-ignore
    }
  });
  b.box(f.x - 1, 0.9, f.z - 0.11, 0.66, 0.012, 0.5, { hex: 0xc79a5a });
  b.tin(f.x + 0.75, 0.9, f.z + 0.12, 0.1, 0.12, 0.17, { hex: 0xd8dde0 }, { sides: 12, top: { hex: 0xe39c86 } }); // prettier-ignore
  for (let k = 0; k < 5; k += 1) {
    b.tin(f.x + 0.62 + (k % 3) * 0.15, 0.9 + k * 0.002, f.z - 0.24, 0.055, 0.004, 0.055, { hex: 0xf7ecd4 }, { sides: 9, top: { hex: 0xfdf5e2 } }); // prettier-ignore
  }
}

/** The stove with its stacks. */
function stove(kit: RoomKit): void {
  const { b } = kit;
  b.box(1, 0, GLASS_Z + 0.9, 1.7, STOVE_Y - 0.06, 1, { hex: 0x4a5054 });
  b.box(1, STOVE_Y - 0.06, GLASS_Z + 0.9, 1.74, 0.06, 1.04, steel);
  for (const { x, z, high } of STACKS) {
    b.tin(x, STOVE_Y, z, 0.17, 0.05, 0.18, { hex: 0x2a2d30 }, { sides: 12 });
    for (let k = 0; k < high; k += 1) steamer(b, x, STOVE_Y + 0.05 + k * STEAMER_M, z);
    steamerLid(b, x, STOVE_Y + 0.05 + high * STEAMER_M, z);
  }
  b.at(1, 0, GLASS_Z + 0.36, Math.PI, () => {
    for (const x of [-0.45, 0, 0.45]) {
      b.box(x, 0.66, 0, 0.09, 0.09, 0.05, { hex: 0x1d1f21 });
      b.panel(x, 0.55, 0.03, 0.2, 0.05, { hex: 0x5fa8ff, glow: 1.4 });
    }
  });
}

/** A shelf of pans and baskets waiting, and a hood over the stove. */
function shelves(kit: RoomKit): void {
  const { b } = kit;
  b.box(1, 2.45, GLASS_Z + 1, 1.9, 0.5, 1.3, steel);
  b.box(-1.6, 1.55, DEPTH - 0.25, 4.6, 0.05, 0.42, steel);
  for (let k = 0; k < 7; k += 1) {
    const x = -3.5 + k * 0.62;
    for (let n = 0; n < 1 + ((k * 2) % 4); n += 1) steamer(b, x, 1.6 + n * STEAMER_M, DEPTH - 0.26);
  }
  b.box(-1.6, 0, DEPTH - 0.4, 4.8, 0.9, 0.7, steel);
}

function till(kit: RoomKit): void {
  const { b } = kit;
  const [x, z, w] = [3.45, 7.2, 2.4];
  b.at(x, 0, z, Math.PI, () => {
    kit.counter(w, 0.7, 1.05, { region: 'wood', hex: 0x9a4a30 }, 0x2b2725);
    kit.till(0.45, 1.06, 0, 0);
    for (let k = 0; k < 3; k += 1) chilliJar(b, -0.35 - k * 0.15, 1.06, 0.14 - (k % 2) * 0.1);
    steamer(b, -0.9, 1.06, 0.02, { full: 6 });
    b.box(0.02, 1.06, 0.16, 0.12, 0.05, 0.12, { hex: RED });
  });
  kit.solid(x - w / 2, z - 0.36, x + w / 2, z + 0.36);
  // Behind it, tea in tins and a cat that has been waving since they opened.
  b.at(4.66, 0, 9, -Math.PI / 2, () => {
    for (const y of [1.2, 1.65, 2.1]) {
      b.box(0, y, 0.14, 2.8, 0.045, 0.28, { hex: WOOD });
      for (let k = 0; k < 9; k += 1) {
        if ((k + Math.round(y * 4)) % 5 === 0) continue;
        const hex = [0xb3271f, 0x2f5d50, 0xe0b04a, 0x23262a][(k + Math.round(y * 3)) % 4] ?? RED;
        b.tin(-1.2 + k * 0.3, y + 0.045, 0.14, 0.075, 0.2, 0.075, { hex }, { sides: 8, top: { hex: 0xd8c9a4 } }); // prettier-ignore
      }
    }
    const gold = { hex: 0xf0c445 };
    b.at(0.62, 2.145, 0.16, 0, () => {
      b.tin(0, 0, 0, 0.09, 0.15, 0.065, gold, { sides: 8 });
      b.box(0, 0.14, 0, 0.13, 0.11, 0.1, gold);
      for (const side of [-1, 1]) b.box(side * 0.045, 0.25, 0, 0.035, 0.04, 0.03, gold);
      b.box(0.09, 0.13, 0.02, 0.035, 0.16, 0.035, gold);
      b.box(0, 0.12, 0.01, 0.13, 0.02, 0.12, { hex: RED });
    });
  });
}

/** Lamps of ribbed paper, in two sizes. */
function lantern(kit: RoomKit, x: number, z: number, y: number, r: number): void {
  const { b } = kit;
  kit.hung.push({ x, y, z });
  b.box(x, y + r * 1.4, z, 0.02, HEIGHT - y - r * 1.4, 0.02, { hex: 0x1f1c1b });
  const rows: readonly (readonly [number, number])[] = [[0.3, 0], [0.82, 0.32], [1, 0.78], [0.82, 1.24], [0.3, 1.52]]; // prettier-ignore
  rows.slice(1).forEach(([wide, up], k) => {
    const [below, from] = rows[k] ?? [0.3, 0];
    b.tin(x, y + from * r - r * 0.1, z, below * r, wide * r, (up - from) * r, { hex: k % 2 === 0 ? LAMP : 0xffe9c0, glow: 1.18 }, { sides: 12 }); // prettier-ignore
  });
  b.box(x, y - r * 0.16, z, r * 0.62, 0.03, r * 0.62, { hex: RED });
}

function furnish(kit: RoomKit): void {
  const { b } = kit;
  const wall: Paint = { hex: COAL };
  for (const side of ['west', 'east'] as const) {
    kit.onWall(side, () => {
      b.tiledPanel(0, 1.05, 0, DEPTH, HEIGHT - 1.05, 1, wall);
      b.tiledPanel(0, 0, 0, DEPTH, 1.05, 1.4, { region: 'wood', hex: WOOD });
      b.box(0, 1.03, 0.03, DEPTH, 0.06, 0.06, { hex: 0x7d5228 });
    });
  }
  kit.onWall('back', () => {
    b.tiledPanel(0, 0, 0, WIDTH, HEIGHT, 1, { region: 'tile', hex: 0xd3cbbb });
  });
  kit.onWall('east', () => {
    b.panel(-2, 1.35, 0.02, 2.4, 1.5, { art: 'mural', glow: 1 });
  });
  kit.onWall('west', () => {
    b.panel(2.05, 1.35, 0.02, 1.9, 1.19, { art: 'menu', glow: 1 });
  });
}

function tables(kit: RoomKit): void {
  const { b } = kit;
  TABLES.forEach(({ x, z, chair }, n) => {
    kit.table(x, z, { w: 0.9, d: 0.72, hex: 0xe0a868 });
    kit.chair(x + chair * 0.72, z, -chair * (Math.PI / 2), RED);
    // Chilli oil, and chopsticks in their pot, on every one.
    chilliJar(b, x - chair * 0.3, 0.755, z + 0.24);
    b.tin(x - chair * 0.32, 0.755, z - 0.22, 0.03, 0.035, 0.1, { hex: 0x23262a }, { sides: 8 });
    for (let k = 0; k < 4; k += 1) b.box(x - chair * 0.32 + (k - 1.5) * 0.013, 0.8, z - 0.22, 0.007, 0.16, 0.007, { hex: 0xd9ad68 }); // prettier-ignore
    if (n !== 1) return;
    // The one that is taken.
    steamer(b, x + 0.02, 0.757, z - 0.02, { full: 4 });
    chilliDish(b, x + 0.22, 0.757, z + 0.2);
  });
  // The one over the aisle hangs higher than a camera that follows somebody down it.
  for (const [x, z, y, r] of [[-3.7, 1.7, 2, 0.24], [-3.7, 3.5, 2.15, 0.3], [-3.7, 5.3, 2, 0.24], [3.7, 1.7, 2.1, 0.28], [3.7, 3.5, 2, 0.24], [0, 3, 2.96, 0.32]] as const) lantern(kit, x, z, y, r); // prettier-ignore
  kit.plant(-4.3, 6.5, 1.5, 0x23262a);
}

function around(kit: RoomKit): void {
  kit.shopfront({ hex: COAL });
  kit.ceiling(0x2a2726);
  kit.floor(1.6, { region: 'wood', hex: 0xb08a68 });
}

/** Over the glass, where a kitchen would have a picture of the food if it did not have the food. */
const strip: ArtPainter = (c, w, h) => {
  fill(c, css(RED), 0, 0, w, h);
  for (const [k, x] of [34, 92, 150].entries()) {
    c.fillStyle = '#fbf1dc';
    c.beginPath();
    c.moveTo(x - 19, h * 0.78);
    c.quadraticCurveTo(x - 24, h * 0.44, x - 4, h * 0.3);
    c.lineTo(x, h * 0.2);
    c.lineTo(x + 4, h * 0.3);
    c.quadraticCurveTo(x + 24, h * 0.44, x + 19, h * 0.78);
    c.fill();
    c.strokeStyle = '#d5bf95';
    c.lineWidth = 1.6;
    for (const lean of [-10, -4, 4, 10]) {
      c.beginPath();
      c.moveTo(x, h * 0.32);
      c.quadraticCurveTo(x + lean, h * 0.42, x + lean * 1.15, h * 0.62);
      c.stroke();
    }
    if (k === 2) continue;
    disc(c, '#fbf1dc', x + 29, h / 2, 2);
  }
};

/** Hills, a sun, and a basket the size of a house letting go of its cloud. */
const mural: ArtPainter = (c, w, h) => {
  fill(c, '#efe0c0', 0, 0, w, h);
  fill(c, css(RED), 0, 0, w, 7);
  fill(c, css(RED), 0, h - 7, w, 7);
  disc(c, '#d9472f', w * 0.78, h * 0.32, 21);
  c.fillStyle = '#5f7f6a';
  c.beginPath();
  c.moveTo(0, h - 7);
  c.quadraticCurveTo(w * 0.2, h * 0.42, w * 0.44, h * 0.72);
  c.quadraticCurveTo(w * 0.72, h * 0.4, w, h * 0.66);
  c.lineTo(w, h - 7);
  c.fill();
  for (const [x, y, r] of [[96, 60, 17], [118, 46, 21], [143, 58, 18], [128, 30, 13]] as const) {
    disc(c, '#fffaf0', x, y, r);
  } // prettier-ignore
  for (let k = 0; k < 3; k += 1) {
    const y = h - 38 - k * 22;
    fill(c, '#c98f4a', 76, y, 88, 20);
    fill(c, '#8d5d2a', 73, y, 94, 4);
    for (let n = 0; n < 7; n += 1) fill(c, '#dba862', 80 + n * 12, y + 6, 5, 13);
  }
};

const menu: ArtPainter = (c, w, h, { plan }) => {
  fill(c, '#1e1b1a', 0, 0, w, h);
  fill(c, css(RED), 0, 0, w, 32);
  write(c, plan.name, w / 2, 16, {
    font: `700 21px ${fontOf(plan)}`,
    colour: '#ffe9c2',
    align: 'center',
    max: w - 24,
  });
  const step = 26;
  plan.menu.forEach(({ name, price }, k) => {
    const y = 54 + k * step;
    disc(c, css(RED), 18, y, 4);
    write(c, name, 32, y, { font: `600 17px ${HAND}`, colour: '#f6ecd8', max: 170 });
    write(c, String(price), w - 16, y, {
      font: `700 17px ${HAND}`,
      colour: '#ffcf7a',
      align: 'right',
    });
  });
};

export const DUMPLING_STORY: CafePlan = Object.freeze({
  id: 'dumpling-story',
  name: 'Dumpling Story',
  size: Object.freeze({ width: WIDTH, depth: DEPTH, height: HEIGHT }),
  ambient: [0.5, 0.46, 0.42] as const,
  lamps: Object.freeze([
    ...TABLES.map(({ x, z }) => ({ x, y: 1.95, z, reachM: 1.9, power: 0.75, tint: WARM })),
    { x: 0, y: 2.4, z: 3, reachM: 3, power: 0.45, tint: WARM },
    { x: FOLDING_X, y: 2.3, z: GLASS_Z + 1, reachM: 2.8, power: 0.42, tint: WHITE },
    { x: 1, y: 2.3, z: GLASS_Z + 1, reachM: 2.4, power: 0.38, tint: WHITE },
    { x: 3.5, y: 2.2, z: 6.9, reachM: 2.2, power: 0.6, tint: WARM },
  ]),
  counter: Object.freeze({ x: 3.2, z: 6.3, reachM: 1.4 }),
  counterPrompt: 'to order at the counter',
  staff: Object.freeze([
    {
      id: 'grocer',
      x: 3.2,
      z: 8.1,
      headingRad: Math.PI,
      says: Object.freeze([
        'Sit anywhere. The basket finds you.',
        'Bite the side, drink the soup, then the rest. Everybody learns once.',
        'The chilli oil is on the table. So is the water.',
      ]),
    },
  ] as const),
  guests: Object.freeze([
    { id: 'newcomer', x: -3.03, z: 3.5, headingRad: -Math.PI / 2, seated: true },
  ] as const),
  tagline: 'Six to a basket. Mind the soup.',
  menu: Object.freeze([
    {
      item: 'food',
      art: 'dumplings',
      name: 'Soup dumplings',
      line: 'Six, to take with you. Carry them level.',
      price: 12,
    },
    {
      item: 'food',
      art: 'dumplings',
      name: 'Chilli wontons',
      line: 'The red is not a warning. It is a promise.',
      price: 11,
    },
    { item: 'food', art: 'bun', name: 'Pork bun', line: 'A cloud with a middle.', price: 4 },
    { item: 'coffee', name: 'Hot tea', line: 'For afterwards.', price: 3 },
  ] as const),
  hours: Object.freeze([11 * 60, 22 * 60] as const),
  servesAtTable: true,
  front: Object.freeze({
    width: 8.8,
    body: COAL,
    trim: 0x1f1c1b,
    door: RED,
    awning: null,
    posts: 2,
    planters: false,
    bare: true,
    sign: { ink: '#ffe9c2', ground: '#a92c25' },
    lettering: 'hand',
  } as const),
  art: Object.freeze({ strip, mural, menu }),
  furnish,
  furnishMore: Object.freeze([kitchen, stove, shelves, till, tables, around]),
});
