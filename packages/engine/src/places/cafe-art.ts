/**
 * The pictures that belong to one café: its name, its menu, what hangs on its walls.
 *
 * One canvas with room for four cafés. A page is painted when its café comes near and painted
 * over when another needs it, so twelve cafés cost what four do and none of it is downloaded.
 * Whatever a plan does not draw itself is drawn here from its colours and its menu.
 */

import { CanvasTexture, SRGBColorSpace } from 'three';

import type { CafePlan } from './cafe-plan.js';
import { dice, disc, fill, HAND, pill, SANS, SERIF, street, write, type Brush } from './sheet.js';

export { choose, dice, disc, fill, HAND, pill, SANS, SERIF, write, type Brush } from './sheet.js';
export const MONO = "ui-monospace,'SF Mono',Menlo,Consolas,monospace";

const CANVAS_PX = 1024;
const PAGE_PX = 512;
export const ART_PAGES = 4;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
const box = (x: number, y: number, w: number, h: number): Box => Object.freeze({ x, y, w, h });

/** Where each picture is on a page, in pixels. The sizes are the shapes to draw them in. */
export const ART = Object.freeze({
  /** The name over the door. */
  fascia: box(0, 0, 512, 80),
  menu: box(0, 80, 256, 160),
  /** The room, as seen through its windows from the pavement. */
  window: box(256, 80, 256, 160),
  /** The street, as seen through the same windows from inside. */
  view: box(0, 240, 256, 160),
  mural: box(256, 240, 256, 160),
  /** The room through the open door. */
  doorway: box(0, 400, 64, 112),
  /** The sign on the bracket and the board on the pavement. */
  board: box(64, 400, 96, 112),
  poster: box(160, 400, 84, 112),
  posterTwo: box(244, 400, 84, 112),
  /** Whatever stands in a row on a shelf or in the case. */
  strip: box(328, 400, 184, 56),
  stripTwo: box(328, 456, 184, 56),
} satisfies Readonly<Record<string, Box>>);

export type ArtName = keyof typeof ART;

/** Draws one picture from its own top left corner. Cannot paint outside it. */
export type ArtPainter = (
  c: Brush,
  w: number,
  h: number,
  at: { readonly night: boolean; readonly plan: CafePlan },
) => void;

export const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

const LETTERS = Object.freeze({ hand: HAND, sans: SANS, serif: SERIF, mono: MONO });
export const fontOf = (plan: CafePlan): string => LETTERS[plan.front.lettering];

function cup(c: Brush, x: number, y: number, size: number, colour: string): void {
  pill(c, colour, x - size / 2, y - size * 0.4, size, size * 0.8, size * 0.2);
  c.strokeStyle = colour;
  c.lineWidth = size * 0.14;
  c.beginPath();
  c.arc(x + size * 0.55, y - size * 0.02, size * 0.22, -1.3, 1.3);
  c.stroke();
}

const fascia: ArtPainter = (c, w, h, { plan }) => {
  const { ink, ground } = plan.front.sign;
  fill(c, ground, 0, 0, w, h);
  fill(c, ink, 0, h - 4, w, 4);
  cup(c, 46, h / 2, 38, ink);
  write(c, plan.name, w / 2 + 28, h / 2, {
    font: `700 50px ${fontOf(plan)}`,
    colour: ink,
    align: 'center',
    max: w - 120,
  });
};

const menu: ArtPainter = (c, w, h, { plan }) => {
  fill(c, css(plan.front.trim), 0, 0, w, h);
  fill(c, '#1f2527', 5, 5, w - 10, h - 10);
  write(c, plan.name, w / 2, 21, {
    font: `700 20px ${fontOf(plan)}`,
    colour: '#fff4d9',
    align: 'center',
    max: w - 30,
  });
  const step = Math.min(20, (h - 48) / plan.menu.length);
  plan.menu.forEach(({ name, price }, i) => {
    const y = 46 + i * step;
    write(c, name, 16, y, { font: `600 13px ${SANS}`, colour: '#f3efe2', max: w - 66 });
    write(c, String(price), w - 16, y, {
      font: `700 13px ${SANS}`,
      colour: '#ffd27a',
      align: 'right',
    });
  });
};

