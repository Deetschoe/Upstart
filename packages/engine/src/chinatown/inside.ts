/** What the rooms behind Chinatown's fronts have in common: their signs, their tables, their ducks. */

import { css, fill, SANS, write, type ArtPainter } from '../places/cafe-art.js';
import type { PlaceBuilder } from '../places/place-builder.js';
import type { RoomKit } from '../places/room-kit.js';
import { ball, strut } from '../sights/shapes.js';
import { KAI } from './letters.js';

export const [RED, GOLD, CREAM, INK] = [0xb3261d, 0xf0bd3c, 0xf7eed8, 0x241a16];
const DARK = 0x3a2018;

/** The name twice, as over every door here: brushed, and for whoever cannot read that. */
export const signOf = (zh: string): ArtPainter => {
  return (c, w, h, { plan }) => {
    const { ink, ground } = plan.front.sign;
    fill(c, ground, 0, 0, w, h);
    c.strokeStyle = ink;
    c.lineWidth = 2;
    c.strokeRect(4, 4, w - 8, h - 8);
    const wide = Math.min(290, [...zh].length * 58);
    write(c, zh, 18 + wide / 2, h / 2 + 2, { font: `700 56px ${KAI}`, colour: ink, align: 'center', max: wide }); // prettier-ignore
    write(c, plan.name.toUpperCase(), (w + 18 + wide) / 2, h / 2 + 1, { font: `800 30px ${SANS}`, colour: ink, align: 'center', max: w - wide - 44 }); // prettier-ignore
  };
};

/** What there is today, on strips of paper up the wall. The menu for those who can read it. */
export const slips = (
  dishes: readonly string[],
  ground = '#f8e9c0',
  ink = '#b3261d',
): ArtPainter => {
  // prettier-ignore
  return (c, w, h) => {
    fill(c, '#8a5a34', 0, 0, w, h);
    const step = w / dishes.length;
    dishes.forEach((dish, i) => {
      fill(c, i % 3 === 1 ? ink : ground, i * step + 1.5, 1.5 + (i % 2) * 2, step - 3, h - 5);
      const signs = [...dish];
      const each = (h - 10) / signs.length;
      signs.forEach((sign, k) => {
        write(c, sign, (i + 0.5) * step, 6 + each * (k + 0.5) + (i % 2), { font: `700 ${String(Math.min(step - 4, each))}px ${KAI}`, colour: i % 3 === 1 ? '#f7d774' : '#2a1712', align: 'center', max: step }); // prettier-ignore
      });
    });
  };
};

/** Four big characters on a board, with a frame of gold: the same thing in every such room. */
export const banner = (zh: string, ground: number, ink: string): ArtPainter => {
  return (c, w, h) => {
    fill(c, css(ground), 0, 0, w, h);
    c.strokeStyle = ink;
    c.lineWidth = 3;
    c.strokeRect(5, 5, w - 10, h - 10);
    const signs = [...zh];
    const step = (w - 20) / signs.length;
    signs.forEach((sign, i) => { write(c, sign, 10 + (i + 0.5) * step, h / 2 + 2, { font: `700 ${String(Math.min(step * 0.96, h * 0.7))}px ${KAI}`, colour: ink, align: 'center', max: step }); }); // prettier-ignore
  };
};

/** A roast duck on its hook, which is at `y`. It hangs 0.72 m down from there. */
export function hangDuck(b: PlaceBuilder, x: number, y: number, z: number, hex = 0xa8481a): void {
  const skin = { hex };
  const dark = { hex: 0x7c2f12 };
  strut(b, [x, y, z], [x, y - 0.14, z], 0.012, { hex: 0xb4bcc0 }, 3);
  ball(b, x + 0.03, y - 0.13, z + 0.02, [0.034, 0.03, 0.05], dark, 6, 4);
  b.tin(x, y - 0.33, z, 0.05, 0.024, 0.2, skin, { sides: 7, top: null });
  b.tin(x, y - 0.42, z, 0.1, 0.05, 0.09, skin, { sides: 8, top: null });
  b.tin(x, y - 0.58, z, 0.112, 0.1, 0.16, { hex: 0xb9561f }, { sides: 8, top: null });
  b.tin(x, y - 0.66, z, 0.035, 0.112, 0.08, dark, { sides: 8, top: null });
  for (const side of [-1, 1]) {
    strut(b, [x + side * 0.09, y - 0.42, z], [x + side * 0.12, y - 0.56, z + 0.04], 0.034, dark, 3);
    strut(b, [x + side * 0.055, y - 0.6, z], [x + side * 0.05, y - 0.72, z], 0.026, skin, 3);
  }
}

