/**
 * The pictures of Gus's: the name, the chalk, the shop through its own windows, and the portrait
 * of the best tomato they ever had. All of them painted here, on the shop's page of art.
 */

import { dice, disc, fill, HAND, pill, SANS, write, type ArtName, type ArtPainter, type Brush } from '../places/cafe-art.js'; // prettier-ignore
import type { PlaceBuilder } from '../places/place-builder.js';
import { groceryOf, type WareId } from './wares.js';

export const GREEN = '#24523f';
export const CREAM = '#f6efdd';
const SLATE = '#22292a';
const CHALK = '#f4f2e6';
const RED = '#c8372d';

/** What costs something and is not for sale: the piles, the flowers, and the dog's water. */
const PILES = Object.freeze({
  water: 14,
  flowers: 85,
  oranges: 27,
  lemons: 22,
  apples: 31,
  plums: 29,
  pears: 33,
  artichokes: 46,
  pumpkins: 160,
  kale: 34,
  bags: 4,
  air: 3,
} as const);
export type Pile = keyof typeof PILES;

const PRICED = Object.freeze([
  'tomato', 'avocado', 'strawberries', 'sourdough', 'eggs', 'olive', 'sandwich', 'cheese',
  'juice', 'oatMilk', 'ice', 'wine', ...Object.keys(PILES),
]) as readonly (WareId | Pile)[]; // prettier-ignore
const [COLUMNS, ROWS] = [4, 6];
/** As wide as this for one that is one high. */
const SIGN_SHAPE = 2.4;

const isPile = (what: WareId | Pile): what is Pile => what in PILES;
const dollarsOf = (what: WareId | Pile): number =>
  isPile(what) ? PILES[what] : groceryOf(what).dollars;

/** All the prices on one board, cut apart by {@link priceSign}. */
const prices: ArtPainter = (c, w, h) => {
  const [cw, ch] = [w / COLUMNS, h / ROWS];
  fill(c, SLATE, 0, 0, w, h);
  const roll = dice(11);
  // Wiped with a sleeve, many times.
  for (let i = 0; i < 70; i += 1) {
    disc(c, 'rgba(244,242,230,0.035)', roll() * w, roll() * h, 6 + roll() * 16, 0.4);
  }
  PRICED.forEach((what, i) => {
    const [x, y] = [(i % COLUMNS) * cw, Math.floor(i / COLUMNS) * ch];
    write(c, `$${String(dollarsOf(what))}`, x + cw / 2, y + ch / 2 + 1, {
      font: `700 22px ${HAND}`,
      colour: CHALK,
      align: 'center',
      max: cw - 8,
    });
  });
};

/** A price on a slate of its own, its foot at the point given and facing local +z. */
export function priceSign(b: PlaceBuilder, what: WareId | Pile, high: number): void {
  const wide = high * SIGN_SHAPE;
  const i = PRICED.indexOf(what);
  const [column, row] = [i % COLUMNS, Math.floor(i / COLUMNS)];
  b.box(0, -0.012, -0.012, wide + 0.03, high + 0.024, 0.02, { hex: 0xa9793f });
  b.quad(
    [-wide / 2, 0, 0.001],
    [wide / 2, 0, 0.001],
    [wide / 2, high, 0.001],
    [-wide / 2, high, 0.001],
    { art: 'menu', glow: 0.95 },
    [column / COLUMNS, 1 - (row + 1) / ROWS, (column + 1) / COLUMNS, 1 - row / ROWS],
  );
}

/** A tomato as somebody in love with it would paint it. */
function tomato(c: Brush, x: number, y: number, r: number): void {
  disc(c, '#7c1f1a', x, y + r * 0.05, r * 1.04, 0.86);
  for (const [dx, dy, size, colour] of [
    [-0.42, 0, 0.62, '#b8322a'],
    [0.42, 0, 0.62, '#b02c26'],
    [0, 0.06, 0.74, '#cf4434'],
    [-0.16, -0.14, 0.5, '#dd5a41'],
  ] as const) {
    disc(c, colour, x + dx * r, y + dy * r, size * r, 0.92);
  }
  disc(c, 'rgba(255,226,196,0.55)', x - r * 0.34, y - r * 0.34, r * 0.17, 0.6);
  c.fillStyle = '#4d7a35';
  for (let i = 0; i < 5; i += 1) {
    const turn = (i / 5) * Math.PI * 2 + 0.3;
    c.beginPath();
    c.moveTo(x, y - r * 0.62);
    c.lineTo(x + Math.cos(turn) * r * 0.46, y - r * 0.6 + Math.sin(turn) * r * 0.17);
    c.lineTo(x + Math.cos(turn + 0.7) * r * 0.16, y - r * 0.62 + Math.sin(turn + 0.7) * r * 0.08);
    c.fill();
  }
  fill(c, '#4d7a35', x - r * 0.04, y - r * 0.86, r * 0.08, r * 0.26);
}

