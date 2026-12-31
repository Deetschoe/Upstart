/**
 * What is on the walls of a station: its own tiles, its name, the map of the lines, a mural, and
 * the letters every board in it is spelled with. One canvas, painted again for the next station.
 *
 * The tiles and colours follow the real stations. Nothing here is copied from a photograph.
 */

import { BufferAttribute, BufferGeometry, DynamicDrawUsage } from 'three';

import type { Brush } from '../places/sheet.js';
import { uvOf, type Picture } from '../sights/picture.js';
import { STATIONS, type Station } from './stations.js';
import { abs, cosOf, floorOf, max, min, PI, sinOf, sqrt } from './numbers.js'; // prettier-ignore

type Box = readonly [x: number, y: number, w: number, h: number];
const FONT = 'Helvetica, Arial, sans-serif';

/** Where everything is on the canvas, in pixels. */
export const BOXES = Object.freeze({
  wall: [0, 0, 1024, 256],
  name: [0, 256, 1024, 56],
  map: [0, 312, 448, 264],
  mural: [448, 312, 576, 168],
  exitA: [448, 480, 288, 48],
  exitB: [736, 480, 288, 48],
  booth: [448, 528, 192, 48],
  back: [640, 528, 192, 48],
  trains: [832, 528, 192, 48],
  machine: [0, 576, 192, 288],
  poster0: [192, 576, 144, 192],
  poster1: [336, 576, 144, 192],
  poster2: [480, 576, 144, 192],
  poster3: [624, 576, 144, 192],
  platform: [768, 576, 256, 192],
  gate: [192, 768, 96, 96],
  stop: [288, 768, 96, 96],
  round: [384, 768, 96, 96],
  tickets: [480, 768, 288, 48],
  fine: [480, 816, 288, 48],
  letters: [0, 896, 1024, 128],
} as const satisfies Record<string, Box>);
export type PieceName = keyof typeof BOXES;

export const pieceUv = (name: PieceName): readonly [number, number, number, number] => {
  const [x, y, w, h] = BOXES[name];
  return uvOf(x, y, w, h);
};
/** A part of a piece, by fractions of it from its left and its top. */
export function partUv(
  name: PieceName,
  left: number,
  top: number,
  wide: number,
  high: number,
): readonly [number, number, number, number] {
  const [x, y, w, h] = BOXES[name];
  return uvOf(x + w * left, y + h * top, w * wide, h * high);
}

export interface Palette {
  readonly tiles: readonly number[];
  readonly pattern: 'waves' | 'hex' | 'slabs' | 'bricks';
  readonly floor: number;
  readonly floorDark: number;
  readonly concrete: number;
  readonly ceiling: number;
  readonly metal: number;
  /** The one colour somebody remembers. */
  readonly accent: number;
  readonly second: number;
}

const MISSION_16: Palette = {
  tiles: [0xe9e4d2, 0xa9c4cb, 0x7f8f4a, 0x3f9c98, 0xb9c154, 0x9a9f9b, 0xdcd9c6, 0x5fb0a8],
  pattern: 'waves', floor: 0xb9b2a6, floorDark: 0x8f877b, concrete: 0xb8b0a2, ceiling: 0x6b3a22,
  metal: 0xc6c9cb, accent: 0x3f9c98, second: 0xb9c154,
}; // prettier-ignore
const MISSION_24: Palette = {
  ...MISSION_16,
  tiles: [0xb4532f, 0xd9a13a, 0xc9a26e, 0xe6c56a, 0x93402a, 0xd8b98c, 0xc6713d, 0xeed9a2],
  floor: 0xb58f73, floorDark: 0x8d6a52, accent: 0xc65a32, second: 0xe0a93a,
}; // prettier-ignore

