/**
 * The Dragon Gate at Bush Street: three passages, stone below and green tiles above, a pair of
 * lions in front, and over the middle one that all under heaven is for the good of the people.
 */

import type { PlaceBuilder, Point } from '../places/place-builder.js';
import { ball, strut } from '../sights/shapes.js';
import { slab, turned, type Site } from '../squares/kit.js';

import { paint, piece } from './page.js';
import { GILT, JADE, LACQUER, roof } from './roofs.js';

/** The middle of it, on the road, looking down to Bush Street. */
export const GATE = Object.freeze({ x: 1192.3, z: -1316.5, yaw: 0.16 });
/** Of the inner pair of posts, and of the outer one against the houses. */
const [INNER, OUTER] = [3.6, 5.7];
const LIONS_Z = 1.5;

const STONE = paint(0xc9c2b2);
const DARK = paint(0x8d8778);
const GOLD = paint(GILT);

export function* dragonGate(site: Site): Generator<undefined, void> {
  const { b, ground } = site;
  const at = (x: number, z = 0): number => ground(...turned([GATE.x, GATE.z], GATE.yaw, x, z));
  const y = at(0);
  b.at(GATE.x, y, GATE.z, GATE.yaw, () => {
    for (const side of [-1, 1]) {
      for (const [x, thick, high] of [
        [INNER, 0.62, 6.1],
        [OUTER, 0.5, 4.7],
      ] as const) {
        // prettier-ignore
        const foot = at(side * x) - y - 0.3;
        b.box(side * x, foot, 0, thick + 0.36, 1.0 - foot, thick + 0.7, DARK);
        b.box(side * x, 1.0, 0, thick + 0.16, 0.14, thick + 0.36, STONE);
        b.box(side * x, 1.1, 0, thick, high - 1.1, thick, STONE);
        // Clouds in relief, as far as a flat band of them goes.
        for (const back of [0, Math.PI])
          b.at(side * x, 0, 0, back, () => {
            b.panel(0, 1.5, thick / 2 + 0.02, thick * 0.62, high - 2.6, piece('scales', 0xb8b1a1));
          });
      }
      // The side passage: a beam, its four characters, and a roof of its own.
      const mid = (side * (INNER + OUTER)) / 2;
      const span = OUTER - INNER;
      b.box(mid, 3.3, 0, span, 0.3, 0.42, paint(LACQUER));
      b.box(mid, 3.6, 0, span, 0.72, 0.3, paint(0x14513a));
      b.box(mid, 4.32, 0, span + 0.5, 0.34, 0.5, piece('frieze'));
      for (const back of [0, Math.PI])
        b.at(mid, 3.66, 0, back, () => {
          b.panel(0, 0, 0.17, span - 0.5, 0.6, piece(side < 0 ? 'west' : 'east'));
        });
      roof(b, mid + side * 0.1, 4.78, 0, { eaves: [span / 2 + 0.75, 1.2], top: [span / 2 + 0.1, 0.05], high: 1.05, lift: 0.5, tiles: JADE, crest: true, bulbs: true }); // prettier-ignore
    }
    // The middle: high enough for a truck.
    const wide = INNER * 2;
    b.box(0, 4.75, 0, wide, 0.34, 0.5, paint(LACQUER));
    b.box(0, 5.09, 0, wide, 0.5, 0.34, piece('coffer'), piece('frieze'));
    b.at(0, 5.09, 0, Math.PI, () => {
      b.panel(0, 0, 0.18, wide, 0.5, piece('frieze'));
    });
    b.box(0, 5.59, 0, wide, 1.06, 0.34, paint(0x14513a));
    for (const back of [0, Math.PI])
      b.at(0, 5.64, 0, back, () => {
        b.panel(0, 0, 0.19, 4.4, 0.94, piece('middle'));
      });
    b.box(0, 6.65, 0, wide + 0.9, 0.3, 0.7, paint(LACQUER));
    // Brackets that carry the eaves, one step out over the other.
    for (let i = 0; i < 9; i += 1) {
      const x = -INNER + (wide / 8) * i;
      b.box(x, 6.9, 0, 0.2, 0.18, 1.3, GOLD);
      b.box(x, 7.06, 0, 0.42, 0.14, 1.9, paint(0x1d4f8a));
    }
    roof(b, 0, 7.25, 0, { eaves: [INNER + 1.2, 1.75], top: [INNER + 0.1, 0.05], high: 1.6, lift: 0.75, tiles: JADE, crest: true, bulbs: true }); // prettier-ignore
  });
  yield;
  b.at(GATE.x, y, GATE.z, GATE.yaw, () => {
    b.at(0, 9.1, 0, 0, () => {
      ball(b, 0, 0.62, 0, [0.3, 0.3, 0.3], paint(0xe2452c), 8, 5);
      strut(b, [0, 0, 0], [0, 0.4, 0], 0.16, GOLD, 4);
      for (const side of [-1, 1]) dragon(b, side);
    });
    for (const side of [-1, 1])
      b.at(side * 4.75, 5.95, 0, 0, () => {
        fish(b, side);
      });
  });
  yield;
  for (const side of [-1, 1] as const) {
    const x = side * (INNER + 0.15);
    const [wx, wz] = turned([GATE.x, GATE.z], GATE.yaw, x, LIONS_Z);
    b.at(wx, ground(wx, wz), wz, GATE.yaw, () => {
      lion(b, side);
    });
    slab(site, [wx, wz], GATE.yaw, 0.95, 1.2, 2.4);
    for (const post of [INNER, OUTER])
      slab(site, turned([GATE.x, GATE.z], GATE.yaw, side * post, 0), GATE.yaw, 0.9, 1.1, 6);
    yield;
  }
}

