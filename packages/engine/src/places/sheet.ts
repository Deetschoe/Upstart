/**
 * The one picture every shopfront and every room is dressed from.
 *
 * Drawn on a canvas when the layer starts rather than shipped, because it is mostly lettering
 * and flat shapes: it costs no download, stays sharp, and a joke can be fixed in a text editor.
 * One sheet for everything is what keeps a whole room to a single draw.
 *
 * Coordinates are canvas pixels, y down. `REGIONS` is the contract with the geometry; the
 * painters below only have to stay inside their own box.
 */

import { CanvasTexture, SRGBColorSpace } from 'three';

import { forgetPainting } from '../render/let-go.js';

export const SHEET_PX = 1024;

export interface Region {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const box = (x: number, y: number, w: number, h: number): Region => Object.freeze({ x, y, w, h });

export const REGIONS = Object.freeze({
  wood: box(0, 0, 128, 128),
  brick: box(128, 0, 128, 128),
  checker: box(256, 0, 128, 128),
  tile: box(384, 0, 128, 128),
  menu: box(512, 0, 256, 160),
  streetDay: box(768, 0, 256, 160),
  priceRail: box(0, 128, 512, 24),
  posterFog: box(0, 160, 96, 128),
  posterCofounder: box(96, 160, 96, 128),
  posterAgents: box(192, 160, 96, 128),
  posterMeetup: box(288, 160, 96, 128),
  open: box(384, 160, 128, 64),
  closed: box(384, 224, 128, 64),
  storeBoard: box(512, 160, 256, 128),
  streetNight: box(768, 160, 256, 160),
  fasciaCafe: box(0, 296, 512, 76),
  fasciaStore: box(512, 324, 512, 76),
  fasciaClothes: box(0, 376, 512, 76),
  windowCafe: box(0, 464, 320, 160),
  windowStore: box(320, 464, 320, 160),
  windowClothes: box(640, 464, 320, 160),
  curtain: box(960, 464, 64, 160),
  boardCafe: box(0, 624, 112, 160),
  boardStore: box(112, 624, 112, 160),
  boardClothes: box(224, 624, 112, 160),
  screen: box(336, 624, 128, 88),
  keys: box(336, 712, 128, 72),
  fridge: box(464, 624, 96, 160),
  books: box(560, 624, 256, 80),
  records: box(560, 704, 256, 80),
  rug: box(816, 624, 208, 160),
  snacks: box(0, 784, 512, 54),
  cans: box(0, 838, 512, 54),
  jars: box(0, 892, 512, 54),
  boxes: box(0, 946, 512, 54),
  folded: box(512, 784, 512, 54),
  pastry: box(512, 838, 512, 54),
  noteOne: box(512, 892, 128, 128),
  noteTwo: box(640, 892, 128, 128),
  noteThree: box(768, 892, 128, 128),
  stickers: box(896, 892, 96, 96),
  white: box(996, 996, 24, 24),
} satisfies Readonly<Record<string, Region>>);

export type RegionName = keyof typeof REGIONS;

export const SANS = "'Avenir Next','Segoe UI',system-ui,sans-serif";
export const HAND = "'Marker Felt','Segoe Print','Chalkboard SE',cursive";
export const SERIF = "Georgia,'Times New Roman',serif";

export type Brush = CanvasRenderingContext2D;

/** Repeatable noise, so the sheet is the same picture on every visit. */
export function dice(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function choose<T>(roll: () => number, from: readonly T[], fallback: T): T {
  return from[Math.floor(roll() * from.length)] ?? fallback;
}

export function fill(c: Brush, colour: string, x: number, y: number, w: number, h: number): void {
  c.fillStyle = colour;
  c.fillRect(x, y, w, h);
}

export function pill(
  c: Brush,
  colour: string,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  c.fillStyle = colour;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}

export function disc(c: Brush, colour: string, x: number, y: number, r: number, squash = 1): void {
  c.fillStyle = colour;
  c.beginPath();
  c.ellipse(x, y, r, r * squash, 0, 0, Math.PI * 2);
  c.fill();
}

export interface Lettering {
  readonly font: string;
  readonly colour: string;
  readonly align?: CanvasTextAlign;
  /** Squeezed to this many pixels if the machine's font turns out wider. */
  readonly max?: number;
}

export function write(c: Brush, text: string, x: number, y: number, how: Lettering): void {
  c.font = how.font;
  c.fillStyle = how.colour;
  c.textAlign = how.align ?? 'left';
  c.textBaseline = 'middle';
  if (how.max === undefined) c.fillText(text, x, y);
  else c.fillText(text, x, y, how.max);
}

/** Every painter works from its own corner, and cannot paint outside its own box. */
type Painter = (c: Brush, w: number, h: number) => void;

const wood: Painter = (c, w, h) => {
  const roll = dice(7);
  const boards = 8;
  const each = w / boards;
  for (let i = 0; i < boards; i += 1) {
    const tone = 168 + Math.floor(roll() * 34);
    fill(c, `rgb(${String(tone)},${String(tone - 46)},${String(tone - 88)})`, i * each, 0, each, h);
    for (let grain = 0; grain < 5; grain += 1) {
      c.fillStyle = `rgba(74,42,20,${(0.05 + roll() * 0.09).toFixed(3)})`;
      c.fillRect(i * each + 2 + roll() * (each - 4), 0, 1, h);
    }
    // A joint somewhere along each board, or the floor reads as a stripe.
    fill(c, 'rgba(48,26,12,0.55)', i * each, Math.floor(roll() * h), each, 1.5);
    fill(c, 'rgba(48,26,12,0.6)', i * each, 0, 1.5, h);
  }
};

const brick: Painter = (c, w, h) => {
  const roll = dice(21);
  fill(c, '#8d7565', 0, 0, w, h);
  const rows = 8;
  const tall = h / rows;
  const wide = w / 4;
  for (let row = 0; row < rows; row += 1) {
    for (let i = -1; i < 4; i += 1) {
      const tone = roll();
      // The brick that wraps has to be the same colour at both ends of its row.
      const wraps = row % 2 === 1 && (i === -1 || i === 3);
      const r = wraps ? 168 : 150 + tone * 42;
      const g = wraps ? 84 : 68 + tone * 30;
      const x = i * wide + (row % 2) * (wide / 2);
      fill(
        c,
        `rgb(${r.toFixed(0)},${g.toFixed(0)},${(g * 0.78).toFixed(0)})`,
        x + 1,
        row * tall + 1,
        wide - 2,
        tall - 2,
      );
      fill(c, 'rgba(255,226,196,0.13)', x + 1, row * tall + 1, wide - 2, 2);
    }
  }
};

const checker: Painter = (c, w) => {
  const each = w / 4;
  for (let y = 0; y < 4; y += 1) {
    for (let x = 0; x < 4; x += 1) {
      fill(c, (x + y) % 2 === 0 ? '#ece6d6' : '#5f8f88', x * each, y * each, each, each);
      fill(c, 'rgba(255,255,255,0.16)', x * each + 2, y * each + 2, each - 4, 3);
      c.strokeStyle = 'rgba(40,50,50,0.35)';
      c.strokeRect(x * each, y * each, each, each);
    }
  }
};

const tile: Painter = (c, w, h) => {
  fill(c, '#b9c4bd', 0, 0, w, h);
  const [wide, tall] = [w / 4, h / 8];
  for (let row = 0; row < 8; row += 1) {
    for (let i = -1; i < 4; i += 1) {
      const x = i * wide + (row % 2) * (wide / 2);
      fill(c, '#f1f2ea', x + 1, row * tall + 1, wide - 2, tall - 2);
      fill(c, 'rgba(255,255,255,0.9)', x + 3, row * tall + 3, wide - 8, 2);
    }
  }
};

const menu: Painter = (c, w, h) => {
  fill(c, '#6d4a2d', 0, 0, w, h);
  fill(c, '#242a29', 6, 6, w - 12, h - 12);
  const roll = dice(4);
  for (let i = 0; i < 26; i += 1) {
    c.fillStyle = 'rgba(255,255,255,0.025)';
    c.fillRect(6 + roll() * (w - 70), 6 + roll() * (h - 20), 60, 8);
  }
  write(c, 'COLD START', w / 2, 21, { font: `22px ${HAND}`, colour: '#fff4d9', align: 'center' });
  const lines: readonly (readonly [string, string])[] = [
    ["Drip, today's", '4'],
    ['Pour-over (raising)', 'soon'],
    ['Oat flat white, single origin', '7'],
    ['Same, single until Series B', '7'],
    ['Morning bun (vibe baked)', '6'],
    ['Avocado toast, no mortgage', '14'],
    ['Decaf', 'ngmi'],
  ];
  lines.forEach(([what, price], i) => {
    const y = 43 + i * 15;
    write(c, what, 18, y, { font: `13px ${HAND}`, colour: '#f3efe2', max: 178 });
    const right = { font: `13px ${HAND}`, colour: '#ffd27a', align: 'right' as const };
    write(c, price, w - 18, y, right);
  });
  write(c, 'Wi-Fi password: ask an agent', w / 2, 149, {
    font: `11px ${HAND}`,
    colour: '#a9d8c4',
    align: 'center',
  });
};

export function street(night: boolean): Painter {
  return (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h * 0.7);
    sky.addColorStop(0, night ? '#0b1230' : '#8fc4ea');
    sky.addColorStop(1, night ? '#39406e' : '#f6e8cf');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    // Karl, arriving over Twin Peaks.
    for (let i = 0; i < 7; i += 1) {
      disc(c, night ? 'rgba(120,130,170,0.35)' : 'rgba(255,255,255,0.6)', i * 44, 44, 34, 0.4);
    }
    const walls = night
      ? ['#2c3557', '#3a3358', '#27405a', '#43345a', '#2f3f60']
      : ['#e2a08c', '#f0dca6', '#9ec4bb', '#d7b3cf', '#e9c39b'];
    walls.forEach((wall, i) => {
      const x = i * 54 - 8;
      const top = 40 + ((i * 13) % 22);
      fill(c, wall, x, top, 52, h - top);
      fill(c, night ? '#1a2142' : '#fbf5e8', x, top, 52, 4);
      for (let row = 0; row < 2; row += 1) {
        for (let col = 0; col < 2; col += 1) {
          const lit = night && (i + row + col) % 3 !== 0;
          const glass = lit ? '#ffd98c' : night ? '#141a35' : '#5f7f92';
          fill(c, glass, x + 8 + col * 20, top + 12 + row * 26, 14, 18);
        }
      }
      // Bay window.
      fill(c, night ? 'rgba(255,217,140,0.25)' : 'rgba(255,255,255,0.35)', x + 6, top + 34, 40, 3);
    });
    fill(c, night ? '#20253a' : '#8c9096', 0, h - 34, w, 34);
    fill(c, night ? '#5a5f76' : '#e6dfc9', 0, h - 36, w, 4);
    // A robotaxi, thinking about it.
    pill(c, night ? '#cfd6e6' : '#ffffff', 92, h - 38, 60, 18, 7);
    pill(c, night ? '#8fd6ff' : '#4c6472', 102, h - 46, 38, 12, 5);
    fill(c, '#303848', 116, h - 52, 10, 6);
    disc(c, '#23262e', 105, h - 19, 6);
    disc(c, '#23262e', 139, h - 19, 6);
    // Palms, because it is Dolores way.
    for (const x of [24, 208]) {
      fill(c, night ? '#1b2333' : '#8a6a4a', x, 44, 4, h - 78);
      for (let leaf = 0; leaf < 6; leaf += 1) {
        const angle = (leaf / 6) * Math.PI * 2;
        const colour = night ? '#1d3a3a' : '#4f8f5a';
        disc(c, colour, x + 2 + Math.cos(angle) * 12, 42 + Math.sin(angle) * 8, 8, 0.45);
      }
    }
  };
}

const priceRail: Painter = (c, w, h) => {
  fill(c, '#e9e4d6', 0, 0, w, h);
  const prices = ['4', '6', '9', '12', '3', '8', '1M ctx', '7', '5', '11', 'ask', '2'];
  prices.forEach((price, i) => {
    pill(c, i % 4 === 3 ? '#ffd24d' : '#ffffff', i * 43 + 5, 3, 33, h - 6, 3);
    write(c, price, i * 43 + 21, h / 2 + 1, {
      font: `700 11px ${SANS}`,
      colour: '#30343c',
      align: 'center',
      max: 30,
    });
  });
};

const posterFog: Painter = (c, w, h) => {
  fill(c, '#f3b562', 0, 0, w, h);
  disc(c, '#fff1cf', w / 2, 44, 24);
  c.fillStyle = '#c2452f';
  for (const x of [26, 64]) c.fillRect(x, 34, 6, 62);
  c.strokeStyle = '#c2452f';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(0, 64);
  c.quadraticCurveTo(14, 60, 29, 36);
  c.quadraticCurveTo(48, 84, 67, 36);
  c.quadraticCurveTo(82, 60, w, 64);
  c.stroke();
  fill(c, '#c2452f', 0, 74, w, 4);
  for (let i = 0; i < 6; i += 1) disc(c, '#ffffff', i * 20, 90, 18, 0.5);
  fill(c, '#ffffff', 0, 90, w, h - 90);
  write(c, 'KARL', w / 2, 103, { font: `800 20px ${SANS}`, colour: '#2f4a5c', align: 'center' });
  write(c, 'residency: extended', w / 2, 119, {
    font: `600 9px ${SANS}`,
    colour: '#2f4a5c',
    align: 'center',
  });
};

const posterCofounder: Painter = (c, w, h) => {
  fill(c, '#fbf6e6', 0, 0, w, h);
  fill(c, '#e2574c', 0, 0, w, 26);
  write(c, 'MISSING', w / 2, 14, { font: `800 17px ${SANS}`, colour: '#fff', align: 'center' });
  fill(c, '#cfd8dc', 22, 34, 52, 44);
  disc(c, '#8a9aa3', 48, 51, 11);
  disc(c, '#8a9aa3', 48, 80, 20, 0.7);
  fill(c, '#fbf6e6', 22, 78, 52, 16);
  const small = { font: `700 10px ${SANS}`, colour: '#30343c', align: 'center' as const };
  write(c, 'CO-FOUNDER', w / 2, 88, small);
  write(c, 'last seen pivoting', w / 2, 100, { ...small, font: `9px ${SANS}` });
  write(c, 'reward: 2% (4y vest)', w / 2, 113, { ...small, font: `9px ${SANS}` });
};

const posterAgents: Painter = (c, w, h) => {
  fill(c, '#1e2550', 0, 0, w, h);
  for (let i = 0; i < 5; i += 1) {
    c.strokeStyle = `rgba(126,231,200,${(0.25 + i * 0.14).toFixed(2)})`;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(w / 2, 50, 8 + i * 9, Math.PI * 0.2 * i, Math.PI * (1.2 + 0.2 * i));
    c.stroke();
  }
  disc(c, '#ffd24d', w / 2, 50, 6);
  const line = { font: `800 13px ${SANS}`, colour: '#ffffff', align: 'center' as const };
  write(c, 'HUMANS', w / 2, 100, line);
  write(c, 'NOW ALSO WELCOME', w / 2, 115, { ...line, font: `700 8px ${SANS}` });
};

const posterMeetup: Painter = (c, w, h) => {
  fill(c, '#7ec8b8', 0, 0, w, h);
  pill(c, '#fdfaf0', 8, 8, w - 16, h - 16, 6);
  const line = { font: `800 13px ${SANS}`, colour: '#23514a', align: 'center' as const };
  write(c, 'TOUCH', w / 2, 30, line);
  write(c, 'GRASS', w / 2, 45, line);
  write(c, 'MEETUP', w / 2, 60, line);
  for (let i = 0; i < 12; i += 1) {
    fill(c, i % 2 === 0 ? '#5aa65c' : '#79bd62', 14 + i * 6, 74 + ((i * 7) % 6), 4, 18);
  }
  write(c, '9am - 9pm, 6 days', w / 2, 104, { ...line, font: `600 8px ${SANS}` });
};

const openSign: Painter = (c, w, h) => {
  fill(c, '#1b1420', 0, 0, w, h);
  c.strokeStyle = '#69d6ff';
  c.lineWidth = 3;
  c.beginPath();
  c.roundRect(7, 7, w - 14, h - 14, 12);
  c.stroke();
  write(c, 'OPEN', w / 2, h / 2 + 2, {
    font: `700 32px ${SANS}`,
    colour: '#ff6f7d',
    align: 'center',
  });
};

const closedSign: Painter = (c, w, h) => {
  fill(c, '#f6efe0', 0, 0, w, h);
  c.strokeStyle = '#a5433a';
  c.lineWidth = 3;
  c.strokeRect(4, 4, w - 8, h - 8);
  write(c, 'CLOSED', w / 2, h / 2 + 1, {
    font: `800 25px ${SANS}`,
    colour: '#a5433a',
    align: 'center',
  });
};

const storeBoard: Painter = (c, w, h) => {
  fill(c, '#20302c', 0, 0, w, h);
  fill(c, '#ffd24d', 0, 0, w, 28);
  write(c, 'RUNWAY DELI', w / 2, 15, {
    font: `800 18px ${SANS}`,
    colour: '#20302c',
    align: 'center',
  });
  const lines: readonly (readonly [string, string])[] = [
    ['Super burrito, foil on', '11'],
    ['Cold brew, 1M context', '6'],
    ['Building kit (permit not incl.)', '35'],
    ['Eggs', 'ask'],
    ['Advice from Mr. Whiskers', 'free'],
  ];
  lines.forEach(([what, price], i) => {
    const y = 43 + i * 17;
    write(c, what, 14, y, { font: `600 13px ${SANS}`, colour: '#f4f1e4', max: 186 });
    const right = { font: `700 13px ${SANS}`, colour: '#ffd24d', align: 'right' as const };
    write(c, price, w - 14, y, right);
  });
};

const fasciaCafe: Painter = (c, w, h) => {
  fill(c, '#1f3a3a', 0, 0, w, h);
  fill(c, '#e0a458', 0, h - 5, w, 5);
  // A cup with a snowflake in it.
  pill(c, '#f7efdd', 26, 18, 38, 34, 8);
  c.strokeStyle = '#f7efdd';
  c.lineWidth = 5;
  c.beginPath();
  c.arc(66, 33, 9, -1.3, 1.3);
  c.stroke();
  c.strokeStyle = '#4c9aa8';
  c.lineWidth = 2.5;
  for (let i = 0; i < 3; i += 1) {
    const angle = (i / 3) * Math.PI;
    c.beginPath();
    c.moveTo(45 - Math.cos(angle) * 11, 35 - Math.sin(angle) * 11);
    c.lineTo(45 + Math.cos(angle) * 11, 35 + Math.sin(angle) * 11);
    c.stroke();
  }
  write(c, 'Cold Start', 94, 37, { font: `700 48px ${SERIF}`, colour: '#f7efdd', max: 250 });
  write(c, 'COFFEE / WI-FI / VIBES', 498, 39, {
    font: `700 13px ${SANS}`,
    colour: '#e0a458',
    align: 'right',
    max: 142,
  });
};

const fasciaStore: Painter = (c, w, h) => {
  fill(c, '#f2c230', 0, 0, w, h);
  fill(c, '#c23b32', 0, 0, w, 6);
  fill(c, '#c23b32', 0, h - 6, w, 6);
  write(c, 'RUNWAY MARKET', 18, 39, { font: `900 42px ${SANS}`, colour: '#c23b32', max: 352 });
  write(c, 'EXTEND YOURS', 496, 29, {
    font: `800 15px ${SANS}`,
    colour: '#2f3640',
    align: 'right',
    max: 118,
  });
  write(c, 'beer / burritos / buildings', 496, 48, {
    font: `600 10px ${SANS}`,
    colour: '#2f3640',
    align: 'right',
    max: 118,
  });
};

const fasciaClothes: Painter = (c, w, h) => {
  fill(c, '#efe3ee', 0, 0, w, h);
  for (let i = 0; i < 6; i += 1) {
    fill(
      c,
      ['#e2574c', '#f0a24b', '#f2d35b', '#69b578', '#4d8fc7', '#8a62b0'][i] ?? '#fff',
      0,
      58 + i * 3,
      w,
      3,
    );
  }
  write(c, 'Down Round', 20, 30, { font: `italic 700 44px ${SERIF}`, colour: '#5b2f63', max: 290 });
  write(c, 'VINTAGE + THRIFT', 494, 22, {
    font: `800 15px ${SANS}`,
    colour: '#5b2f63',
    align: 'right',
    max: 168,
  });
  write(c, 'priced at the last valuation', 494, 41, {
    font: `600 12px ${SANS}`,
    colour: '#5b2f63',
    align: 'right',
    max: 168,
  });
};

/** A warm room seen from the pavement: enough shapes to be somewhere, no more. */
const windowCafe: Painter = (c, w, h) => {
  const glow = c.createLinearGradient(0, 0, 0, h);
  glow.addColorStop(0, '#f3c98b');
  glow.addColorStop(1, '#8a5534');
  c.fillStyle = glow;
  c.fillRect(0, 0, w, h);
  fill(c, '#b7694a', 0, 0, w, 60);
  for (let y = 0; y < 60; y += 8) fill(c, 'rgba(90,40,26,0.35)', 0, y, w, 1.5);
  fill(c, '#232a29', 96, 12, 110, 40);
  for (let i = 0; i < 4; i += 1) fill(c, '#e9e2d0', 104, 20 + i * 8, 60 + ((i * 17) % 30), 2);
  for (const x of [40, 150, 262]) {
    fill(c, '#2a2320', x, 0, 2, 24);
    disc(c, 'rgba(255,240,190,0.35)', x + 1, 32, 26);
    disc(c, '#fff3c4', x + 1, 30, 9);
  }
  fill(c, '#4a3426', 0, 104, w, 56);
  // Heads down, laptops open.
  for (const [x, coat, hair] of [
    [36, '#5a6ca0', '#3a2a22'],
    [118, '#6b9a72', '#caa45a'],
    [214, '#a85f57', '#241d1c'],
    [286, '#40485a', '#7a4a2a'],
  ] as const) {
    pill(c, coat, x - 18, 74, 36, 44, 12);
    disc(c, '#d9a27c', x, 64, 11);
    disc(c, hair, x, 58, 11, 0.7);
    pill(c, '#c9d0d6', x - 14, 96, 28, 18, 2);
  }
  fill(c, '#7a5334', 0, 114, w, 6);
};

const windowStore: Painter = (c, w, h) => {
  fill(c, '#e8f0da', 0, 0, w, h);
  fill(c, '#ffffff', 0, 0, w, 8);
  const roll = dice(33);
  const colours = ['#e2574c', '#f0a24b', '#f2d35b', '#69b578', '#4d8fc7', '#8a62b0', '#e889a8'];
  for (let shelf = 0; shelf < 3; shelf += 1) {
    const base = 56 + shelf * 42;
    let x = 6;
    while (x < w - 14) {
      const [wide, tall] = [9 + roll() * 12, 16 + roll() * 17];
      pill(c, choose(roll, colours, '#fff'), x, base - tall, wide, tall, 3);
      fill(c, 'rgba(255,255,255,0.7)', x + 2, base - tall * 0.65, wide - 4, tall * 0.28);
      x += wide + 3;
    }
    fill(c, '#7f8f83', 0, base, w, 5);
  }
  pill(c, '#fff7df', 214, 12, 96, 44, 4);
  write(c, 'EGGS: ASK', 262, 26, { font: `800 14px ${SANS}`, colour: '#c23b32', align: 'center' });
  write(c, 'burn rate friendly', 262, 43, {
    font: `600 9px ${SANS}`,
    colour: '#30343c',
    align: 'center',
  });
};

const windowClothes: Painter = (c, w, h) => {
  const wall = c.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, '#f6d9e2');
  wall.addColorStop(1, '#c79ab4');
  c.fillStyle = wall;
  c.fillRect(0, 0, w, h);
  fill(c, '#a97f5a', 0, 132, w, 28);
  for (const [x, top, trousers, word] of [
    [60, '#4b5260', '#2f3a52', 'SERIES C'],
    [160, '#e9b23c', '#5b8f55', 'WAGMI'],
    [258, '#3c5fa8', '#c9b48a', 'BETA'],
  ] as const) {
    disc(c, '#efe5d8', x, 30, 11, 1.2);
    fill(c, '#efe5d8', x - 4, 40, 8, 8);
    pill(c, top, x - 24, 46, 48, 48, 9);
    pill(c, top, x - 33, 48, 13, 40, 6);
    pill(c, top, x + 20, 48, 13, 40, 6);
    fill(c, trousers, x - 18, 92, 16, 44);
    fill(c, trousers, x + 2, 92, 16, 44);
    write(c, word, x, 66, {
      font: `800 10px ${SANS}`,
      colour: '#ffffff',
      align: 'center',
      max: 44,
    });
  }
  fill(c, '#6d5a70', 94, 20, 34, 2);
  pill(c, '#fff7df', 96, 24, 32, 22, 3);
  write(c, '-60%', 112, 36, { font: `800 12px ${SANS}`, colour: '#a5433a', align: 'center' });
};

