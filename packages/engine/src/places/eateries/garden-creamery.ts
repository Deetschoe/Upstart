/**
 * The ice cream shop on the corner of 20th and Lexington. A small pink room that is always full:
 * the case with every flavour of the day down the middle, the line along one side of it, those
 * who have theirs along the other, and dogs all over the wall.
 *
 * Who is in the line is `valencia/scoops-room.ts`. This is the room they stand in, and it keeps
 * a way free from the door to the case for whoever is let through.
 */

import { ball, lathe } from '../../sights/shapes.js';
import { drawPolaroids } from '../../valencia/polaroids.js';
import type { CafePlan } from '../cafe-plan.js';
import { css, disc, fill, fontOf, HAND, pill, write, type ArtPainter } from '../cafe-art.js';
import type { Ware } from '../catalogue.js';
import type { Paint, PlaceBuilder } from '../place-builder.js';
import { WARM, type RoomKit } from '../room-kit.js';
import { FLAVOURS, type Flavour, type FlavourId } from './flavours.js';
import { toned } from './food.js';

const WIDTH = 8;
const DEPTH = 9;
const HEIGHT = 3.5;
const MELON = 0xe4545c;
const BLUSH = 0xf9d8d0;
const MILK = 0xfdf6ea;
const LEAF = 0x3f8f63;
const WAFER = 0xd9a35c;

/** Its customers stand on the side of the door. */
export const CASE = Object.freeze({ x: -0.5, z: 5.4, w: 5.4, d: 0.86 });
const HIGH = 0.98;
const TUBS = Object.freeze({ across: 7, stepM: 0.5, x: 0.55 });

/** The line indoors, from the one at the case back to the one in the door. */
export const QUEUE: readonly { readonly x: number; readonly z: number }[] = Object.freeze([
  { x: 1.45, z: 4.5 },
  { x: 2.15, z: 4.35 },
  { x: 2.85, z: 4.15 },
  { x: 3.4, z: 3.6 },
  { x: 3.42, z: 2.9 },
  { x: 3.35, z: 2.2 },
  { x: 2.95, z: 1.55 },
  { x: 2.25, z: 1.2 },
  { x: 1.5, z: 1.05 },
]);
/** The bench under the dogs, and who stands about with a cone. */
export const BENCH = Object.freeze({ x: -3.62, seats: [1.5, 2.25, 3.05] as const, y: 0.46 });
export const EATING: readonly { readonly x: number; readonly z: number; readonly turn: number }[] =
  Object.freeze([
    { x: -2.15, z: 2.7, turn: -2.2 },
    { x: -2.75, z: 3.45, turn: 2.6 },
    { x: -2.25, z: 1.35, turn: -1.1 },
  ]);
/** Behind the case, with a scoop each. */
export const SCOOPERS: readonly { readonly x: number; readonly z: number }[] = Object.freeze([
  { x: -1.75, z: 6.14 },
  { x: 1.3, z: 6.14 },
]);
/** Room for somebody to stand in, low enough to look over. */
const STANDS_M = 0.2;

/** A tub with its hill of ice cream, dragged into waves by the paddle. */
function tub(b: PlaceBuilder, x: number, z: number, { scoop, swirl }: Flavour, n: number): void {
  const y = HIGH - 0.02;
  b.box(x, y, z, 0.44, 0.09, 0.29, { hex: 0xd9dee0 });
  const [light, dark]: readonly Paint[] = [{ hex: scoop }, { hex: toned(scoop, 0.88) }];
  for (let k = 0; k < 3; k += 1) {
    const at = x - 0.13 + k * 0.13;
    const high = 0.075 + ((n * 5 + k * 3) % 4) * 0.012;
    ball(b, at, y + 0.09, z, [0.095, high, 0.135], k % 2 === 0 ? { hex: scoop } : (dark ?? light ?? {}), 7, 4); // prettier-ignore
  }
  for (const side of [-1, 1]) {
    b.at(x + side * 0.075, y + 0.155, z + side * 0.03, 0.5, () => {
      b.box(0, 0, 0, 0.028, 0.014, 0.15, { hex: swirl });
    });
  }
}

