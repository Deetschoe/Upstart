/**
 * Hyde Street Pier and what lies at it: the square-rigged ship without her sails, the white ferry
 * with a wheel in her sides, a steam tug, and on the planks what has been taken off others.
 */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { ball, facingOut, lathe, outlined, strut } from '../sights/shapes.js';
import { DARK, IRON, lampPost, lay, planter, railing, RAIL, slat, TIMBER, underneath, WARM, WHITE } from '../wharf/decking.js'; // prettier-ignore
import type { Spot2 } from '../wharf/wharf-plan.js';
import type { Blocker } from '../world/blockers.js';
import { block, board, hipRoof, painted } from './kit.js';
import { ART } from './north-art.js';
import {
  halfAt,
  lid,
  outlineOf,
  planked,
  shipRail,
  stadium,
  wallRound,
  type Rib,
} from './round.js';
import { FERRY_BOAT, SHIP_PIER, SHIP_PIER_Y, SQUARE_RIGGER, WATER_Y } from './shore-plan.js';

const RED: Paint = Object.freeze({ hex: 0x8d2f28 });
const TAR: Paint = Object.freeze({ hex: 0x1d2c2b });
const SHELL: Paint = Object.freeze({ hex: 0xf2efe4 });
const BUFF: Paint = Object.freeze({ hex: 0xd9a655 });
const PLANKS: Paint = Object.freeze({ uv: ART.planks });
const TEAK: Paint = Object.freeze({ hex: 0xb48a5a });
const ROPE: Paint = Object.freeze({ hex: 0x2a2622 });

/** Her deck where the gangway comes aboard, and where that is. */
const GANG_Z = -8;
const GANG_HALF = 1.1;
const GANG_M = 15.6;

/** The square-rigger from stern to bow, in metres from her middle and over the water. */
const RIGGER: readonly Rib[] = Object.freeze([
  [-39, 0.5, 3, 7],
  [-34, 2.6, 4.7, 6.3],
  [-22, 4.8, 5.8, 5.6],
  // Two more where her side is open for the gangway: straight between their neighbours.
  [GANG_Z - GANG_HALF, 5.15, 5.86, 5.36],
  [GANG_Z + GANG_HALF, 5.21, 5.87, 5.33],
  [0, 5.4, 5.9, 5.2],
  [20, 4.4, 5.7, 5.5],
  [31, 1.8, 3.9, 6.2],
  [37, 0.2, 1.5, 6.9],
  [39.5, 0.05, 0.1, 7.2],
] as const);
const BULWARK = 1.05;
const deckAt = (z: number): number => {
  for (let i = 0; i + 1 < RIGGER.length; i += 1) {
    const [p, q] = [RIGGER[i], RIGGER[i + 1]];
    if (p === undefined || q === undefined || z < p[0] || z > q[0]) continue;
    return p[3] + ((q[3] - p[3]) * (z - p[0])) / (q[0] - p[0]) - BULWARK;
  }
  return 5;
};

