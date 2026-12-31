/**
 * What the bake leaves off a schoolyard: it paints the courts and calls the playgrounds by their
 * names, and here they get hoops, nets, slides, and one ball each that somebody forgot.
 */

import { paint, WHITE } from '../park/parts.js';
import { createPuppets, type Body } from '../park/puppets.js';
import type { Paint } from '../places/place-builder.js';
import type { Building, Spot } from '../sights/scene.js';
import { ball, strut } from '../sights/shapes.js';
import { pillar, playground, slab, STEEL, turned, type Site } from '../squares/kit.js';
import type { Square, SquareLife, SquareTools } from '../squares/near-squares.js';
import type { Spot2 } from '../squares/squares-plan.js';
import { lively } from './life.js';

/** `B` a basketball court, `T` one for tennis, `P` a playground: its middle, its way, its length. */
type Yard = readonly [kind: 'B' | 'T' | 'P', x: number, z: number, yaw: number, longM?: number];

const YARDS: Readonly<Record<string, readonly Yard[]>> = {
  aptos: [
    ['B', -4068.8, 5497.7, 1.33, 18], ['B', -4071.8, 5510.3, 1.33, 18], ['B', -4076.7, 5523.4, 1.33, 18],
    ['B', -4100.6, 5515.8, 1.33, 23], ['B', -4096.6, 5501.8, 1.33, 23], ['T', -4105, 5556.1, 2.65], ['P', -4124, 5566, 2.61],
  ],
  'junipero-serra': [['B', -4806.6, 5987.1, 3.1, 28], ['T', -4791.1, 5987.7, 3.1], ['P', -4828.6, 5992, 3.09]],
  'merced-heights': [['B', -4475.6, 6846.8, 0, 25], ['T', -4494.8, 6806, 0], ['T', -4494.2, 6843.1, 0], ['P', -4474.2, 6817.3, 0]],
  'ocean-view': [['B', -3302.8, 6957.8, 0, 25], ['T', -3286.1, 6962.5, 0], ['T', -3272.6, 6962.4, 0], ['P', -3457.9, 6948.4, 1.56]],
  brotherhood: [['B', -3962.5, 7367.1, 0.81, 27], ['P', -3981.8, 7360.3, 2.39, 9]],
  brooks: [['P', -4156.7, 6878.2, 2.54]],
  'rolph-nicol': [['P', -5331.4, 5353.3, 1.98]],
  'stern-grove': [['P', -5095.1, 4891.3, 1.59], ['T', -5208.2, 4884.6, 0], ['T', -5189.7, 4884, 0]],
  'commodore-sloat': [['B', -4522.9, 5354.7, 1.07, 18], ['B', -4504.8, 5364.6, 1.07, 18], ['P', -4476, 5322, 1.07]],
  lowell: [
    ['B', -5651.8, 5524.9, 0.34, 27], ['B', -5625, 5549.1, 0.34, 27], ['B', -5635.8, 5519.2, 0.34, 27],
    ['B', -5765.9, 5513.2, 0.71, 27], ['B', -5740, 5491, 0.71, 27], ['B', -5778.9, 5524.4, 0.71, 27], ['B', -5727, 5479.9, 0.71, 27], ['B', -5752.9, 5502.1, 0.71, 27],
    ['T', -5745.9, 5544.2, 0.71], ['T', -5734.8, 5534.7, 0.71], ['T', -5723.7, 5525.2, 0.71], ['T', -5712.6, 5515.7, 0.71], ['T', -5701.5, 5506.1, 0.71],
    ['T', -5722.1, 5572.2, 0.71], ['T', -5711, 5562.7, 0.71], ['T', -5699.9, 5553.2, 0.71], ['T', -5688.8, 5543.7, 0.71], ['T', -5677.8, 5534.1, 0.71],
  ],
  lakeshore: [['B', -5780, 5397.6, 1.73, 18], ['P', -5759.3, 5397.5, 0]],
  'west-portal': [['B', -5160.8, 5372.2, 0, 20], ['B', -5173.9, 5372, 0, 20], ['B', -5186.7, 5371.9, 0, 20], ['B', -5138.7, 5372.4, 0, 20]],
  'sf-state-courts': [
    ['T', -5642.1, 5970.9, 2.69], ['T', -5654.4, 5964.9, 2.69], ['T', -5666.7, 5959, 2.69], ['T', -5677.8, 5953.6, 2.69],
    ['T', -5626.9, 5937.4, 2.69], ['T', -5639.1, 5931.4, 2.69], ['T', -5651.5, 5925.4, 2.69], ['T', -5663.8, 5919.4, 2.69], ['T', -5676.1, 5913.5, 2.69],
    ['T', -5613.1, 5903.2, 2.69], ['T', -5626.4, 5896.8, 2.69], ['T', -5639.4, 5890.4, 2.69], ['T', -5654.9, 5883, 2.69], ['T', -5666.1, 5877.5, 2.69],
  ],
}; // prettier-ignore

