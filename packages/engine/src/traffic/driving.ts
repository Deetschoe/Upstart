/**
 * How the cars drive. No drawing, no player, no jokes: positions in, positions out.
 *
 * Each car follows a line and decides one number a frame, how hard to speed up or slow down. The
 * number is the lowest of several opinions: the open road, the bend ahead, the stop line, and
 * whatever is standing in the strip of road it is about to use. The last one does not care what
 * that is. A person, a parked car and the back of a bus are all circles in the way.
 *
 * The body then hangs between two points on the line, one for each axle, which is all it takes
 * for the tail to cut the corner and the nose to rise on a hill.
 */

import { clamp } from '../core/math.js';

import {
  lightAt,
  pieceAt,
  pointAlong,
  turnRound,
  type Lane,
  type LaneGraph,
  type PathPoint,
  type Segment,
  type Turn,
} from './lanes.js';
import {
  backM,
  canRam,
  CHARGE_MPS,
  isCalmOne,
  MOST_DEFEATS,
  MOST_HITS,
  MOST_RAM_S,
  MOST_STUCKS,
  patienceOf,
  PERSON_M,
  quirk,
  restS,
  shoveM,
  shoveMps,
  STANDING_MPS,
  standOffM,
  turnPerM,
  type Blocking,
  type Ram,
} from './anger.js';
import { gapBetween, gapToPoint, type Touch } from './contact.js';
import { isLarge, VEHICLES, type VehicleKind, type VehicleSpec } from './vehicles.js';

/** Something in the world that cars must not touch, and did not put there. */
export interface Obstacle {
  x: number;
  z: number;
  radiusM: number;
  vx: number;
  vz: number;
  kind: 'player' | 'person' | 'ride' | 'parked';
  /** The vehicle this is a piece of, where it is one that can be pushed out of the road. */
  blocking?: Blocking | null;
}

export type BlockedBy = Obstacle['kind'] | 'car' | 'junction' | null;

export interface Car {
  readonly id: number;
  readonly kind: VehicleKind;
  readonly spec: VehicleSpec;
  /** Which paint, which joke on the side. */
  readonly look: number;
  path: Segment;
  /** Where the front axle is on `path`. */
  s: number;
  /** What it drove along before this, latest first, so the rear axle has somewhere to be. */
  readonly trail: Segment[];
  /** The turn it will take at the end of the lane it is on. */
  turn: Turn | null;
  /** The one after that. Some streets are shorter than a car, so it has to be known early. */
  then: Turn | null;
  /** The turns it has been let into, each until its tail is out. */
  readonly holds: Turn[];
  /** Came to a stop at the line, as a stop sign asks. */
  hasStopped: boolean;
  speedMps: number;
  /** The last decision, for the brake lights and the lean of the body. */
  accelMps2: number;
  /** Metres right of the line: at the front axle, at the rear, and where it is headed. */
  side: number;
  rearSide: number;
  sideTarget: number;
  /** Road still to cover before it may come back in from passing something. */
  passingM: number;
  /** Road still to back up over, to get out of a jam. */
  backM: number;
  /** On its way from one lane of a highway to the next. */
  isChangingLane: boolean;
  /** How far ahead the nearest thing in its way was when it last looked, and how fast that goes. */
  aheadM: number;
  aheadMps: number;
  /** One of the many on the highway, and `highway.ts` finds it its lane. */
  isFlowing: boolean;
  /** Room to the one in front of it there, where that is too far off to be driven like this one. */
  leadM: number;
  leadMps: number;

  x: number;
  y: number;
  z: number;
  headingRad: number;
  /** The slope of the road under it. Negative is nose up. */
  pitchRad: number;
  /** The slope across the road. Positive is left side up. */
  bankRad: number;
  /** How far the road is over the line it drives along, at the front axle and at the rear. */
  frontUpM: number;
  rearUpM: number;
  /** What the springs add to that, and how far it leans. Positive lifts its left side. */
  diveRad: number;
  rollRad: number;
  /** Positive to its left, as every heading is. */
  steerRad: number;
  /** How far round the wheels are. */
  spinRad: number;
  /** Off the street: the player's, or somebody's who is not here. Nothing below moves it. */
  isTaken: boolean;
  /** Standing there with nobody in it, because they are out on their feet. */
  isVacant: boolean;
  /** For one of those, the rear wheels, which can spin on the spot. On a bicycle, the cranks. */
  rearSpinRad: number;

  blockedBy: BlockedBy;
  /** Seconds it has stood behind the same kind of thing. */
  blockedS: number;
  /** Seconds since it last moved, whatever the reason. */
  stillS: number;
  /** Standing by choice: thinking, waiting for a fare. Counts down. */
  pauseS: number;
  hazardsS: number;
  /** Honked at from behind: gets a move on for this long. Lights still apply. */
  pressedS: number;
  /** Seconds it has stood behind a vehicle somebody left in the road. Wears off again. */
  angerS: number;
  /** Seconds behind something in the road that this one is not going to push. */
  barredS: number;
  /** Shows on the driver's face. */
  isAngry: boolean;
  /** Driving into it, until it is out of the way. */
  ram: Ram | null;
  /** Tried that on this one, and gave up. */
  spared: Blocking | null;
  /** Lights and stop signs do not apply. For the one the player is riding in. */
  hurried: boolean;
  /** Junction by junction, the lanes to take. Empty to wander. */
  route: Lane[];
  /** Knocked off the line and sliding, or standing where it slid to. */
  loose: Loose | null;
  /** How far it is off the line after that, wearing away as it drives on. */
  offX: number;
  offZ: number;
  offRad: number;
  /** Ran out of road. Take it away as soon as nobody is looking. */
  done: boolean;
}

interface Loose {
  vx: number;
  vz: number;
  spin: number;
  /** Time before it pulls itself together. */
  restS: number;
}

/** One of them, standing at the beginning of a path. */
export function createCar(id: number, kind: VehicleKind, look: number, path: Segment): Car {
  return {
    id,
    kind,
    spec: VEHICLES[kind],
    look,
    path,
    s: 0,
    trail: [],
    turn: null,
    then: null,
    holds: [],
    hasStopped: false,
    speedMps: 0,
    accelMps2: 0,
    side: 0,
    rearSide: 0,
    sideTarget: 0,
    passingM: 0,
    backM: 0,
    isChangingLane: false,
    aheadM: Infinity,
    aheadMps: 0,
    isFlowing: false,
    leadM: Infinity,
    leadMps: 0,
    x: 0,
    y: 0,
    z: 0,
    headingRad: 0,
    pitchRad: 0,
    bankRad: 0,
    frontUpM: 0,
    rearUpM: 0,
    diveRad: 0,
    rollRad: 0,
    steerRad: 0,
    spinRad: 0,
    isTaken: false,
    isVacant: false,
    rearSpinRad: 0,
    blockedBy: null,
    blockedS: 0,
    stillS: 0,
    pauseS: 0,
    hazardsS: 0,
    pressedS: 0,
    angerS: 0,
    barredS: 0,
    isAngry: false,
    ram: null,
    spared: null,
    hurried: false,
    route: [],
    loose: null,
    offX: 0,
    offZ: 0,
    offRad: 0,
    done: false,
  };
}

export interface Drive {
  readonly cars: readonly Car[];
  /** @param speedMps Of one already on its way. Left out, a little under what the street allows. */
  add(kind: VehicleKind, lane: Lane, s: number, look: number, speedMps?: number): Car;
  /** Puts a car in the lane beside its own, at `s` there. It steers over as it drives on. */
  changeLane(car: Car, to: Lane, s: number): void;
  remove(car: Car): void;
  /** Sends a car along these lanes, starting with the next turn if it has not begun it. */
  send(car: Car, route: readonly Lane[]): void;
  clear(): void;
  step(deltaS: number, elapsedS: number, obstacles: readonly Obstacle[]): void;
  /** Hit by something heavy. */
  shove(car: Car, vx: number, vz: number, spin: number): void;
  /** Whether a car of this kind would fit here without touching anything. */
  isFree(lane: Lane, s: number, kind: VehicleKind, obstacles: readonly Obstacle[]): boolean;
  /** Pushes a point out of whatever fixed thing it is in. */
  walls: ((x: number, z: number, radiusM: number, out: { x: number; z: number }) => boolean) | null;
  /** The road as drawn, to set the wheels on. Null where the line itself is good enough. */
  ground: ((x: number, z: number) => number | null) | null;
}

/** Comfortable braking. */
const BRAKE_MPS2 = 2.4;
/** The hardest anything brakes. */
const PANIC_MPS2 = 8.5;
const HEADWAY_S = 1.15;
/** Standing at the end of a lane for longer than this, a car is let in. */
const PATIENCE_S = 8;
/** Nobody waits at a light all day. After most of a round of it a gap is a gap. */
const ROUND_S = 24;
/** How far past the middle of the lane something along the kerb may stick out. */
const PUT_AWAY_M = 0.4;
/** Whoever does not push has seen enough after this long, and turns round. */
const BARRED_S = 4;
/** Nobody is that calm for ever. */
const CALM_S = 12;
/** On the highway they leave the room to pull out into the next lane. */
export const FLOWING_STANDOFF_M = 4.4;
/** Bumper to bumper, standing. */
const STANDOFF_M = 2.6;
/** And behind something parked in the road, with room left to swing out round it, and for whoever
 * comes round it the other way to get back in. */
const SWING_M = 12;
/** Stood in the same jam this long, a car backs out of it and turns round. */
const GIVE_UP_S = 32;
/** Not all on the same second. */
const GIVE_UP_SPREAD_S = 12;
/** Out on the wrong side, nose to nose with somebody on their own: this long, and it backs out. */
const MET_S = 5;
/** Further left of its lane than this, a car is in the way of what comes. */
const OUT_M = 0.6;
const BACK_MPS = 1.3;
const BACK_M = 7;
/** Not quite zero: it has backed up as far as it wanted, and is looking for a way to turn. */
const BACK_REST_M = 0.01;
const ROUND_WAIT_S = 18;
/** Nobody turns round in front of somebody coming the other way within this. */
const ROUND_CLEAR_M = 32;
/** How far away the lane back may be, and still be the other half of the same street. */
const ROUND_WIDE_M = 9;
/**
 * A street this short has a junction at both ends, and one car at a time stands in it. A second one
 * would keep its tail out of the first junction only just, and four such queues in a ring never
 * move again.
 */