/** A mast in three lengths, its yards across it, and the ropes that hold it up. */
function mast(b: PlaceBuilder, z: number, high: number, yards: number): void {
  const foot = deckAt(z);
  const [low, mid] = [foot + high * 0.4, foot + high * 0.72];
  b.tin(0, foot, z, 0.44, 0.36, high * 0.4, BUFF, { sides: 7, top: null });
  b.tin(0, low - 1.6, z + 0.5, 0.28, 0.22, mid - low + 1.6, BUFF, { sides: 6, top: null });
  b.tin(0, mid - 1.2, z + 0.9, 0.18, 0.08, high * 0.28 + 1.2, { hex: 0x9c6b3c }, { sides: 5 });
  b.box(0, low - 0.2, z + 0.2, 3.4, 0.18, 2.2, SHELL);
  for (let i = 0; i < yards; i += 1) {
    const t = i / Math.max(1, yards - 1);
    const y = foot + high * (0.33 + 0.55 * t);
    const half = 12.4 - t * 6.6;
    // Thicker in the middle than at its ends, which the eye does notice against the sky.
    for (const s of [-1, 1]) strut(b, [0, y, z + 0.9], [s * half, y, z + 0.9], 0.34 - t * 0.14, i < 2 ? BUFF : TAR, 3); // prettier-ignore
    // The lines they are hung from.
    for (const s of [-1, 1])
      slat(b, [s * half * 0.96, y, z + 0.9], [0, y + 3, z + 0.7], 0.06, ROPE);
  }
  const wide = (halfAt(RIGGER, z) ?? 5) - 0.1;
  for (const s of [-1, 1]) {
    for (const back of [0, 1.1, 2.2, 3.3])
      slat(b, [s * wide, foot + BULWARK, z - back], [s * 0.4, low, z], 0.08, ROPE);
    for (const up of [0.18, 0.36, 0.54, 0.72]) {
      const at = (back: number): Point => [s * (wide + (0.4 - wide) * up), foot + BULWARK + (low - foot - BULWARK) * up, z - back * (1 - up)]; // prettier-ignore
      slat(b, at(0), at(3.3), 0.06, ROPE);
    }
    slat(b, [s * wide, foot + BULWARK, z - 4.6], [0, mid, z + 0.5], 0.06, ROPE);
  }
}

function squareRigger(b: PlaceBuilder): void {
  const low = -0.6;
  planked(b, RIGGER, low, [[0, 0.24, RED], [0.24, 0.5, TAR], [0.5, 0.78, SHELL], [0.78, 1, TAR]], { under: BULWARK, paint: PLANKS }, [GANG_Z - GANG_HALF, GANG_Z + GANG_HALF]); // prettier-ignore
  // The painted ports along the white, that once made pirates think twice.
  for (let z = -30; z <= 30; z += 4.4) {
    const [half, up] = [halfAt(RIGGER, z), deckAt(z) + BULWARK];
    if (half === null) continue;
    for (const s of [-1, 1])
      b.at(s * (half + 0.03), 0, z, (s * Math.PI) / 2, () => {
        b.panel(0, low + (up - low) * 0.57, 0, 1.15, 0.95, DARK);
      });
  }
  mast(b, 22, 41, 6);
  mast(b, -2, 43, 6);
  mast(b, -23, 37, 5);
  const bow = deckAt(38);
  strut(b, [0, bow + 0.4, 34], [0, bow + 5.4, 53], 0.5, BUFF);
  strut(b, [0, bow + 4.9, 50], [0, bow + 7.2, 58.5], 0.26, TAR, 3);
  // The stays between the masts, down to the spar over the bow.
  for (const [p, q] of [
    [
      [0, 47, 23],
      [0, bow + 7, 58],
    ],
    [
      [0, 34, 22.6],
      [0, bow + 5.2, 52],
    ],
    [
      [0, 21, 22.2],
      [0, bow + 1, 36],
    ],
    [
      [0, 48, -1],
      [0, 21, 22],
    ],
    [
      [0, 34, -1.4],
      [0, 6, 20],
    ],
    [
      [0, 42, -22],
      [0, 21, -2],
    ],
    [
      [0, 30, -22.4],
      [0, 6, -4],
    ],
    [
      [0, 42, -22],
      [0, 7.4, -39],
    ],
  ] as const)
    slat(b, p, q, 0.07, ROPE);
  // The boom over the stern.
  strut(b, [0, 9, -23.6], [0, 10.4, -37], 0.3, BUFF);
  for (const [z, long, wide, high] of [
    [12, 9, 5, 2.3],
    [-12, 7, 4.2, 2.2],
  ] as const) {
    b.box(0, deckAt(z), z, wide, high, long, SHELL);
    b.box(0, deckAt(z) + high, z, wide + 0.4, 0.14, long + 0.4, TEAK);
    for (const s of [-1, 1])
      b.at((s * wide) / 2, deckAt(z), z, (s * Math.PI) / 2, () => {
        for (const x of [-long / 4, long / 4]) b.panel(x, 1.1, 0.02, 0.7, 0.6, { hex: 0x2b3f4b });
        b.panel(0, 0.1, 0.02, 0.8, 1.9, TEAK);
      });
  }
  for (const z of [3.5, -17]) {
    b.box(0, deckAt(z), z, 3.4, 0.7, 4, TEAK);
    b.box(0, deckAt(z) + 0.7, z, 3, 0.1, 3.6, { hex: 0x6f6a5c });
  }
  // What her wheel stands at, and the frame of her bell.
  b.box(0, deckAt(-32), -31.7, 0.8, 0.9, 0.9, TEAK);
  b.box(0, deckAt(29), 29, 1.4, 0.14, 0.14, TEAK);
  for (const s of [-0.6, 0.6]) b.box(s, deckAt(29), 29, 0.14, 1.7, 0.14, TEAK);
  b.box(0, deckAt(29) + 1.62, 29, 1.5, 0.12, 0.3, TEAK);
  // The gangway across to the planks, on her right.
  const [y0, y1] = [SHIP_PIER_Y - WATER_Y, deckAt(GANG_Z)];
  const up: readonly [Point, Point, Point, Point] = [
    [5.6, y1, GANG_Z + 1],
    [GANG_M, y0 + 0.05, GANG_Z + 1],
    [GANG_M, y0 + 0.05, GANG_Z - 1],
    [5.6, y1, GANG_Z - 1],
  ];
  b.quad(...up, { hex: 0xa9a294 });
  b.quad(up[1], up[0], up[3], up[2], DARK);
  for (const s of [-1, 1])
    for (const over of [0.5, 1])
      slat(b, [5.6, y1 + over, GANG_Z + s], [GANG_M, y0 + over, GANG_Z + s], 0.07, WHITE);
}