const RED = paint(0xc8452f);
const BLUE = paint(0x2f6fa8);
const YELLOW = paint(0xe9b53c);
const NET = paint(0xe8e6dd);
const RING_M = 3.05;
const FLIES_S = 0.95;

/** One hoop over the end of a court, its board `z` metres from the middle and facing it. */
function hoop(site: Site, at: Spot2, yaw: number): Spot2 {
  const { b, ground } = site;
  b.at(at[0], ground(...at), at[1], yaw, () => {
    b.box(0, -0.1, -0.9, 0.16, 3, 0.16, STEEL);
    strut(b, [0, 2.8, -0.9], [0, 3.35, -0.05], 0.12, STEEL, 3);
    b.box(0, 2.9, 0, 1.8, 1.05, 0.06, WHITE);
    b.box(0, 3.05, 0.035, 0.6, 0.45, 0.02, RED);
    for (let i = 0; i < 8; i += 1) {
      const on = (k: number, r: number, y: number): [number, number, number] => [Math.sin((k * Math.PI) / 4) * r, y, 0.35 + Math.cos((k * Math.PI) / 4) * r]; // prettier-ignore
      strut(b, on(i, 0.24, RING_M), on(i + 1, 0.24, RING_M), 0.035, RED, 3);
      strut(b, on(i, 0.23, RING_M), on(i + 1, 0.13, RING_M - 0.42), 0.018, NET, 3);
    }
  });
  pillar(site, turned(at, yaw, 0, -0.9), 0.14, 3);
  return turned(at, yaw, 0, 0.35);
}

function net(site: Site, at: Spot2, yaw: number): void {
  const { b, ground } = site;
  const ends = [-5.2, 5.2].map((x) => {
    const [px, pz] = turned(at, yaw, x, 0);
    b.box(px, ground(px, pz), pz, 0.1, 1.1, 0.1, STEEL);
    return [px, ground(px, pz), pz] as const;
  });
  const [[ax, ay, az], [cx, cy, cz]] = [ends[0]!, ends[1]!];
  const run = (y: number, thick: number, wears: Paint): void =>
    strut(b, [ax, ay + y, az], [cx, cy + y, cz], thick, wears, 3);
  run(1.02, 0.07, WHITE);
  for (const y of [0.2, 0.4, 0.6, 0.8]) run(y, 0.02, NET);
  for (let i = 1; i < 26; i += 1) {
    const [x, y, z] = [ax + ((cx - ax) * i) / 26, ay + ((cy - ay) * i) / 26, az + ((cz - az) * i) / 26]; // prettier-ignore
    b.box(x, y + 0.1, z, 0.02, 0.92, 0.02, NET);
  }
  slab(site, at, yaw, 10.4, 0.2, 0.95);
}

const LOST: Body = {
  joints: [[0, 0, 0]],
  build(b, mark): void {
    ball(b, 0, 0, 0, [0.13, 0.13, 0.13], paint(0xd9762f), 8, 6);
    mark();
  },
};

/** How high a ball is over the straight line from a hand to a ring, `u` of the way there. */
export const arcM = (u: number, awayM: number): number => 4 * u * (1 - u) * (0.7 + awayM * 0.16);

/** What the odds are from so far off: a child's from under it, a wish from the other half. */
export const oddsAt = (awayM: number): number => Math.max(0.12, Math.min(0.92, 1.08 - awayM * 0.12)); // prettier-ignore

const IN = ['Nothing but net', 'Again. Nobody saw the first one', 'Three. Now somebody is looking'];
const OUT = ['Off the rim', 'Short. There was wind', 'The board will remember this'];

