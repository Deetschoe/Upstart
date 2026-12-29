/** Everything that is painted at Pier 39 and Fisherman's Wharf: boards, signs, windows, machines. */

import {
  choose,
  dice,
  disc,
  fill,
  HAND,
  pill,
  SANS,
  SERIF,
  write,
  type Brush,
} from '../places/sheet.js';
import {
  crab,
  dressedWindow,
  hungSign,
  longBoard,
  roofBoard,
  sash,
  WINDOW_PX,
  WINDOWS,
} from './front-art.js';
import { uvOf, type Picture } from '../sights/picture.js';
import type { Building, Uv } from '../sights/scene.js';

/** What the shops on the pier sell. Nobody's real name is over a door here. */
export const TRADES = Object.freeze([
  'sweets',
  'plush',
  'shirts',
  'magnets',
  'socks',
  'crab',
  'kites',
  'hats',
] as const);
export type Trade = (typeof TRADES)[number];

const SIGNS: Readonly<Record<Trade, readonly [words: string, board: string, ink: string]>> =
  Object.freeze({
    sweets: ['TAFFY', '#c8375a', '#fff3df'],
    plush: ['SEA LION DEN', '#1d4f86', '#ffffff'],
    shirts: ['FOG WEAR', '#e9e2d0', '#7b2b22'],
    magnets: ['MAGNETS', '#e0a52c', '#2c2320'],
    socks: ['SOCK PIER', '#2c6a5c', '#fff1cf'],
    crab: ['CRAB HOUSE', '#a3301f', '#fff1cf'],
    kites: ['KITES', '#3a88b8', '#ffffff'],
    hats: ['THE HATTERY', '#33302e', '#f0c869'],
  });

/** The machines in the arcade. */
export const MACHINES = Object.freeze(['fortune', 'laugh', 'arm', 'piano'] as const);
export type Machine = (typeof MACHINES)[number];

const at = (x: number, y: number, w: number, h: number): Uv => uvOf(x, y, w, h);
const shopAt = (i: number): readonly [number, number] => [
  (i % 4) * 192,
  192 + Math.floor(i / 4) * 96,
];
const signAt = (i: number): readonly [number, number] => [
  (i % 4) * 192,
  384 + Math.floor(i / 4) * 40,
];

export const ART = Object.freeze({
  planks: at(640, 656, 256, 256),
  clap: at(128, 0, 128, 128),
  shingle: at(256, 0, 128, 128),
  sash: at(384, 0, 64, 96),
  sashLit: at(448, 0, 64, 96),
  tin: at(512, 0, 128, 128),
  brick: at(640, 0, 128, 128),
  wheel: at(768, 0, 256, 256),
  pier: at(0, 464, 512, 128),
  flag: at(384, 96, 64, 32),
  stripe: at(448, 96, 64, 32),
  crabBoard: at(512, 464, 192, 128),
  stop: at(704, 464, 64, 128),
  rounding: at(0, 592, 512, 64),
  number: at(512, 592, 128, 64),
  harbour: at(640, 592, 128, 64),
  stall: at(768, 256, 256, 96),
  arcade: at(768, 352, 256, 64),
  mark: at(768, 416, 96, 96),
  view: at(864, 416, 160, 96),
  floor: at(768, 512, 128, 128),
  wall: at(896, 512, 128, 128),
  lapis: at(0, 128, 128, 64),
  steel: at(128, 128, 128, 64),
  pane: at(256, 128, 128, 64),
  crabRound: at(768, 912, 112, 112),
  fishRound: at(880, 912, 112, 112),
  crabLong: at(0, 880, 256, 32),
  fishLong: at(256, 880, 256, 32),
});
const windowAt = (i: number, isLit: boolean): readonly [number, number] => [
  ((i % WINDOWS) + (isLit ? WINDOWS : 0)) * WINDOW_PX[0],
  912,
];
/** A window with shutters and flowers. */
export const windowUv = (i: number, isLit: boolean): Uv => at(...windowAt(i, isLit), ...WINDOW_PX);
const emblemAt = (i: number): readonly [number, number] => [384 + i * 48, 128];
export const emblemUv = (trade: Trade): Uv => at(...emblemAt(TRADES.indexOf(trade)), 48, 64);
const machineAt = (i: number): readonly [number, number] => [i * 160, 656];
export const machineUv = (one: Machine): Uv => at(...machineAt(MACHINES.indexOf(one)), 160, 224);
export const shopUv = (trade: Trade): Uv => at(...shopAt(TRADES.indexOf(trade)), 192, 96);
export const signUv = (trade: Trade): Uv => at(...signAt(TRADES.indexOf(trade)), 192, 40);

