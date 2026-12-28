/** What is carved, laid or painted at the Palace of Fine Arts, drawn when the player comes near. */

import { dice, disc, fill, type Brush } from '../../places/sheet.js';
import { uvOf, type Picture } from '../picture.js';
import type { Building } from '../scene.js';

const HOLLOW = '#7d4a2c';
const STONE = '#e0bd8c';
const LIGHT = '#f4dcb0';
const SHADE = '#a87a4e';

export const PALACE_ART = Object.freeze({
  coffer: uvOf(0, 0, 256, 256),
  star: uvOf(256, 0, 256, 256),
  floor: uvOf(512, 0, 512, 512),
  reliefs: Object.freeze([
    uvOf(0, 512, 512, 240),
    uvOf(512, 512, 512, 240),
    uvOf(0, 752, 512, 240),
  ]),
  garland: uvOf(0, 256, 512, 128),
  key: uvOf(0, 384, 512, 64),
  paving: uvOf(512, 752, 256, 256),
});

/** Six-sided coffers, one behind the other, with a rose in the deepest. */
function coffers(c: Brush): void {
  fill(c, '#c17a4c', 0, 0, 256, 256);
  const six = (x: number, y: number, r: number, colour: string, dx = 0, dy = 0): void => {
    c.fillStyle = colour;
    c.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const turn = (i / 6) * Math.PI * 2;
      c.lineTo(x + dx + Math.cos(turn) * r, y + dy + Math.sin(turn) * r * 0.98);
    }
    c.fill();
  };
  for (const [x, y] of [
    [128, 128],
    [0, 0],
    [256, 0],
    [0, 256],
    [256, 256],
  ] as const) {
    six(x, y, 104, LIGHT, -2, 3);
    six(x, y, 100, '#a55f38');
    six(x, y, 78, '#e0a068', -2, 3);
    six(x, y, 75, '#8d4e2e');
    six(x, y, 52, '#c98754', -2, 3);
    six(x, y, 49, '#6f3b24');
    for (let i = 0; i < 8; i += 1) {
      const turn = (i / 8) * Math.PI * 2;
      disc(c, '#e8b87c', x + Math.cos(turn) * 15, y + Math.sin(turn) * 15, 9);
    }
    disc(c, '#fbe3b4', x, y, 9);
  }
}

/** The eye of the dome: rays and rings. */
function star(c: Brush): void {
  fill(c, '#a55f38', 0, 0, 256, 256);
  for (let i = 0; i < 24; i += 1) {
    c.fillStyle = i % 2 === 0 ? '#e8b87c' : '#8d4e2e';
    c.beginPath();
    c.moveTo(128, 128);
    c.arc(128, 128, 126, (i / 24) * Math.PI * 2, ((i + 1) / 24) * Math.PI * 2);
    c.fill();
  }
  for (const [r, colour] of [
    [66, '#f0cf9a'],
    [58, '#8d4e2e'],
    [40, '#fbe3b4'],
    [30, '#c17a4c'],
  ] as const)
    disc(c, colour, 128, 128, r);
}

/** Rings of pale and red stone round a compass. */
function floor(c: Brush): void {
  fill(c, '#cbb694', 0, 0, 512, 512);
  const at = 256;
  for (const [r, colour] of [
    [252, '#b0885f'],
    [240, '#dcc9a8'],
    [178, '#9c6a48'],
    [170, '#d5c09c'],
    [92, '#8a5a3e'],
    [84, '#e4d3b2'],
  ] as const)
    disc(c, colour, at, at, r);
  for (let i = 0; i < 32; i += 1) {
    const turn = (i / 32) * Math.PI * 2;
    c.strokeStyle = 'rgba(110,80,52,0.45)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(at + Math.cos(turn) * 92, at + Math.sin(turn) * 92);
    c.lineTo(at + Math.cos(turn) * 252, at + Math.sin(turn) * 252);
    c.stroke();
    if (i % 2 === 0) continue;
    c.fillStyle = '#a8744e';
    c.beginPath();
    c.arc(at, at, 236, turn, turn + Math.PI / 16);
    c.arc(at, at, 182, turn + Math.PI / 16, turn, true);
    c.fill();
  }
  for (let i = 0; i < 16; i += 1) {
    const turn = (i / 16) * Math.PI * 2;
    const long = i % 4 === 0 ? 80 : i % 2 === 0 ? 60 : 38;
    c.fillStyle = i % 2 === 0 ? '#7c4a34' : '#c08a5a';
    c.beginPath();
    c.moveTo(at + Math.cos(turn) * long, at + Math.sin(turn) * long);
    c.lineTo(at + Math.cos(turn + 0.3) * 18, at + Math.sin(turn + 0.3) * 18);
    c.lineTo(at + Math.cos(turn - 0.3) * 18, at + Math.sin(turn - 0.3) * 18);
    c.fill();
  }
}

