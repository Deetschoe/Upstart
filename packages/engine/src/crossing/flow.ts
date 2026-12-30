/**
 * The cars on the freeway: eight lanes, four each way, and everybody keeps their distance.
 *
 * A car that comes to the end of its lane is far off by then, and starts again as another at its
 * beginning. In the north it goes on on the skyway instead, once that has cars of its own
 * (`../freeway/us-101.ts`), and others come from there. Only numbers here, `./cars.ts` draws them.
 */

import { BEYOND_M, SEAM_S, theDecks, type Beyond, type Side } from '../freeway/us-101.js';
import { VEHICLES, type VehicleKind } from '../traffic/vehicles.js';
import { chance } from './road.js';
import { LAID, ROAD, STATIONS, STEP_M, headingAt, placeAt } from './plan.js';

export const FLOW_LONG_M = (STATIONS.length - 4) * STEP_M;
const SPACING_M = 46;
/** With the skyway there are as many as that sends and takes. */
const LINKED_M = Object.freeze([58, 112] as const);
/** Along its lane, for a car that has just come off the skyway. */
const SEAM_AT_M = (SEAM_S - 1) * STEP_M;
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
  kind: VehicleKind;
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
  /** Metres it still is beside its lane. */
  aside: number;
  /** On neither side, and not drawn. */
  isAway: boolean;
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
  /** For the cars on the skyway. */
  readonly side: Side;
}

export function createFlow(roadAt: RoadAt, skyway: () => Side | null = theDecks): Flow {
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
        s: 0, u: 0, x: 0, y: 0, z: 0, headingRad: 0, pitchRad: 0, aside: 0, isAway: false,
      })),
    ); // prettier-ignore
  }

  function place(car: FlowCar): void {
    const isNorth = isNorthbound(car.lane);
    const s = (isNorth ? FLOW_LONG_M - car.at : car.at) / STEP_M + 1;
    const u = laneU(car.lane, s) + car.aside;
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
  function gapAhead(
    car: FlowCar,
    inLane: readonly FlowCar[],
    inWay: readonly InWay[],
    past: readonly Beyond[],
  ): number {
    const half = VEHICLES[car.kind].lengthM / 2;
    let gap = Infinity;
    for (const other of inLane) {
      if (other === car || other.isAway || other.at < car.at) continue;
      gap = Math.min(gap, other.at - car.at - half - VEHICLES[other.kind].lengthM / 2);
    }
    if (past.length > 0 && isNorthbound(car.lane)) {
      const left = FLOW_LONG_M - SEAM_AT_M - car.at;
      for (const one of past) {
        if (left > BEYOND_M || Math.abs(one.out - car.u) > IN_LANE_M + one.halfWideM) continue;
        gap = Math.min(gap, Math.max(0, left + one.far - half - one.halfLongM));
      }
    }
    for (const one of inWay) {
      if (Math.abs(one.u - car.u) > IN_LANE_M + one.halfWideM) continue;
      const apart = (one.s - car.s) * STEP_M * (isNorthbound(car.lane) ? -1 : 1);
      // Beside it is not in front of it.
      if (apart > 0) gap = Math.min(gap, Math.max(0, apart - half - one.halfLongM));
    }
    return gap;
  }

  const cars = lanes.flat();
  /** For each lane, how much road there has to be before the next one starts on it. */
  const rooms = lanes.map(() => SPACING_M);
  let isLinked = false;
  let tick = 0;
  const past: Beyond[] = [];

  /** Another car at the far end of a lane, as soon as there is room for one. */
  function comeIn(inLane: readonly FlowCar[], lane: number): void {
    let [room, spare]: [number, FlowCar | null] = [Infinity, null];
    for (const car of inLane) {
      if (car.isAway) spare = car;
      else room = Math.min(room, car.at);
    }
    if (spare === null || room < (rooms[lane] ?? 0)) return;
    tick += 1;
    const [least, most] = LINKED_M;
    rooms[lane] = isLinked ? least + chance(tick, lane + 1) * (most - least) : SPACING_M;
    spare.look = (spare.look * 7 + 13) % 1000;
    Object.assign(spare, { at: 0, aside: 0, mps: paceOf(spare) * 0.9, isAway: false });
    place(spare);
  }

  return {
    cars,
    side: {
      take({ kind, look, mps, spinRad, out }): boolean {
        let lane: number = ROAD.lanes;
        for (let n = lane + 1; n < LANES; n += 1) {
          if (Math.abs(laneU(n, SEAM_S) + out) < Math.abs(laneU(lane, SEAM_S) + out)) lane = n;
        }
        const spare = lanes[lane]?.find(({ isAway }) => isAway);
        if (spare === undefined) return false;
        const aside = -out - laneU(lane, SEAM_S);
        Object.assign(spare, { kind, look, mps, spinRad, aside, at: SEAM_AT_M, isAway: false });
        place(spare);
        return true;
      },
      beyond(): readonly Beyond[] {
        past.length = 0;
        for (const { isAway, lane, at, u, kind, mps } of cars) {
          if (isAway || isNorthbound(lane) || at < SEAM_AT_M || at > SEAM_AT_M + BEYOND_M) continue;
          const { lengthM, widthM } = VEHICLES[kind];
          past.push({ far: at - SEAM_AT_M, out: -u, halfLongM: lengthM / 2, halfWideM: widthM / 2, mps }); // prettier-ignore
        }
        return past;
      },
    },
    step(deltaS, inWay): void {
      if (deltaS <= 0) return;
      const over = skyway();
      if (!isLinked && over !== null) {
        // As many as there will be from now on, and none where the skyway's own drive.
        cars.forEach((car, n) => {
          car.isAway ||= chance(n, 11) > SPACING_M / LINKED_M[0] - 0.2;
          car.isAway ||= !isNorthbound(car.lane) && car.at < SEAM_AT_M;
        });
      }
      isLinked = over !== null;
      const ahead = over?.beyond() ?? [];
      lanes.forEach((inLane, lane) => {
        const isNorth = isNorthbound(lane);
        if (isNorth || over === null) comeIn(inLane, lane);
        for (const car of inLane) {
          if (car.isAway) continue;
          const gap = gapAhead(car, inLane, inWay, ahead);
          // No faster than it could still stop from, and no nearer than a moment behind.
          const free = Math.max(0, gap - GAP_M);
          const want = Math.min(paceOf(car), free / HEADWAY_S, Math.sqrt(2 * EASY_BRAKE * free));
          const change = Math.min(SPEED_UP, Math.max(-BRAKE, (want - car.mps) / Math.max(0.35, deltaS))); // prettier-ignore
          car.accelMps2 = change;
          car.mps = Math.max(0, car.mps + change * deltaS);
          car.at += car.mps * deltaS;
          car.spinRad = (car.spinRad + (car.mps / VEHICLES[car.kind].wheelRadiusM) * deltaS) % (Math.PI * 2); // prettier-ignore
          car.aside *= Math.max(0, 1 - deltaS * 0.8);
          const wasAt = car.at - car.mps * deltaS;
          const seamAt = FLOW_LONG_M - SEAM_AT_M;
          if (isNorth && over !== null && wasAt < seamAt && car.at >= seamAt) {
            car.isAway = over.take({ ...car, out: car.u });
          }
          if (car.at >= FLOW_LONG_M) car.isAway = true;
          if (!car.isAway) place(car);
        }
      });
    },
  };
}
