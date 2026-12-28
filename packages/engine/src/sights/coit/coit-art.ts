/**
 * The painted walls of Coit Tower: a ring of scenes of people at work, in the manner of the
 * frescoes of the nineteen-thirties. Broad figures, few colours, all of them earths, and every
 * scene our own. Drawn once, on the way there.
 */

import { choose, dice, disc, fill, pill, SERIF, write, type Brush } from '../../places/sheet.js';
import { uvOf, type Picture } from '../picture.js';
import type { Building, Uv } from '../scene.js';

const MURAL = Object.freeze({ w: 512, h: 170 });
export const SCENES = 8;

const SKETCH = Object.freeze({ y: 684, w: 300, h: 200 });

export const COIT_ART = Object.freeze({
  sketch: uvOf(0, SKETCH.y, SKETCH.w, SKETCH.h),
  finished: uvOf(SKETCH.w, SKETCH.y, SKETCH.w, SKETCH.h),
  view: uvOf(604, 684, 160, 128),
  mark: uvOf(764, 684, 128, 128),
  floor: uvOf(892, 684, 128, 128),
  name: uvOf(0, 888, 512, 56),
  frieze: uvOf(0, 948, 512, 40),
  dial: uvOf(512, 888, 128, 128),
  lift: uvOf(640, 888, 128, 128),
  cards: uvOf(768, 888, 128, 128),
  shaft: uvOf(896, 888, 120, 128),
});

export const muralUv = (index: number): Uv =>
  uvOf((index % 2) * MURAL.w, Math.floor(index / 2) * MURAL.h, MURAL.w, MURAL.h);

const EARTH = Object.freeze({
  sky: '#b9c3b4',
  far: '#8d9a80',
  hill: '#a98f56',
  field: '#7c7d3f',
  soil: '#6e4a2e',
  brick: '#9c4f33',
  cream: '#e6d6ae',
  ochre: '#c9953f',
  steel: '#5d6b70',
  sea: '#4f7078',
  dark: '#3a2e28',
  rust: '#8a3a26',
  blue: '#3f5870',
  green: '#4d6440',
});

const SKINS = Object.freeze(['#c98f62', '#a86e44', '#7c4c2f', '#d9a679', '#8f5a38']);
const COATS = Object.freeze([
  EARTH.blue,
  EARTH.rust,
  EARTH.cream,
  EARTH.green,
  EARTH.ochre,
  EARTH.steel,
]);

type Arms = 'dig' | 'lift' | 'carry' | 'read' | 'reach' | 'rest';
type Hat = 'brim' | 'cap' | 'scarf' | 'none';

interface Figure {
  /** Feet, and how high the whole of him is. */
  readonly x: number;
  readonly y: number;
  readonly h: number;
  /** `1` faces right. */
  readonly to: 1 | -1;
  readonly coat: string;
  readonly legs?: string;
  readonly skin: string;
  readonly hat: Hat;
  readonly arms: Arms;
  readonly skirt?: boolean;
}

function limb(c: Brush, colour: string, wide: number, ...points: readonly number[]): void {
  c.strokeStyle = colour;
  c.lineWidth = wide;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  for (let i = 0; i + 1 < points.length; i += 2) c.lineTo(points[i] ?? 0, points[i + 1] ?? 0);
  c.stroke();
}

const HANDS: Readonly<Record<Arms, readonly [x: number, y: number, x2: number, y2: number]>> =
  Object.freeze({
    dig: [0.24, 0.44, 0.13, 0.52],
    lift: [0.17, 1.02, 0.05, 1.04],
    carry: [0.2, 0.6, 0.2, 0.55],
    read: [0.18, 0.64, 0.12, 0.62],
    reach: [0.32, 0.78, 0.12, 0.42],
    rest: [0.1, 0.4, -0.14, 0.4],
  });