/** Her wheel round its hub, and her bell under what it hangs from: both move. */
export function shipWheel(b: PlaceBuilder): void {
  for (let i = 0; i < 10; i += 1) {
    const [p, q] = [i, i + 1].map((k) => (k / 10) * Math.PI * 2) as [number, number];
    const rim = (a: number, r: number): Point => [Math.sin(a) * r, Math.cos(a) * r, 0];
    strut(b, rim(p, 0.72), rim(q, 0.72), 0.08, TIMBER, 3);
    if (i % 2 === 0) strut(b, rim(p, 0.1), rim(p, 0.95), 0.05, TEAK, 3);
  }
}
export function shipBell(b: PlaceBuilder): void {
  lathe(b, 0, -0.58, 0, [[0.32, 0], [0.24, 0.16], [0.2, 0.42], [0.08, 0.54], [0, 0.56]], { hex: 0xd8a63c }, 9); // prettier-ignore
  strut(b, [0, -0.2, 0], [0, -0.85, 0], 0.03, ROPE, 3);
}

/** The ferry that is the same at both ends, so that she never had to turn round. */
function ferryBoat(b: PlaceBuilder, night: boolean): void {
  const hull: readonly Rib[] = [
    [-41.5, 0.1, 0.4, 3],
    [-36, 2.6, 6, 2.6],
    [-24, 7.6, 11, 2.3],
    [0, 8.6, 12, 2.2],
    [24, 7.6, 11, 2.3],
    [36, 2.6, 6, 2.6],
    [41.5, 0.1, 0.4, 3],
  ];
  planked(b, hull, -0.5, [[0, 0.3, RED], [0.3, 0.55, TAR], [0.55, 1, SHELL]], { under: 0.05, paint: PLANKS }); // prettier-ignore
  const wall = painted(ART.ferry);
  const lit = night ? painted(ART.ferryLit) : null;
  const deck: Paint = { hex: 0xc9c3b2 };
  const main = stadium(70, 21, 6);
  wallRound(b, main, 2.2, 4.2, 17, wall, lit);
  lid(b, main, 6.4, deck);
  // Open at both ends, where the cars once drove on.
  for (const s of [0, Math.PI])
    b.at(0, 2.25, 0, s, () => {
      b.panel(0, 0, 35.1, 7.6, 3.4, DARK);
      for (const x of [-3.8, 3.8]) b.box(x, 0, 35.2, 0.4, 3.6, 0.3, SHELL);
    });
  shipRail(b, stadium(72, 22, 5), 6.4, WHITE);
  const saloon = stadium(56, 16, 5);
  wallRound(b, saloon, 6.4, 3.6, 14.4, wall, lit);
  lid(b, stadium(60, 19, 5), 10.1, deck);
  shipRail(b, stadium(60, 18.6, 5), 10.1, WHITE);
  // The clerestory, the two wheelhouses, the funnel and the beam that rocked over it.
  b.box(0, 10.1, 0, 6, 1.5, 34, SHELL);
  b.box(0, 11.6, 0, 6.6, 0.2, 34.6, deck);
  for (const s of [0, Math.PI])
    b.at(0, 10.1, 0, s, () => {
      b.at(0, 0, 23.5, 0, () => {
        block(b, 0, 5, 1.2, 4.4, 5, SHELL);
        block(b, 1.2, 4.9, 1.2, 4.3, 5, { hex: 0x35484f });
        block(b, 2.4, 5, 0.5, 4.4, 5, SHELL);
        hipRoof(b, 2.9, 5, 4.4, 0.8, 0.5, 4, { hex: 0x8a2f28 });
      });
      b.tin(0, 0, 18, 0.1, 0.05, 11, BUFF, { sides: 5 });
    });
  b.tin(0, 10.1, 4, 1.7, 1.6, 9.4, TAR, { sides: 12, top: DARK });
  b.tin(0, 17.6, 4, 1.78, 1.78, 0.5, RED, { sides: 12, top: null });
  for (const x of [-3.6, 3.6])
    for (const z of [-4, 10]) {
      b.tin(x, 10.1, z, 0.4, 0.4, 2.2, SHELL, { sides: 7, top: null });
      ball(b, x, 12.5, z + 0.2, [0.62, 0.62, 0.62], RED, 7, 5);
    }
  strut(b, [0, 14.6, -9.5], [0, 15.8, -1.5], 0.9, IRON);
  for (const s of [-1, 1]) strut(b, [s * 2, 10.1, -5.5], [0, 15.2, -5.5], 0.4, SHELL);
  // The boxes her wheels turn in.
  for (const s of [-1, 1])
    b.at(s * 11.9, 2.3, 0, (s * Math.PI) / 2, () => {
      b.box(0, 0, -0.3, 13, 4.4, 1, SHELL);
      for (let i = 0; i < 6; i += 1) {
        const [p, q] = [i, i + 1].map((k) => (k / 6) * Math.PI) as [number, number];
        b.triangle([0, 0.6, 0.24], [Math.cos(p) * 5.4, 0.6 + Math.sin(p) * 3.4, 0.24], [Math.cos(q) * 5.4, 0.6 + Math.sin(q) * 3.4, 0.24], i % 2 === 0 ? BUFF : RED); // prettier-ignore
      }
    });
}

