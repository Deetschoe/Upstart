/** The pictures of the sushi shop: its sign, its slats, and the one good wall. */

import { disc, fill, pill, SANS, write, type ArtName, type ArtPainter } from '../cafe-art.js';
import type { Brush } from '../sheet.js';

const INDIGO = '#1f2d52';
const DEEP = '#16203d';
const CREAM = '#fbf1dc';
const RED = '#d8462f';
const WOOD = '#e2b67c';
const LETTERS = "'Avenir Next Condensed','Arial Narrow',ui-sans-serif,system-ui,sans-serif";

/** One piece of salmon on rice, from the side. */
function piece(c: Brush, x: number, y: number, size: number, over = '#ff8a4c', line = '#ffd2ae') {
  pill(c, '#ffffff', x - size * 0.46, y - size * 0.06, size * 0.92, size * 0.34, size * 0.16);
  c.save();
  c.beginPath();
  c.ellipse(x, y + size * 0.05, size * 0.56, size * 0.34, 0, Math.PI, Math.PI * 2);
  c.closePath();
  c.fillStyle = over;
  c.fill();
  c.clip();
  c.strokeStyle = line;
  c.lineWidth = size * 0.06;
  for (let i = -3; i < 4; i += 1) {
    c.beginPath();
    c.moveTo(x + i * size * 0.18, y - size * 0.4);
    c.lineTo(x + i * size * 0.18 - size * 0.14, y + size * 0.1);
    c.stroke();
  }
  c.restore();
}

/** Rows of overlapping circles, which is what the sea looks like on cloth. */
function seigaiha(c: Brush, x: number, y: number, w: number, h: number, r: number, ink: string) {
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.strokeStyle = ink;
  c.lineWidth = Math.max(1, r * 0.09);
  for (let row = 0; row * r * 0.5 < h + r; row += 1) {
    for (let i = -1; i * r * 2 < w + r * 2; i += 1) {
      const cx = x + i * r * 2 + (row % 2) * r;
      const cy = y + row * r * 0.5 + r * 0.5;
      c.beginPath();
      c.arc(cx, cy, r, Math.PI, Math.PI * 2);
      c.fillStyle = 'rgba(0,0,0,0)';
      c.stroke();
      c.beginPath();
      c.arc(cx, cy, r * 0.6, Math.PI, Math.PI * 2);
      c.stroke();
    }
  }
  c.restore();
}

const fascia: ArtPainter = (c, w, h, { night }) => {
  fill(c, INDIGO, 0, 0, w, h);
  seigaiha(c, 0, 0, w, h, 20, 'rgba(120,150,215,0.28)');
  fill(c, RED, 0, h - 5, w, 5);
  piece(c, 58, h / 2 - 2, 58);
  write(c, 'RAW DATA', w / 2 + 14, h / 2, {
    font: `800 58px ${LETTERS}`,
    colour: night ? '#fff6df' : CREAM,
    align: 'center',
    max: w - 220,
  });
  // A stamp, the way a picture is signed.
  pill(c, RED, w - 84, 14, 58, 48, 8);
  write(c, 'SUSHI', w - 55, 31, { font: `800 17px ${SANS}`, colour: CREAM, align: 'center' });
  write(c, 'LATE', w - 55, 49, { font: `800 14px ${SANS}`, colour: CREAM, align: 'center' });
};

/** Slats of wood on two cords, one for everything there is. */
const menu: ArtPainter = (c, w, h, { plan }) => {
  fill(c, DEEP, 0, 0, w, h);
  const wide = (w - 12) / plan.menu.length;
  plan.menu.forEach(({ name, price }, i) => {
    const x = 6 + i * wide;
    pill(c, i % 2 === 0 ? WOOD : '#efcb96', x + 2, 8, wide - 4, h - 16, 3);
    fill(c, RED, x + wide / 2 - 5, 12, 10, 5);
    c.save();
    c.translate(x + wide / 2, h * 0.5 + 2);
    c.rotate(-Math.PI / 2);
    write(c, name, 6, 0, {
      font: `700 13px ${SANS}`,
      colour: '#2b1d16',
      align: 'center',
      max: h - 60,
    });
    c.restore();
    write(c, String(price), x + wide / 2, h - 21, {
      font: `800 14px ${SANS}`,
      colour: RED,
      align: 'center',
    });
  });
};