/** Somebody broad in the shoulder, lit from the left and round all over. */
function figure(c: Brush, one: Figure): void {
  const { h, to, coat, skin } = one;
  const legs = one.legs ?? EARTH.dark;
  c.save();
  c.translate(one.x, one.y);
  c.scale(to * h, -h);
  if (one.skirt === true) {
    c.fillStyle = legs;
    c.beginPath();
    c.moveTo(-0.1, 0.5);
    c.lineTo(0.11, 0.5);
    c.lineTo(0.18, 0.08);
    c.lineTo(-0.17, 0.08);
    c.fill();
  }
  limb(c, legs, 0.12, -0.05, 0.46, -0.09, 0.06);
  limb(c, legs, 0.12, 0.05, 0.46, 0.1, 0.06);
  limb(c, EARTH.dark, 0.07, -0.1, 0.03, -0.04, 0.03);
  limb(c, EARTH.dark, 0.07, 0.09, 0.03, 0.16, 0.03);
  const [x1, y1, x2, y2] = HANDS[one.arms];
  // The far arm, the body over it, the near arm over that.
  limb(c, coat, 0.09, -0.06, 0.74, (x2 - 0.06) / 2 + 0.06, (0.72 + y2) / 2 - 0.04, x2, y2);
  disc(c, skin, x2, y2, 0.042);
  c.fillStyle = coat;
  c.beginPath();
  c.moveTo(-0.13, 0.44);
  c.quadraticCurveTo(-0.2, 0.76, -0.1, 0.82);
  c.lineTo(0.1, 0.82);
  c.quadraticCurveTo(0.2, 0.74, 0.12, 0.44);
  c.fill();
  c.globalAlpha = 0.26;
  c.fillStyle = '#1c120c';
  c.beginPath();
  c.moveTo(0.02, 0.44);
  c.quadraticCurveTo(0.06, 0.66, 0.05, 0.82);
  c.lineTo(0.1, 0.82);
  c.quadraticCurveTo(0.2, 0.74, 0.12, 0.44);
  c.fill();
  c.globalAlpha = 1;
  limb(c, skin, 0.07, 0.01, 0.82, 0.02, 0.88);
  c.save();
  c.scale(0.82, 1);
  disc(c, skin, 0.03, 0.92, 0.078);
  c.restore();
  c.globalAlpha = 0.24;
  disc(c, '#1c120c', 0.055, 0.905, 0.045);
  c.globalAlpha = 1;
  limb(c, skin, 0.03, 0.08, 0.915, 0.098, 0.9);
  if (one.hat === 'brim') {
    limb(c, EARTH.ochre, 0.03, -0.1, 0.955, 0.14, 0.95);
    pill(c, EARTH.ochre, -0.05, 0.95, 0.13, 0.07, 0.03);
  } else if (one.hat === 'cap') {
    pill(c, EARTH.dark, -0.055, 0.945, 0.15, 0.05, 0.025);
    limb(c, EARTH.dark, 0.02, 0.06, 0.955, 0.13, 0.95);
  } else if (one.hat === 'scarf') {
    limb(c, EARTH.rust, 0.05, -0.045, 0.9, -0.03, 0.97, 0.05, 0.985);
  } else {
    limb(c, '#33231a', 0.045, -0.045, 0.92, -0.025, 0.975, 0.05, 0.982);
  }
  limb(c, coat, 0.095, 0.07, 0.75, (x1 + 0.07) / 2 + 0.07, (0.75 + y1) / 2 - 0.05, x1, y1);
  disc(c, skin, x1, y1, 0.045);
  c.restore();
}

/** Rows of round hills, each nearer and darker than the last. */
function hills(
  c: Brush,
  seed: number,
  colours: readonly string[],
  top: number,
  step: number,
): void {
  const roll = dice(seed);
  colours.forEach((colour, row) => {
    const phase = roll() * 6;
    const long = 60 + roll() * 60;
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(0, MURAL.h);
    for (let x = 0; x <= MURAL.w; x += 8) {
      c.lineTo(x, top + row * step + Math.sin(x / long + phase) * 11 + Math.sin(x / 31 + row) * 3);
    }
    c.lineTo(MURAL.w, MURAL.h);
    c.fill();
  });
}

function crowd(
  c: Brush,
  seed: number,
  y: number,
  h: number,
  places: readonly (readonly [x: number, to: 1 | -1, arms: Arms, hat: Hat, skirt?: boolean])[],
): void {
  const roll = dice(seed);
  for (const [x, to, arms, hat, skirt] of places) {
    figure(c, {
      x,
      y: y + (roll() - 0.5) * 6,
      h: h * (0.94 + roll() * 0.12),
      to,
      arms,
      hat,
      coat: choose(roll, COATS, EARTH.blue),
      legs: choose(roll, [EARTH.dark, EARTH.steel, EARTH.soil], EARTH.dark),
      skin: choose(roll, SKINS, '#a86e44'),
      ...(skirt === undefined ? {} : { skirt }),
    });
  }
}

