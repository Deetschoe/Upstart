/**
 * Everything that is painted along the northern shore: tiles, stucco, windows, boards and signs.
 * Fort Mason, Aquatic Park, the Marina and Crissy Field share the one picture.
 */

import { choose, dice, disc, fill, HAND, pill, SANS, write, type Brush } from '../places/sheet.js';
import { PICTURE_PX, uvOf, type Picture } from '../sights/picture.js';
import type { Building, Uv } from '../sights/scene.js';

const at = (x: number, y: number, w: number, h: number): Uv => uvOf(x, y, w, h);

export const ART = Object.freeze({
  tiles: at(0, 0, 128, 128),
  stucco: at(128, 0, 128, 128),
  bay: at(256, 0, 64, 192),
  bayLit: at(320, 0, 64, 192),
  roller: at(384, 0, 128, 128),
  shed: at(512, 0, 128, 128),
  shedLit: at(640, 0, 128, 128),
  solar: at(768, 0, 64, 64),
  clerestory: at(832, 0, 128, 32),
  clerestoryLit: at(832, 32, 128, 32),
  tin: at(960, 0, 64, 64),
  sash: at(768, 64, 128, 64),
  sashLit: at(896, 64, 128, 64),
  clap: at(0, 128, 128, 128),
  planks: at(128, 128, 128, 128),
  batten: at(384, 128, 128, 64),
  barn: at(384, 192, 64, 64),
  pane: at(448, 192, 32, 48),
  paneLit: at(480, 192, 32, 48),
  band: at(512, 128, 128, 64),
  bandLit: at(640, 128, 128, 64),
  center: at(512, 192, 384, 48),
  founders: at(512, 240, 256, 48),
  hangar: at(768, 240, 256, 48),
  hydePier: at(512, 288, 256, 48),
  warmingHut: at(768, 288, 256, 48),
  ferry: at(0, 256, 256, 64),
  ferryLit: at(256, 256, 256, 64),
  oriel: at(0, 320, 96, 96),
  orielLit: at(96, 320, 96, 96),
  arch: at(192, 320, 64, 96),
  archLit: at(256, 320, 64, 96),
  garage: at(320, 320, 96, 96),
  door: at(416, 320, 64, 96),
  timber: at(480, 336, 128, 96),
  floor: at(0, 512, 128, 128),
  wall: at(128, 512, 128, 128),
  slide: at(256, 512, 192, 108),
  pegs: at(448, 512, 192, 96),
  shelf: at(640, 512, 192, 96),
  board: at(832, 512, 192, 96),
  view: at(640, 608, 160, 96),
  mark: at(928, 416, 96, 96),
  race: at(448, 608, 192, 96),
  pool: at(896, 608, 128, 128),
  lunch: at(0, 640, 192, 64),
  mosaic: at(192, 640, 64, 64),
  poster: at(256, 624, 72, 96),
  posterTwo: at(328, 624, 72, 96),
  lawn: at(0, 720, 128, 128),
  rubber: at(128, 720, 128, 128),
  cobbles: at(256, 720, 128, 128),
  notice: at(0, 856, 256, 56),
});

export const LETTERS: Readonly<Record<'A' | 'B' | 'C' | 'D' | 'E', Uv>> = Object.freeze({
  A: at(768, 128, 48, 48),
  B: at(816, 128, 48, 48),
  C: at(864, 128, 48, 48),
  D: at(912, 128, 48, 48),
  E: at(960, 128, 48, 48),
});
/** What the trucks sell, from the side they sell it on. */
export const TRUCKS: readonly Uv[] = Object.freeze([
  at(608, 336, 160, 80),
  at(768, 336, 160, 80),
  at(608, 416, 160, 80),
  at(768, 416, 160, 80),
]);
/** What is on the screens of people who build: a part, some code, a circuit, a graph. */
export const SCREENS: readonly Uv[] = Object.freeze([
  at(512, 704, 96, 64),
  at(608, 704, 96, 64),
  at(704, 704, 96, 64),
  at(800, 704, 96, 64),
]);

const pane = (x: number, y: number, w: number, h: number): Uv => [
  x / PICTURE_PX,
  1 - (y + h) / PICTURE_PX,
  (x + w) / PICTURE_PX,
  1 - y / PICTURE_PX,
];
/**
 * Where there is glass in the walls with a light on. Only this shines at night: a wall that shone
 * along with its windows would be a white slab.
 */
