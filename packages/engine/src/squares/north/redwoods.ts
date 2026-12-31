/** Half an acre of redwoods under the pyramid, with frogs in the pond and two dogs in bronze. */

import { bench, GRAVEL, IRON, paint } from '../../park/parts.js';
import type { PlaceBuilder, Point } from '../../places/place-builder.js';
import type { Building } from '../../sights/scene.js';
import { ball, facingOut, lathe, outlined, strut } from '../../sights/shapes.js';
import { playSound } from '../../sights/sounds.js';
import {
  basin,
  BRONZE,
  carpet,
  CONCRETE,
  DARK_GRANITE,
  GRANITE,
  jet,
  pillar,
  slab,
  turned,
  under,
  type Site,
} from '../kit.js';
import type { SquareLife, SquareTools } from '../near-squares.js';
import { isWithin } from '../planted.js';
import type { Spot2 } from '../squares-plan.js';
import { along, isBy, LEAF, livesOn, props, shrub } from './parts.js';
import { REDWOODS } from './plan.js';
import { woofs } from './sounds.js'; // prettier-ignore

const BARK = [paint(0x7d4a35), paint(0x6b3f2e)] as const;
const NEEDLES = [paint(0x35573a), paint(0x2e4c35), paint(0x40663f)] as const;
const DUFF = [paint(0x6d5140), paint(0x775a45), paint(0x634a3a)] as const;
const FERN = paint(0x5f8f4a);
const POND_R = 3.4;

/** A straight trunk, bare for a third of the way, and boughs that hang a little. */
function redwood({ b, ground, roll }: Site, [x, z]: Spot2, size: number): void {
  const y = ground(x, z);
  const high = 25 * size + roll() * 2;
  lathe(b, x, y, z, [[0.95 * size, -0.4], [0.62 * size, 0.7], [0.5 * size, high * 0.5], [0.08, high - 0.5]], (_, side) => BARK[side % 2]!, 9);
  const tiers = 8;
  for (let i = 0; i < tiers; i += 1) {
    const t = i / (tiers - 1);
    const at = high * (0.27 + 0.65 * t);
    const r = (1 - t * 0.8) * 3.5 * size * (0.85 + roll() * 0.3);
    const turn = roll() * 6;
    const wears = NEEDLES[Math.floor(roll() * NEEDLES.length)] ?? NEEDLES[0];
    const deep = high * 0.115;
    // Wider and narrower in turn, so that it is ragged against the sky.
    lathe(b, x + (roll() - 0.5) * 0.5, y + at, z + (roll() - 0.5) * 0.5, [[r * 0.3, -deep * 0.1], [r, -deep * 0.32], [r * 0.56, deep * 0.4], [0.05, deep * 1.25]], wears, 9, false, turn, turn + Math.PI * 2);
  }
} // prettier-ignore

/** Seen from the side it looks along +z, nose at the front, all four feet on the ground. */
function dog(b: PlaceBuilder, size: number, tailUp: number): void {
  const s = size;
  ball(b, 0, 0.56 * s, 0, [0.17 * s, 0.19 * s, 0.4 * s], BRONZE, 8, 6);
  ball(b, 0, 0.62 * s, 0.26 * s, [0.18 * s, 0.22 * s, 0.2 * s], BRONZE, 8, 6);
  strut(b, [0, 0.7 * s, 0.34 * s], [0, 0.94 * s, 0.5 * s], 0.2 * s, BRONZE);
  ball(b, 0, 0.99 * s, 0.54 * s, [0.13 * s, 0.13 * s, 0.17 * s], BRONZE, 8, 5);
  ball(b, 0, 0.94 * s, 0.72 * s, [0.065 * s, 0.06 * s, 0.12 * s], BRONZE, 6, 4);
  ball(b, 0, 0.965 * s, 0.84 * s, [0.03 * s, 0.03 * s, 0.03 * s], IRON, 5, 3);
  for (const side of [-1, 1]) {
    ball(b, side * 0.12 * s, 0.98 * s, 0.48 * s, [0.035 * s, 0.13 * s, 0.07 * s], BRONZE, 6, 4);
    for (const [out, lean] of [[0.3, 0.05], [-0.28, -0.08]] as const)
      strut(b, [side * 0.11 * s, 0.52 * s, out * s], [side * 0.12 * s, 0, (out + lean) * s], 0.09 * s, BRONZE);
  }
  strut(b, [0, 0.66 * s, -0.36 * s], [0, (0.66 + tailUp) * s, -0.68 * s], 0.06 * s, BRONZE);
} // prettier-ignore

