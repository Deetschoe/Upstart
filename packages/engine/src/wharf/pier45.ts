/**
 * Pier 45: three long sheds on a concrete quay, and along it the two grey ships of the last war,
 * a submarine and a freighter. They can be looked at from the quay; nobody goes aboard.
 */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { ball, layOut, strut, type Origin } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import {
  DARK,
  IRON,
  joints,
  lampPost,
  lay,
  patch,
  railing,
  underneath,
  WARM,
  WHITE,
} from './decking.js';
import { wallsOf } from './village.js';
import { ART } from './wharf-art.js';
import {
  ARCADE,
  isWithin,
  LIBERTY,
  PIER_45,
  QUAY,
  SHEDS,
  SHORE_Y,
  SUBMARINE,
  WATER_Y,
  type Rect,
  type Spot2,
} from './wharf-plan.js';

const SHED_HIGH = 7.4;
const GREY: Paint = Object.freeze({ hex: 0x87929a });
const LIGHT_GREY: Paint = Object.freeze({ hex: 0x9ca6ac });
const DECK_GREY: Paint = Object.freeze({ hex: 0x5e686d });
const RUST: Paint = Object.freeze({ hex: 0x7a3a30 });
const HULL: Paint = Object.freeze({ hex: 0x59646a });
const BLACK: Paint = Object.freeze({ hex: 0x2a3034 });
const BUFF: Paint = Object.freeze({ hex: 0xb9b19a });

/** A skin over ribs that follow each other along z, each from its right foot over to its left. */
function loft(
  b: PlaceBuilder,
  ribs: readonly (readonly Point[])[],
  paintAt: (i: number) => Paint,
): void {
  for (let k = 0; k + 1 < ribs.length; k += 1) {
    const [near, far] = [ribs[k] ?? [], ribs[k + 1] ?? []];
    for (let i = 0; i + 1 < near.length; i += 1) {
      const [p, q, r, s] = [near[i], near[i + 1], far[i + 1], far[i]];
      if (p === undefined || q === undefined || r === undefined || s === undefined) continue;
      b.quad(p, q, r, s, paintAt(i));
    }
  }
}

function shed(b: PlaceBuilder, rect: Rect, index: number): void {
  const [x0, z0, x1, z1] = rect;
  const wide = x1 - x0;
  const mid = (x0 + x1) / 2;
  const top = SHED_HIGH + wide * 0.13;
  const walls: Paint = { uv: ART.tin, hex: [0xe4e0d2, 0xd5dbd8, 0xe4e0d2][index] ?? 0xe4e0d2 };
  wallsOf(rect).forEach(({ x, z, yaw, wide: long }, side) => {
    b.at(x, 0, z, yaw, () => {
      patch(
        b,
        [
          [-long / 2, 0, 0],
          [long / 2, 0, 0],
          [long / 2, SHED_HIGH, 0],
          [-long / 2, SHED_HIGH, 0],
        ],
        long / SHED_HIGH,
        1,
        walls,
      );
      b.box(0, 0, 0.06, long, 0.7, 0.12, { hex: 0x6f6f6a });
      if (side < 2) {
        // Where the lorries used to back up to.
        for (let at = -long / 2 + 9; at < long / 2 - 6; at += 14.5) {
          b.box(at, 0, 0.06, 5, 4.7, 0.14, { hex: 0x2f5f7d }, { uv: ART.tin, hex: 0x3d7294 });
          b.panel(at + 7.2, 4.6, 0.05, 4, 1.5, { hex: 0x4b6473 });
        }
        return;
      }
      b.triangle([-wide / 2, SHED_HIGH, 0], [wide / 2, SHED_HIGH, 0], [0, top, 0], {
        hex: 0xd9d6ca,
      });
      if (index === 0 && side === 2) {
        // High enough for the round sign of the door to hang clear below it.
        b.box(0, 5.75, 0.1, 13, 1.75, 0.2, { hex: 0x3a2a1c });
        b.shining(() => {
          b.panel(0, 5.85, 0.22, 6.4, 1.6, { uv: ART.arcade });
          for (let i = 0; i < 18; i += 1) {
            const at = -6.2 + (i % 9) * 1.55;
            ball(b, at, i < 9 ? 5.83 : 7.43, 0.26, [0.09, 0.09, 0.09], WARM, 5, 3);
          }
        });
        for (const x of [-9.4, 9.4]) b.panel(x, 4.2, 0.14, 4, 2, { uv: ART.number });
      } else {
        b.box(0, 0, 0.06, 7, 5, 0.14, { hex: 0x2f5f7d });
        b.panel(0, 5.6, 0.14, 4, 2, { uv: ART.number });
      }
    });
  });
  const roof: Paint = { uv: ART.tin, hex: 0x9aa09f };
  const [n, f, l, r] = [z0 - 0.6, z1 + 0.6, x0 - 0.8, x1 + 0.8];
  const low = SHED_HIGH - 0.1;
  const tiles = Math.round((f - n) / 9);
  patch(
    b,
    [
      [r, low, f],
      [r, low, n],
      [mid, top, n],
      [mid, top, f],
    ],
    tiles,
    2,
    roof,
  );
  patch(
    b,
    [
      [l, low, n],
      [l, low, f],
      [mid, top, f],
      [mid, top, n],
    ],
    tiles,
    2,
    roof,
  );
  // A lantern of windows along the ridge.
  b.box(mid, top - 0.3, (z0 + z1) / 2, 3.2, 1.5, z1 - z0 - 14, { hex: 0x5b737f });
  b.box(mid, top + 1.2, (z0 + z1) / 2, 3.8, 0.2, z1 - z0 - 13, { hex: 0x868d8c });
}