export const LIT_PANES: readonly Uv[] = Object.freeze([
  pane(342, 16, 20, 32),
  pane(337, 148, 30, 12),
  pane(654, 26, 44, 16),
  pane(714, 26, 44, 16),
  pane(720, 72, 32, 30),
  pane(643, 146, 122, 32),
  pane(259, 263, 250, 17),
  pane(102, 336, 24, 58),
  pane(132, 336, 24, 58),
  pane(162, 336, 24, 58),
  pane(268, 334, 40, 68),
  pane(483, 195, 26, 42),
]);

type Hues = readonly [string, string, string];

const MAROON = '#7b2b26';
const CREAM = '#efe6d0';
const GLASS = '#39474c';
const LIT = '#ffd896';

/** Repeats of a wall have to meet, so its stains never touch an edge. */
function stain(c: Brush, seed: number, w: number, h: number, count: number, dark: string): void {
  const roll = dice(seed);
  for (let i = 0; i < count; i += 1) {
    const [bw, bh] = [6 + roll() * w * 0.2, 3 + roll() * h * 0.1];
    fill(c, dark, 2 + roll() * (w - bw - 4), 2 + roll() * (h - bh - 4), bw, bh);
  }
}

/** A sash window: a frame, glass, and bars across it. */
function bars(
  c: Brush,
  [x, y, w, h]: readonly [number, number, number, number],
  [across, up]: readonly [number, number],
  frame: string,
  glass: string,
): void {
  fill(c, 'rgba(40,20,10,0.3)', x - 1, y - 1, w + 3, h + 4);
  fill(c, frame, x, y, w, h);
  const thick = Math.max(1, Math.min(w, h) * 0.05);
  const [pw, ph] = [(w - thick) / across, (h - thick) / up];
  for (let i = 0; i < across; i += 1)
    for (let j = 0; j < up; j += 1)
      fill(c, glass, x + thick + i * pw, y + thick + j * ph, pw - thick, ph - thick);
  fill(c, 'rgba(255,255,255,0.14)', x + w * 0.12, y + h * 0.1, w * 0.18, h * 0.5);
}

function drawTiles(c: Brush): void {
  const roll = dice(31);
  for (let i = 0; i < 8; i += 1)
    for (let j = 0; j < 8; j += 1) {
      const tone = roll() * 26;
      const [x, y] = [i * 16, j * 16];
      fill(c, `rgb(${String(Math.round(196 + tone))},${String(Math.round(92 + tone))},62)`, x, y, 16, 16); // prettier-ignore
      fill(c, 'rgba(255,206,160,0.42)', x + 5, y, 4, 16);
      fill(c, 'rgba(84,26,14,0.5)', x, y, 3, 16);
      fill(c, 'rgba(84,26,14,0.32)', x, y + 13, 16, 3);
    }
}

/** Three storeys of a port house: a door of the dock or a window below, sashes above. */
function drawBay(c: Brush, isLit: boolean): void {
  fill(c, CREAM, 0, 0, 64, 192);
  fill(c, 'rgba(120,96,64,0.22)', 0, 126, 64, 2);
  fill(c, '#fbf5e6', 0, 123, 64, 3);
  bars(c, [22, 16, 20, 32], [3, 4], MAROON, isLit ? LIT : GLASS);
  bars(c, [22, 76, 20, 34], [3, 4], MAROON, GLASS);
  fill(c, '#fbf5e6', 19, 49, 26, 3);
  fill(c, '#fbf5e6', 19, 111, 26, 3);
  fill(c, 'rgba(40,20,10,0.35)', 13, 142, 38, 50);
  fill(c, MAROON, 14, 144, 36, 48);
  for (let x = 18; x < 50; x += 6) fill(c, 'rgba(30,8,6,0.3)', x, 144, 1.5, 48);
  bars(c, [17, 148, 30, 12], [4, 2], '#5f1f1b', isLit ? LIT : GLASS);
}

function drawShed(c: Brush, isLit: boolean): void {
  fill(c, '#ece4cd', 0, 0, 128, 128);
  fill(c, 'rgba(110,90,60,0.25)', 0, 0, 4, 128);
  fill(c, '#fbf5e6', 4, 0, 2, 128);
  bars(c, [14, 26, 44, 16], [6, 2], '#8d8874', isLit ? LIT : '#6d7472');
  bars(c, [74, 26, 44, 16], [6, 2], '#8d8874', isLit ? LIT : '#6d7472');
  fill(c, 'rgba(40,20,10,0.35)', 14, 62, 44, 66);
  fill(c, '#8f332b', 16, 64, 40, 64);
  for (let y = 70; y < 128; y += 7) fill(c, 'rgba(40,8,6,0.22)', 16, y, 40, 1.5);
  bars(c, [80, 72, 32, 30], [4, 4], MAROON, isLit ? LIT : GLASS);
}

