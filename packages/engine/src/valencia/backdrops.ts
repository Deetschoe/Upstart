/**
 * What is behind the windows of Valencia Street: a room each kind of shop has, painted small. It
 * is seen between the things that lie in the window, and by night it is all there is.
 */

import { dice, disc, fill, pill, type Brush } from '../places/sheet.js';

import type { Goods } from './shops.js';

type Paint = (c: Brush, w: number, h: number) => void;

interface Room {
  readonly wall: string;
  readonly floor: string;
  readonly lamp: string;
  /** What stands on the shelves along the back, and how many of them there are. */
  readonly shelf: string;
  readonly things: readonly string[];
  readonly rows: number;
  /** The counter, if there is one. */
  readonly counter?: string;
  readonly extra?: Paint;
}

const THING = Object.freeze({ least: 2.4, most: 6.5 });

const room =
  (seed: number, { wall, floor, lamp, shelf, things, rows, counter, extra }: Room): Paint =>
  (c, w, h) => {
    const roll = dice(seed * 131 + 5);
    fill(c, wall, 0, 0, w, h);
    const shade = c.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, 'rgba(0,0,0,0.34)');
    shade.addColorStop(0.35, 'rgba(0,0,0,0)');
    c.fillStyle = shade;
    c.fillRect(0, 0, w, h);
    fill(c, floor, 0, h * 0.82, w, h * 0.18);
    for (let row = 0; row < rows; row += 1) {
      const y = h * (0.3 + (row * 0.42) / Math.max(1, rows - 1));
      for (let x = 5; x < w - 6;) {
        const wide = THING.least + roll() * (THING.most - THING.least);
        const tall = h * (0.05 + roll() * 0.07);
        if (roll() > 0.12) fill(c, things[Math.floor(roll() * things.length)] ?? wall, x, y - tall, wide, tall); // prettier-ignore
        x += wide + 0.7;
      }
      fill(c, shelf, 3, y, w - 6, 1.6);
      fill(c, 'rgba(0,0,0,0.25)', 3, y + 1.6, w - 6, 1.2);
    }
    if (counter !== undefined) {
      fill(c, counter, w * 0.2, h * 0.64, w * 0.6, h * 0.24);
      fill(c, 'rgba(255,255,255,0.35)', w * 0.18, h * 0.63, w * 0.64, 1.8);
    }
    extra?.(c, w, h);
    for (const x of [0.22, 0.5, 0.78]) {
      fill(c, '#2a2622', w * x - 0.3, 0, 0.6, h * 0.12);
      const glow = c.createRadialGradient(w * x, h * 0.17, 1, w * x, h * 0.17, 20);
      glow.addColorStop(0, 'rgba(255,232,180,0.75)');
      glow.addColorStop(1, 'rgba(255,232,180,0)');
      c.fillStyle = glow;
      c.fillRect(w * x - 20, 0, 40, 40);
      disc(c, lamp, w * x, h * 0.17, 3.4, 0.7);
    }
  };

const someone = (
  c: Brush,
  x: number,
  y: number,
  skin: string,
  coat: string,
  hair: string,
  size = 1,
): void => {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  pill(c, coat, -6, 0, 12, 26, 5);
  disc(c, skin, 0, -5, 4.6);
  c.fillStyle = hair;
  c.beginPath();
  c.arc(0, -6, 4.9, Math.PI, 0);
  c.fill();
  c.restore();
};
const tables: Paint = (c, w, h) => {
  for (const x of [0.16, 0.5, 0.84]) {
    fill(c, '#e9dcc0', w * x - 9, h * 0.7, 18, 2);
    fill(c, '#3b302a', w * x - 0.8, h * 0.72, 1.6, 13);
    disc(c, '#fff6df', w * x - 3, h * 0.69, 2.6, 0.5);
    disc(c, '#fff6df', w * x + 4, h * 0.69, 2.6, 0.5);
  }
  someone(c, w * 0.3, h * 0.6, '#c98f66', '#40607a', '#2a201c', 0.6);
  someone(c, w * 0.66, h * 0.61, '#8a5a3c', '#a4503e', '#1c1614', 0.6);
};
const rail =
  (coats: readonly string[]): Paint =>
  (c, w, h) => {
    fill(c, '#5c5f66', 6, h * 0.36, w - 12, 1.2);
    const roll = dice(coats.length * 17);
    for (let x = 9; x < w - 10; x += 4.4) {
      const coat = coats[Math.floor(roll() * coats.length)] ?? '#777';
      c.fillStyle = coat;
      c.beginPath();
      c.moveTo(x, h * 0.37);
      c.lineTo(x + 3.4, h * 0.42);
      c.lineTo(x + 3, h * (0.66 + roll() * 0.12));
      c.lineTo(x - 2.4, h * (0.66 + roll() * 0.1));
      c.lineTo(x - 3, h * 0.42);
      c.fill();
    }
  };