function crate(c: Brush, x: number, y: number, w: number, h: number, load: string): void {
  for (let i = 0; i < w / 9; i += 1) disc(c, load, x + 5 + i * 9, y - 1 - (i % 2) * 3, 6);
  fill(c, '#a9793f', x, y, w, h);
  for (let i = 1; i < 3; i += 1) fill(c, '#7d5529', x, y + (h * i) / 3, w, 1.6);
  fill(c, '#7d5529', x + 3, y, 3, h);
  fill(c, '#7d5529', x + w - 6, y, 3, h);
}

function orchard(c: Brush): void {
  fill(c, EARTH.sky, 0, 0, 512, 170);
  hills(c, 3, ['#9aa58c', EARTH.hill, '#93823f'], 34, 17);
  const roll = dice(8);
  for (let row = 0; row < 3; row += 1) {
    for (let i = 0; i < 9; i += 1) {
      const [x, y, r] = [i * 64 + row * 26 - 20, 74 + row * 15, 15 + row * 4];
      fill(c, EARTH.soil, x - 2, y, 4, 20);
      disc(c, row === 2 ? '#3f5631' : '#52683f', x, y - 6, r, 0.85);
      disc(c, '#7a8a4c', x - 4, y - 11, r * 0.55, 0.8);
      for (let k = 0; k < 7; k += 1)
        disc(c, '#d8812c', x + (roll() - 0.5) * r * 1.5, y - 6 + (roll() - 0.5) * r * 1.2, 2.3);
    }
  }
  fill(c, '#8b6a3a', 0, 138, 512, 32);
  // A ladder into the nearest tree, with somebody on it.
  limb(c, '#c79a58', 3, 196, 150, 214, 52);
  limb(c, '#c79a58', 3, 212, 150, 226, 52);
  for (let i = 0; i < 7; i += 1)
    limb(c, '#c79a58', 2.4, 198 + i * 2.4, 142 - i * 13, 213 + i * 2, 142 - i * 13);
  crowd(c, 4, 164, 108, [
    [44, 1, 'reach', 'brim'],
    [112, 1, 'carry', 'scarf', true],
    [290, -1, 'lift', 'brim'],
    [352, 1, 'dig', 'brim'],
    [432, -1, 'carry', 'none', true],
    [484, -1, 'rest', 'brim'],
  ]);
  figure(c, {
    x: 212,
    y: 118,
    h: 92,
    to: 1,
    coat: EARTH.cream,
    skin: '#a86e44',
    hat: 'brim',
    arms: 'lift',
  });
  crate(c, 134, 142, 44, 24, '#d8812c');
  crate(c, 372, 144, 40, 22, '#d8812c');
}

function street(c: Brush): void {
  fill(c, '#c7c3a6', 0, 0, 512, 170);
  const roll = dice(21);
  const walls = [EARTH.brick, '#b8a478', EARTH.steel, '#8f7350', '#a86a45', '#6f7a72'];
  let x = 0;
  while (x < 512) {
    const [w, h] = [44 + roll() * 40, 74 + roll() * 56];
    fill(c, choose(roll, walls, EARTH.brick), x, 132 - h, w, h);
    fill(c, 'rgba(30,18,10,.28)', x + w - 8, 132 - h, 8, h);
    for (let wy = 132 - h + 9; wy < 104; wy += 15)
      for (let wx = x + 7; wx < x + w - 14; wx += 13) fill(c, '#2f3436', wx, wy, 6, 9);
    x += w;
  }
  fill(c, '#8b8069', 0, 130, 512, 40);
  // A tram, which everybody is running for or getting out of.
  pill(c, EARTH.rust, 188, 62, 152, 72, 8);
  fill(c, EARTH.cream, 188, 84, 152, 26);
  for (let i = 0; i < 6; i += 1) {
    fill(c, '#2f3436', 195 + i * 24, 87, 17, 20);
    disc(c, SKINS[i % 5] ?? '#a86e44', 203 + i * 24, 98, 5.5);
  }
  for (const wheel of [218, 312]) disc(c, EARTH.dark, wheel, 134, 9);
  limb(c, EARTH.dark, 2, 260, 62, 300, 20);
  crowd(c, 22, 165, 106, [
    [26, 1, 'read', 'brim'],
    [82, 1, 'rest', 'cap'],
    [136, 1, 'reach', 'none', true],
    [176, 1, 'carry', 'cap'],
    [366, -1, 'rest', 'scarf', true],
    [418, 1, 'read', 'brim'],
    [474, -1, 'carry', 'cap'],
  ]);
  fill(c, EARTH.cream, 42, 92, 24, 18);
  for (let i = 0; i < 4; i += 1) fill(c, '#5a4c3a', 45, 95 + i * 4, 18, 1.4);
}

