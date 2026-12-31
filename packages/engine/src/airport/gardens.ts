/**
 * The two corners between the terminals. The real airport has filled its own with lawns, art and
 * whatever would not fit anywhere else; here that is an old airliner and a monument to a suitcase.
 */

import type { Blocker } from '../world/blockers.js';

import { blob } from './draw.js';
import { AIRPORT_Y } from './land.js';
import { SKIN, type Shape } from './shape.js';
import { panel } from './signs.js';
import { FLOOR_Y } from './site.js';

const Y = AIRPORT_Y + 0.2;
const LAWN = 0x86a468;
const HEDGE = 0x5c7d48;
const GRAVEL = 0xc9bea4;
const STONE = 0xd8d2c4;
const STEEL = 0x9aa3a8;
const DARK = 0x23282e;
const WOOD = 0x9c774f;
const LAMP = 0xffe2ad;
const LEAVES = [0x6f9152, 0x5d8149, 0x86a357] as const;
const WEST = -Math.PI / 2;

interface Rect {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}
const rect = (x0: number, x1: number, z0: number, z1: number): Rect =>
  Object.freeze({ x0, x1, z0, z1 });

/** Grass, with a way through the middle of each to what stands there. */
const LAWNS = [
  rect(2556, 2597, 18304, 18327), rect(2556, 2597, 18333, 18368), rect(2556, 2597, 18374, 18408),
  rect(2556, 2597, 17914, 17950), rect(2556, 2597, 17996, 18024), rect(2556, 2597, 18030, 18056),
] as const; // prettier-ignore
const PATHS = [
  rect(2546, 2599, 18368, 18374), rect(2550, 2556, 18302, 18410),
  rect(2556, 2599, 17950, 17996), rect(2546, 2599, 18024, 18030), rect(2550, 2556, 17912, 18058),
] as const; // prettier-ignore
const HEDGES = [
  rect(2557, 2595, 18325.2, 18326.2), rect(2557, 2590, 18334, 18335),
  rect(2557, 2595, 18374.2, 18375.2), rect(2557, 2595, 18022.8, 18023.8),
  rect(2557, 2595, 18030.2, 18031.2), rect(2557, 2571, 17997, 17998), rect(2581, 2595, 17997, 17998),
] as const; // prettier-ignore
/** Poppies, and what the gardener had left over. */
const BEDS = [
  [rect(2574, 2582, 18345.4, 18347), 0xe8862e], [rect(2574, 2582, 18357, 18358.6), 0xe8862e],
  [rect(2574, 2580, 17966.4, 17968), 0x7d6bb0], [rect(2574, 2580, 17978, 17979.6), 0x7d6bb0],
] as const; // prettier-ignore
/** Where nothing drives, and nobody without a badge goes. */
const FENCES = [rect(2598.9, 2599.1, 18337, 18411), rect(2598.9, 2599.1, 17909, 18059)] as const;
export const TREES: readonly (readonly [x: number, z: number])[] = Object.freeze([
  ...[2562, 2571, 2580, 2589].flatMap((x) => [[x, 18314], [x + 3, 18391], [x + 2, 18044]] as const),
  [2563, 18345], [2591, 18346], [2562, 18361], [2592, 18361],
  [2562, 18008], [2571, 18012], [2584, 18009], [2593, 18013],
  [2561, 17922], [2570, 17929], [2583, 17923], [2592, 17931], [2563, 17942], [2590, 17943],
] as const); // prettier-ignore
const BENCHES = [
  [2566, 18366.8], [2588, 18366.8], [2564, 17952], [2590, 17952], [2564, 17994], [2590, 17994],
] as const; // prettier-ignore
const LAMPS = [
  [2555, 18310], [2555, 18345], [2555, 18380], [2555, 17930], [2555, 17952], [2555, 18016], [2555, 18050],
  [2597, 18336.4], [2597, 17955], [2597, 17991],
] as const; // prettier-ignore
/** The suitcase and the airliner, on their stones. */
export const MONUMENT = rect(2574, 2582, 18349, 18355);
export const AIRLINER = Object.freeze({ x: 2577, z: 17973 });
const PLINTH = rect(2574, 2580, 17970, 17976);