/** Round, for more people than fit, with the glass in the middle that turns. */
export function roundTable(
  kit: RoomKit,
  x: number,
  z: number,
  how: {
    readonly cloth: number;
    readonly chair: number;
    readonly n?: number;
    readonly turn?: number;
  },
): void {
  // prettier-ignore
  const { b } = kit;
  const { cloth, chair, n = 6, turn = 0 } = how;
  b.tin(x, 0.3, z, 0.66, 0.62, 0.42, { hex: cloth }, { sides: 16, top: null });
  b.tin(x, 0, z, 0.3, 0.09, 0.3, { hex: DARK }, { sides: 8, top: null });
  b.tin(x, 0.72, z, 0.63, 0.63, 0.035, { hex: cloth }, { sides: 18 });
  b.tin(x, 0.755, z, 0.27, 0.27, 0.018, { hex: 0xcfe4e2 }, { sides: 16 });
  b.tin(x, 0.773, z, 0.05, 0.06, 0.09, { hex: 0xfaf6ea }, { sides: 8, top: { hex: RED } });
  kit.solid(x - 0.5, z - 0.5, x + 0.5, z + 0.5, 0.76);
  kit.tableTop(x, 0.757, z, 1.02, 1.02);
  for (let i = 0; i < n; i += 1) {
    const at = turn + (i / n) * Math.PI * 2;
    kit.chair(x + Math.sin(at) * 0.86, z + Math.cos(at) * 0.86, at + Math.PI, chair);
  }
}

/** A lantern on a cord from the ceiling, its middle at `y`. */
export function lantern(
  kit: RoomKit,
  x: number,
  y: number,
  z: number,
  r = 0.2,
  hex = 0xe0301f,
): void {
  // prettier-ignore
  const { b } = kit;
  const light = { hex, glow: 1.05 };
  const gold = { hex: GOLD };
  kit.hung.push({ x, y, z });
  b.box(x, y + r * 0.8, z, 0.014, kit.plan.size.height - y - r * 0.8, 0.014, { hex: DARK });
  b.tin(x, y + r * 0.72, z, r * 0.5, r * 0.5, r * 0.16, gold, { sides: 8 });
  b.tin(x, y, z, r * 1.08, r * 0.55, r * 0.72, light, { sides: 10, top: null });
  b.tin(x, y - r * 0.72, z, r * 0.55, r * 1.08, r * 0.72, light, { sides: 10, top: null });
  b.tin(x, y - r * 0.88, z, r * 0.5, r * 0.5, r * 0.16, gold, { sides: 8, under: { hex: 0xffd9a0, glow: 1.2 } }); // prettier-ignore
  b.tin(x, y - r * 1.8, z, r * 0.12, r * 0.05, r * 0.9, { hex: RED }, { sides: 5 });
}

/** Woodwork with holes in it, on the wall being worked on or free in the room. */
export function lattice(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  hex: number,
): void {
  // prettier-ignore
  const wood = { hex };
  for (const side of [-1, 1]) {
    b.box(x + (side * (w - 0.05)) / 2, y, z, 0.05, h, 0.05, wood);
    b.box(x, side < 0 ? y : y + h - 0.05, z, w, 0.05, 0.05, wood);
  }
  const across = Math.max(1, Math.round(w / 0.3));
  for (let i = 1; i < across; i += 1) b.box(x + (i / across - 0.5) * w, y, z, 0.022, h, 0.022, wood); // prettier-ignore
  const up = Math.max(1, Math.round(h / 0.3));
  for (let i = 1; i < up; i += 1) b.box(x, y + (i / up) * h, z, w, 0.022, 0.022, wood);
  b.box(x, y + h / 2 - 0.09, z, 0.18, 0.18, 0.03, wood);
}
