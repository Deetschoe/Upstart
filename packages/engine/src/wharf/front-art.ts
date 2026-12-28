/** What is painted on the fronts of the wharf: windows with shutters, hung signs, round boards. */

import { choose, dice, disc, fill, pill, write, SERIF, type Brush } from '../places/sheet.js';

/** Shutters, the box under them, and what is in flower in it. */
const DRESSED = Object.freeze([
  { shutter: '#2f6470', box: '#7a5636', blooms: ['#e8553d', '#f4a6bf'] },
  { shutter: '#8c3a2f', box: '#e9e2d0', blooms: ['#ffffff', '#f2b134'] },
  { shutter: '#3d6b4a', box: '#7a5636', blooms: ['#f2b134', '#e8553d'] },
  { shutter: '#f4f1e8', box: '#2f5f94', blooms: ['#c8375a', '#ffffff'] },
] as const);
export const WINDOWS = DRESSED.length;
/** A window with all of its dressing, in pixels. */
export const WINDOW_PX = Object.freeze([96, 112] as const);

export function sash(c: Brush, isLit: boolean): void {
  fill(c, '#f7f5ee', 0, 0, 64, 96);
  const glass = c.createLinearGradient(0, 6, 40, 90);
  glass.addColorStop(0, isLit ? '#ffe7ae' : '#8fb2c6');
  glass.addColorStop(0.5, isLit ? '#ffd084' : '#3d5a6d');
  glass.addColorStop(1, isLit ? '#f0a95a' : '#273c4b');
  c.fillStyle = glass;
  c.fillRect(7, 7, 50, 82);
  if (!isLit) {
    c.fillStyle = 'rgba(226,240,246,0.25)';
    c.beginPath();
    c.moveTo(12, 86);
    c.lineTo(40, 10);
    c.lineTo(52, 10);
    c.lineTo(24, 86);
    c.fill();
  }
  fill(c, '#f7f5ee', 7, 45, 50, 5);
  fill(c, '#f7f5ee', 30.5, 7, 3, 82);
  fill(c, 'rgba(40,36,30,0.35)', 7, 50, 50, 1.4);
}

/** A sash between two louvred shutters, a board over it and a box of flowers under it. */
export function dressedWindow(c: Brush, index: number, isLit: boolean): void {
  const { shutter, box, blooms } = DRESSED[index % WINDOWS] ?? DRESSED[0];
  const roll = dice(60 + index);
  fill(c, shutter, 0, 0, 96, 112);
  for (const x of [0, 77]) {
    for (let y = 13; y < 88; y += 4.6) {
      fill(c, 'rgba(0,0,0,0.26)', x + 3, y + 3, 13, 1.3);
      fill(c, 'rgba(255,255,255,0.2)', x + 3, y, 13, 1.1);
    }
    fill(c, shutter, x, 46, 19, 6);
  }
  c.save();
  c.translate(19, 9);
  c.scale(58 / 64, 80 / 96);
  sash(c, isLit);
  c.restore();
  // Half a curtain on either side.
  c.fillStyle = isLit ? 'rgba(255,248,226,0.85)' : 'rgba(236,232,220,0.6)';
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(48 + s * 22, 15);
    c.lineTo(48 + s * 5, 15);
    c.quadraticCurveTo(48 + s * 8, 36, 48 + s * 22, 46);
    c.fill();
  }
  fill(c, '#f7f5ee', 0, 0, 96, 8);
  fill(c, 'rgba(40,36,30,0.4)', 0, 8, 96, 2);
  for (let i = 0; i < 46; i += 1) {
    const [x, y] = [3 + roll() * 90, 82 + roll() * 13];
    disc(c, choose(roll, ['#4f7a41', '#3f6636', '#6b9450'], '#4f7a41'), x, y, 4.6);
  }
  for (let i = 0; i < 34; i += 1)
    disc(c, choose(roll, blooms, blooms[0]), 4 + roll() * 88, 80 + roll() * 14, 3);
  fill(c, box, 0, 94, 96, 18);
  fill(c, 'rgba(255,255,255,0.3)', 0, 94, 96, 1.6);
  fill(c, 'rgba(0,0,0,0.25)', 0, 109, 96, 3);
  for (const x of [32, 64]) fill(c, 'rgba(0,0,0,0.2)', x, 95, 1.2, 14);
  if (!isLit) return;
  // The whole of it shines at night, so what is not glass is painted as dark as the wall.
  for (const [x, y, w, h] of [
    [0, 0, 19, 112],
    [77, 0, 19, 112],
    [19, 0, 58, 12],
    [19, 86, 58, 26],
  ] as const)
    fill(c, 'rgba(24,26,58,0.62)', x, y, w, h);
}