/** A tug with a high bow, a tall thin funnel and tyres down her sides. */
function tug(b: PlaceBuilder): void {
  const hull: readonly Rib[] = [
    [-14, 0.8, 2.3, 2.6],
    [-9, 2.6, 3.6, 2.2],
    [2, 3.4, 3.9, 2.3],
    [10, 1.6, 2.7, 3.2],
    [14.5, 0.05, 0.2, 4],
  ];
  planked(
    b,
    hull,
    -0.5,
    [
      [0, 0.32, RED],
      [0.32, 1, TAR],
    ],
    { under: 0.6, paint: PLANKS },
  );
  b.box(0, 1.7, -1, 4.6, 2.5, 13, { hex: 0xb5552f });
  b.box(0, 4.2, -1, 5, 0.16, 13.6, SHELL);
  b.box(0, 4.3, 3.4, 3.4, 2.3, 3, { hex: 0xb5552f });
  b.box(0, 5.2, 3.4, 3.5, 0.9, 3.1, { hex: 0x2b3f4b });
  b.box(0, 6.6, 3.4, 4, 0.16, 3.8, SHELL);
  b.tin(0, 4.3, -1.8, 0.85, 0.8, 6.2, SHELL, { sides: 10, top: DARK });
  b.tin(0, 9.2, -1.8, 0.87, 0.87, 1.4, TAR, { sides: 10, top: null });
  b.tin(0, 6.7, 2.4, 0.12, 0.06, 7, BUFF, { sides: 5 });
  for (const s of [-1, 1])
    for (const z of [-8, -3, 2, 7]) ball(b, s * ((halfAt(hull, z) ?? 3) + 0.1), 1.3, z, [0.22, 0.5, 0.5], DARK, 6, 5); // prettier-ignore
}

