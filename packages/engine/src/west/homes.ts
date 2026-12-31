/**
 * The lot of the old Balboa reservoir, where eleven hundred homes have been about to be built for
 * longer than most who wait for one have lived here: a crane, a frame of studs, and one digger.
 */

import { write } from '../missionbay/letters.js';
import { DARK_WOOD, paint, WHITE } from '../park/parts.js';
import { createPuppets, type Body } from '../park/puppets.js';
import type { Building, Spot } from '../sights/scene.js';
import { ball, strut } from '../sights/shapes.js';
import { fence, pillar, slab, STEEL, WOOD, type Site } from '../squares/kit.js';
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import { lively } from './life.js';
import { HOMES } from './west-plan.js';

const YELLOW = paint(0xe6a92e);
const BLACK = paint(0x2c2f33);
const EARTH = paint(0x7d6248);
const SLAB = paint(0xb9b4aa);
const GLASS = paint(0x7fa3ad);
const RED = paint(0xc23a2c);
const TALL_M = 34;

/** The top of the crane, that turns, and the digger in its three parts. */
const JIB: Body = {
  joints: [[0, 0, 0]],
  build(b, mark): void {
    for (const s of [-0.6, 0.6]) strut(b, [s, 0, -11], [s, 0, 30], 0.18, YELLOW, 3);
    strut(b, [0, 1.3, -9], [0, 1.3, 29], 0.16, YELLOW, 3);
    for (let z = -9; z < 29; z += 2) for (const s of [-0.6, 0.6]) strut(b, [s, 0, z], [0, 1.3, z + 1], 0.08, YELLOW, 3); // prettier-ignore
    b.box(0, -2.2, -9.5, 1.6, 2.2, 2, SLAB);
    b.box(1.2, -1.9, 0.6, 1.1, 1.9, 1.5, GLASS);
    strut(b, [0, 5, 0], [0, 0, 0], 0.5, YELLOW, 4);
    strut(b, [0, 5, 0], [0, 1.3, 20], 0.07, BLACK, 3);
    strut(b, [0, 5, 0], [0, 0, -10], 0.07, BLACK, 3);
    strut(b, [0, 0, 17], [0, -16, 17], 0.06, BLACK, 3);
    // What hangs from it is somebody's kitchen window, to go in when there is a kitchen.
    b.box(0, -17.4, 17, 1.8, 1.4, 0.12, WHITE);
    b.box(0, -17.25, 17, 1.5, 1.1, 0.16, GLASS);
    mark();
  },
}; // prettier-ignore

const DIGGER: Body = {
  joints: [[0, 0, 0], [0, 1.7, 1], [0, 4, 3.7]],
  build(b, mark): void {
    for (const s of [-1.05, 1.05]) b.box(s, 0, 0, 0.6, 0.85, 3.6, BLACK);
    b.box(0, 0.9, -0.5, 2.5, 1.25, 2.9, YELLOW);
    b.box(-0.65, 1.2, 0.75, 1.1, 1.75, 1.4, GLASS);
    b.box(-0.65, 2.95, 0.75, 1.25, 0.12, 1.55, YELLOW);
    mark();
    strut(b, [0.35, 1.7, 1], [0.35, 4, 3.7], 0.38, YELLOW, 4);
    mark();
    strut(b, [0.35, 4.1, 3.6], [0.35, 1.9, 5], 0.3, YELLOW, 4);
    b.box(0.35, 1.1, 4.9, 1.1, 0.85, 0.8, BLACK);
    mark();
  },
}; // prettier-ignore

/** Three houses side by side, as far as they have come: every stud and no wall. */
function frame({ b, ground }: Site, x0: number, z0: number): void {
  const y = ground(x0, z0) + 0.15;
  b.box(x0, y - 1.2, z0, 21.6, 1.2, 10.6, SLAB);
  for (let floor = 0; floor < 3; floor += 1) {
    const up = y + floor * 3;
    // The last of them has run out of studs.
    const wide = floor === 2 ? 14 : 21;
    b.box(x0 - (21 - wide) / 2, up + 2.75, z0, wide + 0.3, 0.25, 10.3, WOOD);
    for (let x = 0; x <= wide; x += 1.75)
      for (const z of [-5, 5]) b.box(x0 - 10.5 + x, up, z0 + z, 0.12, 2.75, 0.16, WOOD);
    for (let x = 0; x <= wide; x += 7)
      for (let z = -3.3; z < 5; z += 1.65) b.box(x0 - 10.5 + x, up, z0 + z, 0.16, 2.75, 0.12, WOOD);
  }
}