const portrait: ArtPainter = (c, w, h) => {
  const wall = c.createRadialGradient(w / 2, h * 0.42, 8, w / 2, h / 2, w * 0.62);
  wall.addColorStop(0, '#8d7a4c');
  wall.addColorStop(1, '#2b2418');
  c.fillStyle = wall;
  c.fillRect(0, 0, w, h);
  // The cushion.
  pill(c, '#4a1f52', w * 0.24, h * 0.7, w * 0.52, h * 0.24, 18);
  pill(c, '#6a3276', w * 0.26, h * 0.69, w * 0.48, h * 0.14, 14);
  for (const x of [0.25, 0.75]) disc(c, '#d9b25c', w * x, h * 0.84, 6);
  tomato(c, w / 2, h * 0.47, h * 0.34);
};

const fascia: ArtPainter = (c, w, h) => {
  fill(c, GREEN, 0, 0, w, h);
  c.strokeStyle = CREAM;
  c.lineWidth = 2;
  c.strokeRect(5, 5, w - 10, h - 10);
  write(c, "Gus's", 26, h / 2 + 2, { font: `700 56px ${HAND}`, colour: CREAM, max: 160 });
  write(c, 'COMMUNITY MARKET', w - 24, h / 2 + 3, {
    font: `700 28px ${SANS}`,
    colour: '#f2c65a',
    align: 'right',
    max: 292,
  });
};

/** Both the one on the bracket and the one on the pavement: the name, and what is up today. */
const board: ArtPainter = (c, w, h) => {
  fill(c, SLATE, 0, 0, w, h);
  c.strokeStyle = '#a9793f';
  c.lineWidth = 6;
  c.strokeRect(3, 3, w - 6, h - 6);
  write(c, "Gus's", w / 2, 24, { font: `700 27px ${HAND}`, colour: CHALK, align: 'center', max: w - 18 }); // prettier-ignore
  tomato(c, 30, 72, 19);
  // Up, and up, and off the board.
  c.strokeStyle = '#8fd08a';
  c.lineWidth = 4;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  for (const [i, [x, y]] of ([[52, 94], [62, 84], [68, 88], [84, 48]] as const).entries()) {
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  } // prettier-ignore
  c.moveTo(75, 54);
  c.lineTo(84, 47);
  c.lineTo(87, 58);
  c.stroke();
};

const HEAPS = ['#e08a2c', '#e6c33a', '#b8322a', '#6f9b3d', '#7a3f6b'];

/** The hall behind the glass, with more in it than anybody can afford. */
const window: ArtPainter = (c, w, h) => {
  const glow = c.createLinearGradient(0, 0, 0, h);
  glow.addColorStop(0, '#fbe7bd');
  glow.addColorStop(1, '#a9713f');
  c.fillStyle = glow;
  c.fillRect(0, 0, w, h);
  // Shelves of bottles at the back, lamps over them.
  const roll = dice(4);
  for (let row = 0; row < 3; row += 1) {
    const y = 34 + row * 21;
    fill(c, '#7a5334', 0, y + 15, w, 3);
    for (let x = 4; x < w; x += 8) {
      const tint = ['#4d6b3a', '#7c2730', '#c79a3c', '#2f4a3e'][Math.floor(roll() * 4)] ?? '#4d6b3a';
      pill(c, tint, x, y + 4 - roll() * 3, 5, 12, 2);
    }
  } // prettier-ignore
  for (const x of [44, 130, 214]) {
    fill(c, '#24523f', x, 0, 2, 16);
    disc(c, 'rgba(255,244,205,0.4)', x + 1, 23, 21);
    disc(c, '#fff6d2', x + 1, 21, 7);
  }
  for (const [x, coat, hair] of [
    [66, '#5a6ca0', '#3a2a22'],
    [176, '#d8a03a', '#241d1c'],
  ] as const) {
    pill(c, coat, x - 14, 78, 28, 44, 11);
    disc(c, '#d9a27c', x, 70, 9);
    disc(c, hair, x, 65, 9, 0.7);
  }
  // The mountains.
  for (let heap = 0; heap < 5; heap += 1) {
    const x = 18 + heap * 55;
    const colour = HEAPS[heap] ?? '#e08a2c';
    for (let row = 0; row < 5; row += 1) {
      for (let i = 0; i <= 5 - row; i += 1) {
        const [px, py] = [x + (i - (5 - row) / 2) * 9, 124 - row * 8];
        disc(c, 'rgba(60,30,10,0.35)', px, py + 1.5, 6);
        disc(c, colour, px, py, 5.4);
        disc(c, 'rgba(255,255,255,0.35)', px - 1.6, py - 2, 1.6);
      }
    }
  }
  fill(c, '#8a5a30', 0, 128, w, h - 128);
  for (let x = 0; x < w; x += 32) fill(c, '#6d4423', x, 128, 2, h - 128);
};