function drawBands(p: Picture): void {
  for (const [x, lit] of [
    [832, false],
    [832, true],
  ] as const)
    // prettier-ignore
    p.draw(x, lit ? 32 : 0, 128, 32, (c) => {
      fill(c, '#7d8a86', 0, 0, 128, 32);
      for (let i = 0; i < 12; i += 1)
        fill(c, lit ? LIT : '#a9b8b4', i * 10.67 + 1, 4, 8.5, 24);
      fill(c, '#5f6b67', 0, 15, 128, 1.5);
    });
  for (const lit of [false, true])
    p.draw(lit ? 896 : 768, 64, 128, 64, (c) => {
      fill(c, '#e9e4d4', 0, 0, 128, 64);
      bars(c, [5, 4, 118, 56], [10, 5], '#49524b', lit ? LIT : '#4f6660');
      for (let i = 0; i < 9; i += 1)
        fill(c, 'rgba(210,232,226,0.2)', 8 + ((i * 41) % 100), 8 + ((i * 23) % 40), 9, 8);
    });
  for (const lit of [false, true])
    p.draw(lit ? 640 : 512, 128, 128, 64, (c) => {
      fill(c, '#f6f4ec', 0, 0, 128, 64);
      fill(c, '#35576a', 0, 10, 128, 3);
      fill(c, '#35576a', 0, 56, 128, 2);
      for (let i = 0; i < 4; i += 1)
        bars(c, [i * 32 + 3, 18, 26, 32], [2, 3], '#dfe3df', lit ? LIT : '#527084');
    });
  for (const lit of [false, true])
    p.draw(lit ? 256 : 0, 256, 256, 64, (c) => {
      // Two decks: the long windows of the cabin over the open side where the cars drove in.
      fill(c, '#f7f4ea', 0, 0, 256, 64);
      for (let i = 0; i < 16; i += 1) {
        pill(c, lit ? LIT : '#54707c', i * 16 + 3, 7, 10, 17, 3);
        fill(c, '#d9d5c6', i * 16 + 7.4, 7, 1.2, 17);
      }
      fill(c, '#c9c4b2', 0, 29, 256, 3);
      for (let i = 0; i < 8; i += 1)
        pill(c, lit ? '#7c5c34' : '#39423f', i * 32 + 4, 38, 24, 26, 6);
    });
}

/** Letters standing on a wall or on a board, as wide as they will go. */
function board(c: Brush, words: string, w: number, h: number, back: string, ink: string): void {
  fill(c, back, 0, 0, w, h);
  write(c, words, w / 2, h * 0.54, {
    font: `700 ${String(Math.round(h * 0.66))}px ${SANS}`,
    colour: ink,
    align: 'center',
    max: w - 16,
  });
}

/** Side, stripe and awning. */
const TRUCK_HUES: readonly [Hues, ...Hues[]] = [
  ['#e4574a', '#fff1d8', '#ffd05c'],
  ['#2f8f86', '#fff5de', '#f2f0e6'],
  ['#f0b53a', '#5b2b1c', '#d94f3a'],
  ['#4a5fa8', '#ffe9ee', '#f7a7b8'],
];

function drawTruck(c: Brush, i: number): void {
  const [back, stripe, awning] = TRUCK_HUES[i] ?? TRUCK_HUES[0];
  fill(c, back, 0, 0, 160, 80);
  fill(c, stripe, 0, 62, 160, 5);
  fill(c, '#231d1a', 26, 14, 92, 34);
  fill(c, '#ffdf9e', 28, 16, 88, 30);
  for (const x of [40, 62, 96]) {
    disc(c, '#4a352a', x, 34, 6);
    fill(c, '#f4f1ea', x - 7, 38, 14, 10);
  }
  for (let x = 24; x < 120; x += 8) fill(c, x % 16 === 0 ? awning : '#ffffff', x, 8, 8, 9);
  fill(c, '#d7d2c4', 24, 47, 96, 4);
  // What there is to eat, as big as a sign should be.
  const [x, y] = [139, 32];
  disc(c, stripe, x, y, 17);
  if (i === 0) {
    c.fillStyle = '#f2b843';
    c.beginPath();
    c.arc(x, y + 5, 12, Math.PI, 0);
    c.fill();
    for (const dx of [-8, -2, 4, 9])
      disc(c, dx % 4 === 0 ? '#4f8a3a' : '#d64a35', x + dx, y - 6, 3);
  } else if (i === 1) {
    disc(c, '#f7f3ea', x, y + 2, 11, 0.8);
    disc(c, '#e77a4f', x, y, 8, 0.6);
    fill(c, '#6b4a2f', x + 4, y - 16, 2, 14);
    fill(c, '#6b4a2f', x + 8, y - 15, 2, 14);
  } else if (i === 2) {
    pill(c, '#c98242', x - 11, y - 9, 22, 8, 4);
    fill(c, '#5aa04a', x - 12, y - 1, 24, 3);
    fill(c, '#6b2f1c', x - 11, y + 2, 22, 4);
    pill(c, '#c98242', x - 11, y + 6, 22, 5, 2);
  } else {
    c.fillStyle = '#d8a05c';
    c.beginPath();
    c.moveTo(x - 7, y);
    c.lineTo(x + 7, y);
    c.lineTo(x, y + 14);
    c.fill();
    disc(c, '#f7a7b8', x, y - 4, 8);
    disc(c, '#fff6e6', x, y - 9, 5);
  }
}