/** Grey, low and round, with its fin in the middle: bows at +z. Nought is the sea. */
function submarine(b: PlaceBuilder): void {
  const half = SUBMARINE.long / 2;
  const along = [-1, -0.94, -0.82, -0.6, -0.3, 0, 0.3, 0.6, 0.8, 0.92, 1];
  const girth = (s: number): number =>
    4.15 * Math.sqrt(Math.max(0.004, 1 - Math.abs(s) ** (s < 0 ? 2.4 : 3.2)));
  const steps = 8;
  loft(
    b,
    along.map((s) => {
      const r = girth(s);
      return Array.from({ length: steps + 1 }, (_, i): Point => {
        const a = -0.4 + (i / steps) * (Math.PI + 0.8);
        return [Math.cos(a) * r, -1.35 + Math.sin(a) * r, s * half];
      });
    }),
    (i) => (i < 1 || i >= steps - 1 ? BLACK : HULL),
  );
  // The deck on top of the hull, which rises to the bows and ends in a sharp edge.
  const deck = [-0.9, -0.7, -0.3, 0.3, 0.62, 0.82, 0.96, 1.015];
  loft(
    b,
    deck.map((s) => {
      const up = 3.25 + (s > 0.4 ? ((s - 0.4) / 0.6) ** 2 * 1.5 : 0);
      const w = 1.75 * Math.min(1, (1.03 - s) * 3.4, (s + 1) * 4);
      const z = s * half;
      return [
        [w * 1.12, 0.6, z],
        [w, up, z],
        [-w, up, z],
        [-w * 1.12, 0.6, z],
      ];
    }),
    (i) => (i === 1 ? { hex: 0x4a443c } : HULL),
  );
  const fin = [
    [-7, 0.5],
    [-5.6, 1.25],
    [2, 1.35],
    [4.2, 1.1],
    [5.4, 0.35],
  ] as const;
  loft(
    b,
    fin.map(([z, w]) => {
      const up = z > 1 ? 6.6 : 5.4;
      return [
        [w, 3.1, z],
        [w, up, z],
        [-w, up, z],
        [-w, 3.1, z],
      ];
    }),
    (i) => (i === 1 ? DARK : LIGHT_GREY),
  );
  for (const [z, up] of [
    [-0.4, 11.4],
    [-1.8, 10.2],
    [-3.2, 8.4],
  ] as const) {
    strut(b, [0, 5.2, z], [0, up * 0.75, z], 0.42, LIGHT_GREY);
    strut(b, [0, up * 0.75, z], [0, up, z], 0.16, IRON);
  }
  strut(b, [0, 7.6, -2.6], [0, 7.6, -0.2], 0.12, IRON);
  // Its gun, and the wires from the fin to both ends.
  b.tin(0, 3.25, 12, 0.7, 0.45, 1, LIGHT_GREY, { sides: 8 });
  strut(b, [0, 4.4, 11.2], [0, 5, 17.4], 0.2, LIGHT_GREY);
  strut(b, [0, 6.6, 5], [0, 5, half * 0.94], 0.05, IRON);
  strut(b, [0, 5.4, -6.8], [0, 3.4, -half * 0.86], 0.05, IRON);
  for (const s of [-1, 1]) {
    railing(b, [s * 1.7, -36], [s * 1.7, -9], 3.2, 3.2, IRON);
    railing(b, [s * 1.7, 19], [s * 1.7, 30], 3.2, 3.2, IRON);
  }
  // A way aboard, with a chain across it.
  b.quad([1.5, 3.4, -11], [1.5, 3.4, -12.4], [10.6, 3.55, -12.4], [10.6, 3.55, -11], {
    hex: 0x9a8b78,
  });
  b.quad([1.5, 3.3, -12.4], [1.5, 3.3, -11], [10.6, 3.45, -11], [10.6, 3.45, -12.4], DARK);
  for (const z of [-11, -12.4]) railing(b, [1.6, z], [10.5, z], 3.42, 3.55, IRON);
}