/** What a sign that hangs out over the planks shows instead of a word, 48 by 64. */
const EMBLEMS = Object.freeze({
  sweets(c: Brush, ink: string): void {
    disc(c, ink, 24, 26, 13);
    c.strokeStyle = 'rgba(200,55,90,0.9)';
    c.lineWidth = 2.6;
    c.beginPath();
    for (let a = 0; a < 15; a += 0.3)
      c.lineTo(24 + Math.cos(a) * a * 0.8, 26 + Math.sin(a) * a * 0.8);
    c.stroke();
    fill(c, ink, 22.6, 38, 2.8, 18);
  },
  plush(c: Brush, ink: string): void {
    // One of those who live next door, sitting up.
    c.fillStyle = ink;
    c.beginPath();
    c.moveTo(8, 52);
    c.quadraticCurveTo(20, 48, 21, 30);
    c.quadraticCurveTo(21, 13, 31, 12);
    c.quadraticCurveTo(38, 13, 42, 18);
    c.quadraticCurveTo(38, 23, 33, 23);
    c.quadraticCurveTo(38, 38, 36, 48);
    c.lineTo(43, 54);
    c.lineTo(30, 53);
    c.quadraticCurveTo(18, 58, 8, 52);
    c.fill();
    disc(c, '#16324f', 32, 17, 1.7);
  },
  shirts(c: Brush, ink: string): void {
    c.fillStyle = ink;
    c.beginPath();
    for (const [x, y] of [
      [17, 14],
      [31, 14],
      [44, 24],
      [38, 32],
      [34, 29],
      [34, 52],
      [14, 52],
      [14, 29],
      [10, 32],
      [4, 24],
    ] as const)
      c.lineTo(x, y);
    c.fill();
  },
  magnets(c: Brush, ink: string): void {
    c.strokeStyle = ink;
    c.lineWidth = 9;
    c.beginPath();
    c.arc(24, 36, 12, 0, Math.PI);
    c.stroke();
    for (const x of [7.5, 31.5]) {
      fill(c, ink, x, 22, 9, 15);
      fill(c, '#f6f1e4', x, 14, 9, 8);
    }
  },
  socks(c: Brush, ink: string): void {
    fill(c, ink, 16, 11, 14, 32);
    pill(c, ink, 16, 34, 26, 15, 7);
    for (const y of [15, 21]) fill(c, '#e8553d', 16, y, 14, 3);
  },
  crab(c: Brush, _ink: string): void {
    c.save();
    c.translate(24, 34);
    c.scale(0.68, 0.68);
    crab(c, 0, 0, 1, '#fff1cf');
    c.restore();
  },
  kites(c: Brush, ink: string): void {
    c.fillStyle = ink;
    c.beginPath();
    for (const [x, y] of [
      [26, 8],
      [38, 22],
      [22, 42],
      [12, 20],
    ] as const)
      c.lineTo(x, y);
    c.fill();
    c.strokeStyle = ink;
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(22, 42);
    c.quadraticCurveTo(12, 48, 22, 52);
    c.quadraticCurveTo(30, 55, 26, 60);
    c.stroke();
  },
  hats(c: Brush, ink: string): void {
    disc(c, ink, 24, 43, 20, 0.28);
    pill(c, ink, 13, 18, 22, 25, 6);
    fill(c, '#a3301f', 13, 34, 22, 5);
  },
});
export type Emblem = keyof typeof EMBLEMS;