/** Eight metres of deck: narrow boards, silver with salt, their nails and their gaps. */
function planks(c: Brush): void {
  const roll = dice(39);
  for (let i = 0; i < 40; i += 1) {
    const y = i * 6.4;
    const tone = choose(roll, ['#a89a88', '#9b8c7a', '#b2a493', '#8f8170', '#a19584'], '#a89a88');
    fill(c, tone, 0, y, 256, 6.4);
    for (let k = 0; k < 9; k += 1) {
      const grain = `rgba(60,48,38,${(0.04 + roll() * 0.09).toFixed(3)})`;
      fill(c, grain, roll() * 256, y + 0.8 + roll() * 4.6, 20 + roll() * 60, 0.6);
    }
    fill(c, 'rgba(38,30,24,0.55)', 0, y + 5.7, 256, 0.7);
    for (const butt of [Math.floor(roll() * 8) * 32, Math.floor(roll() * 8) * 32]) {
      fill(c, 'rgba(38,30,24,0.5)', butt, y, 0.8, 6.4);
      for (const x of [butt - 2.6, butt + 3.2]) disc(c, '#5d5147', x, y + 3.2, 0.7);
    }
  }
  // Fifty years of dropped ice cream.
  for (let i = 0; i < 26; i += 1)
    disc(c, 'rgba(60,50,42,0.07)', roll() * 256, roll() * 256, 3 + roll() * 9, 0.6);
}

/** Four metres of wall, white so that any colour can go over it. */
function clapboard(c: Brush): void {
  const roll = dice(12);
  for (let i = 0; i < 20; i += 1) {
    const y = i * 6.4;
    fill(c, choose(roll, ['#f6f4ef', '#f0eee8', '#faf8f4'], '#f6f4ef'), 0, y, 128, 6.4);
    fill(c, 'rgba(52,48,44,0.34)', 0, y + 5.5, 128, 0.9);
    fill(c, 'rgba(255,255,255,0.7)', 0, y, 128, 0.7);
    fill(c, 'rgba(70,60,50,0.18)', Math.floor(roll() * 14) * 9, y, 0.7, 6.4);
  }
}

function shingles(c: Brush): void {
  const roll = dice(77);
  fill(c, '#8f8f8f', 0, 0, 128, 128);
  for (let row = 0; row < 16; row += 1) {
    for (let k = -1; k < 13; k += 1) {
      const x = k * 10.67 + (row % 2) * 5.3;
      const v = 178 + Math.floor(roll() * 60);
      fill(c, `rgb(${String(v)},${String(v)},${String(v - 5)})`, x, row * 8, 10, 7.4);
    }
    fill(c, 'rgba(0,0,0,0.28)', 0, row * 8 + 7.1, 128, 0.9);
  }
}

const row = (n: number, w: number, put: (x: number, i: number) => void): void => {
  for (let i = 0; i < n; i += 1) put(((i + 0.5) / n) * w, i);
};
const BRIGHT = ['#e8553d', '#f2b134', '#3a88b8', '#58a56b', '#f4a6bf', '#ffffff', '#7a5aa8'];

