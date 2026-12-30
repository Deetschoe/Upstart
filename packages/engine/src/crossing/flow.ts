/**
 * The cars on the freeway: eight lanes, four each way, and everybody keeps their distance.
 *
 * Every lane is a ring. A car that comes to its end is far off by then, and starts again as another
 * at its beginning, so that there are always as many. Only numbers here, `./cars.ts` draws them.
 */

import { VEHICLES, type VehicleKind } from '../traffic/vehicles.js';
import { chance } from './road.js';
import { LAID, ROAD, STATIONS, STEP_M, headingAt, placeAt } from './plan.js';

export const FLOW_LONG_M = (STATIONS.length - 4) * STEP_M;
const SPACING_M = 46;
/** Of the lane by the barrier, and how much slower each one further out is. */
const FAST_MPS = 27;
const SLOWER_MPS = 1.7;
const GAP_M = 4;
const HEADWAY_S = 1.3;
const SPEED_UP = 2;
const BRAKE = 8;
/** What they reckon with when they see something ahead. */
const EASY_BRAKE = 5;
/** Whoever stands less than this from the middle of a lane is in it. */
const IN_LANE_M = 1.7;
/** Outside of the stretch that is laid the city's road is narrower. */
const NARROW = Object.freeze({ from: 2.5, lane: 2.9, overM: 60 });

export interface FlowCar {
  readonly lane: number;
  readonly kind: VehicleKind;
  look: number;
  /** Metres it has come since the beginning of its lane. */
  at: number;
  mps: number;
  accelMps2: number;
  spinRad: number;
  /** Where that is, on the road and in the world. */
  s: number;
  u: number;
  x: number;
  y: number;
  z: number;
  headingRad: number;
  pitchRad: number;
}

/** Something in the way: cross sections down the road, metres east of its middle. */
export interface InWay {
  readonly s: number;
  readonly u: number;
  readonly halfLongM: number;
  readonly halfWideM: number;
}

/** The first four go north on the east side, from the barrier out, the others south. */
export const LANES = ROAD.lanes * 2;
export const isNorthbound = (lane: number): boolean => lane < ROAD.lanes;

/** How far the middle of a lane is from the middle of the road. */
export function laneU(lane: number, s: number): number {
  const n = lane % ROAD.lanes;
  const wide = ROAD.laneFrom + ROAD.laneM * (n + 0.5);
  const narrow = NARROW.from + NARROW.lane * (n + 0.5);
  const past = Math.max(LAID.from - s, s - LAID.to, 0) * STEP_M;
  const t = Math.min(1, past / NARROW.overM);
  return (wide + (narrow - wide) * t * t * (3 - 2 * t)) * (isNorthbound(lane) ? 1 : -1);
}

const KINDS: readonly (readonly [VehicleKind, number])[] = Object.freeze([
  ['sedan', 40], ['hatch', 22], ['pickup', 12], ['van', 12], ['waymore', 5], ['truck', 9],
] as const); // prettier-ignore

function kindOf(roll: number, lane: number): VehicleKind {
  // Lorries keep to the right.
  const kinds = KINDS.filter(([kind]) => kind !== 'truck' || lane % ROAD.lanes > 1);
  let left = roll * kinds.reduce((sum, [, share]) => sum + share, 0);
  for (const [kind, share] of kinds) {
    left -= share;
    if (left < 0) return kind;
  }
  return 'sedan';
}

const paceOf = ({ lane, look, kind }: FlowCar): number =>
  (FAST_MPS - SLOWER_MPS * (lane % ROAD.lanes)) *
  (0.94 + chance(look, 4) * 0.12) *
  (kind === 'truck' ? 0.92 : 1);

/** The height of the road at a place on it. */
export type RoadAt = (s: number, u: number) => number;

export interface Flow {
  readonly cars: readonly FlowCar[];
  step(deltaS: number, inWay: readonly InWay[]): void;
}

export function createFlow(roadAt: RoadAt): Flow {
  const lanes: FlowCar[][] = [];
  for (let lane = 0; lane < LANES; lane += 1) {
    const count = Math.floor(FLOW_LONG_M / (SPACING_M + (lane % ROAD.lanes) * 3));
    const every = FLOW_LONG_M / count;
    lanes.push(
      Array.from({ length: count }, (_, n) => ({
        lane,
        kind: kindOf(chance(lane + 1, n + 1), lane),
        look: Math.floor(chance(lane + 3, n + 5) * 1000),
        // Loose bunches with room between them, as it really is.
        at: (n + (chance(lane + 7, n) - 0.5) * 0.7) * every + every / 2,
        mps: 22,
        accelMps2: 0,
        spinRad: 0,
        s: 0, u: 0, x: 0, y: 0, z: 0, headingRad: 0, pitchRad: 0,
      })),
    ); // prettier-ignore
  }

  function place(car: FlowCar): void {
    const isNorth = isNorthbound(car.lane);
    const s = (isNorth ? FLOW_LONG_M - car.at : car.at) / STEP_M + 1;
    const u = laneU(car.lane, s);
    [car.x, car.z] = placeAt(s, u);
    car.s = s;
    car.u = u;
    car.headingRad = headingAt(s) + (isNorth ? Math.PI : 0);
    const reach = 1.4 / STEP_M;
    const [north, south] = [roadAt(s - reach, u), roadAt(s + reach, u)];
    car.y = (north + south) / 2;
    const up = Math.atan2(isNorth ? north - south : south - north, 2.8);
    // Nose down is positive.
    car.pitchRad = -up;
  }
  for (const cars of lanes) cars.forEach(place);

  /** The air in front of a car, up to whatever is in its lane. */
  function gapAhead(car: FlowCar, next: FlowCar | undefined, inWay: readonly InWay[]): number {
    const half = VEHICLES[car.kind].lengthM / 2;
    let gap = Infinity;
    if (next !== undefined && next !== car) {
      const apart = (next.at - car.at + FLOW_LONG_M) % FLOW_LONG_M;
      gap = apart - half - VEHICLES[next.kind].lengthM / 2;
    }
    for (const one of inWay) {
      if (Math.abs(one.u - car.u) > IN_LANE_M + one.halfWideM) continue;
      const apart = (one.s - car.s) * STEP_M * (isNorthbound(car.lane) ? -1 : 1);
      // Beside it is not in front of it.
      if (apart > 0) gap = Math.min(gap, Math.max(0, apart - half - one.halfLongM));
    }
    return gap;
  }

  return {
    cars: lanes.flat(),
    step(deltaS, inWay): void {
      if (deltaS <= 0) return;
      for (const cars of lanes) {
        cars.forEach((car, n) => {
          const gap = gapAhead(car, cars[(n + 1) % cars.length], inWay);
          // No faster than it could still stop from, and no nearer than a moment behind.
          const free = Math.max(0, gap - GAP_M);
          const want = Math.min(paceOf(car), free / HEADWAY_S, Math.sqrt(2 * EASY_BRAKE * free));
          const change = Math.min(SPEED_UP, Math.max(-BRAKE, (want - car.mps) / Math.max(0.35, deltaS))); // prettier-ignore
          car.accelMps2 = change;
          car.mps = Math.max(0, car.mps + change * deltaS);
          car.at += car.mps * deltaS;
          car.spinRad = (car.spinRad + (car.mps / VEHICLES[car.kind].wheelRadiusM) * deltaS) % (Math.PI * 2); // prettier-ignore
          if (car.at >= FLOW_LONG_M) {
            car.at -= FLOW_LONG_M;
            car.look = (car.look * 7 + 13) % 1000;
          }
          place(car);
        });
      }
    },
  };
}
