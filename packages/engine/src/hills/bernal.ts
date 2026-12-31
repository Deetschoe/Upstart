/** The top of Bernal Heights: the mast that can be seen from the whole Mission, red rock and dry grass. */

import { bench, IRON, paint, PALE_STONE, WHITE } from '../park/parts.js';
import { boulder } from '../park/rocks.js';
import { isInside } from '../outer/areas/inside.js';
import type { PlaceBuilder, Point } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { ball, outlined, facingOut, solid, strut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { TWIN_PEAKS } from './heights-plan.js';
import { BERNAL } from './hills-plan.js';
import { crag, tussock } from './rock.js';

const { padY, pad, hut, hutHighM, mastHighM, top, crags, painted, benches } = BERNAL;
const [MX, MZ] = BERNAL.mast;
const STEEL = paint(0xb9bec0);
const DRUM = paint(0xe4e2da);
const RED = paint(0xc2452f);
const HUT = paint(0xb3b09f);
const EAVES = paint(0x9d9a8a);
const ROOF = paint(0x8d8e88);
const DOOR = paint(0x55645c);
const HEART = [paint(0xe8b23a), paint(0xd9743f)] as const;
const TUSSOCKS = 420;

/** A mast: where, from what height to what height, how wide it stands, and what hangs on it. */
export interface Mast {
  readonly x: number;
  readonly z: number;
  readonly footY: number;
  readonly highY: number;
  readonly halfM: number;
  readonly stages: number;
  /** `[height, turn, radius]` */
  readonly dishes: readonly (readonly [y: number, turn: number, radius: number])[];
  /** Rings of six aerials. */
  readonly rings: readonly number[];
}

const BERNAL_MAST: Mast = {
  ...{ x: MX, z: MZ, footY: padY + hutHighM - 0.1, highY: padY + mastHighM, halfM: 1.9, stages: 9 },
  dishes: [
    [padY + 19, 2.7, 1.1], [padY + 23, -1.2, 0.9], [padY + 27, 0.4, 1.2], [padY + 30, 2.2, 0.8],
    [padY + 14, 1.4, 0.9],
  ],
  rings: [padY + 33, padY + 36.4],
}; // prettier-ignore

/** Lattice on four legs that lean together, with the drums and the aerials of half the city on it. */
export function mast(b: PlaceBuilder, it: Mast = BERNAL_MAST): void {
  const { x: mx, z: mz, footY, highY: high, stages } = it;
  const half = (n: number): number => it.halfM * (1 - (0.71 * n) / stages);
  const corner = (n: number, k: number): Point => [
    mx + (k === 0 || k === 3 ? -1 : 1) * half(n),
    footY + ((high - footY) * n) / stages,
    mz + (k < 2 ? -1 : 1) * half(n),
  ];
  for (let n = 0; n < stages; n += 1)
    for (let k = 0; k < 4; k += 1) {
      const next = (k + 1) % 4;
      strut(b, corner(n, k), corner(n + 1, k), 0.2, STEEL, 3);
      strut(b, corner(n, k), corner(n + 1, next), 0.1, STEEL, 3);
      strut(b, corner(n, next), corner(n + 1, k), 0.1, STEEL, 3);
      strut(b, corner(n + 1, k), corner(n + 1, next), 0.1, STEEL, 3);
    }
  strut(b, [mx, high, mz], [mx, high + 5, mz], 0.14, WHITE, 4);
  strut(b, [mx + 0.5, high, mz - 0.4], [mx + 0.5, high + 3.4, mz - 0.4], 0.1, WHITE, 3);
  for (const [y, turn, r] of it.dishes)
    b.at(mx, y, mz, turn, () => {
      strut(b, [0, 0, 0], [0, 0, 1.6], 0.16, STEEL, 3);
      for (let k = 0; k < 10; k += 1) {
        const [a, c] = [(k / 10) * Math.PI * 2, ((k + 1) / 10) * Math.PI * 2];
        const rim = (t: number, z: number): Point => [Math.cos(t) * r, Math.sin(t) * r, z];
        b.quad(rim(a, 1.5), rim(c, 1.5), rim(c, 2.1), rim(a, 2.1), DRUM);
        b.triangle([0, 0, 2.1], rim(a, 2.1), rim(c, 2.1), WHITE);
        b.triangle([0, 0, 1.5], rim(c, 1.5), rim(a, 1.5), STEEL);
      }
    });
  for (const y of it.rings)
    for (let k = 0; k < 6; k += 1)
      b.at(mx, y, mz, (k / 6) * Math.PI * 2, () => {
        b.box(0, -0.9, 1.15, 0.34, 1.9, 0.16, WHITE);
      });
  b.shining(() => {
    ball(b, mx, high + 5.1, mz, [0.28, 0.3, 0.28], RED, 6, 4);
    ball(b, mx - 0.7, footY + (high - footY) * 0.45, mz - 0.7, [0.2, 0.22, 0.2], RED, 5, 3);
  });
}

/** The city's own radio, by the overlook of Twin Peaks: a low house with a mast on its roof. */
export function radioHouse(b: PlaceBuilder, solids: Blocker[]): void {
  const { house, footY, roofY, mast: high } = TWIN_PEAKS.radio;
  const walls = facingOut(house);
  walls.forEach(([ax, az], n) => {
    const [cx, cz] = walls[(n + 1) % walls.length]!;
    const long = Math.hypot(cx - ax, cz - az);
    b.at(ax, 0, az, Math.atan2(-(cz - az) / long, (cx - ax) / long), () => {
      b.quad([0, footY, 0], [long, footY, 0], [long, roofY, 0], [0, roofY, 0], HUT);
      b.box(long / 2, roofY - 0.35, 0.05, long + 0.2, 0.5, 0.24, EAVES);
      if (long > 9) b.box(long / 2, roofY - 3.6, 0.04, 1.4, 2.3, 0.1, DOOR);
    });
  });
  const roof = walls.map(([x, z]): Point => [x, roofY - 0.05, z]);
  for (let n = 2; n < roof.length; n += 1) b.triangle(roof[0]!, roof[n - 1]!, roof[n]!, ROOF);
  mast(b, high);
  solids.push(outlined(walls, roofY));
}

/** The relay station under it: a concrete box as long as six houses, with nothing to look into. */
export function station(b: PlaceBuilder): void {
  const roofY = padY + hutHighM;
  const walls = facingOut(hut);
  walls.forEach(([ax, az], n) => {
    const [cx, cz] = walls[(n + 1) % walls.length]!;
    const long = Math.hypot(cx - ax, cz - az);
    const [ux, uz] = [(cx - ax) / long, (cz - az) / long];
    b.at(ax, 0, az, Math.atan2(-uz, ux), () => {
      b.quad([0, padY - 4, 0], [long, padY - 4, 0], [long, roofY, 0], [0, roofY, 0], HUT);
      b.box(long / 2, roofY - 0.5, 0.06, long + 0.3, 0.9, 0.3, EAVES);
      for (let at = 4; at < long - 2; at += 4) b.box(at, padY - 2, 0.05, 0.4, hutHighM + 1.5, 0.22, EAVES); // prettier-ignore
      if (n % 2 === 1) {
        b.box(6, padY - 0.6, 0.04, 2.2, 3, 0.1, DOOR);
        for (const at of [14, 18]) b.box(at, padY + 1.6, 0.04, 2, 1.1, 0.12, DOOR);
      }
    });
  });
  const [p, q, r, t] = walls.map(([x, z]): Point => [x, roofY - 0.05, z]) as [Point, Point, Point, Point]; // prettier-ignore
  b.quad(p, q, r, t, ROOF);
  for (const [x, z, w, d, h] of [
    [340, 3974, 4, 2.4, 1.6], [340, 3978, 4, 2.4, 1.6], [359, 3972, 3, 3, 2.2], [357, 3987, 5, 1.6, 1.1], [341, 3989, 1.6, 1.6, 1],
  ] as const) b.box(x, roofY - 0.05, z, w, h, d, STEEL); // prettier-ignore
}

export const mastSolids = (): readonly Blocker[] => [
  outlined(facingOut(hut), padY + hutHighM),
  solid({ x: MX, y: padY + hutHighM, z: MZ }, 0, 0, 3.8, 3.8, mastHighM - hutHighM),
];

/** Everything that lies on the slopes, once the ground under it is known. */
export function* slopes(
  b: PlaceBuilder,
  groundAt: (x: number, z: number) => number,
  isPath: (x: number, z: number) => boolean,
  roll: () => number,
  solids: Blocker[],
): Building<void> {
  for (const [cx, cz, wide] of crags) {
    const size = (n: number): number => (n === 0 ? 2.1 : 0.45 + roll() * 1.2) * (0.7 + wide / 20);
    crag(b, groundAt, isPath, roll, solids, [cx, cz, wide], size);
    yield;
  }
  const [px, pz] = painted;
  const py = groundAt(px, pz);
  boulder(b, px, py + 0.55, pz, [1.5, 1.25, 1.3], HEART, roll);
  solids.push(solid({ x: px, y: py, z: pz }, 0, 0, 2.3, 2, 1.6));
  for (const [x, z, turn] of benches) {
    bench(b, x, groundAt(x, z), z, turn);
    solids.push(solid({ x, y: groundAt(x, z), z }, 0, 0, 1.6, 0.6, 0.6));
  }
  b.box(586, groundAt(586, 3934), 3934, 0.1, 1.5, 0.1, IRON);
  b.at(586, groundAt(586, 3934) + 1, 3934, 0.5, () => {
    b.box(0, 0, 0, 1.3, 0.8, 0.08, PALE_STONE);
  });
  yield;
  const xs = top.map(([x]) => x);
  const zs = top.map(([, z]) => z);
  const [x0, z0] = [Math.min(...xs), Math.min(...zs)];
  const [wide, deep] = [Math.max(...xs) - x0, Math.max(...zs) - z0];
  let grown = 0;
  for (let n = 0; n < TUSSOCKS * 2 && grown < TUSSOCKS; n += 1) {
    if (n % 40 === 39) yield;
    const [x, z] = [x0 + roll() * wide, z0 + roll() * deep];
    if (!isInside(top, x, z) || isInside(pad, x, z) || isPath(x, z)) continue;
    grown += 1;
    tussock(b, x, groundAt(x, z), z, roll);
  }
}