/** One of the two on the roof, its nose to the pearl. */
function dragon(b: PlaceBuilder, side: number): void {
  const green = paint(0x3f9a6b);
  const at = (t: number): Point => [
    side * (0.75 + t * 2.5),
    0.42 + Math.sin(t * 9.4 + 1.2) * 0.26 * (1 - t * 0.4),
    Math.sin(t * 6) * 0.12,
  ];
  for (let i = 0; i < 9; i += 1) {
    strut(b, at(i / 9), at((i + 1) / 9), 0.3 * (1 - (i / 9) * 0.65), i % 2 === 0 ? green : GOLD, 4);
  }
  const [hx, hy, hz] = at(0);
  ball(b, hx, hy + 0.06, hz, [0.24, 0.17, 0.17], GOLD, 6, 4);
  strut(b, [hx, hy + 0.15, hz], [hx + side * 0.34, hy + 0.5, hz], 0.07, GOLD, 3);
  for (const leg of [0.25, 0.6]) {
    const [lx, ly, lz] = at(leg);
    strut(b, [lx, ly, lz], [lx - side * 0.12, 0, lz], 0.1, GOLD, 3);
  }
}

function fish(b: PlaceBuilder, side: number): void {
  strut(b, [0, 0.1, 0], [side * 0.3, 0.42, 0], 0.26, GOLD, 4);
  strut(b, [side * 0.3, 0.42, 0], [side * 0.2, 0.85, 0], 0.18, paint(0x3f9a6b), 4);
  for (const way of [-1, 1])
    strut(b, [side * 0.2, 0.85, 0], [side * 0.2 + way * 0.24, 1.15, 0], 0.1, GOLD, 3);
}

/** He keeps a pearl under his paw, she a cub: he sits in the west, she in the east. */
function lion(b: PlaceBuilder, side: -1 | 1): void {
  const stone = paint(0xb9b2a2);
  const pale = paint(0xd2cbb9);
  b.box(0, -0.4, 0, 0.92, 1.25, 1.2, DARK);
  b.box(0, 0.85, 0, 1.0, 0.12, 1.28, STONE);
  b.at(0, 0.97, -0.08, -side * 0.16, () => {
    ball(b, 0, 0.34, -0.22, [0.32, 0.36, 0.36], stone, 8, 5);
    ball(b, 0, 0.62, 0.04, [0.27, 0.42, 0.26], stone, 8, 5);
    ball(b, 0, 1.12, 0.14, [0.33, 0.32, 0.31], stone, 8, 5);
    // The mane: curls in rows, which is all one sees of it from the street.
    for (let row = 0; row < 3; row += 1)
      for (let i = 0; i < 6; i += 1) {
        const turn = Math.PI * (0.45 + (i / 5) * 1.1);
        ball(b, Math.sin(turn) * 0.32, 0.95 + row * 0.2, 0.1 + Math.cos(turn) * 0.3, [0.1, 0.1, 0.1], pale, 4, 3); // prettier-ignore
      }
    b.box(0, 0.98, 0.42, 0.32, 0.12, 0.16, stone);
    b.box(0, 1.14, 0.42, 0.36, 0.13, 0.18, pale);
    b.box(0, 1.09, 0.46, 0.24, 0.06, 0.08, paint(0x7c1613));
    for (const eye of [-1, 1]) {
      ball(b, eye * 0.13, 1.33, 0.4, [0.075, 0.07, 0.06], pale, 5, 3);
      ball(b, eye * 0.13, 1.33, 0.455, [0.035, 0.035, 0.02], paint(0x2a2520), 4, 3);
      const holds = eye === side;
      strut(b, [eye * 0.2, 0.62, 0.16], [eye * 0.2, holds ? 0.24 : 0.06, 0.4], 0.17, stone, 4);
      b.box(eye * 0.2, holds ? 0.2 : 0, 0.42, 0.2, 0.12, 0.24, pale);
    }
    if (side < 0) ball(b, -0.2, 0.12, 0.42, [0.15, 0.13, 0.15], pale, 7, 4);
    else {
      ball(b, 0.2, 0.1, 0.42, [0.12, 0.1, 0.2], pale, 6, 4);
      ball(b, 0.2, 0.15, 0.6, [0.09, 0.09, 0.09], pale, 5, 3);
    }
  });
}