const window: ArtPainter = (c, w, h, { plan }) => {
  const glow = c.createLinearGradient(0, 0, 0, h);
  glow.addColorStop(0, '#f3c98b');
  glow.addColorStop(1, '#8a5534');
  c.fillStyle = glow;
  c.fillRect(0, 0, w, h);
  c.globalAlpha = 0.45;
  fill(c, css(plan.front.body), 0, 0, w, h * 0.62);
  c.globalAlpha = 1;
  fill(c, '#1f2527', w * 0.34, 16, w * 0.34, 36);
  for (let i = 0; i < 4; i += 1) fill(c, '#e9e2d0', w * 0.38, 22 + i * 7, 40 + ((i * 17) % 26), 2);
  for (const x of [34, 128, 220]) {
    fill(c, '#2a2320', x, 0, 2, 24);
    disc(c, 'rgba(255,240,190,0.35)', x + 1, 32, 24);
    disc(c, '#fff3c4', x + 1, 30, 8);
  }
  for (const [x, coat, hair] of [
    [40, '#5a6ca0', '#3a2a22'],
    [118, '#a85f57', '#caa45a'],
    [208, '#6b9a72', '#241d1c'],
  ] as const) {
    pill(c, coat, x - 17, 80, 34, 44, 12);
    disc(c, '#d9a27c', x, 70, 10);
    disc(c, hair, x, 64, 10, 0.7);
  }
  fill(c, '#7a5334', 0, 112, w, 7);
  fill(c, '#4a3426', 0, 119, w, h - 119);
};

const doorway: ArtPainter = (c, w, h, { plan }) => {
  const wall = c.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, '#d9a868');
  wall.addColorStop(1, '#8a5534');
  c.fillStyle = wall;
  c.fillRect(0, 0, w, h);
  c.globalAlpha = 0.4;
  fill(c, css(plan.front.body), 0, 0, w, h * 0.6);
  c.globalAlpha = 1;
  // The floor runs away to the counter at the far end, with the menu lit above it.
  c.fillStyle = '#a87a52';
  c.beginPath();
  c.moveTo(0, h);
  c.lineTo(w, h);
  c.lineTo(w * 0.8, h * 0.62);
  c.lineTo(w * 0.2, h * 0.62);
  c.fill();
  fill(c, '#1f2527', w * 0.24, h * 0.26, w * 0.52, h * 0.15);
  for (let i = 0; i < 3; i += 1) fill(c, '#f3efe2', w * 0.3, h * 0.285 + i * 5, w * 0.32, 1.5);
  fill(c, '#6b4327', w * 0.16, h * 0.51, w * 0.68, h * 0.12);
  fill(c, '#f0e8d8', w * 0.14, h * 0.495, w * 0.72, h * 0.025);
  for (const x of [w * 0.3, w * 0.7]) {
    disc(c, 'rgba(255,240,190,0.4)', x, h * 0.15, 9);
    disc(c, '#fff3c4', x, h * 0.15, 3.5);
  }
};

const board: ArtPainter = (c, w, h, { plan }) => {
  const { ink, ground } = plan.front.sign;
  fill(c, ground, 0, 0, w, h);
  c.strokeStyle = ink;
  c.lineWidth = 3;
  c.strokeRect(5, 5, w - 10, h - 10);
  cup(c, w / 2 - 4, 36, 30, ink);
  const how = { colour: ink, align: 'center', max: w - 20 } as const;
  write(c, plan.name, w / 2, 70, { ...how, font: `700 17px ${fontOf(plan)}` });
  write(c, 'lattes $6', w / 2, 91, { ...how, font: `700 14px ${SANS}` });
};

const poster = (seed: number): ArtPainter => {
  return (c, w, h, { plan }) => {
    const { body, trim, door } = plan.front;
    fill(c, css(trim), 0, 0, w, h);
    const roll = dice(seed);
    for (let i = 0; i < 6; i += 1) {
      c.globalAlpha = 0.85;
      disc(c, css(i % 2 === 0 ? body : door), roll() * w, roll() * h * 0.7, 10 + roll() * 16);
    }
    c.globalAlpha = 1;
    write(c, plan.name, w / 2, h - 16, {
      font: `700 13px ${fontOf(plan)}`,
      colour: css(body),
      align: 'center',
      max: w - 12,
    });
  };
};

const mural: ArtPainter = (c, w, h, { plan }) => {
  const { body, trim, door } = plan.front;
  fill(c, css(trim), 0, 0, w, h);
  [body, door, body].forEach((hex, i) => {
    c.globalAlpha = 0.55 + i * 0.2;
    c.fillStyle = css(hex);
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) {
      c.lineTo(x, h * (0.42 + i * 0.18) + Math.sin(x * 0.026 + i * 2.1) * 16);
    }
    c.lineTo(w, h);
    c.fill();
  });
  c.globalAlpha = 1;
};