const curtain: Painter = (c, w, h) => {
  for (let i = 0; i < 8; i += 1) {
    const fold = c.createLinearGradient(i * 8, 0, i * 8 + 8, 0);
    fold.addColorStop(0, '#7b2f45');
    fold.addColorStop(0.5, '#b34b62');
    fold.addColorStop(1, '#7b2f45');
    c.fillStyle = fold;
    c.fillRect(i * 8, 0, 8, h);
  }
  fill(c, '#d6a24e', 0, 0, w, 5);
};

function board(ink: string, lines: readonly (readonly [string, number, string])[]): Painter {
  return (c, w, h) => {
    fill(c, '#a8794c', 0, 0, w, h);
    fill(c, ink, 7, 7, w - 14, h - 18);
    let y = 22;
    for (const [text, size, colour] of lines) {
      y += size * 0.6;
      write(c, text, w / 2, y, {
        font: `${String(size)}px ${HAND}`,
        colour,
        align: 'center',
        max: w - 22,
      });
      y += size * 0.62;
    }
  };
}

const boardCafe = board('#262c2b', [
  ['YOUR AGENT', 16, '#ffd27a'],
  ['is working.', 15, '#f3efe2'],
  ['YOU SHOULD', 16, '#ffd27a'],
  ['have a coffee.', 15, '#f3efe2'],
  ['no pitching', 12, '#a9d8c4'],
  ['before 10am', 12, '#a9d8c4'],
]);
const boardStore = board('#264a3f', [
  ['BURRITOS', 20, '#ffd24d'],
  ['still $11', 15, '#fff'],
  ['(we checked)', 11, '#cfe6da'],
  ['ICE  EGGS', 15, '#fff'],
  ['BUILDINGS', 17, '#ffd24d'],
]);
const boardClothes = board('#4d2d52', [
  ['HOODIES', 20, '#f7c7d8'],
  ['of dead', 14, '#fff'],
  ['startups', 14, '#fff'],
  ['buy 1, get', 13, '#fff'],
  ['a cap table', 13, '#f2d35b'],
]);