/** One big wave, a red sun and a very small boat. */
const mural: ArtPainter = (c, w, h) => {
  fill(c, '#f3e3c1', 0, 0, w, h);
  disc(c, RED, w * 0.68, h * 0.42, h * 0.27);
  for (const [y, ink, tall, shift] of [
    [0.62, '#7fa7c9', 13, 0],
    [0.74, '#3f6ea6', 15, 1.9],
    [0.86, '#24437c', 12, 3.4],
  ] as const) {
    c.fillStyle = ink;
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) c.lineTo(x, h * y - Math.sin(x * 0.05 + shift) * tall);
    c.lineTo(w, h);
    c.fill();
  }
  // It breaks over the left half, with fingers.
  c.fillStyle = '#24437c';
  c.beginPath();
  c.moveTo(0, h);
  c.lineTo(0, h * 0.3);
  c.bezierCurveTo(w * 0.1, h * 0.02, w * 0.36, h * 0.04, w * 0.47, h * 0.34);
  c.bezierCurveTo(w * 0.38, h * 0.25, w * 0.26, h * 0.3, w * 0.27, h * 0.5);
  c.bezierCurveTo(w * 0.28, h * 0.72, w * 0.42, h * 0.8, w * 0.56, h * 0.86);
  c.lineTo(w * 0.56, h);
  c.fill();
  c.strokeStyle = '#7fa7c9';
  c.lineWidth = 3;
  for (let i = 0; i < 4; i += 1) {
    c.beginPath();
    c.moveTo(6 + i * 13, h);
    c.bezierCurveTo(2 + i * 12, h * 0.5, w * 0.1 + i * 9, h * (0.2 + i * 0.05), w * 0.3, h * 0.2);
    c.stroke();
  }
  for (let i = 0; i < 9; i += 1) {
    const t = i / 8;
    const x = w * (0.13 + t * 0.35);
    const y = h * (0.1 + Math.sin(t * 2.4) * 0.03 + t * t * 0.24);
    disc(c, '#fffaf0', x, y, 6.5 - (i % 3));
    disc(c, '#fffaf0', x + 4, y + 9, 3.2);
  }
  fill(c, '#7a4a2a', w * 0.78, h * 0.64, 26, 4);
  fill(c, CREAM, w * 0.78 + 11, h * 0.52, 3, 18);
  c.fillStyle = '#fffaf0';
  c.beginPath();
  c.moveTo(w * 0.78 + 14, h * 0.52);
  c.lineTo(w * 0.78 + 28, h * 0.61);
  c.lineTo(w * 0.78 + 14, h * 0.61);
  c.fill();
};

function lantern(c: Brush, x: number, y: number, r: number): void {
  disc(c, 'rgba(255,150,90,0.35)', x, y, r * 2);
  disc(c, '#ff6a45', x, y, r, 1.2);
  fill(c, '#ffc18c', x - r * 0.5, y - r * 0.2, r, r * 0.4);
  fill(c, '#2a1c1a', x - r * 0.5, y - r * 1.35, r, r * 0.25);
  fill(c, '#2a1c1a', x - r * 0.5, y + r * 1.1, r, r * 0.25);
}

const window: ArtPainter = (c, w, h, { night }) => {
  const glow = c.createLinearGradient(0, 0, 0, h);
  glow.addColorStop(0, night ? '#ffcf8c' : '#e6b173');
  glow.addColorStop(1, '#8a4f30');
  c.fillStyle = glow;
  c.fillRect(0, 0, w, h);
  fill(c, INDIGO, 0, 0, w, 20);
  // Cloth over the kitchen door, bottles, and the wave far away on the wall.
  for (let i = 0; i < 3; i += 1) fill(c, INDIGO, 14 + i * 17, 34, 16, 42);
  disc(c, CREAM, 39, 54, 9);
  fill(c, '#f3e3c1', 92, 32, 84, 44);
  disc(c, RED, 150, 50, 11);
  c.fillStyle = '#3f6ea6';
  c.beginPath();
  c.ellipse(118, 76, 26, 26, 0, Math.PI, Math.PI * 2);
  c.fill();
  for (let i = 0; i < 7; i += 1) {
    fill(c, ['#5d8a6a', '#e8dcc0', '#7a4a3a'][i % 3] ?? CREAM, 190 + i * 8, 54, 5, 20);
  }
  // Whoever cuts, in white, and three backs on three stools.
  pill(c, '#fbf6ea', 118, 74, 30, 34, 8);
  disc(c, '#dca880', 133, 66, 9);
  fill(c, INDIGO, 123, 55, 20, 6);
  fill(c, WOOD, 0, 104, w, 9);
  fill(c, '#a87443', 0, 113, w, 22);
  for (let i = 0; i < 6; i += 1) piece(c, 18 + i * 17, 98, 13, i % 2 === 0 ? '#ff8a4c' : '#d63a4c');
  for (const [x, coat] of [
    [52, '#58719f'],
    [196, '#a85f57'],
  ] as const) {
    pill(c, coat, x - 15, 98, 30, 40, 11);
    disc(c, '#2b2020', x, 90, 10);
  }
  fill(c, '#3a2a25', 0, 138, w, h - 138);
  for (let i = 0; i < 5; i += 1) lantern(c, 26 + i * 51, 34, 9);
};

const doorway: ArtPainter = (c, w, h) => {
  const wall = c.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, '#f0b877');
  wall.addColorStop(1, '#7d4429');
  c.fillStyle = wall;
  c.fillRect(0, 0, w, h);
  fill(c, '#f3e3c1', w * 0.24, h * 0.24, w * 0.52, h * 0.24);
  disc(c, RED, w * 0.6, h * 0.35, 7);
  fill(c, '#3a2a25', 0, h * 0.64, w, h * 0.36);
  fill(c, '#a87443', w * 0.1, h * 0.52, w * 0.8, h * 0.13);
  fill(c, WOOD, w * 0.07, h * 0.5, w * 0.86, h * 0.03);
  // Half a curtain, which everybody ducks under whether they need to or not.
  for (let i = 0; i < 4; i += 1) fill(c, INDIGO, i * (w / 4) + 1, 0, w / 4 - 2, h * 0.19);
  disc(c, CREAM, w / 2, h * 0.1, 7);
  for (const x of [w * 0.2, w * 0.8]) lantern(c, x, h * 0.28, 5);
};