/** A stack of cones, mouth to tip. */
function cones(b: PlaceBuilder, x: number, z: number, many: number): void {
  for (let k = 0; k < many; k += 1) {
    lathe(b, x, HIGH + 0.06 + k * 0.05, z, [[0.012, 0], [0.042, 0.13]], (_, side) => ({ hex: side % 2 === 0 ? WAFER : 0xc58a45 }), 8); // prettier-ignore
  }
  b.tin(x, HIGH, z, 0.05, 0.045, 0.06, { hex: MILK }, { sides: 9, top: { hex: 0xc58a45 } });
}

function counter(kit: RoomKit): void {
  const { b } = kit;
  // Turned to the door, so that local +x is the visitor's left, where those who eat are.
  b.at(CASE.x, 0, CASE.z, Math.PI, () => {
    kit.counter(CASE.w, CASE.d, HIGH - 0.02, { region: 'tile', hex: 0xf5a8a4 }, MILK);
    b.box(0, HIGH - 0.13, CASE.d / 2 + 0.012, CASE.w, 0.045, 0.03, { hex: MELON });
    b.at(TUBS.x, 0, 0, 0, () => {
      const wide = TUBS.across * TUBS.stepM + 0.1;
      const steel: Paint = { hex: 0xcdd4d6 };
      b.shining(() => {
        FLAVOURS.slice(0, TUBS.across * 2).forEach((one, n) => {
          const [column, row] = [n % TUBS.across, Math.floor(n / TUBS.across)];
          tub(b, (column - (TUBS.across - 1) / 2) * TUBS.stepM, 0.16 - row * 0.33, one, n);
        });
      });
      // The names, on cards along the front.
      for (let k = 0; k < TUBS.across; k += 1) {
        const one = FLAVOURS[k];
        const x = (k - (TUBS.across - 1) / 2) * TUBS.stepM;
        b.box(x, HIGH + 0.09, 0.36, 0.2, 0.075, 0.012, { hex: 0xfffaf0 });
        b.box(x - 0.065, HIGH + 0.105, 0.368, 0.04, 0.045, 0.004, { hex: one?.scoop ?? MILK });
        for (const y of [0.112, 0.135]) b.box(x + 0.03, HIGH + y, 0.368, 0.1, 0.009, 0.004, { hex: 0x8a5a50 }); // prettier-ignore
      }
      // The guard over it: two panes would be a draw of their own, so it is only their edges.
      for (const x of [-wide / 2, 0, wide / 2]) {
        b.box(x, HIGH, 0.4, 0.022, 0.4, 0.022, steel);
        b.box(x, HIGH + 0.38, 0.24, 0.022, 0.022, 0.34, steel);
      }
      b.box(0, HIGH + 0.385, 0.4, wide, 0.022, 0.022, steel);
      b.box(0, HIGH + 0.385, 0.09, wide, 0.02, 0.12, { hex: MILK });
    });
    kit.till(-2.05, HIGH + 0.03, -0.05, 0);
    cones(b, -1.55, 0.18, 7);
    cones(b, -1.68, 0.02, 5);
    for (let k = 0; k < 6; k += 1) b.tin(-1.45, HIGH + 0.03 + k * 0.035, -0.12, 0.034, 0.05, 0.06, { hex: k % 2 === 0 ? 0xffffff : 0xf5a8a4 }, { sides: 9, top: { hex: 0xeadfd2 } }); // prettier-ignore
    b.tin(-2.42, HIGH + 0.03, 0.18, 0.06, 0.07, 0.13, { hex: 0xcfe6e2 }, { sides: 9, top: { hex: 0x86a878 } }); // prettier-ignore
  });
  kit.solid(CASE.x - CASE.w / 2, CASE.z - CASE.d / 2, CASE.x + CASE.w / 2, CASE.z + CASE.d / 2, 1.1); // prettier-ignore
  // The flap at the end of the case, and the shelves behind.
  b.box(2.75, 0, 5.5, 1.1, HIGH - 0.04, 0.5, { hex: MELON });
  b.box(2.75, HIGH - 0.04, 5.5, 1.2, 0.05, 0.6, { hex: MILK });
  b.box(-3.65, 0, 5.5, 0.9, HIGH - 0.04, 0.5, { hex: MELON });
  b.box(-3.65, HIGH - 0.04, 5.5, 0.9, 0.05, 0.6, { hex: MILK });
  b.shining(() => {
    // Waffle cones in a glass dome, and a jar for the tips.
    b.tin(2.6, HIGH, 5.45, 0.14, 0.14, 0.03, { hex: WAFER }, { sides: 10 });
    for (let k = 0; k < 5; k += 1) b.tin(2.54 + (k % 3) * 0.06, HIGH + 0.03, 5.41 + Math.floor(k / 3) * 0.08, 0.008, 0.042, 0.14, { hex: k % 2 === 0 ? WAFER : 0xc58a45 }, { sides: 7 }); // prettier-ignore
  });
  kit.solid(2.2, 5.25, 4, 5.75, 1.1);
  kit.solid(-4, 5.25, -3.2, 5.75, 1.1);
  kit.plant(-3.62, 6.4, 1.3, MILK);
}