const screen: Painter = (c, w, h) => {
  fill(c, '#0f1420', 0, 0, w, h);
  const roll = dice(12);
  for (let i = 0; i < 9; i += 1) {
    const colour = choose(roll, ['#5ec27a', '#e0574f', '#8fb4e8', '#c9ced8', '#5ec27a'], '#fff');
    fill(c, colour, 8 + (i % 3) * 7, 9 + i * 8, 26 + roll() * 60, 3.5);
  }
  fill(c, '#5ec27a', 0, h - 5, w * 0.72, 5);
};

const keys: Painter = (c, w, h) => {
  fill(c, '#c3c9d0', 0, 0, w, h);
  for (let row = 0; row < 4; row += 1) {
    for (let i = 0; i < 12; i += 1) pill(c, '#2c313b', 6 + i * 9.8, 6 + row * 9, 8, 7, 1.5);
  }
  pill(c, '#aab1ba', 42, 46, 44, 21, 3);
};

const fridge: Painter = (c, w, h) => {
  fill(c, '#dfe5e7', 0, 0, w, h);
  fill(c, '#cfeaf2', 6, 6, w - 12, h - 12);
  const roll = dice(51);
  const colours = ['#e2574c', '#f0a24b', '#69b578', '#4d8fc7', '#e889a8', '#2f3640', '#f2d35b'];
  for (let shelf = 0; shelf < 4; shelf += 1) {
    const base = 40 + shelf * 36;
    for (let i = 0; i < 7; i += 1) {
      const colour = choose(roll, colours, '#fff');
      pill(c, colour, 9 + i * 11.4, base - 24, 9, 24, 3);
      fill(c, colour, 11.5 + i * 11.4, base - 29, 4, 6);
      fill(c, 'rgba(255,255,255,0.75)', 10 + i * 11.4, base - 16, 7, 7);
    }
    fill(c, '#93a5ad', 6, base, w - 12, 3);
  }
  c.fillStyle = 'rgba(255,255,255,0.28)';
  c.beginPath();
  c.moveTo(18, 6);
  c.lineTo(40, 6);
  c.lineTo(16, h - 6);
  c.lineTo(6, h - 6);
  c.lineTo(6, 60);
  c.fill();
  fill(c, '#77848b', w - 11, 60, 4, 44);
};