/** What is in the window, 192 by 96: a dim shop, its shelves and what it is all about. */
const SHELF: Readonly<Record<Trade, (c: Brush, roll: () => number) => void>> = {
  sweets(c, roll) {
    for (const y of [40, 84])
      row(9, 192, (x) => {
        pill(c, 'rgba(255,255,255,0.35)', x - 9, y - 27, 18, 27, 4);
        for (let k = 0; k < 14; k += 1)
          disc(c, choose(roll, BRIGHT, '#fff'), x - 6 + roll() * 12, y - 3 - roll() * 18, 2.6);
        fill(c, '#d8d2c4', x - 8, y - 29, 16, 3);
      });
  },
  plush(c, roll) {
    for (const y of [44, 88])
      row(6, 192, (x) => {
        const tone = choose(roll, ['#8a5c38', '#4e3a2c', '#c2935c', '#6f7d86'], '#8a5c38');
        // A sea lion with its nose up, thirty times over.
        disc(c, tone, x - 3, y - 7, 11, 0.6);
        c.fillStyle = tone;
        c.beginPath();
        c.moveTo(x - 2, y - 4);
        c.lineTo(x + 3, y - 24);
        c.lineTo(x + 10, y - 22);
        c.lineTo(x + 8, y - 3);
        c.fill();
        disc(c, tone, x + 8, y - 24, 5.4);
        disc(c, '#17110d', x + 13, y - 26, 1.7);
        disc(c, '#17110d', x + 8.5, y - 26, 1);
      });
  },
  shirts(c, roll) {
    row(7, 192, (x) => {
      const tone = choose(roll, BRIGHT, '#3a88b8');
      c.fillStyle = tone;
      c.beginPath();
      c.moveTo(x - 7, 20);
      c.lineTo(x + 7, 20);
      c.lineTo(x + 14, 30);
      c.lineTo(x + 9, 35);
      c.lineTo(x + 9, 70);
      c.lineTo(x - 9, 70);
      c.lineTo(x - 9, 35);
      c.lineTo(x - 14, 30);
      c.fill();
      disc(c, 'rgba(255,255,255,0.8)', x, 43, 4.5);
      fill(c, tone, x - 1, 40, 2, 6);
    });
    fill(c, '#c6b79c', 0, 16, 192, 2);
    row(12, 192, (x) => fill(c, choose(roll, BRIGHT, '#fff'), x - 6, 80, 13, 9));
  },
  magnets(c, roll) {
    for (let y = 14; y < 90; y += 12)
      row(15, 192, (x) => fill(c, choose(roll, BRIGHT, '#fff'), x - 4 + roll() * 2, y, 8, 7));
  },
  socks(c, roll) {
    for (const y of [12, 54])
      row(12, 192, (x) => {
        const tone = choose(roll, BRIGHT, '#fff');
        fill(c, tone, x - 4, y, 7, 24);
        fill(c, tone, x - 4, y + 20, 13, 8);
        for (let k = 0; k < 3; k += 1)
          fill(c, 'rgba(255,255,255,0.75)', x - 4, y + 3 + k * 6, 7, 2);
      });
  },
  crab(c, roll) {
    fill(c, '#dfe9ea', 0, 60, 192, 36);
    row(7, 192, (x) => {
      const y = 70 + roll() * 6;
      crab(c, x, y, 0.62, '#d8532f');
    });
    row(4, 192, (x) => {
      disc(c, '#fff0c8', x, 26, 9);
      fill(c, '#3b302a', x - 0.7, 0, 1.4, 18);
    });
  },
  kites(c, roll) {
    row(6, 192, (x) => {
      const [y, r] = [28 + roll() * 34, 15];
      const one = choose(roll, BRIGHT, '#e8553d');
      c.fillStyle = one;
      c.beginPath();
      c.moveTo(x, y - r);
      c.lineTo(x + r * 0.75, y);
      c.lineTo(x, y + r * 1.2);
      c.lineTo(x - r * 0.75, y);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.55)';
      c.beginPath();
      c.moveTo(x, y - r);
      c.lineTo(x, y + r * 1.2);
      c.lineTo(x - r * 0.75, y);
      c.fill();
    });
  },
  hats(c, roll) {
    for (const y of [38, 82])
      row(7, 192, (x) => {
        const tone = choose(
          roll,
          ['#2f2b28', '#8a5a34', '#dcc79a', '#6b2f2a', '#5b6a6d'],
          '#2f2b28',
        );
        disc(c, tone, x, y, 13, 0.28);
        pill(c, tone, x - 7, y - 14, 14, 14, 4);
        fill(c, '#d9a441', x - 7, y - 5, 14, 2.6);
      });
  },
};

