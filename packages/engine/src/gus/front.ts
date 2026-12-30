/**
 * Gus's from the pavement: fourteen metres of glass under one green and white awning, and what is
 * too expensive to be let inside standing out in front in crates.
 *
 * The street climbs along it. The building does not, so everything on the pavement asks
 * `pavementAt` how high it stands.
 */

import { DOOR_H, DOOR_W } from '../places/door-leaf.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import type { OwnFront } from '../places/shopfronts.js';
import { ball } from '../sights/shapes.js';
import { priceSign, type Pile } from './art.js';
import { DOG, dogLooks, dogsBody, dogsHead, DOGS_HEAD_AT } from './dog.js';
import { bucket, crate, DARK_WOOD, FRUITS, WOOD, type Fruit } from './produce.js';
import { GUS_FRONT, pavementAt } from './site.js';

export const FRONT_COLOURS = Object.freeze({ body: 0xf1ead9, trim: 0x24523f, door: 0xb8452f });
const STRIPE = Object.freeze([0x2f6b50, 0xf7f3e6] as const);

const W = GUS_FRONT.widthM;
const FOOTING = 0.7;
const DEEP = 0.24;
const GLASS = Object.freeze({ low: 0.62, high: 2.72 });
const TOP = 4;
const AWNING = Object.freeze({ high: 2.92, low: 2.42, near: 0.26, far: 1.36, hem: 0.2 });

function wall(b: PlaceBuilder): void {
  const body: Paint = { hex: FRONT_COLOURS.body };
  const trim: Paint = { hex: FRONT_COLOURS.trim };
  b.box(0, -FOOTING, 0, W, TOP + FOOTING, DEEP, body);
  const from = DOOR_W / 2 + 0.2;
  const to = W / 2 - 0.34;
  const across = (to - from) / 2;
  const face = DEEP / 2 + 0.03;
  for (const side of [-1, 1]) {
    b.box(side * (W / 2 - 0.17), -FOOTING, DEEP, 0.34, TOP + FOOTING, 0.2, trim);
    b.box(side * (DOOR_W / 2 + 0.1), -FOOTING, DEEP, 0.18, GLASS.high + FOOTING, 0.16, trim);
    const middle = side * ((from + to) / 2);
    // Reclaimed boards under the glass. They say from where, if asked.
    b.box(middle, -FOOTING, DEEP, to - from, GLASS.low + FOOTING, 0.12, { region: 'wood', hex: 0xc69764 }); // prettier-ignore
    b.box(middle, GLASS.low - 0.04, DEEP + 0.03, to - from + 0.04, 0.08, 0.24, trim);
    b.box(middle, GLASS.high, DEEP, to - from + 0.04, 0.1, 0.16, trim);
    for (const half of [0, 1]) {
      const x = side * (from + across * (half + 0.5));
      b.shining(() => {
        b.quad(
          [x - across / 2, GLASS.low, face],
          [x + across / 2, GLASS.low, face],
          [x + across / 2, GLASS.high, face],
          [x - across / 2, GLASS.high, face],
          { art: 'window', glow: 1 },
          // The other way about next door, or it is the same shopper four times in a row.
          half === (side > 0 ? 0 : 1) ? [0, 0, 1, 1] : [1, 0, 0, 1],
        );
      });
      b.panel(x, GLASS.low, face + 0.05, 0.05, GLASS.high - GLASS.low, trim);
    }
    b.box(middle, GLASS.low, face + 0.03, 0.12, GLASS.high - GLASS.low, 0.1, trim);
    b.panel(middle, GLASS.high - 0.46, face + 0.045, to - from, 0.045, trim);
  }
  b.box(0, DOOR_H, face + 0.02, DOOR_W, GLASS.high + 0.1 - DOOR_H, 0.1, body);
  b.box(0, -FOOTING, DEEP + 0.25, DOOR_W + 0.5, FOOTING + 0.03, 0.7, { hex: 0x8f8a80 });
  b.box(0, -FOOTING, 1, DOOR_W + 1, FOOTING + 0.02, 1.6, { hex: 0xa39d92 });
  b.box(0, TOP, DEEP + 0.03, W + 0.12, 0.1, 0.4, trim);

  // The name, and lamps on arms that look down at it.
  const [signW, signH] = [5.3, 0.83];
  b.box(0, 3.06, DEEP, signW + 0.14, signH + 0.1, 0.14, trim);
  b.shining(() => {
    b.panel(0, 3.11, DEEP + 0.075, signW, signH, { art: 'fascia', glow: 1 });
    for (const x of [-1.8, 0, 1.8]) {
      b.box(x, TOP - 0.02, DEEP + 0.3, 0.2, 0.05, 0.14, { hex: 0xffe9b8, glow: 1.2 });
    }
  });
  for (const x of [-1.8, 0, 1.8]) b.box(x, TOP + 0.03, DEEP + 0.2, 0.24, 0.05, 0.34, { hex: 0x2c2a2b }); // prettier-ignore
}

