/**
 * What lies in the shop windows of Chinatown, one small picture per trade, seen from the pavement
 * with the lamps on inside.
 */

import { choose, dice, disc, fill, type Brush } from '../places/sheet.js';

import type { Trade } from './words.js';

type Draw = (c: Brush, w: number, h: number, roll: () => number) => void;

const RED = '#c2241c';
const GOLD = '#f0b92b';

/** The room behind the glass: warm above, darker to the floor. */
function room(c: Brush, w: number, h: number, top: string, low: string): void {
  const air = c.createLinearGradient(0, 0, 0, h);
  air.addColorStop(0, top);
  air.addColorStop(1, low);
  c.fillStyle = air;
  c.fillRect(0, 0, w, h);
}

function shelves(c: Brush, w: number, ys: readonly number[], ink: string): void {
  for (const y of ys) {
    fill(c, ink, 0, y, w, 2.4);
    fill(c, 'rgba(0,0,0,0.3)', 0, y + 2.4, w, 2);
  }
}

function oval(c: Brush, ink: string, x: number, y: number, rx: number, ry: number, turn = 0): void {
  c.fillStyle = ink;
  c.beginPath();
  c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  c.fill();
}

/** A roast duck on its hook: neck up, lacquered, shining on one side. */
export function duck(c: Brush, x: number, y: number, s: number): void {
  c.strokeStyle = '#c9ccd0';
  c.lineWidth = s * 0.06;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x, y + s * 0.3);
  c.stroke();
  c.strokeStyle = '#7e3412';
  c.lineWidth = s * 0.16;
  c.beginPath();
  c.moveTo(x, y + s * 0.26);
  c.quadraticCurveTo(x - s * 0.18, y + s * 0.5, x, y + s * 0.8);
  c.stroke();
  oval(c, '#7e3412', x + s * 0.05, y + s * 1.18, s * 0.36, s * 0.52);
  oval(c, '#a9481a', x, y + s * 1.15, s * 0.3, s * 0.46);
  oval(c, '#e08a3c', x - s * 0.11, y + s * 1.02, s * 0.08, s * 0.24, 0.15);
  oval(c, '#7e3412', x - s * 0.28, y + s * 1.6, s * 0.08, s * 0.2, 0.3);
  oval(c, '#7e3412', x + s * 0.28, y + s * 1.6, s * 0.08, s * 0.2, -0.3);
}