function shopWindow(c: Brush, trade: Trade, seed: number): void {
  const [, board] = SIGNS[trade];
  const inside = c.createLinearGradient(0, 0, 0, 96);
  inside.addColorStop(0, '#6a4d33');
  inside.addColorStop(0.4, '#c89a5e');
  inside.addColorStop(1, '#7d5a3a');
  c.fillStyle = inside;
  c.fillRect(0, 0, 192, 96);
  SHELF[trade](c, dice(200 + seed));
  c.fillStyle = 'rgba(214,234,244,0.16)';
  c.beginPath();
  c.moveTo(20, 96);
  c.lineTo(66, 0);
  c.lineTo(104, 0);
  c.lineTo(58, 96);
  c.fill();
  for (const x of [0, 62, 124, 186]) fill(c, board, x, 0, 6, 96);
  fill(c, board, 0, 0, 192, 5);
  fill(c, board, 0, 90, 192, 6);
}

/** Round the wheel in the letters of the old sign painters. */
function wheel(c: Brush): void {
  fill(c, '#5b3a22', 0, 0, 256, 256);
  c.translate(128, 128);
  disc(c, '#4b2e1a', 0, 0, 127);
  disc(c, '#9a6636', 0, 0, 122);
  disc(c, '#f3e8cd', 0, 0, 110);
  disc(c, '#9a6636', 0, 0, 62);
  disc(c, '#fbf3df', 0, 0, 57);
  const ring = (text: string, from: number, step: number, r: number, flip: number): void => {
    [...text].forEach((letter, i) => {
      c.save();
      c.rotate(from + (i - (text.length - 1) / 2) * step);
      write(c, letter, 0, flip * r, {
        font: `700 31px ${SERIF}`,
        colour: '#6a2f16',
        align: 'center',
      });
      c.restore();
    });
  };
  ring("FISHERMAN'S", 0, 0.29, -86, 1);
  ring('WHARF', 0, -0.33, 86, 1);
  crab(c, 0, 8, 1.35, '#d9481f');
}

function pierSign(c: Brush): void {
  fill(c, '#f7f7f2', 0, 0, 512, 128);
  c.strokeStyle = '#1d3f97';
  c.lineWidth = 6;
  c.strokeRect(9, 9, 494, 110);
  write(c, 'PIER 39', 256, 68, {
    font: `800 104px ${SANS}`,
    colour: '#1d3f97',
    align: 'center',
    max: 460,
  });
}

