/** Who is to be found in Chinatown, where, from when to when, and what they have to say. */

import type { Spot2 } from '../squares/squares-plan.js';
import { PORTSMOUTH } from '../squares/squares-plan.js';
import { turned } from '../squares/kit.js';
import type { Clothes } from '../valencia/folk-shapes.js';
import { somebody } from '../valencia/folk-shapes.js';

export type Doing = 'cards' | 'kibitz' | 'tai-chi' | 'erhu' | 'drum' | 'cymbal' | 'sell';

export interface Post {
  readonly x: number;
  readonly z: number;
  /** The pavement there, for whoever stands so close to a wall that the hill has its roof. */
  readonly y?: number;
  readonly yaw: number;
  readonly doing: Doing;
  readonly seed: number;
}

/** Hours of the day, from and to. */
export const HOURS: Readonly<Record<Doing, readonly [number, number]>> = Object.freeze({
  cards: [8, 21],
  kibitz: [9, 20],
  'tai-chi': [6, 18],
  erhu: [10, 23],
  drum: [9, 22],
  cymbal: [9, 22],
  sell: [7.5, 19.5],
});
export const isOut = (doing: Doing, hour: number): boolean =>
  hour >= HOURS[doing][0] && hour < HOURS[doing][1];

export const LINES: Readonly<Record<Exclude<Doing, 'erhu' | 'drum' | 'cymbal'>, readonly string[]>> = Object.freeze({
  cards: [
    'We play for nothing. He owes me four thousand of it.',
    'Do not look at my face. Look at his.',
    'That is not his real cough.',
    'Same game since 1987. I am about to win it.',
    'You want to know who is ahead? The tea.',
    'He has the king. Look how he is not looking at it.',
  ],
  kibitz: [
    'I do not play. I am right, that is a different job.',
    'He should have kept the seven. Everybody here knows it.',
    'I have been watching since noon. I was only going to the bank.',
  ],
  'tai-chi': [
    'Slower.',
    'Slower than that.',
    'Now you are standing still. Good.',
    'Hold the cloud. No. The other cloud.',
    'The bus is not part of this. Let the bus go by.',
  ],
  sell: [
    'One dollar. Three for four dollars.',
    'Touch it or buy it. Pick one.',
    'Fresh this morning. That one, another morning.',
    'Bitter melon. It is honest about it.',
    'The fish is not for looking at. He is shy.',
    'Dragon fruit. It tastes of nothing. We sell forty a day.',
    'You squeeze, you marry.',
  ],
}); // prettier-ignore

export const ERHU_LINES: readonly string[] = Object.freeze([
  'That was a sad one. The next one is also sad.',
  'Two strings. More would be showing off.',
  'It is about a horse. The horse does not come back.',
]);

/** Where the lion dances: the open east side of the square, towards Kearny Street. */
export const RING: Spot2 = Object.freeze([1229.5, -1810]);
export const DRUM: Spot2 = Object.freeze([1225.6, -1804.6]);

/** How `portsmouthSquare` turns each of its tables, and how far off its stools stand. */
const tableYaw = (i: number): number => -0.14 + (i % 3) * 0.1;
const STOOL_M = 0.86;