function awning(b: PlaceBuilder): void {
  const { high, low, near, far, hem } = AWNING;
  const count = 27;
  const step = (W - 0.1) / count;
  for (let i = 0; i < count; i += 1) {
    const x0 = -(W - 0.1) / 2 + i * step;
    const x1 = x0 + step;
    const hex = STRIPE[i % 2] ?? STRIPE[0];
    b.quad([x0, low, far], [x1, low, far], [x1, high, near], [x0, high, near], { hex });
    // A scalloped hem, two cuts to a stripe.
    b.quad([x0, low - hem * 0.55, far], [x1, low - hem * 0.55, far], [x1, low, far], [x0, low, far], { hex }); // prettier-ignore
    b.triangle([(x0 + x1) / 2, low - hem, far], [x1, low - hem * 0.55, far], [x0, low - hem * 0.55, far], { hex }); // prettier-ignore
  }
  // The ends, seen along the street.
  for (const side of [-1, 1]) {
    const x = side * (W / 2 - 0.05);
    const ends = [[x, low, far], [x, low, near], [x, high, near]] as const; // prettier-ignore
    b.triangle(ends[0], ends[1], ends[2], { hex: STRIPE[0] });
    b.triangle(ends[1], ends[0], ends[2], { hex: STRIPE[0] });
  }
}

interface Stand {
  readonly along: number;
  readonly fruit: Fruit;
  readonly price: Pile;
}

const PAVED_M = 1.32;
const FLAGS = 7;
const JOINT_M = 0.03;
/** As grey as the city's own, in both looks. */
const FLAG_HEXES: readonly number[] = Object.freeze([0xada79f, 0xa49e97, 0xb3ada4]);
const CRATE_W = 0.98;
const CRATE_OUT = 0.68;
const STANDS: readonly Stand[] = Object.freeze([
  { along: -6.05, fruit: FRUITS.artichoke, price: 'artichokes' },
  { along: -5, fruit: FRUITS.lemon, price: 'lemons' },
  { along: -3.95, fruit: FRUITS.apple, price: 'apples' },
  { along: 3.3, fruit: FRUITS.orange, price: 'oranges' },
  { along: 4.35, fruit: FRUITS.plum, price: 'plums' },
  { along: 5.4, fruit: FRUITS.pear, price: 'pears' },
]);
const BUCKETS: readonly { readonly along: number; readonly out: number }[] = Object.freeze([
  { along: -1.75, out: 0.62 },
  { along: -2.25, out: 0.86 },
  { along: -2.75, out: 0.6 },
]);

