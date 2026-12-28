/** Everything that is painted, laid in stone or lettered in the market hall of the ferry building. */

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
} from '../../places/sheet.js';
import { uvOf, type Picture } from '../picture.js';
import type { Building, Uv } from '../scene.js';

export const SHOP_KINDS = Object.freeze([
  'bread',
  'cheese',
  'oysters',
  'coffee',
  'mushrooms',
  'flowers',
  'books',
  'honey',
] as const);
export type ShopKind = (typeof SHOP_KINDS)[number];

interface Trade {
  readonly name: string;
  /** Of the sign, and of the letters on it. */
  readonly board: string;
  readonly ink: string;
  readonly script?: boolean;
  /** The counter and the awning. */
  readonly hex: number;
}

export const TRADES: Readonly<Record<ShopKind, Trade>> = Object.freeze({
  bread: { name: 'ACRE LOAF', board: '#f3e3c2', ink: '#7a3f1d', hex: 0xb06a35 },
  cheese: {
    name: 'Fogline Creamery',
    board: '#24523f',
    ink: '#f6e7b4',
    script: true,
    hex: 0x2f6a52,
  },
  oysters: { name: 'TIDEWATER OYSTERS', board: '#173a55', ink: '#eef4f4', hex: 0x2d5f82 },
  coffee: {
    name: 'Slow Tide Coffee',
    board: '#33211a',
    ink: '#f2d6a2',
    script: true,
    hex: 0x5a3a2a,
  },
  mushrooms: { name: 'CAP & STEM', board: '#efe7d8', ink: '#4c3a2c', hex: 0x8a7459 },
  flowers: { name: 'Bloom Street', board: '#7d2f4c', ink: '#ffe9ee', script: true, hex: 0xa8486a },
  books: { name: 'HARBOR LIGHT BOOKS', board: '#20303f', ink: '#ffd37a', hex: 0x2c4256 },
  honey: { name: 'Marin Honey', board: '#d99a2b', ink: '#3d2408', script: true, hex: 0xc98a26 },
});

const at = (index: number, x: number, y: number, w: number, h: number, row: number): Uv =>
  uvOf(x + (index % row) * w, y + Math.floor(index / row) * h, w, h);
const signAt = (i: number): readonly [number, number] => [
  512 + (i % 2) * 256,
  256 + Math.floor(i / 2) * 44,
];
const shelfAt = (i: number): readonly [number, number] => [
  (i % 4) * 256,
  448 + Math.floor(i / 4) * 128,
];

export const FERRY_ART = Object.freeze({
  seal: uvOf(0, 0, 384, 384),
  lattice: uvOf(384, 0, 192, 192),
  terrazzo: uvOf(576, 0, 128, 128),
  border: uvOf(704, 0, 128, 128),
  mark: uvOf(832, 0, 128, 128),
  view: uvOf(576, 128, 160, 128),
  ceiling: uvOf(736, 128, 128, 128),
  name: uvOf(0, 388, 512, 56),
});
export const signUv = (kind: ShopKind): Uv => {
  const [x, y] = signAt(SHOP_KINDS.indexOf(kind));
  return uvOf(x, y, 256, 44);
};
export const shelfUv = (kind: ShopKind): Uv => {
  const [x, y] = shelfAt(SHOP_KINDS.indexOf(kind));
  return uvOf(x, y, 256, 128);
};
export const boardUv = (index: number): Uv => at(index, 0, 704, 96, 128, 10);

