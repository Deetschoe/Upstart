/**
 * The traffic over the Golden Gate Bridge: hundreds of cars, of which only those round the player
 * are driven for real.
 *
 * Each lane is a {@link Stream} from one end of the highway to the other, and each car on it is a
 * place along that line and a speed. That is enough to keep a distance, to slow for a bend and to
 * be seen from the shore. Within {@link REAL_M} of the player the same car, in the same place and
 * at the same speed, is handed to `driving.ts`, which knows about people, other lanes and the car
 * in front of it. Further off again it is handed back.
 *
 * Numbers in, numbers out: `highway-view.ts` draws them.
 */

import { clamp } from '../core/math.js';
import { FLOWING_STANDOFF_M, type Car, type Drive, type Obstacle } from './driving.js';
import { STREAMS, type HighwayMap } from './highway-map.js';
import { pointAlong, type Lane, type LaneGraph, type PathPoint, type Segment } from './lanes.js';
import type { Watcher } from './spawn.js';
import { VEHICLES, type VehicleKind } from './vehicles.js';

/** So near they are driven for real, and so far they stop being. The same shapes either side. */
const REAL_M = 112;
const SIMPLE_M = 136;
/** Of those at once. In a jam the circle is simply smaller. */
export const MOST_REAL = 58;
/** From this far the bridge is a line on the horizon, and nobody counts the cars on it. */
const AWAKE_M = 3300;
/** Whoever was put down among them has this much room. */
const CLEAR_M = 13;
/** Nobody appears at an end of the highway that can be seen from here. */
const UNSEEN_M = 300;
/** Beyond this they are placed every third frame, taking turns. */
const COARSE_M = 600;

const HEADWAY_S = 1.15;
const BRAKE_MPS2 = 2.4;
/** The speed that bends allow, this often along the way. */
const LIMIT_EVERY_M = 5;
const EASE_MPS2 = 1.4;
/** The last of the road over the bridge, deep in the fog. They are gone before it turns round. */
const FOG_M = 30;

/** How often each looks whether the lane beside it is better, in seconds. */
const LOOK_S = 0.4;
/** Of those looks, how many end in a change for no reason but the exit it has in mind. */
const WHIM = 0.006;
const CHANGE_ROOM_M = 80;
const SLOW_MPS = 5;
const COURTESY_S = 5;
const COURTESY_REST_S = 9;
const POLICE_BEHIND_M = 75;

/** Cars a second in one lane, by the hour of the day. Between the hours it goes evenly. */
// prettier-ignore
const FLOW: readonly (readonly [hour: number, intoTown: number, outOfTown: number])[] = Object.freeze([
  [0, 0.15, 0.17], [2, 0.07, 0.07], [4, 0.08, 0.06], [5.5, 0.24, 0.15], [7, 0.5, 0.36],
  [9, 0.5, 0.4], [10.5, 0.42, 0.41], [15, 0.42, 0.44], [16.5, 0.42, 0.5], [18.5, 0.4, 0.5],
  [20, 0.35, 0.39], [22, 0.28, 0.32], [24, 0.15, 0.17],
]);

export function flowAt(minutes: number, isIntoTown: boolean): number {
  const hour = (((minutes / 60) % 24) + 24) % 24;
  const next = FLOW.findIndex(([at]) => at > hour);
  const to = FLOW[next];
  const from = FLOW[next - 1];
  if (to === undefined || from === undefined) return 0;
  const t = (hour - from[0]) / (to[0] - from[0]);
  const column = isIntoTown ? 1 : 2;
  return from[column] + (to[column] - from[column]) * t;
}

/** What drives there. More lorries and coaches than in the city, and nobody on a bicycle. */
// prettier-ignore
const MIX: readonly (readonly [kind: VehicleKind, share: number])[] = Object.freeze([
  ['sedan', 31], ['hatch', 19], ['waymore', 13], ['pickup', 12], ['van', 11], ['truck', 6],
  ['bus', 3], ['tourbus', 2], ['motorbike', 4],
]);
const MIX_TOTAL = MIX.reduce((sum, [, share]) => sum + share, 0);