const books: Painter = (c, w, h) => {
  fill(c, '#4a3020', 0, 0, w, h);
  const roll = dice(64);
  const colours = ['#c2574a', '#2f6f73', '#d9a441', '#3d4f7a', '#7a9a62', '#8a5a7a', '#e2d6bd'];
  for (let shelf = 0; shelf < 2; shelf += 1) {
    let x = 4;
    while (x < w - 12) {
      const [wide, tall] = [6 + roll() * 7, 25 + roll() * 10];
      fill(c, choose(roll, colours, '#fff'), x, shelf * 40 + 38 - tall, wide, tall);
      fill(c, 'rgba(255,240,200,0.6)', x + 1.5, shelf * 40 + 38 - tall * 0.7, wide - 3, 2.5);
      x += wide + 0.8 + (roll() > 0.9 ? 9 : 0);
    }
    fill(c, '#8a5f3c', 0, shelf * 40 + 37, w, 4);
  }
};

const records: Painter = (c, w, h) => {
  fill(c, '#3b2a22', 0, 0, w, h);
  const colours = ['#e2574c', '#f2d35b', '#4d8fc7', '#69b578'];
  for (let i = 0; i < 4; i += 1) {
    const x = i * 64 + 4;
    fill(c, colours[i] ?? '#fff', x, 6, 56, 68);
    disc(c, '#1b1b1f', x + 28, 38, 20);
    disc(c, colours[(i + 1) % 4] ?? '#fff', x + 28, 38, 7);
    const title = ['BURN RATE', 'THE PIVOTS', 'KARL', 'p(DOOM)'][i] ?? '';
    write(c, title, x + 28, 67, {
      font: `800 9px ${SANS}`,
      colour: '#1b1b1f',
      align: 'center',
      max: 52,
    });
  }
};