function drawFront(p: Picture): void {
  for (const lit of [false, true]) {
    p.draw(lit ? 96 : 0, 320, 96, 96, (c) => {
      fill(c, '#ffffff', 0, 0, 96, 96);
      for (const x of [6, 36, 66])
        bars(c, [x, 16, 24, 58], [2, 4], '#f4f1e8', lit ? LIT : '#53697a');
      fill(c, 'rgba(90,70,50,0.25)', 0, 78, 96, 3);
      fill(c, 'rgba(90,70,50,0.18)', 0, 8, 96, 2);
    });
    p.draw(lit ? 256 : 192, 320, 64, 96, (c) => {
      fill(c, '#ffffff', 0, 0, 64, 96);
      disc(c, 'rgba(90,70,50,0.3)', 32, 34, 23);
      disc(c, lit ? LIT : '#53697a', 32, 34, 20);
      bars(c, [12, 34, 40, 48], [3, 3], '#f4f1e8', lit ? LIT : '#53697a');
      fill(c, '#f4f1e8', 31, 14, 2, 22);
      fill(c, 'rgba(90,70,50,0.3)', 8, 83, 48, 4);
    });
  }
  p.draw(320, 320, 96, 96, (c) => {
    fill(c, '#ffffff', 0, 0, 96, 96);
    fill(c, 'rgba(60,40,30,0.4)', 8, 14, 80, 82);
    fill(c, '#d9cfbd', 11, 17, 74, 79);
    for (let i = 0; i < 4; i += 1)
      for (let j = 0; j < 4; j += 1) {
        fill(c, 'rgba(70,50,30,0.3)', 14 + i * 18, 21 + j * 19, 14, 14);
        fill(c, j === 0 ? '#5d6f78' : '#cbbfa9', 15 + i * 18, 22 + j * 19, 13, 13);
      }
  });
  p.draw(416, 320, 64, 96, (c) => {
    fill(c, '#ffffff', 0, 0, 64, 96);
    pill(c, 'rgba(60,40,30,0.45)', 12, 8, 40, 100, 18);
    pill(c, '#6b3c28', 15, 12, 34, 100, 15);
    pill(c, '#c9b98c', 23, 24, 18, 22, 8);
    disc(c, '#e0b256', 43, 62, 2);
  });
  p.draw(480, 336, 128, 96, (c) => {
    fill(c, '#efe5cf', 0, 0, 128, 96);
    c.strokeStyle = '#5a3a28';
    c.lineWidth = 5;
    for (const x of [2, 43, 85, 126]) c.strokeRect(x - 2, -4, 0.1, 104);
    for (const [x0, y0, x1, y1] of [
      [2, 94, 43, 4],
      [85, 4, 126, 94],
      [0, 2, 128, 2],
      [0, 93, 128, 93],
    ] as const) {
      // prettier-ignore
      c.beginPath();
      c.moveTo(x0, y0);
      c.lineTo(x1, y1);
      c.stroke();
    }
    bars(c, [50, 24, 28, 46], [3, 4], '#5a3a28', '#53697a');
  });
}

/** A mast of light, a wrench and a wave: a mark of the game's own, of nobody's. */
function drawMark(c: Brush): void {
  fill(c, '#f4efe2', 0, 0, 96, 96);
  disc(c, '#1e2a2c', 48, 48, 40);
  c.strokeStyle = '#ffb84d';
  c.lineWidth = 7;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(34, 66);
  c.lineTo(58, 36);
  c.stroke();
  disc(c, '#ffb84d', 60, 33, 11);
  c.beginPath();
  c.fillStyle = '#1e2a2c';
  c.moveTo(60, 33);
  c.lineTo(76, 14);
  c.lineTo(80, 32);
  c.fill();
}