function square(): Post[] {
  const all: Post[] = [];
  const seats: readonly (readonly [table: number, stools: readonly number[]])[] = [
    [0, [0, 2]],
    [1, [0, 1, 2, 3]],
    [3, [0, 1, 2]],
    [6, [1, 3]],
  ];
  for (const [table, stools] of seats)
    for (const stool of stools) {
      const at = PORTSMOUTH.tables[table];
      if (at === undefined) continue;
      const turn = (stool / 4) * Math.PI * 2;
      const yaw = tableYaw(table);
      const [x, z] = turned(at, yaw, Math.sin(turn) * STOOL_M, Math.cos(turn) * STOOL_M);
      all.push({ x, z, yaw: yaw + turn + Math.PI, doing: 'cards', seed: 40 + table * 7 + stool });
    }
  all.push({ x: 1210.6, z: -1806.6, yaw: 1.3, doing: 'kibitz', seed: 71 });
  all.push({ x: 1212.4, z: -1792.1, yaw: 2.4, doing: 'kibitz', seed: 74 });
  // One teaches, four follow half a breath behind, and all of them look at the hill.
  const lead: Spot2 = [1211.8, -1775.6];
  for (const [n, [along, out]] of ([[0, 0], [-1.2, -2.2], [1.3, -2.3], [-0.9, -4.4], [1.6, -4.5]] as const).entries()) {
    const [x, z] = turned(lead, -1.7, along, out);
    all.push({ x, z, yaw: -1.7, doing: 'tai-chi', seed: 90 + n * 3 });
  } // prettier-ignore
  const drum = Math.atan2(RING[0] - DRUM[0], RING[1] - DRUM[1]);
  const [dx, dz] = turned(DRUM, drum, 0, -0.72);
  all.push({ x: dx, z: dz, yaw: drum, doing: 'drum', seed: 120 });
  const [cx, cz] = turned(DRUM, drum, 1.25, -0.35);
  all.push({ x: cx, z: cz, yaw: drum, doing: 'cymbal', seed: 123 });
  return all;
}

/** Beside the old telephone exchange on Washington Street, with his back to it. */
export const ERHU: Post = Object.freeze({
  x: 1134,
  z: -1809.2,
  yaw: 3.28,
  doing: 'erhu',
  seed: 150,
});

export const SQUARE: readonly Post[] = Object.freeze(square());

const SKINS = [0xf0c8a0, 0xe0ac7e, 0xf3d3b4, 0xd9a877];
const DARK = [0x1c1a1c, 0x241c1a, 0x2a1d18];
const GREY = [0x8d8a86, 0xd8d4cc, 0x6c6a68, 0x1c1a1c];

/** What they wear for it. */
export function clothesFor({ doing, seed }: Post): Clothes {
  const isOld = doing === 'cards' || doing === 'kibitz' || doing === 'tai-chi' || doing === 'erhu';
  const any = somebody(seed, {}, true);
  const pick = (from: readonly number[]): number => from[seed % from.length] ?? 0x1c1a1c;
  const base: Clothes = {
    skin: pick(SKINS),
    hair: pick(isOld ? GREY : DARK),
    cut: isOld ? (['short', 'cap', 'bun', 'short', 'curls'] as const)[seed % 5] ?? 'short' : any.cut === 'beanie' ? 'short' : any.cut,
    top: any.top,
    legs: any.legs,
    shoes: any.shoes,
    ...(isOld ? { hat: seed % 2 === 0 ? 0x4a5a78 : 0x8a7a5a, glasses: seed % 3 === 0 } : {}),
  }; // prettier-ignore
  switch (doing) {
    case 'cards':
      // Quilted jackets, in July as in January.
      return { ...base, top: [0x3b4660, 0x5b4a3c, 0x43584a, 0x6d2f2a, 0x54545c][seed % 5] ?? 0x3b4660, under: 0xe8dfc8 }; // prettier-ignore
    case 'tai-chi':
      return seed === 90
        ? { ...base, cut: 'short', hair: 0xd8d4cc, top: 0xf4efe2, legs: 0xf4efe2, shoes: 0x1c1a1c }
        : { ...base, legs: 0x2b2b30, shoes: 0x1c1a1c };
    case 'erhu':
      return { ...base, cut: 'cap', hat: 0x2b2d33, top: 0x2f3f5c, legs: 0x2b2b30, glasses: true };
    case 'drum':
    case 'cymbal':
      return { ...base, top: 0xd8301f, scarf: 0xf2b632, legs: 0x1d1a1c, shoes: 0xf2efe6, shortSleeves: true }; // prettier-ignore
    case 'sell':
      return { ...base, top: 0x3d6e52, under: 0xe8dfc8, shortSleeves: seed % 2 === 0 };
    default:
      return base;
  }
}