function foundry(c: Brush): void {
  fill(c, '#6d5a4a', 0, 0, 512, 170);
  for (let i = 0; i < 7; i += 1) {
    limb(c, '#4a4b49', 7, i * 88 - 10, 0, i * 88 - 10, 140);
    limb(c, '#4a4b49', 4, i * 88 - 10, 34, i * 88 + 78, 8);
  }
  // Two big wheels with their belt, and the iron running white.
  for (const [x, r] of [
    [96, 46],
    [402, 40],
  ] as const) {
    disc(c, EARTH.steel, x, 66, r);
    disc(c, '#6d5a4a', x, 66, r - 9);
    for (let i = 0; i < 6; i += 1) {
      const turn = (i / 6) * Math.PI * 2;
      limb(c, EARTH.steel, 5, x, 66, x + Math.cos(turn) * (r - 5), 66 + Math.sin(turn) * (r - 5));
    }
    disc(c, EARTH.dark, x, 66, 8);
  }
  limb(c, '#2c2622', 4, 96, 20, 402, 26);
  limb(c, '#2c2622', 4, 96, 112, 402, 106);
  c.fillStyle = '#8f8a80';
  c.beginPath();
  c.moveTo(214, 44);
  c.lineTo(292, 44);
  c.lineTo(280, 92);
  c.lineTo(226, 92);
  c.fill();
  limb(c, '#ffdf8a', 7, 286, 52, 306, 72, 308, 138);
  limb(c, '#ee8b2d', 3, 291, 52, 311, 74, 313, 138);
  fill(c, '#4c3b30', 0, 138, 512, 32);
  pill(c, '#e88a30', 262, 134, 92, 12, 5);
  crowd(c, 33, 166, 110, [
    [36, 1, 'reach', 'cap'],
    [152, 1, 'dig', 'cap'],
    [206, 1, 'lift', 'cap'],
    [372, -1, 'dig', 'none'],
    [440, -1, 'carry', 'cap'],
    [492, -1, 'reach', 'brim'],
  ]);
}

function library(c: Brush): void {
  fill(c, '#a58a5e', 0, 0, 512, 170);
  const roll = dice(44);
  for (let row = 0; row < 4; row += 1) {
    const y = 6 + row * 30;
    let x = 4;
    while (x < 506) {
      const [w, h] = [4 + roll() * 7, 18 + roll() * 7];
      const covers = [EARTH.rust, EARTH.blue, EARTH.green, EARTH.ochre, EARTH.cream, '#5b3b2a'];
      fill(c, choose(roll, covers, EARTH.rust), x, y + 26 - h, w, h);
      x += w + (roll() < 0.08 ? 12 : 1);
    }
    fill(c, '#5b3b24', 0, y + 26, 512, 4);
  }
  for (let i = 0; i < 5; i += 1) fill(c, '#5b3b24', i * 126, 0, 7, 128);
  fill(c, '#7a5a3a', 0, 126, 512, 44);
  crowd(c, 45, 164, 108, [
    [42, 1, 'reach', 'none'],
    [104, -1, 'read', 'brim'],
    [180, 1, 'read', 'none', true],
    [330, -1, 'read', 'cap'],
    [398, 1, 'lift', 'none'],
    [468, -1, 'read', 'scarf', true],
  ]);
  // A long table with papers, and a lamp.
  fill(c, '#5b3b24', 206, 122, 104, 8);
  fill(c, '#4a2f1c', 214, 130, 7, 38);
  fill(c, '#4a2f1c', 296, 130, 7, 38);
  fill(c, EARTH.cream, 222, 116, 26, 6);
  fill(c, EARTH.cream, 262, 117, 32, 5);
  limb(c, EARTH.dark, 3, 255, 122, 255, 98);
  c.fillStyle = EARTH.green;
  c.beginPath();
  c.ellipse(255, 98, 17, 9, 0, Math.PI, 0);
  c.fill();
}