const curtain =
  (cloth: string, light: string): Paint =>
  (c, w, h) => {
    for (let x = 0; x < w; x += 7) {
      fill(c, cloth, x, 0, 7, h);
      fill(c, 'rgba(0,0,0,0.3)', x, 0, 2.2, h);
      fill(c, 'rgba(255,255,255,0.08)', x + 4, 0, 1.6, h);
    }
    c.fillStyle = light;
    c.beginPath();
    c.ellipse(w / 2, h * 0.92, w * 0.32, h * 0.16, 0, 0, 7);
    c.fill();
  };

const WARM = '#ffe9b8';
/** The rooms, and who has which: several trades have the same kind of one. */
const ROOMS: readonly (readonly [readonly Goods[], Paint])[] = Object.freeze([
  [['books', 'cards', 'zines'], room(1, { wall: '#b98d5d', floor: '#6d4a30', lamp: WARM, shelf: '#5b3b25', rows: 4,
    things: ['#b8412f', '#1f5f74', '#e9b63c', '#2f6b4a', '#6b3a6e', '#efe6cf', '#24324f'] })],
  [['records', 'film'], room(2, { wall: '#4a4350', floor: '#2a2630', lamp: '#ffbf6b', shelf: '#8a5f3c', rows: 4,
    things: ['#e06a3a', '#f0c445', '#1f8f8b', '#ece3cf', '#a3324a', '#3a4c8c'] })],
  [['coffee', 'tea'], room(3, { wall: '#d9c4a2', floor: '#7c5a3e', lamp: WARM, shelf: '#7a5433', rows: 2, counter: '#6b442c',
    things: ['#f3ece0', '#2f6b6a', '#b8412f', '#e2b34a', '#3a2c24'],
    extra: (c, w, h) => {
      someone(c, w * 0.42, h * 0.43, '#e0b08a', '#33383d', '#5a3a22');
      fill(c, '#c9ccd0', w * 0.55, h * 0.48, 22, 12);
      fill(c, '#5b6066', w * 0.55, h * 0.56, 22, 2);
    } })],
  [['bread', 'sandwiches', 'chocolate'], room(4, { wall: '#ecd9b2', floor: '#a7794e', lamp: WARM, shelf: '#8c6239', rows: 3, counter: '#e8dfcb',
    things: ['#b06a2c', '#c98a44', '#8f4f22', '#dca85e', '#a65f2a'],
    extra: (c, w, h) => { someone(c, w * 0.62, h * 0.43, '#a56b45', '#f4f0e6', '#2a201c'); } })],
  [['tacos', 'burritos', 'biryani', 'pizza', 'dumplings'], room(5, { wall: '#a5492f', floor: '#5a3524', lamp: '#ffd88a', shelf: '#4a2c1e', rows: 1,
    things: ['#e9b63c', '#2f7f6a', '#efe6cf', '#d9713a'], extra: tables })],
  // Green tiles and steel, with the big pan at the back.
  [['dosa'], room(15, { wall: '#f3dfae', floor: '#6d4a34', lamp: '#ffe2a0', shelf: '#b9c0c2', rows: 1,
    things: ['#c9ced2', '#d8a63c', '#e8ecec', '#c9ced2'],
    extra: (c, w, h) => {
      for (let x = 0; x < w; x += 8) for (const y of [0.47, 0.55]) fill(c, (x / 8) % 2 === 0 ? '#2f7a48' : '#3d8f57', x, h * y, 7.4, h * 0.074);
      fill(c, '#9aa2a6', w * 0.3, h * 0.62, w * 0.4, h * 0.2);
      fill(c, '#26282b', w * 0.32, h * 0.6, w * 0.36, h * 0.03);
      disc(c, '#e6ab52', w * 0.44, h * 0.6, 9, 0.22);
      someone(c, w * 0.56, h * 0.42, '#7d4a2c', '#f6f1e2', '#17120f');
      tables(c, w, h);
    } })],
  // Dark plum, with brass lamps and long curtains.
  [['curry'], room(16, { wall: '#7a2a55', floor: '#3c1c26', lamp: '#ffc86a', shelf: '#e0ae52', rows: 1,
    things: ['#1f9aa0', '#d8a63c', '#d43f6a', '#e8dcc0'],
    extra: (c, w, h) => {
      for (const x of [0, w - 15]) for (let n = 0; n < 3; n += 1) fill(c, n % 2 === 0 ? '#1f7a80' : '#2b959b', x + n * 5, 0, 5, h * 0.82);
      for (const x of [0.33, 0.67]) {
        c.fillStyle = '#e0ae52';
        c.beginPath();
        c.arc(w * x, h * 0.48, 9.5, Math.PI, 0);
        c.fill();
        c.fillStyle = '#4a1238';
        c.beginPath();
        c.arc(w * x, h * 0.48, 7.8, Math.PI, 0);
        c.fill();
        fill(c, '#4a1238', w * x - 7.8, h * 0.48, 15.6, h * 0.12);
      }
      tables(c, w, h);
    } })],
  [['clothes', 'shoes', 'bags'], room(6, { wall: '#d8d0c2', floor: '#a58f74', lamp: '#fff3d6', shelf: '#6c6258', rows: 1,
    things: ['#b8412f', '#37508c', '#e0b13c', '#efe6d3', '#7a3b5e'],
    extra: rail(['#b8412f', '#2f6f6a', '#e0b13c', '#37508c', '#7a3b5e', '#efe6d3', '#d9713a', '#33383d']) })],
  [['plants'], room(7, { wall: '#cfd9c0', floor: '#8f8a78', lamp: '#fff6da', shelf: '#8c6a48', rows: 2,
    things: ['#c8693f', '#efe6d3', '#2f6f6a'],
    extra: (c, w, h) => {
      const roll = dice(23);
      for (let n = 0; n < 46; n += 1) disc(c, ['#2f6b45', '#4f8f56', '#7fae5c', '#1f4f38'][n % 4] ?? '#2f6b45', roll() * w, h * (0.2 + roll() * 0.6), 3 + roll() * 5, 0.7); // prettier-ignore
    } })],
  [['curios', 'pirate', 'scent'], room(8, { wall: '#3f4a3e', floor: '#38281f', lamp: '#ffcf7a', shelf: '#7d5a30', rows: 4,
    things: ['#d8c79a', '#8fb7ae', '#c4a25a', '#e8dfc8', '#6b3a2a', '#a9c3c0'] })],
  [['homeware', 'eyewear', 'knives', 'cats'], room(9, { wall: '#efe5d3', floor: '#b99a75', lamp: '#fff3d6', shelf: '#b08a60', rows: 3,
    things: ['#d98a6e', '#8fb0a4', '#f8f3e8', '#b8a07a', '#5f7f94'] })],
  [['icecream'], room(10, { wall: '#fbe3d6', floor: '#f2d7bf', lamp: '#ffffff', shelf: '#ffffff', rows: 1, counter: '#8fd0c8',
    things: ['#f08aa0', '#f6d36b', '#9ed6b8', '#ffffff', '#a9744f'],
    extra: (c, w, h) => {
      ['#f7a9b7', '#fff0c9', '#a9744f', '#b8dfb0', '#f6b65c', '#d9c3ec', '#fff8ef'].forEach((scoop, n) => { disc(c, scoop, w * 0.26 + n * 10.5, h * 0.62, 4.6, 0.6); }); // prettier-ignore
      someone(c, w * 0.5, h * 0.38, '#7a4d33', '#ffffff', '#1c1614');
    } })],
  [['bikes', 'hardware'], room(11, { wall: '#c9ccc8', floor: '#8b8a84', lamp: '#fdf6e0', shelf: '#4d5257', rows: 3,
    things: ['#d1432f', '#f0c445', '#2a5f94', '#2b2f33', '#e9e6dc', '#e07a2a'] })],
  [['bar'], room(12, { wall: '#7a2f2a', floor: '#2d1a18', lamp: '#ffb765', shelf: '#4a2a1e', rows: 3, counter: '#3a2119',
    things: ['#3f7a45', '#c98f3a', '#7a3b1e', '#d9d2b8', '#1f5f74'],
    extra: (c, w, h) => { someone(c, w * 0.36, h * 0.44, '#c98f66', '#1d2430', '#16110f'); } })],
  [['market'], room(13, { wall: '#e3dcc6', floor: '#a8a294', lamp: '#ffffff', shelf: '#f4f1e8', rows: 4,
    things: ['#d1432f', '#f0c445', '#3f7d44', '#e07a2a', '#f4f1e8', '#37508c'] })],
  [['music', 'stage'], curtain('#7c1f2c', 'rgba(255,220,150,0.55)')],
] as const); // prettier-ignore