/** One carved figure: a shadow behind it, the body, and light down its left side. */
function figure(c: Brush, x: number, y: number, high: number, lean: number, arm: number): void {
  const draw = (dx: number, dy: number, colour: string): void => {
    c.save();
    c.translate(x + dx, y + dy);
    c.scale(high / 100, high / 100);
    c.fillStyle = c.strokeStyle = colour;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-15, 0);
    c.quadraticCurveTo(-9 + lean * 0.4, -40, -11 + lean, -74);
    c.lineTo(11 + lean, -74);
    c.quadraticCurveTo(9 + lean * 0.4, -40, 17, 0);
    c.fill();
    c.beginPath();
    c.ellipse(lean * 1.15, -87, 7.5, 9.5, 0, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(9 + lean, -70);
    c.lineTo(24 + lean, -70 - arm * 14);
    c.lineTo(30 + lean, -70 - arm * 34);
    c.stroke();
    c.beginPath();
    c.moveTo(-9 + lean, -70);
    c.lineTo(-21 + lean, -52);
    c.lineTo(-12 + lean, -38);
    c.stroke();
    c.restore();
  };
  draw(4, 3, SHADE);
  draw(0, 0, STONE);
  draw(-1.5, -1, LIGHT);
  draw(1.2, 0.6, STONE);
  c.strokeStyle = SHADE;
  c.lineWidth = 1.4;
  for (const fold of [-7, -1, 6]) {
    c.beginPath();
    c.moveTo(x + (fold * high) / 100, y - high * 0.04);
    c.quadraticCurveTo(
      x + ((fold * 0.6 + lean * 0.4) * high) / 100,
      y - high * 0.4,
      x + ((fold * 0.7 + lean) * high) / 100,
      y - high * 0.66,
    );
    c.stroke();
  }
}

/** A frieze of people round a wheel, a lyre or a horse, in low relief. */
function relief(c: Brush, which: number): void {
  const [w, h] = [512, 240];
  fill(c, LIGHT, 0, 0, w, h);
  fill(c, SHADE, 10, 10, w - 20, h - 20);
  fill(c, '#c4955f', 15, 16, w - 29, h - 30);
  const roll = dice(31 + which * 17);
  for (let i = 0; i < 9; i += 1) {
    if (i === 4) continue;
    figure(c, 52 + i * 51, 218, 150 + roll() * 26, (roll() - 0.5) * 18, roll() * 1.3 - 0.2);
  }
  const middle = 256;
  if (which === 0) {
    for (const [r, colour] of [
      [62, SHADE],
      [58, LIGHT],
      [48, '#c4955f'],
    ] as const)
      disc(c, colour, middle, 140, r);
    c.strokeStyle = LIGHT;
    c.lineWidth = 7;
    for (let i = 0; i < 8; i += 1) {
      const turn = (i / 8) * Math.PI * 2;
      c.beginPath();
      c.moveTo(middle, 140);
      c.lineTo(middle + Math.cos(turn) * 52, 140 + Math.sin(turn) * 52);
      c.stroke();
    }
  } else if (which === 1) {
    c.strokeStyle = LIGHT;
    c.lineWidth = 11;
    c.beginPath();
    c.moveTo(middle - 40, 64);
    c.bezierCurveTo(middle - 78, 140, middle - 40, 190, middle, 196);
    c.bezierCurveTo(middle + 40, 190, middle + 78, 140, middle + 40, 64);
    c.stroke();
    c.lineWidth = 3;
    for (let i = -2; i <= 2; i += 1) {
      c.beginPath();
      c.moveTo(middle + i * 14, 84);
      c.lineTo(middle + i * 11, 188);
      c.stroke();
    }
    fill(c, LIGHT, middle - 50, 80, 100, 8);
  } else {
    // A rearing horse.
    c.fillStyle = LIGHT;
    c.beginPath();
    c.moveTo(middle - 46, 210);
    c.quadraticCurveTo(middle - 60, 150, middle - 20, 130);
    c.quadraticCurveTo(middle + 6, 116, middle + 12, 78);
    c.quadraticCurveTo(middle + 26, 44, middle + 58, 66);
    c.lineTo(middle + 50, 82);
    c.quadraticCurveTo(middle + 36, 84, middle + 38, 112);
    c.lineTo(middle + 74, 108);
    c.lineTo(middle + 72, 120);
    c.lineTo(middle + 32, 134);
    c.quadraticCurveTo(middle + 10, 166, middle - 14, 172);
    c.lineTo(middle - 6, 210);
    c.lineTo(middle - 20, 210);
    c.lineTo(middle - 32, 178);
    c.lineTo(middle - 32, 210);
    c.fill();
  }
}