export function* homes(site: Site, { host, bring }: SquareTools): Building<SquareLife> {
  const { b, ground } = site;
  const [[cx, cz], [fx, fz], [dx, dz], [sx, sz]] = [HOMES.crane, HOMES.frame, HOMES.digger, HOMES.sign]; // prettier-ignore
  const foot = ground(cx, cz);
  b.box(cx, foot - 0.5, cz, 4.5, 1, 4.5, SLAB);
  for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]] as const) strut(b, [cx + x, foot, cz + z], [cx + x, foot + TALL_M, cz + z], 0.2, YELLOW, 3); // prettier-ignore
  for (let y = 0.5, s = 0.8; y < TALL_M - 1.6; y += 1.6, s = -s)
    for (const e of [-0.8, 0.8]) {
      strut(b, [cx - s, foot + y, cz + e], [cx + s, foot + y + 1.6, cz + e], 0.09, YELLOW, 3);
      strut(b, [cx + e, foot + y, cz + s], [cx + e, foot + y + 1.6, cz - s], 0.09, YELLOW, 3);
    }
  slab(site, [cx, cz], 0, 4.5, 4.5, 4);
  yield;
  frame(site, fx, fz);
  slab(site, [fx, fz], 0, 21.6, 10.6, 9);
  yield;
  for (const [x, z, r] of [
    [dx + 6, dz - 7, 3.4],
    [dx + 10.5, dz - 5, 2.6],
    [dx + 7, dz + 5, 2.2],
  ] as const) {
    // prettier-ignore
    ball(b, x, ground(x, z), z, [r, r * 0.5, r * 0.85], EARTH, 9, 5);
    pillar(site, [x, z], r * 0.7, 1.4);
  }
  // The office, and planks for the third house.
  const [ox, oz] = [sx + 12, sz - 6];
  const oy = ground(ox, oz);
  b.box(ox, oy - 0.4, oz, 6.2, 3, 2.5, WHITE);
  b.box(ox - 1.6, oy + 0.2, oz + 1.26, 0.9, 2, 0.06, RED);
  b.box(ox + 1, oy + 1.1, oz + 1.26, 1.8, 0.9, 0.06, GLASS);
  slab(site, [ox, oz], 0, 6.2, 2.5, 2.6);
  for (let i = 0; i < 4; i += 1) b.box(fx + 15, ground(fx + 15, fz) + i * 0.3, fz, 1.2, 0.24, 5, i % 2 ? WOOD : DARK_WOOD); // prettier-ignore
  slab(site, [fx + 15, fz], 0, 1.2, 5, 1.2);
  b.at(sx, ground(sx, sz), sz, 0, () => {
    for (const x of [-2.4, 2.4]) b.box(x, -0.3, -0.12, 0.16, 4, 0.16, WOOD);
    b.box(0, 1.3, 0, 5.6, 2.5, 0.1, WHITE);
    b.at(0, 2.85, 0.12, 0, () => write(b, '1100 HOMES', 0.62, RED, 0.1));
    b.at(0, 2.1, 0.12, 0, () => write(b, 'COMING SOON', 0.42, BLACK, 0.06));
    b.at(0, 1.55, 0.12, 0, () => write(b, 'SINCE 1986', 0.24, BLACK, 0.035));
  });
  slab(site, [sx, sz], 0, 5.6, 0.3, 3.5);
  fence(site, [[sx - 34, sz - 1], [sx - 3, sz - 1]], 2, STEEL, 3); // prettier-ignore
  fence(site, [[sx + 7, sz - 1], [sx + 18, sz - 1], [sx + 18, sz - 30]], 2, STEEL, 3); // prettier-ignore
  yield;

  const puppets = createPuppets(host, 'homes', [JIB, DIGGER]);
  bring(puppets.mesh, 'a crane and a digger');
  const [jib, digger] = [puppets.all[0]!, puppets.all[1]!];
  Object.assign(jib, { x: cx, y: foot + TALL_M, z: cz });
  Object.assign(digger, { x: dx, y: ground(dx, dz), z: dz, yaw: 2.2 });
  slab(site, [dx, dz], 2.2, 2.8, 3.8, 3);
  let digsS = 9;
  let turned = 0.8;
  let dug = 0;
  const says = [
    'You have dug a hole. It needs a permit',
    'You have filled it in. That needs one too',
  ];
  const lever: Spot = {
    prompt: 'to pull a lever',
    run(): void {
      if (digsS < 4) return;
      digsS = 0;
      host.note(says[dug++ % says.length]!);
      host.mixer.cue('craft', { rate: 0.6, strength: 0.6 });
      host.haptics.play('menuConfirm');
    },
  };
  return lively({
    step({ deltaS, elapsedS, night }): void {
      digsS += deltaS;
      if (!night) turned += Math.sin(elapsedS * 0.05) * 0.05 * deltaS;
      jib.yaw = turned;
      const bites = digsS < 4 ? Math.sin((digsS / 4) * Math.PI) : 0;
      digger.swing[1] = bites * 0.55;
      digger.swing[2] = bites * 0.7;
      puppets.pose(0);
      puppets.pose(1);
      puppets.send();
    },
    offer: (now) => (now.onFoot && Math.hypot(now.x - dx, now.z - dz) < 5.5 ? lever : null),
  });
}