const BETWEEN_M = 20;
/** Air each side of a car in motion. */
const MARGIN_M = 0.22;
/** And backing out from beside a parked car, which it passed closer than that. */
const TIGHT_M = 0.04;
/** Lanes and turns looked along. Enough to see past a street shorter than a car. */
const HOPS = 5;
const FRICTION_MPS2 = 7;
/** The drawn road this far from the line is another road, over it or under it. */
const OTHER_ROAD_M = 2.6;
/** As steep across as a street gets, where it runs along the side of a hill. */
const MOST_BANK = 0.42;
/** Metres sideways for each one forward: on full lock from a standstill, and on the move. */
const LOCK = 0.7;
/** How far over somebody goes for a way past when they would sooner go straight on. */
const EASY_M = 1.1;
/** How far back somebody who gave up on a vehicle goes, to have room to swing out round it. */
const SPARED_M = 5;
const RAM_REACH_M = 12;
/** Metres sideways for each one pushed: nobody shoves a car along the lane they want to use. */
const SWEEP = 0.45;
const DRIFT = 0.3;

/** Metres a second sideways from one lane to the next: two seconds and a half for a lane. */
const CHANGE_MPS = 1.25;

const slant = (car: Car): number =>
  car.speedMps < 3 ? LOCK : car.isChangingLane ? Math.min(DRIFT, CHANGE_MPS / car.speedMps) : DRIFT;

export const isWaiting = (car: Car): boolean => car.pauseS > 0;

