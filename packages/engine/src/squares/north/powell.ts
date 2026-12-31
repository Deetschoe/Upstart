/** Powell and Market, where the cable cars are turned round by hand. */

import { cableCar, turningTable } from '../../northshore/cable-car.js';
import { creak } from '../../northshore/props.js';
import { bench, IRON, lampPost, paint } from '../../park/parts.js';
import type { Paint } from '../../places/place-builder.js';
import type { Building, Spot } from '../../sights/scene.js';
import { lathe, outlined, strut } from '../../sights/shapes.js';
import { playSound } from '../../sights/sounds.js';
import type { Blocker } from '../../world/blockers.js';
import { carpet, DARK_GRANITE, GRANITE, pillar, slab, turned, under, type Site } from '../kit.js';
import type { SquareLife, SquareTools } from '../near-squares.js';
import type { Spot2 } from '../squares-plan.js';
import { livesOn, props } from './parts.js';
import { POWELL } from './plan.js';

const HERE: Spot2 = [POWELL.x, POWELL.z];
/** Half a turn, and how long a car waits for one when nobody lends a shoulder. */
const TURN_S = 6.5;
const WAITS_S = 36;
const HEARD_M = 45;
const MAROON = paint(0x7c1f2c);
const GOLD = paint(0xd8b04a);
const RAIL = paint(0x9ba1a3);

/** Two pairs of rails up the street, with the slot of the cable in each, and a set of points. */
function rails({ b, ground }: Site): void {
  const line = (from: Spot2, to: Spot2, wears: Paint, half: number): void => {
    const long = Math.hypot(to[1] - from[1], to[0] - from[0]);
    const steps = Math.ceil(long / 3);
    const yaw = Math.atan2(to[0] - from[0], to[1] - from[1]);
    for (let k = 0; k < steps; k += 1) {
      const at = (t: number, off: number): readonly [number, number, number] => {
        const [x, z] = turned([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t], yaw, off, 0); // prettier-ignore
        return [x, ground(x, z) + 0.075, z];
      };
      const [s, t] = [k / steps, (k + 1) / steps];
      b.quad(at(s, -half), at(s, half), at(t, half), at(t, -half), wears);
    }
  };
  const at = (off: number, out: number): Spot2 => turned(HERE, POWELL.yaw, off, out);
  for (const track of [-1.75, 1.75])
    for (const rail of [-0.54, 0, 0.54]) {
      line(at(rail, 5.5), at(track + rail, 17), RAIL, rail === 0 ? 0.03 : 0.05);
      line(at(track + rail, 17), at(track + rail, 75), RAIL, rail === 0 ? 0.03 : 0.05);
    }
}