function solid({ x0, x1, z0, z1 }: Rect, high: number): Blocker {
  return Object.freeze({ minX: x0, maxX: x1, minZ: z0, maxZ: z1, maxY: Y + high });
}
const round = (x: number, z: number, half: number): Rect =>
  rect(x - half, x + half, z - half, z + half);

export const GARDEN_BLOCKERS: readonly Blocker[] = Object.freeze([
  ...HEDGES.map((one) => solid(one, 1)),
  ...FENCES.map((one) => solid(one, 2.6)),
  ...TREES.map(([x, z]) => solid(round(x, z, 0.22), 5)),
  ...LAMPS.map(([x, z]) => solid(round(x, z, 0.12), 5)),
  ...BENCHES.map(([x, z]) => solid(rect(x - 1.2, x + 1.2, z - 0.3, z + 0.3), 0.5)),
  solid(MONUMENT, 6),
  solid(PLINTH, 4),
]);

function flat(
  shape: Shape,
  r: Rect,
  up: number,
  high: number,
  hex: number,
  skin: number = SKIN.plain,
): void {
  shape.box(
    (r.x0 + r.x1) / 2,
    Y + up,
    (r.z0 + r.z1) / 2,
    r.x1 - r.x0,
    high,
    r.z1 - r.z0,
    hex,
    skin,
  );
}

function tree(shape: Shape, x: number, z: number, n: number): void {
  const high = 2.3 + (n % 3) * 0.35;
  shape.box(x, Y, z, 0.26, high + 0.8, 0.26, 0x7a6248, SKIN.plain, n);
  const lean = [Math.sin(n * 2.4), Math.cos(n * 2.4)] as const;
  blob(shape, x, Y + high + 1.1, z, 1.75, LEAVES[n % 3] ?? LEAVES[0], SKIN.plain);
  blob(
    shape,
    x + lean[0] * 0.9,
    Y + high + 2,
    z + lean[1] * 0.9,
    1.25,
    LEAVES[(n + 1) % 3] ?? LEAVES[0],
    SKIN.plain,
  );
  blob(
    shape,
    x - lean[0] * 1,
    Y + high + 0.8,
    z - lean[1] * 1,
    1.05,
    LEAVES[(n + 2) % 3] ?? LEAVES[0],
    SKIN.plain,
  );
}

/** A bag the size of a van, to all those that went to Denver. */
function suitcase(shape: Shape): void {
  const [x, z] = [(MONUMENT.x0 + MONUMENT.x1) / 2, (MONUMENT.z0 + MONUMENT.z1) / 2];
  flat(shape, MONUMENT, 0, 0.5, STONE);
  flat(shape, rect(x - 3.2, x + 3.2, z - 2.2, z + 2.2), 0.5, 0.45, STONE);
  const y = Y + 0.95;
  const red = 0xb8452f;
  for (const side of [-1.6, 1.6]) shape.box(x + side, y, z, 0.5, 0.34, 1.2, DARK);
  shape.box(x, y + 0.34, z, 4.4, 3, 1.7, red, SKIN.plain, 0, true);
  for (const side of [-1.35, 1.35]) shape.box(x + side, y + 0.3, z, 0.34, 3.08, 1.78, 0x7a2f2f, SKIN.plain, 0, true);
  shape.box(x, y + 1.7, z, 4.46, 0.1, 1.76, 0x7a2f2f, SKIN.plain, 0, true);
  for (const side of [-0.7, 0.7]) shape.box(x + side, y + 3.34, z, 0.16, 0.6, 0.3, DARK);
  shape.box(x, y + 3.94, z, 1.56, 0.18, 0.34, DARK, SKIN.plain, 0, true);
  for (const [dx, dy] of [[-1.9, 0.44], [1.9, 0.44], [-1.9, 3], [1.9, 3]] as const)
    shape.box(x + dx, y + dy, z, 0.68, 0.3, 1.82, 0xd9a13a, SKIN.plain, 0, true);
  // The label, which is where it went wrong.
  panel(shape, ['SFO', 'DEN?'], x, y + 1.95, z - 0.95, 1.7, 1.1, Math.PI, 0xf4f1e8, 0x22272d, 0.08);
  panel(shape, ['TO THE UNKNOWN BAG'], x, Y + 0.54, z - 2.24, 5.4, 0.38, Math.PI, 0x3b4146, 0xe9dcc0, 0.08);
} // prettier-ignore

