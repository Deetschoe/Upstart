/**
 * What is outside the windows: the other side of the street, the hills over its roofs, and the
 * sky of the hour. Near enough that it slides past the frame as one walks by it. The two low
 * houses are across from the bathroom, so that Twin Peaks and Sutro Tower are in its window.
 *
 * Coordinates are the room's: the window looks along +z, and y = 0 is the floor upstairs.
 */

import type { PlaceBuilder } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import { DIVISION, EDGE_M } from '../render/bikeway.js';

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
  /** What comes over the hills from the sea. */
  readonly fog: number;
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
    fog: 0xfff6e6,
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
    fog: 0xf4f8f9,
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
    fog: 0xd9929a,
    lit: 0.5,
  },
  night: {
    sky: [0x5d4d6b, 0x363660, 0x1a2140, 0x111730],
    hill: [0x1d2036, 0x171a2e],
    wall: 0.27,
    tint: [0.86, 0.9, 1.25],
    road: 0x20232f,
    pavement: 0x34353f,
    leaf: [0x25392f, 0x1c2d2a],
    glass: 0xffc873,
    fog: 0x3a3d5c,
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
  { w: 7.4, h: 6.7, hex: 0xe9e1d0, bays: 1 },
  { w: 9.4, h: 7.2, hex: 0xc97b62, bays: 1 },
  { w: 7.2, h: 11.8, hex: 0x8fae8a, bays: 1 },
  { w: 8.8, h: 8.4, hex: 0xd9b7a8, bays: 2 },
  { w: 7.8, h: 12, hex: 0x8a9dc0, bays: 2 },
  { w: 8.2, h: 10.2, hex: 0xe6d49a, bays: 1 },
]);
/** How far back the houses go. */
const DEEP_M = 8;
/** Twin Peaks, as the ground runs under the last of the roofs, and what stands behind them. */
const PEAKS = Object.freeze([-9.4, -4] as const);
const SUTRO_X = -0.9;
/** How far the hills are let down, so that they are under the lintels for whoever is indoors. */
const LOW_M = 2.4;
const ROOFS = Object.freeze([
  0xf1e6d2, 0xe7b7a0, 0xa9c7cc, 0xe9cf8f, 0xc9d3b4, 0xd99a7c, 0xf4efe4, 0xb9b3cf,
] as const);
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
  const mixed = (from: number, to: number, t: number): number =>
    [16, 8, 0].reduce((hex, at) => {
      const [a, c] = [(from >> at) & 255, (to >> at) & 255];
      return hex | (Math.round(a + (c - a) * t) << at);
    }, 0);
  const shadeBy = (hex: number, by: number): number =>
    by > 1 ? mixed(hex, 0xffffff, by - 1) : mixed(hex, 0, 1 - by);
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
    const wide = 150;
    const ridge = (z: number, hex: number, at: (x: number) => number): void => {
      const step = 0.8;
      for (let x = -60; x < 60; x += step) {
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
    const peaks = (x: number): number =>
      2.7 +
      3 * bump(x, PEAKS[0], 2.9) +
      2.8 * bump(x, PEAKS[1], 2.7) +
      1.5 * bump(x, -20, 8) +
      1.7 * bump(x, 11, 8);
    b.at(0, -LOW_M, 0, 0, () => {
      // The light of the horizon comes up past the hills, which stand out against it.
      card(0, -9, SKY_Z, wide, 15.6, air.sky[0]);
      card(0, 6.6, SKY_Z, wide, 3.6, air.sky[1]);
      card(0, 10.2, SKY_Z, wide, 6.8, air.sky[2]);
      card(0, 17, SKY_Z, wide, 26, air.sky[3]);
      if (hour === 'night') {
        for (let i = 0; i < 46; i += 1) {
          const size = 0.06 + random() * 0.09;
          card((random() - 0.5) * 70, 8 + random() * 22, SKY_Z - 0.1, size, size, 0xe9efff, 1.1);
        }
        // A young moon over the peaks, lit from where the sun went down.
        const slices = 14;
        const edge = (i: number, belly: number): readonly [number, number, number] => {
          const a = (i / slices) * Math.PI;
          const [u, v] = [Math.sin(a) * belly, -Math.cos(a) * 0.8];
          return [-6.6 + u * 0.88 + v * 0.47, 11.4 - u * 0.47 + v * 0.88, -SKY_Z + 0.12];
        };
        for (let i = 0; i < slices; i += 1) {
          b.quad(edge(i, 0.36), edge(i, 0.8), edge(i + 1, 0.8), edge(i + 1, 0.36), flat(0xfff3cf, 1.2)); // prettier-ignore
        }
      }
      ridge(
        SKY_Z - 0.3,
        air.hill[0],
        (x) => 3.4 + 1.9 * bump(x, SUTRO_X, 5) + 1.2 * bump(x, -24, 9),
      );
      // The tower on the hill: three legs with a waist, and three crossbars.
      const mast = dark ? air.hill[1] : 0xb56a5c;
      const [foot, tip] = [5, 11.6];
      for (const side of [-1, 0, 1]) {
        const legs = [
          [foot, 0.78],
          [8.1, 0.42],
          [9.7, 0.52],
          [tip, 0.52],
        ] as const;
        legs.slice(1).forEach(([y1, out1], i) => {
          const [y0, out0] = legs[i] ?? legs[0];
          const [x0, x1] = [SUTRO_X + side * out0, SUTRO_X + side * out1];
          const z = -SKY_Z + 0.35;
          b.quad([x0 - 0.06, y0, z], [x0 + 0.06, y0, z], [x1 + 0.05, y1, z], [x1 - 0.05, y1, z], flat(mast)); // prettier-ignore
        });
      }
      for (const [y, out] of [
        [6.6, 0.62],
        [8.1, 0.46],
        [9.7, 0.56],
      ] as const) {
        card(SUTRO_X, y, SKY_Z - 0.36, out * 2, 0.15, mast);
      }
      if (dark) {
        for (const [x, y] of [
          [-0.52, tip],
          [0.52, tip],
          [0, 9.7],
          [0, 8.1],
        ] as const) {
          card(SUTRO_X + x, y - 0.08, SKY_Z - 0.4, 0.17, 0.17, 0xff5140, 1.4);
        }
      }
      // Fog on its way in from the sea: over the far hill, and held up by the near one.
      ridge(
        SKY_Z - 0.42,
        air.fog,
        (x) => 4.1 + 0.5 * Math.sin(x * 0.55) + 0.28 * Math.sin(x * 1.3),
      );
      ridge(SKY_Z - 0.5, air.hill[1], peaks);
      if (!dark) {
        // The road round the top of them, and the light side of each.
        for (const [n, middle] of PEAKS.entries()) {
          const at = (x: number): number => peaks(x) - 0.12;
          for (let i = 0; i < 5; i += 1) {
            const [x0, x1] = [middle + i * 0.5, middle + (i + 1) * 0.5];
            b.quad([x0, at(x0) - 1.5, -SKY_Z + 0.56], [x1, at(x1) - 1.1, -SKY_Z + 0.56], [x1, at(x1), -SKY_Z + 0.56], [x0, at(x0), -SKY_Z + 0.56], flat(shadeBy(air.hill[1], n === 0 ? 1.12 : 1.16))); // prettier-ignore
          }
        }
      }
    });

    // -- The roofs up to them ----------------------------------------------------------------
    const rows = 7;
    for (let row = 0; row < rows; row += 1) {
      const far = row / (rows - 1);
      const z = FRONTS + DEEP_M + 1 + row * 1.15;
      const rises = (x: number): number => -2.7 + far * (peaks(x) * 0.62 - 0.35);
      const size = 1 - far * 0.52;
      for (let x = -31 + random(); x < 15;) {
        const w = (1.9 + random() * 1.5) * size;
        const h = (1.9 + random() * 1.1) * size;
        const base = rises(x + w / 2);
        const middle = x + w / 2;
        x += w + (random() > 0.72 ? 0.5 * size : 0.02);
        if (random() > 0.86) {
          // A garden, and what has grown in it.
          const leaf = air.leaf[row % 2] ?? air.leaf[0];
          b.tin(middle, base + h * 0.25, -z, w * 0.42, w * 0.18, h * 0.6, flat(leaf), { sides: 7 });
          continue;
        }
        const hex: number = ROOFS[Math.floor(random() * ROOFS.length)] ?? ROOFS[0];
        // The farther away, the more of the hill's own colour is in it.
        const wall = mixed(shade(hex), air.hill[1], far * 0.4);
        const roof = mixed(shade(0x7a6a62), air.hill[1], far * 0.4);
        card(middle, base - 2, z, w, h + 2, wall);
        if (random() > 0.45) {
          const [y, up] = [base + h, (0.34 + random() * 0.3) * size];
          b.triangle([middle - w / 2 - 0.04, y, -z], [middle + w / 2 + 0.04, y, -z], [middle, y + up, -z], flat(wall)); // prettier-ignore
          const eave = 0.09 * size;
          for (const side of [-1, 1]) {
            const [ox, oy] = [middle + side * (w / 2 + 0.08), y - 0.04];
            const low = [ox, oy, -z + 0.02] as const;
            const lowUp = [ox, oy + eave, -z + 0.02] as const;
            const top = [middle, y + up, -z + 0.02] as const;
            const topUp = [middle, y + up + eave, -z + 0.02] as const;
            if (side < 0) b.quad(low, top, topUp, lowUp, flat(roof));
            else b.quad(top, low, lowUp, topUp, flat(roof));
          }
        } else {
          card(middle, base + h - 0.05, z - 0.03, w + 0.08, 0.13 * size, mixed(shade(0xfaf3e2), air.hill[1], far * 0.4)); // prettier-ignore
        }
        const panes = w > 1.7 ? 3 : 2;
        for (let i = 0; i < panes; i += 1) {
          const px = middle + ((i + 0.5) / panes - 0.5) * w * 0.86;
          const isLit = random() < (dark ? 0.55 : air.lit * 0.4);
          const glass = isLit ? air.glass : mixed(shade(0x6f8c9c), air.hill[1], far * 0.4);
          card(px, base + h * 0.45, z - 0.04, 0.34 * size, 0.62 * size, glass, isLit && dark ? 1.12 : 1); // prettier-ignore
        }
      }
    }
    if (dark) {
      // Lamps along the streets on the hill.
      for (let i = 0; i < 60; i += 1) {
        const x = -30 + random() * 46;
        const y = 1.6 + random() ** 1.6 * (peaks(x) - 2.3);
        const hex = random() > 0.3 ? 0xffd08a : 0xcfe0ff;
        card(x, y - LOW_M, SKY_Z - 0.6, 0.12, 0.1, hex, 1.15);
      }
    }

    // -- The street --------------------------------------------------------------------------
    const ground = (from: number, to: number, y: number, hex: number): void => {
      b.quad([-60, y, -from], [60, y, -from], [60, y, -to], [-60, y, -to], flat(hex));
    };
    ground(8.6, NEAR_KERB, STREET_Y + 0.12, air.pavement);
    ground(NEAR_KERB, FAR_KERB, STREET_Y, air.road);
    ground(FAR_KERB, FRONTS, STREET_Y + 0.12, air.pavement);
    const line = (z: number, w: number, hex: number): void => {
      ground(z, z + w, STREET_Y + 0.02, hex);
    };
    line((NEAR_KERB + FAR_KERB) / 2 - 0.12, 0.1, shade(0xf2c14a));
    line((NEAR_KERB + FAR_KERB) / 2 + 0.12, 0.1, shade(0xf2c14a));
    // Divided as the street outside is, from the middle to either kerb.
    const crown = (NEAR_KERB + FAR_KERB) / 2;
    const toKerb = (FAR_KERB - NEAR_KERB) / 2 / DIVISION.kerbM;
    for (const side of [-1, 1] as const) {
      const stripe = (from: number, to: number, hex: number): void => {
        const ends = [crown + side * from * toKerb, crown + side * to * toKerb] as const;
        line(Math.min(...ends), Math.abs(ends[1] - ends[0]), hex);
      };
      stripe(DIVISION.bikeM, DIVISION.bikeM + EDGE_M, shade(0xf4f0e6));
      stripe(DIVISION.bikeM + EDGE_M, DIVISION.bufferM - EDGE_M, shade(0x1f8a50));
      stripe(DIVISION.bufferM - EDGE_M, DIVISION.bufferM, shade(0xf4f0e6));
      stripe(DIVISION.parkM - EDGE_M, DIVISION.parkM, shade(0xf4f0e6));
    }

    // Somebody lives up there: tubs of green, a line of washing, and a hut to come up by.
    const addRoofGarden = (x: number, y: number, w: number): void => {
      const z = -FRONTS - 3.4;
      b.box(x - w * 0.3, y, z - 1.6, 1.5, 1.15, 1.4, flat(shade(0xcfc3ae)), flat(shade(0xe6dcc6)));
      card(x - w * 0.3, y, -z + 0.88, 0.62, 0.96, shade(0x3f6f6a));
      for (const side of [-0.06, 0.36]) b.box(x + w * side, y, z, 0.06, 1.3, 0.06, flat(shade(0x6b5038))); // prettier-ignore
      card(x + w * 0.15, y + 1.24, -z, w * 0.42, 0.025, shade(0xf4f0e6));
      [0xf7f2e6, 0xd96a3c, 0x7fb0c8, 0xf0c050].forEach((hex, i) => {
        card(x + w * (0 + i * 0.1), y + 0.66 - (i % 2) * 0.12, -z - 0.02, 0.52, 0.58 + (i % 2) * 0.12, shade(hex)); // prettier-ignore
      });
      for (const [side, tall] of [
        [-0.44, 0.5],
        [0.42, 0.62],
        [0.47, 0.4],
      ] as const) {
        b.box(x + w * side, y, z + 1.9, 0.42, 0.3, 0.42, flat(shade(0xb7643f)));
        b.tin(x + w * side, y + 0.28, z + 1.9, 0.34, 0.12, tall, flat(air.leaf[1]), { sides: 7 });
      }
    };

    // -- The houses opposite -----------------------------------------------------------------
    let at = -32.2;
    HOUSES.forEach(({ w, h, hex, bays }, n) => {
      const x = at + w / 2;
      at += w;
      const z = FRONTS;
      const top = STREET_Y + h;
      const wall = shade(hex);
      const trim = shade(0xfaf3e2);
      b.box(x, STREET_Y, -z - DEEP_M / 2, w - 0.04, h, DEEP_M, flat(shade(hex, 0.72)), flat(wall));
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
      if (h < 8) addRoofGarden(x, top, w);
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
