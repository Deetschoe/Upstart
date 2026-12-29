/** Who is about on Pier 39, and what flies there: flags on their poles, gulls over the floats. */

import type { PlaceBuilder } from '../places/place-builder.js';
import type { Role } from './crowd.js';
import { WHITE } from './decking.js';
import type { Flag } from './lively.js';
import { LOOKOUT, STAGE } from './village-plan.js';
import { CAROUSEL, type Spot2 } from './wharf-plan.js';

/** On the axes of the pier: poles along the forecourt and out at the end. */
const POLES: readonly (readonly [x: number, z: number, high: number])[] = Object.freeze([
  [4, 2, 9],
  [-6, -1.6, 9],
  [-16, -5.2, 9],
  [-42, -14.6, 9],
  [-52, -18.2, 9],
  [-62, -21.8, 9],
  [14.6, 291.4, 8],
  [1, 306.4, 8],
  [-72, 312, 8],
  [-91, 296, 8],
] as const);
const CLOTHS: readonly (readonly [number, number, number])[] = Object.freeze([
  [0x23457a, 0xf6f1e4, 0xe0a52c],
  [0x23457a, 0xe0a52c, 0x23457a],
  [0xf6f1e4, 0x2c7a5c, 0xf6f1e4],
  [0xc8375a, 0xf6f1e4, 0xc8375a],
] as const);

/** On the pier's own axes. */
export function raisePoles(b: PlaceBuilder): void {
  for (const [x, z, high] of POLES) {
    b.tin(x, 0, z, 0.09, 0.05, high, WHITE, { sides: 6 });
    b.tin(x, high, z, 0.1, 0.03, 0.14, { hex: 0xd0a04a }, { sides: 6 });
  }
}

export const flagsOn = (
  out: (x: number, z: number) => readonly [number, number],
  deckY: number,
): readonly Flag[] =>
  POLES.map(([px, pz, high], i) => {
    const [x, z] = out(px, pz);
    return {
      x,
      z,
      y: deckY + high - 0.1,
      wide: 2.5,
      high: 1.4,
      hexes: CLOTHS[i % CLOTHS.length] ?? [0, 0, 0],
    };
  });

/** The slim posts of the poles, for whoever walks into one. */
export const POLE_SPOTS: readonly Spot2[] = Object.freeze(POLES.map(([x, z]) => [x, z] as const));

const WEST = Math.PI / 2;
/** Along the railing over the floats, two deep where the best view is. */
function onlookers(): Role[] {
  const out: Role[] = [];
  for (let i = 0; i < 17; i += 1) {
    const z =
      LOOKOUT.from + 1.2 + i * ((LOOKOUT.to - LOOKOUT.from - 2) / 16) + ((i * 7) % 3) * 0.16;
    // Room is left for the player, at the best place of all.
    if (Math.abs(z - 268) < 2.4) continue;
    out.push({ doing: 'rail', path: [[LOOKOUT.x - 0.35, z]], yaw: WEST, isChild: i % 5 === 3 });
  }
  for (const [dx, z] of [
    [1.5, 251.4],
    [1.4, 261.8],
    [1.6, 281.2],
  ] as const)
    out.push({ doing: 'rail', path: [[LOOKOUT.x - dx, z]], yaw: WEST - 0.1 });
  return out;
}

/** In a half ring before the juggler. */
function audience(): Role[] {
  return Array.from({ length: 10 }, (_, i): Role => {
    const a = Math.PI + ((i / 9) * 2 - 1) * 1.25;
    const r = STAGE.r - 0.6 + (i % 3) * 0.75;
    return {
      doing: 'watch',
      path: [[STAGE.x + Math.sin(a) * r, STAGE.z + Math.cos(a) * r]],
      yaw: a + Math.PI,
      isChild: i % 4 === 1,
    };
  });
}