function drawHall(p: Picture): void {
  p.draw(0, 512, 128, 128, (c) => {
    fill(c, '#a9a59b', 0, 0, 128, 128);
    stain(c, 5, 128, 128, 16, 'rgba(70,66,60,0.09)');
    stain(c, 8, 128, 128, 12, 'rgba(255,250,236,0.1)');
    fill(c, 'rgba(60,56,50,0.35)', 0, 0, 128, 1.5);
    fill(c, 'rgba(60,56,50,0.35)', 0, 0, 1.5, 128);
  });
  p.draw(128, 512, 128, 128, (c) => {
    fill(c, '#f2ecdf', 0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) {
      fill(c, 'rgba(120,96,64,0.13)', 0, y, 128, 1);
      for (let x = (y % 16) * 1; x < 128; x += 16) fill(c, 'rgba(120,96,64,0.1)', x, y, 1, 8);
    }
  });
  p.draw(256, 512, 192, 108, (c) => {
    fill(c, '#17222b', 0, 0, 192, 108);
    write(c, 'DEMO DAY', 16, 26, { font: `700 22px ${SANS}`, colour: '#ffffff' });
    c.strokeStyle = '#ffb84d';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(16, 92);
    c.bezierCurveTo(80, 92, 112, 78, 172, 26);
    c.stroke();
    [64, 92, 120, 148].forEach((x, i) => fill(c, '#3f7f8c', x - 34, 90 - i * 11, 18, 6 + i * 11));
    disc(c, '#ffb84d', 172, 26, 6);
  });
  p.draw(448, 512, 192, 96, (c) => {
    fill(c, '#c9a679', 0, 0, 192, 96);
    for (let x = 6; x < 192; x += 10)
      for (let y = 6; y < 96; y += 10) disc(c, 'rgba(70,44,20,0.4)', x, y, 1.1);
    const roll = dice(17);
    for (let i = 0; i < 11; i += 1) {
      const [x, y] = [12 + i * 16.4, 10 + roll() * 8];
      const long = 26 + roll() * 28;
      const grip = choose(roll, ['#d8462f', '#2c5f8a', '#efb23c', '#25292c'], '#25292c');
      fill(c, '#8d9599', x, y, 4, long);
      pill(c, grip, x - 2, y + long, 8, 22, 3);
      if (i % 3 === 0) fill(c, '#6c7478', x - 5, y, 14, 7);
      if (i % 4 === 1) disc(c, '#8d9599', x + 2, y + 3, 7);
    }
  });
  p.draw(640, 512, 192, 96, (c) => {
    fill(c, '#3c4246', 0, 0, 192, 96);
    const roll = dice(23);
    for (let j = 0; j < 3; j += 1) {
      fill(c, '#aeb4b6', 0, 28 + j * 32, 192, 4);
      for (let x = 3; x < 184;) {
        const w = 12 + roll() * 18;
        const h = 12 + roll() * 14;
        const hue = choose(roll, ['#e2633f', '#3d86a8', '#f2c14b', '#e8e4d8', '#5d9a68', '#c9925e'], '#e8e4d8'); // prettier-ignore
        fill(c, hue, x, 28 + j * 32 - h, w, h);
        fill(c, 'rgba(255,255,255,0.6)', x + 2, 28 + j * 32 - h * 0.6, w * 0.5, 4);
        x += w + 2;
      }
    }
  });
  p.draw(832, 512, 192, 96, (c) => {
    fill(c, '#d5d8d6', 0, 0, 192, 96);
    fill(c, '#fbfcfa', 4, 4, 184, 88);
    c.lineWidth = 2;
    c.strokeStyle = '#2c5f8a';
    c.strokeRect(18, 20, 36, 24);
    c.strokeRect(82, 20, 36, 24);
    c.strokeRect(82, 60, 36, 22);
    c.beginPath();
    c.moveTo(54, 32);
    c.lineTo(80, 32);
    c.moveTo(100, 44);
    c.lineTo(100, 60);
    c.stroke();
    c.strokeStyle = '#d8462f';
    c.beginPath();
    c.arc(152, 48, 20, 0.4, 5.4);
    c.stroke();
    for (let i = 0; i < 4; i += 1) fill(c, '#3f8f5a', 18, 56 + i * 8, 30 + ((i * 17) % 22), 2);
  });
  p.draw(640, 608, 160, 96, (c) => {
    // Through the glass of the door: lamps in rows and long tables.
    fill(c, '#5c4a38', 0, 0, 160, 96);
    fill(c, '#8a7355', 0, 56, 160, 40);
    for (let i = 0; i < 5; i += 1) disc(c, '#ffe2a6', 16 + i * 32, 18 + Math.abs(2 - i) * 3, 6);
    for (const [x, y, w] of [
      [8, 62, 60],
      [90, 62, 62],
      [24, 78, 112],
    ] as const) {
      // prettier-ignore
      fill(c, '#d9b98a', x, y, w, 5);
      for (let k = x + 8; k < x + w - 6; k += 18) {
        fill(c, '#9fe0ea', k, y - 9, 10, 7);
        disc(c, '#3a2c22', k + 5, y - 16, 4);
      }
    }
  });
  p.draw(448, 608, 192, 96, (c) => {
    fill(c, '#8fc7e6', 0, 0, 192, 44);
    fill(c, '#5f8f58', 0, 40, 192, 56);
    c.fillStyle = '#4a4e55';
    c.beginPath();
    c.moveTo(88, 40);
    c.lineTo(104, 40);
    c.lineTo(176, 96);
    c.lineTo(16, 96);
    c.fill();
    for (let i = 0; i < 5; i += 1)
      fill(c, '#f3efe2', 95 - i * 0.6, 44 + i * i * 2.4, 2 + i, 3 + i * 2);
    for (const s of [-1, 1])
      for (let i = 0; i < 5; i += 1)
        fill(c, i % 2 === 0 ? '#d8462f' : '#ffffff', 96 + s * (12 + i * 17) - 4, 42 + i * 11, 9 + i * 2, 5 + i); // prettier-ignore
    pill(c, '#1d2226', 40, 82, 112, 30, 10);
  });
  p.draw(896, 608, 128, 128, (c) => {
    fill(c, '#3aa0bd', 0, 0, 128, 128);
    const roll = dice(41);
    c.strokeStyle = 'rgba(214,246,252,0.4)';
    c.lineWidth = 2.5;
    for (let i = 0; i < 22; i += 1) {
      const [x, y] = [10 + roll() * 96, 10 + roll() * 104];
      c.beginPath();
      c.arc(x, y, 6 + roll() * 8, roll() * 6, roll() * 6 + 2);
      c.stroke();
    }
  });
  p.draw(0, 640, 192, 64, (c) => {
    fill(c, '#23302f', 0, 0, 192, 64);
    write(c, 'lunch', 16, 32, { font: `34px ${HAND}`, colour: '#ffe2a6' });
    disc(c, '#f4efe2', 150, 32, 22);
    disc(c, '#e77a4f', 150, 32, 15);
    disc(c, '#5aa04a', 144, 28, 6);
    disc(c, '#f2c14b', 156, 36, 6);
  });
  p.draw(192, 640, 64, 64, (c) => {
    const roll = dice(3);
    for (let x = 0; x < 64; x += 5)
      for (let y = 0; y < 64; y += 5)
        fill(c, choose(roll, ['#b83a2c', '#d8a03a', '#2c6a7c', '#e8dcc0', '#7a2f4a'], '#d8a03a'), x, y, 4.4, 4.4); // prettier-ignore
  });
  p.draw(256, 624, 72, 96, (c) => {
    fill(c, '#f2a33a', 0, 0, 72, 96);
    disc(c, '#fff1cf', 36, 40, 22);
    fill(c, '#23302f', 14, 58, 44, 5);
    fill(c, '#23302f', 34, 22, 4, 38);
    write(c, 'BUILD', 36, 82, { font: `700 18px ${SANS}`, colour: '#23302f', align: 'center' });
  });
  p.draw(328, 624, 72, 96, (c) => {
    fill(c, '#205a68', 0, 0, 72, 96);
    for (let i = 0; i < 5; i += 1) disc(c, `rgba(170,226,232,${String(0.7 - i * 0.12)})`, 36, 30 + i * 4, 26 - i * 5, 0.5); // prettier-ignore
    pill(c, '#ffb84d', 20, 44, 32, 13, 6);
    write(c, 'DIVE', 36, 82, { font: `700 18px ${SANS}`, colour: '#f4efe2', align: 'center' });
  });
}

