/**
 * What is leaded, woven and laid in St Mary's: four windows as tall as the roof, one for each
 * side of the sky, the amber wall over the doors, and the marble, brick and wood round them.
 */

import { choose, dice, disc, fill, SERIF, write, type Brush } from '../../places/sheet.js';
import { uvOf, type Picture } from '../picture.js';
import type { Building, Uv } from '../scene.js';

const STRIP = Object.freeze({ w: 96, h: 512 });

export const MARY_ART = Object.freeze({
  amber: uvOf(384, 0, 256, 128),
  crossing: uvOf(384, 128, 256, 64),
  marble: uvOf(640, 0, 128, 128),
  brick: uvOf(768, 0, 128, 128),
  wood: uvOf(896, 0, 128, 128),
  drape: uvOf(640, 128, 128, 128),
  grille: uvOf(768, 128, 128, 128),
  boards: uvOf(896, 128, 128, 128),
  name: uvOf(384, 256, 512, 56),
  mark: uvOf(384, 320, 128, 128),
  view: uvOf(512, 320, 160, 128),
  keys: uvOf(672, 320, 128, 64),
  blue: uvOf(672, 384, 128, 64),
  day: uvOf(0, 512, 1024, 140),
  night: uvOf(0, 652, 1024, 140),
});

/** The window at the end of an arm: 0 over the altar, then 1 east, 2 over the doors, 3 west. */
export const stripUv = (side: number): Uv => uvOf(side * STRIP.w, 0, STRIP.w, STRIP.h);

/** What each window turns to as it goes up: earth, water, sky and fire at their feet, all gold. */
export const STAINS: readonly (readonly string[])[] = Object.freeze([
  ['#2f6b46', '#3f8a4c', '#8fae3f', '#d9b23a', '#f0cf55', '#f7e391'],
  ['#1f4fa8', '#2f86c9', '#3fb0b8', '#a9c77a', '#efcf5a', '#f7e391'],
  ['#4a3fa8', '#6f7fd9', '#9fc3e6', '#d9d0b0', '#f0d468', '#f7e391'],
  ['#8a1f2a', '#c9382a', '#e2662a', '#ef9a35', '#f3c64c', '#f7e391'],
]);

/** The colour of the glass `up` of the way up a window, with a few stray pieces among it. */
export function stainAt(side: number, up: number, roll: () => number): string {
  const row = STAINS[side] ?? [];
  if (roll() < 0.1) return choose(roll, ['#c9382a', '#2f64b8', '#f7f1d5'], '#f7f1d5');
  const at = up * (row.length - 1) + (roll() - 0.5) * 1.5;
  return row[Math.max(0, Math.min(row.length - 1, Math.round(at)))] ?? '#f0cf55';
}

function leaded(
  c: Brush,
  w: number,
  h: number,
  piece: number,
  colour: (x: number, y: number) => string,
  seed: number,
): void {
  fill(c, '#14110f', 0, 0, w, h);
  const roll = dice(seed);
  for (let y = 1; y < h;) {
    const high = piece * (0.6 + roll() * 0.9);
    for (let x = 1; x < w;) {
      const wide = piece * (0.5 + roll() * 1.3);
      fill(c, colour(x / w, y / h), x, y, wide - 1.3, high - 1.3);
      x += wide;
    }
    y += high;
  }
}

function strip(c: Brush, side: number): void {
  const roll = dice(7 + side);
  leaded(c, STRIP.w, STRIP.h, 9, (_, down) => stainAt(side, 1 - down, roll), 31 + side);
  // Every storey of the window is a frame of its own.
  for (let y = 0; y <= STRIP.h; y += 32) fill(c, '#14110f', 0, y - 1.5, STRIP.w, 3);
  fill(c, '#14110f', STRIP.w / 2 - 1, 0, 2, STRIP.h);
}

function amber(c: Brush): void {
  const roll = dice(77);
  leaded(
    c,
    256,
    128,
    6,
    (x, y) => {
      // Light in the middle, embers to the sides.
      const off = Math.hypot((x - 0.5) * 2, (y - 0.45) * 1.1) + (roll() - 0.5) * 0.3;
      if (off < 0.35) return choose(roll, ['#ffe27a', '#ffd04a', '#fff0b0'], '#ffd04a');
      if (off < 0.7) return choose(roll, ['#f9a72b', '#f28c22', '#ffc23a'], '#f28c22');
      return choose(roll, ['#c23a18', '#8f2412', '#dd6a1e'], '#c23a18');
    },
    78,
  );
  for (let x = 0; x <= 256; x += 64) fill(c, '#1b1310', x - 2, 0, 4, 128);
  for (let y = 0; y <= 128; y += 32) fill(c, '#1b1310', 0, y - 1, 256, 2);
}

