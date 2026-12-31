/** The Filbert Steps, down through the neighbours' gardens, and the parrots who moved in there. */

import { bench, DARK_WOOD, IRON, lampPost, paint } from '../../park/parts.js';
import type { Building } from '../../sights/scene.js';
import { bird } from '../../sights/gulls.js';
import { ball, strut } from '../../sights/shapes.js';
import { playSound } from '../../sights/sounds.js';
import { CONCRETE, pillar, slab, turned, WOOD, type Site } from '../kit.js';
import type { SquareLife, SquareTools } from '../near-squares.js';
import type { Spot2 } from '../squares-plan.js';
import { along, handrail, HEDGE, LEAF, livesOn, shrub, treads } from './parts.js';
import { FILBERT } from './plan.js';
import { squawks } from './sounds.js';
import { swarm, type Bend } from './swarm.js';

const PLANKS = [WOOD, paint(0x8d6140), paint(0xa5764c)] as const;
const BLOOM = [
  paint(0xf0568a),
  paint(0xf7f0e2),
  paint(0xf2b134),
  paint(0x9a6fd0),
  paint(0xd9452f),
] as const;
const GREEN = paint(0x4cae3c);
const PLUMAGE = [paint(0x63c24a), GREEN, paint(0x2f7f38)] as const;
const FLOCK = 12;
/** How long they are up for, and how long it takes to come down on the branch again. */
const ALOFT_S = 22;
const SETTLE_S = 3;

/** Something with big leaves that nobody would call tidy: a banana, more or less. */
function banana({ b, ground, roll }: Site, x: number, z: number): void {
  const y = ground(x, z);
  strut(b, [x, y - 0.2, z], [x, y + 1.6, z], 0.2, paint(0x7f8a52), 4);
  for (let i = 0; i < 6; i += 1) {
    const turn = (i / 6) * Math.PI * 2 + roll();
    const [sx, sz] = [Math.sin(turn), Math.cos(turn)];
    const [mx, my, mz] = [x + sx * 0.75, y + 2.35 + roll() * 0.3, z + sz * 0.75];
    const [ex, ey, ez] = [x + sx * 1.55, y + 1.8 + roll() * 0.3, z + sz * 1.55];
    const [wx, wz] = [sz * 0.3, -sx * 0.3];
    for (const s of [-1, 1]) {
      b.triangle([x, y + 1.55, z], [mx + wx * s, my, mz + wz * s], [mx - wx * s, my, mz - wz * s], LEAF);
      b.triangle([ex, ey, ez], [mx - wx * s, my, mz - wz * s], [mx + wx * s, my, mz + wz * s], LEAF);
    }
  }
} // prettier-ignore

/** The tree they sleep in, bare enough at the top for all of them to be seen. */
function roost({ b, ground }: Site, [x, z]: Spot2): readonly (readonly [number, number, number])[] {
  const y = ground(x, z);
  const bark = paint(0x7a6350);
  const top = y + 6.2;
  strut(b, [x, y - 0.4, z], [x + 0.2, top, z], 0.36, bark, 4);
  const perches: (readonly [number, number, number])[] = [];
  for (let i = 0; i < 6; i += 1) {
    const turn = i * 2.4;
    const [sx, sz] = [Math.sin(turn), Math.cos(turn)];
    const from = y + 3.6 + i * 0.45;
    const [ex, ey, ez] = [x + sx * 2.6, from + 1.7, z + sz * 2.6];
    strut(b, [x + 0.1, from, z], [ex, ey, ez], 0.12, bark, 3);
    for (const t of [0.66, 0.96])
      perches.push([x + 0.1 + (ex - x - 0.1) * t, from + 1.7 * t + 0.17, z + (ez - z) * t]);
    ball(b, x + sx * 1.3, from + 0.2, z + sz * 1.3, [0.85, 0.5, 0.85], i % 2 === 0 ? LEAF : HEDGE, 6, 4);
  }
  return perches;
} // prettier-ignore