function pavement(b: PlaceBuilder): void {
  // His own flags, up to where the city's begin: the road shows through between them and the wall.
  const at = (x: number, z: number): Point => [x, pavementAt(x) + 0.012, z];
  const strip = (from: number, to: number, hex: number): void => {
    b.quad(at(from, PAVED_M), at(to, PAVED_M), at(to, DEEP / 2), at(from, DEEP / 2), { hex });
  };
  const flagM = W / FLAGS;
  for (let n = 0; n < FLAGS; n++) {
    const from = -W / 2 + n * flagM;
    strip(from, from + JOINT_M, 0x77716c);
    strip(from + JOINT_M, from + flagM, FLAG_HEXES[(n * 2) % FLAG_HEXES.length] ?? 0xada79f);
  }
  STANDS.forEach(({ along, fruit, price }, n) => {
    b.at(along, pavementAt(along), CRATE_OUT, 0, () => {
      // A trestle: two ends and a board.
      for (const x of [-0.4, 0.4]) b.box(x, -0.06, 0, 0.06, 0.5, 0.34, { hex: DARK_WOOD });
      b.at(0, 0.44, 0, 0, () => {
        crate(b, fruit, CRATE_W, 4, 3, n);
      });
      b.shining(() => {
        b.at(0, 0.84, -0.2, 0, () => {
          priceSign(b, price, 0.24);
        });
      });
    });
  });
  BUCKETS.forEach(({ along, out }, n) => {
    bucket(b, along, pavementAt(along), out, n + (n === 2 ? 1 : 0), 5);
  });
  b.shining(() => {
    b.at(-2.25, pavementAt(-2.25) + 0.02, 1.16, 0, () => {
      priceSign(b, 'flowers', 0.26);
    });
    // The dog's water, which is not free either.
    b.at(DOG.along + 0.62, pavementAt(DOG.along) + 0.02, 1.3, -0.25, () => {
      priceSign(b, 'water', 0.2);
    });
  });
  b.at(DOG.along + 0.55, pavementAt(DOG.along), 1.05, 0, () => {
    b.tin(0, 0, 0, 0.13, 0.11, 0.07, { hex: 0xf4efe2 }, { sides: 8, top: { hex: 0x7fc0dc } });
  });
  // One pumpkin by the door, and there will not be another.
  ball(b, -1.28, pavementAt(-1.28) + 0.14, 0.62, [0.21, 0.15, 0.21], { hex: 0xdf7a26 }, 8, 4);
  b.box(-1.28, pavementAt(-1.28) + 0.27, 0.62, 0.04, 0.08, 0.04, { hex: 0x5f7a36 });
}

/** Across the pavement at the uphill end: from along the street it is all there is to see. */
function hangingBoard(b: PlaceBuilder): void {
  b.at(W / 2 - 0.2, 0, DEEP + 0.1, 0, () => {
    const [wide, tall, low, middle] = [0.9, 1.05, 2.98, 0.62];
    b.box(0, low + tall, middle / 2, 0.05, 0.05, middle + 0.9, { hex: 0x2c2a2b });
    b.box(0, low - 0.03, middle, 0.08, tall + 0.06, wide + 0.06, { hex: WOOD });
    b.shining(() => {
      for (const yaw of [Math.PI / 2, -Math.PI / 2]) {
        b.at(0, 0, middle, yaw, () => {
          b.panel(0, low, 0.045, wide, tall, { art: 'board', glow: 1 });
        });
      }
    });
  });
}

export const GUS_OWN_FRONT: OwnFront = Object.freeze({
  build: (b: PlaceBuilder, doorway: () => void): void => {
    b.flush = true;
    wall(b);
    pavement(b);
    b.flush = false;
    doorway();
    awning(b);
    hangingBoard(b);
    dogsBody(b);
  },
  standing: Object.freeze([
    ...STANDS.map(({ along }) => ({ alongM: along, outM: CRATE_OUT, halfM: 0.45, tallM: 1 })),
    ...BUCKETS.map(({ along, out }) => ({ alongM: along, outM: out, halfM: 0.17, tallM: 0.6 })),
    { alongM: -1.28, outM: 0.62, halfM: 0.2, tallM: 0.3 },
    { alongM: DOG.along, outM: DOG.out, halfM: 0.25, tallM: 0.8 },
  ]),
  moving: Object.freeze({
    at: DOGS_HEAD_AT,
    build: dogsHead,
    turn: dogLooks,
  }),
});