/** One of the small boats the fishermen brought the shape of from home. */
function felucca(b: PlaceBuilder): void {
  const hull: readonly Rib[] = [
    [-4, 0.1, 0.3, 1.7],
    [-1.6, 0.9, 1.4, 1.3],
    [1.4, 0.9, 1.35, 1.35],
    [4.2, 0.05, 0.1, 2],
  ];
  planked(b, hull, 0.4, [[0, 0.45, { hex: 0x2c5f9e }], [0.45, 0.8, SHELL], [0.8, 1, { hex: 0xe0a52c }]], { under: 0.2, paint: TEAK }); // prettier-ignore
  b.tin(0, 1.2, 0.9, 0.11, 0.07, 5.6, TEAK, { sides: 5 });
  strut(b, [0, 3.4, 2.9], [0, 7.6, -3.6], 0.13, TEAK, 3);
  strut(b, [0, 3.5, 2.7], [0, 7.5, -3.4], 0.3, SHELL);
  for (const z of [-1.8, 1.8]) b.box(0, 0, z, 2.2, 0.55, 0.3, TIMBER);
}

/** The wheel off one of the old steamers, standing on the planks taller than a house. */
function paddleWheel(b: PlaceBuilder): void {
  const paint: Paint = { hex: 0x9c3b2a };
  for (const x of [-1.5, 1.5])
    for (let i = 0; i < 14; i += 1) {
      const [p, q] = [i, i + 1].map((k) => (k / 14) * Math.PI * 2) as [number, number];
      const on = (a: number, r: number): Point => [x, 3.5 + Math.cos(a) * r, Math.sin(a) * r];
      strut(b, on(p, 3.3), on(q, 3.3), 0.2, paint, 3);
      strut(b, on(p, 2.1), on(q, 2.1), 0.14, paint, 3);
      if (i % 2 === 0) strut(b, on(p, 0.3), on(p, 3.3), 0.16, paint, 3);
    }
  for (let i = 0; i < 14; i += 1) {
    const a = ((i + 0.5) / 14) * Math.PI * 2;
    const [y, z] = [3.5 + Math.cos(a) * 3, Math.sin(a) * 3];
    strut(b, [-1.6, y, z], [1.6, y, z], 0.34, { hex: 0xb1492f });
  }
  strut(b, [-2.1, 3.5, 0], [2.1, 3.5, 0], 0.5, IRON);
  for (const x of [-2, 2])
    for (const s of [-1, 1]) strut(b, [x, 0, s * 1.8], [x, 3.5, 0], 0.3, TIMBER);
}

