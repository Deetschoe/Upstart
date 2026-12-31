/** The Lyon Street Steps: 288 of them between two hedges, and somebody always running. */

import { bench, IRON, lampPost, paint } from '../../park/parts.js';
import type { Paint, Point } from '../../places/place-builder.js';
import type { Building } from '../../sights/scene.js';
import { CONCRETE, disc, GRANITE, pillar, slab, turned, under, type Site } from '../kit.js';
import type { SquareLife, SquareTools } from '../near-squares.js';
import { isWithin } from '../planted.js';
import type { Spot2 } from '../squares-plan.js';
import { handrail, HEDGE, hedge, isBy, LEAF, livesOn, shrub, treads } from './parts.js';
import { LYON } from './plan.js';

const WIDE_M = 4.4;
const STONE = [CONCRETE, paint(0xaca79a)] as const;
const BLOOM = [paint(0xe7e2f3), paint(0xb79bd6), paint(0xf1c9d6)] as const;
/** What it is painted with: the bay, the bridge, and the hills behind. */
const HEART = [paint(0x2f7fa8), paint(0x4aa3bd), paint(0xf0c24d), paint(0xe2683c), paint(0xc4344a)];
/** Nobody has been this fast yet, and nobody goes on for longer than this. */
const GIVES_UP_S = 240;

const heartAt = (turn: number): readonly [number, number] => [
  (16 * Math.sin(turn) ** 3) / 17,
  (13 * Math.cos(turn) - 5 * Math.cos(2 * turn) - 2 * Math.cos(3 * turn) - Math.cos(4 * turn)) / 17,
];

/** Fat in the middle and thin at its edge, on a foot of granite. */
function heart(site: Site, at: Spot2, yaw: number): void {
  const { b, ground } = site;
  const [low, high] = under(ground, at[0], at[1], 1);
  b.at(at[0], high, at[1], yaw, () => {
    b.box(0, low - high - 0.2, 0, 1.5, high - low + 0.75, 0.9, GRANITE);
    const middle = 1.75;
    const n = 28;
    const rings = [[1.08, 0], [0.98, 0.2], [0.62, 0.36], [0, 0.42]] as const;
    const p = (i: number, [r, out]: readonly [number, number], s: number): Point => {
      const [x, y] = heartAt((i / n) * Math.PI * 2);
      return [x * r, middle + y * r, out * s];
    };
    for (const s of [-1, 1])
      for (let i = 0; i < n; i += 1)
        rings.slice(0, -1).forEach((ring, k) => {
          const next = rings[k + 1]!;
          const [, up] = heartAt(((i + 0.5) / n) * Math.PI * 2);
          const band = Math.min(4, Math.max(0, Math.floor((up * ring[0] + 1) * 2.6)));
          const wears: Paint = HEART[band] ?? HEART[0]!;
          const face = [p(i, ring, s), p(i + 1, ring, s), p(i + 1, next, s), p(i, next, s)] as const;
          if (s < 0) b.quad(...face, wears);
          else b.quad(face[3], face[2], face[1], face[0], wears);
        });
  });
  slab(site, at, yaw, 2, 0.9, 2.8);
} // prettier-ignore

/** Both sides of a flight: a hedge, a rail, and lamps on every second landing. */
function* flight(site: Site, line: readonly Spot2[], everyM: number): Generator<void, void, void> {
  const { b, ground } = site;
  treads(site, line, WIDE_M, everyM, STONE);
  yield;
  for (const s of [-1, 1]) {
    const beside = (off: number): Spot2[] =>
      line.map((at, i) => {
        const [from, to] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
        return turned(at, Math.atan2(to[0] - from[0], to[1] - from[1]), off, 0);
      });
    handrail(site, line, s * (WIDE_M / 2 - 0.1), IRON, 0.95, 3);
    hedge(site, beside(s * (WIDE_M / 2 + 0.75)), 1, 1.05, HEDGE);
    yield;
    const outer = beside(s * (WIDE_M / 2 + 1.9));
    for (let i = 0; i + 1 < outer.length; i += 1) {
      const [[ax, az], [bx, bz]] = [outer[i]!, outer[i + 1]!];
      const n = Math.floor(Math.hypot(bx - ax, bz - az) / 2.1);
      for (let k = 0; k < n; k += 1) {
        const [x, z] = [ax + ((bx - ax) * (k + 0.5)) / n, az + ((bz - az) * (k + 0.5)) / n];
        if (ground(x, z) > ground(line[i]![0], line[i]![1]) + 3) continue;
        shrub(site, x, z, 0.6 + site.roll() * 0.3, k % 2 === 0 ? LEAF : HEDGE, [BLOOM[k % 3]!]);
      }
    }
    const [lx, lz] = beside(s * (WIDE_M / 2 + 0.05))[0]!;
    lampPost(b, lx, ground(lx, lz), lz, 3.6);
    pillar(site, [lx, lz], 0.14, 3);
    yield;
  }
}