type Ring = readonly [along: number, up: number, wide: number, high: number];

/** An airliner of the fifties on a mast, still climbing. Nose to the west, where the city is. */
function airliner(shape: Shape): void {
  flat(shape, PLINTH, 0, 0.6, STONE);
  const tilt = 0.17;
  const [sin, cos] = [Math.sin(tilt), Math.cos(tilt)];
  const foot = Y + 6.2;
  const at = (along: number, up: number, side: number): readonly [number, number, number] => [
    AIRLINER.x - along * cos + up * sin,
    foot + along * sin + up * cos,
    AIRLINER.z + side,
  ];
  const silver = 0xd3d7d8;
  shape.box(AIRLINER.x, Y + 0.6, AIRLINER.z, 0.7, 5.2, 0.5, STEEL);
  const rings: readonly Ring[] = [
    [9.7, -0.35, 0.1, 0.1], [9.2, -0.25, 0.55, 0.55], [8, 0, 1, 1.05], [6.2, 0.1, 1.2, 1.3], [-2, 0.1, 1.2, 1.3],
    [-6, 0.35, 0.8, 0.9], [-9.4, 0.7, 0.2, 0.3],
  ];
  const sides = 12;
  const spot = ([along, up, wide, high]: Ring, k: number): readonly [number, number, number] => {
    const angle = (k / sides) * Math.PI * 2;
    return at(along, up + Math.cos(angle) * high, Math.sin(angle) * wide);
  };
  for (let n = 0; n + 1 < rings.length; n += 1) {
    const [front, back] = [rings[n], rings[n + 1]];
    if (front === undefined || back === undefined) continue;
    for (let k = 0; k < sides; k += 1) {
      const isTop = k < 2 || k > 9;
      const hex = isTop ? 0xf4f1e8 : k === 2 || k === 9 ? 0x2a5f8f : silver;
      shape.quad(spot(front, k), spot(front, k + 1), spot(back, k + 1), spot(back, k), hex);
    }
  }
  /** A wing or a fin: four corners and some thickness, seen from both sides. */
  const plate = (corners: readonly (readonly [number, number, number])[], thick: number, isFin: boolean, hex: number): void => {
    const shift = (t: number) => corners.map(([along, up, side]) => (isFin ? at(along, up, side + t) : at(along, up + t, side)));
    const [p, q, r, s] = shift(thick / 2);
    const [a, b, c, d] = shift(-thick / 2);
    if (p === undefined || q === undefined || r === undefined || s === undefined) return;
    if (a === undefined || b === undefined || c === undefined || d === undefined) return;
    shape.quad(p, q, r, s, hex);
    shape.quad(s, r, q, p, hex);
    shape.quad(a, b, c, d, hex);
    shape.quad(d, c, b, a, hex);
    for (const [u, v, w, x] of [[p, q, b, a], [q, r, c, b], [r, s, d, c], [s, p, a, d]] as const) {
      shape.quad(u, v, w, x, hex);
      shape.quad(x, w, v, u, hex);
    }
  };
  for (const side of [-1, 1]) {
    plate([[3.6, -0.7, side * 0.9], [2.2, -0.25, side * 12.4], [0.7, -0.25, side * 12.4], [-0.6, -0.7, side * 0.9]], 0.26, false, silver);
    plate([[-6.9, 0.7, side * 0.3], [-7.8, 0.75, side * 4], [-8.8, 0.75, side * 4], [-9, 0.7, side * 0.3]], 0.14, false, silver);
    // An engine with its three blades.
    const engine = side * 3.9;
    const cowl: readonly Ring[] = [[5.6, -0.55, 0.62, 0.62], [5.2, -0.55, 0.74, 0.74], [3.4, -0.55, 0.7, 0.7], [0.4, -0.45, 0.16, 0.2]];
    for (let n = 0; n + 1 < cowl.length; n += 1) {
      const [front, back] = [cowl[n], cowl[n + 1]];
      if (front === undefined || back === undefined) continue;
      for (let k = 0; k < sides; k += 1) {
        const move = ([x, y, z]: readonly [number, number, number]): readonly [number, number, number] => [x, y, z + engine];
        shape.quad(move(spot(front, k)), move(spot(front, k + 1)), move(spot(back, k + 1)), move(spot(back, k)), n === 0 ? DARK : silver);
      }
    }
    for (let k = 0; k < sides; k += 1) {
      const rim = [5.6, -0.55, 0.62, 0.62] as const;
      const [x0, y0, z0] = spot(rim, k);
      const [x1, y1, z1] = spot(rim, k + 1);
      shape.tri(at(5.6, -0.55, engine), [x1, y1, z1 + engine], [x0, y0, z0 + engine], DARK);
    }
    for (let blade = 0; blade < 3; blade += 1) {
      const angle = (blade / 3) * Math.PI * 2 + side * 0.4;
      const tip = (reach: number, by: number): readonly [number, number, number] => [
        5.75, -0.55 + Math.cos(angle) * reach + Math.sin(angle) * by, engine + Math.sin(angle) * reach - Math.cos(angle) * by,
      ];
      plate([tip(0.1, -0.09), tip(1.7, -0.14), tip(1.7, 0.14), tip(0.1, 0.09)].map(([along, up, z]) => [along, up, z] as const), 0.05, false, 0x3a4046);
    }
  }
  plate([[-6.4, 1.1, 0], [-8, 4.1, 0], [-9.3, 4.1, 0], [-9.3, 0.8, 0]], 0.18, true, 0x2a5f8f);
  // Windows, and the glass in front of whoever flew it.
  for (const side of [-1, 1]) {
    for (let n = 0; n < 8; n += 1) {
      const along = 5.2 - n * 1.02;
      const z = side * 1.19;
      const pane = [at(along + 0.2, 0.42, z), at(along - 0.2, 0.42, z), at(along - 0.2, 0.84, z * 0.93), at(along + 0.2, 0.84, z * 0.93)] as const;
      if (side > 0) shape.quad(pane[1], pane[0], pane[3], pane[2], 0x1b2a36, SKIN.sign);
      else shape.quad(pane[0], pane[1], pane[2], pane[3], 0x1b2a36, SKIN.sign);
    }
  }
  shape.quad(at(8.1, 0.45, -0.75), at(8.1, 0.45, 0.75), at(7.15, 1.18, 0.62), at(7.15, 1.18, -0.62), 0x1b2a36, SKIN.sign);
  shape.quad(at(8.1, 0.45, 0.75), at(8.1, 0.45, -0.75), at(7.15, 1.18, -0.62), at(7.15, 1.18, 0.62), 0x1b2a36, SKIN.sign);
  panel(shape, ['STILL ON TIME', '1954'], PLINTH.x0 - 0.06, Y + 0.9, AIRLINER.z, 4.4, 1.4, WEST, 0x3b4146, 0xe9dcc0, 0.12);
} // prettier-ignore