const rug: Painter = (c, w, h) => {
  const rings = ['#8a3b48', '#e6c88f', '#2f6f73', '#e6c88f', '#c2574a', '#f3e3bf', '#8a3b48'];
  rings.forEach((ring, i) => {
    fill(c, ring, i * 10, i * 9, w - i * 20, h - i * 18);
  });
  c.fillStyle = '#e6c88f';
  for (let i = 0; i < 5; i += 1) {
    c.save();
    c.translate(76 + i * 14, h / 2);
    c.rotate(Math.PI / 4);
    c.fillRect(-4, -4, 8, 8);
    c.restore();
  }
};

type Pack = 'bag' | 'can' | 'jar' | 'box';

function products(kind: Pack, seed: number, names: readonly string[]): Painter {
  return (c, w, h) => {
    fill(c, '#39413f', 0, 0, w, h);
    const roll = dice(seed);
    const colours = [
      '#e2574c',
      '#f0a24b',
      '#f2d35b',
      '#69b578',
      '#4d8fc7',
      '#8a62b0',
      '#e889a8',
      '#f4efe2',
    ];
    const each = kind === 'can' ? 21.33 : kind === 'jar' ? 25.6 : 36.57;
    for (let i = 0; i * each < w - 4; i += 1) {
      const colour = choose(roll, colours, '#fff');
      const x = i * each + 1.5;
      const wide = each - 3;
      const tall = kind === 'can' ? 34 : kind === 'jar' ? 38 : 42 + roll() * 7;
      const top = h - tall - 1;
      if (kind === 'jar') {
        pill(c, 'rgba(236,240,232,0.92)', x, top + 5, wide, tall - 5, 5);
        fill(c, colour, x + 2, top + 14, wide - 4, tall - 17);
        fill(c, '#c79a4a', x + 2, top, wide - 4, 7);
      } else {
        pill(c, colour, x, top, wide, tall, kind === 'can' ? 4 : kind === 'bag' ? 5 : 1);
        if (kind === 'can') {
          fill(c, '#d3d8da', x + 1, top, wide - 2, 3);
          fill(c, '#d3d8da', x + 1, h - 4, wide - 2, 3);
        }
      }
      if (kind === 'bag' || kind === 'box') {
        const name = names[i % names.length] ?? '';
        pill(c, 'rgba(255,255,255,0.88)', x + 3, top + 13, wide - 6, 15, 4);
        write(c, name, x + wide / 2, top + 21, {
          font: `800 8px ${SANS}`,
          colour: '#2b2f38',
          align: 'center',
          max: wide - 9,
        });
      } else {
        fill(c, 'rgba(255,255,255,0.75)', x + 3, top + 17, wide - 6, 8);
      }
      fill(c, 'rgba(255,255,255,0.25)', x + 2, top + 4, 2.5, tall - 8);
    }
  };
}

