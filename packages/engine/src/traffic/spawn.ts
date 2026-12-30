/**
 * Where cars come from and where they go: always round a corner, never in front of somebody.
 *
 * Most turn up ahead of the player, because a street that fills up behind you is a street
 * nobody ever sees.
 */

import { MOST_DEFEATS, STANDING_MPS, type Blocking } from './anger.js';
import type { Car, Drive, Obstacle } from './driving.js';
import { pointAlong, type Lane, type LaneGraph } from './lanes.js';
import { findRoute, nearestLane } from './routes.js';
import { pickKind, VEHICLES, type VehicleKind } from './vehicles.js';

export interface Watcher {
  readonly x: number;
  readonly z: number;
  /** Where they are looking, on the ground. */
  readonly forwardX: number;
  readonly forwardZ: number;
  /** Whether something this size at a point could be on screen. */
  sees(x: number, y: number, z: number, radiusM: number): boolean;
}

/** Nothing turns up closer than this, even behind the camera. */
const NEAREST_M = 26;
/** In plain view a car may only appear at the end of the street, a few pixels tall. */
const SEEN_M = 150;
const FURTHEST_M = 185;
const LEAVE_M = 215;
/** Behind the camera there is less reason to keep one. */
const LEAVE_BEHIND_M = 105;
/** Wedged somewhere nobody is looking. */
const STUCK_S = 20;
/** At the end of the map, far enough off to go while somebody might be looking. */
const GONE_M = 60;
const REFRESH_M = 30;
const TRIES = 6;
/** How many of the new ones are on their way to wherever the player is looking. */
const COMING_SHARE = 0.75;
/** Where they are told to go: up the street, in front of the camera. */
const AHEAD_M = 45;

/** Coarse map of where streets are, for telling a car round the corner from one in view. */
const CELL_M = 4;
const CELLS = 110;
/** As far as that map goes. */
const REACH_M = (CELLS * CELL_M) / 2;
/** From the middle of the outer lane to the house fronts. */
const FRONTS_M = 9;
/** Two robotaxis do not turn up nearer to one another than this. */
const ROW_M = 14;

/** How often it looks whether somebody has blocked the street, in frames. */
const LOOK_EVERY = 45;
/** Standing in the same place for so many looks. Fewer, and it is only waiting at a corner. */
const STANDS_LOOKS = 3;
/** This far round it whoever turns up is somebody who can lose their temper. */
const TEMPERS_M = 120;

export interface Spawner {
  /** Fills the streets at once, for a world that has only just appeared. */
  fill(watcher: Watcher, count: number, obstacles: readonly Obstacle[]): void;
  /** One frame: takes away what nobody will miss and perhaps adds one. */
  step(
    watcher: Watcher,
    count: number,
    obstacles: readonly Obstacle[],
    keep: (car: Car) => boolean,
  ): void;
}

