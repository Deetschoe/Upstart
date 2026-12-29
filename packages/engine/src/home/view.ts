/**
 * What is outside the bay window: the other side of the street, the hills over its roofs, and
 * the sky of the hour. Near enough that it slides past the frame as one walks by it.
 *
 * Coordinates are the room's: the window looks along +z, and y = 0 is the floor upstairs.
 */

import type { PlaceBuilder } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';

/** The hours that look different from up here. */
export type Hour = 'morning' | 'day' | 'dusk' | 'night';

/** @param night How dark the sky is, `0`–`1`, as the city's own windows go by. */
export function hourOf(clockMinutes: number, night: number): Hour {
  if (night > 0.5) return 'night';
  const isLate = clockMinutes >= 13 * 60;
  if (night > 0.04) return isLate ? 'dusk' : 'morning';
  return clockMinutes < 10 * 60 + 30 ? 'morning' : 'day';
}

interface Air {
  /** From the horizon up. */
  readonly sky: readonly [number, number, number, number];
  readonly hill: readonly [number, number];
  /** Multiplies the colour of a wall in the open. */
  readonly wall: number;
  readonly tint: readonly [number, number, number];
  readonly road: number;
  readonly pavement: number;
  readonly leaf: readonly [number, number];
  readonly glass: number;
  /** How many of the windows have a lamp on. */
  readonly lit: number;
}
const AIRS: Readonly<Record<Hour, Air>> = Object.freeze({
  morning: {
    sky: [0xfff0d2, 0xf3ead8, 0xc9e2ee, 0x9ccbe6],
    hill: [0x8ea59a, 0x74907f],
    wall: 1.06,
    tint: [1.06, 0.98, 0.86],
    road: 0x7d7f84,
    pavement: 0xc6bfb1,
    leaf: [0x7fae5c, 0x5d8f4c],
    glass: 0xffe3a6,
    lit: 0.55,
  },
  day: {
    sky: [0xe6f1f4, 0xc6e2f0, 0x9fcfea, 0x77b7e2],
    hill: [0x86a18e, 0x6c8d74],
    wall: 1,
    tint: [1, 1, 1],
    road: 0x74777d,
    pavement: 0xbfbbb0,
    leaf: [0x6fa857, 0x4f8848],
    glass: 0x7f9cad,
    lit: 0,
  },
  dusk: {
    sky: [0xffb36b, 0xf58f73, 0xa987a8, 0x5f6b9c],
    hill: [0x5b4c66, 0x473f59],
    wall: 0.62,
    tint: [1.05, 0.84, 0.88],
    road: 0x4a4a58,
    pavement: 0x7c7078,
    leaf: [0x4f6a4b, 0x3b5444],
    glass: 0xffc873,
    lit: 0.5,
  },
  night: {
    sky: [0x4a3f57, 0x2c2d4c, 0x1a2140, 0x111730],
    hill: [0x1d2036, 0x171a2e],
    wall: 0.27,
    tint: [0.86, 0.9, 1.25],
    road: 0x20232f,
    pavement: 0x34353f,
    leaf: [0x25392f, 0x1c2d2a],
    glass: 0xffc873,
    lit: 0.45,
  },
});

/** Below the floor of the flat, and how far it is across. */
const STREET_Y = -7.1;
const NEAR_KERB = 12.2;
const FAR_KERB = 25.6;
const FRONTS = 29.6;
const SKY_Z = 47;

const HOUSES = Object.freeze([
  { w: 7.6, h: 11.4, hex: 0xe8c07a, bays: 2 },
  { w: 8.6, h: 9.1, hex: 0x9cc4c4, bays: 1 },
  { w: 7.4, h: 12.2, hex: 0xe9e1d0, bays: 2 },
  { w: 9.4, h: 10.6, hex: 0xc97b62, bays: 2 },
  { w: 7.2, h: 11.8, hex: 0x8fae8a, bays: 1 },
  { w: 8.8, h: 8.4, hex: 0xd9b7a8, bays: 2 },
  { w: 7.8, h: 12, hex: 0x8a9dc0, bays: 2 },
  { w: 8.2, h: 10.2, hex: 0xe6d49a, bays: 1 },
]);
const SHOPS = Object.freeze([0xc8453a, 0x2f6f66, 0xe0a030, 0x35507c, 0x7a4a7c, 0xd96a3c]);