/** The engine that pulled the logs and the cargo: a boiler standing up, a drum, a chimney. */
function donkey(b: PlaceBuilder): void {
  for (const x of [-0.9, 0.9]) b.box(x, 0, 0, 0.35, 0.4, 5, TIMBER);
  b.tin(0, 0.4, 1.4, 0.8, 0.8, 2.2, IRON, { sides: 10 });
  b.tin(0, 2.6, 1.4, 0.7, 0.2, 0.4, IRON, { sides: 10 });
  b.tin(0, 3, 1.4, 0.18, 0.2, 1.8, IRON, { sides: 7, top: DARK });
  strut(b, [-0.9, 1, -0.8], [0.9, 1, -0.8], 0.7, { hex: 0x7b5c3c });
  strut(b, [-1.1, 1.1, -0.8], [1.1, 1.1, -0.8], 0.24, IRON);
}

/** The frame over the way in, with the name of the pier on it. */
function gate(b: PlaceBuilder, night: boolean): void {
  const cream: Paint = { hex: 0xeadfae };
  for (const x of [-6.4, 6.4]) {
    for (const z of [-0.9, 0.9]) b.box(x, 0, z, 0.5, 6.8, 0.5, cream);
    strut(b, [x, 5.2, 0.9], [x - Math.sign(x) * 1.7, 6.8, 0.9], 0.3, cream);
    b.box(x, 0, 0, 0.9, 0.5, 2.6, cream);
  }
  for (const z of [-0.9, 0.9]) b.box(0, 6.8, z, 15.4, 0.55, 0.4, cream);
  for (let x = -7; x <= 7; x += 2) b.box(x, 7.35, 0, 0.24, 0.24, 2.9, cream);
  board(b, 0, 7.75, 1, 8.6, 1.6, ART.hydePier, night);
  b.shining(() => {
    for (const x of [-6.4, 6.4]) b.tin(x, 5, 1.35, 0.12, 0.2, 0.36, WARM, { sides: 6 });
  });
}

function kiosk(b: PlaceBuilder, hex: number): void {
  block(b, 0, 3.2, 2.9, 3.2, 3.2, { hex });
  hipRoof(b, 2.9, 3.2, 3.2, 1.2, 0.6, 4, { hex: 0x6f7674 });
  for (let i = 0; i < 4; i += 1)
    b.at(0, 0, 0, (i * Math.PI) / 2, () => {
      b.panel(0, 1.05, 1.62, 2, 1.2, i % 2 === 0 ? { hex: 0xffe2a8 } : { hex: 0x3b4d52 });
      b.box(0, 0.9, 1.7, 2.3, 0.08, 0.3, SHELL);
    });
}

// -- Where all of it is ------------------------------------------------------------------------------

/** The pier runs this way from its gate, and across it to the left of that. */
const HEAD: Spot2 = [-142, -3329];
const WAY_RAD = Math.atan2(-182, -166);
const [ux, uz] = [Math.sin(WAY_RAD), Math.cos(WAY_RAD)];
/** So far out along the middle of the planks, and so far to the side. */
const on = (along: number, off: number): Spot2 => [
  HEAD[0] + ux * along + uz * off,
  HEAD[1] + uz * along - ux * off,
];
const TUG = Object.freeze({ x: -182, z: -3389, yawRad: 0.82 });
/** What stands on the planks and is solid: along, off, and how wide it is. */
const STANDING = Object.freeze([
  [38, 3.6, 4.6],
  [66, -3.8, 3.8],
  [96, 4.4, 3.4],
  [14, -5.2, 3.6],
  [132, 4, 3.2],
] as const);