/** The seal in the floor: a ferry under the sun, in little stones, with waves round it. */
function seal(c: Brush): void {
  const size = 384;
  // Its corners are the floor it lies in.
  for (let i = 0; i < 9; i += 1) {
    c.save();
    c.translate((i % 3) * 128, Math.floor(i / 3) * 128);
    stones(c);
    c.restore();
  }
  c.translate(size / 2, size / 2);
  const bands = [
    ['#2f4a55', 186],
    ['#e9dfc6', 180],
    ['#8a3b2a', 172],
    ['#e9dfc6', 146],
    ['#c99a3f', 142],
    ['#7fb0b8', 136],
  ] as const;
  for (const [colour, r] of bands) disc(c, colour, 0, 0, r);
  // The rays of the sun, and the bay under it.
  for (let i = 0; i < 24; i += 1) {
    c.save();
    c.rotate((i / 24) * Math.PI * 2);
    c.fillStyle = i % 2 === 0 ? '#e8c46a' : '#a9cdd0';
    c.beginPath();
    c.moveTo(-8, -40);
    c.lineTo(8, -40);
    c.lineTo(15, -134);
    c.lineTo(-15, -134);
    c.fill();
    c.restore();
  }
  disc(c, '#d9812f', 0, -6, 52);
  c.save();
  c.beginPath();
  c.arc(0, 0, 136, 0, Math.PI * 2);
  c.clip();
  for (let row = 0; row < 5; row += 1) {
    c.fillStyle = ['#2f6f86', '#e9dfc6', '#275d74', '#5d97a5', '#1f4a5e'][row] ?? '#275d74';
    c.beginPath();
    c.moveTo(-150, 160);
    for (let x = -150; x <= 150; x += 6)
      c.lineTo(x, 34 + row * 21 + Math.sin(x / 13 + row * 2) * 7);
    c.lineTo(150, 160);
    c.fill();
  }
  // The boat: two decks, a wheelhouse and a funnel.
  c.fillStyle = '#f4eedd';
  c.beginPath();
  c.moveTo(-86, 12);
  c.lineTo(88, 12);
  c.lineTo(72, 42);
  c.lineTo(-72, 42);
  c.fill();
  fill(c, '#f4eedd', -62, -12, 120, 24);
  fill(c, '#f4eedd', -30, -30, 54, 18);
  fill(c, '#8a3b2a', 6, -52, 14, 24);
  fill(c, '#33505c', -56, -6, 108, 8);
  fill(c, '#33505c', -24, -25, 42, 7);
  fill(c, '#8a3b2a', -80, 22, 160, 5);
  c.restore();
  const words = 'THE HALL ON THE BAY  ·  SAN FRANCISCO  ·  ';
  for (let i = 0; i < words.length; i += 1) {
    c.save();
    c.rotate((i / words.length) * Math.PI * 2);
    write(c, words[i] ?? '', 0, -159, {
      font: `700 21px ${SERIF}`,
      colour: '#f1e6cb',
      align: 'center',
    });
    c.restore();
  }
  // The joints between the stones, in rings and spokes and never quite regular.
  const roll = dice(5);
  c.strokeStyle = 'rgba(40,36,30,0.2)';
  c.lineWidth = 0.8;
  for (let r = 6; r < 188; r += 5.4) {
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.stroke();
    const stones = Math.round((r * Math.PI * 2) / 6.4);
    for (let i = 0; i < stones; i += 1) {
      const turn = ((i + roll() * 0.4) / stones) * Math.PI * 2;
      c.beginPath();
      c.moveTo(Math.cos(turn) * r, Math.sin(turn) * r);
      c.lineTo(Math.cos(turn) * (r + 5.4), Math.sin(turn) * (r + 5.4));
      c.stroke();
    }
  }
}

function speckle(c: Brush, base: string, tones: readonly string[], seed: number): void {
  const roll = dice(seed);
  fill(c, base, 0, 0, 128, 128);
  for (let i = 0; i < 520; i += 1) {
    disc(c, choose(roll, tones, '#fff'), roll() * 128, roll() * 128, 0.5 + roll() * 1.3, 0.7);
  }
}

const stones = (c: Brush): void => {
  speckle(c, '#a9a69c', ['#c9c5b8', '#7f7d76', '#d9d2c0', '#93695a', '#5f6a6c'], 3);
};

