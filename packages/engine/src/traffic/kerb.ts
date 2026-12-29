/**
 * The odd car standing at the kerb with nobody in it, where the street is wide enough for one.
 *
 * Few, because parking in San Francisco is a rumour.
 */

import type { Car, Drive, Obstacle } from './driving.js';
import { pointAlong, type Lane, type LaneGraph } from './lanes.js';
import type { Watcher } from './spawn.js';
import type { Taking } from './taking.js';
import { createStance } from '../vehicle/stance.js';
import { VEHICLES, type VehicleKind } from './vehicles.js';

const MOST = 3;
const EVERY_S = 0.6;
const WITHIN_M = 150;
const LEAVE_M = 190;
/** In plain sight they may only turn up this far off. */
const SEEN_M = 110;
/** From the middle of the lane to the kerb: a parked car, and one going past it. */
export const PARKING_KERB_M = 3.1;
const GUTTER_M = 0.1;
/** Nobody parks across a crossing. Hardly anybody. */
const CORNER_M = 13;
const APART_M = 9;
const KINDS: readonly VehicleKind[] = ['sedan', 'hatch', 'sedan', 'hatch', 'pickup'];

/** A painted space, and the way a car stands in it. */
export interface Space {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
}
/** Every other car looks for one of these first, and wants this much of it empty. */
const SPACE_SHARE = 0.5;
const SPACE_FREE_M = 3.4;

export interface Kerb {
  step(
    deltaS: number,
    watcher: Watcher,
    graph: LaneGraph,
    drive: Drive,
    obstacles: readonly Obstacle[],
  ): void;
}

export function createKerb(
  taking: Taking,
  isRoadAt: (x: number, z: number) => boolean,
  heightAt: (x: number, z: number) => number,
  random: () => number = Math.random,
  spacesNear: (x: number, z: number, withinM: number) => readonly Space[] = () => [],
): Kerb {
  const near: Lane[] = [];
  const at = { x: 0, y: 0, z: 0 };
  let inS = 0;
  let looks = 0;

  function tryOne(
    watcher: Watcher,
    graph: LaneGraph,
    drive: Drive,
    obstacles: readonly Obstacle[],
  ): void {
    near.length = 0;
    graph.near(watcher.x, watcher.z, WITHIN_M, near);
    const spaces = spacesNear(watcher.x, watcher.z, WITHIN_M);
    if (spaces.length > 0 && random() < SPACE_SHARE) {
      trySpace(spaces, watcher, drive, obstacles);
      return;
    }
    const roomy = near.filter(
      ({ index, kerbM, lengthM, speedMps }) =>
        index === 0 && kerbM >= PARKING_KERB_M && lengthM > CORNER_M * 2.5 && speedMps < 16,
    );
    const lane = roomy[Math.floor(random() * roomy.length)];
    const kind = KINDS[Math.floor(random() * KINDS.length)];
    if (lane === undefined || kind === undefined || graph.isDeadEnd(lane)) return;
    const s = CORNER_M + random() * (lane.lengthM - CORNER_M * 2);
    pointAlong(lane, s, at);
    const away = Math.hypot(at.x - watcher.x, at.z - watcher.z);
    if (away > WITHIN_M || away < 20) return;
    if (away < SEEN_M && watcher.sees(at.x, at.y + 1, at.z, 5)) return;
    if (!drive.isFree(lane, s, kind, obstacles)) return;
    if (taking.cars.some((car) => Math.hypot(car.x - at.x, car.z - at.z) < APART_M)) return;

    looks += 1;
    const car = drive.add(kind, lane, s, looks + Math.floor(random() * 90));
    drive.remove(car);
    const side = lane.kerbM - VEHICLES[kind].widthM / 2 - GUTTER_M;
    // Its right is where the kerb is.
    car.x -= Math.cos(car.headingRad) * side;
    car.z += Math.sin(car.headingRad) * side;
    if (!isRoadAt(car.x, car.z)) return;
    stand(car);
    taking.park(car);
  }

  /** Into the middle of a painted space, where the street has them. */
  function trySpace(
    spaces: readonly Space[],
    watcher: Watcher,
    drive: Drive,
    obstacles: readonly Obstacle[],
  ): void {
    const space = spaces[Math.floor(random() * spaces.length)];
    const kind = KINDS[Math.floor(random() * KINDS.length)];
    const [lane] = near;
    if (space === undefined || kind === undefined || lane === undefined) return;
    const { x, z, headingRad } = space;
    const away = Math.hypot(x - watcher.x, z - watcher.z);
    if (away < 20 || (away < SEEN_M && watcher.sees(x, heightAt(x, z) + 1, z, 5))) return;
    if (taking.cars.some((car) => Math.hypot(car.x - x, car.z - z) < APART_M)) return;
    if (obstacles.some((one) => Math.hypot(one.x - x, one.z - z) < SPACE_FREE_M + one.radiusM))
      return;
    if (!isRoadAt(x, z)) return;
    looks += 1;
    const car = drive.add(kind, lane, 0, looks + Math.floor(random() * 90));
    drive.remove(car);
    Object.assign(car, { x, z, headingRad });
    stand(car);
    taking.park(car);
  }

  /** On its four wheels, which the slope of the lane beside it says too little about. */
  function stand(car: Car): void {
    const { wheelBaseM, trackM } = car.spec;
    const stance = createStance({ halfBaseM: wheelBaseM / 2, halfTrackM: trackM }, heightAt);
    stance.settle(car.x, car.z, car.headingRad, 1);
    car.y = stance.y;
    car.pitchRad = -stance.pitchRad;
    car.bankRad = stance.rollRad;
  }

  return {
    step(deltaS, watcher, graph, drive, obstacles): void {
      inS -= deltaS;
      if (inS > 0) return;
      inS = EVERY_S;
      const parked = taking.cars.filter((car: Car) => taking.isLocked(car));
      for (const car of parked) {
        const away = Math.hypot(car.x - watcher.x, car.z - watcher.z);
        if (away > LEAVE_M) taking.forget(car);
      }
      if (parked.length < MOST) tryOne(watcher, graph, drive, obstacles);
    },
  };
}
