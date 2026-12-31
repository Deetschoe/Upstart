/** The houses that everybody photographs: the two bazaars, the old telephone exchange, the temple. */

import type { PlaceBuilder } from '../places/place-builder.js';
import { strut } from '../sights/shapes.js';
import { turned, type Site } from '../squares/kit.js';

import { paint, piece } from './page.js';
import type { Spot2, Wall } from './plan.js';
import { GILT, IMPERIAL, JADE, LACQUER, roof } from './roofs.js';
import { lantern } from './shops.js';

/** The corner of a house, where its two fronts meet, and which way the house lies from there. */
interface Corner {
  readonly at: Spot2;
  readonly yaw: number;
  readonly into: Spot2;
  readonly top: number;
  readonly tiles: number;
}
export const BAZAARS = Object.freeze({
  singChong: { at: [1153.84, -1521.56], yaw: 0.155, into: [-1, -1], top: 64.19, tiles: JADE },
  singFat: { at: [1160.6, -1499.8], yaw: 0.155, into: [-1, 1], top: 71.41, tiles: IMPERIAL },
} satisfies Readonly<Record<string, Corner>>);

/** Fronts whose upper storeys are looked after here. */
const OWN: readonly Spot2[] = [
  [1152.4, -1531.1],
  [1141.7, -1519.7],
  [1161.9, -1483.5],
  [1141.6, -1807.5],
];
export const isBazaar = (wall: Wall): boolean =>
  OWN.slice(0, 3).some(([x, z]) => Math.hypot(wall.x - x, wall.z - z) < 0.5);
export const isBank = (wall: Wall): boolean =>
  OWN.slice(3).some(([x, z]) => Math.hypot(wall.x - x, wall.z - z) < 0.5);

/** The rest of Sing Fat: its narrow bay on Grant Avenue and its front on California Street. */
export const SING_FAT_MORE: readonly Wall[] = Object.freeze([
  { x: 1161.22, z: -1495.36, yaw: 1.725, w: 9.01, foot: 45, top: 71.4, road: 2 },
  { x: 1156.11, z: -1499.12, yaw: -2.988, w: 8.95, foot: 45, top: 71.4, road: 3 },
]);
/** The house on Waverly Place with the temple on its top floor. */
export const TEMPLE: Spot2 = Object.freeze([1067.7, -1779.3]);

const BRICK = paint(0xd9b56a);
const RED = paint(LACQUER);
const GOLD = paint(GILT);

/** The tower on the corner: three roofs, each smaller than the one under it. */
export function cornerTower({ b }: Site, { at, yaw, into, top, tiles }: Corner): void {
  const half = 2.7;
  const [x, z] = turned(at, yaw, into[0] * (half - 0.45), into[1] * (half - 0.45));
  b.at(x, top - 3.4, z, yaw, () => {
    let y = 0;
    let wide = half;
    for (const [tier, high] of [3.7, 2.1, 1.7].entries()) {
      b.box(0, y, 0, wide * 2, high, wide * 2, BRICK);
      for (let side = 0; side < 4; side += 1)
        b.at(0, y, 0, (side * Math.PI) / 2, () => {
          for (const post of [-1, 1]) b.box(post * (wide - 0.14), 0, wide, 0.26, high, 0.2, RED);
          b.panel(0, high - 0.5, wide + 0.06, wide * 2, 0.44, piece('frieze'));
          if (tier === 0) b.panel(0, 0.7, wide + 0.05, 2.1, 2.1, piece('eight'));
          else {
            b.shining(() => {
              b.panel(0, 0.35, wide + 0.04, wide * 1.3, high - 1, paint(0xd98f3c));
            });
            b.panel(0, 0.02, wide + 0.12, wide * 2, 0.5, piece('rail', 0x2f8a63));
            for (const bar of [-0.33, 0, 0.33]) b.box(bar * wide * 1.3, 0.3, wide + 0.04, 0.09, high - 0.9, 0.08, RED); // prettier-ignore
          }
        });
      const next = tier === 2 ? 0.08 : wide - 0.75;
      const rise = tier === 2 ? 2.2 : 0.95;
      roof(b, 0, y + high, 0, { eaves: [wide + 1.05, wide + 1.05], top: [next, next], high: rise, lift: 0.7, tiles, bulbs: true }); // prettier-ignore
      y += high + rise * 0.72;
      wide = next;
    }
  });
}