export interface FlowCar {
  readonly id: number;
  readonly kind: VehicleKind;
  readonly look: number;
  stream: number;
  /** Where the front axle is, in metres from the beginning of the stream. */
  m: number;
  speedMps: number;
  /** Driven by `driving.ts` for as long as it is near. */
  real: Car | null;
  x: number;
  y: number;
  z: number;
  headingRad: number;
  pitchRad: number;
  /** From the player, when it was last placed. */
  awayM: number;
}

interface Leg {
  readonly path: Segment;
  readonly startM: number;
  /** The streams in the lanes beside this one, and which leg of theirs that is. */
  readonly beside: { readonly stream: number; readonly leg: number }[];
}

interface Stream {
  readonly legs: readonly Leg[];
  readonly lanes: readonly Lane[];
  readonly lengthM: number;
  readonly limits: Float32Array;
  readonly isIntoTown: boolean;
  /** Ends in the fog on the far side, not in the city. */
  readonly endsInFog: boolean;
  /** Front to back. */
  readonly cars: FlowCar[];
  /** On its lanes without being one of them: the police, the player's taxi. */
  readonly guests: { m: number; car: Car }[];
  waitS: number;
}

export interface HighwayFlow {
  /** Every one of them, on every lane, in no order. */
  each(use: (car: FlowCar) => void): void;
  readonly count: number;
  /** How many of them the drive has at the moment. */
  readonly realCount: number;
  isOurs(car: Car): boolean;
  /**
   * @param minutes Of the day in the city.
   * @param police Driven by `wanted/`, on the same lanes. The others let them through.
   * @param isSpokenFor A car somebody else looks after, which only has to be kept clear of.
   */
  step(
    deltaS: number,
    watcher: Watcher,
    minutes: number,
    obstacles: readonly Obstacle[],
    police: readonly Car[],
    isSpokenFor: (car: Car) => boolean,
  ): void;
  /** Takes them all back from the drive. For when the player is suddenly somewhere else. */
  recall(): void;
}