/** The freezer, the shelf of tubs to take home, and the machine that turns all day. */
function behind(kit: RoomKit): void {
  const { b } = kit;
  const steel: Paint = { hex: 0xb9c1c5 };
  b.at(-1.7, 0, DEPTH - 0.42, Math.PI, () => {
    b.box(0, 0, 0, 1.7, 2.1, 0.8, steel);
    for (const x of [-0.42, 0.42]) {
      b.box(x, 0.2, 0.405, 0.76, 1.8, 0.02, { hex: 0xe6ecee });
      b.box(x - Math.sign(x) * 0.31, 0.75, 0.43, 0.03, 0.6, 0.04, { hex: 0x7d868b });
    }
    b.box(0, 2.1, 0.02, 1.76, 0.07, 0.86, { hex: 0x8d969b });
  });
  kit.solid(-2.6, 8.1, -0.8, 9);
  b.at(1.5, 0, DEPTH - 0.36, Math.PI, () => {
    b.box(0, 0, 0, 3.2, 0.9, 0.66, { hex: MELON });
    b.box(0, 0.9, 0, 3.28, 0.05, 0.72, { hex: MILK });
    // Two churns with a spout each.
    for (const x of [-0.95, -0.2]) {
      b.box(x, 0.95, -0.02, 0.6, 0.62, 0.5, steel);
      b.tin(x, 1.57, -0.02, 0.17, 0.2, 0.12, { hex: 0xdfe5e7 }, { sides: 10, top: { hex: 0xfdf6ea } }); // prettier-ignore
      b.box(x, 1.12, 0.27, 0.12, 0.12, 0.08, { hex: 0x5a6266 });
      b.box(x + 0.2, 1.38, 0.235, 0.05, 0.05, 0.02, { hex: 0x56d08a });
    }
    for (const y of [1.5, 1.95]) {
      b.box(1, y, -0.12, 1.1, 0.04, 0.3, { hex: 0xc48f50 });
      for (let k = 0; k < 5; k += 1) {
        const one = FLAVOURS[(k + (y > 1.6 ? 9 : 2)) % FLAVOURS.length];
        b.tin(0.58 + k * 0.21, y + 0.04, -0.1, 0.07, 0.08, 0.16, { hex: one?.scoop ?? MILK }, { sides: 9, top: { hex: MILK } }); // prettier-ignore
      }
    }
  });
  kit.solid(-0.2, 8.3, 3.2, 9);
}

function walls(kit: RoomKit): void {
  const { b } = kit;
  const plaster: Paint = { hex: BLUSH };
  for (const side of ['west', 'east'] as const) {
    kit.onWall(side, () => {
      b.tiledPanel(0, 1.05, 0, DEPTH, HEIGHT - 1.05, 1, plaster);
      b.tiledPanel(0, 0, 0, DEPTH, 1, 0.8, { hex: MELON });
      b.box(0, 1, 0.03, DEPTH, 0.06, 0.06, { hex: MILK });
    });
  }
  kit.onWall('back', () => {
    b.tiledPanel(0, 0, 0, WIDTH, HEIGHT, 1, { region: 'tile', hex: 0xfbeee6 });
  });
  // The dogs: along the bench, and again over the line, so that nobody is bored in it.
  kit.onWall('west', () => {
    b.box(2.15, 1.24, 0.015, 3.5, 1.72, 0.03, { hex: 0xc48f50 });
    b.panel(2.15, 1.3, 0.035, 3.38, 1.6, { art: 'mural' });
  });
  kit.onWall('east', () => {
    b.box(-1.6, 1.24, 0.015, 3.5, 1.72, 0.03, { hex: 0xc48f50 });
    b.panel(-1.6, 1.3, 0.035, 3.38, 1.6, { art: 'mural' });
  });
}