const PALETTES: Readonly<Record<Station['style'], Palette>> = Object.freeze({
  mission: MISSION_16,
  embarcadero: {
    tiles: [0x7c3b30, 0x86453a, 0x6f332b, 0x8d5145], pattern: 'slabs', floor: 0xe4e1da,
    floorDark: 0xb9b4ab, concrete: 0xcfcbc3, ceiling: 0xf4f1e8, metal: 0xd3d6d8,
    accent: 0x8d4437, second: 0xd9c9a2,
  },
  montgomery: {
    tiles: [0xefece2, 0xe4e0d4, 0xf4f2ea, 0xdad5c6], pattern: 'hex', floor: 0xa99f92,
    floorDark: 0x7f766b, concrete: 0xd8d3c7, ceiling: 0xe9e5da, metal: 0xc4c7c8,
    accent: 0xb98a3c, second: 0x4c7a92,
  },
  powell: {
    tiles: [0xf4f2ec, 0xe7e4dc, 0xfbfaf6, 0xdedad0], pattern: 'hex', floor: 0x8f8a84,
    floorDark: 0x6d6863, concrete: 0xdcd8cf, ceiling: 0xf1eee6, metal: 0xc4c7c8,
    accent: 0xc23b32, second: 0xe9b949,
  },
  civic: {
    tiles: [0xd9ddd2, 0xc8cfc3, 0x6f8f80, 0xe6e8e0, 0x4f7567], pattern: 'bricks', floor: 0xa8a59c,
    floorDark: 0x7e7b73, concrete: 0xc9c6bb, ceiling: 0xe2dfd4, metal: 0xc4c7c8,
    accent: 0x3f6f60, second: 0xc9a24b,
  },
  glen: {
    tiles: [0x3f444a, 0x4a5056, 0x363b41, 0x545a60], pattern: 'slabs', floor: 0xe6e3dc,
    floorDark: 0xc4c0b7, concrete: 0xb3aca0, ceiling: 0xa8a195, metal: 0xcfd1d2,
    accent: 0x2f62a8, second: 0xd8392f,
  },
  balboa: {
    tiles: [0xb9b2a5, 0xaaa396, 0xc4bdb0, 0x2f6fa5], pattern: 'bricks', floor: 0x9d978b,
    floorDark: 0x7a7469, concrete: 0xaea698, ceiling: 0xa49c8f, metal: 0xb9bcbd,
    accent: 0x2f6fa5, second: 0xe0b13a,
  },
  airport: {
    tiles: [0xe8eceb, 0xd5dedd, 0x7fb3b1, 0xf2f4f3], pattern: 'slabs', floor: 0xcfcac0,
    floorDark: 0xa7a298, concrete: 0xd6d2c8, ceiling: 0xf0f2f0, metal: 0xd3d6d8,
    accent: 0x2a8f8c, second: 0xe5d6a8,
  },
}); // prettier-ignore

export const paletteOf = ({ style, index }: Pick<Station, 'style' | 'index'>): Palette =>
  style === 'mission' && index === 5 ? MISSION_24 : PALETTES[style];

const css = (hex: number, alpha = 1): string =>
  `rgba(${String((hex >> 16) & 255)},${String((hex >> 8) & 255)},${String(hex & 255)},${String(alpha)})`;