/** Curved eaves over every row of windows, with bulbs along them. */
export function bazaarFront({ b }: Site, wall: Wall): void {
  const { x, z, yaw, w, foot, top } = wall;
  const first = foot + 4.1;
  const storeys = Math.max(1, Math.floor((top - 0.95 - first) / 2.7));
  const storey = (top - 0.95 - first) / storeys;
  b.at(x, first, z, yaw, () => {
    b.flush = true;
    // The model of the city has glass and grey boards here, so the whole front goes in front of it.
    b.panel(0, -0.3, 0.1, w, top - first + 0.3, BRICK);
    const bays = Math.max(1, Math.round(w / 2.9));
    for (let n = 0; n < storeys; n += 1)
      for (let i = 0; i < bays; i += 1) {
        const at = -w / 2 + (w / bays) * (i + 0.5);
        b.panel(at, n * storey + 0.42, 0.13, 1.72, 1.66, paint(0x1b5a43));
        const isLit = (n * 5 + i * 3) % 7 < 4;
        const glass = (): void => {
          b.panel(at, n * storey + 0.52, 0.16, 1.52, 1.46, piece('lattice', isLit ? 0xffe2a8 : 0x8fb0b8)); // prettier-ignore
        };
        if (isLit) b.shining(glass);
        else glass();
        if (n < storeys - 1) b.panel(at, n * storey + 2.2, 0.13, w / bays, 0.24, RED);
      }
    for (let n = 0; n < storeys; n += 1) {
      const isTop = n === storeys - 1;
      if (!isTop && n % 2 === 0) continue;
      const y = (n + 1) * storey - 0.42;
      roof(b, 0, y, 0, { eaves: [w / 2, isTop ? 1.15 : 0.75], top: [w / 2 - 0.1, 0.03], high: isTop ? 1 : 0.5, lift: 0.3, tiles: n % 2 === 0 ? IMPERIAL : JADE, isLeanTo: true, bulbs: true }); // prettier-ignore
    }
    // The top floor stands behind columns, like a gallery.
    const y = (storeys - 1) * storey;
    const posts = Math.max(3, Math.round(w / 2.6));
    for (let i = 0; i <= posts; i += 1)
      b.box(-w / 2 + 0.15 + ((w - 0.3) / posts) * i, y, 0.5, 0.22, storey - 0.45, 0.22, RED);
    b.box(0, y - 0.16, 0.36, w, 0.18, 0.72, paint(0xe9dfc6));
    for (let i = 0; i < posts; i += 1)
      b.panel(-w / 2 + 0.15 + ((w - 0.3) / posts) * (i + 0.5), y, 0.58, (w - 0.3) / posts - 0.24, 0.85, piece('rail', 0xe2a92c)); // prettier-ignore
    b.flush = false;
  });
}