function bench(kit: RoomKit): void {
  const { b } = kit;
  const [z0, z1] = [1.05, 3.55];
  const mid = (z0 + z1) / 2;
  b.box(BENCH.x - 0.1, BENCH.y - 0.06, mid, 0.5, 0.06, z1 - z0, { hex: 0xc48f50 });
  for (const z of [z0 + 0.2, mid, z1 - 0.2]) b.box(BENCH.x - 0.1, 0, z, 0.4, BENCH.y - 0.06, 0.07, { hex: 0x8d6233 }); // prettier-ignore
  kit.solid(-4, z0, -3.36, z1, BENCH.y);
  for (const { x, z } of [...QUEUE, ...EATING]) {
    kit.solid(x - STANDS_M, z - STANDS_M, x + STANDS_M, z + STANDS_M, 1.1);
  }
  kit.plant(-3.6, 0.55, 1.3, LEAF);

  // The board over the case, read from the door.
  b.at(-0.5, 0, 5.95, Math.PI, () => {
    b.box(0, 2.3, -0.04, 2.02, 1.3, 0.05, { hex: 0xc48f50 });
    b.panel(0, 2.35, 0, 1.92, 1.2, { art: 'menu', glow: 1.04 });
  });
  for (const x of [-2.5, 1.5]) kit.pendant(x, 5.2, 2.4, MELON);
  for (const [from, to] of [[1.2, 1.2], [3.3, 3.3], [4.85, 4.85]] as const) {
    kit.bulbs([-3.9, 3.2, from], [3.9, 3.2, to], 0.28);
  } // prettier-ignore
}

function around(kit: RoomKit): void {
  kit.shopfront({ hex: BLUSH });
  kit.ceiling(0xfdf1ea);
  kit.floor(1.2, { region: 'tile', hex: 0xf3e3d4 });
}

const menu: ArtPainter = (c, w, h, { plan }) => {
  fill(c, '#fff8ec', 0, 0, w, h);
  fill(c, css(MELON), 0, 0, w, 29);
  write(c, plan.name, w / 2, 16, {
    font: `700 20px ${fontOf(plan)}`,
    colour: '#fff8ec',
    align: 'center',
    max: w - 24,
  });
  const rows = 9;
  FLAVOURS.slice(0, rows * 2).forEach((one, n) => {
    const [x, y] = [10 + Math.floor(n / rows) * (w / 2 - 2), 41 + (n % rows) * 13.4];
    disc(c, css(one.scoop), x + 4, y, 5);
    disc(c, css(one.swirl), x + 5.4, y - 1.2, 1.9);
    write(c, one.name, x + 14, y, { font: `600 11.5px ${HAND}`, colour: '#5a2a2c', max: 100 });
  });
};

/** The room full of people, for the windows. */
const window: ArtPainter = (c, w, h) => {
  const glow = c.createLinearGradient(0, 0, 0, h);
  glow.addColorStop(0, '#ffe0c4');
  glow.addColorStop(1, '#d98a78');
  c.fillStyle = glow;
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(w * 0.56, 10);
  c.beginPath();
  c.rect(0, 0, w * 0.4, h * 0.42);
  c.clip();
  drawPolaroids(c, w * 0.4, h * 0.42);
  c.restore();
  fill(c, '#fff8ec', 14, 12, w * 0.42, 44);
  FLAVOURS.slice(0, 8).forEach((one, n) => {
    const [x, y] = [24 + Math.floor(n / 4) * 52, 20 + (n % 4) * 9.5];
    disc(c, css(one.scoop), x, y, 3.2);
    fill(c, '#b06a64', x + 7, y - 1, 30, 2);
  });
  const coats = ['#5a6ca0', '#e0b13c', '#3f7d6a', '#8a4f7a', '#d9713a', '#2f3f5c', '#e8dfc8'];
  const skins = ['#d9a27c', '#8d5636', '#f0c8a0', '#6f452c'];
  const hairs = ['#3a2a22', '#1c1a1c', '#caa45a', '#8a5a30'];
  for (let n = 0; n < 9; n += 1) {
    const x = 16 + n * 28;
    const y = 82 + ((n * 7) % 5) * 3;
    pill(c, coats[n % 7] ?? '#5a6ca0', x - 14, y + 9, 28, 80, 11);
    disc(c, skins[(n * 3) % 4] ?? '#d9a27c', x, y, 9);
    disc(c, hairs[(n * 5) % 4] ?? '#3a2a22', x, y - 5, 9, 0.7);
  }
};