function dice(seed: number): () => number {
  let state = (seed * 7919 + 1013) % 2147483647;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

function write(
  c: Brush,
  text: string,
  x: number,
  y: number,
  px: number,
  ink: string,
  weight = '700',
  align: CanvasTextAlign = 'left',
  most = 9999,
): void {
  c.font = `${weight} ${String(px)}px ${FONT}`;
  c.fillStyle = ink;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(text, x, y, most);
}

// -- Walls -----------------------------------------------------------------------------------------

function paintWall(c: Brush, w: number, h: number, look: Palette, seed: number): void {
  const roll = dice(seed + 3);
  const { tiles, pattern } = look;
  const pick = (n: number): number => tiles[((n % tiles.length) + tiles.length) % tiles.length] ?? 0; // prettier-ignore
  const shade = (): void => {
    c.globalAlpha = 0.09;
    c.fillStyle = roll() < 0.5 ? '#000' : '#fff';
  };
  c.fillStyle = css(look.concrete);
  c.fillRect(0, 0, w, h);
  if (pattern === 'waves') {
    // Big tiles laid in bands that swell and lean like the crowns of trees in a wind.
    const size = 32;
    for (let row = 0; row < h / size; row += 1) {
      for (let column = 0; column < w / size; column += 1) {
        // Whole waves, so that one end of the wall meets the other.
        const at = (column / (w / size)) * PI * 2;
        const crown = sinOf(at * 2 + row * 0.55) + 0.7 * sinOf(at * 5 - row * 0.8);
        const up = 1 - row / (h / size);
        const n = floorOf((crown + 2) * 1.7 + up * 3.2 + (roll() < 0.18 ? 1 : 0));
        c.fillStyle = css(pick(n));
        c.fillRect(column * size, row * size, size, size);
        shade();
        c.globalAlpha = roll() * 0.12;
        c.fillRect(column * size, row * size, size, size);
        c.globalAlpha = 1;
      }
    }
    c.strokeStyle = 'rgba(60,54,46,.35)';
    c.lineWidth = 1.4;
    for (let x = 0; x <= w; x += size) c.strokeRect(x, -4, size, h + 8);
    for (let y = 0; y <= h; y += size) c.strokeRect(-4, y, w + 8, size);
    return;
  }
  if (pattern === 'hex') {
    // A white relief: every six-sided cup is lit from above and dark under its lip.
    const across = 1024 / 16;
    const r = across / sqrt(3);
    c.fillStyle = css(pick(0));
    c.fillRect(0, 0, w, h);
    for (let row = -1; row < h / (r * 1.5) + 1; row += 1) {
      for (let column = -1; column <= 16; column += 1) {
        const [x, y] = [column * across + (row % 2 === 0 ? 0 : across / 2), row * r * 1.5];
        const deep = 0.35 + 0.65 * abs(sinOf(column * 1.7 + row * 2.3 + seed));
        const six = (size: number): void => {
          c.beginPath();
          for (let k = 0; k < 6; k += 1) {
            const turn = (k / 6) * PI * 2 + PI / 6;
            c.lineTo(x + cosOf(turn) * size, y + sinOf(turn) * size);
          }
          c.closePath();
        };
        six(r * 0.97);
        c.fillStyle = css(pick(1));
        c.fill();
        const fall = c.createLinearGradient(x, y - r, x, y + r);
        fall.addColorStop(0, `rgba(60,50,40,${String(0.42 * deep)})`);
        fall.addColorStop(0.55, 'rgba(120,110,95,.05)');
        fall.addColorStop(1, 'rgba(255,255,255,.75)');
        six(r * 0.78);
        c.fillStyle = fall;
        c.fill();
        six(r * 0.3);
        c.fillStyle = css(pick(2));
        c.fill();
      }
    }
    return;
  }
  const [wide, high] = pattern === 'slabs' ? [128, 128] : [64, 21.34];
  for (let row = 0; row * high < h; row += 1) {
    const shift = pattern === 'bricks' && row % 2 === 1 ? wide / 2 : 0;
    // One band in the station's colour, as high as a hand.
    const isBand = pattern === 'bricks' && (row === 6 || row === 7);
    for (let x = -shift; x < w; x += wide) {
      c.fillStyle = css(isBand ? pick(tiles.length - 1) : pick(floorOf(roll() * min(4, tiles.length)))); // prettier-ignore
      c.fillRect(x, row * high, wide - 1.6, high - 1.6);
      if (pattern !== 'slabs') continue;
      // Grain, so that stone is not paper.
      for (let n = 0; n < 60; n += 1) {
        c.globalAlpha = 0.1 + roll() * 0.14;
        c.fillStyle = roll() < 0.6 ? '#1a1210' : '#f3dfd2';
        c.fillRect(x + roll() * wide, (row + roll()) * high, 1 + roll() * 3, 1 + roll() * 2);
      }
      c.globalAlpha = 1;
    }
  }
}

/** Over the way down in the Mission: a frieze of people going somewhere, and the train among them. */
function paintFrieze(c: Brush, w: number, h: number, look: Palette, seed: number): void {
  const roll = dice(seed + 11);
  c.fillStyle = '#ece4d0';
  c.fillRect(0, 0, w, h);
  c.fillStyle = css(look.accent, 0.22);
  c.fillRect(0, h * 0.72, w, h);
  // The train.
  const [tx, ty, tw, th] = [w * 0.33, h * 0.3, w * 0.36, h * 0.46];
  c.fillStyle = '#c9cfd2';
  c.beginPath();
  c.roundRect(tx, ty, tw, th, [26, 8, 4, 4]);
  c.fill();
  c.fillStyle = '#2c5f9a';
  c.fillRect(tx, ty + th * 0.66, tw, th * 0.12);
  for (let n = 0; n < 5; n += 1) {
    c.fillStyle = '#33444f';
    c.fillRect(tx + 16 + n * (tw - 24) / 5, ty + th * 0.16, (tw - 24) / 5 - 8, th * 0.36); // prettier-ignore
    c.fillStyle = css([0x8a5a3c, 0xd9a07a, 0x5a3a28, 0xe8c3a0, 0xa8714e][n] ?? 0);
    c.beginPath();
    c.arc(tx + 34 + (n * (tw - 24)) / 5, ty + th * 0.4, 9, 0, 7);
    c.fill();
  }
  // Everybody walks one way, as on an old temple, with a bag, a child or a guitar.
  const coats = [look.accent, look.second, 0xb5462f, 0x2c4a6e, 0xd8a13a, 0x6a4a78, 0x3a3a3a];
  const walkers = [0.03, 0.1, 0.17, 0.245, 0.73, 0.8, 0.875, 0.945];
  for (const [n, at] of walkers.entries()) {
    const x = w * at + 14;
    const tall = h * (n === 2 ? 0.42 : 0.62 + roll() * 0.08);
    const foot = h * 0.94;
    c.strokeStyle = c.fillStyle = css(coats[n % coats.length] ?? 0);
    c.lineWidth = 9;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x - 9, foot);
    c.lineTo(x, foot - tall * 0.42);
    c.lineTo(x + 12, foot);
    c.stroke();
    c.beginPath();
    c.moveTo(x - 11, foot - tall * 0.4);
    c.lineTo(x + 11, foot - tall * 0.4);
    c.lineTo(x + 9, foot - tall * 0.82);
    c.lineTo(x - 9, foot - tall * 0.82);
    c.fill();
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(x, foot - tall * 0.76);
    c.lineTo(x + 17, foot - tall * 0.56);
    c.stroke();
    c.fillStyle = css([0x8a5a3c, 0xd9a07a, 0x5a3a28, 0xe8c3a0][n % 4] ?? 0);
    c.beginPath();
    c.arc(x + 2, foot - tall * 0.93, tall * 0.085, 0, 7);
    c.fill();
    if (n % 3 === 0) {
      c.fillStyle = '#7a4a2a';
      c.fillRect(x + 12, foot - tall * 0.5, 15, 15);
    }
  }
  c.strokeStyle = 'rgba(70,60,45,.28)';
  c.lineWidth = 1.2;
  for (let x = 0; x < w; x += 28) c.strokeRect(x, -2, 28, h + 4);
  for (let y = 0; y < h; y += 28) c.strokeRect(-2, y, w + 4, 28);
}