function drawScreens(p: Picture): void {
  p.draw(512, 704, 96, 64, (c) => {
    fill(c, '#26343d', 0, 0, 96, 64);
    c.strokeStyle = '#8fd4e6';
    c.lineWidth = 2;
    c.strokeRect(28, 22, 28, 24);
    c.strokeRect(38, 13, 28, 24);
    for (const [x, y] of [
      [28, 22],
      [56, 22],
      [28, 46],
      [56, 46],
    ] as const) {
      // prettier-ignore
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 10, y - 9);
      c.stroke();
    }
    fill(c, '#ffb84d', 74, 8, 16, 4);
  });
  p.draw(608, 704, 96, 64, (c) => {
    fill(c, '#1b1f27', 0, 0, 96, 64);
    const roll = dice(9);
    for (let y = 6; y < 60; y += 6) {
      let x = 6 + Math.floor(roll() * 3) * 7;
      for (let i = 0; i < 3 && x < 80; i += 1) {
        const w = 8 + roll() * 18;
        fill(
          c,
          choose(roll, ['#e88c6a', '#8fd4a6', '#9fb8f0', '#e6e2d4'], '#e6e2d4'),
          x,
          y,
          w,
          2.6,
        );
        x += w + 4;
      }
    }
  });
  p.draw(704, 704, 96, 64, (c) => {
    fill(c, '#17372a', 0, 0, 96, 64);
    c.strokeStyle = '#6fce8f';
    c.lineWidth = 1.6;
    for (let i = 0; i < 6; i += 1) {
      c.beginPath();
      c.moveTo(6, 8 + i * 9);
      c.lineTo(26 + i * 5, 8 + i * 9);
      c.lineTo(38 + i * 5, 26 + i * 3);
      c.lineTo(90, 26 + i * 3);
      c.stroke();
      disc(c, '#e6c25a', 6, 8 + i * 9, 3);
    }
    fill(c, '#10150f', 42, 20, 22, 28);
  });
  p.draw(800, 704, 96, 64, (c) => {
    fill(c, '#f3efe4', 0, 0, 96, 64);
    [14, 22, 19, 34, 42].forEach((h, i) => fill(c, i === 4 ? '#e2633f' : '#3d86a8', 12 + i * 16, 56 - h, 11, h)); // prettier-ignore
    fill(c, '#23302f', 8, 56, 80, 2);
  });
}