const LINES: Readonly<Partial<Record<FlavourId, string>>> = Object.freeze({
  'salty-kaya': 'Coconut jam, and then the salt.',
  ube: 'Purple all the way through.',
  'ube-pandan': 'Two of them, swirled.',
  hojicha: 'Tea off the roast.',
  genmaicha: 'Green tea and toasted rice.',
  'black-sesame': 'Darker than it looks. It looks dark.',
  'lychee-tea': 'Tastes like a holiday.',
  haupia: 'Coconut, and nothing in the way.',
  cantaloupe: 'The melon, only colder.',
  matcha: 'Not too sweet.',
  'thai-tea': 'Orange, on purpose.',
  mango: 'With the rice.',
  guava: 'Pink by itself.',
  'passion-fruit': 'Seeds and all.',
  calamansi: 'Wakes you up.',
  'coconut-pandan': 'Smells of a warm kitchen.',
  taro: 'Soft and a little nutty.',
  'red-bean': 'Somebody always asks for this one.',
  'viet-coffee': 'Condensed milk did this.',
  yuzu: 'Sharp, then gone.',
  strawberry: 'For whoever is with you.',
});
const SCOOP_DOLLARS = 6;

export const GARDEN_CREAMERY: CafePlan = Object.freeze({
  id: 'garden-creamery',
  name: 'Garden Creamery',
  size: Object.freeze({ width: WIDTH, depth: DEPTH, height: HEIGHT }),
  ambient: [0.68, 0.62, 0.58] as const,
  lamps: Object.freeze([
    { x: -2.5, y: 2.2, z: 4.9, reachM: 2, power: 0.42, tint: WARM },
    { x: 1.5, y: 2.2, z: 4.9, reachM: 2, power: 0.42, tint: WARM },
    { x: -0.5, y: 2.2, z: 5, reachM: 1.8, power: 0.3, tint: [1, 0.96, 0.88] as const },
    { x: 0, y: 2.6, z: 7.4, reachM: 2.6, power: 0.36, tint: WARM },
    { x: -2.6, y: 2.7, z: 2.2, reachM: 2.6, power: 0.36, tint: WARM },
    { x: 2.6, y: 2.7, z: 2.2, reachM: 2.6, power: 0.36, tint: WARM },
  ]),
  counter: Object.freeze({ x: 0, z: 4.5, reachM: 1.5 }),
  counterPrompt: 'to pick a flavour',
  staff: Object.freeze([
    {
      id: 'muralist',
      x: -0.25,
      z: 6.2,
      headingRad: Math.PI,
      says: Object.freeze([
        'Taste anything. The line does not mind. The line is why you are in it.',
        'Salty kaya. Everybody ends up at salty kaya.',
        'If your dog is not on the wall, bring your dog.',
      ]),
    },
  ] as const),
  guests: Object.freeze([]),
  tagline: `${String(FLAVOURS.length)} flavours today.`,
  menu: Object.freeze(
    FLAVOURS.map(({ id, name }): Ware => ({
      item: 'food',
      art: `cone-${id}`,
      name,
      line: LINES[id] ?? '',
      price: SCOOP_DOLLARS,
      eatenHere: true,
    })),
  ),
  front: Object.freeze({
    width: 7.4,
    body: MELON,
    trim: MILK,
    door: MILK,
    awning: null,
    posts: 1,
    planters: false,
    bare: true,
    propped: true,
    sign: { ink: '#fff8ec', ground: '#e4545c' },
    lettering: 'hand',
  } as const),
  art: Object.freeze({ menu, mural: drawPolaroids, window }),
  furnish: walls,
  furnishMore: Object.freeze([counter, behind, bench, around]),
});