function harbour(c: Brush): void {
  fill(c, EARTH.sky, 0, 0, 512, 170);
  hills(c, 51, ['#97a392'], 58, 0);
  fill(c, EARTH.sea, 0, 82, 512, 60);
  for (let i = 0; i < 26; i += 1)
    limb(
      c,
      '#7f9a9a',
      1.6,
      (i * 71) % 500,
      88 + ((i * 13) % 44),
      ((i * 71) % 500) + 20,
      88 + ((i * 13) % 44),
    );
  // The ship at the quay, its funnels and its derricks.
  c.fillStyle = '#26211f';
  c.beginPath();
  c.moveTo(150, 74);
  c.lineTo(500, 74);
  c.lineTo(478, 128);
  c.lineTo(176, 128);
  c.fill();
  fill(c, EARTH.rust, 168, 116, 316, 12);
  fill(c, EARTH.cream, 236, 48, 150, 26);
  for (let i = 0; i < 9; i += 1) disc(c, EARTH.dark, 248 + i * 16, 60, 3.4);
  for (const x of [272, 330]) {
    fill(c, EARTH.ochre, x, 14, 22, 36);
    fill(c, EARTH.dark, x, 14, 22, 8);
  }
  limb(c, '#5c4630', 4, 206, 74, 206, 10, 168, 40);
  limb(c, '#5c4630', 4, 430, 74, 430, 12, 476, 44);
  limb(c, EARTH.dark, 1.5, 168, 40, 168, 84);
  crate(c, 154, 84, 28, 18, EARTH.ochre);
  fill(c, '#8f7a58', 0, 138, 512, 32);
  crowd(c, 55, 166, 112, [
    [34, 1, 'carry', 'cap'],
    [92, 1, 'lift', 'none'],
    [228, -1, 'carry', 'cap'],
    [300, 1, 'dig', 'brim'],
    [372, -1, 'reach', 'cap'],
    [448, -1, 'carry', 'none'],
  ]);
  for (const x of [40, 212, 434]) pill(c, '#b79a68', x, 92, 32, 16, 7);
}

function vineyard(c: Brush): void {
  fill(c, '#cdbf94', 0, 0, 512, 170);
  hills(c, 63, ['#a2a383', '#8c8a51', '#a3823f'], 36, 16);
  for (let row = 0; row < 9; row += 1) {
    limb(c, EARTH.soil, 2, 250 + (row - 4) * 14, 78, 250 + (row - 4) * 92, 150);
    for (let i = 0; i < 6; i += 1) {
      const t = (i + 1) / 7;
      const x = 250 + (row - 4) * (14 + 78 * t);
      disc(c, i % 2 === 0 ? '#5a6a35' : '#6d7a3c', x, 78 + 72 * t, 4 + 9 * t, 0.7);
      disc(c, '#4f2d49', x + 3 * t, 82 + 72 * t, 2 + 2.6 * t);
    }
  }
  fill(c, '#7d5a34', 0, 148, 512, 22);
  // The barrel on its side, and the one who turns the press.
  disc(c, '#6d4526', 256, 128, 34);
  disc(c, '#a9743e', 256, 128, 28);
  for (let i = -2; i <= 2; i += 1) limb(c, '#6d4526', 1.6, 256 + i * 10, 102, 256 + i * 10, 154);
  crowd(c, 66, 166, 108, [
    [34, 1, 'dig', 'brim'],
    [96, 1, 'carry', 'scarf', true],
    [170, -1, 'reach', 'brim'],
    [334, 1, 'reach', 'none'],
    [404, -1, 'carry', 'brim'],
    [474, -1, 'dig', 'scarf', true],
  ]);
  crate(c, 108, 104, 36, 14, '#4f2d49');
  crate(c, 366, 104, 36, 14, '#4f2d49');
}

function builders(c: Brush): void {
  fill(c, '#b7bda9', 0, 0, 512, 170);
  hills(c, 72, ['#8f9b84', '#75806a'], 86, 14);
  fill(c, EARTH.sea, 0, 122, 512, 48);
  // The bridge going up: one tower whole, the other still in its cranes.
  for (const [x, top] of [
    [150, 6],
    [372, 40],
  ] as const) {
    for (const side of [-13, 13]) limb(c, EARTH.rust, 9, x + side, 134, x + side * 0.8, top);
    for (let y = top + 8; y < 126; y += 24) limb(c, EARTH.rust, 6, x - 12, y, x + 12, y);
  }
  c.strokeStyle = EARTH.rust;
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(0, 74);
  c.quadraticCurveTo(80, 60, 150, 8);
  c.quadraticCurveTo(240, 120, 372, 42);
  c.stroke();
  limb(c, '#a34a30', 7, 0, 104, 262, 104);
  for (let x = 176; x < 262; x += 15) limb(c, EARTH.rust, 1.4, x, 104, x, 46 + (x - 150) * 0.36);
  limb(c, EARTH.dark, 4, 410, 122, 410, 14, 340, 14);
  limb(c, EARTH.dark, 1.6, 352, 14, 352, 38);
  fill(c, '#7d6a4a', 0, 144, 512, 26);
  limb(c, '#a34a30', 12, 196, 138, 330, 130);
  crowd(c, 77, 166, 110, [
    [40, 1, 'reach', 'cap'],
    [98, 1, 'carry', 'cap'],
    [216, 1, 'carry', 'none'],
    [312, -1, 'carry', 'cap'],
    [420, -1, 'read', 'brim'],
    [476, -1, 'lift', 'cap'],
  ]);
}