const folded: Painter = (c, w, h) => {
  fill(c, '#5d4638', 0, 0, w, h);
  const colours = ['#2f7f86', '#d9573b', '#e9b23c', '#3c5fa8', '#5b8f55', '#8a5aa8', '#e8e2d6'];
  for (let pile = 0; pile < 9; pile += 1) {
    for (let i = 0; i < 5; i += 1) {
      const colour = colours[(pile * 3 + i * 2) % colours.length] ?? '#fff';
      pill(c, colour, pile * 57 + 4, h - 10 - i * 9.6, 49, 9, 3);
      fill(c, 'rgba(0,0,0,0.16)', pile * 57 + 6, h - 3 - i * 9.6, 45, 2);
    }
  }
};

const pastry: Painter = (c, w, h) => {
  fill(c, '#f6ead2', 0, 0, w, h);
  for (let i = 0; i < 12; i += 1) {
    const x = i * 42.6 + 21;
    disc(c, 'rgba(90,60,30,0.25)', x, h - 8, 17, 0.3);
    if (i % 3 === 0) {
      // Croissant.
      for (let k = -2; k <= 2; k += 1) {
        disc(c, k % 2 === 0 ? '#d08a3c' : '#e3a653', x + k * 6, 30 + Math.abs(k) * 3, 8.5);
      }
    } else if (i % 3 === 1) {
      disc(c, '#c9803d', x, 31, 15);
      disc(c, i % 2 === 0 ? '#e889a8' : '#6b3f28', x, 28, 13, 0.85);
      disc(c, '#f6ead2', x, 28, 4.5);
    } else {
      pill(c, '#b06a35', x - 12, 24, 24, 20, 4);
      disc(c, '#d9964f', x, 24, 15, 0.7);
      for (let k = 0; k < 5; k += 1) disc(c, '#4b3a6b', x - 8 + k * 4, 22 + (k % 2) * 3, 2);
    }
  }
};