/** Null where the city has no such highway. */
export function createHighwayFlow(
  graph: LaneGraph,
  { pieces }: HighwayMap,
  drive: Drive,
  random: () => number = Math.random,
): HighwayFlow | null {
  const streams = buildStreams(graph, pieces);
  if (streams === null) return null;

  /** Which stream and leg a lane or turn belongs to. */
  const placeOf = new Map<Segment, { stream: number; leg: number }>();
  streams.forEach((stream, index) => {
    stream.legs.forEach(({ path }, leg) => placeOf.set(path, { stream: index, leg }));
  });
  const milestones = streams.flatMap(({ legs }) =>
    legs.flatMap(({ path }) => {
      const points: PathPoint[] = [];
      for (let s = 0; s < path.lengthM; s += 200) {
        const point = { x: 0, y: 0, z: 0 };
        pointAlong(path, s, point);
        points.push(point);
      }
      return points;
    }),
  );

  const ours = new Map<Car, FlowCar>();
  /** Who holds back for somebody beside them that cannot get out. */
  const courtesies = new WeakMap<Car, { readonly waiting: FlowCar; readonly untilS: number }>();
  const present = new Set<Car>();
  const near: FlowCar[] = [];
  const front: PathPoint = { x: 0, y: 0, z: 0 };
  const rear: PathPoint = { x: 0, y: 0, z: 0 };
  let isAwake = false;
  let checkIn = 0;
  let minutesNow: number | null = null;
  let made = 0;
  let frame = 0;
  let clockS = 0;

  const bumperOf = (car: FlowCar): number => car.m + VEHICLES[car.kind].noseM;
  const tailOf = (car: FlowCar): number => bumperOf(car) - VEHICLES[car.kind].lengthM;

  function legAt(stream: Stream, m: number): Leg | null {
    let found: Leg | null = null;
    for (const leg of stream.legs) {
      if (leg.startM > m && found !== null) break;
      found = leg;
    }
    return found;
  }

  function pointOn(stream: Stream, m: number, out: PathPoint): void {
    const leg = legAt(stream, Math.max(0, m));
    if (leg !== null) pointAlong(leg.path, m - leg.startM, out);
  }

  /** The same sums as `pose` in `driving.ts`, or it would jump when it is handed over. */
  function place(car: FlowCar, watcher: Watcher): void {
    const { real } = car;
    if (real !== null) {
      car.x = real.x;
      car.y = real.y;
      car.z = real.z;
      car.headingRad = real.headingRad;
      car.pitchRad = real.pitchRad;
    } else {
      const stream = streams?.[car.stream];
      if (stream === undefined) return;
      const spec = VEHICLES[car.kind];
      pointOn(stream, car.m, front);
      pointOn(stream, car.m - Math.max(2.4, spec.wheelBaseM), rear);
      const dx = front.x - rear.x;
      const dz = front.z - rear.z;
      const run = Math.hypot(dx, dz) || 1;
      const middle = spec.noseM - spec.lengthM / 2;
      const rise = (front.y - rear.y) / run;
      car.x = front.x + (dx / run) * middle;
      car.y = front.y + rise * middle;
      car.z = front.z + (dz / run) * middle;
      car.headingRad = Math.atan2(dx, dz);
      car.pitchRad = -Math.atan(rise);
    }
    car.awayM = Math.hypot(car.x - watcher.x, car.z - watcher.z);
  }

  function limitAt(stream: Stream, car: FlowCar): number {
    const spec = VEHICLES[car.kind];
    const at = Math.floor(car.m / LIMIT_EVERY_M);
    const limit = stream.limits[clamp(at, 0, stream.limits.length - 1)] ?? 0;
    // Both halves of this are `driving.ts`: the pace of its kind, and long ones slow for bends.
    const leg = legAt(stream, car.m);
    const lane = leg === null ? null : leg.path.kind === 'lane' ? leg.path : leg.path.to;
    return Math.min((lane?.speedMps ?? 0) * spec.pace, limit * (spec.lengthM > 6 ? 0.75 : 1));
  }

  function follow(car: FlowCar, gapM: number, leadMps: number): number {
    const v = car.speedMps;
    const a = VEHICLES[car.kind].accelMps2;
    const wish =
      FLOWING_STANDOFF_M +
      Math.max(0, v * HEADWAY_S + (v * (v - leadMps)) / (2 * Math.sqrt(a * BRAKE_MPS2)));
    return -a * (wish / Math.max(0.05, gapM)) ** 2;
  }

  function make(stream: number, m: number, speedMps: number): FlowCar {
    let draw = random() * MIX_TOTAL;
    const kind = MIX.find(([, share]) => (draw -= share) < 0)?.[0] ?? 'sedan';
    made += 1;
    return {
      id: made,
      kind,
      look: Math.floor(random() * 997),
      stream,
      m,
      speedMps,
      real: null,
      x: 0,
      y: 0,
      z: 0,
      headingRad: 0,
      pitchRad: 0,
      awayM: Infinity,
    };
  }

  /** Puts it where it belongs in the row. */
  function insert(stream: Stream, car: FlowCar): void {
    let at = stream.cars.findIndex((other) => other.m < car.m);
    if (at < 0) at = stream.cars.length;
    stream.cars.splice(at, 0, car);
  }

  function takeOut(car: FlowCar): void {
    const cars = streams?.[car.stream]?.cars;
    const at = cars?.indexOf(car) ?? -1;
    if (at >= 0) cars?.splice(at, 1);
    if (car.real !== null) letGo(car.real);
    car.real = null;
  }

  function letGo(car: Car): void {
    ours.delete(car);
    car.isFlowing = false;
    car.leadM = Infinity;
  }

  function fill(index: number, minutes: number, watcher: Watcher): void {
    const stream = streams?.[index];
    if (stream === undefined) return;
    const driven = stream.cars.filter((car) => car.real !== null);
    stream.cars.length = 0;
    stream.cars.push(...driven);
    const perS = flowAt(minutes, stream.isIntoTown);
    let m = stream.lengthM - FOG_M - random() * 30;
    while (m > 15) {
      const car = make(index, m, 0);
      car.speedMps = limitAt(stream, car) * 0.92;
      if (!stream.cars.some((other) => Math.abs(other.m - m) < 16)) {
        insert(stream, car);
        place(car, watcher);
      }
      m -= Math.max(car.speedMps * 1.35 + 11, car.speedMps * spacing(perS));
    }
    stream.waitS = random() / perS;
  }

  /** Seconds to the next one: never two at once, now and then a hole. */
  const spacing = (perS: number): number => (0.35 - 0.65 * Math.log(1 - random() * 0.97)) / perS;

  function arrive(index: number, deltaS: number, minutes: number, watcher: Watcher): void {
    const stream = streams?.[index];
    if (stream === undefined) return;
    stream.waitS -= deltaS;
    if (stream.waitS > 0) return;
    const car = make(index, 12, 0);
    car.speedMps = limitAt(stream, car) * 0.9;
    const last = stream.cars.at(-1);
    if (last !== undefined) {
      const gapM = tailOf(last) - bumperOf(car);
      if (gapM < FLOWING_STANDOFF_M + last.speedMps * 0.7) return;
      if (gapM < 60) car.speedMps = Math.min(car.speedMps, last.speedMps);
    }
    if (stream.guests.some(({ m }) => m < 40)) return;
    place(car, watcher);
    // Into town they come out of the fog, and out of town from round a corner of the Marina.
    const isWatched = car.awayM < UNSEEN_M && watcher.sees(car.x, car.y + 1, car.z, 6);
    if (isWatched && !stream.isIntoTown) return;
    stream.cars.push(car);
    stream.waitS = spacing(flowAt(minutes, stream.isIntoTown));
  }

  /** Reads back where the driven ones have got to, and takes in whoever turned onto the highway. */
  function sync(police: readonly Car[], isSpokenFor: (car: Car) => boolean): void {
    if (streams === null) return;
    for (const stream of streams) stream.guests.length = 0;
    present.clear();
    for (const real of drive.cars) {
      present.add(real);
      const car = ours.get(real);
      const at = placeOf.get(real.path);
      const isOff = real.isTaken || at === undefined;
      if (car !== undefined && isOff) {
        takeOut(car);
        continue;
      }
      if (at === undefined || real.isTaken) continue;
      const stream = streams[at.stream];
      const leg = stream?.legs[at.leg];
      if (stream === undefined || leg === undefined) continue;
      const m = leg.startM + real.s;
      if (car !== undefined) {
        if (car.stream !== at.stream) {
          takeOut(car);
          car.stream = at.stream;
          car.m = m;
          own(car, real);
          insert(stream, car);
        }
        car.m = m;
        car.speedMps = real.speedMps;
        continue;
      }
      const isGuest =
        isSpokenFor(real) ||
        real.kind === 'police' ||
        real.kind === 'cyclist' ||
        real.loose !== null ||
        real.ram !== null;
      if (isGuest) {
        stream.guests.push({ m, car: real });
        continue;
      }
      const joined = { ...make(at.stream, m, real.speedMps), kind: real.kind, look: real.look };
      own(joined, real);
      insert(stream, joined);
      drive.send(real, wayOn(stream, at.leg));
    }
    for (const [real, car] of ours) if (!present.has(real)) takeOut(car);
    for (const car of police) {
      const at = placeOf.get(car.path);
      const stream = at === undefined ? undefined : streams[at.stream];
      const leg = at === undefined ? undefined : stream?.legs[at.leg];
      if (leg !== undefined) stream?.guests.push({ m: leg.startM + car.s, car });
    }
  }

  function own(car: FlowCar, real: Car): void {
    car.real = real;
    real.isFlowing = true;
    ours.set(real, car);
  }

  const wayOn = (stream: Stream, leg: number): readonly Lane[] => {
    const lanes: Lane[] = [];
    for (let i = leg + 1; i < stream.legs.length; i += 1) {
      const path = stream.legs[i]?.path;
      if (path?.kind === 'lane') lanes.push(path);
    }
    return lanes;
  };

  function drivePast(stream: Stream, deltaS: number): void {
    const { cars, guests } = stream;
    for (let i = 1; i < cars.length; i += 1) {
      const car = cars[i];
      const ahead = cars[i - 1];
      if (car === undefined || ahead === undefined || ahead.m >= car.m) continue;
      cars[i] = ahead;
      cars[i - 1] = car;
    }
    let ahead: FlowCar | null = null;
    for (const car of cars) {
      let gapM = ahead === null ? Infinity : tailOf(ahead) - bumperOf(car);
      let leadMps = ahead?.speedMps ?? 0;
      const { real } = car;
      if (real !== null) {
        // It sees for itself what is driven in its way. Not a simple one, nor one only now
        // coming over into its lane.
        const isUnseen = ahead !== null && ahead.real?.isChangingLane !== false;
        real.leadM = isUnseen ? Math.max(0.05, gapM) : Infinity;
        real.leadMps = leadMps;
        const letsIn = courtesies.get(real);
        if (letsIn !== undefined && clockS < letsIn.untilS) {
          const { waiting } = letsIn;
          const toItM = tailOf(waiting) - bumperOf(car);
          if (waiting.stream !== car.stream && toItM > 0.5 && toItM < real.leadM) {
            real.leadM = toItM;
            real.leadMps = waiting.speedMps;
          }
        }
        ahead = car;
        continue;
      }
      for (const guest of guests) {
        const { spec } = guest.car;
        const toGuestM = guest.m + spec.noseM - spec.lengthM - bumperOf(car);
        if (toGuestM < -spec.lengthM || toGuestM >= gapM) continue;
        gapM = toGuestM;
        leadMps = guest.car.speedMps;
      }
      const spec = VEHICLES[car.kind];
      const limit = Math.max(0.5, limitAt(stream, car));
      let accel = spec.accelMps2 * (1 - (car.speedMps / limit) ** 4);
      if (gapM < Infinity) accel += follow(car, gapM, leadMps);
      accel = clamp(accel, -8, spec.accelMps2);
      car.speedMps = Math.max(0, car.speedMps + accel * deltaS);
      car.m += Math.min(car.speedMps * deltaS, Math.max(0, gapM - 0.3));
      ahead = car;
    }
  }

  function endOf(stream: Stream): void {
    const end = stream.lengthM - (stream.endsInFog ? FOG_M : 1);
    for (let i = 0; i < stream.cars.length; i += 1) {
      const car = stream.cars[i];
      if (car === undefined || car.m < end) return;
      const { real } = car;
      takeOut(car);
      i -= 1;
      // In the city it goes on as one of the city's. In the fog there is nowhere to go on to.
      if (real !== null && stream.endsInFog) drive.remove(real);
    }
  }

  function handBack(car: FlowCar): void {
    const { real } = car;
    const stream = streams?.[car.stream];
    if (real === null || stream === undefined) return;
    letGo(real);
    drive.remove(real);
    car.real = null;
  }

  const isSteady = (real: Car): boolean =>
    real.loose === null &&
    real.ram === null &&
    !real.isChangingLane &&
    Math.abs(real.side) < 0.3 &&
    Math.hypot(real.offX, real.offZ) < 0.3;

  function handOver(hasJumped: boolean): void {
    near.length = 0;
    for (const stream of streams ?? []) {
      for (const car of [...stream.cars]) {
        const { real, awayM } = car;
        if (real === null) {
          if (awayM < REAL_M) near.push(car);
        } else if (awayM > SIMPLE_M && isSteady(real)) handBack(car);
        else if (awayM > SIMPLE_M * 1.7) {
          takeOut(car);
          drive.remove(real);
        }
      }
    }
    near.sort((a, b) => a.awayM - b.awayM);
    for (const car of near) {
      if (hasJumped && car.awayM < CLEAR_M) {
        takeOut(car);
        continue;
      }
      if (ours.size >= MOST_REAL) return;
      const stream = streams?.[car.stream];
      const leg = stream === undefined ? null : legAt(stream, car.m);
      if (stream === undefined || leg?.path.kind !== 'lane') continue;
      const s = car.m - leg.startM;
      if (s < VEHICLES[car.kind].wheelBaseM + 1) continue;
      if (
        drive.cars.some(
          (other) => !ours.has(other) && Math.hypot(other.x - car.x, other.z - car.z) < 6,
        )
      )
        continue;
      const real = drive.add(car.kind, leg.path, s, car.look, car.speedMps);
      own(car, real);
      drive.send(real, wayOn(stream, stream.legs.indexOf(leg)));
    }
  }

  function changeLanes(deltaS: number, obstacles: readonly Obstacle[]): void {
    const looksBefore = Math.floor(clockS / LOOK_S);
    for (const [real, car] of ours) {
      // They take turns: each one's look falls somewhere else in the interval.
      const turn = (car.id % 16) / 16;
      const isDue =
        Math.floor(clockS / LOOK_S + turn) !== Math.floor((clockS - deltaS) / LOOK_S + turn);
      if (!isDue || car.awayM > REAL_M - 15 || !isSteady(real)) continue;
      if (real.path.kind !== 'lane' || real.isTaken || real.isAngry) continue;
      const at = placeOf.get(real.path);
      const stream = streams?.[car.stream];
      const leg = at === undefined ? undefined : stream?.legs[at.leg];
      if (stream === undefined || leg === undefined || leg.beside.length === 0) continue;
      if (real.path.lengthM - real.s < CHANGE_ROOM_M) continue;
      const wish = limitAt(stream, car);
      const isHeldUp = real.aheadM < 12 + real.speedMps * 2.2 && real.aheadMps < wish * 0.75;
      const isChased = stream.guests.some(
        (guest) =>
          guest.car.kind === 'police' && guest.m < car.m && car.m - guest.m < POLICE_BEHIND_M,
      );
      if (!isHeldUp && !isChased && random() > WHIM) continue;
      const start = (looksBefore + car.id) % leg.beside.length;
      for (let i = 0; i < leg.beside.length; i += 1) {
        const beside = leg.beside[(start + i) % leg.beside.length];
        if (beside !== undefined && change(car, real, beside, isHeldUp, obstacles)) break;
      }
    }
  }

  function change(
    car: FlowCar,
    real: Car,
    beside: { readonly stream: number; readonly leg: number },
    isHeldUp: boolean,
    obstacles: readonly Obstacle[],
  ): boolean {
    const stream = streams?.[beside.stream];
    const leg = stream?.legs[beside.leg];
    if (stream === undefined || leg?.path.kind !== 'lane') return false;
    const s = besideOn(real.path, real.s, leg.path, front, rear);
    if (s < real.spec.lengthM || leg.path.lengthM - s < CHANGE_ROOM_M * 0.8) return false;
    const m = leg.startM + s;
    const nose = m + real.spec.noseM;
    const tail = nose - real.spec.lengthM;
    let aheadM = Infinity;
    let aheadMps = Infinity;
    let behind: FlowCar | null = null;
    let behindM = Infinity;
    for (const other of stream.cars) {
      const gapAheadM = tailOf(other) - nose;
      if (gapAheadM > -1) {
        if (gapAheadM < aheadM) [aheadM, aheadMps] = [gapAheadM, other.speedMps];
        continue;
      }
      behind = other;
      behindM = tail - bumperOf(other);
      break;
    }
    const closing = Math.max(0, real.speedMps - aheadMps);
    if (aheadM < 4 + real.speedMps * 0.3 + closing * 2) return false;
    // Behind something that stands it will have to slow down before it is out from behind it.
    const outMps = isHeldUp
      ? Math.min(real.speedMps, Math.max(real.aheadMps, real.aheadM / 3))
      : real.speedMps;
    if (behind !== null && behindM < roomFor(behind.speedMps, outMps)) {
      if (isHeldUp && real.speedMps < SLOW_MPS) askFor(behind, car, behindM);
      return false;
    }
    if (isHeldUp && aheadM < real.aheadM + 6 && aheadMps < real.aheadMps + 1.5) return false;
    if (stream.guests.some((guest) => Math.abs(guest.m - m) < 14 + guest.car.speedMps * 1.5))
      return false;
    if (!isClear(real, leg.path, s, obstacles)) return false;

    takeOut(car);
    car.stream = beside.stream;
    car.m = m;
    drive.changeLane(real, leg.path, s);
    own(car, real);
    insert(stream, car);
    drive.send(real, wayOn(stream, beside.leg));
    return true;
  }

  /** What somebody coming up behind at `mps` needs to brake for one that does `toMps`. */
  const roomFor = (mps: number, toMps: number): number =>
    3 + mps * 0.6 + Math.max(0, mps * mps - toMps * toMps) / 8;

  /** One lets one in, and then nobody for a while, or its own lane would come to a stop. */
  function askFor(behind: FlowCar, waiting: FlowCar, gapM: number): void {
    if (behind.real === null || gapM < 2 + behind.speedMps ** 2 / 6) return;
    const last = courtesies.get(behind.real);
    if (last !== undefined && clockS < last.untilS + COURTESY_REST_S) return;
    courtesies.set(behind.real, { waiting, untilS: clockS + COURTESY_S });
  }

  /** Nothing in that lane beside it or close behind that is not one of them: the player, mostly. */
  function isClear(real: Car, lane: Lane, s: number, obstacles: readonly Obstacle[]): boolean {
    pointAlong(lane, s, front);
    pointAlong(lane, s + 2, rear);
    const fx = (rear.x - front.x) / 2;
    const fz = (rear.z - front.z) / 2;
    const isIn = (x: number, z: number, vx: number, vz: number, sizeM: number): boolean => {
      const dx = x - front.x;
      const dz = z - front.z;
      if (Math.abs(dz * fx - dx * fz) > 1.5 + sizeM) return false;
      const along = dx * fx + dz * fz;
      const speed = vx * fx + vz * fz;
      const behindM = real.spec.lengthM + sizeM + 3 + Math.max(0, speed - real.speedMps) * 2.4;
      const aheadM = sizeM + 6 + real.speedMps * 0.4 + Math.max(0, real.speedMps - speed) * 2;
      return along > -behindM && along < aheadM;
    };
    for (const { x, z, vx, vz, radiusM } of obstacles)
      if (isIn(x, z, vx, vz, radiusM)) return false;
    for (const other of drive.cars) {
      if (ours.has(other)) continue;
      const vx = Math.sin(other.headingRad) * other.speedMps;
      const vz = Math.cos(other.headingRad) * other.speedMps;
      if (isIn(other.x, other.z, vx, vz, other.spec.lengthM / 2)) return false;
    }
    return true;
  }

  function recall(): void {
    for (const car of [...ours.values()]) {
      if (car.real !== null && isSteady(car.real)) handBack(car);
      else takeOut(car);
    }
  }

  function sleep(): void {
    for (const stream of streams ?? []) {
      for (const car of [...stream.cars]) if (car.real !== null) letGo(car.real);
      stream.cars.length = 0;
      stream.guests.length = 0;
    }
  }

  return {
    each(use): void {
      for (const stream of streams) for (const car of stream.cars) use(car);
    },
    get count(): number {
      return streams.reduce((sum, stream) => sum + stream.cars.length, 0);
    },
    get realCount(): number {
      return ours.size;
    },
    isOurs: (car) => ours.has(car),
    recall,

    step(deltaS, watcher, minutes, obstacles, police, isSpokenFor): void {
      frame += 1;
      clockS += deltaS;
      checkIn -= 1;
      let isFresh = false;
      if (checkIn <= 0) {
        checkIn = 20;
        const shouldWake = milestones.some(
          ({ x, z }) => Math.hypot(x - watcher.x, z - watcher.z) < AWAKE_M,
        );
        if (isAwake && !shouldWake) sleep();
        isFresh = shouldWake && !isAwake;
        isAwake = shouldWake;
      }
      if (!isAwake) return;
      const sinceMinutes = minutesNow === null ? 0 : Math.abs(minutes - minutesNow);
      if (Math.min(sinceMinutes, 1440 - sinceMinutes) > 30) isFresh = true;
      minutesNow = minutes;

      sync(police, isSpokenFor);
      if (isFresh) streams.forEach((_, index) => fill(index, minutes, watcher));
      let nearest = Infinity;
      streams.forEach((stream, index) => {
        drivePast(stream, deltaS);
        endOf(stream);
        arrive(index, deltaS, minutes, watcher);
        for (const car of stream.cars) {
          if (car.awayM > COARSE_M && (car.id + frame) % 3 !== 0 && !isFresh) continue;
          place(car, watcher);
          if (car.real === null) nearest = Math.min(nearest, car.awayM);
        }
      });
      // One not driven yet and already this near: the player has been put down in the middle of it.
      handOver(nearest < REAL_M / 2);
      changeLanes(deltaS, obstacles);
    },
  };
}