export function addView(b: PlaceBuilder, hour: Hour): void {
  const air = AIRS[hour];
  const random = dice(1213);
  const dark = hour === 'night' || hour === 'dusk';
  const shade = (hex: number, by = 1): number => {
    const channel = (at: number, i: 0 | 1 | 2): number =>
      Math.min(255, Math.round(((hex >> at) & 255) * air.wall * air.tint[i] * by));
    return (channel(16, 0) << 16) | (channel(8, 1) << 8) | channel(0, 2);
  };
  const flat = (hex: number, glow = 1): { hex: number; glow: number } => ({ hex, glow });

  // Facing back at the window, so x runs the other way from here on: its left is our right.
  b.at(0, 0, 0, Math.PI, () => {
    /** `z` metres out from the window, facing it. */
    const card = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      hex: number,
      glow = 1,
    ): void => {
      b.panel(x, y, -z, w, h, flat(hex, glow));
    };

    // -- Sky and hills -----------------------------------------------------------------------
    const wide = 84;
    card(0, -9, SKY_Z, wide, 13, air.sky[0]);
    card(0, 4, SKY_Z, wide, 5, air.sky[1]);
    card(0, 9, SKY_Z, wide, 8, air.sky[2]);
    card(0, 17, SKY_Z, wide, 26, air.sky[3]);
    if (hour === 'night') {
      for (let i = 0; i < 46; i += 1) {
        const size = 0.06 + random() * 0.09;
        card((random() - 0.5) * 70, 8 + random() * 22, SKY_Z - 0.1, size, size, 0xe9efff, 1.1);
      }
      card(-9.5, 15.5, SKY_Z - 0.12, 1.5, 1.5, 0xfff3cf, 1.15);
      card(-9.1, 15.8, SKY_Z - 0.14, 1.3, 1.4, air.sky[2]);
    }
    const ridge = (z: number, hex: number, at: (x: number) => number): void => {
      const step = 3;
      for (let x = -42; x < 42; x += step) {
        b.quad(
          [x, -9, -z],
          [x + step, -9, -z],
          [x + step, at(x + step), -z],
          [x, at(x), -z],
          flat(hex),
        );
      }
    };
    const bump = (x: number, middle: number, half: number): number =>
      Math.exp(-(((x - middle) / half) ** 2));
    ridge(SKY_Z - 0.3, air.hill[0], (x) => 4.6 + 3.4 * bump(x, 7, 9) + 1.4 * bump(x, -22, 12));
    // The tower on the hill, in three legs and two crossbars.
    const mast = dark ? air.hill[1] : 0xb56a5c;
    for (const x of [15.4, 16, 16.6]) card(x, 6, SKY_Z - 0.35, 0.09, 6.4, mast);
    card(16, 8.6, SKY_Z - 0.36, 1.3, 0.16, mast);
    card(16, 10.4, SKY_Z - 0.36, 1.3, 0.16, mast);
    if (dark) {
      for (const [x, y] of [
        [15.4, 12.3],
        [16.6, 12.3],
        [16, 9.3],
      ] as const) {
        card(x, y, SKY_Z - 0.4, 0.17, 0.17, 0xff5140, 1.4);
      }
    }
    ridge(SKY_Z - 0.5, air.hill[1], (x) => 3.6 + 3.9 * bump(x, -4, 6.5) + 3.7 * bump(x, 3.6, 5));
    if (dark) {
      for (let i = 0; i < 70; i += 1) {
        const x = -30 + random() * 60;
        const top = 3.4 + 3.6 * bump(x, -4, 6.5) + 3.4 * bump(x, 3.6, 5);
        const hex = random() > 0.3 ? 0xffd08a : 0xcfe0ff;
        card(x, 1.5 + random() * (top - 2), SKY_Z - 0.6, 0.12, 0.1, hex, 1.15);
      }
    }

    // -- The street --------------------------------------------------------------------------
    const ground = (from: number, to: number, y: number, hex: number): void => {
      b.quad([-40, y, -from], [40, y, -from], [40, y, -to], [-40, y, -to], flat(hex));
    };
    ground(8.6, NEAR_KERB, STREET_Y + 0.12, air.pavement);
    ground(NEAR_KERB, FAR_KERB, STREET_Y, air.road);
    ground(FAR_KERB, FRONTS, STREET_Y + 0.12, air.pavement);
    const line = (z: number, w: number, hex: number): void => {
      ground(z, z + w, STREET_Y + 0.02, hex);
    };
    line((NEAR_KERB + FAR_KERB) / 2 - 0.12, 0.1, shade(0xf2c14a));
    line((NEAR_KERB + FAR_KERB) / 2 + 0.12, 0.1, shade(0xf2c14a));
    for (const z of [NEAR_KERB + 2.3, FAR_KERB - 3.9]) line(z, 1.5, shade(0x3f8f63, 0.9));

    // -- The houses opposite -----------------------------------------------------------------
    let at = -33;
    HOUSES.forEach(({ w, h, hex, bays }, n) => {
      const x = at + w / 2;
      at += w;
      const z = FRONTS;
      const top = STREET_Y + h;
      const wall = shade(hex);
      const trim = shade(0xfaf3e2);
      card(x, STREET_Y, z, w - 0.04, h, wall);
      // Cornice.
      b.box(x, top - 0.5, -z + 0.2, w, 0.5, 0.5, flat(trim), flat(shade(0xfaf3e2, 0.94)));
      b.box(x, top - 0.72, -z + 0.1, w, 0.2, 0.3, flat(shade(hex, 0.78)));
      // The shop.
      const sign = SHOPS[n % SHOPS.length] ?? 0x35507c;
      const open = hour !== 'night' || n % 3 !== 1;
      card(x, STREET_Y + 0.12, z - 0.02, w - 0.7, 2.7, shade(0x3a3d42, 1.1));
      const windowHex = open ? (dark ? 0xffd592 : shade(0xcfe0e2)) : shade(0x4b5666);
      card(x + 0.55, STREET_Y + 0.65, z - 0.04, w - 2.6, 1.95, windowHex, dark && open ? 1.12 : 1);
      for (let post = 0; post < 3; post += 1) {
        card(
          x + 0.55 + (post - 1) * ((w - 2.6) / 2.6),
          STREET_Y + 0.65,
          z - 0.06,
          0.09,
          1.95,
          shade(0x3a3d42),
        );
      }
      card(x - w / 2 + 0.95, STREET_Y + 0.12, z - 0.05, 0.86, 2.35, shade(sign, 0.8));
      const [ax, bx] = [x - w / 2 + 0.3, x + w / 2 - 0.3];
      const awning = flat(shade(sign, dark ? 1.25 : 1));
      b.quad(
        [ax, STREET_Y + 2.75, -z + 1.15],
        [bx, STREET_Y + 2.75, -z + 1.15],
        [bx, STREET_Y + 3.4, -z + 0.06],
        [ax, STREET_Y + 3.4, -z + 0.06],
        awning,
      );
      b.panel(x, STREET_Y + 2.5, -z + 1.15, w - 0.6, 0.26, flat(shade(sign, dark ? 1 : 0.82)));

      // Upstairs: bays, or plain sashes.
      const storeys = h > 10 ? 2 : 1;
      const pane = (px: number, y: number, pz: number, pw: number, ph: number): void => {
        const isLit = random() < air.lit;
        card(px, y - 0.09, pz + 0.005, pw + 0.2, ph + 0.18, trim);
        const glass = isLit ? air.glass : shade(0x8fb0c0, hour === 'night' ? 0.8 : 0.9);
        card(px, y, pz - 0.01, pw, ph, glass, isLit && dark ? 1.1 : 1);
        card(px, y + ph / 2 - 0.03, pz - 0.02, pw, 0.06, trim);
        if (random() > 0.5)
          card(px, y + ph * 0.55, pz - 0.016, pw, ph * 0.45, shade(0xe9e2d2, isLit ? 1 : 0.8));
      };
      for (let storey = 0; storey < storeys; storey += 1) {
        const y = STREET_Y + 4.5 + storey * 3.1;
        if (bays === 1) {
          for (const px of [-w * 0.3, 0, w * 0.3]) pane(x + px, y, z - 0.03, 0.95, 1.7);
          continue;
        }
        for (const px of [-w * 0.25, w * 0.25]) pane(x + px, y, z - 0.84, 0.9, 1.75);
      }
      if (bays === 2) {
        const low = STREET_Y + 3.75;
        const high = STREET_Y + 3.75 + storeys * 3.1;
        for (const px of [-w * 0.25, w * 0.25]) {
          const [cx, half, inner] = [x + px, 1.25, 0.72];
          const face = -z + 0.8;
          b.panel(cx, low, face, inner * 2, high - low, flat(wall));
          b.quad(
            [cx - half, low, -z],
            [cx - inner, low, face],
            [cx - inner, high, face],
            [cx - half, high, -z],
            flat(shade(hex, 0.84)),
          );
          b.quad(
            [cx + inner, low, face],
            [cx + half, low, -z],
            [cx + half, high, -z],
            [cx + inner, high, face],
            flat(shade(hex, 0.74)),
          );
          for (let storey = 0; storey < storeys; storey += 1) {
            const y = low + 0.75 + storey * 3.1;
            const mid = (from: number, to: number, t: number): number => from + (to - from) * t;
            const glass = flat(random() < air.lit ? air.glass : shade(0x86a6b8, 0.85));
            b.quad(
              [mid(cx - half, cx - inner, 0.2), y, mid(-z, face, 0.2) + 0.03],
              [mid(cx - half, cx - inner, 0.85), y, mid(-z, face, 0.85) + 0.03],
              [mid(cx - half, cx - inner, 0.85), y + 1.75, mid(-z, face, 0.85) + 0.03],
              [mid(cx - half, cx - inner, 0.2), y + 1.75, mid(-z, face, 0.2) + 0.03],
              glass,
            );
          }
          b.box(cx, high - 0.14, -z + 0.44, half * 2, 0.16, 0.94, flat(trim));
          b.box(cx, low - 0.12, -z + 0.4, half * 1.8, 0.14, 0.84, flat(trim));
        }
      }
    });

    // -- Trees, cars, lamps ------------------------------------------------------------------
    const tree = (x: number, z: number, tall: number): void => {
      b.box(x, STREET_Y, -z, 0.22, tall, 0.22, flat(shade(0x6b5038)));
      for (let i = 0; i < 9; i += 1) {
        const a = i * 2.399;
        const out = i === 0 ? 0 : 0.95 + (i % 3) * 0.24;
        const size = 1 - (i % 4) * 0.12;
        const [cx, cy, cz] = [
          x + Math.sin(a) * out,
          STREET_Y + tall + (i % 3) * 0.55,
          -z + Math.cos(a) * out,
        ];
        const hex = air.leaf[i % 2] ?? air.leaf[0];
        b.tin(cx, cy - size * 0.5, cz, size * 0.55, size, size * 0.6, flat(hex), {
          sides: 7,
          top: null,
        });
        b.tin(cx, cy + size * 0.1, cz, size, size * 0.4, size * 0.7, flat(shadeLeaf(hex)), {
          sides: 7,
        });
      }
    };
    const shadeLeaf = (hex: number): number => (hex & 0xfefefe) + 0x0a0f06;
    for (const [x, z, tall] of [
      [-17, FAR_KERB + 0.9, 3.4],
      [-3.4, FAR_KERB + 0.9, 3.1],
      [9.6, FAR_KERB + 0.9, 3.6],
      [22, FAR_KERB + 0.9, 3.2],
      [6.4, NEAR_KERB - 0.9, 3.3],
    ] as const) {
      tree(x, z, tall);
    }
    const car = (x: number, z: number, hex: number): void => {
      const body = flat(shade(hex));
      b.box(x, STREET_Y + 0.3, -z, 4.3, 0.62, 1.75, body, flat(shade(hex, 0.86)));
      b.box(x - 0.1, STREET_Y + 0.9, -z, 2.3, 0.52, 1.55, flat(shade(0x39454e)));
      b.box(x - 0.1, STREET_Y + 1.42, -z, 2.05, 0.06, 1.45, body);
      for (const side of [-1.3, 1.35]) {
        b.box(x + side, STREET_Y, -z, 0.66, 0.62, 1.8, flat(shade(0x1d1f22)));
      }
    };
    for (const [x, hex] of [
      [-21, 0xd9dcdc],
      [-15.6, 0x3f6f9c],
      [-9.4, 0xb8483a],
      [1.2, 0xe6e2d6],
      [6.8, 0x59636b],
      [15.2, 0x9fb8a4],
    ] as const) {
      car(x, FAR_KERB - 1.05, hex);
    }
    for (const [x, hex] of [
      [-7.6, 0xe0b04a],
      [-1.9, 0x49545e],
      [12.4, 0xd8d8d4],
    ] as const) {
      car(x, NEAR_KERB + 1.05, hex);
    }
    for (const x of [-11.6, 4.6, 18]) {
      b.box(x, STREET_Y, -FAR_KERB - 0.4, 0.13, 7.4, 0.13, flat(shade(0x59615f)));
      b.box(x, STREET_Y + 7.4, -FAR_KERB + 0.4, 0.1, 0.1, 1.8, flat(shade(0x59615f)));
      b.box(
        x,
        STREET_Y + 7.24,
        -FAR_KERB + 1.15,
        0.24,
        0.14,
        0.5,
        flat(dark ? 0xffe2ae : 0xd9ddd9, dark ? 1.3 : 1),
      );
      if (!dark) continue;
      // Its light on the road: three rings of it, each a little less.
      for (const [r, hex] of [
        [3.1, 0x3d3a3c],
        [2.1, 0x5a5047],
        [1.1, 0x7d6b54],
      ] as const) {
        const y = STREET_Y + 0.03 + (4 - r) * 0.004;
        const cz = -FAR_KERB + 1.3;
        for (let i = 0; i < 10; i += 1) {
          const [a0, a1] = [(i / 10) * Math.PI * 2, ((i + 1) / 10) * Math.PI * 2];
          b.triangle(
            [x, y, cz],
            [x + Math.sin(a0) * r * 1.3, y, cz + Math.cos(a0) * r * 0.42],
            [x + Math.sin(a1) * r * 1.3, y, cz + Math.cos(a1) * r * 0.42],
            flat(hex),
          );
        }
      }
    }
  });
}