/** The freighter: three masts with their booms, and the house in the middle. Bows at +z. */
function liberty(b: PlaceBuilder): void {
  const half = LIBERTY.long / 2;
  const beam = 8.6;
  const deckY = (s: number): number => 7.2 + (s > 0 ? s * s * 3.6 : s * s * 1.7);
  const widthAt = (s: number): number =>
    beam *
    (s > 0.55
      ? Math.max(0.02, 1 - ((s - 0.55) / 0.45) ** 1.9)
      : s < -0.76
        ? 1 - ((-s - 0.76) / 0.24) ** 2.2 * 0.55
        : 1);
  const along = [-1, -0.95, -0.88, -0.76, -0.4, 0, 0.4, 0.55, 0.68, 0.8, 0.9, 0.96, 1];
  loft(
    b,
    along.map((s) => {
      const [w, up, z] = [widthAt(s), deckY(s), s * half];
      // The bows lean out over the water, and so does the round of the stern.
      const under = Math.abs(s) > 0.9 ? z - Math.sign(s) * 3.4 : z;
      const foot = w * (Math.abs(s) > 0.6 ? 0.72 : 0.99);
      return [
        [foot, -0.6, under],
        [foot, 1.5, under],
        [w, up, z],
        [w - Math.min(0.2, w * 0.4), up - 0.9, z],
        [-(w - Math.min(0.2, w * 0.4)), up - 0.9, z],
        [-w, up, z],
        [-foot, 1.5, under],
        [-foot, -0.6, under],
      ];
    }),
    (i) => [RUST, GREY, DECK_GREY, DECK_GREY, DECK_GREY, GREY, RUST][i] ?? GREY,
  );
  const stern = widthAt(-1);
  b.at(0, 0, -half, Math.PI, () => {
    b.quad(
      [-stern * 0.72, -0.6, -3.4],
      [stern * 0.72, -0.6, -3.4],
      [stern, 8.9, 0],
      [-stern, 8.9, 0],
      GREY,
    );
  });
  const d = 6.3;
  // Hatches, and the house with its bridge and its funnel.
  for (const z of [52, 34, 21, -24, -44]) {
    b.box(0, d, z, 6.4, 1.3, z === 34 ? 12 : 8.5, LIGHT_GREY, LIGHT_GREY);
    b.box(0, d + 1.3, z, 6.8, 0.12, z === 34 ? 12.4 : 8.9, { hex: 0x6a6657 });
  }
  const glass: Paint = { hex: 0x33454f };
  for (const [y, w, l, z] of [
    [d, 15.4, 18, -2],
    [d + 2.6, 13.6, 16, -2],
    [d + 5.2, 11.4, 9.5, 1.2],
    [d + 7.8, 9.2, 5.4, 2.6],
  ] as const) {
    b.box(0, y, z, w, 2.6, l, LIGHT_GREY);
    b.box(0, y + 2.55, z, w + 0.9, 0.14, l + 0.9, GREY);
    for (const [x, at, yaw, long] of [
      [w / 2 + 0.03, z, Math.PI / 2, l],
      [-w / 2 - 0.03, z, -Math.PI / 2, l],
      [0, z + l / 2 + 0.03, 0, w],
    ] as const)
      b.at(x, y, at, yaw, () => {
        for (let k = -long / 2 + 1; k < long / 2 - 0.5; k += 1.9)
          b.panel(k, 1.25, 0, 0.75, 0.75, glass);
      });
  }
  for (const s of [-1, 1]) {
    b.box(s * 6.7, d + 7.7, 3.6, 4.4, 1.1, 2, LIGHT_GREY);
    // Boats under their davits.
    for (const z of [-6.4, 0.6]) {
      ball(b, s * 7.6, d + 4.6, z, [1.05, 0.75, 3.1], WHITE, 8, 4);
      for (const k of [-2.2, 2.2])
        strut(b, [s * 6.4, d + 2.7, z + k], [s * 7.6, d + 6.4, z + k], 0.14, GREY);
    }
  }
  b.tin(0, d + 5.2, -6.4, 1.75, 1.6, 6.6, GREY, { sides: 12, top: DARK });
  b.tin(0, d + 10.2, -6.4, 1.67, 1.63, 0.9, { hex: 0x2b3c55 }, { sides: 12, top: null });
  for (const z of [43, 14.5, -34]) {
    strut(b, [0, d, z], [0, 24, z], 0.72, BUFF);
    strut(b, [0, 24, z], [0, 30.5, z], 0.34, BUFF);
    b.box(0, 22.6, z, 5.4, 0.3, 0.7, BUFF);
    b.tin(0, d, z, 1.7, 1.5, 2.6, LIGHT_GREY, { sides: 8 });
    for (const [side, way] of [
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, -1],
    ] as const) {
      if (z === 14.5 && way < 0) continue;
      strut(b, [side * 1.4, d + 2.6, z + way * 0.6], [side * 3.4, 18.4, z + way * 10.6], 0.3, BUFF);
      strut(b, [side * 3.4, 18.4, z + way * 10.6], [side * 2.4, 22.8, z], 0.05, IRON);
      strut(b, [side * 8.2, 7.2, z + way * 3.4], [0, 23.8, z], 0.05, IRON);
    }
  }
  // Tubs with guns in them at both ends.
  for (const [z, y, way] of [
    [57.6, 9.6, 1],
    [-61, 8.2, -1],
  ] as const) {
    b.tin(0, y - 1.6, z, 1.6, 2.4, 2.4, GREY, { sides: 10, top: DECK_GREY });
    b.tin(0, y + 0.8, z, 0.6, 0.45, 0.9, LIGHT_GREY, { sides: 7 });
    strut(b, [0, y + 1.4, z], [0, y + 2.5, z + way * 4.4], 0.22, LIGHT_GREY);
  }
  strut(b, [0, 10, half - 1], [0, 13.4, half - 1], 0.12, WHITE);
  // The gangway, along her side down to the quay.
  b.quad([8.7, 7.3, 4], [9.9, 7.3, 4], [9.9, 3.7, -12], [8.7, 3.7, -12], { hex: 0x9a8b78 });
  for (const x of [8.7, 9.9]) railing(b, [x, -12], [x, 4], 3.7, 7.3, WHITE);
}