const board: ArtPainter = (c, w, h) => {
  fill(c, RED, 0, 0, w, h);
  c.strokeStyle = CREAM;
  c.lineWidth = 3;
  c.strokeRect(5, 5, w - 10, h - 10);
  piece(c, w / 2, 38, 52);
  const how = { colour: CREAM, align: 'center', max: w - 18 } as const;
  write(c, 'RAW', w / 2, 71, { ...how, font: `800 24px ${LETTERS}` });
  write(c, 'DATA', w / 2, 93, { ...how, font: `800 24px ${LETTERS}` });
};

/** A white ring and a fish, on blue cloth. It hangs in the kitchen door. */
const poster: ArtPainter = (c, w, h) => {
  fill(c, INDIGO, 0, 0, w, h);
  seigaiha(c, 0, h * 0.62, w, h * 0.38, 11, 'rgba(150,180,235,0.5)');
  c.strokeStyle = CREAM;
  c.lineWidth = 5;
  c.beginPath();
  c.arc(w / 2, h * 0.36, 25, 0, Math.PI * 2);
  c.stroke();
  c.fillStyle = CREAM;
  c.beginPath();
  c.ellipse(w / 2 - 3, h * 0.36, 14, 7, -0.2, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.moveTo(w / 2 + 8, h * 0.35);
  c.lineTo(w / 2 + 19, h * 0.27);
  c.lineTo(w / 2 + 18, h * 0.41);
  c.fill();
  disc(c, INDIGO, w / 2 - 11, h * 0.35, 1.8);
};

/** Nobody is allowed to take the fish home. It is a chart of who gets which cut. */
const posterTwo: ArtPainter = (c, w, h) => {
  fill(c, '#f3e3c1', 0, 0, w, h);
  c.save();
  c.translate(w / 2, h * 0.5);
  c.rotate(-Math.PI / 2);
  c.fillStyle = '#35507f';
  c.beginPath();
  c.ellipse(0, 0, 40, 18, 0, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.moveTo(-36, 0);
  c.lineTo(-52, -15);
  c.lineTo(-52, 15);
  c.fill();
  c.fillStyle = '#dfe7ee';
  c.beginPath();
  c.ellipse(2, 7, 34, 9, 0, 0, Math.PI);
  c.fill();
  disc(c, CREAM, 28, -4, 3.4);
  disc(c, '#1b2233', 28, -4, 1.8);
  c.strokeStyle = RED;
  c.lineWidth = 1.6;
  c.setLineDash([3, 3]);
  for (const x of [-20, -4, 13]) {
    c.beginPath();
    c.moveTo(x, -19);
    c.lineTo(x, 19);
    c.stroke();
  }
  c.setLineDash([]);
  c.restore();
};

/** Labels on bottles, all in a row. */
const strip: ArtPainter = (c, w, h) => {
  fill(c, '#3a2a25', 0, 0, w, h);
  const inks = ['#5d8a6a', '#8a5a3c', '#e8dcc0', '#3f5f8f', '#5d8a6a', '#b34a3a', '#8a5a3c'];
  for (let i = 0; i < 13; i += 1) {
    const x = 5 + i * 13.6;
    const ink = inks[(i * 3) % inks.length] ?? CREAM;
    pill(c, ink, x, 16, 11, h - 17, 3);
    fill(c, ink, x + 3.5, 6, 4, 12);
    fill(c, i % 2 === 0 ? RED : INDIGO, x + 3, 3, 5, 5);
    fill(c, CREAM, x + 1.5, 28, 8, 15);
    fill(c, i % 3 === 0 ? RED : '#2a2a30', x + 4, 31, 3, 9);
  }
};

/** Cups and bowls. */
const stripTwo: ArtPainter = (c, w, h) => {
  fill(c, '#3a2a25', 0, 0, w, h);
  for (let i = 0; i < 8; i += 1) {
    const x = 13 + i * 23;
    const ink = ['#3f5f8f', '#f3ead6', '#7f9f8a', '#c98a6a'][i % 4] ?? CREAM;
    for (let up = 0; up < 3; up += 1) {
      pill(c, ink, x - 9, h - 14 - up * 12, 18, 11, 5);
      fill(c, 'rgba(255,255,255,0.35)', x - 7, h - 13 - up * 12, 14, 2);
    }
  }
};

export const SUSHI_ART: Partial<Readonly<Record<ArtName, ArtPainter>>> = Object.freeze({
  fascia,
  menu,
  mural,
  window,
  doorway,
  board,
  poster,
  posterTwo,
  strip,
  stripTwo,
});