export function drawGardens(shape: Shape): void {
  for (const path of PATHS) flat(shape, path, -0.3, 0.32, GRAVEL, SKIN.ground);
  for (const lawn of LAWNS) {
    // The kerb goes round it, not under it: grass is tested as if it lay a little deeper than it does.
    const { x0, x1, z0, z1 } = lawn;
    for (const edge of [rect(x0, x1, z0, z0 + 0.3), rect(x0, x1, z1 - 0.3, z1), rect(x0, x0 + 0.3, z0, z1), rect(x1 - 0.3, x1, z0, z1)])
      flat(shape, edge, -0.3, 0.42, STONE);
    flat(shape, lawn, -0.3, 0.38, LAWN, SKIN.ground);
  }
  for (const hedge of HEDGES) {
    flat(shape, hedge, 0, 0.9, HEDGE);
    flat(shape, rect(hedge.x0 + 0.08, hedge.x1 - 0.08, hedge.z0 + 0.08, hedge.z1 - 0.08), 0.9, 0.08, 0x6b8d52);
  }
  for (const [bed, hue] of BEDS) {
    flat(shape, bed, 0, 0.2, 0x6b5a45);
    flat(shape, rect(bed.x0 + 0.1, bed.x1 - 0.1, bed.z0 + 0.1, bed.z1 - 0.1), 0.2, 0.16, HEDGE);
    let n = 0;
    for (let x = bed.x0 + 0.35; x < bed.x1 - 0.2; x += 0.5)
      for (let z = bed.z0 + 0.35; z < bed.z1 - 0.2; z += 0.5) {
        n += 1;
        shape.box(x + ((n * 7) % 5) * 0.04, Y + 0.36, z, 0.24, 0.1 + (n % 3) * 0.05, 0.24, n % 4 === 0 ? 0xf0e6c8 : hue, SKIN.plain, n);
      }
  }
  TREES.forEach(([x, z], n) => tree(shape, x, z, n));
  for (const [x, z] of BENCHES) {
    shape.box(x, Y + 0.4, z, 2.4, 0.09, 0.55, WOOD, SKIN.plain, 0, true);
    for (const side of [-0.9, 0.9]) shape.box(x + side, Y, z, 0.12, 0.4, 0.5, STEEL);
  }
  for (const [x, z] of LAMPS) {
    shape.box(x, Y, z, 0.12, 4.4, 0.12, DARK);
    shape.box(x, Y + 4.4, z, 0.42, 0.34, 0.42, LAMP, SKIN.sign, 0, true);
    shape.box(x, Y + 4.74, z, 0.52, 0.08, 0.52, DARK, SKIN.plain, 0, true);
  }
  for (const { x0, z0, z1 } of FENCES) {
    const x = x0 + 0.1;
    for (let z = z0; z <= z1 + 0.1; z += 3) shape.box(x, Y - 0.2, z, 0.1, 2.8, 0.1, STEEL);
    for (const up of [0.15, 0.75, 1.35, 1.95, 2.45]) shape.box(x, Y + up, (z0 + z1) / 2, 0.05, 0.05, z1 - z0, STEEL, SKIN.plain, 0, true);
    for (let z = z0 + 0.6; z < z1; z += 0.6) shape.box(x, Y + 0.1, z, 0.03, 2.4, 0.03, 0xb4bcc0);
    for (let z = z0 + 13.5; z < z1; z += 36) panel(shape, ['AIRSIDE', 'BADGES ONLY'], x - 0.1, Y + 1.2, z, 2.4, 0.9, WEST, 0xb8452f, 0xffffff, 0.06);
  }
  suitcase(shape);
  airliner(shape);
  // Which way everything is, for whoever came out of the wrong door.
  const [x, z] = [2551.5, 18301.6];
  shape.box(x, FLOOR_Y, z, 0.14, 3.2, 0.14, DARK);
  panel(shape, ['BART', 'TERMINAL 2'], x, FLOOR_Y + 2.2, z + 0.12, 2.6, 1, 0, 0x2166b0, 0xffffff, 0.08);
} // prettier-ignore