function note(colour: string, ink: string, lines: readonly string[]): Painter {
  return (c, w, h) => {
    fill(c, colour, 0, 0, w, h);
    fill(c, 'rgba(255,255,255,0.35)', 0, 0, w, 14);
    const gap = Math.min(24, (h - 34) / Math.max(1, lines.length));
    lines.forEach((line, i) => {
      write(c, line, w / 2, 32 + i * gap, {
        font: `${String(Math.round(gap * 0.8))}px ${HAND}`,
        colour: ink,
        align: 'center',
        max: w - 12,
      });
    });
  };
}

const stickers: Painter = (c, w, h) => {
  fill(c, '#c3c9d0', 0, 0, w, h);
  pill(c, '#ffd24d', 8, 10, 46, 17, 8);
  write(c, 'WAGMI', 31, 19, { font: `800 11px ${SANS}`, colour: '#30343c', align: 'center' });
  disc(c, '#e2574c', 72, 26, 14);
  write(c, '996', 72, 27, { font: `800 11px ${SANS}`, colour: '#fff', align: 'center' });
  pill(c, '#1e2550', 14, 40, 66, 18, 3);
  write(c, 'feel the AGI', 47, 49, {
    font: `700 10px ${SANS}`,
    colour: '#7ee7c8',
    align: 'center',
  });
  disc(c, '#69b578', 26, 76, 13);
  disc(c, '#fff', 26, 76, 6);
  pill(c, '#e889a8', 46, 68, 42, 17, 4);
  write(c, 'taste', 67, 77, { font: `italic 700 12px ${SERIF}`, colour: '#fff', align: 'center' });
};