/** Before the windows along the main street, by twos and with a child now and then. */
const SHOPPERS: readonly (readonly [x: number, z: number, isChild?: true])[] = Object.freeze([
  [-20.8, 103.2],
  [-20.6, 104.4, true],
  [-32.9, 109.6],
  [-20.4, 133.4],
  [-33.1, 137.2],
  [-20.5, 157.6],
  [-20.7, 158.7],
  [-32.8, 171.4],
  [-33, 172.6, true],
  [-33.1, 214.2],
] as const);

const WALKS: readonly (readonly Spot2[])[] = Object.freeze([
  [
    [-24, 8],
    [-25, 40],
    [-30.5, 78],
    [-29, 99],
    [-25.6, 136],
    [-26.6, 170],
    [-28.6, 200],
    [-27, 236],
  ],
  [
    [-28.4, 232],
    [-29.6, 190],
    [-27.6, 150],
    [-30.4, 101],
    [-32.2, 80],
    [-29, 44],
    [-29, 6],
  ],
  [
    [-26.4, 226],
    [-27.6, 178],
    [-26, 128],
    [-27, 100],
  ],
  [
    [-24.4, 104],
    [-24.2, 146],
    [-25, 190],
    [-26, 226],
  ],
  [
    [-40, 240],
    [-40.6, 252],
    [-38, 288],
    [-31, 296],
  ],
  [
    [5, 210],
    [9, 240],
    [14.8, 254],
    [15.6, 288],
    [4, 303],
  ],
  [
    [1, 304],
    [-20, 306.8],
    [-52, 313.4],
    [-76, 309],
  ],
  [
    [-57, 60],
    [-51.4, 86],
    [-48.4, 116],
  ],
  [
    [4, 14],
    [-20, 4],
    [-46, -6],
    [-70, -18],
  ],
  [
    [-66, -14],
    [-40, 4],
    [-12, 12],
    [10, 13],
  ],
] as const);

export const PIER_ROLES: readonly Role[] = Object.freeze([
  ...onlookers(),
  { doing: 'juggle', path: [[STAGE.x, STAGE.z]], yaw: Math.PI },
  ...audience(),
  ...WALKS.flatMap((path, i): Role[] => [
    { doing: 'stroll', path, yaw: 0 },
    ...(i % 3 === 0
      ? [
          {
            doing: 'stroll',
            path: path.map(([x, z]): Spot2 => [x + 0.8, z + 0.3]),
            yaw: 0,
            isChild: i === 3,
          } as const,
        ]
      : []),
  ]),
  ...SHOPPERS.map(([x, z, isChild]): Role => ({
    doing: 'watch',
    path: [[x, z]],
    // The street is at 27: they have their backs to it.
    yaw: x > -27 ? WEST : -WEST,
    isChild: isChild === true,
  })),
  // Whoever waits for somebody on the horses, and has a picture taken under the big letters.
  { doing: 'rail', path: [[CAROUSEL.x + 7.4, CAROUSEL.z - 1]], yaw: -WEST },
  { doing: 'watch', path: [[CAROUSEL.x + 7.2, CAROUSEL.z + 1.4]], yaw: -WEST },
  { doing: 'watch', path: [[CAROUSEL.x - 3, CAROUSEL.z - 7.2]], yaw: 0.4, isChild: true },
  { doing: 'watch', path: [[-22, 26]], yaw: Math.PI },
  { doing: 'watch', path: [[-23, 26.2]], yaw: Math.PI, isChild: true },
  { doing: 'rail', path: [[-22.6, 20.4]], yaw: 0 },
]);

/** Gulls as `createGulls` wants them, from the middle of the floats. */
export const GULLS = Object.freeze([
  { x: 4, y: 9, z: -6, r: 13, mps: 6.2, turn: 0 },
  { x: -7, y: 6.5, z: 9, r: 9, mps: 5.4, turn: 2.1 },
  { x: 16, y: 12, z: 12, r: 21, mps: 7.4, turn: 4 },
  { x: -14, y: 15, z: -4, r: 26, mps: 7.8, turn: 1.2 },
  { x: 22, y: 7.5, z: -22, r: 11, mps: 5.8, turn: 5.1 },
  { x: 3, y: 18, z: 3, r: 32, mps: 8.2, turn: 3.2 },
] as const);