/** In the middle of a jump, looking along +z. */
function frog(b: PlaceBuilder): void {
  ball(b, 0, 0, 0, [0.13, 0.1, 0.2], BRONZE, 7, 5);
  ball(b, 0, 0.06, 0.18, [0.1, 0.07, 0.09], BRONZE, 6, 4);
  for (const s of [-1, 1]) {
    ball(b, s * 0.06, 0.13, 0.2, [0.035, 0.035, 0.035], IRON, 5, 3);
    strut(b, [s * 0.1, -0.02, 0.1], [s * 0.18, -0.1, 0.32], 0.04, BRONZE, 3);
    strut(b, [s * 0.1, -0.02, -0.12], [s * 0.24, 0.02, -0.3], 0.06, BRONZE, 3);
    strut(b, [s * 0.24, 0.02, -0.3], [s * 0.14, -0.08, -0.56], 0.045, BRONZE, 3);
  }
}

const PANE = paint(0x9fc0c4);
const LIT_PANE = { hex: 0xb8cfc6, glow: 0.35 };

/** Glass from the floor up between thin bronze posts, under a flat roof that sticks out. */
function pavilion({ b, ground, solids }: Site): void {
  const ring = REDWOODS.pavilion;
  const low = Math.min(...ring.map(([x, z]) => ground(x, z))) - 0.3;
  const roof = Math.max(...ring.map(([x, z]) => ground(x, z))) + 4.3;
  const [mx, mz] = [0, 1].map((k) => ring.reduce((sum, at) => sum + at[k]!, 0) / ring.length) as [number, number];
  for (const [i, from] of ring.entries()) {
    const to = ring[(i + 1) % ring.length]!;
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const yaw = Math.atan2(-(to[1] - from[1]), to[0] - from[0]);
    const panes = Math.round(long / 1.7);
    b.at((from[0] + to[0]) / 2, 0, (from[1] + to[1]) / 2, yaw, () => {
      for (let k = 0; k <= panes; k += 1) {
        const x = (k / panes - 0.5) * long;
        b.box(x, low, 0, 0.1, roof - low, 0.16, IRON);
        if (k === panes) continue;
        const [x0, x1] = [x + 0.05, x + long / panes - 0.05];
        const wears = k % 3 === 1 ? LIT_PANE : PANE;
        b.quad([x0, low, 0], [x1, low, 0], [x1, roof, 0], [x0, roof, 0], wears);
        b.quad([x1, low, 0], [x0, low, 0], [x0, roof, 0], [x1, roof, 0], wears);
      }
      b.box(0, roof - 1.15, 0, long, 0.08, 0.14, IRON);
    });
  }
  const wide = (up: number): Point[] =>
    ring.map(([x, z]) => [mx + (x - mx) * 1.08, up, mz + (z - mz) * 1.05] as const);
  const [under, over] = [wide(roof), wide(roof + 0.32)];
  ring.forEach((_, i) => {
    const j = (i + 1) % ring.length;
    b.quad(under[j]!, under[i]!, over[i]!, over[j]!, BRONZE);
    b.quad(under[i]!, under[j]!, over[j]!, over[i]!, BRONZE);
  });
  for (const [ends, wears] of [[over, GRANITE], [under, CONCRETE]] as const) {
    const [p, q, r, s] = ends as [Point, Point, Point, Point];
    b.quad(p, q, r, s, wears);
    b.quad(s, r, q, p, wears);
  }
  solids.push(outlined(facingOut(ring), roof));
} // prettier-ignore

const FROGS = 5;
const DOGS_YAW = 1.9;