/** A window of the upper hall, seen from under it: small panes in a big half round. */
function lattice(c: Brush): void {
  const sky = c.createLinearGradient(0, 0, 0, 192);
  sky.addColorStop(0, '#cfe4f2');
  sky.addColorStop(1, '#f7f6ea');
  c.fillStyle = sky;
  c.fillRect(0, 0, 192, 192);
  c.strokeStyle = '#6d7a72';
  c.lineWidth = 3;
  for (let i = 1; i < 8; i += 1) {
    c.beginPath();
    c.moveTo(i * 24, 0);
    c.lineTo(i * 24, 192);
    c.moveTo(0, i * 24);
    c.lineTo(192, i * 24);
    c.stroke();
  }
  c.lineWidth = 7;
  c.strokeStyle = '#55635c';
  for (const x of [64, 128]) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, 192);
    c.stroke();
  }
  c.strokeRect(3, 3, 186, 186);
}

/** What stands on the shelves behind each counter. */
const SHELVES: Readonly<Record<ShopKind, (c: Brush, roll: () => number) => void>> = {
  bread(c, roll) {
    boards(c, '#8a5a34', '#5d3a20');
    rowsOf(11, (x, y) => {
      const tone = choose(roll, ['#c98a45', '#b8732f', '#d9a35c', '#a4602a'], '#c98a45');
      disc(c, tone, x, y - 11, 11, 0.8);
      c.strokeStyle = '#f0d3a0';
      c.lineWidth = 1.6;
      for (const s of [-4, 0, 4]) {
        c.beginPath();
        c.moveTo(x + s - 2, y - 17);
        c.lineTo(x + s + 3, y - 8);
        c.stroke();
      }
    });
  },
  cheese(c, roll) {
    boards(c, '#dcc9a0', '#a98d5c');
    rowsOf(9, (x, y) => {
      const tone = choose(roll, ['#f0c95a', '#f5e3a4', '#e39a3b', '#e9e0cb', '#c9532f'], '#f0c95a');
      const h = 12 + roll() * 12;
      pill(c, tone, x - 12, y - h, 24, h, 5);
      disc(c, 'rgba(255,255,255,0.35)', x, y - h + 3, 10, 0.3);
    });
  },
  oysters(c, roll) {
    fill(c, '#bcd3da', 0, 0, 256, 128);
    c.strokeStyle = '#f2f7f7';
    c.lineWidth = 2;
    for (let y = 0; y < 128; y += 16) {
      for (let x = (y / 16) % 2 === 0 ? 0 : -16; x < 256; x += 32) c.strokeRect(x, y, 32, 16);
    }
    pill(c, '#12303f', 60, 14, 136, 76, 6);
    write(c, 'TODAY', 128, 30, { font: `700 15px ${SANS}`, colour: '#ffd37a', align: 'center' });
    for (let i = 0; i < 6; i += 1) {
      const [x, y] = [84 + (i % 3) * 42, 52 + Math.floor(i / 3) * 22];
      disc(c, '#8d989a', x, y, 13, 0.62);
      disc(c, '#e6e3d8', x + 1, y - 1, 9, 0.6);
      disc(c, '#a9a698', x + 2, y, 3 + roll(), 0.7);
    }
  },
  coffee(c, roll) {
    boards(c, '#3a261c', '#22140e');
    rowsOf(10, (x, y) => {
      const tone = choose(roll, ['#d9b380', '#2b2b2b', '#b0432f', '#e9dfc9', '#466a66'], '#d9b380');
      pill(c, tone, x - 9, y - 27, 18, 27, 2);
      fill(c, 'rgba(255,255,255,0.75)', x - 6, y - 18, 12, 9);
    });
  },
  mushrooms(c, roll) {
    fill(c, '#3c3128', 0, 0, 256, 128);
    for (let i = 0; i < 70; i += 1) {
      const [x, y, r] = [roll() * 256, 14 + roll() * 112, 6 + roll() * 9];
      const tone = choose(roll, ['#e6d5b8', '#c78f55', '#8d5a3a', '#f0e8da', '#d9a441'], '#e6d5b8');
      fill(c, '#efe5d3', x - 2, y, 4, r);
      disc(c, tone, x, y, r, 0.55);
      disc(c, 'rgba(255,255,255,0.22)', x - r * 0.3, y - r * 0.2, r * 0.4, 0.4);
    }
  },
  flowers(c, roll) {
    fill(c, '#2f4a35', 0, 0, 256, 128);
    const petals = ['#f4a6bf', '#f7d154', '#e8553d', '#ffffff', '#a87bd1', '#f08a3c'];
    for (let i = 0; i < 230; i += 1) {
      const [x, y] = [roll() * 256, roll() * 128];
      if (roll() < 0.4)
        disc(c, choose(roll, ['#4f8f52', '#3f7a4c', '#7fb069'], '#4f8f52'), x, y, 8, 0.4);
      else {
        const tone = choose(roll, petals, '#fff');
        for (let k = 0; k < 5; k += 1) {
          const turn = (k / 5) * Math.PI * 2;
          disc(c, tone, x + Math.cos(turn) * 4, y + Math.sin(turn) * 4, 3.4);
        }
        disc(c, '#5b3a1a', x, y, 2.2);
      }
    }
  },
  books(c, roll) {
    boards(c, '#5c3d28', '#38230f');
    for (const y of [40, 82, 124]) {
      for (let x = 4; x < 250;) {
        const [w, h] = [5 + roll() * 7, 24 + roll() * 11];
        fill(
          c,
          choose(
            roll,
            ['#b0432f', '#2d5f82', '#e0c27a', '#3f7a4c', '#e9e2d0', '#6a4a82'],
            '#b0432f',
          ),
          x,
          y - h,
          w,
          h,
        );
        fill(c, 'rgba(255,240,200,0.7)', x + 1, y - h + 5, w - 2, 2);
        x += w + 1;
      }
    }
  },
  honey(c, roll) {
    boards(c, '#e9d3a2', '#b58c4c');
    rowsOf(13, (x, y) => {
      const tone = choose(roll, ['#e8a020', '#c9741a', '#f2c14e', '#8f4a12'], '#e8a020');
      pill(c, tone, x - 7, y - 21, 14, 21, 4);
      fill(c, '#f7efdc', x - 7, y - 25, 14, 5);
      fill(c, '#fffaf0', x - 5, y - 15, 10, 8);
    });
  },
};