function* yard(
  name: string,
  yards: readonly Yard[],
  site: Site,
  { host, bring }: SquareTools,
): Building<SquareLife> {
  const { ground, roll } = site;
  const rings: Spot2[] = [];
  for (const [kind, x, z, yaw, long = 16] of yards) {
    if (kind === 'T') net(site, [x, z], yaw);
    else if (kind === 'P') playground(site, [x, z], yaw + Math.PI / 2, Math.min(16, long), roll() < 0.5 ? [RED, YELLOW] : [BLUE, YELLOW]); // prettier-ignore
    else
      for (const s of [1, -1])
        rings.push(hoop(site, turned([x, z], yaw, 0, s * (long / 2 - 1.1)), s > 0 ? yaw + Math.PI : yaw)); // prettier-ignore
    yield;
  }
  if (rings.length === 0) return lively({});
  const puppets = createPuppets(host, `ball-${name}`, [LOST]);
  bring(puppets.mesh, 'a ball somebody forgot');
  const it = puppets.all[0]!;
  let [age, wasIn, run, missed] = [9, false, 0, 0];
  let [from, to] = [
    { x: 0, y: 0, z: 0 },
    { x: 0, y: 0, z: 0 },
  ];
  let ring: Spot2 = rings[0]!;
  const rest = { x: ring[0] + 0.8, z: ring[1] + 0.9 };
  let me = { x: 0, y: 0, z: 0 };
  const shoot: Spot = {
    prompt: 'to shoot a basket',
    run(): void {
      if (age < 2) return;
      const away = Math.hypot(ring[0] - me.x, ring[1] - me.z);
      wasIn = roll() < oddsAt(away);
      from = { x: me.x, y: me.y + 1.9, z: me.z };
      const off = wasIn ? 0 : 0.27;
      to = { x: ring[0] + off, y: ground(...ring) + RING_M, z: ring[1] + off * 0.4 };
      age = 0;
      run = wasIn ? run + 1 : 0;
      host.mixer.cue('swing', { strength: 0.25, rate: 1.3 });
      host.mixer.cue(wasIn ? 'bagged' : 'stepWood', { delayS: FLIES_S, strength: 0.5 });
      host.haptics.play('menuConfirm');
    },
  };
  return lively({
    step(now): void {
      me = now;
      const [was, isDown] = [age, age + now.deltaS >= FLIES_S];
      age += now.deltaS;
      if (was < FLIES_S && isDown)
        host.note(wasIn ? IN[Math.min(run, IN.length) - 1]! : OUT[missed++ % OUT.length]!);
      if (age < FLIES_S) {
        const u = age / FLIES_S;
        const away = Math.hypot(to.x - from.x, to.z - from.z);
        Object.assign(it, { x: from.x + (to.x - from.x) * u, z: from.z + (to.z - from.z) * u, y: from.y + (to.y - from.y) * u + arcM(u, away) }); // prettier-ignore
        Object.assign(rest, { x: ring[0] + (wasIn ? 0.1 : 1.3), z: ring[1] + (wasIn ? 0.1 : 0.9) });
      } else {
        // Down, and a few times up again, each time less.
        const t = age - FLIES_S;
        const slid = Math.min(1, t / 0.75);
        const down = ground(rest.x, rest.z) + 0.13;
        const top = Math.max(0, RING_M - 0.13 - 5 * t * t);
        const hops = t > 0.76 ? Math.abs(Math.sin((t - 0.76) * 4)) * 1.1 * Math.exp((0.76 - t) * 1.3) : top; // prettier-ignore
        const isFresh = to.y > 0;
        Object.assign(it, { x: isFresh ? to.x + (rest.x - to.x) * slid : rest.x, z: isFresh ? to.z + (rest.z - to.z) * slid : rest.z, y: down + (isFresh ? hops : 0) }); // prettier-ignore
      }
      puppets.pose(0);
      puppets.send();
    },
    offer(now): Spot | null {
      if (!now.onFoot) return null;
      const near = rings.find(([x, z]) => Math.hypot(x - now.x, z - now.z) < 7);
      if (near === undefined) return null;
      if (age > 2) ring = near;
      return shoot;
    },
  });
}

export const YARD_SQUARES: readonly Square[] = Object.entries(YARDS).map(([name, yards]) => ({
  name: `yard-${name}`,
  note: 'hoops, nets and slides of a schoolyard',
  x: yards.reduce((sum, [, x]) => sum + x / yards.length, 0),
  z: yards.reduce((sum, [, , z]) => sum + z / yards.length, 0),
  seenM: 230,
  landY: 1,
  build: (site, tools) => yard(name, yards, site, tools),
}));