export function* paintNorth(p: Picture): Building<void> {
  p.draw(0, 0, 128, 128, drawTiles);
  p.draw(128, 0, 128, 128, (c) => {
    fill(c, CREAM, 0, 0, 128, 128);
    stain(c, 12, 128, 128, 14, 'rgba(140,110,70,0.07)');
  });
  p.draw(256, 0, 64, 192, (c) => { drawBay(c, false); }); // prettier-ignore
  p.draw(320, 0, 64, 192, (c) => { drawBay(c, true); }); // prettier-ignore
  p.draw(384, 0, 128, 128, (c) => {
    fill(c, '#8f332b', 0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) {
      fill(c, 'rgba(40,8,6,0.35)', 0, y, 128, 2);
      fill(c, 'rgba(255,200,170,0.12)', 0, y + 3, 128, 2);
    }
    bars(c, [22, 38, 84, 18], [6, 1], '#6b221d', GLASS);
    fill(c, '#d8d2c0', 58, 112, 12, 4);
  });
  yield;
  p.draw(512, 0, 128, 128, (c) => { drawShed(c, false); }); // prettier-ignore
  p.draw(640, 0, 128, 128, (c) => { drawShed(c, true); }); // prettier-ignore
  p.draw(768, 0, 64, 64, (c) => {
    fill(c, '#b8c4cc', 0, 0, 64, 64);
    for (let i = 0; i < 4; i += 1)
      for (let j = 0; j < 2; j += 1) {
        fill(c, '#27456e', i * 16 + 1, j * 32 + 1, 14, 30);
        fill(c, 'rgba(160,200,240,0.3)', i * 16 + 7, j * 32 + 1, 1, 30);
        for (let k = 6; k < 30; k += 6)
          fill(c, 'rgba(160,200,240,0.22)', i * 16 + 1, j * 32 + k, 14, 1);
      }
  });
  p.draw(960, 0, 64, 64, (c) => {
    fill(c, '#ffffff', 0, 0, 64, 64);
    for (let x = 0; x < 64; x += 8) {
      fill(c, 'rgba(40,30,30,0.26)', x, 0, 3, 64);
      fill(c, 'rgba(40,30,30,0.08)', x + 3, 0, 2, 64);
    }
  });
  drawBands(p);
  yield;
  p.draw(0, 128, 128, 128, (c) => {
    fill(c, '#ffffff', 0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) {
      fill(c, 'rgba(60,60,70,0.3)', 0, y, 128, 1.6);
      fill(c, 'rgba(60,60,70,0.08)', 0, y + 1.6, 128, 2);
    }
  });
  p.draw(128, 128, 128, 128, (c) => {
    const roll = dice(14);
    for (let i = 0; i < 8; i += 1) {
      const tone = 128 + Math.round(roll() * 30);
      fill(c, `rgb(${String(tone)},${String(tone - 14)},${String(tone - 32)})`, 0, i * 16, 128, 16);
      fill(c, 'rgba(40,30,20,0.55)', 0, i * 16, 128, 1.8);
      fill(c, 'rgba(40,30,20,0.5)', 14 + roll() * 96, i * 16, 1.6, 16);
      for (let g = 0; g < 4; g += 1) fill(c, 'rgba(60,40,20,0.12)', 4 + roll() * 60, i * 16 + 3 + g * 3, 50, 1); // prettier-ignore
    }
  });
  p.draw(384, 128, 128, 64, (c) => {
    fill(c, '#ffffff', 0, 0, 128, 64);
    for (let x = 0; x < 128; x += 8) {
      fill(c, 'rgba(70,60,50,0.24)', x, 0, 2, 64);
      fill(c, 'rgba(70,60,50,0.07)', x + 2, 0, 3, 64);
    }
  });
  p.draw(384, 192, 64, 64, (c) => {
    fill(c, '#e9dfc2', 0, 0, 64, 64);
    c.strokeStyle = '#a4977a';
    c.lineWidth = 2;
    for (const x of [2, 33]) {
      c.strokeRect(x, 2, 29, 60);
      c.strokeRect(x, 26, 29, 36);
      c.beginPath();
      c.moveTo(x, 62);
      c.lineTo(x + 29, 26);
      c.moveTo(x, 26);
      c.lineTo(x + 29, 62);
      c.stroke();
    }
  });
  for (const lit of [false, true])
    p.draw(lit ? 480 : 448, 192, 32, 48, (c) => {
      fill(c, '#ffffff', 0, 0, 32, 48);
      bars(c, [3, 3, 26, 42], [3, 4], '#ffffff', lit ? LIT : '#4c5f68');
    });
  p.draw(512, 192, 384, 48, (c) => { board(c, 'FORT MASON CENTER', 384, 48, CREAM, MAROON); }); // prettier-ignore
  p.draw(512, 240, 256, 48, (c) => { board(c, 'FOUNDERS, INC.', 256, 48, '#1e2a2c', '#fff3dc'); }); // prettier-ignore
  p.draw(768, 240, 256, 48, (c) => { board(c, 'THE HANGAR', 256, 48, '#ece8dc', '#2c3338'); }); // prettier-ignore
  p.draw(512, 288, 256, 48, (c) => { board(c, 'HYDE ST. PIER', 256, 48, '#fbf8ec', '#1d1b19'); }); // prettier-ignore
  p.draw(768, 288, 256, 48, (c) => { board(c, 'WARMING HUT', 256, 48, '#f7f3e6', '#2f4b42'); }); // prettier-ignore
  (['A', 'B', 'C', 'D', 'E'] as const).forEach((letter, i) => {
    p.draw(768 + i * 48, 128, 48, 48, (c) => {
      fill(c, CREAM, 0, 0, 48, 48);
      write(c, letter, 24, 26, { font: `700 42px ${SANS}`, colour: MAROON, align: 'center' });
    });
  });
  yield;
  drawFront(p);
  yield;
  for (let i = 0; i < 4; i += 1)
    p.draw(608 + (i % 2) * 160, 336 + Math.floor(i / 2) * 80, 160, 80, (c) => {
      drawTruck(c, i);
    });
  p.draw(928, 416, 96, 96, drawMark);
  yield;
  drawHall(p);
  yield;
  drawScreens(p);
  p.draw(0, 720, 128, 128, (c) => {
    fill(c, '#5f8a3a', 0, 0, 128, 128);
    stain(c, 6, 128, 128, 40, 'rgba(120,160,70,0.16)');
    stain(c, 7, 128, 128, 40, 'rgba(40,70,20,0.12)');
  });
  p.draw(0, 856, 256, 56, (c) => {
    fill(c, '#f7f1e2', 0, 0, 256, 56);
    ['The company is real. This place, its people', 'and their work are invented.'].forEach(
      (line, i) => {
        write(c, line, 128, 18 + i * 20, { font: `600 12.5px ${SANS}`, colour: '#3a3430', align: 'center' }); // prettier-ignore
      },
    );
  });
  p.draw(128, 720, 128, 128, (c) => {
    fill(c, '#2a2e31', 0, 0, 128, 128);
    const roll = dice(28);
    for (let i = 0; i < 160; i += 1)
      fill(c, choose(roll, ['#4a5054', '#3d7f9a', '#5c6266'], '#4a5054'), roll() * 126, roll() * 126, 2, 2); // prettier-ignore
  });
  p.draw(256, 720, 128, 128, (c) => {
    fill(c, '#6d675e', 0, 0, 128, 128);
    const roll = dice(33);
    for (let j = 0; j < 12; j += 1)
      for (let i = -1; i < 8; i += 1) {
        const tone = 128 + Math.round(roll() * 34);
        pill(c, `rgb(${String(tone)},${String(tone - 6)},${String(tone - 16)})`, i * 16 + (j % 2) * 8 + 1, j * 10.67 + 1, 14, 8.6, 3); // prettier-ignore
      }
  });
}