const VIEWS: Readonly<Record<Trade | 'press', Draw>> = Object.freeze({
  tea: (c, w, h, roll) => {
    room(c, w, h, '#e9c27c', '#8a5a2c');
    shelves(c, w, [24, 46, 68], '#5a3417');
    for (const y of [24, 46, 68])
      for (let x = 7; x < w - 4; x += 12.5) {
        const ink = choose(roll, ['#1b6b4a', RED, '#201a18', '#d9a441'], RED);
        fill(c, ink, x - 4.6, y - 15, 9.2, 15);
        fill(c, GOLD, x - 3.4, y - 10.5, 6.8, 6);
        oval(c, '#d9c08a', x, y - 15, 4.6, 1.7);
      }
    oval(c, '#6b2f1a', 60, 77, 9, 6);
    fill(c, '#6b2f1a', 67, 73, 9, 2.4);
  },
  herbs: (c, w, h, roll) => {
    room(c, w, h, '#d9a35c', '#6d3d1a');
    // The wall of small drawers, of which only one man knows what is in them.
    for (let y = 2; y < 44; y += 10.5)
      for (let x = 2; x < w - 4; x += 14) {
        fill(c, '#8a4f24', x, y, 12.6, 9.2);
        fill(c, '#f3e6c4', x + 3.4, y + 1.8, 5.8, 3.4);
        disc(c, GOLD, x + 6.3, y + 7.2, 0.9);
      }
    for (let x = 9; x < w; x += 18.4) {
      const ink = choose(roll, ['#b98a4e', '#6a3d25', '#c9a96b', '#a3402c', '#d9cdb0'], '#b98a4e');
      fill(c, '#dfe9ea', x - 7, 52, 14, 24);
      fill(c, ink, x - 6, 58, 12, 17);
      for (let i = 0; i < 8; i += 1) disc(c, '#00000033', x - 5 + roll() * 10, 60 + roll() * 13, 1.2); // prettier-ignore
      fill(c, RED, x - 7, 49, 14, 4);
    }
  },
  bakery: (c, w, h) => {
    room(c, w, h, '#ffe2a0', '#c98b45');
    shelves(c, w, [28, 53, 78], '#f3ead6');
    for (let x = 9; x < w; x += 15.6) {
      oval(c, '#b8661f', x, 23, 6.8, 5);
      oval(c, '#e79a3e', x, 21.6, 6, 3.8);
      oval(c, '#d59a55', x, 48, 6.6, 4.4);
      oval(c, '#ffd23f', x, 46.6, 5, 2.8);
      disc(c, '#8f4a1c', x, 71.5, 6);
      disc(c, '#c67a35', x, 70.8, 4.6);
      fill(c, '#8f4a1c', x - 2.6, 70.2, 5.2, 1.2);
    }
  },
  roast: (c, w, h) => {
    room(c, w, h, '#ffd58a', '#b0743a');
    fill(c, '#c9ccd0', 0, 5, w, 2.6);
    for (let i = 0; i < 6; i += 1) duck(c, 12 + i * 15.5, 6, 30);
    // A side of crackling pork, and two strips of the red one.
    fill(c, '#a1441d', 101, 10, 13, 44);
    fill(c, '#e2a35a', 101, 10, 4, 44);
    oval(c, '#b5261e', 119, 28, 2.8, 18);
    oval(c, '#7d1612', 124.5, 26, 2.4, 16);
    fill(c, '#d9dcdf', 0, 70, w, h - 70);
    fill(c, '#a9774a', 44, 66, 40, 6);
  },
  grocer: (c, w, h, roll) => {
    room(c, w, h, '#f6ecc8', '#7e8a58');
    shelves(c, w, [26, 52], '#6b6f5a');
    for (const y of [26, 52])
      for (let x = 5; x < w - 3; x += 8.4) {
        const high = 12 + roll() * 7;
        fill(c, choose(roll, [RED, GOLD, '#2f7a4f', '#2b5b9b', '#f3ead6', '#7a3b8f'], RED), x - 3.4, y - high, 6.8, high); // prettier-ignore
        fill(c, '#ffffffaa', x - 2.4, y - high * 0.6, 4.8, 3);
      }
    for (let x = 4; x < w; x += 7) {
      disc(c, ['#f08a1c', '#3f8f3b', '#e23a78', '#d9c23f'][Math.floor(x / 32) % 4] ?? RED, x, 73 + (x % 3), 5); // prettier-ignore
    }
    fill(c, '#6b4a2a', 0, 78, w, 6);
  },
  fish: (c, w, h, roll) => {
    room(c, w, h, '#d6f2f0', '#7fb3b8');
    fill(c, '#2f7f91', 4, 6, w - 8, 36);
    for (let i = 0; i < 12; i += 1) {
      const [x, y] = [12 + roll() * 104, 12 + roll() * 25];
      oval(c, i % 3 === 0 ? '#e2703a' : '#33454c', x, y, 6.6, 2.5);
      fill(c, i % 3 === 0 ? '#e2703a' : '#33454c', x + 5.4, y - 2.5, 3.4, 5);
    }
    fill(c, '#f2f8fa', 0, 50, w, 30);
    for (let x = 12; x < w; x += 21) {
      oval(c, '#8d9ba3', x, 60, 10, 3.6, 0.1);
      oval(c, '#dfe6e8', x, 61, 8, 1.8, 0.1);
      disc(c, '#201a18', x - 7, 59, 0.9);
      oval(c, '#c9482c', x + 4, 72, 5.4, 3.4);
      fill(c, '#c9482c', x - 4, 69, 5, 1.6);
    }
  },
  gifts: (c, w, h, roll) => {
    room(c, w, h, '#ffe3b0', '#a7683f');
    shelves(c, w, [27, 54, 80], '#7c211b');
    for (const y of [27, 54, 80])
      for (let x = 8; x < w; x += 16) {
        const kind = Math.floor(roll() * 4);
        if (kind === 0) {
          // The cat that waves.
          oval(c, '#f5ecd3', x, y - 6, 5, 6);
          disc(c, '#f5ecd3', x, y - 13, 4.4);
          fill(c, '#f5ecd3', x + 3.4, y - 19, 3, 9);
          fill(c, RED, x - 4, y - 10, 8, 1.8);
          disc(c, '#201a18', x - 1.6, y - 13.6, 0.7);
          disc(c, '#201a18', x + 1.6, y - 13.6, 0.7);
        } else if (kind === 1) {
          c.fillStyle = RED;
          c.beginPath();
          c.moveTo(x, y - 3);
          c.arc(x, y - 3, 13, Math.PI * 1.18, Math.PI * 1.82);
          c.fill();
          disc(c, GOLD, x, y - 11, 2.4);
        } else if (kind === 2) {
          oval(c, '#1b6b4a', x, y - 6, 5.6, 6);
          disc(c, '#e6bd9a', x, y - 13, 3.6);
          oval(c, '#d8b13a', x, y - 16, 6, 1.6);
        } else {
          fill(c, '#2b3a6a', x - 5, y - 14, 10, 14);
          fill(c, '#f5ecd3', x - 3.6, y - 9, 7.2, 4);
        }
      }
  },
  gold: (c, w, h) => {
    room(c, w, h, '#a3201a', '#5a0f0d');
    for (const y of [30, 60])
      for (let x = 14; x < w; x += 25) {
        // Necks of red velvet.
        oval(c, '#7c1613', x, y + 2, 10, 14);
        c.strokeStyle = '#ffd75e';
        c.lineWidth = 2;
        c.beginPath();
        c.arc(x, y - 6, 7, 0.2, Math.PI - 0.2);
        c.stroke();
        disc(c, x % 2 === 0 ? '#39a675' : '#ffe9a8', x, y + 3.4, 2.8);
      }
    for (let x = 6; x < w; x += 9) disc(c, x % 4 < 2 ? '#ffd75e' : '#39a675', x, 79, 2.6);
  },
  china: (c, w, h) => {
    room(c, w, h, '#f7e6c4', '#a88a68');
    shelves(c, w, [38, 80], '#6b4a2a');
    for (let x = 14; x < w; x += 25) {
      disc(c, '#f4f7fa', x, 23, 11);
      c.strokeStyle = '#2a55a5';
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(x, 23, 8.6, 0, 7);
      c.stroke();
      disc(c, '#2a55a5', x, 23, 3);
      oval(c, '#f4f7fa', x, 66, 8, 12);
      fill(c, '#f4f7fa', x - 3.4, 46, 6.8, 12);
      oval(c, '#2a55a5', x, 65, 4.6, 5);
      fill(c, '#2a55a5', x - 3.4, 49, 6.8, 1.8);
      fill(c, '#2a55a5', x - 7, 73, 14, 1.6);
    }
  },
  lanterns: (c, w, h) => {
    room(c, w, h, '#ffdf9a', '#a34a2a');
    for (let i = 0; i < 8; i += 1) {
      const [x, y] = [12 + i * 15, 16 + (i % 2) * 15];
      c.strokeStyle = '#201a18';
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, y);
      c.stroke();
      oval(c, i % 3 === 1 ? GOLD : '#e2321f', x, y, 7, 6);
      fill(c, '#ffe08a', x - 3, y - 7, 6, 1.6);
      fill(c, '#ffe08a', x - 1, y + 6, 2, 6);
    }
    for (const [x, ink] of [
      [30, '#2b7fb8'],
      [92, '#3f9a4d'],
    ] as const) {
      // prettier-ignore
      c.fillStyle = ink;
      c.beginPath();
      c.moveTo(x, 46);
      c.lineTo(x + 24, 60);
      c.lineTo(x, 78);
      c.lineTo(x - 24, 60);
      c.fill();
      disc(c, '#ffe08a', x - 7, 59, 3);
      disc(c, '#ffe08a', x + 7, 59, 3);
    }
  },
  hair: (c, w, h) => {
    room(c, w, h, '#eef3f4', '#9fb4b8');
    for (let x = 22; x < w; x += 42) {
      fill(c, '#bcd6dc', x - 14, 8, 28, 36);
      fill(c, '#201a18', x - 10, 50, 20, 18);
      fill(c, RED, x - 8, 46, 16, 14);
      fill(c, '#8b9396', x - 2, 68, 4, 12);
    }
    // The heads in the window, whose hair is from 1991.
    for (let x = 43; x < w; x += 42) {
      disc(c, '#2b1a14', x, 60, 8.6);
      oval(c, '#e6bd9a', x, 63, 5, 6.4);
      fill(c, '#e6bd9a', x - 2, 68, 4, 7);
    }
  },
  books: (c, w, h, roll) => {
    room(c, w, h, '#f3dfb4', '#7a5a38');
    shelves(c, w, [26, 53, 80], '#4f311b');
    for (const y of [26, 53, 80])
      for (let x = 1; x < w;) {
        const thick = 2.6 + roll() * 3;
        const high = 15 + roll() * 6;
        fill(c, choose(roll, [RED, '#1d3f7a', '#1b6b4a', GOLD, '#f3ead6', '#5a2a55', '#201a18'], RED), x, y - high, thick, high); // prettier-ignore
        fill(c, '#ffffff99', x + thick * 0.3, y - high + 3, thick * 0.4, high * 0.45);
        x += thick + 0.5;
      }
  },
  noodles: (c, w, h, roll) => {
    room(c, w, h, '#ffe6ae', '#b5713a');
    fill(c, '#d3d8da', 0, 56, w, 28);
    for (const x of [26, 98]) {
      fill(c, '#a7afb3', x - 15, 36, 30, 24);
      oval(c, '#eef2f3', x, 36, 15, 4);
      for (let i = 0; i < 7; i += 1) oval(c, '#ffffff66', x - 8 + roll() * 16, 30 - i * 4, 6 + i, 3); // prettier-ignore
    }
    oval(c, RED, 62, 60, 15, 9);
    oval(c, '#f3d58a', 62, 54, 15, 5);
    c.strokeStyle = '#fff3cf';
    c.lineWidth = 1.5;
    for (let i = 0; i < 9; i += 1) {
      c.beginPath();
      c.moveTo(52 + i * 2.4, 55);
      c.quadraticCurveTo(58 + i, 34, 60 + i * 0.6, 8);
      c.stroke();
    }
  },
  dining: (c, w, h) => {
    room(c, w, h, '#ffcf86', '#8c2f1e');
    fill(c, '#7c1613', 0, 0, w, 7);
    for (let x = 16; x < w; x += 32) {
      oval(c, '#ff5a36', x, 14, 7, 6);
      fill(c, '#ffe08a', x - 2.6, 7, 5.2, 2);
    }
    for (const x of [30, 96]) {
      oval(c, '#fbf6ea', x, 58, 25, 8);
      fill(c, '#e7dcc6', x - 21, 60, 42, 16);
      oval(c, '#d9b58a', x, 56, 9, 3);
      for (const d of [-16, 0, 16]) oval(c, '#ffffff', x + d, 58.5, 3.4, 1.4);
      for (const d of [-25, 25]) {
        disc(c, '#2b1a14', x + d, 38, 4.6);
        fill(c, d < 0 ? '#2b5b9b' : '#4a6b4e', x + d - 5.6, 43, 11.2, 21);
      }
    }
  },
  temple: (c, w, h) => {
    room(c, w, h, '#a3201a', '#4d0f0c');
    fill(c, GOLD, 34, 6, 60, 4);
    fill(c, '#6b130f', 38, 10, 52, 44);
    oval(c, '#ffd75e', 64, 40, 10, 14);
    disc(c, '#f0c89a', 64, 24, 5.4);
    fill(c, '#ffd75e', 57, 15, 14, 5);
    fill(c, '#5a2a18', 18, 56, 92, 12);
    for (const x of [28, 100]) {
      oval(c, '#ff5a36', x, 22, 8, 9);
      fill(c, '#ffe08a', x - 1, 31, 2, 9);
    }
    for (let x = 46; x <= 82; x += 6) {
      fill(c, '#d9b58a', x, 44, 1, 12);
      disc(c, '#ffb04a', x + 0.5, 44, 1.2);
    }
    for (const x of [30, 40, 88, 98]) disc(c, '#f08a1c', x, 53, 3.6);
  },
  woks: (c, w, h) => {
    room(c, w, h, '#eef0e6', '#8f978f');
    fill(c, '#6b6f73', 0, 6, w, 2);
    for (let x = 15; x < 90; x += 25) {
      disc(c, '#2b2e31', x, 24, 11.5);
      disc(c, '#4a5055', x - 1.4, 22.6, 8.6);
      fill(c, '#6b4a2a', x - 1.6, 34, 3.2, 14);
    }
    for (let x = 96; x < w; x += 15) {
      fill(c, '#d3dadd', x - 5.4, 12, 11, 17);
      fill(c, '#3a2a20', x - 1.6, 29, 3.2, 11);
    }
    shelves(c, w, [80], '#5a4a3a');
    for (let x = 16; x < w; x += 24) {
      fill(c, '#d9b06a', x - 10, 66, 20, 14);
      oval(c, '#ebca8c', x, 66, 10, 3);
      fill(c, '#b98a48', x - 10, 72, 20, 1.6);
    }
  },
  press: (c, w, h) => {
    // The round iron machine that bakes the cookies, and the woman who is faster than it.
    room(c, w, h, '#ffe0a0', '#8d6238');
    fill(c, '#5c6468', 6, 40, 72, 34);
    oval(c, '#7b858a', 42, 40, 36, 12);
    oval(c, '#4a5257', 42, 39, 27, 8);
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      oval(c, '#e6b35f', 42 + Math.cos(a) * 30, 39 + Math.sin(a) * 9.4, 4.6, 2);
    }
    disc(c, '#3a2a20', 100, 26, 8);
    oval(c, '#e6bd9a', 99, 29, 5.6, 6.6);
    fill(c, '#f5ecd3', 90, 18, 20, 5);
    fill(c, '#3f7a6a', 89, 38, 23, 30);
    fill(c, '#f5ecd3', 93, 44, 15, 24);
    fill(c, '#6b4a2a', 78, 66, 50, 18);
    for (let x = 83; x < 126; x += 7) disc(c, '#d9a24e', x, 65 - (x % 2) * 3, 4);
  },
});

/** The glass itself is part of it: a slanting light over everything, and the frame. */
export function drawView(c: Brush, trade: Trade | 'press', w: number, h: number): void {
  VIEWS[trade](c, w, h, dice(trade.length * 97 + trade.charCodeAt(0)));
  c.fillStyle = 'rgba(255,255,255,0.11)';
  c.beginPath();
  c.moveTo(w * 0.1, h);
  c.lineTo(w * 0.36, 0);
  c.lineTo(w * 0.52, 0);
  c.lineTo(w * 0.26, h);
  c.fill();
  fill(c, 'rgba(0,0,0,0.55)', 0, 0, w, 1.6);
  fill(c, 'rgba(0,0,0,0.35)', 0, h - 1.4, w, 1.4);
}