const doorway: ArtPainter = (c, w, h, at) => {
  c.save();
  c.scale(w / 100, h / 160);
  c.translate(-78, 0);
  window(c, 256, 160, at);
  c.restore();
  // The way in, and what it leads to.
  c.fillStyle = '#c79a62';
  c.beginPath();
  c.moveTo(w * 0.08, h);
  c.lineTo(w * 0.92, h);
  c.lineTo(w * 0.7, h * 0.74);
  c.lineTo(w * 0.3, h * 0.74);
  c.fill();
  fill(c, '#f6efdd', w * 0.4, h * 0.6, w * 0.2, h * 0.17);
  disc(c, '#5a2766', w * 0.5, h * 0.6, 8, 0.45);
  tomato(c, w * 0.5, h * 0.555, 6);
};

/** Labels in a row, for what stands behind the wine and in the cooler. */
const bottles: ArtPainter = (c, w, h) => {
  fill(c, '#2a1c16', 0, 0, w, h);
  const roll = dice(29);
  for (let i = 0; i < 14; i += 1) {
    const x = 2 + i * 13;
    const glass = ['#33472b', '#5a1c25', '#24332c', '#a8842f'][Math.floor(roll() * 4)] ?? '#33472b';
    pill(c, glass, x, 16, 10, h - 16, 3);
    pill(c, glass, x + 3, 3, 4, 18, 1.5);
    fill(c, roll() > 0.5 ? '#c8372d' : '#d9b25c', x + 3, 2, 4, 6);
    fill(c, '#f4ecd8', x + 1, 29, 8, 14);
    fill(c, '#8a6a3a', x + 2.5, 33, 5, 1.5);
    fill(c, 'rgba(255,255,255,0.25)', x + 1.5, 18, 1.5, h - 20);
  } // prettier-ignore
};

const JUICES = ['#e07a2c', '#5f9b3a', '#b52b45', '#e8c83c', '#7a2f6b', '#8fb84a'];
const juices: ArtPainter = (c, w, h) => {
  fill(c, '#dcebea', 0, 0, w, h);
  for (let i = 0; i < 15; i += 1) {
    const x = 1.5 + i * 12.2;
    // One juice in a row of them, then another.
    pill(c, JUICES[Math.floor(i / 3) % JUICES.length] ?? '#e07a2c', x, 13, 10, h - 14, 3);
    fill(c, '#ffffff', x + 2.5, 6, 5, 8);
    fill(c, 'rgba(255,255,255,0.8)', x + 1.5, 28, 7, 10);
    fill(c, 'rgba(255,255,255,0.35)', x + 1.5, 16, 1.6, h - 22);
  }
};

/** The price of eggs over the years. It has left the chart. */
const chart: ArtPainter = (c, w, h) => {
  fill(c, CREAM, 0, 0, w, h);
  c.strokeStyle = GREEN;
  c.lineWidth = 2.5;
  c.beginPath();
  c.moveTo(14, 10);
  c.lineTo(14, h - 14);
  c.lineTo(w - 8, h - 14);
  c.stroke();
  c.strokeStyle = RED;
  c.lineWidth = 4;
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(18, h - 22);
  for (const [x, y] of [
    [32, h - 25],
    [44, h - 34],
    [52, h - 31],
    [66, -4],
  ] as const)
    c.lineTo(x, y);
  c.stroke(); // prettier-ignore
  c.save();
  c.translate(36, 42);
  c.rotate(-0.25);
  disc(c, '#e3b98c', 0, 0, 12, 1.32);
  disc(c, 'rgba(255,255,255,0.5)', -4, -7, 3, 1.4);
  c.restore();
};

/** Employee of the month, again. */
const ofTheMonth: ArtPainter = (c, w, h) => {
  fill(c, '#d9b25c', 0, 0, w, h);
  fill(c, '#e9f0e4', 7, 7, w - 14, h - 34);
  disc(c, '#3f5a2b', w / 2, 48, 23, 1.25);
  disc(c, '#a9c25a', w / 2, 49, 19, 1.24);
  disc(c, '#7a4a26', w / 2, 58, 10);
  for (const x of [-7, 7]) disc(c, '#1c1c1c', w / 2 + x, 37, 2.4);
  c.strokeStyle = '#1c1c1c';
  c.lineWidth = 2;
  c.beginPath();
  c.arc(w / 2, 40, 6, 0.35, Math.PI - 0.35);
  c.stroke();
  write(c, '★★★★★', w / 2, h - 14, { font: `700 13px ${SANS}`, colour: GREEN, align: 'center' });
};

export const GUS_ART: Partial<Readonly<Record<ArtName, ArtPainter>>> = Object.freeze({
  fascia,
  board,
  window,
  doorway,
  menu: prices,
  mural: portrait,
  strip: bottles,
  stripTwo: juices,
  poster: chart,
  posterTwo: ofTheMonth,
});