const PAINTERS: Readonly<Record<RegionName, Painter>> = Object.freeze({
  wood,
  brick,
  checker,
  tile,
  menu,
  streetDay: street(false),
  priceRail,
  posterFog,
  posterCofounder,
  posterAgents,
  posterMeetup,
  open: openSign,
  closed: closedSign,
  storeBoard,
  streetNight: street(true),
  fasciaCafe,
  fasciaStore,
  fasciaClothes,
  windowCafe,
  windowStore,
  windowClothes,
  curtain,
  boardCafe,
  boardStore,
  boardClothes,
  screen,
  keys,
  fridge,
  books,
  records,
  rug,
  snacks: products('bag', 5, ['SLOP', 'CHURN', 'TOKENS', 'MOATS', 'ALPHA', 'BYTES']),
  cans: products('can', 17, []),
  jars: products('jar', 29, []),
  boxes: products('box', 41, ['PIVOTS', 'EQUITY O', 'GRANOLA', 'FLAKES', 'CRUNCH']),
  folded,
  pastry,
  noteOne: note('#ffe27a', '#4a3a12', ['Laptops OK', 'Standups', 'NOT OK']),
  noteTwo: note('#bfe6f2', '#1f4250', ['Desk rent:', '1 coffee', 'per epoch']),
  noteThree: note('#f7c7d8', '#5b2f45', ['You break it,', 'you', 'acqui-hired it']),
  stickers,
  white: (c, w, h) => {
    fill(c, '#ffffff', 0, 0, w, h);
  },
});

export function createShopSheet(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = SHEET_PX;
  canvas.height = SHEET_PX;
  const c = canvas.getContext('2d');
  if (c !== null) {
    fill(c, '#ffffff', 0, 0, SHEET_PX, SHEET_PX);
    for (const name of Object.keys(REGIONS) as RegionName[]) {
      const { x, y, w, h } = REGIONS[name];
      c.save();
      c.beginPath();
      c.rect(x, y, w, h);
      c.clip();
      c.translate(x, y);
      PAINTERS[name](c, w, h);
      c.restore();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.name = 'shop-sheet';
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  forgetPainting(texture);
  return texture;
}

/** Texture corners of a region, pulled in so mip levels do not bleed the neighbour in. */
export function regionUv(name: RegionName): {
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
} {
  const { x, y, w, h } = REGIONS[name];
  const inset = name === 'white' ? 8 : 0.75;
  return {
    u0: (x + inset) / SHEET_PX,
    u1: (x + w - inset) / SHEET_PX,
    v0: 1 - (y + h - inset) / SHEET_PX,
    v1: 1 - (y + inset) / SHEET_PX,
  };
}