function boards(c: Brush, back: string, edge: string): void {
  fill(c, back, 0, 0, 256, 128);
  for (const y of [40, 82, 124]) {
    fill(c, edge, 0, y, 256, 4);
    fill(c, 'rgba(0,0,0,0.18)', 0, y + 4, 256, 5);
  }
}

function rowsOf(each: number, one: (x: number, y: number) => void): void {
  for (let row = 0; row < 3; row += 1) {
    for (let i = 0; i < each; i += 1) one(((i + 0.5) / each) * 256, 40 + row * 42);
  }
}

const CHALK = Object.freeze([
  ['TASTE', 'IT', 'warm'],
  ['ripe', 'today', '$9'],
  ['1 doz', '$36', 'shuck!'],
  ['drip', 'flat', 'cold'],
  ['foraged', 'at dawn', '$14'],
  ['bunch', '$12', 'mixed'],
  ['staff', 'picks', '2 for 1'],
  ['raw', 'local', '$11'],
] as const);

export function* paintFerry(picture: Picture): Building<void> {
  picture.draw(0, 0, 384, 384, seal);
  yield;
  picture.draw(384, 0, 192, 192, lattice);
  picture.draw(576, 0, 128, 128, (c) => {
    stones(c);
    fill(c, 'rgba(60,56,50,0.35)', 0, 0, 128, 1.5);
    fill(c, 'rgba(60,56,50,0.35)', 0, 0, 1.5, 128);
  });
  picture.draw(704, 0, 128, 128, (c) => {
    speckle(c, '#5b6b69', ['#7c8b86', '#3d4a4a', '#9aa59c'], 9);
    for (let i = 0; i < 4; i += 1) {
      for (let j = 0; j < 4; j += 1) {
        c.save();
        c.translate(16 + i * 32, 16 + j * 32);
        c.rotate(Math.PI / 4);
        fill(c, (i + j) % 2 === 0 ? '#c99a3f' : '#e4dac2', -7, -7, 14, 14);
        c.restore();
      }
    }
  });
  yield;
  picture.draw(736, 128, 128, 128, (c) => {
    fill(c, '#efeee6', 0, 0, 128, 128);
    for (let y = 0; y < 128; y += 16) fill(c, 'rgba(90,96,92,0.32)', 0, y, 128, 1.6);
    fill(c, 'rgba(70,78,74,0.5)', 0, 0, 3, 128);
  });
  // The mark over the pavement: the tower with its clock, over water.
  picture.draw(832, 0, 128, 128, (c) => {
    fill(c, '#17495c', 0, 0, 128, 128);
    c.strokeStyle = '#f7f1df';
    c.lineWidth = 5;
    c.strokeRect(5, 5, 118, 118);
    c.fillStyle = '#f7f1df';
    c.beginPath();
    c.moveTo(64, 12);
    c.lineTo(76, 34);
    c.lineTo(76, 88);
    c.lineTo(52, 88);
    c.lineTo(52, 34);
    c.fill();
    fill(c, '#f7f1df', 24, 72, 80, 16);
    disc(c, '#17495c', 64, 48, 9);
    c.strokeStyle = '#ffd37a';
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(64, 41);
    c.lineTo(64, 48);
    c.lineTo(69, 51);
    c.stroke();
    c.strokeStyle = '#8fd0d8';
    c.lineWidth = 5;
    for (const y of [98, 109]) {
      c.beginPath();
      for (let x = 16; x <= 112; x += 4) c.lineTo(x, y + Math.sin(x / 7.6) * 3);
      c.stroke();
    }
  });
  picture.draw(576, 128, 160, 128, (c) => {
    const glow = c.createLinearGradient(0, 0, 0, 128);
    glow.addColorStop(0, '#fff3d2');
    glow.addColorStop(1, '#c9a877');
    c.fillStyle = glow;
    c.fillRect(0, 0, 160, 128);
    for (let i = 0; i < 4; i += 1) {
      const s = 1 - i * 0.2;
      c.strokeStyle = `rgba(110,86,58,${String(0.75 - i * 0.14)})`;
      c.lineWidth = 7 * s;
      c.beginPath();
      c.arc(80, 74, 66 * s, Math.PI, 0);
      c.lineTo(80 + 66 * s, 128);
      c.moveTo(80 - 66 * s, 74);
      c.lineTo(80 - 66 * s, 128);
      c.stroke();
    }
    fill(c, 'rgba(90,60,40,0.4)', 0, 110, 160, 18);
  });
  picture.draw(0, 388, 512, 56, (c) => {
    fill(c, '#17495c', 0, 0, 512, 56);
    write(c, 'FERRY BUILDING', 256, 30, {
      font: `700 40px ${SERIF}`,
      colour: '#f7f1df',
      align: 'center',
      max: 460,
    });
  });
  yield;
  for (const [i, kind] of SHOP_KINDS.entries()) {
    const trade = TRADES[kind];
    picture.draw(...signAt(i), 256, 44, (c) => {
      fill(c, trade.board, 0, 0, 256, 44);
      c.strokeStyle = trade.ink;
      c.lineWidth = 2;
      c.strokeRect(5, 5, 246, 34);
      write(c, trade.name, 128, 23, {
        font: trade.script === true ? `700 27px ${HAND}` : `700 23px ${SERIF}`,
        colour: trade.ink,
        align: 'center',
        max: 226,
      });
    });
    picture.draw(...shelfAt(i), 256, 128, (c) => {
      SHELVES[kind](c, dice(60 + i));
    });
    picture.draw(i * 96, 704, 96, 128, (c) => {
      fill(c, '#7a5534', 0, 0, 96, 128);
      fill(c, '#25302c', 6, 6, 84, 116);
      (CHALK[i] ?? []).forEach((line, row) => {
        write(c, line, 48, 30 + row * 34, {
          font: `600 23px ${HAND}`,
          colour: ['#f7f1df', '#ffd37a', '#9fd4c4'][row] ?? '#fff',
          align: 'center',
          max: 76,
        });
      });
    });
    yield;
  }
}