export function createDrive(graph: LaneGraph, random: () => number = Math.random): Drive {
  const cars: Car[] = [];
  /** Who is inside each junction. */
  const inside = new Map<number, Car[]>();
  let ids = 0;
  /** The one with the player in it, for the length of a step. */
  let paying: Car | null = null;

  const front: PathPoint = { x: 0, y: 0, z: 0 };
  const rear: PathPoint = { x: 0, y: 0, z: 0 };
  const pushedOn: PathPoint = { x: 0, y: 0, z: 0 };
  const pushed = { x: 0, z: 0 };
  const touch: Touch = { gapM: 0, nx: 0, nz: 0 };
  const hull = { x: 0, z: 0, headingRad: 0, halfWidthM: 0, halfLengthM: 0 };
  const beside: Lane[] = [];
  /** The nearest thing found by `probe`. */
  const found = {
    gapM: 0,
    speedMps: 0,
    lateralM: 0,
    radiusM: 0,
    what: null as Obstacle | Car | null,
  };

  // ---- the way ahead ---------------------------------------------------------

  function chooseTurn(car: Car, lane: Lane): Turn | null {
    const turns = graph.turnsFrom(lane);
    const planned = car.route[0];
    if (planned !== undefined) {
      // The lane beside the planned one will do.
      const turn =
        turns.find((one) => one.to === planned) ??
        turns.find((one) => one.to.street === planned.street && one.to.to === planned.to);
      if (turn !== undefined) {
        car.route.shift();
        return turn;
      }
      car.route.length = 0;
    }
    if (turns.length === 0) return null;
    const isLong = car.spec.lengthM > 6;
    let total = 0;
    const weight = (turn: Turn): number => {
      const straight = Math.abs(turn.bendRad) < 0.5;
      if (graph.isDeadEnd(turn.to)) return 0.001;
      if (turn.to.isHighway && car.kind === 'cyclist') return 0.0001;
      // Something long keeps to the wide streets, and off the sharp corners.
      if (isLong && (turn.to.kerbM + turn.to.passM < 7 || !straight)) return straight ? 0.2 : 0.05;
      return straight ? 3 : 1;
    };
    for (const turn of turns) total += weight(turn);
    let left = random() * total;
    for (const turn of turns) {
      left -= weight(turn);
      if (left < 0) return turn;
    }
    return turns[0] ?? null;
  }

  function planTurns(car: Car, lane: Lane): void {
    car.turn = chooseTurn(car, lane);
    car.then = car.turn === null ? null : chooseTurn(car, car.turn.to);
  }

  /** What the car drives onto when `path` ends, as far ahead as it has made up its mind. */
  function segmentAfter(car: Car, path: Segment): Segment | null {
    if (path.kind === 'turn') return path.to;
    if (car.turn?.from === path) return car.turn;
    return car.then?.from === path ? car.then : null;
  }

  /**
   * Looks along the strip of road the car is about to sweep, `side` metres off its line, and
   * leaves the nearest thing standing in it in `found`.
   */
  function probe(
    car: Car,
    side: number,
    lookM: number,
    obstacles: readonly Obstacle[],
    ignore: Obstacle | Car | null = null,
  ): boolean {
    found.gapM = Infinity;
    found.what = null;
    const half = car.spec.widthM / 2;
    const reach = lookM + 8;
    // A highway bends so little that whatever is well to the side of it stays there.
    const isStraight = car.path.kind === 'lane' ? car.path.isHighway : car.path.to.isHighway;
    const headX = Math.sin(car.headingRad);
    const headZ = Math.cos(car.headingRad);
    const isAside = (dx: number, dz: number, sizeM: number): boolean => {
      const along = dx * headX + dz * headZ;
      if (along < -sizeM) return true;
      return Math.abs(dz * headX - dx * headZ) > sizeM + 1 + (along * along) / 400;
    };
    for (const other of cars) {
      if (other === car || other === ignore) continue;
      const dx = other.x - car.x;
      const dz = other.z - car.z;
      const far = reach + other.spec.lengthM / 2;
      if (dx * dx + dz * dz > far * far) continue;
      if (isStraight && isAside(dx, dz, other.spec.lengthM)) continue;
      const fx = Math.sin(other.headingRad);
      const fz = Math.cos(other.headingRad);
      const r = other.spec.widthM / 2;
      const end = other.spec.lengthM / 2 - r;
      const vx = other.loose?.vx ?? fx * other.speedMps;
      const vz = other.loose?.vz ?? fz * other.speedMps;
      const count = Math.max(1, Math.ceil((end * 2) / 1.6) + 1);
      for (let i = 0; i < count; i += 1) {
        const at = count === 1 ? 0 : -end + (end * 2 * i) / (count - 1);
        hit(car, other.x + fx * at, other.z + fz * at, r, vx, vz, half, side, lookM, other);
      }
    }
    for (const thing of obstacles) {
      if (thing === ignore) continue;
      const dx = thing.x - car.x;
      const dz = thing.z - car.z;
      if (dx * dx + dz * dz > reach * reach) continue;
      if (isStraight && isAside(dx, dz, thing.radiusM + 3)) continue;
      hit(car, thing.x, thing.z, thing.radiusM, thing.vx, thing.vz, half, side, lookM, thing);
    }
    return found.what !== null;
  }

  /** Where one circle first gets in the way, if it does and is nearer than what was found. */
  function hit(
    car: Car,
    x: number,
    z: number,
    radius: number,
    vx: number,
    vz: number,
    half: number,
    side: number,
    lookM: number,
    what: Obstacle | Car,
  ): void {
    const wide = half + radius + MARGIN_M;
    let path: Segment = car.path;
    let base = -car.s;
    let start = car.s;
    for (let hop = 0; hop < HOPS; hop += 1) {
      const { xs, zs, at } = path;
      for (let i = pieceAt(path, start); i + 1 < at.length; i += 1) {
        const endAt = at[i + 1] ?? 0;
        if (endAt < start) continue;
        const beginM = base + (at[i] ?? 0);
        if (beginM > lookM || beginM - radius > found.gapM + car.spec.noseM) return;
        const ax = xs[i] ?? 0;
        const az = zs[i] ?? 0;
        const run = endAt - (at[i] ?? 0);
        if (run < 1e-6) continue;
        const fx = ((xs[i + 1] ?? 0) - ax) / run;
        const fz = ((zs[i + 1] ?? 0) - az) / run;
        const rx = x - ax;
        const rz = z - az;
        const along = rx * fx + rz * fz;
        const from = Math.max(0, start - (at[i] ?? 0));
        if (along < from || along > run + radius) continue;
        // Moving over takes some road, so the strip bends across.
        const ahead = beginM + along;
        const across = side - car.side;
        const moved = Math.min(Math.abs(across), Math.max(0, ahead) * slant(car));
        const lateral = rx * -fz + rz * fx - (car.side + Math.sign(across) * moved);
        if (Math.abs(lateral) >= wide) continue;
        const gap = ahead - radius - car.spec.noseM;
        if (gap < found.gapM && ahead < lookM + radius) {
          found.gapM = gap;
          found.speedMps = vx * fx + vz * fz;
          found.lateralM = rx * -fz + rz * fx;
          found.radiusM = radius;
          found.what = what;
        }
        return;
      }
      base += path.lengthM;
      start = path.kind === 'turn' ? (path.joinM ?? 0) : 0;
      base -= start;
      const next = segmentAfter(car, path);
      if (next === null) return;
      path = next;
    }
  }

  // ---- junctions -------------------------------------------------------------

  /** Seconds until somebody with the right of way is in the middle, along a turn we cross. */
  function isContested(car: Car, turn: Turn, usualS: number, elapsedS: number): boolean {
    const withinS = car.stillS > ROUND_S ? 1.3 : usualS;
    for (const other of cars) {
      if (other === car || other.turn === null || other.path.kind !== 'lane') continue;
      if (other.path.to !== turn.junction || !turn.crosses.includes(other.turn)) continue;
      if (other.loose !== null || isWaiting(other)) continue;
      // Whoever still stands has not taken the junction, and by now it is not their turn.
      if (car.stillS > ROUND_S && other.speedMps < 0.5) continue;
      const lane = other.path;
      if (lane.control === 'stop' || lane.control === 'yield') continue;
      if (lane.control === 'signal') {
        const light = lightAt(turn.junction, lane.phase, elapsedS);
        if (light === 'red') continue;
        // On amber only somebody too close to stop is still coming, and nobody sets off.
        if (light === 'amber' && other.speedMps < 0.5) continue;
        if (light === 'amber' && lane.lengthM - other.s > 2 + (other.speedMps * other.speedMps) / 6)
          continue;
        // Two lefts facing each other: whoever is nearer settles it by going.
        if (other.turn.bendRad < -0.6 && turn.bendRad < -0.6) continue;
      }
      const left = lane.lengthM - other.s;
      if (left < 3 + Math.max(other.speedMps, 1.5) * withinS) return true;
    }
    return false;
  }

  /** Whether there is room to leave the junction again. Waiting in the middle blocks everybody. */
  function hasExit(car: Car, turn: Turn): boolean {
    const need = car.spec.lengthM + 1.5;
    for (const other of cars) {
      if (other === car) continue;
      if (other.path === turn.to) {
        const tail =
          other.s -
          other.spec.wheelBaseM -
          (other.spec.lengthM - other.spec.wheelBaseM - other.spec.noseM);
        if ((tail < need || turn.to.lengthM < BETWEEN_M) && other.speedMps < 3) return false;
      } else if (other.path.kind === 'turn' && other.path.to === turn.to && other.speedMps < 2) {
        return false;
      }
    }
    return true;
  }

  /** Whether somebody already in the junction is on a turn that crosses this one. */
  function isTaken(car: Car, turn: Turn): boolean {
    const taken = inside.get(turn.junction);
    if (taken === undefined) return false;
    for (const other of taken) {
      if (other === car) continue;
      // Let in, never got there, and by the look of it never will.
      if (car.stillS > GIVE_UP_S && other.stillS > ROUND_S && other.path.kind === 'lane') continue;
      for (const held of other.holds) if (turn.crosses.includes(held)) return true;
    }
    return false;
  }

  /**
   * Whether somebody whose way crosses ours has stood long enough to go first. A steady stream
   * leaves no gap for a merge or a left turn, and the queue behind would only grow.
   */
  function isOwed(car: Car, turn: Turn, toLineM: number, patienceS: number): boolean {
    if ((car.speedMps * car.speedMps) / (2 * BRAKE_MPS2) > toLineM) return false;
    for (const other of cars) {
      if (other.stillS < patienceS || other.stillS <= car.stillS || other.turn === null) continue;
      if (other.path !== other.turn.from || !turn.crosses.includes(other.turn)) continue;
      if (!other.hasStopped || isWaiting(other) || other.loose !== null || other.hazardsS > 0) {
        continue;
      }
      if (hasExit(other, other.turn)) return true;
    }
    return false;
  }

  /** The turn that has to be free as well, when there is no room to stop before it. */
  function joinedTo(car: Car, turn: Turn): Turn | null {
    return turn === car.turn && turn.to.lengthM < car.spec.lengthM + 1 ? car.then : null;
  }

  function mayEnter(car: Car, lane: Lane, turn: Turn, toLineM: number, elapsedS: number): boolean {
    // Two cars each half out of the junction the other one wants would stand there for ever.
    const isWedged = car.holds.length > 0 && car.stillS > 14;
    if (!isWedged && isTaken(car, turn)) return false;
    if (!hasExit(car, turn)) return false;
    // Halfway past a bicycle, it lets that go first: the turn brings it back to the kerb.
    if (car.passingM > 0 && car.stillS < 6 && isAlongside(car, [])) return false;
    const joined = joinedTo(car, turn);
    if (joined !== null && (isTaken(car, joined) || !hasExit(car, joined))) return false;
    if (car.hurried) return true;
    // Somebody is paying for that one. It goes next.
    if (
      paying !== null &&
      paying.turn !== null &&
      paying.path.kind === 'lane' &&
      paying.path.to === turn.junction &&
      paying.path.lengthM - paying.s < 30 &&
      turn.crosses.includes(paying.turn)
    ) {
      return false;
    }
    switch (lane.control) {
      case 'free':
        if (turn.keepsRoad && isOwed(car, turn, toLineM, PATIENCE_S)) return false;
        // Turning left off the main street still means waiting for what comes the other way.
        return turn.bendRad > -0.6 || !isContested(car, turn, 3, elapsedS);
      case 'yield':
        return toLineM < 7 && !isContested(car, turn, 3.6, elapsedS);
      case 'stop':
        // Whoever has stood longest goes next, or a full street would never let a quiet one in.
        if (car.stillS < ROUND_S && isOwed(car, turn, toLineM, PATIENCE_S)) return false;
        return car.hasStopped;
      case 'signal': {
        const light = lightAt(turn.junction, lane.phase, elapsedS);
        // Never after our own turn has come round as well: two that wait for each other stay.
        if (car.stillS < ROUND_S && isOwed(car, turn, toLineM, ROUND_S)) return false;
        if (light === 'red') {
          // Right on red, after a stop. The one Californian birthright nobody has regulated.
          return car.hasStopped && turn.bendRad > 0.6 && !isContested(car, turn, 4, elapsedS);
        }
        // The last chance to turn left, taken by whoever has waited the whole green for it.
        const isLate = car.hasStopped && turn.bendRad < -0.6;
        if (light === 'amber' && !isLate && (car.speedMps * car.speedMps) / 6 < toLineM) {
          return false;
        }
        return turn.bendRad > -0.6 || !isContested(car, turn, 3.2, elapsedS);
      }
    }
  }

  function enter(car: Car, turn: Turn): void {
    if (car.holds.includes(turn)) return;
    car.holds.push(turn);
    const taken = inside.get(turn.junction);
    if (taken === undefined) inside.set(turn.junction, [car]);
    else if (!taken.includes(car)) taken.push(car);
  }

  function release(car: Car, turn: Turn): void {
    car.holds.splice(car.holds.indexOf(turn), 1);
    if (car.holds.some((held) => held.junction === turn.junction)) return;
    const taken = inside.get(turn.junction);
    const at = taken?.indexOf(car) ?? -1;
    if (at >= 0) taken?.splice(at, 1);
  }

  /** Gives back every turn the tail has left. */
  function clearBehind(car: Car): void {
    const tailM = car.spec.lengthM - car.spec.noseM + 0.5;
    for (let i = car.holds.length - 1; i >= 0; i -= 1) {
      const held = car.holds[i];
      if (held === undefined || held === car.path || held === car.turn || held === car.then) {
        continue;
      }
      let pastM = car.s;
      for (const old of car.trail) {
        if (old === held) break;
        pastM += old.lengthM;
      }
      if (pastM > tailM) release(car, held);
    }
  }

  // ---- one car ---------------------------------------------------------------

  /** The pull of following something `gapM` ahead at `leadMps`. Never eager, often negative. */
  function follow(
    car: Car,
    wantMps: number,
    gapM: number,
    leadMps: number,
    standM: number,
  ): number {
    const v = car.speedMps;
    const a = car.spec.accelMps2;
    const near = Math.max(0.05, gapM);
    const wish =
      standM + Math.max(0, v * HEADWAY_S + (v * (v - leadMps)) / (2 * Math.sqrt(a * BRAKE_MPS2)));
    const open = 1 - (v / Math.max(0.1, wantMps)) ** 4;
    return a * (open - (wish / near) ** 2);
  }

  function limitAhead(car: Car, wantMps: number): number {
    let path: Segment = car.path;
    let base = -car.s;
    let accel = Infinity;
    const v = car.speedMps;
    const look = (v * v) / (2 * 1.6) + 6;
    for (let hop = 0; hop < HOPS; hop += 1) {
      const { at, limits } = path;
      for (let i = pieceAt(path, -base - 3); i < at.length; i += 1) {
        const away = base + (at[i] ?? 0);
        if (away < -2) continue;
        if (away > look) return accel;
        const limit = Math.min(wantMps, (limits[i] ?? 0) * (car.spec.lengthM > 6 ? 0.75 : 1));
        if (v <= limit) continue;
        accel = Math.min(accel, (limit * limit - v * v) / (2 * Math.max(1, away)));
      }
      base += path.lengthM - (path.kind === 'turn' ? (path.joinM ?? 0) : 0);
      const next = segmentAfter(car, path);
      if (next === null) return accel;
      path = next;
    }
    return accel;
  }

  function think(car: Car, deltaS: number, elapsedS: number, obstacles: readonly Obstacle[]): void {
    const { path, spec } = car;
    const laneSpeed = path.kind === 'lane' ? path.speedMps : path.to.speedMps;
    // Above the pace of a bicycle even a car in a hurry stays inside what the bend allows.
    const wantMps = laneSpeed * spec.pace * (car.hurried || car.pressedS > 0 ? 1.15 : 1);
    let accel = spec.accelMps2 * (1 - (car.speedMps / wantMps) ** 4);
    accel = Math.min(accel, limitAhead(car, wantMps));
    let blockedBy: BlockedBy = null;
    let blocking: Blocking | null = null;
    let isBarred = false;
    let isMet = false;

    if (car.pauseS > 0) accel = Math.min(accel, -2.6);
    if (car.leadM < Infinity)
      accel = Math.min(accel, follow(car, wantMps, car.leadM, car.leadMps, STANDOFF_M));

    // The next line to stop at. It counts from inside the turn before it already: some of these
    // streets are over before anybody could brake on them.
    const lane = path.kind === 'lane' ? path : path.to;
    const turn = path.kind === 'lane' ? car.turn : car.then;
    const toLineM =
      path.lengthM -
      car.s -
      spec.noseM -
      graph.shortOf(lane) +
      (path.kind === 'lane' ? 0 : path.to.lengthM - (path.joinM ?? 0));
    if (turn === null) {
      if (graph.junctions[lane.to]?.open !== true) {
        accel = Math.min(accel, follow(car, wantMps, toLineM + 1, 0, 1));
      }
    } else if (!car.holds.includes(turn)) {
      const brakingM = (car.speedMps * car.speedMps) / (2 * BRAKE_MPS2) + 8;
      if (toLineM < brakingM) {
        if (toLineM < 2.6 && car.speedMps < 0.5) car.hasStopped = true;
        if (mayEnter(car, lane, turn, toLineM, elapsedS)) {
          enter(car, turn);
          const joined = joinedTo(car, turn);
          if (joined !== null) enter(car, joined);
        } else {
          const pull = follow(car, wantMps, toLineM + 0.6, 0, 1);
          if (pull < accel) {
            accel = pull;
            if (toLineM < 4) blockedBy = 'junction';
          }
        }
      }
    }

    const lookM =
      (car.speedMps * car.speedMps) / (2 * BRAKE_MPS2) + car.speedMps * HEADWAY_S + SWING_M + 3;
    const isOnHighway = lane.isHighway;
    car.aheadM = Infinity;
    if (probe(car, car.sideTarget, lookM, obstacles) && found.what !== null) {
      const what = found.what;
      car.aheadM = found.gapM;
      car.aheadMps = found.speedMps;
      const isPerson = !('spec' in what) && (what.kind === 'player' || what.kind === 'person');
      // Half out in the road it pulls up close, or there is no room left to come back in.
      const isInLane = car.passingM <= 0 && !isOut(car);
      const isParked = !('spec' in what) && what.kind === 'parked' && isInLane;
      // Somebody coming the other way round something, who needs the room to get back in.
      const isFacing =
        'spec' in what &&
        what.passingM > 0 &&
        isInLane &&
        Math.cos(what.headingRad - car.headingRad) < -0.5;
      isMet =
        'spec' in what &&
        isOut(car) &&
        !isOut(what) &&
        car.stillS > MET_S &&
        found.gapM < STANDOFF_M + 4 &&
        Math.cos(what.headingRad - car.headingRad) < -0.5;
      const isMad = !('spec' in what) && isMadAt(car, what.blocking ?? null);
      const standM = isPerson
        ? 3
        : isMad
          ? standOffM(car.angerS, patienceOf(car.id))
          : isParked || isFacing
            ? SWING_M
            : car.isFlowing
              ? FLOWING_STANDOFF_M
              : STANDOFF_M;
      const pull = follow(car, wantMps, found.gapM, found.speedMps, standM);
      if (pull < accel) {
        accel = pull;
        if (found.gapM < standM + 4) blockedBy = 'spec' in what ? 'car' : what.kind;
        if (isMad && found.gapM < standM + 4) blocking = what.blocking ?? null;
        else if (!('spec' in what) && what.blocking != null && !isPutAway(car, what.blocking))
          isBarred = car.speedMps < 1;
        // Behind somebody who cannot turn back until there is room: the last of them goes first.
        else if (
          'spec' in what &&
          what.barredS > BARRED_S &&
          found.gapM < 6 &&
          !isTurningRound(what)
        )
          isBarred = car.speedMps < 1 && Math.cos(what.headingRad - car.headingRad) > 0.7;
      }
      // Halfway past and stopped again: there is more in the way than there looked to be.
      // On a highway it takes the lane beside it instead, see `highway.ts`.
      if (!car.isFlowing && (car.passingM <= 0 || car.stillS > 3)) {
        // Somebody losing their temper takes an easy way past and no other.
        considerPassing(car, obstacles, isMad ? EASY_M : Infinity);
      }
    }
    car.barredS = isBarred || car.barredS > BARRED_S ? car.barredS + deltaS : 0;
    if (car.speedMps > 1) car.barredS = Math.max(0, car.barredS - deltaS * 3);
    if (blocking === null) car.angerS = Math.max(0, car.angerS - deltaS * 0.5);
    else if (car.speedMps < 1 && !hasExcuse(car, blocking, toLineM - found.gapM, elapsedS)) {
      car.angerS += deltaS;
      const patienceS = patienceOf(car.id);
      // Stopped halfway round it is no way past either.
      const isStuck = car.passingM <= 0 || car.stillS > 2;
      if (car.angerS > patienceS && blocking.by === null && isStuck) {
        lash(car, blocking);
        return;
      }
    }
    car.isAngry = car.angerS > patienceOf(car.id) * 0.4;

    if (car.passingM > 0) {
      car.passingM -= car.speedMps * deltaS;
      // Nose to nose with somebody on their own side of the road: tuck back in, if there is room.
      if (
        car.stillS > 2 &&
        (blockedBy === 'car' || blockedBy === 'junction') &&
        !probe(car, 0, 6, obstacles)
      )
        car.passingM = 0;
      if (car.passingM <= 0) {
        // Clear of it, unless there is another one straight after.
        if (isAlongside(car, obstacles) || probe(car, 0, 9, obstacles)) car.passingM = 2;
        else car.sideTarget = 0;
      }
    }

    car.blockedS = blockedBy !== null && blockedBy === car.blockedBy ? car.blockedS + deltaS : 0;
    car.blockedBy = blockedBy;
    if (isMet && path.kind === 'lane' && mayBack(car, 1, obstacles)) car.backM = BACK_M;
    else if (!isOnHighway && (car.stillS > GIVE_UP_S || car.barredS > BARRED_S))
      giveUp(car, obstacles);
    // A brake pedal is pressed over a moment, not in one frame.
    const target = clamp(accel, -PANIC_MPS2, spec.accelMps2);
    const rate = (target < car.accelMps2 ? 30 : 6) * deltaS;
    car.accelMps2 += clamp(target - car.accelMps2, -rate, rate);
  }

  // ---- out of patience -------------------------------------------------------

  /** Whether it is the kind of driver, and the kind of thing, that this ends badly for. */
  function isMadAt(car: Car, at: Blocking | null): boolean {
    return (
      at !== null &&
      canRam(car) &&
      car.pauseS <= 0 &&
      at !== car.spared &&
      at.speedMps < STANDING_MPS &&
      at.defeats < MOST_DEFEATS &&
      !(isCalmOne(car.id) && car.barredS < CALM_S) &&
      !isPutAway(car, at)
    );
  }

  /** Left along the kerb like anybody else's. Nobody is cross about that, they go round. */
  function isPutAway(car: Car, at: Blocking): boolean {
    const turned = at.headingRad - car.headingRad;
    if (car.path.kind !== 'lane' || Math.abs(Math.sin(turned)) > 0.35) return false;
    const across =
      (at.z - car.z) * Math.sin(car.headingRad) - (at.x - car.x) * Math.cos(car.headingRad);
    return car.side + across - at.halfWidthM > -PUT_AWAY_M;
  }

  /** Somebody at the wheel who is only waiting for a light, or behind others who are. */
  function hasExcuse(car: Car, at: Blocking, spareM: number, elapsedS: number): boolean {
    if (!at.isDriven) return false;
    const { path, turn } = car;
    if (
      path.kind === 'lane' &&
      path.control === 'signal' &&
      turn !== null &&
      spareM < 14 &&
      lightAt(turn.junction, path.phase, elapsedS) !== 'green'
    )
      return true;
    const fx = Math.sin(car.headingRad);
    const fz = Math.cos(car.headingRad);
    return cars.some((other) => {
      if (other === car || other.speedMps > 1) return false;
      const dx = other.x - at.x;
      const dz = other.z - at.z;
      const aheadM = dx * fx + dz * fz;
      const isSameWay = Math.cos(other.headingRad - car.headingRad) > 0.7;
      return isSameWay && aheadM > 2 && aheadM < 10 && Math.abs(dz * fx - dx * fz) < 1.6;
    });
  }

  function lash(car: Car, at: Blocking): void {
    at.by = car.id;
    car.passingM = 0;
    const across =
      (at.z - car.z) * Math.sin(car.headingRad) - (at.x - car.x) * Math.cos(car.headingRad);
    // Over to whichever side more of it is on already.
    const way = Math.abs(across) > 0.15 ? across > 0 : quirk(car.id, 3) < 0.5;
    car.ram = {
      at,
      stage: 'charge',
      leftM: 0,
      restS: 0,
      hits: 0,
      ageS: 0,
      stuckS: 0,
      stucks: 0,
      way: way ? 1 : -1,
    };
    car.isAngry = true;
    car.stillS = 0;
    car.blockedS = 0;
    car.blockedBy = 'parked';
  }

  function calmDown(car: Car, over: Ram): void {
    if (over.at.by === car.id) over.at.by = null;
    car.ram = null;
    car.angerS = 0;
    car.isAngry = false;
    car.stillS = 0;
    car.sideTarget = 0;
  }

  /** Enough. It backs off and does what it would have done without a temper. */
  function admitDefeat(car: Car, over: Ram, obstacles: readonly Obstacle[]): void {
    calmDown(car, over);
    // Held up by somebody on foot is not beaten by the vehicle. The next one may well manage.
    if (!isSomebodyThere(car, over.at, obstacles)) over.at.defeats += 1;
    car.spared = over.at;
    if (mayBack(car, 2, obstacles, over.at)) car.backM = SPARED_M;
  }

  function isStillThere(at: Blocking, obstacles: readonly Obstacle[]): boolean {
    for (const { blocking } of obstacles) if (blocking === at) return true;
    return false;
  }

  /** Whether anybody on foot is at the vehicle, or between the two, or about to be. */
  function isSomebodyThere(car: Car, at: Blocking, obstacles: readonly Obstacle[]): boolean {
    hullOf(car);
    // The strip in front counts as part of the car.
    hull.x += Math.sin(car.headingRad) * 1.2;
    hull.z += Math.cos(car.headingRad) * 1.2;
    hull.halfLengthM += 1.2;
    for (const thing of obstacles) {
      if (thing.kind !== 'player' && thing.kind !== 'person') continue;
      if (Math.abs(thing.x - car.x) + Math.abs(thing.z - car.z) > 30) continue;
      gapToPoint(at, thing.x, thing.z, touch);
      if (touch.gapM < thing.radiusM + PERSON_M) return true;
      gapToPoint(hull, thing.x, thing.z, touch);
      if (touch.gapM < thing.radiusM + PERSON_M * 0.5) return true;
    }
    return false;
  }

  function hullOf(car: Car): void {
    hull.x = car.x;
    hull.z = car.z;
    hull.headingRad = car.headingRad;
    hull.halfWidthM = car.spec.widthM / 2;
    hull.halfLengthM = car.spec.lengthM / 2;
  }

  /** Whether it could drive on now. Leaves how far over in `car.sideTarget` if so. */
  function isFreeToGo(car: Car, at: Blocking, obstacles: readonly Obstacle[]): boolean {
    const { path } = car;
    const half = car.spec.widthM / 2;
    gapToPoint(at, car.x, car.z, touch);
    const lookM = touch.gapM + at.halfLengthM * 2 + 2;
    for (const side of [0, -0.5, 0.5, -EASY_M, EASY_M]) {
      if (side !== 0 && path.kind !== 'lane') break;
      if (
        path.kind === 'lane' &&
        (side < -(path.passM - half + 0.1) || side > path.kerbM - half + 0.15)
      )
        continue;
      probe(car, side, lookM, obstacles);
      const { what, gapM } = found;
      if (what !== null && !('spec' in what) && what.blocking === at) continue;
      // Something nearer may be hiding it.
      if (what !== null && side !== 0 && gapM < lookM) continue;
      if (isOncoming(car, side, lookM + 20, lookM)) continue;
      car.sideTarget = side;
      car.passingM = side === 0 ? 0 : lookM + car.spec.lengthM;
      return true;
    }
    return false;
  }

  /** Rolls back along its own line. Whether there was room to. */
  function rollBack(car: Car, byM: number): void {
    car.s -= byM;
    if (car.s < 0) backInto(car, car.path);
    car.spinRad = (car.spinRad - byM / car.spec.wheelRadiusM) % (Math.PI * 2);
  }

  /** The next line is still to be let over, however cross somebody is. */
  function mayRollOn(car: Car, elapsedS: number): boolean {
    const { path } = car;
    if (path.kind !== 'lane') return true;
    const { turn } = car;
    const toLineM = path.lengthM - car.s - car.spec.noseM - graph.shortOf(path);
    if (turn === null) return toLineM > 0.3;
    if (toLineM > 0.3 || car.holds.includes(turn)) return true;
    if (!mayEnter(car, path, turn, toLineM, elapsedS)) return false;
    enter(car, turn);
    const joined = joinedTo(car, turn);
    if (joined !== null) enter(car, joined);
    return true;
  }

  function ram(
    car: Car,
    over: Ram,
    deltaS: number,
    elapsedS: number,
    obstacles: readonly Obstacle[],
  ): void {
    const { at } = over;
    over.ageS += deltaS;
    car.stillS = 0;
    const isAway = Math.hypot(at.x - car.x, at.z - car.z) > RAM_REACH_M + at.halfLengthM;
    // Moved off by itself, or towed: that was all anybody wanted.
    // Taken away altogether, or no longer anybody's to push: nobody rams an empty street.
    if (at.speedMps > STANDING_MPS || isAway || !isStillThere(at, obstacles)) {
      calmDown(car, over);
      return;
    }
    if (over.ageS > MOST_RAM_S || over.stucks >= MOST_STUCKS) {
      admitDefeat(car, over, obstacles);
      return;
    }
    if (isSomebodyThere(car, at, obstacles)) {
      halt(car, deltaS);
      return;
    }
    if (over.stage === 'back') {
      const moved = BACK_MPS * deltaS;
      halt(car, deltaS);
      if (over.leftM > 0 && mayBack(car, 0.35, obstacles, at)) {
        over.leftM -= moved;
        rollBack(car, moved);
        pose(car, deltaS);
        return;
      }
      over.stage = 'rest';
      over.restS = restS(car.id, over.hits);
      return;
    }
    if (over.stage === 'rest') {
      halt(car, deltaS);
      over.restS -= deltaS;
      if (over.restS > 0) return;
      if (isFreeToGo(car, at, obstacles)) {
        const { passingM, sideTarget } = car;
        calmDown(car, over);
        car.passingM = passingM;
        car.sideTarget = sideTarget;
        return;
      }
      if (over.hits >= MOST_HITS) {
        admitDefeat(car, over, obstacles);
        return;
      }
      over.stage = 'charge';
      over.stuckS = 0;
      return;
    }

    // Forwards, at the thing or against it. Off centre, so that it turns out of the way.
    const isShoving = over.stage === 'shove';
    if (!isShoving) {
      hullOf(car);
      gapBetween(hull, at, touch);
      const toItM = Math.max(0, touch.gapM);
      // Not through whatever else is standing there.
      probe(car, car.sideTarget, toItM + 1.5, obstacles);
      const { what } = found;
      const isOther = what !== null && ('spec' in what || what.blocking !== at);
      if (isOther && found.gapM < Math.min(toItM, 1.2)) {
        halt(car, deltaS);
        fret(over, deltaS * 0.15);
        return;
      }
    }
    if (!mayRollOn(car, elapsedS)) {
      halt(car, deltaS);
      return;
    }
    const half = car.spec.widthM / 2;
    if (car.path.kind === 'lane') {
      car.sideTarget = clamp(
        -over.way * 0.35,
        -(car.path.passM - half + 0.1),
        car.path.kerbM - half + 0.15,
      );
    }
    const wantMps = isShoving ? shoveMps(car.kind) : CHARGE_MPS;
    car.accelMps2 = clamp((wantMps - car.speedMps) / 0.3, -6, isShoving ? 5 : 3.4);
    const wasS = car.s;
    const wasPath = car.path;
    const { side, rearSide } = car;
    advance(car, deltaS);
    pose(car, deltaS);
    if (car.done) return;
    const moved = car.path === wasPath ? car.s - wasS : car.speedMps * deltaS;

    hullOf(car);
    gapBetween(hull, at, touch);
    if (touch.gapM > 0) {
      if (isShoving) {
        // It slid off the corner of the bumper. That may have been all it took.
        over.leftM -= moved;
        if (touch.gapM > 0.25 || over.leftM <= 0) startBack(car, over);
      } else if (car.speedMps < 0.1) fret(over, deltaS);
      return;
    }
    if (!isShoving) {
      over.stage = 'shove';
      over.hits += 1;
      over.stuckS = 0;
      over.leftM = shoveM(car.kind, car.id, over.hits);
      at.hit(
        car.kind,
        car.x + touch.nx * hull.halfLengthM,
        car.z + touch.nz * hull.halfLengthM,
        car.speedMps,
      );
    }
    const fx = Math.sin(car.headingRad);
    const fz = Math.cos(car.headingRad);
    const overM = Math.min(0.5, -touch.gapM) + 0.004;
    const aside = moved * SWEEP * over.way;
    const leverX = car.x + fx * hull.halfLengthM - at.x;
    const leverZ = car.z + fz * hull.halfLengthM - at.z;
    const hasMoved = at.push(
      touch.nx * overM - fz * aside,
      touch.nz * overM + fx * aside,
      turnPerM(leverX, leverZ, fx, fz) * moved * (isLarge(car.kind) ? 1.3 : 1),
    );
    if (!hasMoved) {
      // A wall behind it. The car does not go through either of them.
      car.speedMps = 0;
      if (moved > 0 && car.path === wasPath) {
        car.s = wasS;
        car.side = side;
        car.rearSide = rearSide;
        pose(car, deltaS);
      }
      over.stuckS += deltaS;
      if (over.stuckS > 0.35) {
        over.stucks += 1;
        over.way = over.way > 0 ? -1 : 1;
        startBack(car, over);
      }
      return;
    }
    over.leftM -= moved;
    if (over.leftM <= 0) startBack(car, over);
  }

  function startBack(car: Car, over: Ram): void {
    over.stage = 'back';
    over.stuckS = 0;
    over.leftM = backM(car.id, over.hits);
    car.speedMps = 0;
  }

  /** Time counted against it while it gets nowhere. */
  function fret(over: Ram, byS: number): void {
    over.stuckS += byS;
    if (over.stuckS < 1.2) return;
    over.stuckS = 0;
    over.stucks += 1;
  }

  function halt(car: Car, deltaS: number): void {
    car.speedMps = 0;
    car.accelMps2 = 0;
    pose(car, deltaS);
  }

  /** Pulls out round something that is not going anywhere, if the other side is empty. */
  function considerPassing(car: Car, obstacles: readonly Obstacle[], mostM: number): void {
    const { path, spec } = car;
    const { what, gapM, lateralM, radiusM, speedMps } = found;
    if (path.kind !== 'lane' || what === null || car.speedMps > 6.5 || gapM > 14) return;
    const isSlow = 'spec' in what && what.kind === 'cyclist' && car.kind !== 'cyclist';
    const patienceS =
      'spec' in what
        ? isWaiting(what) || what.loose !== null || what.hazardsS > 0
          ? 0.8
          : isSlow
            ? 0
            : what.passingM > 0 && Math.cos(what.headingRad - car.headingRad) < -0.5
              ? 3
              : Infinity
        : what.kind === 'parked'
          ? 0.4
          : what.kind === 'ride'
            ? 4
            : 7;
    if (car.stillS < patienceS && !(isSlow && speedMps > 1)) return;
    const isMet = 'spec' in what && what.passingM > 0 && !isSlow;
    // Not into the junction on the wrong side of the road.
    if (path.lengthM - car.s < gapM + spec.noseM + 9 && car.stillS < 9) return;
    const half = spec.widthM / 2;
    const clear = half + radiusM + 0.45;
    const left = lateralM - clear;
    const right = lateralM + clear;
    const passM = gapM + radiusM * 2 + spec.lengthM + ('spec' in what ? what.spec.lengthM : 0) + 3;
    // Overtaking a bicycle takes a good stretch, and must be over before either of them turns.
    if (isSlow && path.lengthM - car.s < passM * 2.4 + spec.lengthM + 8) return;
    for (const side of right < -left ? [right, left] : [left, right]) {
      if (side < -(path.passM - half + 0.1) || side > path.kerbM - half + 0.15) continue;
      if (Math.abs(side) > mostM) continue;
      // Met by somebody who is out there passing something: only over to the kerb.
      if (isMet && side < car.side) continue;
      if (probe(car, side, gapM + 9, obstacles, what)) continue;
      // After a long wait it noses out in front of somebody still a way off, who gives it room.
      const roomM = isSlow ? 70 : passM + (car.stillS > 20 ? 14 : 34);
      if (isOncoming(car, side, roomM, passM)) continue;
      // Behind a Waymore that will wait for ever, some would rather see to it themselves.
      const isFetching = 'spec' in what && what.barredS > 0 && !canRam(what) && canRam(car);
      const isFull = side < -0.6 && car.stillS < 40 && isFullBeyond(car, what, gapM, passM);
      if (isFull && !isFetching) continue;
      car.sideTarget = side;
      car.passingM = isSlow ? passM * 2.4 : passM;
      return;
    }
  }

  /** Stuck for good: the last of the queue backs up and turns round, and then the next one can. */
  function giveUp(car: Car, obstacles: readonly Obstacle[]): void {
    const { path } = car;
    if (car.hurried || isWaiting(car) || isTurningRound(car)) return;
    const isBarred = car.barredS > BARRED_S + (car.id % 4);
    if (!isBarred && car.stillS < GIVE_UP_S + (car.id % GIVE_UP_SPREAD_S)) return;
    // Out of the middle first. It is holding up more people than anybody.
    if (path.kind === 'turn') {
      if (mayBack(car, 1, obstacles)) car.backM = Math.min(BACK_M, car.s + 1);
      return;
    }
    if (car.turn !== null && !hasExit(car, car.turn) && takeAnotherWay(car, car.turn)) return;
    // At the front of a queue for a light it is not stuck, only slow.
    if (car.blockedBy === null || car.blockedBy === 'junction') return;
    if (comeRound(car, path, obstacles)) return;
    if (mayBack(car, 2, obstacles)) car.backM = BACK_M;
    // Shut in from both sides. It says so, and whoever is behind may go round it.
    else if (isBarred && !canRam(car)) car.hazardsS = Math.max(car.hazardsS, 2);
  }

  /** The way it wanted is no use. Perhaps another one is. */
  function takeAnotherWay(car: Car, turn: Turn): boolean {
    if (car.route.length > 0) return false;
    const others = graph
      .turnsFrom(turn.from)
      .filter((one) => one !== turn && !graph.isDeadEnd(one.to) && hasExit(car, one));
    const other = others[Math.floor(random() * others.length)];
    if (other === undefined) return false;
    letGo(car);
    car.turn = other;
    car.then = chooseTurn(car, other.to);
    return true;
  }

  /** Gives back the turns it was let into and has not begun. */
  function letGo(car: Car): void {
    for (const ahead of [car.turn, car.then]) {
      if (ahead !== null && car.holds.includes(ahead)) release(car, ahead);
    }
  }

  /** Backwards off the beginning of a lane or a turn, and on to what came before it. */
  function backInto(car: Car, from: Segment): void {
    const before = car.trail.shift();
    if (before === undefined) return;
    if (car.then !== null && car.holds.includes(car.then)) release(car, car.then);
    car.path = before;
    car.s += before.lengthM;
    if (from.kind === 'turn') {
      // Out of the junction again, and back to waiting for it.
      release(car, from);
      car.turn = from;
      car.then = chooseTurn(car, from.to);
      car.hasStopped = true;
    } else if (before.kind === 'turn') {
      car.then = car.turn;
      car.turn = before;
    }
  }

  /** Backwards, slowly, until there is room to go another way. */
  function backUp(car: Car, deltaS: number, obstacles: readonly Obstacle[]): void {
    car.stillS += deltaS;
    car.speedMps = 0;
    car.accelMps2 = 0;
    car.blockedS = 0;
    const isBacking = car.backM > BACK_REST_M && mayBack(car, 0.7, obstacles);
    if (isBacking) {
      const moved = BACK_MPS * deltaS;
      car.backM = Math.max(BACK_REST_M, car.backM - moved);
      car.s -= moved;
      if (car.s < 0) backInto(car, car.path);
      car.spinRad = (car.spinRad - moved / car.spec.wheelRadiusM) % (Math.PI * 2);
      // Back in behind what it was passing, once that is in front of it again.
      if (car.side !== 0 && !probe(car, 0, 4, obstacles) && !isAlongside(car, obstacles)) {
        car.passingM = 0;
        car.sideTarget = 0;
        const most = moved * LOCK;
        car.side += clamp(-car.side, -most, most);
        car.rearSide += clamp(-car.rearSide, -most, most);
      }
      if (car.backM > BACK_REST_M) return;
    }
    const { path } = car;
    if (path.kind === 'lane') {
      // Still in somebody's way out there: further back, to the end of the queue if it has to be.
      if (isOut(car) && mayBack(car, 1, obstacles)) {
        car.backM = BACK_M;
        return;
      }
      if (comeRound(car, path, obstacles)) return;
      // Whatever it backed away from is still there, even if it is nothing `hasExit` counts.
      if (!isOut(car) && car.turn !== null && takeAnotherWay(car, car.turn)) {
        car.backM = 0;
        car.stillS = 0;
        return;
      }
    }
    // Somebody is coming the other way. It waits a little for them, and then tries as it was.
    const waitS = car.barredS > 0 ? BARRED_S : GIVE_UP_S + GIVE_UP_SPREAD_S + ROUND_WAIT_S;
    if (car.stillS < waitS) return;
    car.backM = 0;
    car.stillS = 0;
  }

  /**
   * Whether it can go back a little without touching anybody. The tail stays in the lane, or in
   * the junction it has not cleared yet.
   */
  function mayBack(
    car: Car,
    byM: number,
    obstacles: readonly Obstacle[],
    but: Blocking | null = null,
  ): boolean {
    let leftM = car.s - byM - (car.spec.lengthM - car.spec.noseM + 1);
    let isOurs = car.path.kind === 'lane' || car.holds.includes(car.path);
    for (const old of car.trail) {
      if (leftM >= 0 || !isOurs) break;
      isOurs = old.kind === 'lane' || (old.joinM === undefined && car.holds.includes(old));
      leftM += old.lengthM;
    }
    if (leftM < 0 || !isOurs) return false;
    const x = car.x - Math.sin(car.headingRad) * byM;
    const z = car.z - Math.cos(car.headingRad) * byM;
    return isRoomFor(car, x, z, car.headingRad, obstacles, but, isOut(car) ? TIGHT_M : MARGIN_M);
  }

  /** Starts it back down the street, if there is a lane for that and room to turn. */
  function comeRound(car: Car, lane: Lane, obstacles: readonly Obstacle[]): boolean {
    const { spec } = car;
    // Anything long would need the whole crossing for it.
    if (spec.lengthM > 6.2) return false;
    // One at a time, or two of them would meet halfway round.
    if (cars.some((one) => isTurningRound(one) && Math.hypot(one.x - car.x, one.z - car.z) < 30)) {
      return false;
    }
    pointAlong(lane, car.s, front);
    beside.length = 0;
    graph.near(front.x, front.z, ROUND_WIDE_M, beside);
    for (const other of beside) {
      if (other.street !== lane.street || other.from !== lane.to || other.index > 0) continue;
      let joinM = 0;
      let nearestM = Infinity;
      for (let s = 0; s < other.lengthM; s += 1) {
        pointAlong(other, s, rear);
        const awayM = Math.hypot(rear.x - front.x, rear.z - front.z);
        if (awayM >= nearestM) continue;
        nearestM = awayM;
        joinM = s;
      }
      if (nearestM > ROUND_WIDE_M || joinM < 3) continue;
      if (joinM > other.lengthM - spec.lengthM - 6) continue;
      if (cars.some((one) => one !== car && isComing(one, other, joinM))) continue;
      const turn = turnRound(lane, car.s, other, joinM);
      if (!isClearRound(car, turn, obstacles)) continue;
      letGo(car);
      car.trail.length = 0;
      car.trail.push(lane);
      car.path = turn;
      car.s = 0;
      car.route.length = 0;
      car.turn = null;
      car.then = chooseTurn(car, other);
      car.sideTarget = 0;
      car.passingM = 0;
      car.backM = 0;
      car.stillS = 0;
      car.hasStopped = false;
      return true;
    }
    return false;
  }

  const isTurningRound = ({ path }: Car): boolean =>
    path.kind === 'turn' && path.joinM !== undefined;

  /** Whether somebody on that lane would get there while a car is still turning into it. */
  function isComing(one: Car, lane: Lane, joinM: number): boolean {
    if (one.path.kind === 'turn') return one.path.to === lane && joinM < ROUND_CLEAR_M;
    if (one.path !== lane) return false;
    const leftM = joinM - one.s;
    return leftM > 0 && leftM < (one.stillS > 3 ? STANDOFF_M : ROUND_CLEAR_M);
  }

  /** Drives the turn through in the mind first. */
  function isClearRound(car: Car, turn: Turn, obstacles: readonly Obstacle[]): boolean {
    const { spec } = car;
    const middle = spec.noseM - spec.lengthM / 2;
    const reach = spec.lengthM / 2 - spec.widthM / 2;
    for (let s = 1; s < turn.lengthM + spec.wheelBaseM; s += 1) {
      const over = s - turn.lengthM;
      if (over > 0) pointAlong(turn.to, (turn.joinM ?? 0) + over, front);
      else pointAlong(turn, s, front);
      const back = s - spec.wheelBaseM;
      if (back < 0) pointAlong(turn.from, (turn.leaveM ?? 0) + back, rear);
      else pointAlong(turn, back, rear);
      const heading = Math.atan2(front.x - rear.x, front.z - rear.z);
      const fx = Math.sin(heading);
      const fz = Math.cos(heading);
      const x = front.x + fx * middle;
      const z = front.z + fz * middle;
      if (!isRoomFor(car, x, z, heading, obstacles)) return false;
      for (const at of [-reach, 0, reach]) {
        if (drive.walls?.(x + fx * at, z + fz * at, spec.widthM / 2, pushed) === true) return false;
      }
    }
    return true;
  }

  /** Whether the car could stand there, with a little air round it. */
  function isRoomFor(
    car: Car,
    x: number,
    z: number,
    headingRad: number,
    obstacles: readonly Obstacle[],
    but: Blocking | null = null,
    marginM: number = MARGIN_M,
  ): boolean {
    const fx = Math.sin(headingRad);
    const fz = Math.cos(headingRad);
    const isHit = (atX: number, atZ: number, radiusM: number): boolean => {
      const along = Math.abs((atX - x) * fx + (atZ - z) * fz) - car.spec.lengthM / 2;
      const across = Math.abs((atZ - z) * fx - (atX - x) * fz) - car.spec.widthM / 2;
      return Math.hypot(Math.max(0, along), Math.max(0, across)) < radiusM + marginM;
    };
    for (const other of cars) {
      if (other === car || Math.hypot(other.x - x, other.z - z) > 16) continue;
      const radiusM = other.spec.widthM / 2;
      const end = other.spec.lengthM / 2 - radiusM;
      const steps = Math.max(1, Math.ceil((end * 2) / 1.2));
      for (let i = 0; i <= steps; i += 1) {
        const at = -end + (end * 2 * i) / steps;
        const atX = other.x + Math.sin(other.headingRad) * at;
        const atZ = other.z + Math.cos(other.headingRad) * at;
        if (isHit(atX, atZ, radiusM)) return false;
      }
    }
    return !obstacles.some(
      (thing) => (but === null || thing.blocking !== but) && isHit(thing.x, thing.z, thing.radiusM),
    );
  }

  /** Whether something is beside the car, or just behind it, in the strip it left to pass. */
  function isAlongside(car: Car, obstacles: readonly Obstacle[]): boolean {
    const isInStrip = (x: number, z: number, halfM: number, wideM: number): boolean => {
      const fx = Math.sin(car.headingRad);
      const fz = Math.cos(car.headingRad);
      const along = (x - car.x) * fx + (z - car.z) * fz;
      const reach = car.spec.lengthM / 2 + halfM;
      if (along > reach || along < -reach - 1) return false;
      const across = (z - car.z) * fx - (x - car.x) * fz + car.side;
      return Math.abs(across) < car.spec.widthM / 2 + wideM + 0.3;
    };
    return (
      cars.some(
        (other) =>
          other !== car &&
          isInStrip(other.x, other.z, other.spec.lengthM / 2, other.spec.widthM / 2),
      ) || obstacles.some((thing) => isInStrip(thing.x, thing.z, thing.radiusM, thing.radiusM))
    );
  }

  /** Whether a queue stands where the car would come back in, which would leave it out there
   *  facing the traffic. */
  function isFullBeyond(car: Car, what: Car | Obstacle, gapM: number, passM: number): boolean {
    const fx = Math.sin(car.headingRad);
    const fz = Math.cos(car.headingRad);
    return cars.some((other) => {
      if (other === car || other === what || other.speedMps > 2) return false;
      const dx = other.x - car.x;
      const dz = other.z - car.z;
      const along = dx * fx + dz * fz;
      if (along < gapM || along > passM + car.spec.lengthM + other.spec.lengthM / 2) return false;
      if (Math.sin(other.headingRad) * fx + Math.cos(other.headingRad) * fz < 0.5) return false;
      return Math.abs(dz * fx - dx * fz + car.side) < (car.spec.widthM + other.spec.widthM) / 2;
    });
  }

  /** Out on the side of whoever comes the other way. */
  const isOut = (car: Car): boolean => car.kind !== 'cyclist' && car.side < -OUT_M;

  function isOncoming(car: Car, side: number, withinM: number, passM: number): boolean {
    if (side > -OUT_M) return false;
    const fx = Math.sin(car.headingRad);
    const fz = Math.cos(car.headingRad);
    for (const other of cars) {
      if (other === car) continue;
      const dx = other.x - car.x;
      const dz = other.z - car.z;
      const along = dx * fx + dz * fz;
      if (along < 0 || along > withinM) continue;
      // Turning round into that very lane. It is about to be somebody coming the other way.
      if (isTurningRound(other) && Math.hypot(dx, dz) < withinM) return true;
      // Stuck behind the same thing from the other end. Whoever has waited longest goes first,
      // or the two of them would be polite to each other for ever.
      if (along > passM + 4 && other.stillS > 3 && car.stillS > other.stillS) continue;
      if (Math.sin(other.headingRad) * fx + Math.cos(other.headingRad) * fz > -0.5) continue;
      const across = dx * -fz + dz * fx + car.side;
      if (Math.abs(across - side) < (car.spec.widthM + other.spec.widthM) / 2 + 0.3) return true;
    }
    return false;
  }

  function advance(car: Car, deltaS: number): void {
    const before = car.speedMps;
    car.speedMps = Math.max(0, before + car.accelMps2 * deltaS);
    if (car.speedMps < 0.06 && car.accelMps2 <= 0) car.speedMps = 0;
    const moved = ((before + car.speedMps) / 2) * deltaS;
    car.stillS = car.speedMps < 0.35 ? car.stillS + deltaS : 0;
    car.s += moved;
    car.spinRad = (car.spinRad + moved / car.spec.wheelRadiusM) % (Math.PI * 2);

    while (car.s > car.path.lengthM) {
      const over: Segment = car.path;
      const next: Segment | null = over.kind === 'lane' ? car.turn : over.to;
      if (next === null) {
        car.done = true;
        car.s = over.lengthM;
        break;
      }
      car.s -= over.lengthM;
      if (over.kind === 'turn') car.s += over.joinM ?? 0;
      car.trail.unshift(over);
      if (car.trail.length > 4) car.trail.pop();
      car.path = next;
      if (next.kind === 'lane') {
        car.turn = car.then?.from === next ? car.then : chooseTurn(car, next);
        car.then = car.turn === null ? null : chooseTurn(car, car.turn.to);
      } else {
        car.hasStopped = false;
        enter(car, next);
      }
    }
    if (car.holds.length > 0) clearBehind(car);

    // Sideways only as fast as it goes forward, or it would slide like a drawer.
    const most = moved * slant(car);
    const drift = clamp(car.sideTarget - car.side, -most, most);
    car.side += drift;
    if (car.isChangingLane && Math.abs(car.side - car.sideTarget) < 0.05)
      car.isChangingLane = false;
    car.rearSide += (car.side - car.rearSide) * Math.min(1, moved / car.spec.wheelBaseM);
    const wear = Math.min(1, moved / 5);
    car.offX -= car.offX * wear;
    car.offZ -= car.offZ * wear;
    car.offRad -= car.offRad * wear;
  }

  function pointBehind(car: Car, backM: number, out: PathPoint): void {
    let left = car.s - backM;
    let path = car.path;
    for (const old of car.trail) {
      const joinM = old.kind === 'turn' ? (old.joinM ?? 0) : 0;
      if (left >= joinM) break;
      left += (path.kind === 'turn' ? (path.leaveM ?? old.lengthM) : old.lengthM) - joinM;
      path = old;
    }
    pointAlong(path, left, out);
  }

  function pose(car: Car, deltaS: number): void {
    const { spec } = car;
    pointAlong(car.path, car.s, front);
    // Taken as if it were longer, a bicycle rounds a kink in the line instead of snapping to it.
    pointBehind(car, Math.max(2.4, spec.wheelBaseM), rear);
    let dx = front.x - rear.x;
    let dz = front.z - rear.z;
    let run = Math.hypot(dx, dz) || 1;
    const rightX = -dz / run;
    const rightZ = dx / run;
    front.x += rightX * car.side;
    front.z += rightZ * car.side;
    rear.x += rightX * car.rearSide;
    rear.z += rightZ * car.rearSide;
    dx = front.x - rear.x;
    dz = front.z - rear.z;
    run = Math.hypot(dx, dz) || 1;
    const heading = Math.atan2(dx, dz);
    const turned = wrap(heading + car.offRad - car.headingRad);
    // The middle of the body, which is not the middle of the wheels on anything with a long nose.
    const middle = spec.noseM - spec.lengthM / 2;
    car.x = front.x + (dx / run) * middle + car.offX;
    car.z = front.z + (dz / run) * middle + car.offZ;
    car.headingRad = wrap(heading + car.offRad);
    layOn(car, front.x + car.offX, front.z + car.offZ, front.y, run, deltaS);
    const frontY = front.y + car.frontUpM;
    const rise = (frontY - rear.y - car.rearUpM) / run;
    car.y = frontY + rise * middle;
    if (deltaS <= 0) {
      car.pitchRad = -Math.atan(rise);
      return;
    }
    const turnRate = turned / deltaS;
    const ease = 1 - Math.exp(-deltaS * 7);
    // Nose down under the brakes, and leaning out of the corner, on top of the hill.
    const dive = clamp(car.accelMps2 * -0.008, -0.02, 0.045) * (car.speedMps > 0.2 ? 1 : 0);
    car.pitchRad += (-Math.atan(rise) - car.pitchRad) * (1 - Math.exp(-deltaS * 16));
    car.diveRad += (dive - car.diveRad) * ease;
    const lean = clamp(turnRate * car.speedMps * 0.011, -0.055, 0.055);
    const isBike = car.kind === 'cyclist' || car.kind === 'motorbike';
    car.rollRad += ((isBike ? -lean * 4.5 : lean) - car.rollRad) * ease;
    if (car.speedMps > 0.4) {
      const steer = clamp(Math.atan((turnRate * spec.wheelBaseM) / car.speedMps), -0.6, 0.6);
      car.steerRad += (steer - car.steerRad) * ease;
    }
  }

  /**
   * Finds the road under all four wheels, as so much over or under the line: that barely changes
   * from one metre to the next, so it can be smoothed without the car trailing the hill.
   */
  function layOn(car: Car, x: number, z: number, lineY: number, run: number, deltaS: number): void {
    const { ground } = drive;
    if (ground === null) return;
    const fx = Math.sin(car.headingRad);
    const fz = Math.cos(car.headingRad);
    const track = car.kind === 'cyclist' ? 0 : car.spec.trackM;
    const ease = deltaS <= 0 ? 1 : 1 - Math.exp(-deltaS * 14);
    const slope = (lineY - rear.y) / run;
    let bank = 0;
    for (const isRear of [false, true]) {
      const back = isRear ? run : 0;
      const line = lineY - slope * back;
      const atX = x - fx * back;
      const atZ = z - fz * back;
      let left = ground(atX + fz * track, atZ - fx * track);
      let right = track === 0 ? left : ground(atX - fz * track, atZ + fx * track);
      // Close to a house the map gives its roof for the wheels on that side: the road goes on under
      // them the way it comes from the other side.
      if (track > 0 && left !== null && right !== null) {
        const isLeftRoof = left - line > OTHER_ROAD_M;
        if (isLeftRoof !== right - line > OTHER_ROAD_M) {
          const side = isLeftRoof ? -2 * track : 2 * track;
          const near = isLeftRoof ? right : left;
          const further = ground(atX + fz * side, atZ - fx * side) ?? near;
          const under = near + clamp((near - further) / track, -MOST_BANK, MOST_BANK) * track * 2;
          if (isLeftRoof) left = under;
          else right = under;
        }
      }
      let up = 0;
      if (left !== null && right !== null) {
        const over = (left + right) / 2 - line;
        if (Math.abs(over) < OTHER_ROAD_M) {
          up = over;
          if (track > 0) bank += (left - right) / (track * 4);
        }
      }
      if (isRear) car.rearUpM += (up - car.rearUpM) * ease;
      else car.frontUpM += (up - car.frontUpM) * ease;
    }
    car.bankRad += (Math.atan(clamp(bank, -MOST_BANK, MOST_BANK)) - car.bankRad) * ease;
  }

  /** The same for one that has left its line. */
  function layLoose(car: Car, deltaS: number): void {
    const { ground } = drive;
    if (ground === null) return;
    const fx = Math.sin(car.headingRad);
    const fz = Math.cos(car.headingRad);
    const half = car.spec.wheelBaseM / 2;
    const front = ground(car.x + fx * half, car.z + fz * half);
    const back = ground(car.x - fx * half, car.z - fz * half);
    if (front === null || back === null) return;
    const ease = 1 - Math.exp(-deltaS * 14);
    const track = car.kind === 'cyclist' ? 0 : car.spec.trackM;
    const left = ground(car.x + fz * track, car.z - fx * track);
    const right = ground(car.x - fz * track, car.z + fx * track);
    if (track > 0 && left !== null && right !== null) {
      const bank = clamp((left - right) / (track * 2), -MOST_BANK, MOST_BANK);
      car.bankRad += (Math.atan(bank) - car.bankRad) * ease;
    }
    car.y += ((front + back) / 2 - car.y) * ease;
    const rise = clamp((front - back) / (half * 2), -0.5, 0.5);
    car.pitchRad += (-Math.atan(rise) - car.pitchRad) * ease;
  }

  function slide(car: Car, loose: Loose, deltaS: number): void {
    const speed = Math.hypot(loose.vx, loose.vz);
    if (speed > 0) {
      const slower = Math.max(0, speed - FRICTION_MPS2 * deltaS) / speed;
      loose.vx *= slower;
      loose.vz *= slower;
      loose.spin *= slower;
      car.x += loose.vx * deltaS;
      car.z += loose.vz * deltaS;
      car.headingRad = wrap(car.headingRad + loose.spin * deltaS);
      const fx = Math.sin(car.headingRad);
      const fz = Math.cos(car.headingRad);
      const half = car.spec.widthM / 2;
      const end = car.spec.lengthM / 2 - half;
      for (const at of [-end, 0, end]) {
        if (drive.walls?.(car.x + fx * at, car.z + fz * at, half, pushed) === true) {
          car.x = pushed.x - fx * at;
          car.z = pushed.z - fz * at;
          loose.vx *= 0.4;
          loose.vz *= 0.4;
        }
      }
      // What it slides into goes with it.
      for (const other of cars) {
        if (other === car || other.loose !== null || speed < 1) continue;
        const dx = other.x - car.x;
        const dz = other.z - car.z;
        const away = Math.hypot(dx, dz);
        if (away > 0.1 && away < (car.spec.lengthM + other.spec.lengthM) * 0.36) {
          drive.shove(other, (dx / away) * speed * 0.6, (dz / away) * speed * 0.6, 0.3);
          loose.vx *= 0.5;
          loose.vz *= 0.5;
        }
      }
      return;
    }
    loose.restS -= deltaS;
    if (loose.restS > 0) return;
    // Back to driving, from wherever on its line is nearest.
    const { x, z, headingRad } = car;
    let best = Infinity;
    let where = car.s;
    for (let s = Math.max(0, car.s - 8); s <= Math.min(car.path.lengthM, car.s + 12); s += 0.5) {
      pointAlong(car.path, s, front);
      const away = Math.hypot(front.x - x, front.z - z);
      if (away < best) {
        best = away;
        where = s;
      }
    }
    car.s = Math.min(car.path.lengthM, where + car.spec.lengthM / 2 - car.spec.noseM);
    car.loose = null;
    car.offX = 0;
    car.offZ = 0;
    car.offRad = 0;
    pose(car, 0);
    car.offX = x - car.x;
    car.offZ = z - car.z;
    car.offRad = wrap(headingRad - car.headingRad);
    car.x = x;
    car.z = z;
    car.headingRad = headingRad;
  }

  const drive: Drive = {
    cars,
    walls: null,
    ground: null,

    add(kind, lane, s, look, speedMps): Car {
      const spec = VEHICLES[kind];
      ids += 1;
      const car: Car = {
        ...createCar(ids, kind, look, lane),
        s,
        speedMps:
          speedMps ??
          Math.min(
            lane.speedMps * spec.pace * 0.8,
            Math.sqrt(3.2 * Math.max(0, lane.lengthM - s - 2)),
          ),
      };
      planTurns(car, lane);
      pose(car, 0);
      cars.push(car);
      return car;
    },

    changeLane(car, to, s): void {
      while (car.holds[0] !== undefined) release(car, car.holds[0]);
      pointAlong(car.path, car.s, front);
      pointAlong(to, s, rear);
      pointAlong(to, s + 1, pushedOn);
      const across =
        (front.z - rear.z) * (pushedOn.x - rear.x) - (front.x - rear.x) * (pushedOn.z - rear.z);
      car.path = to;
      car.s = s;
      car.trail.length = 0;
      car.side += across;
      car.rearSide += across;
      car.sideTarget = 0;
      car.passingM = 0;
      car.isChangingLane = true;
      car.hasStopped = false;
      planTurns(car, to);
    },

    remove(car): void {
      if (car.ram !== null) calmDown(car, car.ram);
      while (car.holds[0] !== undefined) release(car, car.holds[0]);
      const at = cars.indexOf(car);
      if (at >= 0) cars.splice(at, 1);
    },

    send(car, route): void {
      car.route = [...route];
      // Already let into a junction, it goes where it said it would.
      if (car.path.kind === 'lane') {
        if (car.turn === null || !car.holds.includes(car.turn)) {
          planTurns(car, car.path);
          return;
        }
        if (car.route[0] === car.turn.to) car.route.shift();
      }
      if (car.then !== null && car.holds.includes(car.then)) {
        if (car.route[0] === car.then.to) car.route.shift();
      } else if (car.turn !== null) car.then = chooseTurn(car, car.turn.to);
    },

    clear(): void {
      for (const car of cars) if (car.ram !== null) calmDown(car, car.ram);
      cars.length = 0;
      inside.clear();
    },

    step(deltaS, elapsedS, obstacles): void {
      paying = cars.find((car) => car.hurried) ?? null;
      for (const car of cars) {
        car.pauseS = Math.max(0, car.pauseS - deltaS);
        car.hazardsS = Math.max(0, car.hazardsS - deltaS);
        car.pressedS = Math.max(0, car.pressedS - deltaS);
        if (car.loose !== null) {
          car.speedMps = 0;
          slide(car, car.loose, deltaS);
          layLoose(car, deltaS);
          continue;
        }
        if (car.done) continue;
        if (car.ram !== null) {
          ram(car, car.ram, deltaS, elapsedS, obstacles);
          continue;
        }
        if (car.backM > 0) {
          backUp(car, deltaS, obstacles);
          pose(car, deltaS);
          continue;
        }
        think(car, deltaS, elapsedS, obstacles);
        advance(car, deltaS);
        pose(car, deltaS);
      }
    },

    shove(car, vx, vz, spin): void {
      const light = 1.35 - Math.min(0.9, car.spec.lengthM * car.spec.widthM * 0.045);
      const loose = car.loose ?? { vx: 0, vz: 0, spin: 0, restS: 0 };
      loose.vx = vx * light;
      loose.vz = vz * light;
      loose.spin = spin * light;
      loose.restS = 9 + random() * 3;
      car.loose = loose;
      if (car.ram !== null) calmDown(car, car.ram);
      car.speedMps = 0;
      car.accelMps2 = 0;
      car.hazardsS = loose.restS + 3;
      car.backM = 0;
      car.passingM = 0;
      car.sideTarget = 0;
    },

    isFree(lane, s, kind, obstacles): boolean {
      const spec = VEHICLES[kind];
      if (s < spec.wheelBaseM + 1 || s > lane.lengthM - spec.noseM - 1) return false;
      pointAlong(lane, s - spec.wheelBaseM / 2, front);
      for (const other of cars) {
        const clear = (spec.lengthM + other.spec.lengthM) / 2 + 5;
        if (other.path === lane) {
          if (Math.abs(other.s - s) < clear + 4) return false;
        } else if (Math.hypot(other.x - front.x, other.z - front.z) < clear * 0.62) return false;
      }
      return obstacles.every(
        (thing) => Math.hypot(thing.x - front.x, thing.z - front.z) > spec.lengthM / 2 + 4,
      );
    },
  };
  return drive;
}

export function wrap(rad: number): number {
  const turn = Math.PI * 2;
  return rad - Math.round(rad / turn) * turn;
}