function buildStreams(graph: LaneGraph, pieces: HighwayMap['pieces']): readonly Stream[] | null {
  if (pieces.size === 0) return null;
  const streams: (Omit<Stream, 'legs'> & { legs: Leg[] })[] = [];
  for (const course of STREAMS) {
    const legs: Leg[] = [];
    const lanes: Lane[] = [];
    let m = 0;
    for (const [name, index] of course) {
      const street = pieces.get(name);
      const lane = graph.lanes.find((one) => one.street === street && one.index === index);
      if (lane === undefined) return null;
      const before = lanes.at(-1);
      if (before !== undefined) {
        const turn = graph.turnsFrom(before).find(({ to }) => to === lane);
        if (turn === undefined) return null;
        legs.push({ path: turn, startM: m, beside: [] });
        m += turn.lengthM - (turn.joinM ?? 0);
      }
      legs.push({ path: lane, startM: m, beside: [] });
      lanes.push(lane);
      m += lane.lengthM;
    }
    const last = course.at(-1)?.[0];
    streams.push({
      legs,
      lanes,
      lengthM: m,
      limits: limitsOf(legs, m),
      isIntoTown: course[0]?.[0] === 'bridgeSouth',
      endsInFog: last === 'bridgeNorth',
      cars: [],
      guests: [],
      waitS: 0,
    });
  }
  for (const { legs } of streams) {
    for (const { path, beside } of legs) {
      if (path.kind !== 'lane') continue;
      streams.forEach((other, stream) => {
        const leg = other.legs.findIndex(
          (one) =>
            one.path.kind === 'lane' &&
            one.path.street === path.street &&
            Math.abs(one.path.index - path.index) === 1,
        );
        if (leg >= 0) beside.push({ stream, leg });
      });
    }
  }
  return streams;
}