/** @param isRoadAt Whether that is open road. The lanes are a map, and a house may stand on it. */
export function createSpawner(
  graph: LaneGraph,
  drive: Drive,
  random: () => number = Math.random,
  isRoadAt: (x: number, z: number) => boolean = () => true,
): Spawner {
  const near: Lane[] = [];
  /** The part of each of those within reach. A freeway is miles of lane and a few yards of it. */
  const from: number[] = [];
  const until: number[] = [];
  let nearX = Infinity;
  let nearZ = Infinity;
  const point = { x: 0, y: 0, z: 0 };
  let looks = 0;
  /** What the player has left across the road, and for how many looks. */
  let barrier: Blocking | null = null;
  let stoodLooks = 0;
  let lookIn = 0;
  let barrierX = 0;
  let barrierZ = 0;
  /** 1 where there is open street, centred on `nearX`, `nearZ`. */
  const open = new Uint8Array(CELLS * CELLS);
  const cellOf = (at: number, middle: number): number =>
    Math.floor((at - middle) / CELL_M + CELLS / 2);

  function refresh(x: number, z: number): void {
    if (Math.hypot(x - nearX, z - nearZ) < REFRESH_M) return;
    nearX = x;
    nearZ = z;
    near.length = 0;
    graph.near(x, z, FURTHEST_M, near);
    open.fill(0);
    const wide = Math.ceil(FRONTS_M / CELL_M);
    from.length = 0;
    until.length = 0;
    for (const lane of near) {
      let first = lane.lengthM;
      let last = 0;
      for (let s = 0; s < lane.lengthM; s += CELL_M) {
        pointAlong(lane, s, point);
        const beyondM = Math.hypot(point.x - x, point.z - z) - REACH_M;
        if (beyondM > 0) {
          // No lane comes nearer faster than one runs along it.
          s += beyondM;
          continue;
        }
        first = Math.min(first, s);
        last = Math.max(last, s + CELL_M);
        const column = cellOf(point.x, x);
        const row = cellOf(point.z, z);
        for (let i = -wide; i <= wide; i += 1) {
          for (let j = -wide; j <= wide; j += 1) {
            if (column + i < 0 || column + i >= CELLS || row + j < 0 || row + j >= CELLS) continue;
            if (Math.hypot(i, j) * CELL_M <= FRONTS_M) open[(row + j) * CELLS + column + i] = 1;
          }
        }
      }
      from.push(first);
      until.push(Math.min(last, lane.lengthM));
    }
  }

  /** On screen, and not behind the houses. Taken from the streets: walls are where they are not. */
  function isInView(watcher: Watcher, x: number, y: number, z: number): boolean {
    if (!watcher.sees(x, y + 1, z, 6)) return false;
    const dx = x - watcher.x;
    const dz = z - watcher.z;
    const steps = Math.ceil(Math.hypot(dx, dz) / CELL_M);
    // The first few metres are the pavement or the yard the player is standing in.
    for (let step = 5; step < steps; step += 1) {
      const column = cellOf(watcher.x + (dx * step) / steps, nearX);
      const row = cellOf(watcher.z + (dz * step) / steps, nearZ);
      if (column < 0 || column >= CELLS || row < 0 || row >= CELLS) return true;
      if (open[row * CELLS + column] !== 1) return false;
    }
    return true;
  }

  /** Whether that is out in the lane, rather than along the kerb where cars are left. */
  function isInTheWay(at: Blocking): boolean {
    const place = nearestLane(graph, at.x, at.z, 6);
    if (place === null) return false;
    const { lane, s } = place;
    pointAlong(lane, Math.min(s, lane.lengthM - 1), point);
    const { x, z } = point;
    pointAlong(lane, Math.min(s, lane.lengthM - 1) + 1, point);
    const fx = point.x - x;
    const fz = point.z - z;
    const across = (at.z - z) * fx - (at.x - x) * fz;
    const cos = Math.abs(Math.sin(at.headingRad) * fx + Math.cos(at.headingRad) * fz);
    const reachM = at.halfWidthM * cos + at.halfLengthM * Math.sqrt(Math.max(0, 1 - cos * cos));
    return across - reachM < -0.6 && across < lane.kerbM;
  }

  function lookForBarrier(obstacles: readonly Obstacle[]): void {
    lookIn -= 1;
    if (lookIn > 0) return;
    lookIn = LOOK_EVERY;
    let found: Blocking | null = null;
    for (const { blocking } of obstacles) {
      if (blocking == null || blocking === found) continue;
      if (blocking.speedMps > STANDING_MPS || blocking.defeats >= MOST_DEFEATS) continue;
      if (isInTheWay(blocking)) found = blocking;
    }
    const isSame =
      found !== null && found === barrier && Math.hypot(found.x - barrierX, found.z - barrierZ) < 3;
    stoodLooks = isSame ? stoodLooks + 1 : 0;
    barrier = found;
    if (found === null) return;
    barrierX = found.x;
    barrierZ = found.z;
  }

  const isNearBarrier = (x: number, z: number): boolean =>
    barrier !== null &&
    stoodLooks >= STANDS_LOOKS &&
    Math.hypot(x - barrier.x, z - barrier.z) < TEMPERS_M;

  /** Sends it past the player, or the street in front of them stays empty for minutes. */
  function invite(watcher: Watcher, car: Car): void {
    const { path } = car;
    if (path.kind !== 'lane' || random() > COMING_SHARE) return;
    if (barrier !== null && isNearBarrier(car.x, car.z)) {
      const to = nearestLane(graph, barrier.x, barrier.z, 12);
      if (to !== null && to.lane !== path)
        drive.send(car, findRoute(graph, path, to.x, to.z, to.lane).lanes);
      return;
    }
    const there = nearestLane(
      graph,
      watcher.x + watcher.forwardX * AHEAD_M * random(),
      watcher.z + watcher.forwardZ * AHEAD_M * random(),
      45,
    );
    if (there === null || there.lane === path) return;
    drive.send(car, findRoute(graph, path, there.x, there.z, there.lane).lanes);
  }

  /** What may turn up here, keeping to a couple of big ones and at least half robotaxis. */
  function kindFor(lane: Lane, x: number, z: number): VehicleKind {
    const kind = pickKind(random(), lane.kerbM + lane.passM > 7);
    const already = drive.cars.filter((car) => car.kind === kind).length;
    const most = kind === 'bus' ? 2 : kind === 'truck' ? 2 : kind === 'cyclist' ? 3 : Infinity;
    const isLeft = already < most && !(kind === 'cyclist' && lane.speedMps > 12);
    if (isLeft && kind !== 'waymore') return kind;
    if (isNearBarrier(x, z)) return random() < 0.5 ? 'sedan' : 'hatch';
    // Three of them nose to tail look like a mistake.
    const isRow = drive.cars.some(
      (car) => car.kind === 'waymore' && Math.hypot(car.x - x, car.z - z) < ROW_M,
    );
    if (!isRow) return 'waymore';
    return random() < 0.5 ? 'sedan' : 'hatch';
  }

  /** @param how Out of sight for a world already running. In sight or anywhere to fill a new one. */
  function tryOne(
    watcher: Watcher,
    obstacles: readonly Obstacle[],
    how: 'hidden' | 'seen' | 'anywhere',
  ): boolean {
    const which = Math.floor(random() * near.length);
    const lane = near[which];
    // The highway looks after itself.
    if (lane === undefined || lane.isHighway || graph.isDeadEnd(lane)) return false;
    const first = from[which] ?? 0;
    const s = first + random() * Math.max(0, (until[which] ?? 0) - first);
    pointAlong(lane, s, point);
    const dx = point.x - watcher.x;
    const dz = point.z - watcher.z;
    const away = Math.hypot(dx, dz);
    if (away > FURTHEST_M) return false;
    if (how === 'hidden') {
      if (away < NEAREST_M) return false;
      if (away < SEEN_M && isInView(watcher, point.x, point.y, point.z)) return false;
      const isAhead = dx * watcher.forwardX + dz * watcher.forwardZ > away * -0.2;
      if (!isAhead && (away > LEAVE_BEHIND_M - 15 || random() < 0.75)) return false;
    } else if (away < 11 || away > SEEN_M) return false;
    else if (how === 'seen' && !isInView(watcher, point.x, point.y, point.z)) return false;
    const kind = kindFor(lane, point.x, point.z);
    if (!drive.isFree(lane, s, kind, obstacles) || !isRoadAt(point.x, point.z)) return false;
    pointAlong(lane, s - VEHICLES[kind].wheelBaseM, point);
    if (!isRoadAt(point.x, point.z)) return false;
    looks += 1;
    const car = drive.add(kind, lane, s, looks + Math.floor(random() * 90));
    if (how !== 'seen') invite(watcher, car);
    return true;
  }

  return {
    fill(watcher, count, obstacles): void {
      refresh(watcher.x, watcher.z);
      const inSight = drive.cars.length + Math.ceil((count - drive.cars.length) * 0.4);
      for (let i = 0; i < 900 && drive.cars.length < inSight; i += 1) {
        tryOne(watcher, obstacles, 'seen');
      }
      for (let i = 0; i < 700 && drive.cars.length < count; i += 1) {
        tryOne(watcher, obstacles, 'anywhere');
      }
    },

    step(watcher, count, obstacles, keep): void {
      refresh(watcher.x, watcher.z);
      lookForBarrier(obstacles);
      for (let i = drive.cars.length - 1; i >= 0; i -= 1) {
        const car = drive.cars[i];
        if (car === undefined || keep(car)) continue;
        const dx = car.x - watcher.x;
        const dz = car.z - watcher.z;
        const away = Math.hypot(dx, dz);
        const isBehind = dx * watcher.forwardX + dz * watcher.forwardZ < away * -0.25;
        // Nobody in that one to get cross. Out of sight it makes room for somebody who does.
        const isTooCalm = car.kind === 'waymore' && isNearBarrier(car.x, car.z);
        const isStuck = car.done || car.stillS > STUCK_S || isTooCalm;
        if (away < LEAVE_M && !isStuck && !(isBehind && away > LEAVE_BEHIND_M)) continue;
        if (away < NEAREST_M) continue;
        // The road ends there and the queue behind it does not. Far enough off, it just goes.
        if (car.done && away > GONE_M) {
          drive.remove(car);
          continue;
        }
        if (away < LEAVE_M && isInView(watcher, car.x, car.y, car.z)) continue;
        drive.remove(car);
      }
      for (let i = 0; i < TRIES && drive.cars.length < count; i += 1) {
        if (tryOne(watcher, obstacles, 'hidden')) return;
      }
    },
  };
}