export function* redwoodPark(site: Site, { host }: SquareTools): Building<SquareLife> {
  const { b, ground, roll } = site;
  const [px, pz] = REDWOODS.pond;
  const isOnPath = (x: number, z: number): boolean =>
    REDWOODS.path.some(([ax, az], i) => {
      const next = REDWOODS.path[i + 1];
      if (next === undefined) return false;
      const [dx, dz] = [next[0] - ax, next[1] - az];
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(ax + dx * t - x, az + dz * t - z) < 1.5;
    });
  carpet(
    site,
    (x, z) => isWithin(REDWOODS.outline, x, z) && ground(x, z) < 26,
    [1466, -1857, 1508, -1781],
    (x, z) => {
      if (isOnPath(x, z) || Math.hypot(x - px, z - pz) < POND_R + 2) return GRAVEL;
      return DUFF[Math.floor(roll() * DUFF.length)] ?? DUFF[0];
    },
    0.05,
    1.2,
  );
  yield;
  pavilion(site);
  for (const [i, [x, z, size]] of REDWOODS.trees.entries()) {
    redwood(site, [x, z], size);
    pillar(site, [x, z], 0.6 * size, 20);
    for (let k = 0; k < 4; k += 1) {
      const turn = roll() * 6.3;
      const [fx, fz] = [x + Math.sin(turn) * (1.3 + roll()), z + Math.cos(turn) * (1.3 + roll())];
      if (!isOnPath(fx, fz) && isWithin(REDWOODS.outline, fx, fz)) fern(site, fx, fz);
    }
    if (i % 3 === 2) yield;
  }
  // The pond, with the frogs that jump out of it for good.
  const [, high] = under(ground, px, pz, POND_R);
  basin(b, px, high, pz, POND_R, 0.42, DARK_GRANITE, 14);
  pillar(site, REDWOODS.pond, POND_R, 0.5);
  for (let i = 0; i < FROGS; i += 1) {
    const turn = (i / FROGS) * Math.PI * 2 + 0.3;
    const at = (r: number): Spot2 => [px + Math.sin(turn) * r, pz + Math.cos(turn) * r];
    const [fx, fz] = at(1.7);
    const y = high + 0.95 + (i % 2) * 0.3;
    const [lx, lz] = at(1.2);
    strut(b, [lx, high + 0.1, lz], [fx, y - 0.05, fz], 0.05, BRONZE, 3);
    b.at(fx, y, fz, turn, () => {
      frog(b);
    });
    const [jx, jz] = at(0.4);
    jet(b, [px, high + 0.3, pz], [jx, high + 0.3, jz], 1.3 + (i % 2) * 0.35, 0.05);
  }
  for (const [bx, bz, yaw] of [[1489.2, -1801.4, 0.9], [1486.2, -1831, -1.5], [1476.4, -1849.6, 1.4]] as const) {
    bench(b, bx, ground(bx, bz), bz, yaw);
    slab(site, [bx, bz], yaw, 1.9, 0.6, 0.8);
  }
  along([[1470.5, -1856.8], [1475, -1856.8]], 1.2, (x, z) => { shrub(site, x, z, 0.6, LEAF); });
  // Bummer and Lazarus. The town wept for them, and one of them had stolen its lunch.
  const [dx, dz] = REDWOODS.dogs;
  const [low, top] = under(ground, dx, dz, 1.1);
  b.at(dx, top, dz, DOGS_YAW, () => {
    b.box(0, low - top - 0.2, 0, 1.9, top - low + 0.75, 1.5, GRANITE);
    b.box(0, 0.24, 0.755, 0.9, 0.2, 0.02, BRONZE);
  });
  slab(site, REDWOODS.dogs, DOGS_YAW, 1.9, 1.5, 1.6);

  const [ax, az] = turned(REDWOODS.dogs, DOGS_YAW, -0.42, 0);
  const [cx, cz] = turned(REDWOODS.dogs, DOGS_YAW, 0.42, 0.05);
  const pair = props(host, 'the two bronze dogs among the redwoods', [
    { name: 'redwood-bummer', at: [ax, top + 0.55, az], yaw: DOGS_YAW + 0.12, build: (own) => { dog(own, 1.12, 0.1); } },
    { name: 'redwood-lazarus', at: [cx, top + 0.55, cz], yaw: DOGS_YAW - 0.2, build: (own) => { dog(own, 0.86, 0.3); } },
  ]);
  let pattedS = 9;
  return livesOn({
    step(now): void {
      pattedS += now.deltaS;
      // Bronze, but they lean into a hand like anybody.
      pair.up().forEach((mesh, i) => {
        const glad = Math.max(0, 1 - pattedS / 1.6);
        mesh.rotation.z = Math.sin(pattedS * 24 + i) * 0.05 * glad;
        mesh.position.y = top + 0.55 + Math.abs(Math.sin(pattedS * 9 + i * 1.4)) * 0.06 * glad;
      });
    },
    offer: (now) =>
      isBy(now, REDWOODS.dogs, 2.7) && pattedS > 1.6
        ? {
            prompt: 'to pat the dogs',
            run: () => {
              pattedS = 0;
              playSound(host.mixer, woofs(), 0.4);
            },
          }
        : null,
    leave: pair.down,
  });
} // prettier-ignore

/** Leaves in a rosette, each one bent once. */
function fern({ b, ground, roll }: Site, x: number, z: number): void {
  const y = ground(x, z) + 0.05;
  const from = roll() * 6.3;
  for (let i = 0; i < 6; i += 1) {
    const turn = from + (i / 6) * Math.PI * 2;
    const [sx, sz] = [Math.sin(turn), Math.cos(turn)];
    const wide = 0.13;
    const [tip, bend] = [0.75 + roll() * 0.25, 0.42];
    const [lx, lz] = [sz * wide, -sx * wide];
    b.quad([x, y, z], [x + sx * bend + lx, y + 0.42, z + sz * bend + lz], [x + sx * tip, y + 0.2, z + sz * tip], [x + sx * bend - lx, y + 0.42, z + sz * bend - lz], FERN);
    b.quad([x + sx * bend - lx, y + 0.42, z + sz * bend - lz], [x + sx * tip, y + 0.2, z + sz * tip], [x + sx * bend + lx, y + 0.42, z + sz * bend + lz], [x, y, z], FERN);
  }
} // prettier-ignore
