/**
 * The one picture all of Chinatown is dressed from: the boards over the shops, the signs that hang
 * over the pavement, what lies in the windows and in the crates, glazed tiles and gilded beams.
 *
 * One canvas on the `sights` material for all of it, plain paint too, so that a street is one draw.
 * Coordinates are the canvas's own units, 1024 to a side, y down.
 */

import type { Paint } from '../places/place-builder.js';
import { choose, dice, disc, fill, type Brush } from '../places/sheet.js';
import { uvOf, type Picture } from '../sights/picture.js';
import type { Uv } from '../sights/scene.js';

import { drawView } from './views.js';
import { HANGINGS, NAMES, PLAQUES, TRADES, type Hanging, type Name, type Trade } from './words.js';

/** Fine enough to read a name from across the street. */
export const PAGE_PX = 2048;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
const row = (box: Box, across: number, n: number): Box => ({
  ...box,
  x: box.x + (n % across) * box.w,
  y: box.y + Math.floor(n / across) * box.h,
});

export const BOARD = Object.freeze({ x: 0, y: 0, w: 204, h: 34 });
export const BLADE = Object.freeze({ x: 0, y: 276, w: 40, h: 146 });
const VIEW = Object.freeze({ x: 0, y: 426, w: 128, h: 84 });
const CRATE = Object.freeze({ x: 0, y: 598, w: 64, h: 48 });
export const CRATES = 8;
const AT = Object.freeze({
  cards: { x: 512, y: 598, w: 96, h: 48 },
  tank: { x: 608, y: 598, w: 128, h: 48 },
  sheet: { x: 736, y: 598, w: 96, h: 48 },
  tile: { x: 0, y: 650, w: 64, h: 64 },
  coffer: { x: 64, y: 650, w: 64, h: 64 },
  lantern: { x: 128, y: 650, w: 64, h: 64 },
  eight: { x: 192, y: 650, w: 64, h: 64 },
  luck: { x: 256, y: 650, w: 64, h: 64 },
  rail: { x: 320, y: 650, w: 128, h: 40 },
  frieze: { x: 452, y: 650, w: 256, h: 40 },
  door: { x: 840, y: 598, w: 64, h: 112 },
  coupletA: { x: 908, y: 598, w: 20, h: 112 },
  coupletB: { x: 930, y: 598, w: 20, h: 112 },
  middle: { x: 0, y: 718, w: 224, h: 48 },
  west: { x: 228, y: 718, w: 150, h: 40 },
  east: { x: 382, y: 718, w: 150, h: 40 },
  temple: { x: 536, y: 718, w: 150, h: 40 },
  bank: { x: 690, y: 718, w: 150, h: 40 },
  scales: { x: 0, y: 770, w: 128, h: 64 },
  cookies: { x: 132, y: 770, w: 204, h: 34 },
  press: { x: 340, y: 770, w: 128, h: 84 },
  bags: { x: 472, y: 770, w: 96, h: 64 },
  lattice: { x: 712, y: 650, w: 64, h: 64 },
  white: { x: 1000, y: 1000, w: 16, h: 16 },
} satisfies Readonly<Record<string, Box>>);

const uvIn = ({ x, y, w, h }: Box): Uv => uvOf(x, y, w, h);

export const paint = (hex: number): Paint => ({ uv: uvIn(AT.white), hex });
/** A piece of the picture by its name, tinted. */
export const piece = (name: keyof typeof AT, hex = 0xffffff): Paint => ({ uv: uvIn(AT[name]), hex }); // prettier-ignore
export const boardOf = (n: number): Paint => ({ uv: uvIn(row(BOARD, 5, n)), hex: 0xffffff });
export const bladeOf = (n: number): Paint => ({ uv: uvIn(row(BLADE, 25, n)), hex: 0xffffff });
export const viewOf = (trade: Trade): Paint => ({
  uv: uvIn(row(VIEW, 8, TRADES.indexOf(trade))),
  hex: 0xffffff,
});
/** Fruit and vegetables, as they lie: oranges, greens, dragon fruit, lychees, aubergines, ginger, melons, mushrooms. */
export const crateOf = (n: number): Paint => ({ uv: uvIn(row(CRATE, CRATES, n)), hex: 0xffffff });

