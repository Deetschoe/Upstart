/**
 * The Bike Kitchen from Florida Street: two glazed roll-up doors in a brick wall, the name rolled
 * on over them, and a bicycle on the roof edge that nobody has come back for.
 */

import { DOOR_H, DOOR_W } from '../places/door-leaf.js';
import type { Paint, PlaceBuilder } from '../places/place-builder.js';
import type { OwnFront } from '../places/shopfronts.js';
import { strut } from '../sights/shapes.js';
import { CREAM, ORANGE, TEAL } from './art.js';
import { bicycle, wheel } from './bicycle.js';
import { KITCHEN_FRONT_M, KITCHEN_RACK } from './site.js';

export const FRONT_COLOURS = Object.freeze({ body: 0xa65f45, trim: TEAL, door: ORANGE });

const W = KITCHEN_FRONT_M;
const FOOTING = 0.7;
const DEEP = 0.24;
const TOP = 4.35;
const GATE = Object.freeze({ low: 0.08, high: 2.86, from: 0.95, to: 3.95, rows: 5, across: 4 });

const STEEL: Paint = { hex: 0x33383c };

/** A roll-up door, down, with panes in all but its bottom row. */
function gate(b: PlaceBuilder, side: 1 | -1): void {
  const { low, high, from, to, rows, across } = GATE;
  const x = (side * (from + to)) / 2;
  const wide = to - from;
  const row = (high - low) / rows;
  const face = DEEP / 2 + 0.03;
  b.box(x, -FOOTING, DEEP, wide, FOOTING + low + 0.02, 0.1, { hex: 0x8c877d });
  b.box(x, low, face, wide, row, 0.06, { hex: TEAL });
  b.box(x, low + row * 0.42, face + 0.03, wide - 0.3, 0.05, 0.03, { hex: 0x2c747c });
  b.shining(() => {
    const y = low + row;
    b.quad(
      [x - wide / 2, y, face],
      [x + wide / 2, y, face],
      [x + wide / 2, high, face],
      [x - wide / 2, high, face],
      { art: 'window', glow: 1 },
      side > 0 ? [0, 0.05, 1, 1] : [1, 0.05, 0, 1],
    );
  });
  for (let i = 1; i <= rows; i += 1) {
    b.box(x, low + row * i - 0.03, face + 0.025, wide, 0.06, 0.05, { hex: TEAL });
  }
  for (let i = 1; i < across; i += 1) {
    b.box(x - wide / 2 + (wide * i) / across, low + row, face + 0.02, 0.05, high - low - row, 0.04, { hex: TEAL }); // prettier-ignore
  }
  // The rails it runs in, and the drum it goes round.
  for (const edge of [from - 0.04, to + 0.04]) {
    b.box(side * edge, -FOOTING, DEEP, 0.1, high + FOOTING, 0.14, STEEL);
  }
  b.box(x, high, DEEP + 0.02, wide + 0.2, 0.3, 0.3, STEEL);
}

function front(b: PlaceBuilder, doorway: () => void): void {
  b.flush = true;
  const brick: Paint = { region: 'brick', hex: 0xe0b49c };
  b.box(0, -FOOTING, 0, W, TOP + FOOTING, DEEP, { hex: FRONT_COLOURS.body });
  // The brick is only where brick can be seen: over the doors, between them and at the ends.
  b.tiledPanel(0, 3.16, DEEP / 2 + 0.01, W, TOP - 3.16, 1, brick);
  for (const side of [-1, 1]) {
    b.tiledPanel(side * (W / 2 - 0.13), 0, DEEP / 2 + 0.01, 0.26, 3.16, 1, brick);
    b.tiledPanel(side * 0.76, 0, DEEP / 2 + 0.01, 0.32, 3.16, 1, brick);
  }
  gate(b, 1);
  gate(b, -1);

  doorway();
  for (const side of [-1, 1]) {
    b.box(side * (DOOR_W / 2 + 0.07), -FOOTING, DEEP, 0.14, DOOR_H + FOOTING, 0.16, { hex: TEAL });
  }
  b.box(0, DOOR_H, DEEP, DOOR_W + 0.28, 0.16, 0.18, { hex: TEAL });
  b.tiledPanel(0, DOOR_H + 0.16, DEEP / 2 + 0.012, DOOR_W + 0.3, 3.16 - DOOR_H - 0.16, 1, brick);
  b.box(0, -FOOTING, 1, W, FOOTING + 0.015, 1.8, { hex: 0xa39d92 });
  b.box(0, TOP, DEEP * 0.6, W + 0.1, 0.12, 0.36, { hex: 0x8c877d });

  b.box(0, 3.3, DEEP, 5.62, 0.94, 0.08, { hex: 0x2f2a26 });
  b.shining(() => {
    b.panel(0, 3.34, DEEP + 0.05, 5.5, 0.86, { art: 'fascia', glow: 1 });
    for (const x of [-1.9, 1.9]) b.box(x, 4.3, DEEP + 0.36, 0.26, 0.05, 0.16, { hex: 0xffe9b8, glow: 1.2 }); // prettier-ignore
  });
  for (const x of [-1.9, 1.9]) b.box(x, 4.35, DEEP + 0.22, 0.32, 0.06, 0.42, STEEL);

  // Free, over each of the free ones.
  for (const { alongM } of KITCHEN_RACK) {
    b.box(alongM, 1.62, DEEP + 0.05, 0.54, 0.64, 0.03, { hex: 0x7c5a38 }, { art: 'board' });
  }
  b.flush = false;

  // Lost property, on the roof edge.
  b.at(0.1, TOP + 0.47, 0.12, Math.PI / 2, () => {
    bicycle(b, { hex: ORANGE, sides: 12 });
  });
  for (const x of [-0.4, 0.64]) strut(b, [x, TOP + 0.1, 0.12], [x, TOP + 0.5, 0.12], 0.03, STEEL);
  // And rims, for those who cannot read.
  for (const [x, hex] of [
    [-3.62, CREAM],
    [3.62, 0xd8b23c],
  ] as const) {
    b.at(x, 3.77, DEEP + 0.02, Math.PI / 2, () => {
      wheel(b, [0, 0, 0], 0.36, hex, 12);
    });
  }
}

export const KITCHEN_OWN_FRONT: OwnFront = Object.freeze({
  build: front,
  standing: Object.freeze([]),
});