const strip = (seed: number): ArtPainter => {
  return (c, w, h) => {
    fill(c, '#f6ead2', 0, 0, w, h);
    const roll = dice(seed);
    for (let i = 0; i < 6; i += 1) {
      const x = 16 + i * 30;
      disc(c, 'rgba(90,52,28,0.25)', x, h - 9, 13, 0.35);
      disc(
        c,
        ['#c98a4b', '#b5703a', '#d9a55e'][Math.floor(roll() * 3)] ?? '#c98a4b',
        x,
        h - 18,
        12,
        0.75,
      );
      disc(c, 'rgba(255,236,200,0.6)', x - 3, h - 23, 5, 0.6);
    }
  };
};

/** Glass with nobody behind it: a counter in the dark, chairs up on it, the street in the pane. */
const unlit: ArtPainter = (c, w, h) => {
  const dark = c.createLinearGradient(0, 0, 0, h);
  dark.addColorStop(0, '#2b3440');
  dark.addColorStop(1, '#161a20');
  c.fillStyle = dark;
  c.fillRect(0, 0, w, h);
  const top = h * 0.68;
  for (let x = w * 0.14; x < w * 0.95; x += 48) {
    fill(c, '#12161b', x, top - 9, 22, 4);
    for (const leg of [2, 17]) fill(c, '#12161b', x + leg, top - 28, 3, 20);
  }
  fill(c, '#12161b', 0, top - 5, w, h - top + 5);
  c.fillStyle = 'rgba(190,210,230,0.09)';
  for (const [from, wide] of [
    [0.1, 0.16],
    [0.32, 0.05],
    [0.66, 0.22],
  ] as const) {
    c.beginPath();
    c.moveTo(w * (from + 0.14), 0);
    c.lineTo(w * (from + wide + 0.14), 0);
    c.lineTo(w * (from + wide - 0.06), h);
    c.lineTo(w * (from - 0.06), h);
    c.fill();
  }
};

const DRAWN: Readonly<Record<ArtName, ArtPainter>> = Object.freeze({
  fascia,
  menu,
  window,
  view: (c, w, h, { night }) => {
    street(night)(c, w, h);
  },
  mural,
  doorway,
  board,
  poster: poster(3),
  posterTwo: poster(17),
  strip: strip(5),
  stripTwo: strip(23),
});

/** Texture corners of a picture, pulled in so mip levels do not bleed the neighbour in. */
export function artUv(
  name: ArtName,
  page: number,
): { readonly u0: number; readonly v0: number; readonly u1: number; readonly v1: number } {
  const { x, y, w, h } = ART[name];
  const left = (page % 2) * PAGE_PX + x;
  const top = Math.floor(page / 2) * PAGE_PX + y;
  return {
    u0: (left + 1) / CANVAS_PX,
    u1: (left + w - 1) / CANVAS_PX,
    v0: 1 - (top + h - 1) / CANVAS_PX,
    v1: 1 - (top + 1) / CANVAS_PX,
  };
}

export interface CafeSheet {
  readonly texture: CanvasTexture;
  /**
   * Paints a café onto a page. The same café at the same time of day is left alone. One that is
   * shut has nobody behind its glass.
   */
  paint(page: number, plan: CafePlan, night: boolean, shut?: boolean): void;
  dispose(): void;
}

export function createCafeSheet(): CafeSheet {
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_PX;
  canvas.height = CANVAS_PX;
  const c = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.name = 'cafe-sheet';
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const shown: string[] = [];
  return {
    texture,
    paint(page, plan, night, shut = false): void {
      const wanted = `${plan.id}${night ? ' at night' : ''}${shut ? ', shut' : ''}`;
      if (c === null || shown[page] === wanted) return;
      shown[page] = wanted;
      for (const name of Object.keys(ART) as ArtName[]) {
        const { x, y, w, h } = ART[name];
        c.save();
        c.beginPath();
        c.rect((page % 2) * PAGE_PX + x, Math.floor(page / 2) * PAGE_PX + y, w, h);
        c.clip();
        c.translate((page % 2) * PAGE_PX + x, Math.floor(page / 2) * PAGE_PX + y);
        const drawn = shut && (name === 'window' || name === 'doorway') ? unlit : undefined;
        (drawn ?? plan.art?.[name] ?? DRAWN[name])(c, w, h, { night, plan });
        c.restore();
      }
      texture.needsUpdate = true;
    },
    dispose(): void {
      texture.dispose();
    },
  };
}