function marble(c: Brush): void {
  fill(c, '#7a2f35', 0, 0, 128, 128);
  const roll = dice(5);
  for (let i = 0; i < 26; i += 1) {
    disc(c, roll() < 0.5 ? '#8d3b40' : '#6a272d', roll() * 128, roll() * 128, 6 + roll() * 12);
  }
  for (let i = 0; i < 34; i += 1) {
    let [x, y] = [roll() * 128, roll() * 128];
    c.strokeStyle = roll() < 0.4 ? '#e6cfc8' : '#b88481';
    c.lineWidth = 0.5 + roll() * 0.9;
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k < 4; k += 1) {
      [x, y] = [x + (roll() - 0.5) * 34, y + (roll() - 0.5) * 34];
      c.lineTo(x, y);
    }
    c.stroke();
  }
}

/** Dark red bricks on their flat, in pairs that turn. */
function brick(c: Brush): void {
  fill(c, '#4a2620', 0, 0, 128, 128);
  const roll = dice(9);
  const reds = ['#8a4636', '#7d3d30', '#94503d', '#763a2f'];
  for (let row = 0; row < 4; row += 1) {
    for (let column = 0; column < 4; column += 1) {
      const [x, y] = [column * 32, row * 32];
      const isLong = (row + column) % 2 === 0;
      for (const half of [0, 1]) {
        const colour = choose(roll, reds, '#8a4636');
        if (isLong) fill(c, colour, x + 1, y + half * 16 + 1, 30, 14);
        else fill(c, colour, x + half * 16 + 1, y + 1, 14, 30);
      }
    }
  }
}

function wood(c: Brush): void {
  const roll = dice(13);
  for (let i = 0; i < 16; i += 1) {
    fill(
      c,
      choose(roll, ['#7a4a30', '#6e4029', '#845336', '#734530'], '#7a4a30'),
      i * 8,
      0,
      8,
      128,
    );
    fill(c, '#42261a', i * 8, 0, 1.2, 128);
  }
}

function drape(c: Brush): void {
  for (let i = 0; i < 8; i += 1) {
    fill(c, i % 2 === 0 ? '#1f4a40' : '#183b34', i * 16, 0, 16, 128);
  }
  c.lineWidth = 2.5;
  for (const [colour, off] of [
    ['#d9b25a', 0],
    ['#b8432f', 9],
    ['#e6d6ae', 18],
  ] as const) {
    c.strokeStyle = colour;
    for (const x of [32, 96]) {
      c.beginPath();
      c.moveTo(x - 30 + off, 4 + off * 0.2);
      c.lineTo(x, 58 - off);
      c.lineTo(x + 30 - off, 4 + off * 0.2);
      c.closePath();
      c.stroke();
    }
  }
}

/** The bronze screens of the doors: rounded holes with the light of the street in them. */
function grille(c: Brush): void {
  fill(c, '#32271f', 0, 0, 128, 128);
  const roll = dice(21);
  for (let y = 4; y < 124; y += 17) {
    for (let x = 5; x < 120; x += 13) {
      c.save();
      c.translate(x + 5, y + 7);
      c.rotate((roll() - 0.5) * 0.7);
      disc(c, '#dfe9ec', 0, 0, 5.2, 1.35);
      c.restore();
    }
  }
}

/** Concrete with the grain of the planks it was poured between. */
function boards(c: Brush): void {
  const roll = dice(33);
  for (let i = 0; i < 16; i += 1) {
    const grey = Math.round(196 + roll() * 16);
    fill(c, `rgb(${String(grey)},${String(grey - 4)},${String(grey - 12)})`, 0, i * 8, 128, 8);
    fill(c, 'rgba(70,64,56,.28)', 0, i * 8, 128, 0.9);
    fill(c, 'rgba(70,64,56,.22)', roll() * 128, i * 8, 1, 8);
  }
  for (let i = 0; i < 9; i += 1) disc(c, 'rgba(70,64,56,.5)', roll() * 128, roll() * 128, 1.1);
}

/** The hills and houses round it, as they stand in the tall windows. */
function outlook(c: Brush, night: boolean): void {
  const [w, h] = [1024, 140];
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, night ? '#0d1428' : '#a9cde6');
  sky.addColorStop(1, night ? '#2a3350' : '#eaf2ee');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  const roll = dice(55);
  const hill = (x: number): number =>
    88 - Math.sin(x / 163) * 14 - Math.sin(x / 71 + 2) * 6 - Math.sin(x / 512) * 8;
  c.fillStyle = night ? '#18203a' : '#9db3ae';
  c.beginPath();
  c.moveTo(0, h);
  for (let x = 0; x <= w; x += 8) c.lineTo(x, hill(x) - 10);
  c.lineTo(w, h);
  c.fill();
  for (let x = 0; x < w;) {
    const wide = 9 + roll() * 20;
    const isTall = roll() < 0.12;
    const high = isTall ? 38 + roll() * 34 : 10 + roll() * 16;
    const foot = hill(x) + 6 + roll() * 12;
    const day = choose(roll, ['#e6ded0', '#d9cfc4', '#c6d0d4', '#dcc4b4', '#f0ebe0'], '#e6ded0');
    fill(c, night ? '#222b46' : day, x, foot - high, wide, h);
    for (let y = foot - high + 4; y < h; y += 7) {
      for (let k = x + 2.5; k < x + wide - 3; k += 5) {
        const isLit = roll() < 0.35;
        if (night) {
          if (isLit) fill(c, '#ffd890', k, y, 2.4, 3.2);
        } else fill(c, '#8fa3ad', k, y, 2.4, 3.4);
      }
    }
    x += wide;
  }
  for (let i = 0; i < 64; i += 1) {
    const x = roll() * w;
    const r = 9 + roll() * 11;
    disc(
      c,
      night ? '#101a22' : choose(roll, ['#6f8f5c', '#5f7f55', '#86a066'], '#6f8f5c'),
      x,
      h - 4,
      r,
    );
  }
}