/** Behind the windows of the ice cream on the corner, and always somebody at the case. */
export const SCOOPS: Paint = room(17, { wall: '#ffd9d2', floor: '#e9b9a0', lamp: '#fff6df', shelf: '#ffffff', rows: 1, counter: '#fff4e4',
  things: ['#3f7d4b', '#f6d36b', '#8e6bbf', '#ffffff', '#e04b60'],
  extra: (c, w, h) => {
    ['#8e6bbf', '#f4e3b2', '#6f6a68', '#a9c97a', '#f29a4a', '#caa27a', '#ffffff', '#e77c8e'].forEach((scoop, n) => { disc(c, scoop, w * 0.24 + n * 9.4, h * 0.62, 4.4, 0.6); });
    // The picture is drawn out over the whole front, so they are thin here to be people there.
    const slim = (x: number, y: number, skin: string, coat: string, hair: string, size: number): void => {
      c.save();
      c.translate(x, 0);
      c.scale(0.5, 1);
      someone(c, 0, y, skin, coat, hair, size);
      c.restore();
    };
    slim(w * 0.36, h * 0.44, '#c98f66', '#e04b60', '#16110f', 0.95);
    slim(w * 0.64, h * 0.44, '#8d5636', '#e04b60', '#1c1614', 0.95);
    [['#7a4d33', '#4d8fc7'], ['#e3b088', '#f0c445'], ['#a86f48', '#3f7d4b'], ['#e8c4a2', '#2b2f33'], ['#6e3f28', '#e9e6dc'], ['#d9a27a', '#7d5ba6'], ['#8d5636', '#e88f4a']].forEach(([skin, coat], n) => { slim(w * (0.07 + n * 0.143), h * (0.56 + (n % 3) * 0.02), skin ?? '#a86f48', coat ?? '#2b2f33', n % 2 === 0 ? '#231a16' : '#5a3a24', 1.05); });
  } }); // prettier-ignore

export const BACKDROPS: readonly Paint[] = Object.freeze(ROOMS.map(([, paint]) => paint));
export const backdropOf = (goods: Goods): number =>
  Math.max(0, ROOMS.findIndex(([who]) => who.includes(goods))); // prettier-ignore