/** Marble in colours, and not one right angle in it. */
function paintMarble(c: Brush, w: number, h: number, look: Palette, seed: number): void {
  const roll = dice(seed + 21);
  c.fillStyle = '#e9e6de';
  c.fillRect(0, 0, w, h);
  const stones = [0xe9e6de, 0x5c7a62, 0xa8432f, 0xd8d2c4, 0x7e8f7a, 0xc2714e, 0x39463e, look.accent, look.second]; // prettier-ignore
  const [columns, rows] = [11, 4];
  const corner = (i: number, k: number): readonly [number, number] => {
    const turn = sinOf(i * 12.9 + k * 78.2 + seed) * 43758.5;
    const [a, b] = [turn - floorOf(turn), turn * 7 - floorOf(turn * 7)];
    return [((i + (a - 0.5) * 0.7) * w) / columns, ((k + (b - 0.5) * 0.7) * h) / rows];
  };
  for (let i = -1; i <= columns; i += 1) {
    for (let k = -1; k <= rows; k += 1) {
      c.beginPath();
      for (const [di, dk] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
        c.lineTo(...corner(i + di, k + dk));
      } // prettier-ignore
      c.closePath();
      c.fillStyle = css(stones[floorOf(roll() * stones.length)] ?? 0);
      c.fill();
      c.strokeStyle = 'rgba(240,236,226,.8)';
      c.lineWidth = 2;
      c.stroke();
    }
  }
}