/** The exchange of 1909, whose operators knew two thousand numbers by the names of the people. */
export function telephoneExchange({ b, ground }: Site, wall: Wall): void {
  const { x, z, yaw, w, top } = wall;
  const [gx, gz] = turned([x, z], yaw, 0, 0.8);
  const g = ground(gx, gz);
  const levels = [
    { from: 0, high: 3.5, out: 1.75, tiles: JADE },
    { from: 4.5, high: 2.6, out: 1.4, tiles: JADE },
    { from: 8, high: 2.1, out: 1.05, tiles: JADE },
  ];
  b.at(x, g, z, yaw, () => {
    b.flush = true;
    b.box(0, -1.4, 0, w, top - g + 1.4, 0.24, paint(0x9c231c));
    for (const [n, { from, high, out, tiles }] of levels.entries()) {
      const wide = w / 2 - n * 0.55;
      b.box(0, from + high - 0.5, 0, wide * 2, 0.5, 0.5, GOLD, piece('frieze'));
      for (const post of [-1, -0.36, 0.36, 1]) {
        const out0 = n === 0 ? 1.2 : 0.3;
        b.box(post * (wide - 0.3), n === 0 ? -1.2 : from, out0, 0.3, high + (n === 0 ? 1.2 : 0), 0.3, RED); // prettier-ignore
        b.box(post * (wide - 0.3), from + high - 0.36, out0, 0.62, 0.2, 0.42, GOLD);
      }
      if (n === 0) {
        b.shining(() => {
          for (const side of [-1, 1]) b.panel(side * wide * 0.66, 0.5, 0.16, wide * 0.5, 2.2, piece('rail', 0xffc873)); // prettier-ignore
        });
        for (const side of [-1, 1]) b.panel(side * 0.58, -0.02, 0.17, 1.12, 2.5, piece('door'));
      } else
        b.shining(() => {
          for (const post of [-0.68, 0, 0.68]) b.panel(post * (wide - 0.3), from + 0.35, 0.16, wide * 0.5, high - 1.05, piece('rail', 0xffc873)); // prettier-ignore
        });
      roof(b, 0, from + high, 0, { eaves: [wide + 0.35, out], top: [wide - 0.4, 0.1], high: 0.95, lift: 0.75, tiles, trim: LACQUER, isLeanTo: true, bulbs: true, crest: n === 2 }); // prettier-ignore
    }
    b.panel(0, 2.72, 0.3, 3, 0.8, piece('bank'));
    for (const side of [-1, 1]) lantern(b, side * (w / 2 - 1.5), 2.75, 1.2, 0.3);
    b.flush = false;
  });
}

/** Three flights up over Waverly Place, painted so that nobody walks past the stairs. */
export function temple({ b }: Site, wall: Wall): void {
  const { x, z, yaw, w, foot, top } = wall;
  const wide = Math.min(w, 8);
  const y = top - 4.1;
  b.at(x, y, z, yaw, () => {
    b.flush = true;
    b.box(0, 0, 0, wide, 3.2, 0.3, paint(0x9c231c));
    b.box(0, -0.2, 0.75, wide, 0.2, 1.5, GOLD, piece('frieze'));
    b.shining(() => {
      for (const side of [-1, 1]) b.panel(side * wide * 0.33, 0.6, 0.18, wide * 0.24, 1.7, piece('rail', 0xffc873)); // prettier-ignore
    });
    b.panel(0, 0, 0.18, 1.5, 2.4, piece('door'));
    b.panel(0, 2.42, 0.2, 3, 0.78, piece('temple'));
    for (const post of [-1, -0.36, 0.36, 1]) b.box(post * (wide / 2 - 0.16), 0, 1.35, 0.24, 3.2, 0.24, RED); // prettier-ignore
    const parts = 3;
    for (let i = 0; i < parts; i += 1) b.panel(-wide / 2 + (wide / parts) * (i + 0.5), 0, 1.5, wide / parts, 0.9, piece('rail', 0xe2a92c)); // prettier-ignore
    roof(b, 0, 3.2, 0, { eaves: [wide / 2 + 0.5, 2], top: [wide / 2 - 0.3, 0.1], high: 1.25, lift: 0.8, tiles: IMPERIAL, isLeanTo: true, bulbs: true, crest: true }); // prettier-ignore
    for (const at of [-0.7, 0, 0.7]) lantern(b, at * (wide / 2), 2.75, 1.35, 0.27);
    b.flush = false;
  });
  // Flags from the balcony below it, one of each colour.
  const flags: readonly number[] = [LACQUER, IMPERIAL, JADE, LACQUER, IMPERIAL];
  b.at(x, Math.max(foot + 4.6, y - 2.6), z, yaw, () => {
    flags.forEach((hex, i) => {
      flag(b, -wide / 2 + (wide / 4) * i, hex);
    });
  });
}

function flag(b: PlaceBuilder, x: number, hex: number): void {
  strut(b, [x, 0, 0], [x, 0.7, 1.5], 0.05, paint(0x6b4a2a), 3);
  for (const side of [0, Math.PI])
    b.at(x, 0.62, 1.1, Math.PI / 2 + side, () => {
      b.triangle([-0.45, -0.75, 0.01], [0.45, 0.2, 0.01], [-0.45, 0.0, 0.01], paint(hex));
    });
}
