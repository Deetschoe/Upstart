/** People on bicycles in the lane that is painted for them, both ways, all day long. */

import { hash2 } from '../airport/hash.js';
import { BIKE_LANE_U } from '../render/bikeway.js';

import { bikeOf } from './beasts.js';
import { buildFigure, somebody } from './folk-shapes.js';
import type { Actor } from './folk.js';
import { ride } from './poses.js';
import { yawOf, type Now, type Stage } from './stage.js';

/** From the middle of the road: between the traffic and the parked cars. */
const LANE_U = BIKE_LANE_U;
const FROM_V = -30;
const TO_V = 1125;
const RIDERS = 15;
const SHOWN = 3;
const SEEN_M = 72;
const LOST_M = 84;
const HEX: readonly number[] = Object.freeze([0xd1432f, 0x2a8f8b, 0xf0c445, 0x37508c, 0xe9e6dc]);

interface Rider {
  readonly n: number;
  readonly side: 1 | -1;
  readonly mps: number;
  v: number;
  /** The share of it that is ridden just now. */
  going: number;
  turned: number;
  rungS: number;
  shown: { readonly stage: Stage; readonly actor: Actor; readonly bike: Actor } | null;
}

export interface Riders {
  step(now: Now): void;
  shine(lamp: number): void;
  readonly actors: readonly Actor[];
  dispose(): void;
}

export function createRiders(stageOf: () => Stage, ring: (u: number, v: number) => void): Riders {
  const riders: Rider[] = Array.from({ length: RIDERS }, (_, n) => ({
    n,
    side: n % 2 === 0 ? 1 : -1,
    mps: 3.9 + hash2(n, 71) * 1.6,
    v: FROM_V + ((n + hash2(n, 72)) / RIDERS) * (TO_V - FROM_V),
    going: 1,
    turned: 0,
    rungS: 0,
    shown: null,
  }));
  let lamp = 1;
  let restS = 0;

  function hide(rider: Rider): void {
    rider.shown?.stage.clear();
    rider.shown = null;
  }

  function show(rider: Rider): void {
    const stage = stageOf();
    const seed = 200 + rider.n;
    const actor = stage.add(
      buildFigure(somebody(seed, { cut: 'beanie', hat: HEX[(rider.n + 2) % HEX.length] ?? 0xe9e6dc }, true)), // prettier-ignore
    );
    const bike = stage.add(bikeOf(HEX[rider.n % HEX.length] ?? 0xd1432f, rider.n % 3 === 0));
    if (actor === null || bike === null) stage.clear();
    else {
      stage.shine(lamp);
      rider.shown = { stage, actor, bike };
    }
  }

  return {
    get actors() {
      return riders.flatMap(({ shown }) => (shown === null ? [] : [shown.actor]));
    },
    step({ deltaS, t, u, v, isAfoot, minutes }): void {
      restS -= deltaS;
      // Fewer of them at night.
      const out = minutes < 6 * 60 ? 2 : minutes > 21 * 60 ? 7 : RIDERS;
      let shown = riders.filter((one) => one.shown !== null).length;
      for (const rider of riders) {
        // They keep right: south on the side of the odd numbers' opposite, west.
        const way = rider.side > 0 ? -1 : 1;
        const ahead = (v - rider.v) * way;
        const isInWay = isAfoot && Math.abs(u - rider.side * LANE_U) < 0.9 && ahead > -0.4 && ahead < 5.5; // prettier-ignore
        const goal = isInWay ? Math.max(0, Math.min(1, (ahead - 1.9) / 3)) : 1;
        rider.going += (goal - rider.going) * Math.min(1, deltaS * (goal < rider.going ? 6 : 1.5));
        rider.v += way * rider.mps * rider.going * deltaS;
        rider.turned += (rider.mps * rider.going * deltaS) / 0.33 / 2.4;
        if (rider.v > TO_V) rider.v = FROM_V;
        if (rider.v < FROM_V) rider.v = TO_V;
        rider.rungS -= deltaS;
        if (isInWay && rider.rungS <= 0 && rider.shown !== null) {
          rider.rungS = 3.5;
          ring(rider.side * LANE_U, rider.v);
        }
        const away = Math.abs(rider.v - v) + Math.max(0, Math.abs(u) - 20);
        if (rider.shown === null) {
          if (away > SEEN_M || rider.n >= out || shown >= SHOWN || restS > 0) continue;
          // One at a time: each is a person and a bicycle to build.
          restS = 0.2;
          shown += 1;
          show(rider);
        } else if (away > LOST_M) hide(rider);
        if (rider.shown === null) continue;
        const { stage, actor, bike } = rider.shown;
        const yaw = yawOf(0, way);
        for (const one of [actor, bike]) {
          stage.put(one, rider.side * LANE_U, rider.v);
          one.yawRad = yaw;
        }
        ride(actor.pose, rider.turned, t + rider.n * 3);
        if (rider.going < 0.12) {
          // A foot on the ground.
          actor.pose.legRight.fore = 0.1;
          actor.pose.legRight.bend = 0;
          actor.pose.legRight.out = 0.28;
        }
      }
    },
    shine(by): void {
      lamp = by;
      for (const { shown } of riders) shown?.stage.shine(by);
    },
    dispose(): void {
      for (const rider of riders) hide(rider);
    },
  };
}