export function* raiseShips(b: PlaceBuilder, night: boolean): Generator<void, void, void> {
  const y = SHIP_PIER_Y;
  yield* lay(b, SHIP_PIER, 4, PLANKS, () => y + 0.03);
  // The land is at its first and last corners, and the water everywhere else.
  b.at(0, y, 0, 0, () => {
    underneath(b, SHIP_PIER, 1, 8, WATER_Y - y);
  });
  yield;
  for (let i = 1; i < 8; i += 1) {
    const [p, q] = [SHIP_PIER[i], SHIP_PIER[i + 1]];
    if (p !== undefined && q !== undefined) railing(b, p, q, y, y, { hex: 0x2f5a48 });
  }
  yield;
  const place = (along: number, off: number, yaw: number, build: () => void): void => {
    const [x, z] = on(along, off);
    b.at(x, y, z, WAY_RAD + yaw, build);
  };
  place(3, 0, Math.PI, () => {
    gate(b, night);
  });
  place(38, 3.6, 0, () => {
    paddleWheel(b);
  });
  place(66, -3.8, 0, () => {
    donkey(b);
  });
  place(96, 4.4, 0.3, () => {
    felucca(b);
  });
  place(14, -5.2, 0, () => {
    kiosk(b, 0x7d5b41);
  });
  place(132, 4, 0, () => {
    kiosk(b, 0x4b6a5c);
  });
  yield;
  for (let along = 24; along < 236; along += 30) {
    const [x, z] = on(along, along % 60 === 24 ? -6.2 : 6.2);
    lampPost(b, x, z, y, 4.6);
  }
  for (const [along, off] of [
    [8, 5.4],
    [22, -6],
    [22, 6],
  ] as const) {
    const [x, z] = on(along, off);
    planter(b, x, z, 0xe4574a, y);
  }
  // Barrels, coils of rope and crates, where they were put down.
  for (const [along, off, kind] of [
    [50, 5.6, 0],
    [51.4, 5.3, 0],
    [78, -6, 1],
    [80, -5.6, 0],
    [112, 5.8, 2],
    [150, -5.8, 1],
    [152, -5.2, 2],
    [182, 5.6, 0],
    [205, -5.4, 2],
  ] as const)
    // prettier-ignore
    place(along, off, along, () => {
      if (kind === 0) lathe(b, 0, 0, 0, [[0.34, 0], [0.44, 0.5], [0.34, 1], [0, 1]], { hex: 0x8a5f3a }, 8); // prettier-ignore
      else if (kind === 1) b.box(0, 0, 0, 1.3, 0.9, 1, { hex: 0xa9794a });
      else lathe(b, 0, 0, 0, [[0.7, 0], [0.74, 0.24], [0.5, 0.42], [0.34, 0.3], [0.3, 0.05]], RAIL, 10); // prettier-ignore
    });
  yield;
  b.at(SQUARE_RIGGER.x, WATER_Y, SQUARE_RIGGER.z, SQUARE_RIGGER.yawRad, () => {
    squareRigger(b);
  });
  yield;
  b.at(FERRY_BOAT.x, WATER_Y, FERRY_BOAT.z, FERRY_BOAT.yawRad, () => {
    ferryBoat(b, night);
  });
  yield;
  b.at(TUG.x, WATER_Y, TUG.z, TUG.yawRad, () => {
    tug(b);
  });
}

const { x: sx, z: sz, yawRad: sy } = SQUARE_RIGGER;
const [ss, sc] = [Math.sin(sy), Math.cos(sy)];
const aboard = (x: number, z: number): Spot2 => [sx + x * sc + z * ss, sz - x * ss + z * sc];
const toShip = (x: number, z: number): Spot2 => [
  (x - sx) * sc - (z - sz) * ss,
  (x - sx) * ss + (z - sz) * sc,
];