// -- The map ---------------------------------------------------------------------------------------

/** Ours, not theirs: how many lines share a stretch, and which stations are in this game. */
function paintMap(c: Brush, w: number, h: number, here: number): void {
  c.fillStyle = '#f6f4ee';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#cfe3ea';
  c.beginPath();
  c.moveTo(w * 0.47, 0);
  c.bezierCurveTo(w * 0.4, h * 0.3, w * 0.62, h * 0.5, w * 0.6, h);
  c.lineTo(w * 0.8, h);
  c.bezierCurveTo(w * 0.78, h * 0.6, w * 0.66, h * 0.35, w * 0.68, 0);
  c.fill();
  c.fillStyle = '#1b1b1d';
  c.fillRect(0, 0, w, 30);
  write(c, 'BART', 10, 16, 19, '#fff', '800');
  write(c, 'SYSTEM MAP (the part that runs)', 66, 16, 12, '#cfd2d6', '600');
  const spots = STATIONS.map((_, n): readonly [number, number] =>
    n === 8 ? [w * 0.42, h * 0.9] : [w * (0.5 - n * 0.052), h * (0.36 + n * 0.062)],
  );
  const colours = ['#f2c230', '#d8393a', '#4ca64c', '#2a9fd8'];
  colours.forEach((colour, n) => {
    const off = (n - 1.5) * 4.4;
    c.strokeStyle = colour;
    c.lineWidth = 4;
    c.lineJoin = 'round';
    c.beginPath();
    const ends = [
      [0.96, 0.18],
      [0.8, 0.16],
      [0.86, 0.9],
      [0.97, 0.66],
    ][n] ?? [1, 1];
    c.moveTo(w * (ends[0] ?? 1), h * (ends[1] ?? 1));
    c.lineTo(w * 0.77, h * 0.34 + off);
    for (const [x, y] of spots.slice(0, n < 2 ? 9 : 8)) c.lineTo(x + off * 0.5, y + off * 0.7);
    c.stroke();
  });
  STATIONS.forEach(({ name }, n) => {
    const [x, y] = spots[n] ?? [0, 0];
    c.fillStyle = n === here ? '#e23b2e' : '#fff';
    c.strokeStyle = '#1b1b1d';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x, y, n === here ? 8 : 5.5, 0, 7);
    c.fill();
    c.stroke();
    if (n < 8) write(c, name, x - 14, y, 11.5, '#1b1b1d', n === here ? '800' : '600', 'right');
    else write(c, name, x - 14, y, 11.5, '#1b1b1d', '700', 'right');
  });
  write(c, 'YOU ARE HERE', w - 10, h - 12, 11, '#e23b2e', '800', 'right');
  write(c, 'Berkeley', w * 0.84, h * 0.13, 12, '#1b1b1d', '700', 'center');
  write(c, 'not today', w * 0.84, h * 0.21, 10, '#7a7a7a', '600', 'center');
}

// -- Signs -----------------------------------------------------------------------------------------

