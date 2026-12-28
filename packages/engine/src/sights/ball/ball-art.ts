/**
 * What is painted at the ballpark: rows of seats, the scoreboard, and the hoardings of firms
 * nobody has heard of. The home side are the Foghorns, who are nobody either.
 */

import {
  choose,
  dice,
  disc,
  fill,
  HAND,
  pill,
  SANS,
  write,
  type Brush,
} from '../../places/sheet.js';
import { PICTURE_PX, uvOf, type Picture } from '../picture.js';
import type { Building, Uv } from '../scene.js';

const TEAL = '#1f5a63';
const DEEP = '#143c46';
const GOLD = '#efb23c';
const CREAM = '#f6edd8';
const FIRE = '#d9502f';

/** How many seats there are in one strip of them. */
export const SEATS = 12;
export const DIGITS_AT = Object.freeze({ x: 0, y: 48, w: 48, h: 72 });

export const BALL_ART = Object.freeze({
  seats: uvOf(0, 0, 512, 48),
  board: uvOf(0, 128, 640, 272),
  lamps: uvOf(512, 0, 128, 64),
  brick: uvOf(640, 0, 128, 128),
  door: uvOf(768, 0, 96, 128),
  crate: uvOf(864, 0, 128, 128),
  fries: uvOf(640, 128, 256, 80),
  dogs: uvOf(640, 208, 256, 80),
  fog: uvOf(640, 288, 256, 80),
  name: uvOf(0, 408, 512, 56),
  mark: uvOf(896, 128, 128, 128),
  view: uvOf(512, 408, 160, 128),
  label: uvOf(672, 408, 256, 128),
  crest: uvOf(896, 256, 128, 128),
});

/** The hoardings along the fence, six of them, and how wide each is for its height. */
export const HOARDINGS: readonly Uv[] = Object.freeze(
  Array.from({ length: 6 }, (_, i) => uvOf((i % 3) * 336, 544 + Math.floor(i / 3) * 84, 336, 84)),
);
export const HOARDING_LONG = 4;

export const digitUv = (digit: number): Uv =>
  uvOf(DIGITS_AT.x + digit * DIGITS_AT.w, DIGITS_AT.y, DIGITS_AT.w, DIGITS_AT.h);

function seats(c: Brush): void {
  fill(c, '#5f655f', 0, 0, 512, 48);
  const wide = 512 / SEATS;
  for (let i = 0; i < SEATS; i += 1) {
    const x = i * wide;
    pill(c, '#1d4a38', x + 3, 1, wide - 6, 50, 7);
    pill(c, '#2c6a50', x + 5, 3, wide - 10, 48, 6);
    for (let y = 11; y < 46; y += 8) fill(c, '#1f5340', x + 7, y, wide - 14, 2.4);
    disc(c, '#e9dfc4', x + wide / 2, 8, 2.6);
    fill(c, '#3a3f3c', x - 1.5, 14, 3, 34);
  }
}

function digits(c: Brush): void {
  fill(c, '#0c1417', 0, 0, 512, 72);
  for (let i = 0; i < 10; i += 1) {
    write(c, String(i), i * 48 + 24, 39, {
      font: `800 64px ${SANS}`,
      colour: '#ffd469',
      align: 'center',
      max: 42,
    });
  }
}

/** A long horn on its stand with rings of sound in front of it: the crest of the home side. */
function horn(c: Brush, x: number, y: number, r: number, colour: string): void {
  c.save();
  c.translate(x, y);
  c.scale(r / 50, r / 50);
  c.fillStyle = colour;
  c.beginPath();
  c.moveTo(-40, -7);
  c.lineTo(-6, -9);
  c.quadraticCurveTo(12, -11, 20, -30);
  c.lineTo(20, 30);
  c.quadraticCurveTo(12, 11, -6, 9);
  c.lineTo(-40, 7);
  c.fill();
  c.fillRect(-26, 8, 9, 24);
  c.fillRect(-36, 28, 29, 6);
  c.strokeStyle = colour;
  c.lineWidth = 6;
  c.lineCap = 'round';
  for (const far of [14, 27]) {
    c.beginPath();
    c.arc(18, 0, far + 6, -0.75, 0.75);
    c.stroke();
  }
  c.restore();
}