/** The deck of the square-rigger and the way up to it, or null beside her. */
export function deckOf(x: number, z: number): number | null {
  const [px, pz] = toShip(x, z);
  const half = halfAt(RIGGER, pz);
  if (half !== null && half > 1 && Math.abs(px) < half) return WATER_Y + deckAt(pz);
  if (px > 0 && px < GANG_M + 0.2 && Math.abs(pz - GANG_Z) < 1) {
    const t = Math.min(1, Math.max(0, (px - 5.6) / (GANG_M - 5.6)));
    const top = WATER_Y + deckAt(GANG_Z);
    return top + (SHIP_PIER_Y - top) * t;
  }
  return null;
}
const hangs = (z: number, up: number): Point => {
  const [x, cz] = aboard(0, z);
  return [x, WATER_Y + deckAt(z) + up, cz];
};
/** Where those two are, in metres of the city. */
export const BELL_AT: Point = hangs(29, 1.62);
export const WHEEL_AT: Point = hangs(-32.3, 1.25);
export const pierSpot = on;

export const thin = (p: Spot2, q: Spot2, maxY: number): Blocker => {
  const long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  const [nx, nz] = [((q[1] - p[1]) / long) * 0.12, (-(q[0] - p[0]) / long) * 0.12];
  return outlined(
    facingOut([
      [p[0] + nx, p[1] + nz],
      [q[0] + nx, q[1] + nz],
      [q[0] - nx, q[1] - nz],
      [p[0] - nx, p[1] - nz],
    ]),
    maxY,
  );
};

export function shipSolids(): readonly Blocker[] {
  const y = SHIP_PIER_Y;
  const rails: Blocker[] = [];
  const [gx, gz] = aboard(14.4, GANG_Z);
  for (let i = 1; i < 8; i += 1) {
    const [p, q] = [SHIP_PIER[i], SHIP_PIER[i + 1]];
    if (p === undefined || q === undefined) continue;
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const count = Math.max(1, Math.round(long / 4));
    for (let k = 0; k < count; k += 1) {
      const at = (t: number): Spot2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      const [a, c] = [at(k / count), at((k + 1) / count)];
      // Open where the gangway comes down to the planks.
      if (Math.hypot((a[0] + c[0]) / 2 - gx, (a[1] + c[1]) / 2 - gz) > 3.2) rails.push(thin(a, c, y + 1.1)); // prettier-ignore
    }
  }
  const ring = outlineOf(RIGGER, 0.15);
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length] ?? p;
    // Between the two ribs at the gangway there is no wall: there one comes aboard.
    if (p[0] > 4 && Math.min(p[1], q[1]) < GANG_Z && Math.max(p[1], q[1]) > GANG_Z) return;
    const top = WATER_Y + Math.max(deckAt(p[1]), deckAt(q[1])) + BULWARK;
    rails.push(thin(aboard(p[0], p[1]), aboard(q[0], q[1]), top));
  });
  const post = (x: number, z: number, half: number, top: number): Blocker => ({
    minX: x - half,
    maxX: x + half,
    minZ: z - half,
    maxZ: z + half,
    maxY: top,
  });
  for (const [along, off, wide] of STANDING) {
    const [x, z] = on(along, off);
    rails.push(post(x, z, wide / 2, y + 7));
  }
  for (const off of [-6.4, 6.4]) {
    const [x, z] = on(3, off);
    rails.push(post(x, z, 0.8, y + 8));
  }
  for (const [z, half] of [
    [22, 0.5],
    [-2, 0.5],
    [-23, 0.5],
    [12, 2.6],
    [-12, 2.2],
    [3.5, 1.6],
    [-17, 1.6],
  ] as const) {
    const [x, wz] = aboard(0, z);
    rails.push(post(x, wz, half, WATER_Y + deckAt(z) + 2.4));
  }
  const ferry = stadium(82, 24, 4).map(([px, pz]): Spot2 => {
    const [s, c] = [Math.sin(FERRY_BOAT.yawRad), Math.cos(FERRY_BOAT.yawRad)];
    return [FERRY_BOAT.x + px * c + pz * s, FERRY_BOAT.z - px * s + pz * c];
  });
  rails.push(outlined(facingOut(ferry), WATER_Y + 10.1));
  return rails;
}