export function* lyonSteps(site: Site, { host }: SquareTools): Building<SquareLife> {
  const { b, ground } = site;
  yield* flight(site, LYON.upper, 0.72);
  const floor = (x: number, z: number): boolean => isWithin(LYON.terrace, x, z);
  const xs = LYON.terrace.map(([x]) => x);
  const zs = LYON.terrace.map(([, z]) => z);
  // Tiles laid on the slope of the terrace, a pale one and a dark one.
  for (let x = Math.min(...xs) + 0.75; x < Math.max(...xs); x += 1.5)
    for (let z = Math.min(...zs) + 0.75; z < Math.max(...zs); z += 1.5) {
      if (!floor(x, z)) continue;
      const at = (dx: number, dz: number): Point => [x + dx, ground(x + dx, z + dz) + 0.06, z + dz];
      const isDark = (Math.floor(x / 1.5) + Math.floor(z / 1.5)) % 2 === 0;
      b.quad(at(-0.75, 0.75), at(0.75, 0.75), at(0.75, -0.75), at(-0.75, -0.75), isDark ? STONE[1] : STONE[0]);
    }
  heart(site, LYON.heart, Math.PI);
  for (const off of [-5, 5]) {
    const [x, z] = turned(LYON.heart, 0.12, off, 1.5);
    bench(b, x, ground(x, z), z, Math.PI + 0.12);
    slab(site, [x, z], 0.12, 1.9, 0.6, 0.8);
  }
  yield;
  treads(site, LYON.middleSteps, WIDE_M, 0.72, STONE);
  yield* flight(site, LYON.lower, 0.55);
  // Where they start from, touched by every shoe in Cow Hollow.
  const [fx, fz] = LYON.foot;
  disc(b, fx, ground(fx, fz) + 0.1, fz, 0.9, paint(0xf0c24d), 14);
  disc(b, LYON.top[0], ground(...LYON.top) + 0.12, LYON.top[1], 0.9, paint(0xf0c24d), 14);

  /** When whoever runs has started, and what it took the last one who came to the top. */
  let startedS: number | null = null;
  let tookS: number | null = null;
  let bestS = Infinity;
  return livesOn({
    step(now): void {
      if (startedS === null) {
        if (tookS !== null && !isBy(now, LYON.top, 5)) tookS = null;
        return;
      }
      const ranS = now.elapsedS - startedS;
      if (!now.onFoot || ranS > GIVES_UP_S || Math.hypot(now.x - LYON.middle[0], now.z - LYON.middle[1]) > 110) {
        startedS = null;
        return;
      }
      if (!isBy(now, LYON.top, 2.6)) return;
      startedS = null;
      tookS = ranS;
      host.mixer.cue(ranS < bestS ? 'applause' : 'arrived');
      bestS = Math.min(bestS, ranS);
    },
    offer(now) {
      if (startedS === null && isBy(now, LYON.foot, 2.4))
        return {
          prompt: 'to run the steps against the clock',
          run: () => {
            startedS = now.elapsedS;
            tookS = null;
            host.mixer.cue('objectiveDone');
          },
        };
      if (tookS === null) return null;
      const said = tookS <= bestS ? 'the best yet' : `the best is ${bestS.toFixed(1)}`;
      return {
        prompt: `to breathe again, after ${tookS.toFixed(1)} seconds, ${said}`,
        run: () => {
          tookS = null;
        },
      };
    },
  });
} // prettier-ignore