/** What the bends allow all along the way, with the braking for each of them in it already. */
function limitsOf(legs: readonly Leg[], lengthM: number): Float32Array {
  const limits = new Float32Array(Math.ceil(lengthM / LIMIT_EVERY_M) + 1).fill(Infinity);
  for (const { path, startM } of legs) {
    path.at.forEach((at, i) => {
      const cell = clamp(Math.floor((startM + at) / LIMIT_EVERY_M), 0, limits.length - 1);
      limits[cell] = Math.min(limits[cell] ?? Infinity, path.limits[i] ?? Infinity);
    });
  }
  for (let i = limits.length - 2; i >= 0; i -= 1) {
    const next = limits[i + 1] ?? Infinity;
    limits[i] = Math.min(
      limits[i] ?? Infinity,
      Math.sqrt(next * next + 2 * EASE_MPS2 * LIMIT_EVERY_M),
    );
  }
  return limits;
}

/** How far along `to` one is that is level with `s` on `from`. */
function besideOn(from: Segment, s: number, to: Lane, at: PathPoint, there: PathPoint): number {
  pointAlong(from, s, at);
  const { x, z } = at;
  let guess = (s / from.lengthM) * to.lengthM;
  for (let i = 0; i < 4; i += 1) {
    pointAlong(to, guess, at);
    pointAlong(to, guess + 1, there);
    guess += (x - at.x) * (there.x - at.x) + (z - at.z) * (there.z - at.z);
    guess = clamp(guess, 0, to.lengthM - 1);
  }
  return guess;
}