/** Scenes of the city round the canopy of the carousel, in gilt frames. */
function rounding(c: Brush): void {
  fill(c, '#1f5f9c', 0, 0, 512, 64);
  for (let i = 0; i < 4; i += 1) {
    const x = i * 128;
    pill(c, '#e4b64a', x + 6, 5, 116, 54, 12);
    c.save();
    c.beginPath();
    c.rect(x + 11, 10, 106, 44);
    c.clip();
    fill(c, ['#bfe0ea', '#f5cf9a', '#a9d3e6', '#e8b8a0'][i] ?? '#bfe0ea', x + 11, 10, 106, 44);
    if (i === 0) {
      // The bridge.
      for (const t of [36, 92]) fill(c, '#c8432b', x + t, 14, 5, 40);
      c.strokeStyle = '#c8432b';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x + 11, 34);
      c.quadraticCurveTo(x + 24, 34, x + 38, 15);
      c.quadraticCurveTo(x + 66, 50, x + 94, 15);
      c.quadraticCurveTo(x + 106, 34, x + 118, 34);
      c.stroke();
      fill(c, '#c8432b', x + 11, 41, 106, 3);
    } else if (i === 1) {
      // A cable car on its hill.
      c.fillStyle = '#6f9a62';
      c.beginPath();
      c.moveTo(x + 11, 54);
      c.lineTo(x + 117, 30);
      c.lineTo(x + 117, 54);
      c.fill();
      fill(c, '#8a2f24', x + 46, 24, 40, 16);
      fill(c, '#f2dba6', x + 44, 21, 44, 5);
      for (let k = 0; k < 4; k += 1) fill(c, '#f7efd8', x + 50 + k * 9, 28, 6, 7);
    } else if (i === 2) {
      // The island.
      fill(c, '#3d86a6', x + 11, 38, 106, 16);
      disc(c, '#7d8a63', x + 64, 40, 34, 0.34);
      fill(c, '#e9e0cb', x + 46, 24, 32, 8);
      fill(c, '#e9e0cb', x + 82, 16, 4, 18);
    } else {
      for (let k = 0; k < 6; k += 1) {
        const h = 16 + ((k * 7) % 3) * 4;
        fill(c, BRIGHT[k] ?? '#fff', x + 16 + k * 16, 54 - h, 14, h);
        c.fillStyle = '#5b4a40';
        c.beginPath();
        c.moveTo(x + 15 + k * 16, 54 - h);
        c.lineTo(x + 23 + k * 16, 46 - h);
        c.lineTo(x + 31 + k * 16, 54 - h);
        c.fill();
      }
    }
    c.restore();
  }
}

function crabBoard(c: Brush): void {
  fill(c, '#fbf3df', 0, 0, 192, 128);
  fill(c, '#a3301f', 0, 0, 192, 10);
  fill(c, '#a3301f', 0, 118, 192, 10);
  crab(c, 50, 62, 1.1, '#d9481f');
  // A round loaf with its lid off, and what steams in it.
  disc(c, '#b9762f', 140, 74, 32, 0.72);
  disc(c, '#e0a857', 140, 66, 31, 0.6);
  disc(c, '#fff6dd', 140, 62, 23, 0.52);
  for (const [x, y] of [
    [131, 60],
    [146, 65],
    [150, 58],
  ] as const)
    disc(c, '#e6b777', x, y, 3.4, 0.8);
  c.strokeStyle = 'rgba(150,140,130,0.7)';
  c.lineWidth = 3;
  for (const x of [128, 140, 152]) {
    c.beginPath();
    c.moveTo(x, 44);
    c.quadraticCurveTo(x + 7, 36, x, 28);
    c.quadraticCurveTo(x - 6, 22, x + 1, 15);
    c.stroke();
  }
  write(c, '$12', 50, 104, { font: `700 24px ${HAND}`, colour: '#7b2b22', align: 'center' });
  write(c, '$9', 140, 107, { font: `700 24px ${HAND}`, colour: '#7b2b22', align: 'center' });
}

/** A crab stand from the front: ice, crabs in rows, lemons, loaves. */
function stall(c: Brush): void {
  const roll = dice(8);
  fill(c, '#e4eef0', 0, 0, 256, 96);
  for (let i = 0; i < 240; i += 1)
    disc(c, choose(roll, ['#ffffff', '#cfdee2', '#f4fafb'], '#fff'), roll() * 256, roll() * 96, 3);
  for (const y of [26, 70])
    row(6, 170, (x) =>
      crab(c, x, y, 0.68, choose(roll, ['#d9481f', '#c93f1c', '#e2612e'], '#d9481f')),
    );
  row(3, 78, (x) => {
    for (const y of [20, 50, 80]) {
      disc(c, '#b9762f', 178 + x, y, 12, 0.72);
      disc(c, '#dca052', 177 + x, y - 3, 10, 0.6);
    }
  });
  for (let i = 0; i < 9; i += 1) disc(c, '#f4d640', 8 + i * 20, 48, 4.5, 0.8);
}