export function* filbertSteps(site: Site, { host }: SquareTools): Building<SquareLife> {
  const { b, ground, roll } = site;
  treads(site, FILBERT.concrete, 2.4, 0.6, [CONCRETE, paint(0xaca79a)]);
  yield;
  treads(site, FILBERT.wooden, 1.7, 0.42, PLANKS);
  yield;
  for (const off of [-0.88, 0.88]) handrail(site, FILBERT.wooden, off, DARK_WOOD, 0.98, 2.1, 0.09);
  yield;
  treads(site, FILBERT.foot, 2, 0.45, [CONCRETE, paint(0xaca79a)]);
  handrail(site, FILBERT.foot, 1.05, IRON, 0.95, 2.4);
  yield;
  // Every garden goes right up to the planks.
  const slope = [...FILBERT.wooden, FILBERT.foot[1]!];
  along(slope, 1.5, (x, z, yaw, i) => {
    const y = ground(x, z);
    for (const s of [-1, 1]) {
      const [gx, gz] = turned([x, z], yaw, s * (1.75 + roll() * 0.7), 0);
      // A wall, or the roof of a house, is no garden.
      if (Math.abs(ground(gx, gz) - y) > 2 || gx > 1387) continue;
      if (roll() > 0.8) banana(site, gx, gz);
      else
        shrub(site, gx, gz, 0.5 + roll() * 0.4, i % 3 === 0 ? HEDGE : LEAF, [
          BLOOM[Math.floor(roll() * BLOOM.length)]!,
          ...(roll() > 0.4 ? [BLOOM[(i + 2) % BLOOM.length]!] : []),
        ]);
    }
  });
  yield;
  const perches = roost(site, FILBERT.roost);
  pillar(site, FILBERT.roost, 0.3, 6);
  for (const [k, at] of [FILBERT.wooden[1]!, FILBERT.wooden[3]!, FILBERT.wooden[5]!].entries()) {
    const [x, z] = turned(at, 1.4, 0, k === 0 ? 1.6 : -1.5);
    lampPost(b, x, ground(x, z), z, 3.2);
    pillar(site, [x, z], 0.14, 3);
  }
  const seat: Spot2 = [1341.5, -2586.2];
  bench(b, seat[0], ground(...seat), seat[1], 0.1);
  slab(site, seat, 0.1, 1.9, 0.6, 0.8);

  const flock = swarm(host, 'filbert-parrots', 'the parrots of Telegraph Hill', FLOCK, (own) => {
    bird(own, PLUMAGE);
    ball(own, 0, 0.115, 0.29, [0.085, 0.08, 0.09], paint(0xd8322c), 6, 4);
  });
  const [rx, rz] = FILBERT.roost;
  const ry = ground(rx, rz) + 9;
  let upS = ALOFT_S + SETTLE_S;
  let cooS = 4;
  const fly = (): void => {
    upS = 0;
    playSound(host.mixer, squawks(), 0.4);
  };
  const folded: Bend = (corner) => {
    const past = Math.abs(corner.x) - 0.075;
    if (past <= 0 || Math.abs(corner.z) >= 0.2) return;
    corner.y += 0.03 - past * 0.12;
    corner.x = Math.sign(corner.x) * (0.08 + past * 0.06);
    corner.z -= past * 0.5;
  };
  const spread = (flap: number): Bend => (corner) => {
    const past = Math.abs(corner.x) - 0.075;
    if (past > 0 && Math.abs(corner.z) < 0.2) corner.y += past * flap;
    corner.y += corner.x * 0.4;
  };
  return livesOn({
    step(now): void {
      flock.up();
      upS += now.deltaS;
      cooS -= now.deltaS;
      const away = Math.hypot(now.x - rx, now.z - rz);
      if (cooS < 0) {
        cooS = upS < ALOFT_S ? 2.4 : 9 + roll() * 9;
        if (away < 60 && !now.night) playSound(host.mixer, squawks(), 0.16 * (1 - away / 60));
      }
      // Up in a second or two, round over the roofs, and down again one after the other.
      const out = Math.min(1, upS / 1.6, Math.max(0, (ALOFT_S + SETTLE_S - upS) / SETTLE_S));
      const t = out * out * (3 - 2 * out);
      for (let i = 0; i < FLOCK; i += 1) {
        const [px, py, pz] = perches[i % perches.length]!;
        const angle = now.elapsedS * 0.95 + (i % 4) * 0.19 + Math.floor(i / 4) * 0.33;
        const r = 13 + (i % 5) * 1.3 + Math.sin(now.elapsedS * 0.6 + i) * 1.5;
        const x = px + (rx + Math.sin(angle) * r - px) * t;
        const y = py + (ry + Math.sin(angle * 1.3 + i) * 1.6 + (i % 3) * 0.7 - py) * t;
        const z = pz + (rz + Math.cos(angle) * r - pz) * t;
        const sits = i * 1.7 + Math.sin(now.elapsedS * 0.5 + i * 1.3) * 0.7;
        const flap = 0.2 + Math.sin(now.elapsedS * 17 + i * 1.9) * 0.9;
        flock.place(i, x, y, z, t > 0.02 ? angle + Math.PI / 2 : sits, 0.95, t > 0.02 ? spread(flap) : folded);
      }
      flock.show(true);
    },
    offer: (now) =>
      now.onFoot && Math.hypot(now.x - rx, now.z - rz) < 9 && upS > ALOFT_S + SETTLE_S
        ? { prompt: 'to whistle at the parrots', run: fly }
        : null,
    leave: flock.down,
  });
} // prettier-ignore
