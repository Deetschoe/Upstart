/** The top of Bernal Heights: the mast that can be seen from the whole Mission, red rock and dry grass. */

import { bench, IRON, paint, PALE_STONE, WHITE } from '../park/parts.js';
import { boulder } from '../park/rocks.js';
import { isInside } from '../outer/areas/index.js';
import type { PlaceBuilder, Point } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { ball, outlined, facingOut, solid, strut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { BERNAL } from './hills-plan.js';

const { padY, pad, hut, hutHighM, mastHighM, top, crags, painted, benches } = BERNAL;
const [MX, MZ] = BERNAL.mast;
const STEEL = paint(0xb9bec0);
const DRUM = paint(0xe4e2da);
const RED = paint(0xc2452f);
const HUT = paint(0xb3b09f);
const EAVES = paint(0x9d9a8a);
const ROOF = paint(0x8d8e88);
const DOOR = paint(0x55645c);
/** Chert: baked red, with paler beds in it. */
const CHERT = [paint(0x9a5b45), paint(0x7d4a3c)] as const;
const PALE_CHERT = [paint(0xb58566), paint(0x8f5f4b)] as const;
const HEART = [paint(0xe8b23a), paint(0xd9743f)] as const;
const GRASS = [paint(0xc9b06a), paint(0xb59b58), paint(0x9f9a58), paint(0xd6c284)] as const;
const TUSSOCKS = 420;
const BLADES = 5;

/** Lattice on four legs that lean together, with the drums and the aerials of half the city on it. */
export function mast(b: PlaceBuilder): void {
  const [mx, mz] = [MX, MZ];
  const footY = padY + hutHighM - 0.1;
  const STAGES = 9;
  const half = (n: number): number => 1.9 - (1.35 * n) / STAGES;
  const corner = (n: number, k: number): Point => [
    mx + (k === 0 || k === 3 ? -1 : 1) * half(n),
    footY + ((mastHighM - hutHighM) * n) / STAGES,
    mz + (k < 2 ? -1 : 1) * half(n),
  ];
  for (let n = 0; n < STAGES; n += 1)
    for (let k = 0; k < 4; k += 1) {
      const next = (k + 1) % 4;
      strut(b, corner(n, k), corner(n + 1, k), 0.2, STEEL, 3);
      strut(b, corner(n, k), corner(n + 1, next), 0.1, STEEL, 3);
      strut(b, corner(n, next), corner(n + 1, k), 0.1, STEEL, 3);
      strut(b, corner(n + 1, k), corner(n + 1, next), 0.1, STEEL, 3);
    }
  const high = padY + mastHighM;
  strut(b, [mx, high, mz], [mx, high + 5, mz], 0.14, WHITE, 4);
  strut(b, [mx + 0.5, high, mz - 0.4], [mx + 0.5, high + 3.4, mz - 0.4], 0.1, WHITE, 3);
  for (const [up, turn, r] of [[19, 2.7, 1.1], [23, -1.2, 0.9], [27, 0.4, 1.2], [30, 2.2, 0.8], [14, 1.4, 0.9]] as const)
    b.at(mx, padY + up, mz, turn, () => {
      strut(b, [0, 0, 0], [0, 0, 1.6], 0.16, STEEL, 3);
      for (let k = 0; k < 10; k += 1) {
        const [a, c] = [(k / 10) * Math.PI * 2, ((k + 1) / 10) * Math.PI * 2];
        const rim = (t: number, z: number): Point => [Math.cos(t) * r, Math.sin(t) * r, z];
        b.quad(rim(a, 1.5), rim(c, 1.5), rim(c, 2.1), rim(a, 2.1), DRUM);
        b.triangle([0, 0, 2.1], rim(a, 2.1), rim(c, 2.1), WHITE);
        b.triangle([0, 0, 1.5], rim(c, 1.5), rim(a, 1.5), STEEL);
      }
    }); // prettier-ignore
  for (const up of [33, 36.4])
    for (let k = 0; k < 6; k += 1)
      b.at(mx, padY + up, mz, (k / 6) * Math.PI * 2, () => {
        b.box(0, -0.9, 1.15, 0.34, 1.9, 0.16, WHITE);
      });
  b.shining(() => {
    ball(b, mx, high + 5.1, mz, [0.28, 0.3, 0.28], RED, 6, 4);
    ball(b, mx - 0.7, padY + 20, mz - 0.7, [0.2, 0.22, 0.2], RED, 5, 3);
  });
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
    for (let n = 0; n < 9; n += 1) {
      const [turn, off] = [roll() * Math.PI * 2, n === 0 ? 0 : roll() ** 0.7 * wide];
      const [x, z] = [cx + Math.sin(turn) * off, cz + Math.cos(turn) * off * 0.6];
      if (isPath(x, z)) continue;
      const size = (n === 0 ? 2.1 : 0.45 + roll() * 1.2) * (0.7 + wide / 20);
      const y = groundAt(x, z);
      boulder(b, x, y + size * 0.12, z, [size * 1.25, size * 0.8, size], n % 3 === 1 ? PALE_CHERT : CHERT, roll); // prettier-ignore
      if (size > 0.9) solids.push(solid({ x, y, z }, 0, 0, size * 1.7, size * 1.4, size * 0.75));
    }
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
    const y = groundAt(x, z);
    const wears = GRASS[Math.floor(roll() * GRASS.length)] ?? GRASS[0];
    // Bunch grass: a sheaf of blades that lean out all round, each to be seen from both sides.
    const first = roll() * Math.PI * 2;
    for (let blade = 0; blade < BLADES; blade += 1) {
      const turn = first + ((blade + roll() * 0.6) / BLADES) * Math.PI * 2;
      const [ox, oz] = [Math.sin(turn), Math.cos(turn)];
      const [long, lean] = [0.42 + roll() * 0.34, 0.16 + roll() * 0.3];
      const left: Point = [x + ox * 0.05 - oz * 0.06, y - 0.05, z + oz * 0.05 + ox * 0.06];
      const right: Point = [x + ox * 0.05 + oz * 0.06, y - 0.05, z + oz * 0.05 - ox * 0.06];
      const tip: Point = [x + ox * lean, y + long, z + oz * lean];
      b.triangle(left, right, tip, wears);
      b.triangle(right, left, tip, wears);
    }
  }
}