function market(c: Brush): void {
  fill(c, '#c9b98c', 0, 0, 512, 170);
  for (let i = 0; i < 8; i += 1) {
    fill(c, i % 2 === 0 ? '#9c6a44' : '#7f8872', i * 64, 26, 62, 84);
    fill(c, '#3a332d', i * 64 + 12, 46, 14, 20);
    fill(c, '#3a332d', i * 64 + 38, 46, 14, 20);
  }
  // Striped awnings all along, and under them whatever the season has.
  for (let i = 0; i < 26; i += 1) {
    c.fillStyle = i % 2 === 0 ? EARTH.cream : EARTH.rust;
    c.beginPath();
    c.moveTo(i * 20, 66);
    c.lineTo(i * 20 + 20, 66);
    c.lineTo(i * 20 + 16, 90);
    c.lineTo(i * 20 - 4, 90);
    c.fill();
  }
  fill(c, '#8f7f62', 0, 134, 512, 36);
  crowd(c, 88, 160, 100, [
    [58, 1, 'rest', 'brim'],
    [236, -1, 'reach', 'scarf', true],
    [420, 1, 'reach', 'none'],
  ]);
  const loads = ['#b4402b', '#d8812c', '#7a8a3c', '#d9b64a', '#6b3a5c', '#5f7a3a'];
  loads.forEach((load, i) => {
    crate(c, 10 + i * 86, 126, 72, 22, load);
  });
  crowd(c, 89, 168, 108, [
    [108, -1, 'carry', 'cap'],
    [186, 1, 'carry', 'none', true],
    [334, 1, 'read', 'brim'],
    [488, -1, 'carry', 'scarf', true],
  ]);
}

const PAINTED = Object.freeze([
  orchard,
  street,
  foundry,
  library,
  harbour,
  vineyard,
  builders,
  market,
]);

/** Fresco is painted on wet plaster, which cracks and takes the colour unevenly. */
function plaster(c: Brush, seed: number, w: number, h: number): void {
  const roll = dice(seed);
  c.globalAlpha = 0.07;
  for (let i = 0; i < 70; i += 1)
    disc(c, i % 2 === 0 ? '#fff6dc' : '#2a1c12', roll() * w, roll() * h, 8 + roll() * 24, 0.6);
  c.globalAlpha = 0.16;
  for (let i = 0; i < 4; i += 1) {
    let [x, y] = [roll() * w, 0];
    const path = [x, y];
    for (let k = 0; k < 7; k += 1) path.push((x += (roll() - 0.5) * 18), (y += roll() * 26));
    limb(c, '#3a2a1c', 0.8, ...path);
  }
  c.globalAlpha = 1;
}