/** The roof as anybody draws it: a square that ends in a cross. */
function mark(c: Brush): void {
  fill(c, '#8a3b2f', 0, 0, 128, 128);
  c.fillStyle = '#fbf8f0';
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(64 + side * 4, 20);
    c.quadraticCurveTo(64 + side * 10, 74, 64 + side * 46, 98);
    c.lineTo(64 + side * 4, 98);
    c.fill();
  }
  fill(c, '#fbf8f0', 18, 102, 92, 7);
  fill(c, '#f3c64c', 61.5, 6, 5, 92);
  fill(c, '#f3c64c', 55, 11, 18, 4);
}

/** What shows in the glass of the street door: pews, and light coming down on them. */
function view(c: Brush): void {
  fill(c, '#6d5a4c', 0, 0, 160, 128);
  const glow = c.createLinearGradient(0, 0, 0, 90);
  glow.addColorStop(0, '#f6e3a6');
  glow.addColorStop(1, '#a58a72');
  c.fillStyle = glow;
  c.beginPath();
  c.moveTo(66, 0);
  c.lineTo(94, 0);
  c.lineTo(136, 88);
  c.lineTo(24, 88);
  c.fill();
  fill(c, '#f3c64c', 77, 0, 6, 60);
  fill(c, '#e9e2d4', 58, 72, 44, 10);
  fill(c, '#7d3d30', 0, 86, 160, 42);
  for (let i = 0; i < 4; i += 1) {
    for (const x of [6 - i * 3, 90 + i * 2]) fill(c, '#3d241a', x, 90 + i * 10, 64, 5 + i);
  }
}

function keys(c: Brush): void {
  fill(c, '#5b3826', 0, 0, 128, 64);
  for (const row of [0, 1, 2]) {
    const y = 6 + row * 19;
    fill(c, '#f4efe2', 8, y, 112, 14);
    for (let i = 0; i < 28; i += 1) {
      fill(c, '#8d8678', 8 + i * 4, y, 0.7, 14);
      if (![2, 6].includes(i % 7)) fill(c, '#1c1917', 10.6 + i * 4, y, 2.4, 8.5);
    }
  }
}

function paintAll(): readonly (readonly [Uv, (c: Brush) => void])[] {
  const cool = dice(61);
  return [
    ...[0, 1, 2, 3].map(
      (side) =>
        [
          stripUv(side),
          (c: Brush): void => {
            strip(c, side);
          },
        ] as const,
    ),
    [MARY_ART.amber, amber],
    [
      MARY_ART.crossing,
      (c) => {
        const roll = dice(3);
        leaded(
          c,
          256,
          64,
          9,
          () => choose(roll, ['#f7e391', '#f0cf55', '#fff6cf', '#e2b13a'], '#f0cf55'),
          4,
        );
        for (let x = 0; x <= 256; x += 43) fill(c, '#14110f', x - 2, 0, 4, 64);
      },
    ],
    [MARY_ART.marble, marble],
    [MARY_ART.brick, brick],
    [MARY_ART.wood, wood],
    [MARY_ART.drape, drape],
    [MARY_ART.grille, grille],
    [MARY_ART.boards, boards],
    [
      MARY_ART.name,
      (c) => {
        fill(c, '#8a3b2f', 0, 0, 512, 56);
        write(c, "St Mary's Cathedral", 256, 29, {
          font: `600 34px ${SERIF}`,
          colour: '#fbf8f0',
          align: 'center',
          max: 470,
        });
      },
    ],
    [MARY_ART.mark, mark],
    [MARY_ART.view, view],
    [MARY_ART.keys, keys],
    [
      MARY_ART.blue,
      (c) => {
        leaded(
          c,
          128,
          64,
          12,
          () => choose(cool, ['#2338c9', '#3a55e6', '#1b2a94', '#d94f7a'], '#2338c9'),
          8,
        );
      },
    ],
  ];
}

export function* paintMary(picture: Picture): Building<void> {
  for (const [[u0, v0, u1, v1], paint] of paintAll()) {
    const px = 1024;
    const [x, y] = [Math.floor(u0 * px), Math.floor((1 - v1) * px)];
    picture.draw(x, y, Math.ceil(u1 * px) - x, Math.ceil((1 - v0) * px) - y, paint);
    yield;
  }
  for (const [i, night] of [false, true].entries()) {
    picture.draw(0, 512 + i * 140, 1024, 140, (c) => {
      outlook(c, night);
    });
    yield;
  }
}