function sign(
  c: Brush,
  w: number,
  h: number,
  text: string,
  ground = '#17181a',
  ink = '#fff',
): void {
  c.fillStyle = ground;
  c.fillRect(0, 0, w, h);
  write(c, text, w / 2, h / 2 + 1, h * 0.52, ink, '700', 'center', w - 16);
}

function exitSign(c: Brush, w: number, h: number, street: string): void {
  c.fillStyle = '#17181a';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#f2c230';
  c.fillRect(0, 0, 84, h);
  write(c, 'EXIT', 42, h / 2 + 1, 26, '#17181a', '800', 'center');
  write(c, street, 96, h / 2 + 1, 23, '#fff', '700', 'left', w - 106);
}

function paintMachine(c: Brush, w: number, h: number): void {
  c.fillStyle = '#2b5fa3';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#17181a';
  c.fillRect(0, 0, w, 34);
  write(c, 'TICKETS', w / 2, 18, 20, '#fff', '800', 'center');
  c.fillStyle = '#cdd2d6';
  c.fillRect(14, 48, w - 28, 210);
  c.fillStyle = '#0d1b2a';
  c.fillRect(28, 62, 100, 74);
  write(c, 'Tap here.', 78, 84, 15, '#ffb52e', '700', 'center');
  write(c, 'No, here.', 78, 108, 15, '#ffb52e', '700', 'center');
  for (let n = 0; n < 4; n += 1) {
    c.fillStyle = '#5b6268';
    c.fillRect(138, 64 + n * 18, 24, 12);
  }
  write(c, '1', 30, 152, 13, '#17181a', '800');
  write(c, '2', 30, 184, 13, '#17181a', '800');
  write(c, '3', 30, 216, 13, '#17181a', '800');
  c.fillStyle = '#17181a';
  c.fillRect(48, 148, 74, 9);
  c.fillRect(48, 180, 50, 9);
  c.fillStyle = '#f2c230';
  c.fillRect(110, 172, 52, 24);
  write(c, 'CASH', 136, 185, 13, '#17181a', '800', 'center');
  c.fillStyle = '#17181a';
  c.fillRect(48, 206, 114, 34);
  write(c, 'change, in theory', 105, 224, 11, '#cdd2d6', '600', 'center');
  c.fillStyle = '#1f4a82';
  c.fillRect(0, 264, w, 24);
}

const POSTERS: readonly { readonly ground: string; readonly ink: string; readonly lines: readonly string[]; readonly small: string }[] = [
  { ground: '#e9b949', ink: '#17181a', lines: ['WE FIXED', 'IT WITH', 'AI.'], small: 'It was a door.' },
  { ground: '#17342f', ink: '#d9f2e6', lines: ['YOUR', 'STARTUP', 'HERE'], small: 'for $40,000 a month' },
  { ground: '#d8392f', ink: '#fff', lines: ['MIND', 'THE', 'RUNWAY'], small: 'eleven weeks left' },
  { ground: '#f1ede2', ink: '#2c5f9a', lines: ['LOST:', 'ONE LEFT', 'AIRPOD'], small: 'it is on the track. leave it.' },
]; // prettier-ignore

function paintPoster(c: Brush, w: number, h: number, n: number): void {
  const poster = POSTERS[n];
  if (poster === undefined) return;
  c.fillStyle = '#8b9094';
  c.fillRect(0, 0, w, h);
  c.fillStyle = poster.ground;
  c.fillRect(5, 5, w - 10, h - 10);
  poster.lines.forEach((line, i) => {
    write(c, line, 16, 44 + i * 30, 27, poster.ink, '800', 'left', w - 32);
  });
  write(c, poster.small, 16, h - 24, 11, poster.ink, '600', 'left', w - 32);
}