function streetcar(c: Brush): void {
  fill(c, '#23694c', 0, 0, 64, 128);
  fill(c, '#f3ead2', 4, 4, 56, 56);
  write(c, 'F', 32, 34, { font: `800 46px ${SERIF}`, colour: '#23694c', align: 'center' });
  // The car itself, from the front.
  pill(c, '#f0d79a', 14, 70, 36, 46, 9);
  fill(c, '#a8322a', 14, 94, 36, 14);
  for (const x of [18, 34]) fill(c, '#24404c', x, 78, 12, 13);
  disc(c, '#fff6cf', 32, 101, 4.4);
}

function machine(c: Brush, one: Machine): void {
  const wood =
    one === 'laugh'
      ? ['#7d2f2a', '#5a1f1c']
      : one === 'arm'
        ? ['#2f4a63', '#203448']
        : ['#6b4527', '#4a2d17'];
  fill(c, wood[1] ?? '#4a2d17', 0, 0, 160, 224);
  fill(c, wood[0] ?? '#6b4527', 6, 6, 148, 212);
  c.strokeStyle = '#d8a94a';
  c.lineWidth = 3;
  c.strokeRect(14, 40, 132, 112);
  const back = c.createRadialGradient(80, 84, 10, 80, 96, 90);
  back.addColorStop(0, one === 'fortune' ? '#7a3f8c' : '#e8c27a');
  back.addColorStop(1, one === 'fortune' ? '#2c1440' : '#7a4a24');
  c.fillStyle = back;
  c.fillRect(17, 43, 126, 106);
  const title = { fortune: 'FORTUNES', laugh: 'HA HA HA', arm: 'HOW STRONG', piano: 'PIANO' }[one];
  write(c, title, 80, 24, {
    font: `700 21px ${SERIF}`,
    colour: '#f4d58a',
    align: 'center',
    max: 122,
  });
  if (one === 'piano') {
    fill(c, '#f3e6c4', 34, 50, 92, 60);
    const roll = dice(66);
    for (let i = 0; i < 90; i += 1)
      fill(c, '#5b3b22', 38 + Math.floor(roll() * 21) * 4, 54 + roll() * 50, 2.4, 4 + roll() * 5);
    fill(c, '#fbf7ea', 20, 122, 120, 22);
    for (let i = 0; i < 24; i += 1) {
      fill(c, 'rgba(0,0,0,0.5)', 20 + i * 5, 122, 0.7, 22);
      if (i % 7 !== 2 && i % 7 !== 6) fill(c, '#1d1a18', 23.4 + i * 5, 122, 3, 13);
    }
  } else if (one === 'arm') {
    for (let i = 0; i < 6; i += 1) {
      fill(
        c,
        ['#e8553d', '#f08a3c', '#f2b134', '#c9d058', '#58a56b', '#3a88b8'][i] ?? '#fff',
        26,
        52 + i * 15,
        24,
        12,
      );
      disc(c, '#ffe9b0', 62, 58 + i * 15, 4);
    }
  }
  fill(c, '#d8a94a', 66, 166, 28, 34);
  fill(c, '#20160e', 77, 172, 6, 16);
  write(c, '25', 80, 194, { font: `700 10px ${SANS}`, colour: '#3a2410', align: 'center' });
}