function board(c: Brush): void {
  fill(c, '#10181b', 0, 0, 640, 272);
  fill(c, TEAL, 0, 0, 640, 48);
  horn(c, 44, 24, 19, GOLD);
  write(c, 'ORACLE PARK', 320, 26, {
    font: `800 32px ${SANS}`,
    colour: CREAM,
    align: 'center',
    max: 440,
  });
  horn(c, 594, 24, 19, GOLD);
  const small = { font: `700 19px ${SANS}`, colour: '#8fa6a8', align: 'center' } as const;
  const columns = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  for (const n of columns) write(c, String(n), 214 + n * 32, 68, small);
  write(c, 'R', 558, 68, small);
  write(c, 'H', 604, 68, small);
  const rows = [
    { who: 'VISITORS', runs: [0, 1, 0, 0, 2, 0, 0], sum: 3, hits: 7, colour: '#c9d2d0' },
    { who: 'FOGHORNS', runs: [2, 0, 0, 1, 0, 0, 4], sum: 7, hits: 11, colour: GOLD },
  ];
  for (const [i, row] of rows.entries()) {
    const y = 102 + i * 42;
    fill(c, '#1b272b', 14, y - 18, 612, 36);
    write(c, row.who, 28, y + 1, { font: `800 25px ${SANS}`, colour: row.colour, max: 188 });
    const lit = { font: `800 26px ${SANS}`, colour: '#ffe9b0', align: 'center' } as const;
    for (const [k, runs] of row.runs.entries()) write(c, String(runs), 246 + k * 32, y + 1, lit);
    write(c, String(row.sum), 558, y + 1, { ...lit, colour: row.colour });
    write(c, String(row.hits), 604, y + 1, lit);
  }
  // Under it, how many have gone into the water. The numbers are another mesh.
  fill(c, '#0c1417', 14, 172, 612, 88);
  c.strokeStyle = '#3c98a8';
  c.lineWidth = 5;
  for (const y of [228, 242]) {
    c.beginPath();
    for (let x = 30; x <= 230; x += 4) c.lineTo(x, y + Math.sin(x / 12 + y) * 4);
    c.stroke();
  }
  disc(c, '#fff', 128, 206, 13);
  for (const [dx, dy] of [
    [-34, -4],
    [-22, -20],
    [22, -20],
    [34, -4],
  ] as const)
    disc(c, '#8fd6e2', 128 + dx, 212 + dy, 4.5);
  write(c, 'INTO THE BAY', 256, 217, { font: `800 27px ${SANS}`, colour: CREAM, max: 210 });
}

function lamps(c: Brush): void {
  fill(c, '#5b6365', 0, 0, 128, 64);
  for (let i = 0; i < 18; i += 1) {
    const [x, y] = [11 + (i % 6) * 21.2, 11 + Math.floor(i / 6) * 21];
    disc(c, '#cfd8d8', x, y, 9.4);
    disc(c, '#ffffff', x, y, 7);
  }
}

function brick(c: Brush): void {
  fill(c, '#a99a8a', 0, 0, 128, 128);
  const roll = dice(12);
  for (let row = 0; row < 16; row += 1) {
    for (let x = row % 2 === 0 ? 0 : -8; x < 128; x += 16) {
      fill(
        c,
        choose(roll, ['#8c4a35', '#97543d', '#7d402e', '#a05f45'], '#8c4a35'),
        x,
        row * 8,
        15,
        7,
      );
    }
  }
}

function door(c: Brush): void {
  fill(c, '#1a1613', 0, 0, 96, 128);
  const glow = c.createLinearGradient(0, 30, 0, 128);
  glow.addColorStop(0, '#3a2c20');
  glow.addColorStop(1, '#7a5a38');
  c.fillStyle = glow;
  c.fillRect(8, 20, 80, 108);
  fill(c, '#c99a4b', 30, 26, 36, 4);
  fill(c, '#33261c', 8, 104, 80, 24);
}

function crate(c: Brush): void {
  fill(c, '#d8c7a2', 0, 0, 128, 128);
  const roll = dice(3);
  for (let i = 0; i < 46; i += 1) {
    const [x, y] = [roll() * 128, 24 + roll() * 104];
    c.save();
    c.translate(x, y);
    c.rotate(roll() * 3);
    fill(c, choose(roll, ['#f0c24c', '#e4ad3a', '#f7d673'], '#f0c24c'), -11, -2.5, 22, 5);
    c.restore();
  }
  fill(c, FIRE, 0, 0, 128, 22);
}

function stall(c: Brush, name: string, back: string, ink: string): void {
  fill(c, back, 0, 0, 256, 80);
  fill(c, ink, 0, 4, 256, 3);
  fill(c, ink, 0, 73, 256, 3);
  write(c, name, 128, 42, { font: `700 40px ${HAND}`, colour: ink, align: 'center', max: 232 });
}

function mark(c: Brush): void {
  fill(c, TEAL, 0, 0, 128, 128);
  // Two bats, and a ball over them.
  for (const side of [-1, 1]) {
    c.save();
    c.translate(64, 74);
    c.rotate(side * 0.72);
    pill(c, GOLD, -7, -54, 14, 58, 7);
    pill(c, GOLD, -3.5, -8, 7, 58, 3.5);
    pill(c, GOLD, -7, 46, 14, 7, 3);
    c.restore();
  }
  disc(c, CREAM, 64, 30, 17);
  c.strokeStyle = FIRE;
  c.lineWidth = 3;
  for (const side of [-1, 1]) {
    c.beginPath();
    c.arc(64 + side * 23, 30, 15, side < 0 ? -0.8 : Math.PI - 0.8, side < 0 ? 0.8 : Math.PI + 0.8);
    c.stroke();
  }
}