function paintPlatformSign(c: Brush, w: number, h: number): void {
  c.fillStyle = '#17181a';
  c.fillRect(0, 0, w, h);
  write(c, '1', 30, h * 0.27, 60, '#f2c230', '800', 'center');
  write(c, 'SFO Airport', 62, h * 0.2, 25, '#fff', '700', 'left', w - 70);
  write(c, 'southbound', 62, h * 0.36, 18, '#b9bdc2', '600');
  c.fillStyle = '#3a3d41';
  c.fillRect(12, h / 2 - 1, w - 24, 2);
  write(c, '2', 30, h * 0.77, 60, '#2a9fd8', '800', 'center');
  write(c, 'Embarcadero', 62, h * 0.7, 25, '#fff', '700', 'left', w - 70);
  write(c, 'and East Bay, in theory', 62, h * 0.86, 16, '#b9bdc2', '600', 'left', w - 70);
}

/** All of the letters a board can show, twice as many a row as there are rows. */
export const LETTERS_FROM = 32;
const PER_ROW = 32;
const CELL = 32;
function paintLetters(c: Brush, w: number, h: number): void {
  c.fillStyle = '#000';
  c.fillRect(0, 0, w, h);
  for (let n = 0; n < 96; n += 1) {
    const text = String.fromCharCode(LETTERS_FROM + n);
    c.font = `700 27px Menlo, Consolas, monospace`;
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, (n % PER_ROW) * CELL + CELL / 2, floorOf(n / PER_ROW) * 42 + 21);
  }
}

/** Paints it all, a piece at a time. */
export function* paintStation(picture: Picture, station: Station): Generator<undefined, void> {
  const look = paletteOf(station);
  const { index, sign: name, entrances, style } = station;
  const put = (piece: PieceName, paint: (c: Brush, w: number, h: number) => void): void => {
    const [x, y, w, h] = BOXES[piece];
    picture.draw(x, y, w, h, (c) => {
      paint(c, w, h);
    });
  };
  put('wall', (c, w, h) => { paintWall(c, w, h, look, index); }); // prettier-ignore
  yield;
  put('name', (c, w, h) => {
    c.fillStyle = '#17181a';
    c.fillRect(0, 0, w, h);
    for (const at of [0.25, 0.75]) write(c, name, w * at, h / 2 + 2, 38, '#fff', '700', 'center', w * 0.46); // prettier-ignore
  });
  put('map', (c, w, h) => { paintMap(c, w, h, index); }); // prettier-ignore
  yield;
  put('mural', (c, w, h) => {
    (style === 'mission' ? paintFrieze : paintMarble)(c, w, h, look, index);
  });
  put('exitA', (c, w, h) => { exitSign(c, w, h, entrances[0]?.street ?? 'Street'); }); // prettier-ignore
  put('exitB', (c, w, h) => { exitSign(c, w, h, entrances[1]?.street ?? 'Street'); }); // prettier-ignore
  put('booth', (c, w, h) => { sign(c, w, h, 'Station Agent'); }); // prettier-ignore
  put('back', (c, w, h) => { sign(c, w, h, 'Back in 5 minutes', '#efe9d8', '#17181a'); }); // prettier-ignore
  put('trains', (c, w, h) => { sign(c, w, h, 'To trains', '#2c5f9a'); }); // prettier-ignore
  put('tickets', (c, w, h) => { sign(c, w, h, 'Tickets and cards', '#2c5f9a'); }); // prettier-ignore
  put('fine', (c, w, h) => { sign(c, w, h, 'Jump the gate: $25', '#efe9d8', '#b5302a'); }); // prettier-ignore
  put('machine', paintMachine);
  put('platform', paintPlatformSign);
  yield;
  for (const n of [0, 1, 2, 3] as const) {
    put(`poster${String(n)}` as PieceName, (c, w, h) => { paintPoster(c, w, h, n); }); // prettier-ignore
  }
  put('gate', (c, w, h) => {
    c.fillStyle = '#1d8f4e';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff';
    c.beginPath();
    for (const [x, y] of [[48, 12], [82, 48], [60, 48], [60, 84], [36, 84], [36, 48], [14, 48]] as const) c.lineTo(x, y); // prettier-ignore
    c.fill();
  });
  put('stop', (c, w, h) => {
    c.fillStyle = '#b5302a';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff';
    c.fillRect(14, 38, w - 28, 20);
  });
  put('round', (c, w, h) => {
    c.fillStyle = '#2c5f9a';
    c.fillRect(0, 0, w, h);
    write(c, 'BART', w / 2, h / 2 + 2, 34, '#fff', '800', 'center');
  });
  put('letters', paintLetters);
}