export function* powellTurntable(site: Site, { host }: SquareTools): Building<SquareLife> {
  const { b, ground, solids } = site;
  const { x, z, r, yaw } = POWELL;
  const [low, high] = under(ground, x, z, r);
  const floor = high + 0.1;
  // Granite setts in rings, as far as the houses let them.
  carpet(
    site,
    (px, pz) => Math.hypot(px - x, pz - z) < 9.4 && ground(px, pz) < floor + 1.5,
    [x - 9.6, z - 9.6, x + 9.6, z + 9.6],
    (px, pz) => (Math.floor(Math.hypot(px - x, pz - z)) % 2 === 0 ? GRANITE : DARK_GRANITE),
    0.05,
    0.8,
  );
  lathe(b, x, floor, z, [[r + 0.55, low - floor - 0.3], [r + 0.5, 0.02], [r + 0.02, 0.02]], DARK_GRANITE, 32); // prettier-ignore
  lathe(
    b,
    x,
    floor,
    z,
    [
      [r + 0.02, 0.02],
      [r + 0.02, -0.12],
      [0.1, -0.12],
    ],
    IRON,
    32,
  );
  rails(site);
  yield;
  // The sign, the box where the tickets are sold, and a rope to stand along.
  const booth = turned(HERE, yaw, 7.7, -4.6);
  b.at(booth[0], ground(...booth), booth[1], yaw + Math.PI, () => {
    b.box(0, -0.2, 0, 1.7, 1.25, 1.5, MAROON);
    b.box(0, 1.05, 0, 1.6, 1, 1.4, paint(0x8fb4bf));
    for (const [sx, sz] of [[-0.8, -0.7], [0.8, -0.7], [-0.8, 0.7], [0.8, 0.7]] as const)
      b.box(sx, 0, sz, 0.09, 2.1, 0.09, GOLD);
    b.box(0, 2.05, 0, 2.1, 0.16, 1.9, MAROON);
    b.box(0, 2.21, 0, 1.3, 0.34, 1.1, GOLD);
    b.shining(() => {
      b.box(0, 1.8, 0.75, 1.2, 0.18, 0.05, paint(0xffe6ae));
    });
  }); // prettier-ignore
  slab(site, booth, yaw, 1.7, 1.5, 2.4);
  const queue: Spot2[] = [-3.4, -1.2, 1, 3.2].map((out) => turned(HERE, yaw, -6.9, out));
  queue.forEach(([px, pz], i) => {
    const y = ground(px, pz);
    b.tin(px, y, pz, 0.16, 0.05, 0.08, GOLD, { sides: 8 });
    b.tin(px, y, pz, 0.035, 0.035, 0.98, GOLD, { sides: 6 });
    pillar(site, [px, pz], 0.12, 1);
    const next = queue[i + 1];
    if (next === undefined) return;
    const [mx, mz] = [(px + next[0]) / 2, (pz + next[1]) / 2];
    const dip = ground(mx, mz) + 0.68;
    strut(b, [px, y + 0.92, pz], [mx, dip, mz], 0.05, MAROON, 3);
    strut(b, [mx, dip, mz], [next[0], ground(...next) + 0.92, next[1]], 0.05, MAROON, 3);
  });
  for (const [off, out] of [
    [-7.6, -6.2],
    [7.8, 3.6],
  ] as const) {
    const [px, pz] = turned(HERE, yaw, off, out);
    lampPost(b, px, ground(px, pz), pz, 4.6);
    pillar(site, [px, pz], 0.15, 4);
  }
  const seat = turned(HERE, yaw, 4.4, -8.4);
  bench(b, seat[0], ground(...seat), seat[1], yaw);
  slab(site, seat, yaw, 1.9, 0.6, 0.8);
  // The next car waits up the street until this one is out of the way.
  const next = turned(HERE, yaw, 1.75, 24);
  const nextY = ground(...next) + 0.08;
  b.at(next[0], nextY, next[1], yaw + Math.PI, () => {
    cableCar(b);
  });
  slab(site, next, yaw, 2.5, 8.5, 3);

  const table = props(host, 'the turntable at Powell and Market with a cable car on it', [
    { name: 'powell-table', at: [x, floor, z], yaw, build: turningTable },
  ]);
  let turnedS = TURN_S;
  let waitedS = 0;
  let isTurned = false;
  let isNear = false;
  const push = (): void => {
    turnedS = 0;
    waitedS = 0;
    isTurned = !isTurned;
    if (!isNear) return;
    host.mixer.cue('cableCarBell');
    playSound(host.mixer, creak(), 0.3);
  };
  const spot: Spot = { prompt: 'to push the cable car round', run: push };
  /** The car, or only its middle while it goes round and there has to be room to push. */
  const body = (half: number): Blocker => {
    const ring = [[-1.2, -half], [-1.2, half], [1.2, half], [1.2, -half]].map(
      ([off = 0, out = 0]) => turned(HERE, yaw, off, out),
    ); // prettier-ignore
    return outlined([...ring].reverse(), floor + 3);
  };
  const [still, turning] = [body(4.1), body(1)].map((car) => [...solids, car]);
  return livesOn({
    above: {
      get solids() {
        return (turnedS < TURN_S ? turning : still) ?? solids;
      },
      fromY: -Infinity,
    },
    landAt: (px, pz, who) =>
      Math.hypot(px - x, pz - z) < r && Math.abs(who.y - floor) < 2 ? floor + 0.03 : null,
    step(now): void {
      const [mesh] = table.up();
      isNear = Math.hypot(now.x - x, now.z - z) < HEARD_M;
      if (turnedS >= TURN_S) {
        waitedS += now.deltaS;
        if (waitedS > WAITS_S) push();
        return;
      }
      turnedS = Math.min(TURN_S, turnedS + now.deltaS);
      const t = turnedS / TURN_S;
      const gone = t * t * (3 - 2 * t);
      if (mesh !== undefined) mesh.rotation.y = yaw + Math.PI * ((isTurned ? 0 : 1) + gone);
    },
    offer(now) {
      const off = Math.hypot(now.x - x, now.z - z);
      return now.onFoot && turnedS >= TURN_S && off < r + 2 && off > 1 ? spot : null;
    },
    leave: table.down,
  });
}