export function* paintWharf(picture: Picture): Building<void> {
  picture.draw(640, 656, 256, 256, planks);
  picture.draw(128, 0, 128, 128, clapboard);
  picture.draw(256, 0, 128, 128, shingles);
  yield;
  picture.draw(384, 0, 64, 96, (c) => {
    sash(c, false);
  });
  picture.draw(448, 0, 64, 96, (c) => {
    sash(c, true);
  });
  picture.draw(384, 96, 64, 32, (c) => {
    fill(c, '#1d3f97', 0, 0, 64, 32);
    fill(c, '#ffffff', 0, 13, 64, 6);
    disc(c, '#ffffff', 18, 16, 10);
    disc(c, '#e0a52c', 18, 16, 7);
  });
  picture.draw(448, 96, 64, 32, (c) => {
    fill(c, '#ffffff', 0, 0, 64, 32);
    for (let i = 0; i < 4; i += 1) fill(c, '#9a9a9a', i * 16, 0, 8, 32);
  });
  yield;
  // Corrugated iron, brick, and the plates of a ship: all of them white under their colour.
  picture.draw(512, 0, 128, 128, (c) => {
    for (let i = 0; i < 32; i += 1) {
      fill(c, '#f1f1ee', i * 4, 0, 4, 128);
      fill(c, 'rgba(60,60,60,0.26)', i * 4 + 2.4, 0, 1.2, 128);
    }
    for (const y of [0, 64]) fill(c, 'rgba(40,40,40,0.25)', 0, y, 128, 1.4);
  });
  picture.draw(640, 0, 128, 128, (c) => {
    const roll = dice(4);
    fill(c, '#d8d2c8', 0, 0, 128, 128);
    for (let y = 0; y < 16; y += 1)
      for (let x = -1; x < 9; x += 1) {
        const v = 205 + Math.floor(roll() * 50);
        fill(
          c,
          `rgb(${String(v)},${String(v - 8)},${String(v - 14)})`,
          x * 16 + (y % 2) * 8,
          y * 8,
          15,
          7,
        );
      }
  });
  picture.draw(768, 0, 256, 256, wheel);
  yield;
  for (const [i, trade] of TRADES.entries()) {
    picture.draw(...shopAt(i), 192, 96, (c) => {
      shopWindow(c, trade, i);
    });
    const [words, board, ink] = SIGNS[trade];
    picture.draw(...signAt(i), 192, 40, (c) => {
      fill(c, board, 0, 0, 192, 40);
      c.strokeStyle = ink;
      c.lineWidth = 1.6;
      c.strokeRect(4, 4, 184, 32);
      write(c, words, 96, 21, {
        font: `700 23px ${SERIF}`,
        colour: ink,
        align: 'center',
        max: 172,
      });
    });
    yield;
  }
  for (const [i, trade] of TRADES.entries()) {
    const [, board, ink] = SIGNS[trade];
    picture.draw(...emblemAt(i), 48, 64, (c) => {
      hungSign(c, trade, board, ink);
    });
  }
  for (let i = 0; i < WINDOWS; i += 1)
    for (const isLit of [false, true])
      picture.draw(...windowAt(i, isLit), ...WINDOW_PX, (c) => {
        dressedWindow(c, i, isLit);
      });
  yield;
  picture.draw(768, 912, 112, 112, (c) => {
    roofBoard(c, false);
  });
  picture.draw(880, 912, 112, 112, (c) => {
    roofBoard(c, true);
  });
  picture.draw(0, 880, 256, 32, (c) => {
    longBoard(c, 'CRAB HOUSE', '#a3301f', '#fff1cf');
  });
  picture.draw(256, 880, 256, 32, (c) => {
    longBoard(c, 'LAGOON GRILL', '#23394a', '#f0c869');
  });
  yield;
  picture.draw(0, 464, 512, 128, pierSign);
  picture.draw(512, 464, 192, 128, crabBoard);
  picture.draw(704, 464, 64, 128, streetcar);
  yield;
  picture.draw(0, 592, 512, 64, rounding);
  picture.draw(512, 592, 128, 64, (c) => {
    fill(c, '#23394a', 0, 0, 128, 64);
    write(c, 'PIER 45', 64, 34, {
      font: `800 28px ${SANS}`,
      colour: '#f4eedd',
      align: 'center',
      max: 112,
    });
  });
  picture.draw(640, 592, 128, 64, (c) => {
    fill(c, '#a3301f', 0, 0, 128, 64);
    c.strokeStyle = '#fff1cf';
    c.lineWidth = 1.4;
    c.strokeRect(4, 4, 120, 56);
    // Well inside its board, whatever letters the machine has.
    write(c, 'CHOWDER', 64, 34, {
      font: `700 18px ${SERIF}`,
      colour: '#fff1cf',
      align: 'center',
      max: 100,
    });
  });
  picture.draw(768, 256, 256, 96, stall);
  yield;
  picture.draw(768, 352, 256, 64, (c) => {
    fill(c, '#5a1f1c', 0, 0, 256, 64);
    c.strokeStyle = '#d8a94a';
    c.lineWidth = 3;
    c.strokeRect(5, 5, 246, 54);
    write(c, 'PENNY ARCADE', 128, 34, {
      font: `700 31px ${SERIF}`,
      colour: '#f4d58a',
      align: 'center',
      max: 224,
    });
  });
  picture.draw(768, 416, 96, 96, (c) => {
    fill(c, '#5a1f1c', 0, 0, 96, 96);
    disc(c, '#d8a94a', 48, 48, 36);
    disc(c, '#f4d58a', 48, 48, 30);
    write(c, '25', 48, 50, { font: `700 34px ${SERIF}`, colour: '#5a1f1c', align: 'center' });
  });
  picture.draw(864, 416, 160, 96, (c) => {
    fill(c, '#8a5a34', 0, 0, 160, 96);
    row(4, 160, (x, i) => {
      fill(c, ['#7d2f2a', '#2f4a63', '#6b4527', '#58367a'][i] ?? '#6b4527', x - 16, 18, 32, 70);
      fill(c, '#ffe0a0', x - 11, 28, 22, 26);
    });
    fill(c, '#5b3a20', 0, 88, 160, 8);
  });
  picture.draw(768, 512, 128, 128, (c) => {
    for (let i = 0; i < 64; i += 1)
      fill(
        c,
        (i + Math.floor(i / 8)) % 2 === 0 ? '#6d5a49' : '#54443a',
        (i % 8) * 16,
        Math.floor(i / 8) * 16,
        16,
        16,
      );
  });
  picture.draw(896, 512, 128, 128, (c) => {
    fill(c, '#7a2f2a', 0, 0, 128, 128);
    for (let i = 0; i < 16; i += 1) fill(c, i % 2 === 0 ? '#86352f' : '#6f2925', i * 8, 0, 8, 128);
    fill(c, '#c99a3f', 0, 118, 128, 4);
  });
  picture.draw(128, 128, 128, 64, (c) => {
    fill(c, '#f0f0ee', 0, 0, 128, 64);
    for (let x = 0; x < 128; x += 32) fill(c, 'rgba(30,30,34,0.3)', x, 0, 1, 64);
    for (let y = 0; y < 64; y += 16) fill(c, 'rgba(30,30,34,0.3)', 0, y, 128, 1);
    fill(c, 'rgba(120,80,50,0.16)', 40, 16, 4, 40);
    fill(c, 'rgba(120,80,50,0.16)', 100, 4, 3, 50);
  });
  picture.draw(256, 128, 128, 64, (c) => {
    fill(c, '#e8e4d8', 0, 0, 128, 64);
    for (let i = 0; i < 24; i += 1)
      fill(
        c,
        i % 5 === 0 ? '#7f9aa6' : '#3b5361',
        (i % 8) * 16 + 1.5,
        Math.floor(i / 8) * 21 + 1.5,
        13,
        18,
      );
  });
  picture.draw(0, 128, 128, 64, (c) => {
    // The wall of the aquarium, all fish.
    const sea = c.createLinearGradient(0, 0, 0, 64);
    sea.addColorStop(0, '#3fa0c0');
    sea.addColorStop(1, '#134a6c');
    c.fillStyle = sea;
    c.fillRect(0, 0, 128, 64);
    const roll = dice(31);
    for (let i = 0; i < 18; i += 1) {
      const [x, y] = [roll() * 128, 6 + roll() * 52];
      disc(c, choose(roll, ['#f2b134', '#e8553d', '#cfe9ef'], '#fff'), x, y, 5, 0.5);
      fill(c, '#cfe9ef', x - 8, y - 2, 4, 4);
    }
  });
  yield;
  for (const [i, one] of MACHINES.entries()) {
    picture.draw(...machineAt(i), 160, 224, (c) => {
      machine(c, one);
    });
    yield;
  }
}