/** The one nobody finished: a family looking at the bay, first in lines, then in colour. */
function unfinished(c: Brush, isPainted: boolean): void {
  if (isPainted) {
    fill(c, '#d9b878', 0, 0, 300, 200);
    disc(c, '#e9a23f', 214, 52, 26);
    fill(c, EARTH.sea, 0, 86, 300, 114);
    c.fillStyle = '#8b7a4a';
    c.beginPath();
    c.moveTo(0, 90);
    c.quadraticCurveTo(70, 50, 140, 88);
    c.quadraticCurveTo(230, 74, 300, 90);
    c.fill();
    for (let i = 0; i < 16; i += 1)
      limb(
        c,
        '#8fb0ac',
        2,
        (i * 53) % 280,
        96 + ((i * 17) % 60),
        ((i * 53) % 280) + 26,
        96 + ((i * 17) % 60),
      );
    c.fillStyle = EARTH.cream;
    c.beginPath();
    c.moveTo(196, 116);
    c.lineTo(196, 66);
    c.lineTo(228, 112);
    c.fill();
    limb(c, EARTH.rust, 7, 180, 122, 236, 122);
    fill(c, EARTH.green, 0, 164, 300, 36);
    figure(c, {
      x: 66,
      y: 190,
      h: 134,
      to: 1,
      coat: EARTH.rust,
      skin: '#a86e44',
      hat: 'brim',
      arms: 'reach',
    });
    figure(c, {
      x: 128,
      y: 192,
      h: 124,
      to: 1,
      coat: EARTH.ochre,
      skin: '#c98f62',
      hat: 'scarf',
      arms: 'rest',
      skirt: true,
      legs: EARTH.blue,
    });
    figure(c, {
      x: 164,
      y: 194,
      h: 78,
      to: 1,
      coat: EARTH.cream,
      skin: '#c98f62',
      hat: 'none',
      arms: 'lift',
    });
    plaster(c, 5, 300, 200);
    return;
  }
  fill(c, '#e2d5b8', 0, 0, 300, 200);
  const line = '#8a5a3c';
  c.strokeStyle = 'rgba(120,80,50,.28)';
  c.lineWidth = 1;
  for (let i = 1; i < 6; i += 1) c.strokeRect(i * 50, 0, 0.1, 200);
  for (let i = 1; i < 4; i += 1) c.strokeRect(0, i * 50, 300, 0.1);
  limb(c, line, 1.6, 0, 88, 40, 70, 90, 66, 140, 88, 220, 78, 300, 90);
  limb(c, line, 1.6, 196, 116, 196, 66, 228, 112, 196, 112);
  limb(c, line, 1.6, 178, 120, 238, 120);
  limb(c, line, 1.6, 0, 164, 300, 164);
  c.strokeStyle = line;
  c.lineWidth = 1.6;
  c.beginPath();
  c.arc(214, 52, 26, 0, Math.PI * 2);
  c.stroke();
  for (const [x, y, h] of [
    [66, 190, 134],
    [128, 192, 124],
    [164, 194, 78],
  ] as const) {
    c.beginPath();
    c.ellipse(x + h * 0.03, y - h * 0.92, h * 0.07, h * 0.085, 0, 0, Math.PI * 2);
    c.stroke();
    limb(
      c,
      line,
      1.6,
      x - h * 0.13,
      y - h * 0.44,
      x - h * 0.18,
      y - h * 0.74,
      x - h * 0.08,
      y - h * 0.83,
      x + h * 0.1,
      y - h * 0.83,
      x + h * 0.18,
      y - h * 0.72,
      x + h * 0.12,
      y - h * 0.44,
      x - h * 0.13,
      y - h * 0.44,
    );
    limb(c, line, 1.6, x - h * 0.1, y - h * 0.44, x - h * 0.13, y);
    limb(c, line, 1.6, x + h * 0.1, y - h * 0.44, x + h * 0.13, y);
  }
}

function tower(c: Brush, x: number, y: number, h: number, colour: string): void {
  c.fillStyle = colour;
  c.beginPath();
  c.moveTo(x - h * 0.1, y);
  c.lineTo(x - h * 0.078, y - h * 0.86);
  c.lineTo(x + h * 0.078, y - h * 0.86);
  c.lineTo(x + h * 0.1, y);
  c.fill();
  fill(c, colour, x - h * 0.062, y - h, h * 0.124, h * 0.15);
}

function dial(c: Brush): void {
  fill(c, '#5b3b24', 0, 0, 128, 128);
  disc(c, '#b98d3c', 64, 74, 56);
  disc(c, '#f2e6c4', 64, 74, 49);
  c.strokeStyle = '#3a2e28';
  for (let i = 0; i <= 10; i += 1) {
    const turn = Math.PI + (i / 10) * Math.PI;
    const inner = i % 5 === 0 ? 34 : 40;
    limb(
      c,
      '#3a2e28',
      2.4,
      64 + Math.cos(turn) * inner,
      74 + Math.sin(turn) * inner,
      64 + Math.cos(turn) * 46,
      74 + Math.sin(turn) * 46,
    );
  }
  tower(c, 64, 118, 34, '#8a3a26');
}