export function hungSign(c: Brush, what: Emblem, board: string, ink: string): void {
  fill(c, board, 0, 0, 48, 64);
  c.strokeStyle = ink;
  c.lineWidth = 1.8;
  c.strokeRect(3, 3, 42, 58);
  EMBLEMS[what](c, ink);
}

/** The animal the wharf lives on, seen from above. */
export function crab(c: Brush, x: number, y: number, by: number, colour: string): void {
  c.save();
  c.translate(x, y);
  c.scale(by, by);
  c.strokeStyle = colour;
  c.lineCap = 'round';
  c.lineWidth = 4;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i += 1) {
      const a = 0.15 + i * 0.36;
      c.beginPath();
      c.moveTo(s * 12, 2 + i * 2);
      c.lineTo(s * (26 + i), -6 + a * 26);
      c.lineTo(s * (30 - i * 2), 8 + a * 26);
      c.stroke();
    }
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(s * 13, -6);
    c.lineTo(s * 25, -14);
    c.lineTo(s * 18, -26);
    c.stroke();
    c.lineWidth = 4;
    disc(c, colour, s * 16, -28, 6.5, 1.25);
    fill(c, 'rgba(255,240,215,0.9)', s * 15 - 0.8, -36, 2, 9);
  }
  disc(c, colour, 0, 0, 20, 0.72);
  disc(c, 'rgba(255,220,180,0.35)', -3, -4, 12, 0.5);
  for (const s of [-1, 1]) disc(c, '#1c1512', s * 5, -14, 2.4);
  c.restore();
}

/** The round boards on the roofs of the two restaurants, ringed with bulbs. */
export function roofBoard(c: Brush, isFish: boolean): void {
  fill(c, '#1f2f3d', 0, 0, 112, 112);
  disc(c, isFish ? '#e9e2d0' : '#a3301f', 56, 56, 55);
  disc(c, isFish ? '#23506e' : '#fbf0d8', 56, 56, 46);
  for (let i = 0; i < 20; i += 1) {
    const a = (i / 20) * Math.PI * 2;
    disc(c, isFish ? '#ffb84a' : '#ffe7a6', 56 + Math.sin(a) * 50.5, 56 + Math.cos(a) * 50.5, 2.7);
  }
  if (!isFish) {
    crab(c, 56, 64, 1.05, '#d9481f');
    return;
  }
  c.fillStyle = '#f2b134';
  c.beginPath();
  c.moveTo(18, 54);
  c.quadraticCurveTo(44, 28, 74, 52);
  c.lineTo(93, 38);
  c.lineTo(88, 55);
  c.lineTo(93, 72);
  c.lineTo(74, 58);
  c.quadraticCurveTo(44, 80, 18, 54);
  c.fill();
  disc(c, '#1c1512', 32, 51, 3.2);
  c.strokeStyle = '#c9782a';
  c.lineWidth = 2.6;
  for (const x of [44, 53, 62]) {
    c.beginPath();
    c.arc(x - 7, 54, 9, -0.9, 0.9);
    c.stroke();
  }
}

/** Its name over a restaurant, as wide as it needs. */
export function longBoard(c: Brush, words: string, board: string, ink: string): void {
  fill(c, board, 0, 0, 256, 32);
  c.strokeStyle = ink;
  c.lineWidth = 1.4;
  c.strokeRect(3, 3, 250, 26);
  const how = { font: `700 20px ${SERIF}`, colour: ink, align: 'center', max: 200 } as const;
  write(c, words, 128, 17.5, how);
  for (const x of [16, 240]) disc(c, ink, x, 16, 3.4);
}