// -- Boards ----------------------------------------------------------------------------------------

export interface Line {
  /** Left end of its foot, and the way the letters run, in the metres of whoever owns it. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly dx: number;
  readonly dz: number;
  /** Height of a letter; it is 0.62 of that wide. */
  readonly high: number;
  readonly count: number;
}
export const LETTER_WIDE = 0.62;

/** Lines of text whose letters can be changed. One mesh, whatever it says. */
export interface Letters {
  readonly geometry: BufferGeometry;
  /** @returns Whether anything had to be written. */
  set(line: number, text: string): boolean;
  /** How bright, for the light there is. */
  shine(hexes: readonly number[], by: number): void;
}

export function createLetters(lines: readonly Line[]): Letters {
  const total = lines.reduce((sum, { count }) => sum + count, 0);
  const position = new Float32Array(total * 12);
  const uv = new Float32Array(total * 8);
  const colour = new Float32Array(total * 12);
  const normal = new Float32Array(total * 12);
  const index: number[] = [];
  const starts: number[] = [];
  let at = 0;
  for (const { x, y, z, dx, dz, high, count } of lines) {
    starts.push(at);
    const wide = high * LETTER_WIDE;
    for (let n = 0; n < count; n += 1) {
      const [l, r] = [n * wide, (n + 1) * wide];
      position.set([x + dx * l, y, z + dz * l, x + dx * r, y, z + dz * r, x + dx * r, y + high, z + dz * r, x + dx * l, y + high, z + dz * l], at * 12); // prettier-ignore
      for (let k = 0; k < 4; k += 1) normal.set([-dz, 0, dx], at * 12 + k * 3);
      index.push(at * 4, at * 4 + 1, at * 4 + 2, at * 4, at * 4 + 2, at * 4 + 3);
      at += 1;
    }
  }
  const geometry = new BufferGeometry();
  const uvs = new BufferAttribute(uv, 2).setUsage(DynamicDrawUsage);
  const colours = new BufferAttribute(colour, 3);
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setAttribute('color', colours);
  geometry.setAttribute('uv', uvs);
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  const [bx, by] = BOXES.letters;
  const shown: string[] = [];
  const set = (line: number, text: string): boolean => {
    const { count } = lines[line] ?? { count: 0 };
    const now = text.toUpperCase().slice(0, count).padEnd(count);
    if (shown[line] === now) return false;
    shown[line] = now;
    const from = starts[line] ?? 0;
    for (let n = 0; n < count; n += 1) {
      const code = min(95, max(0, now.charCodeAt(n) - LETTERS_FROM));
      const [u0, v0, u1, v1] = uvOf(bx + (code % PER_ROW) * CELL + 5, by + floorOf(code / PER_ROW) * 42 + 3, CELL - 10, 36); // prettier-ignore
      uv.set([u0, v0, u1, v0, u1, v1, u0, v1], (from + n) * 8);
    }
    uvs.needsUpdate = true;
    return true;
  };
  lines.forEach((_, n) => set(n, ''));
  return {
    geometry,
    set,
    shine(hexes, by_): void {
      lines.forEach(({ count }, line) => {
        const hex = hexes[line % hexes.length] ?? 0xffffff;
        const ink = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => (v / 255) ** 2.2 * by_); // prettier-ignore
        const from = (starts[line] ?? 0) * 12;
        for (let i = 0; i < count * 12; i += 1) colour[from + i] = ink[i % 3] ?? 1;
      });
      colours.needsUpdate = true;
    },
  };
}