export function* paintCoit(picture: Picture): Building<void> {
  for (const [i, scene] of PAINTED.entries()) {
    picture.draw((i % 2) * MURAL.w, Math.floor(i / 2) * MURAL.h, MURAL.w, MURAL.h, (c) => {
      scene(c);
      plaster(c, 90 + i, MURAL.w, MURAL.h);
    });
    yield;
  }
  for (const isPainted of [false, true]) {
    picture.draw(isPainted ? SKETCH.w : 0, SKETCH.y, SKETCH.w, SKETCH.h, (c) => {
      unfinished(c, isPainted);
    });
    yield;
  }
  picture.draw(604, 684, 160, 128, (c) => {
    fill(c, '#d8b06a', 0, 0, 160, 128);
    c.drawImage(
      c.canvas,
      0,
      0,
      c.canvas.width / 2,
      (c.canvas.height * MURAL.h) / 1024,
      6,
      20,
      148,
      62,
    );
    fill(c, '#a85a38', 0, 98, 160, 30);
    fill(c, '#3b5a48', 62, 40, 36, 60);
    fill(c, '#ffe2a0', 74, 28, 12, 7);
  });
  picture.draw(764, 684, 128, 128, (c) => {
    fill(c, '#274a5c', 0, 0, 128, 128);
    disc(c, '#e6b04f', 86, 42, 20);
    c.fillStyle = '#3f6b54';
    c.beginPath();
    c.ellipse(64, 130, 66, 34, 0, 0, Math.PI * 2);
    c.fill();
    tower(c, 60, 108, 92, '#f4ead2');
    for (let i = 0; i < 3; i += 1) pill(c, '#274a5c', 53.4 + i * 5, 34, 3, 9, 1.5);
  });
  picture.draw(892, 684, 128, 128, (c) => {
    const roll = dice(71);
    fill(c, '#7f3f28', 0, 0, 128, 128);
    for (let i = 0; i < 16; i += 1) {
      const tone = choose(roll, ['#a4553a', '#ad5f40', '#9b4e34', '#b2684a'], '#a4553a');
      fill(c, tone, (i % 4) * 32 + 1, Math.floor(i / 4) * 32 + 1, 30, 30);
    }
  });
  yield;
  picture.draw(0, 888, 512, 56, (c) => {
    fill(c, '#274a5c', 0, 0, 512, 56);
    c.strokeStyle = '#d9b063';
    c.lineWidth = 2;
    c.strokeRect(6, 6, 500, 44);
    write(c, 'COIT TOWER', 256, 30, {
      font: `700 40px ${SERIF}`,
      colour: '#f7f1df',
      align: 'center',
      max: 440,
    });
  });
  picture.draw(0, 948, 512, 40, (c) => {
    fill(c, '#5b3b24', 0, 0, 512, 40);
    for (let i = 0; i < 16; i += 1) {
      const x = i * 32;
      fill(c, '#c9953f', x + 2, 5, 28, 4);
      fill(c, '#c9953f', x + 2, 31, 28, 4);
      c.fillStyle = i % 2 === 0 ? '#e6d6ae' : '#8a3a26';
      c.beginPath();
      c.moveTo(x + 4, 28);
      c.lineTo(x + 16, 12);
      c.lineTo(x + 28, 28);
      c.fill();
    }
  });
  picture.draw(512, 888, 128, 128, dial);
  picture.draw(640, 888, 128, 128, (c) => {
    // Half of the lift's door: ribs of bronze and the tower on it.
    fill(c, '#6d4a26', 0, 0, 128, 128);
    for (let i = 0; i < 8; i += 1)
      fill(c, i % 2 === 0 ? '#8b6433' : '#7a5529', i * 16 + 2, 4, 12, 120);
    pill(c, '#5b3b1c', 34, 22, 60, 84, 6);
    tower(c, 64, 100, 72, '#c99a4c');
  });
  picture.draw(768, 888, 128, 128, (c) => {
    fill(c, '#5b3b24', 0, 0, 128, 128);
    const roll = dice(15);
    for (let i = 0; i < 16; i += 1) {
      const [x, y] = [(i % 4) * 31 + 4, Math.floor(i / 4) * 31 + 4];
      fill(c, choose(roll, ['#8fb4c0', '#e2b36a', '#c9d2c0', '#d88f6a'], '#8fb4c0'), x, y, 27, 20);
      fill(c, choose(roll, ['#4d6440', '#3f5870', '#8a3a26'], '#4d6440'), x, y + 13, 27, 8);
      if (i % 3 === 0) tower(c, x + 13, y + 18, 16, '#f4ead2');
    }
  });
  picture.draw(896, 888, 120, 128, (c) => {
    const roll = dice(31);
    for (let row = 0; row < 8; row += 1) {
      for (let i = -1; i < 5; i += 1) {
        const tone = choose(roll, ['#6f6a61', '#777168', '#67625a'], '#6f6a61');
        fill(c, tone, i * 30 + (row % 2) * 15 + 1, row * 16 + 1, 28, 14);
      }
    }
  });
  yield;
}
