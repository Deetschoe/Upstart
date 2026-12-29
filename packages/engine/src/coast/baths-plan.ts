/**
 * The Sutro Baths of 1896 as numbers: what is water, what is deck, how the tiers for the audience
 * climb the hill, and where the seven slides, the springboard and the trapeze are. After plans and
 * photographs of the time: a long tank in the shape of an L on the side of the sea and round the
 * south end, five smaller ones beside it, and seats for thousands up the slope.
 */

import type { Point } from '../bridge/steel.js';
import type { Blocker } from '../world/blockers.js';
import { BATHS, isIn, type Box } from './coast-plan.js';
import { mix } from './part.js';

const { deckY, bottomY, hall } = BATHS;
const box = (x0: number, z0: number, x1: number, z1: number): Box =>
  Object.freeze({ x0, z0, x1, z1 });

/** Where the roof comes down on columns, from the sea to the hill: three barrels of glass. */
export const ROWS = Object.freeze([hall.x0, -8331.2, -8304, hall.x1] as const);
export const BAY_M = 11.5;
export const BAYS = 12;
export const SPRING_Y = 17;
export const RISE_M = 6.6;

const SMALL = Object.freeze([-183, -165, -147, -129, -111]);
export const TANKS: readonly Box[] = Object.freeze([
  box(-8348, -192, -8332, -78),
  box(-8332, -96, -8306, -78),
  ...SMALL.map((z) => box(-8327, z - 7, -8309, z + 7)),
]);

/** Into the water: down along x or z, `high` is the side of the deck. */
export interface Flight {
  readonly box: Box;
  readonly high: 'x0' | 'x1' | 'z1';
}
export const FLIGHTS: readonly Flight[] = Object.freeze([
  { box: box(-8336, -141, -8332, -136), high: 'x1' as const },
  { box: box(-8323, -82, -8315, -78), high: 'z1' as const },
  ...SMALL.map((z) => ({ box: box(-8327, z - 4.4, -8323.6, z - 2), high: 'x0' as const })),
]);

/** Steps up the hill, with a stair in the middle. */
export const TIERS = Object.freeze({ x: -8297, z0: -174, z1: -88, deep: 1.5, high: 0.85, count: 11, aisle: -131 }); // prettier-ignore
/** The way in, through the wall by the hill. */
export const DOOR = Object.freeze({ x: -8289.6, z0: -190.4, z1: -184.8 });
export const LOBBY = Object.freeze({ x: hall.x1, z0: -187.4, z1: -181.4 });

export const tierY = (x: number): number =>
  deckY + TIERS.high * Math.min(TIERS.count, Math.floor((x - TIERS.x) / TIERS.deep) + 1);
const isTier = (x: number, z: number): boolean => x > TIERS.x && z > TIERS.z0 && z < TIERS.z1;

export const isTank = (x: number, z: number): boolean => TANKS.some((tank) => isIn(tank, x, z));

/** What one stands on inside, or `null` outside. The hill may still be higher. */
export function hallFloor(x: number, z: number): number | null {
  if (!isIn(hall, x, z, 0.3)) return null;
  for (const { box: at, high } of FLIGHTS) {
    if (!isIn(at, x, z)) continue;
    const t = high === 'z1' ? (z - at.z0) / (at.z1 - at.z0) : (x - at.x0) / (at.x1 - at.x0);
    return mix(bottomY, deckY, high === 'x0' ? 1 - t : t);
  }
  if (isTank(x, z)) return bottomY;
  if (!isTier(x, z)) return deckY;
  if (Math.abs(z - TIERS.aisle) < 1.2) {
    const t = Math.min(1, (x - TIERS.x) / (TIERS.count * TIERS.deep));
    return deckY + TIERS.high * TIERS.count * t;
  }
  return tierY(x);
}

/** Round the tanks, for whoever is in the water. From the deck one falls in over them. */
export function tankEdges(): Blocker[] {
  const out: Blocker[] = [];
  const thick = 0.3;
  const edge = (x0: number, z0: number, x1: number, z1: number): void => {
    out.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1, maxY: deckY - 0.03 });
  };
  const [long, foot, ...small] = TANKS;
  if (long === undefined || foot === undefined) return out;
  edge(long.x0, long.z0, long.x0 + thick, long.z1);
  edge(long.x0, long.z0, long.x1, long.z0 + thick);
  edge(long.x1 - thick, long.z0, long.x1, -141);
  edge(long.x1 - thick, -136, long.x1, foot.z0);
  edge(foot.x0, foot.z0, foot.x1, foot.z0 + thick);
  edge(foot.x1 - thick, foot.z0, foot.x1, foot.z1);
  edge(long.x0, foot.z1 - thick, -8323, foot.z1);
  edge(-8315, foot.z1 - thick, foot.x1, foot.z1);
  for (const { x0, z0, x1, z1 } of small) {
    const z = (z0 + z1) / 2;
    edge(x0, z0, x1, z0 + thick);
    edge(x0, z1 - thick, x1, z1);
    edge(x1 - thick, z0, x1, z1);
    edge(x0, z0, x0 + thick, z - 4.4);
    edge(x0, z - 2, x0 + thick, z1);
  }
  return out;
}

export interface Slide {
  /** The foot of the ladder, and the way it goes down. */
  readonly x: number;
  readonly z: number;
  readonly dx: number;
  readonly dz: number;
  readonly high: number;
  readonly long: number;
}
const slide = (x: number, z: number, dx: number, dz: number, high: number, long: number): Slide =>
  Object.freeze({ x, z, dx, dz, high, long });
/** Seven, as there were. */
export const SLIDES: readonly Slide[] = Object.freeze([
  slide(-8330.2, -163.5, -1, 0, 6.6, 12),
  slide(-8330.2, -117.5, -1, 0, 5, 9.5),
  slide(-8311.5, -75.6, 0, -1, 5.6, 10.5),
  slide(-8328.7, -180, 1, 0, 3.2, 6),
  slide(-8328.7, -162, 1, 0, 3.2, 6),
  slide(-8328.7, -126, 1, 0, 3.2, 6),
  slide(-8328.7, -108, 1, 0, 3.2, 6),
]);

/** Along the chute, `0` at the top of the ladder and `1` at its lip over the water. */
export function onSlide({ x, z, dx, dz, high, long }: Slide, t: number): Point {
  const ease = t < 0.1 ? 0 : ((t - 0.1) / 0.9) ** 1.05;
  const y = mix(deckY + high, BATHS.waterY + 0.55, Math.sin((Math.min(1, ease) * Math.PI) / 2) ** 1.25); // prettier-ignore
  const along = 0.9 + t * long;
  return [x + dx * along, y, z + dz * along];
}

/** A platform at the north end of the long tank with a board that gives. */
export const BOARD = Object.freeze({ x: -8340, z: -193.4, high: 2.6, out: 3.2 });
/** Hangs from the roof over the long tank. One goes from the walk by the sea. */
export const TRAPEZE = Object.freeze({ x: -8343.5, z: -146.5, topY: 15.4, long: 8.2, from: -8350.4 }); // prettier-ignore
export const BAND = Object.freeze({ x: -8302, z: -100, r: 3.1 });