function view(c: Brush): void {
  fill(c, '#a9cfe0', 0, 0, 160, 50);
  fill(c, '#4f8fa8', 0, 44, 160, 14);
  fill(c, DEEP, 0, 56, 160, 12);
  fill(c, '#6ea043', 0, 66, 160, 62);
  for (let i = 0; i < 5; i += 1) fill(c, '#7fb14f', i * 34, 66, 17, 62);
  c.fillStyle = '#b87f55';
  c.beginPath();
  c.moveTo(80, 128);
  c.lineTo(28, 96);
  c.lineTo(80, 78);
  c.lineTo(132, 96);
  c.fill();
  c.fillStyle = '#7fb14f';
  c.beginPath();
  c.moveTo(80, 116);
  c.lineTo(48, 97);
  c.lineTo(80, 86);
  c.lineTo(112, 97);
  c.fill();
}

function label(c: Brush): void {
  fill(c, FIRE, 0, 0, 256, 128);
  fill(c, CREAM, 0, 16, 256, 5);
  fill(c, CREAM, 0, 107, 256, 5);
  for (const x of [64, 192])
    write(c, 'Fizzby', x, 66, {
      font: `800 46px ${HAND}`,
      colour: CREAM,
      align: 'center',
      max: 118,
    });
}

function crest(c: Brush): void {
  fill(c, DEEP, 0, 0, 128, 128);
  disc(c, GOLD, 64, 64, 58);
  disc(c, TEAL, 64, 64, 52);
  horn(c, 60, 64, 40, CREAM);
}

const HOARDED: readonly {
  readonly says: string;
  readonly back: string;
  readonly ink: string;
  readonly font: string;
}[] = [
  { says: 'Last Ferry Coffee', back: '#3d2a20', ink: '#f3d9a4', font: HAND },
  { says: 'HILLHOLD BRAKES', back: '#e8b92f', ink: '#1c1a17', font: SANS },
  { says: 'FIZZBY', back: FIRE, ink: CREAM, font: HAND },
  { says: 'Nob & Daughters, Umbrellas', back: '#24476b', ink: '#e8eef2', font: SANS },
  { says: 'Two Bridges Bread', back: '#f1e4c6', ink: '#8a4a22', font: HAND },
  { says: 'SLOPE INSURANCE', back: '#2f6b4c', ink: '#f4f1e2', font: SANS },
];

function paintAll(): readonly (readonly [Uv, (c: Brush) => void])[] {
  return [
    [BALL_ART.seats, seats],
    [uvOf(DIGITS_AT.x, DIGITS_AT.y, 512, DIGITS_AT.h), digits],
    [BALL_ART.board, board],
    [BALL_ART.lamps, lamps],
    [BALL_ART.brick, brick],
    [BALL_ART.door, door],
    [BALL_ART.crate, crate],
    [
      BALL_ART.fries,
      (c): void => {
        stall(c, 'Garlic Fries', '#f0c24c', '#7a2a14');
      },
    ],
    [
      BALL_ART.dogs,
      (c): void => {
        stall(c, 'Hill Dogs', FIRE, CREAM);
      },
    ],
    [
      BALL_ART.fog,
      (c): void => {
        stall(c, 'Hot Chocolate', '#3a4f78', '#f2e6cc');
      },
    ],
    [
      BALL_ART.name,
      (c): void => {
        fill(c, TEAL, 0, 0, 512, 56);
        write(c, 'ORACLE PARK', 256, 30, {
          font: `800 38px ${SANS}`,
          colour: CREAM,
          align: 'center',
          max: 480,
        });
      },
    ],
    [BALL_ART.mark, mark],
    [BALL_ART.view, view],
    [BALL_ART.label, label],
    [BALL_ART.crest, crest],
    ...HOARDINGS.map((uv, i): readonly [Uv, (c: Brush) => void] => [
      uv,
      (c): void => {
        const one = HOARDED[i];
        if (one === undefined) return;
        fill(c, one.back, 0, 0, 336, 84);
        write(c, one.says, 168, 45, {
          font: `800 ${one.font === HAND ? '50' : '38'}px ${one.font}`,
          colour: one.ink,
          align: 'center',
          max: 306,
        });
      },
    ]),
  ];
}

export function* paintBall(picture: Picture): Building<void> {
  for (const [[u0, v0, u1, v1], paint] of paintAll()) {
    const [x, y] = [Math.floor(u0 * PICTURE_PX), Math.floor((1 - v1) * PICTURE_PX)];
    const [w, h] = [Math.ceil(u1 * PICTURE_PX) - x, Math.ceil((1 - v0) * PICTURE_PX) - y];
    picture.draw(x, y, w, h, paint);
    yield;
  }
}