const QUAY_LAMPS: readonly Spot2[] = Object.freeze([
  [4, 60],
  [4, 100],
  [4, 140],
  [4, 180],
  [4, 220],
  [4, 262],
  [4, 306],
  [4, 350],
] as const);
/** Along the water, where there is no ship: from and to on the quay's axes. */
const RAILS: readonly (readonly [number, number])[] = Object.freeze([
  [12, 76],
  [176, 220],
  [360, 396],
]);

/** `b` stands at sea level at `at`, unturned. */
export function* raisePier45(b: PlaceBuilder, at: Origin): Building<void> {
  const onQuay = (y: number, build: () => void): void => {
    b.at(QUAY.x - at.x, y - at.y, QUAY.z - at.z, QUAY.yawRad, build);
  };
  const ring = PIER_45.map(([x, z]): Spot2 => [x - at.x, z - at.z]);
  yield* lay(b, ring, 48, { hex: 0xa19f97 }, () => SHORE_Y - at.y + 0.02);
  // The deck was poured in slabs, and a lorry has its lines to keep to.
  const quay = layOut({ x: QUAY.x, y: SHORE_Y, z: QUAY.z }, QUAY.yawRad);
  onQuay(SHORE_Y, () => {
    joints(b, [-6, 6, 98, 306], 8, 10, (x, z) => isWithin(PIER_45, ...quay.out(x, z)));
    for (let z = 8; z < 312; z += 6)
      b.quad(
        [4.83, 0.036, z + 1.5],
        [4.97, 0.036, z + 1.5],
        [4.97, 0.036, z - 1.5],
        [4.83, 0.036, z - 1.5],
        { hex: 0xe5c15a },
      );
  });
  b.at(0, SHORE_Y - at.y, 0, 0, () => {
    underneath(b, ring, 0, ring.length - 1, WATER_Y - SHORE_Y);
  });
  yield;
  for (const [i, rect] of SHEDS.entries()) {
    onQuay(SHORE_Y, () => {
      shed(b, rect, i);
    });
    yield;
  }
  b.at(QUAY.x - at.x, WATER_Y - at.y, QUAY.z - at.z, QUAY.yawRad, () => {
    b.at(SUBMARINE.x, 0, SUBMARINE.z, 0, () => {
      submarine(b);
    });
  });
  yield;
  b.at(QUAY.x - at.x, WATER_Y - at.y, QUAY.z - at.z, QUAY.yawRad, () => {
    b.at(LIBERTY.x, 0, LIBERTY.z, 0, () => {
      liberty(b);
    });
  });
  yield;
  onQuay(SHORE_Y, () => {
    for (const [x, z] of QUAY_LAMPS) lampPost(b, x, z);
    for (const [from, to] of RAILS) railing(b, [0.5, from], [0.5, to]);
    for (let z = 82; z < 360; z += 13) {
      if (z > 176 && z < 224) continue;
      b.tin(0.7, 0, z, 0.26, 0.2, 0.42, DARK, { sides: 7 });
      b.tin(0.7, 0.42, z, 0.36, 0.3, 0.16, DARK, { sides: 7 });
    }
    // Pots for the crabs, stacked till the season.
    for (let i = 0; i < 7; i += 1)
      for (let k = 0; k < 3 - (i % 2); k += 1)
        b.tin(
          51 + (i % 2) * 1.25,
          k * 0.42,
          60 + i * 1.2,
          0.55,
          0.55,
          0.36,
          { hex: i % 3 === 0 ? 0xd98a34 : 0x5b6a5e },
          { sides: 9 },
        );
  });
}

