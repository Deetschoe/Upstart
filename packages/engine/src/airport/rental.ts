/**
 * Karl rents cars. Whoever pays at the counter by the bags steps out to the kerb, where it stands,
 * and gets in. It may be left anywhere and driven on; out of sight for good it goes home by itself.
 *
 * Only where the world is the player's own: online a car belongs to the server.
 */

import { Mesh } from 'three';

import type { WorldFrame, WorldHost, WorldPose } from '../runtime/world-layer.js';
import { createMovingBlocker, placeBlocker } from '../traffic/contact.js';
import { createCar, type Car } from '../traffic/driving.js';
import { rideOf } from '../traffic/handling.js';
import type { Lane } from '../traffic/lanes.js';
import { doorsOf, follow } from '../traffic/taking.js';
import type { Blocker } from '../world/blockers.js';

import { drawRental } from './pickup-mesh.js';
import { Shape } from './shape.js';
import { FLOOR_Y } from './site.js';
import { turnOf, worldX, worldZ, type Terminal } from './terminals.js';

export const RENT_DOLLARS = 60;
/** At the kerb of a terminal, past the last of the bollards and of everybody who waits. */
export const RENTAL_BAY = Object.freeze({ a: -9.4, b: -33 });
/** From the door, and how far beside it somebody is set down. */
const REACH_M = 2.2;
const BESIDE_M = 0.7;
const NEAR_M = 6;
/** From paying to standing at the kerb it is dark for a moment. */
const WAIT_S = 8;
/** Left further off than this, it has had enough. */
const GONE_M = 420;

/** A car keeps a lane. This one has never been in any. */
const POINT = new Float32Array(1);
const NOWHERE: Lane = Object.freeze({
  kind: 'lane', id: -7, street: -7, from: -7, to: -7, speedMps: 0, kerbM: 0, passM: 0, index: 0,
  control: 'free', isHighway: false, phase: 0, lengthM: 0,
  xs: POINT, ys: POINT, zs: POINT, at: POINT, limits: POINT,
}); // prettier-ignore

const WELCOMES = [
  '"It is the last one. Bring back most of it."',
  '"No key. It knows who you are."',
  '"You declined the insurance. It has been told."',
] as const;

export interface Rental {
  /** Whether a car is to be had, or only the conversation. */
  readonly isOpen: boolean;
  /** Has it brought round to the kerb. The caller has been paid, and takes the player there. */
  rent(t: Terminal): WorldPose;
  update(frame: Readonly<WorldFrame>): void;
  prompt(): string | null;
  interact(): boolean;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  dispose(): void;
}

export function createRental(host: WorldHost): Rental {
  const blocker = createMovingBlocker();
  let mesh: Mesh | null = null;
  let car: Car | null = null;
  let isDriven = false;
  /** Paid for, and not yet sat in for the first time: how much longer it holds the door. */
  let waitS = 0;
  let isNear = false;
  let rented = 0;

  function build(): Mesh {
    const shape = new Shape(0, 0, 0);
    drawRental(shape);
    const made = new Mesh(shape.geometry(), host.materials.get('buildings'));
    made.name = 'airport-rental';
    made.rotation.order = 'YXZ';
    made.matrixAutoUpdate = false;
    made.castShadow = true;
    host.budget.addMergedStatic(made.name, made, 'the car from the counter');
    return made;
  }

  function place(): void {
    if (car === null || mesh === null) return;
    mesh.visible = true;
    mesh.position.set(car.x, car.y, car.z);
    mesh.rotation.set(car.pitchRad + car.diveRad, car.headingRad, car.bankRad + car.rollRad);
    mesh.updateMatrix();
    mesh.updateMatrixWorld(true);
    placeBlocker(blocker, car);
  }

  function leave(): void {
    car = null;
    isDriven = false;
    waitS = 0;
    isNear = false;
    if (mesh !== null) mesh.visible = false;
  }

  function sit(): boolean {
    const mine = car;
    if (mine === null || isDriven || host.mayLend !== true) return false;
    const ride = rideOf(mine, {
      isOpen: false,
      follow: (pose) => {
        if (car !== mine) return;
        follow(mine, pose);
        place();
      },
      giveBack: () => {
        if (car === mine) isDriven = false;
      },
      forget: () => {
        if (car === mine) leave();
      },
    });
    if (ride === null || host.lend?.(ride) !== true) return false;
    isDriven = true;
    waitS = 0;
    isNear = false;
    return true;
  }

  return {
    get isOpen() {
      // The one it is still sitting in cannot be fetched from under it.
      return host.mayLend === true && !isDriven;
    },
    rent(t) {
      const headingRad = Math.PI + turnOf(t);
      const { a, b } = RENTAL_BAY;
      const next = createCar(-7, 'sedan', rented, NOWHERE);
      Object.assign(next, { x: worldX(t, a, b), y: FLOOR_Y, z: worldZ(t, a, b), headingRad });
      car = next;
      isDriven = false;
      waitS = WAIT_S;
      mesh ??= build();
      place();
      host.note(WELCOMES[rented % WELCOMES.length] ?? WELCOMES[0]);
      rented += 1;
      // The driver's side is the one away from the building.
      const [door] = doorsOf(next);
      const [cos, sin] = [Math.cos(headingRad), Math.sin(headingRad)];
      return {
        x: (door?.x ?? next.x) + cos * BESIDE_M,
        z: (door?.z ?? next.z) - sin * BESIDE_M,
        headingRad: headingRad - Math.PI / 2,
      };
    },
    update({ deltaS, player, world }) {
      isNear = false;
      if (car === null || isDriven) return;
      const { x, z, y, mode, alive, flying } = player;
      const away = Math.hypot(car.x - x, car.z - z);
      if (world !== 'city' || away > GONE_M || host.mayLend !== true) {
        leave();
        return;
      }
      if (mode !== 'onFoot' || !alive || flying || Math.abs(y - car.y) > 1.5) return;
      // Straight in, as soon as the player is out at the kerb.
      if (waitS > 0) {
        waitS -= deltaS;
        if (away < NEAR_M && sit()) return;
      }
      isNear = doorsOf(car).some((door) => Math.hypot(door.x - x, door.z - z) < REACH_M);
    },
    prompt: () => (isNear ? 'to drive on' : null),
    interact: () => isNear && sit(),
    collectBlockers(x, z, radiusM, out) {
      if (car === null || isDriven) return;
      const { minX, maxX, minZ, maxZ } = blocker;
      if (minX - radiusM < x && maxX + radiusM > x && minZ - radiusM < z && maxZ + radiusM > z) out.push(blocker);
    },
    dispose() {
      leave();
      if (mesh === null) return;
      host.budget.remove(mesh.name);
      mesh.geometry.dispose();
      mesh = null;
    },
  };
} // prettier-ignore