/** Fruit and leaves hanging in loops from ring to ring. */
function garland(c: Brush): void {
  fill(c, STONE, 0, 0, 512, 128);
  fill(c, SHADE, 0, 108, 512, 5);
  fill(c, LIGHT, 0, 0, 512, 8);
  const roll = dice(77);
  for (let loop = 0; loop < 4; loop += 1) {
    const x0 = loop * 128;
    for (let i = 0; i <= 26; i += 1) {
      const t = i / 26;
      const x = x0 + t * 128;
      const y = 26 + Math.sin(t * Math.PI) * 54;
      const r = 6 + Math.sin(t * Math.PI) * 8;
      disc(c, SHADE, x + 2, y + 3, r);
      disc(c, roll() > 0.5 ? LIGHT : STONE, x + (roll() - 0.5) * 6, y, r * 0.86);
    }
    disc(c, SHADE, x0, 26, 13);
    disc(c, LIGHT, x0, 24, 11);
  }
}

/** The running key that goes round under the cornice. */
function keyBand(c: Brush): void {
  fill(c, STONE, 0, 0, 512, 64);
  c.strokeStyle = HOLLOW;
  c.lineWidth = 6;
  for (let x = 0; x < 512; x += 64) {
    c.beginPath();
    c.moveTo(x, 54);
    c.lineTo(x, 12);
    c.lineTo(x + 50, 12);
    c.lineTo(x + 50, 42);
    c.lineTo(x + 18, 42);
    c.lineTo(x + 18, 28);
    c.lineTo(x + 34, 28);
    c.stroke();
    fill(c, HOLLOW, x, 51, 64, 6);
  }
}

function paving(c: Brush): void {
  fill(c, '#b89a76', 0, 0, 256, 256);
  const roll = dice(5);
  for (let row = 0; row < 4; row += 1) {
    for (let i = -1; i < 3; i += 1) {
      const shade = 196 + Math.round(roll() * 22);
      fill(
        c,
        `rgb(${String(shade)},${String(shade - 24)},${String(shade - 58)})`,
        i * 96 + (row % 2) * 48 + 2,
        row * 64 + 2,
        92,
        60,
      );
    }
  }
}

export function* paintPalace({ draw }: Picture): Building<void> {
  draw(0, 0, 256, 256, coffers);
  draw(256, 0, 256, 256, star);
  yield;
  draw(512, 0, 512, 512, floor);
  yield;
  draw(0, 256, 512, 128, garland);
  draw(0, 384, 512, 64, keyBand);
  yield;
  for (const [i, x, y] of [
    [0, 0, 512],
    [1, 512, 512],
    [2, 0, 752],
  ] as const) {
    draw(x, y, 512, 240, (c) => {
      relief(c, i);
    });
    yield;
  }
  draw(512, 752, 256, 256, paving);
}