export function pier45Solids(): readonly Blocker[] {
  const quay = layOut({ x: QUAY.x, y: SHORE_Y, z: QUAY.z }, QUAY.yawRad);
  const long = SUBMARINE.long / 2;
  return [
    // The wall round the arcade's door has the door itself in it, which stands in front.
    ...SHEDS.map(([x0, z0, x1, z1]) => quay.solid(x0, z0, x1, z1, SHED_HIGH + 4)),
    quay.solid(SUBMARINE.x - 4, SUBMARINE.z - long, SUBMARINE.x + 4, SUBMARINE.z + long, 4),
    quay.solid(
      LIBERTY.x - 8.6,
      LIBERTY.z - LIBERTY.long / 2,
      LIBERTY.x + 8.6,
      LIBERTY.z + LIBERTY.long / 2,
      14,
    ),
    ...QUAY_LAMPS.map(([x, z]) => quay.solid(x - 0.18, z - 0.18, x + 0.18, z + 0.18, 4)),
    ...RAILS.map(([from, to]) => quay.fence(0.5, from, 0.5, to, 1.12, 0.24)),
    quay.fence(LIBERTY.x + 8.7, LIBERTY.z - 12, LIBERTY.x + 9.9, LIBERTY.z - 12, 1.3, 0.3),
    quay.solid(50.4, 59.4, 52.9, 68, 1.3),
  ];
}

/** The foot of the arcade's door in the wall of the first shed, and the way out of it. */
export function arcadeFoot(): { x: number; z: number; headingRad: number } {
  const quay = layOut({ x: QUAY.x, y: SHORE_Y, z: QUAY.z }, QUAY.yawRad);
  const [x, z] = quay.out(ARCADE.x, ARCADE.z);
  const turned = QUAY.yawRad + Math.PI;
  return { x, z, headingRad: turned };
}