const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

/** Brush letters where the machine has them, and any other face with the characters after them. */
const KAI = "'Kaiti TC','STKaiti','BiauKai','DFKai-SB','KaiTi','Songti TC','PMingLiU','PingFang TC','Microsoft JhengHei','Noto Serif CJK TC','Noto Sans CJK TC',serif"; // prettier-ignore
const LATIN = "'Copperplate','Futura','Avenir Next Condensed','Arial Narrow',Georgia,serif";

/** Letters round the middle of a box, no wider than `room`. */
function set(
  c: Brush,
  text: string,
  font: string,
  px: number,
  x: number,
  y: number,
  room: number,
  ink: string,
): void {
  c.save();
  c.font = `700 ${String(px)}px ${font}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const wide = c.measureText(text).width;
  c.translate(x, y);
  c.scale(Math.min(1, room / Math.max(1, wide)), 1);
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.fillText(text, px * 0.04, px * 0.05);
  c.fillStyle = ink;
  c.fillText(text, 0, 0);
  c.restore();
}

function border(c: Brush, ink: string, w: number, h: number, inset: number, wide: number): void {
  c.strokeStyle = ink;
  c.lineWidth = wide;
  c.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
}

function drawBoard(c: Brush, { zh, en, ground, ink }: Name, w: number, h: number, n: number): void {
  fill(c, css(ground), 0, 0, w, h);
  border(c, css(ink), w, h, 1.6, 1);
  if (n % 3 === 0) {
    // The characters above, the English below them.
    set(c, zh, KAI, h * 0.62, w / 2, h * 0.38, w - 14, css(ink));
    set(c, en.toUpperCase(), LATIN, h * 0.23, w / 2, h * 0.81, w - 14, css(ink));
    return;
  }
  const zhW = Math.min(w * 0.56, zh.length * h * 0.74 + 8);
  const isLeft = n % 3 === 1;
  set(c, zh, KAI, h * 0.72, isLeft ? zhW / 2 + 5 : w - zhW / 2 - 5, h * 0.52, zhW - 6, css(ink));
  const words = en.split(' ');
  const half = Math.ceil(words.length / 2);
  const mid = isLeft ? zhW + (w - zhW) / 2 : (w - zhW) / 2;
  const lines = words.length > 1 ? [words.slice(0, half), words.slice(half)] : [words];
  lines.forEach((line, i) => {
    const y = lines.length === 1 ? h * 0.54 : h * (0.33 + i * 0.38);
    set(c, line.join(' ').toUpperCase(), LATIN, h * 0.32, mid, y, w - zhW - 12, css(ink));
  });
}

function drawBlade(c: Brush, { zh, en, ground, ink }: Hanging, w: number, h: number): void {
  fill(c, css(ground), 0, 0, w, h);
  border(c, css(ink), w, h, 1.8, 1.2);
  const signs = [...zh];
  const room = h * 0.84;
  const px = Math.min(w * 0.84, (room / signs.length) * 0.92);
  signs.forEach((sign, i) => {
    set(c, sign, KAI, px, w / 2, 5 + (room / signs.length) * (i + 0.5), w, css(ink));
  });
  set(c, en, LATIN, h * 0.075, w / 2, h * 0.925, w - 6, css(ink));
}

/** Gold on a coloured ground, the first character on the right. */
function drawPlaque(c: Brush, zh: string, ground: number, w: number, h: number): void {
  fill(c, css(ground), 0, 0, w, h);
  border(c, '#e9b93a', w, h, 2, 2.4);
  const signs = [...zh].reverse();
  const step = (w - 14) / signs.length;
  signs.forEach((sign, i) => {
    set(c, sign, KAI, Math.min(h * 0.8, step * 0.96), 7 + step * (i + 0.5), h * 0.53, step, '#ffd75e'); // prettier-ignore
  });
}

const WARES: readonly ((c: Brush, x: number, y: number, r: number, roll: () => number) => void)[] = [
  (c, x, y, r) => { disc(c, '#c4590f', x + 0.5, y + 0.7, r); disc(c, '#f08a1c', x, y, r); disc(c, '#ffc26a', x - r * 0.35, y - r * 0.35, r * 0.25); fill(c, '#3f7a2c', x - 0.7, y - 0.7, 1.6, 1.6); },
  (c, x, y, r, roll) => { c.save(); c.translate(x, y); c.rotate(roll() * 6); fill(c, '#e9f0d2', -r * 0.35, 0, r * 0.7, r * 1.4); for (const a of [-0.5, 0, 0.5]) { c.fillStyle = a === 0 ? '#3f8f3b' : '#2c6f31'; c.beginPath(); c.ellipse(a * r * 1.3, -r * 0.5, r * 0.55, r * 0.95, a, 0, 7); c.fill(); } c.restore(); },
  (c, x, y, r) => { disc(c, '#a81552', x + 0.4, y + 0.6, r); disc(c, '#e23a78', x, y, r); c.strokeStyle = '#8fbf4a'; c.lineWidth = 1.1; for (const a of [0.4, 1.7, 3, 4.2, 5.4]) { c.beginPath(); c.moveTo(x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4); c.lineTo(x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r * 1.1); c.stroke(); } },
  (c, x, y, r) => { disc(c, '#7c1a20', x + 0.4, y + 0.5, r * 0.72); disc(c, '#c3323a', x, y, r * 0.72); disc(c, '#e58086', x - r * 0.2, y - r * 0.2, r * 0.18); },
  (c, x, y, r, roll) => { c.save(); c.translate(x, y); c.rotate(roll() * 0.8 - 0.4); c.fillStyle = '#3d1f57'; c.beginPath(); c.ellipse(0, 0, r * 0.55, r * 1.7, 0, 0, 7); c.fill(); fill(c, '#7a4fa3', -r * 0.25, -r, r * 0.18, r * 1.6); fill(c, '#4f8a35', -r * 0.4, -r * 1.8, r * 0.8, r * 0.5); c.restore(); },
  (c, x, y, r, roll) => { for (let i = 0; i < 3; i += 1) { disc(c, '#a9793d', x + roll() * r * 1.6 - r * 0.8, y + roll() * r - r * 0.5, r * 0.6); disc(c, '#d9ad68', x + roll() * r * 1.6 - r * 0.9, y + roll() * r - r * 0.6, r * 0.5); } },
  (c, x, y, r) => { c.fillStyle = '#4f8f45'; c.beginPath(); c.ellipse(x, y, r * 1.5, r * 0.85, 0.2, 0, 7); c.fill(); c.strokeStyle = '#b8d98a'; c.lineWidth = 0.9; for (const o of [-0.4, 0, 0.4]) { c.beginPath(); c.moveTo(x - r * 1.2, y + o * r); c.lineTo(x + r * 1.2, y + o * r + 1); c.stroke(); } },
  (c, x, y, r) => { disc(c, '#3d2a1e', x + 0.4, y + 0.5, r * 0.85); disc(c, '#7a563a', x, y, r * 0.85); c.strokeStyle = '#e3cba4'; c.lineWidth = 0.8; for (const a of [0.2, 1.3]) { c.beginPath(); c.moveTo(x - Math.cos(a) * r * 0.6, y - Math.sin(a) * r * 0.6); c.lineTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6); c.stroke(); } },
]; // prettier-ignore

function drawCrate(c: Brush, n: number, w: number, h: number): void {
  const roll = dice(700 + n * 31);
  fill(c, '#2a2019', 0, 0, w, h);
  const r = [5.2, 6, 6.4, 5, 5, 5.4, 6.6, 5][n] ?? 5;
  for (let y = 2; y < h + r; y += r * 1.35)
    for (let x = (Math.round(y) % 2) * r * 0.9; x < w + r; x += r * 1.75) {
      WARES[n]?.(c, x + roll() * 1.6, y + roll() * 1.6, r, roll);
    }
  // The price, on a piece of cardboard stuck in the middle of it.
  fill(c, '#f7efcf', w * 0.6, 4, 19, 13);
  set(c, `${String(1 + (n % 3))}.${n % 2 === 0 ? '29' : '99'}`, LATIN, 8.5, w * 0.6 + 9.5, 11, 17, '#b3261d'); // prettier-ignore
}

/** Half-round tiles in rows, seen from in front: light on their backs, dark between them. */
function drawTile(c: Brush, w: number, h: number): void {
  const across = 5;
  const step = w / across;
  for (let i = 0; i < across; i += 1) {
    const shine = c.createLinearGradient(i * step, 0, (i + 1) * step, 0);
    shine.addColorStop(0, '#565656');
    shine.addColorStop(0.22, '#a8a8a8');
    shine.addColorStop(0.48, '#ffffff');
    shine.addColorStop(0.75, '#b4b4b4');
    shine.addColorStop(1, '#4c4c4c');
    c.fillStyle = shine;
    c.fillRect(i * step, 0, step, h);
  }
  for (let y = 0; y < h; y += h / 4) fill(c, 'rgba(0,0,0,0.3)', 0, y, w, 1.4);
}

/** The soffits of the old bazaars: squares in squares, red, green and gold. */
function drawCoffer(c: Brush, w: number, h: number): void {
  fill(c, '#b3261d', 0, 0, w, h);
  fill(c, '#f0b92b', 4, 4, w - 8, h - 8);
  fill(c, '#1b6b4a', 8, 8, w - 16, h - 16);
  disc(c, '#f0b92b', w / 2, h / 2, 17);
  disc(c, '#b3261d', w / 2, h / 2, 14);
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    disc(c, '#f7d98a', w / 2 + Math.cos(a) * 8.5, h / 2 + Math.sin(a) * 8.5, 3.4);
  }
  disc(c, '#1b6b4a', w / 2, h / 2, 4);
}

function drawLantern(c: Brush, w: number, h: number): void {
  const glow = c.createLinearGradient(0, 0, 0, h);
  glow.addColorStop(0, '#b3150f');
  glow.addColorStop(0.5, '#ff4a2c');
  glow.addColorStop(1, '#b3150f');
  c.fillStyle = glow;
  c.fillRect(0, 0, w, h);
  for (let x = 0; x <= w; x += 8) fill(c, '#8c0f0c', x - 0.7, 0, 1.4, h);
  set(c, '福', KAI, h * 0.62, w * 0.5, h * 0.52, w, '#ffd75e');
}

/** Eight times three strokes round the two halves of everything, as on the corner of Sing Chong. */
function drawEight(c: Brush, w: number, h: number): void {
  fill(c, '#1b6b4a', 0, 0, w, h);
  disc(c, '#f0b92b', w / 2, h / 2, 30);
  disc(c, '#b3261d', w / 2, h / 2, 28);
  const lines = [0b111, 0b011, 0b101, 0b001, 0b000, 0b100, 0b010, 0b110];
  lines.forEach((bits, i) => {
    c.save();
    c.translate(w / 2, h / 2);
    c.rotate((i / 8) * Math.PI * 2);
    for (let k = 0; k < 3; k += 1) {
      const y = -25 + k * 4;
      const wide = 13 - k * 1.6;
      fill(c, '#ffe08a', -wide / 2, y, wide, 2.4);
      if (((bits >> k) & 1) === 0) fill(c, '#b3261d', -1.2, y, 2.4, 2.4);
    }
    c.restore();
  });
  disc(c, '#f5ecd3', w / 2, h / 2, 11);
  c.fillStyle = '#201a18';
  c.beginPath();
  c.arc(w / 2, h / 2, 11, Math.PI / 2, -Math.PI / 2);
  c.fill();
  disc(c, '#201a18', w / 2, h / 2 - 5.5, 5.5);
  disc(c, '#f5ecd3', w / 2, h / 2 + 5.5, 5.5);
  disc(c, '#f5ecd3', w / 2, h / 2 - 5.5, 1.6);
  disc(c, '#201a18', w / 2, h / 2 + 5.5, 1.6);
}

/** Fretwork: squares that turn into one another, white so that it takes any colour. */
function drawRail(c: Brush, w: number, h: number): void {
  fill(c, '#5e5e5e', 0, 0, w, h);
  c.strokeStyle = '#ffffff';
  c.lineWidth = 2.6;
  c.strokeRect(1.3, 1.3, w - 2.6, h - 2.6);
  for (let x = 2; x < w - 4; x += 32) {
    c.beginPath();
    c.moveTo(x, h / 2);
    c.lineTo(x + 6, h / 2);
    c.strokeRect(x + 6, 7, 20, h - 14);
    c.strokeRect(x + 11.5, 13, 9, h - 26);
    c.moveTo(x + 26, h / 2);
    c.lineTo(x + 32, h / 2);
    c.moveTo(x + 16, 2);
    c.lineTo(x + 16, 13);
    c.moveTo(x + 16, h - 13);
    c.lineTo(x + 16, h - 2);
    c.stroke();
  }
}

/** Two gold dragons after one pearl, over clouds. */
function drawFrieze(c: Brush, w: number, h: number): void {
  fill(c, '#1d4f8a', 0, 0, w, h);
  fill(c, '#b3261d', 0, 0, w, 3);
  fill(c, '#b3261d', 0, h - 3, w, 3);
  for (let x = 6; x < w; x += 22) {
    c.strokeStyle = '#8fc3dd';
    c.lineWidth = 1.6;
    c.beginPath();
    c.arc(x, h - 8, 5, Math.PI, 0);
    c.arc(x + 8, h - 8, 3.4, Math.PI, 0);
    c.stroke();
  }
  for (const side of [-1, 1]) {
    c.save();
    c.translate(w / 2, 0);
    c.scale(side, 1);
    c.strokeStyle = '#ffd24a';
    c.lineCap = 'round';
    for (let i = 0; i < 44; i += 1) {
      const t = i / 44;
      const x = 22 + t * 96;
      const y = h * 0.47 + Math.sin(t * 15) * 9;
      disc(c, i % 2 === 0 ? '#ffd24a' : '#d99a1f', x, y, 5.2 * (1 - t * 0.75));
    }
    disc(c, '#ffd24a', 20, h * 0.44, 7);
    fill(c, '#ffd24a', 10, h * 0.44 - 1, 9, 5);
    disc(c, '#201a18', 18, h * 0.4, 1.6);
    c.lineWidth = 1.6;
    for (const up of [-1, 0.4]) {
      c.beginPath();
      c.moveTo(22, h * 0.38);
      c.lineTo(32, h * 0.38 + up * 9);
      c.stroke();
    }
    c.restore();
  }
  disc(c, '#f04a2c', w / 2, h * 0.46, 7);
  disc(c, '#ffe9a8', w / 2, h * 0.46, 4);
}

function drawDoor(c: Brush, w: number, h: number): void {
  fill(c, '#5d1512', 0, 0, w, h);
  fill(c, '#1d2a2c', 7, 8, w - 14, h * 0.62);
  fill(c, '#35494b', 9, 10, w - 18, h * 0.3);
  c.save();
  c.globalAlpha = 0.5;
  c.fillStyle = '#e8a552';
  c.beginPath();
  c.arc(w / 2, h * 0.42, 13, 0, 7);
  c.fill();
  c.restore();
  fill(c, '#7c211b', 9, h * 0.72, w - 18, h * 0.22);
  disc(c, '#f0b92b', w - 12, h * 0.67, 2.6);
  fill(c, '#f5ecd3', 14, 17, 22, 13);
  set(c, '營業中', KAI, 7, 25, 21, 20, '#b3261d');
  set(c, 'OPEN', LATIN, 5, 25, 27, 18, '#b3261d');
}

/** Two lines for either side of a door, that answer each other. */
function drawCouplet(c: Brush, zh: string, w: number, h: number): void {
  fill(c, '#c2241c', 0, 0, w, h);
  [...zh].forEach((sign, i) => {
    set(c, sign, KAI, 13.5, w / 2, 10 + i * (h / zh.length - 0.6), w, '#1c1512');
  });
}

function drawScales(c: Brush, w: number, h: number): void {
  const inks = ['#d8261c', '#f0b92b', '#1b6b4a', '#f5ecd3'];
  fill(c, '#d8261c', 0, 0, w, h);
  for (let y = 0, k = 0; y < h + 8; y += 8, k += 1)
    for (let x = (k % 2) * 6; x < w + 8; x += 12) {
      disc(c, inks[(k + 1) % 4] ?? '#fff', x, y, 7);
      disc(c, inks[k % 4] ?? '#fff', x, y, 5);
    }
}

function drawBags(c: Brush, w: number, h: number): void {
  fill(c, '#7a5236', 0, 0, w, h);
  const roll = dice(77);
  for (let y = 0; y < 2; y += 1)
    for (let x = 0; x < 6; x += 1) {
      const [left, top] = [3 + x * 15.4, 5 + y * 31];
      fill(c, '#e9edf0', left, top, 13, 25);
      for (let i = 0; i < 9; i += 1)
        disc(c, choose(roll, ['#d9a24e', '#c2873a', '#e6bd74'], '#d9a24e'), left + 2 + roll() * 9, top + 9 + roll() * 13, 2.4); // prettier-ignore
      fill(c, '#c2241c', left, top, 13, 5);
    }
}

function drawCards(c: Brush, w: number, h: number): void {
  fill(c, '#4a4a4e', 0, 0, w, h);
  const roll = dice(15);
  for (let y = 0; y < 3; y += 1)
    for (let x = 0; x < 8; x += 1) {
      const [left, top] = [2 + x * 11.8, 2 + y * 15.4];
      fill(c, choose(roll, ['#4d9fd6', '#f2b35a', '#d95a4a', '#7fb77e', '#d9cfe8'], '#4d9fd6'), left, top, 10.4, 13.6); // prettier-ignore
      fill(c, choose(roll, ['#c2241c', '#2b3a4a', '#f7f3e6', '#3f7a4d'], '#c2241c'), left + 1, top + 7 + roll() * 2, 8.4, 2.6 + roll() * 3); // prettier-ignore
      if (roll() < 0.5) disc(c, '#ffe08a', left + 7.4, top + 3.4, 1.6);
    }
}

function drawTank(c: Brush, w: number, h: number): void {
  const water = c.createLinearGradient(0, 0, 0, h);
  water.addColorStop(0, '#9fdfe0');
  water.addColorStop(1, '#2a7d8f');
  c.fillStyle = water;
  c.fillRect(0, 0, w, h);
  const roll = dice(4);
  for (let i = 0; i < 15; i += 1) {
    const [x, y] = [6 + roll() * (w - 12), 8 + roll() * (h - 14)];
    const way = roll() < 0.5 ? -1 : 1;
    c.fillStyle = choose(roll, ['#34434a', '#5d6d70', '#8a5b3c', '#27343a'], '#34434a');
    c.beginPath();
    c.ellipse(x, y, 8, 3, 0, 0, 7);
    c.moveTo(x - way * 7, y);
    c.lineTo(x - way * 12, y - 3.6);
    c.lineTo(x - way * 12, y + 3.6);
    c.fill();
    disc(c, '#f5ecd3', x + way * 5.4, y - 0.8, 0.9);
  }
  for (let i = 0; i < 26; i += 1) disc(c, 'rgba(255,255,255,0.7)', w * (i % 2 === 0 ? 0.2 : 0.71) + roll() * 5, roll() * h, 0.9); // prettier-ignore
  fill(c, '#2d3a3e', w / 2 - 1, 0, 2, h);
}

function drawSheet(c: Brush, w: number, h: number): void {
  // Yesterday's newspapers, in the order they are always in.
  fill(c, '#d8d0bc', 0, 0, w, h);
  for (let x = 0; x < 4; x += 1) {
    fill(c, '#f3eee0', 2 + x * 23.6, 2, 21, 44);
    set(c, ['日報', '時報', '晚報', '商報'][x] ?? '', KAI, 9, 12.5 + x * 23.6, 8.5, 20, x % 2 === 0 ? '#c2241c' : '#201a18'); // prettier-ignore
    fill(c, '#8b8a88', 4 + x * 23.6, 15, 17, 11);
    for (let y = 29; y < 44; y += 2.6) fill(c, '#6a6660', 4 + x * 23.6, y, 17, 1);
  }
}

/** Panes behind carved bars, white so that they can be lit or not. */
function drawLattice(c: Brush, w: number, h: number): void {
  fill(c, '#f4f4f4', 0, 0, w, h);
  c.strokeStyle = '#7d2a1f';
  c.lineWidth = 3;
  c.strokeRect(1.5, 1.5, w - 3, h - 3);
  c.strokeRect(w * 0.28, h * 0.28, w * 0.44, h * 0.44);
  c.beginPath();
  for (const at of [0.28, 0.72]) {
    c.moveTo(w * at, 0);
    c.lineTo(w * at, h * 0.28);
    c.moveTo(w * at, h * 0.72);
    c.lineTo(w * at, h);
    c.moveTo(0, h * at);
    c.lineTo(w * 0.28, h * at);
    c.moveTo(w * 0.72, h * at);
    c.lineTo(w, h * at);
  }
  c.stroke();
}

const PIECES: readonly (readonly [keyof typeof AT, (c: Brush, w: number, h: number) => void])[] = [
  ['cards', drawCards],
  ['tank', drawTank],
  ['sheet', drawSheet],
  ['tile', drawTile],
  ['coffer', drawCoffer],
  ['lantern', drawLantern],
  ['eight', drawEight],
  ['luck', (c, w, h) => { fill(c, '#c2241c', 0, 0, w, h); border(c, '#ffd75e', w, h, 4, 2); set(c, '福', KAI, h * 0.72, w / 2, h * 0.53, w, '#ffd75e'); }],
  ['rail', drawRail],
  ['frieze', drawFrieze],
  ['door', drawDoor],
  // Business that flourishes to the four seas, and wealth that thrives and reaches the three rivers.
  ['coupletA', (c, w, h) => { drawCouplet(c, '生意興隆通四海', w, h); }],
  ['coupletB', (c, w, h) => { drawCouplet(c, '財源茂盛達三江', w, h); }],
  ['middle', (c, w, h) => { drawPlaque(c, PLAQUES.middle, 0x14513a, w, h); }],
  ['west', (c, w, h) => { drawPlaque(c, PLAQUES.west, 0x14513a, w, h); }],
  ['east', (c, w, h) => { drawPlaque(c, PLAQUES.east, 0x14513a, w, h); }],
  ['temple', (c, w, h) => { drawPlaque(c, PLAQUES.temple, 0x8c1a14, w, h); }],
  ['bank', (c, w, h) => { drawPlaque(c, PLAQUES.bank, 0x8c1a14, w, h); }],
  ['scales', drawScales],
  ['cookies', (c, w, h) => { fill(c, '#f5ecd3', 0, 0, w, h); border(c, '#c2241c', w, h, 1.6, 1); set(c, PLAQUES.cookies, KAI, h * 0.58, w / 2, h * 0.38, w - 14, '#c2241c'); set(c, 'FORTUNE COOKIES  $1', LATIN, h * 0.25, w / 2, h * 0.81, w - 14, '#c2241c'); }],
  ['press', (c, w, h) => { drawView(c, 'press', w, h); }],
  ['bags', drawBags],
  ['lattice', drawLattice],
]; // prettier-ignore

/** Paints all of it, stopping often enough that no frame has much of it. */
export function* paintPage(picture: Picture): Generator<undefined, void> {
  const draw = ({ x, y, w, h }: Box, how: (c: Brush, w: number, h: number) => void): void => {
    picture.draw(x, y, w, h, (c) => {
      how(c, w, h);
    });
  };
  for (const [n, name] of NAMES.entries()) {
    draw(row(BOARD, 5, n), (c, w, h) => { drawBoard(c, name, w, h, n); }); // prettier-ignore
    yield;
  }
  for (const [n, one] of HANGINGS.entries()) {
    draw(row(BLADE, 25, n), (c, w, h) => { drawBlade(c, one, w, h); }); // prettier-ignore
    yield;
  }
  for (const [n, trade] of TRADES.entries()) {
    draw(row(VIEW, 8, n), (c, w, h) => { drawView(c, trade, w, h); }); // prettier-ignore
    yield;
  }
  for (let n = 0; n < CRATES; n += 1) {
    draw(row(CRATE, CRATES, n), (c, w, h) => { drawCrate(c, n, w, h); }); // prettier-ignore
    yield;
  }
  for (const [name, how] of PIECES) {
    draw(AT[name], how);
    yield;
  }
}
