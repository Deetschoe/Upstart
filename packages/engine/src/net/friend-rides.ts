/**
 * What friends drive, drawn where they drive it.
 *
 * In Online Mode nobody owns the cars: everybody has their own city with its own traffic, and a
 * van a friend took out of theirs does not exist in ours. So the room only says what kind of thing
 * they are in and which paint it has, and the one stream there is, the friend's own seat, says
 * where. The vehicle is that seat minus where the seat is in the vehicle, so the two cannot drift
 * apart. Left, it stays where it was left until they get into something else.
 *
 * A car friends share is known by its number instead, and may have four of them in it, or nobody:
 * see `car-seats.ts` in `@upstart/shared`. It moves with whoever is at its wheel and rolls out by
 * itself without anybody there, and all who are in it are where the car is, not where their own
 * stream says.
 *
 * Vehicles of the street are handed to the traffic, which draws them in the draw calls it has
 * anyway. Only the player's own model of car needs a mesh of its own.
 */

import {
  WHEEL,
  seatOf,
  type FriendRide,
  type FriendRideKind,
  type LocalPosition,
  type PlayerId,
  type SharedCar,
  type WheelPose,
} from '@upstart/shared';
import { Euler, Group, Mesh, Quaternion, Vector3, type Object3D } from 'three';

import { clamp, wrapAngle } from '../core/math.js';
import type { MaterialRegistry } from '../render/materials.js';
import type { SceneBudget } from '../render/scene-budget.js';
import { createCar, type Car } from '../traffic/driving.js';
import { STREET_SADDLE } from '../traffic/handling.js';
import type { Lane } from '../traffic/lanes.js';
import type { VehicleKind } from '../traffic/vehicles.js';
import { createCarMesh, type CarMesh } from '../vehicle/car-mesh.js';
import { createRiderPose, type RiderPose } from '../vehicle/rider-pose.js';
import { createSeatPose, type SeatPose } from '../vehicle/seat-fit.js';
import { bodyAt, cabinAt, isCarKind } from '../vehicle/seats.js';
import { createRollOut, type IsClear, type RollOut } from './roll-out.js';

/** Moved further than this in one frame, nobody drove there. */
const JUMP_M = 8;
/** Slower than this the direction of travel says nothing about the front wheels. */
const STEERS_FROM_MPS = 0.8;
const MOST_STEER_RAD = 0.6;
/** Further off, a car of the player's own model is a dot that costs three draw calls. */
const DRAWN_WITHIN_M = 220;
/** Turns of the crank for one of the wheel, as in `bike.ts`. */
const CRANK_RATIO = 0.36;
/** How fast the speed shown on the brake lights follows the speed there was. */
const SPEED_EASE = 8;
/**
 * A shared car runs on at the speed its driver sent and is drawn to where the stream has it, per
 * second. Messages come early and late by some hundredths, which is a hand's breadth at speed:
 * from the pavement nobody sees it, and from the back seat it is the whole city that shakes.
 */
const PULL = 6;
const TURN = 18;

const NONE = new Float32Array(0);
/** They drive on no lane of ours, and a car has to be on something. */
export const NOWHERE: Lane = Object.freeze({
  kind: 'lane',
  id: -1,
  street: -1,
  from: -1,
  to: -1,
  speedMps: 0,
  kerbM: 0,
  passM: 0,
  index: 0,
  control: 'free',
  isHighway: false,
  phase: 0,
  xs: NONE,
  ys: NONE,
  zs: NONE,
  at: NONE,
  lengthM: 0,
  limits: NONE,
});

interface Rotation {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
}

/** The car that is the player's own to move, whoever else is in it. */
export interface HostedCar {
  readonly id: number;
  /** Where its body is. */
  readonly frame: Object3D;
}

/** Where a body in a seat goes. */
export interface SeatPlace {
  readonly position: Vector3;
  readonly rotation: Quaternion;
}

/** A ride with somebody in it, and where it is. */
export interface Seated {
  readonly kind: FriendRide['kind'];
  readonly x: number;
  readonly z: number;
}

export interface FriendRides {
  /** Those the traffic draws. The same array until one comes or goes. */
  readonly drawn: readonly Car[];
  /** Those it drives around, and nobody walks through. */
  readonly solid: readonly Car[];
  /** What they are in from now on. `null` is on foot: what they had stays where it is. */
  setRide(playerId: PlayerId, ride: FriendRide | null): void;
  /** What they are sitting in, `null` for whoever has not been seen in anything. */
  rideOf(playerId: PlayerId): Seated | null;
  /** Where their seat is this frame, while they are in it, and how fast that is going. */
  follow(
    playerId: PlayerId,
    seat: LocalPosition,
    rotation: Rotation,
    deltaS: number,
    velocity?: LocalPosition,
  ): void;
  /** After all of those: the shared cars nobody moved, on to where they come to rest. */
  roll(deltaS: number): void;
  /** Who sits in which car, all of it, and which of them the player moves. */
  setCars(cars: readonly SharedCar[], hosted: HostedCar | null): void;
  /** Where a friend sits in a shared car this frame, `null` for one who does not. */
  placeOf(playerId: PlayerId): SeatPlace | null;
  /** The body of a shared car on this screen, `null` until it has been seen. */
  bodyOf(carId: number): FriendBody | null;
  /** Hands on the wheel or the bars. After the clip, with the body at the seat. */
  hold(playerId: PlayerId, rider: Object3D): void;
  /** Once a frame, after everybody has moved. */
  update(watcher: LocalPosition): void;
  /** Nobody is drawn there any more, or not sitting. */
  release(playerId: PlayerId): void;
  /** They have gone home, and what they left goes with them. */
  forget(playerId: PlayerId): void;
  dispose(): void;
}

export interface FriendBody {
  readonly frame: Object3D;
  readonly speedMps: number;
  /** As the street has it. The traffic goes on drawing this one while the player drives it. */
  readonly car: Car;
}

/** Cars roll on this ground, and not through these walls. */
export interface RollingGround {
  readonly heightAt: (x: number, z: number, nearY: number) => number;
  readonly isClear: (car: Car) => IsClear;
}

export interface FriendRidesOptions {
  readonly scene: Object3D;
  readonly budget: SceneBudget;
  readonly materials: MaterialRegistry;
  readonly ground: RollingGround;
}

interface Ride {
  readonly said: FriendRide;
  readonly seat: { readonly x: number; readonly y: number; readonly z: number };
  /** Where it is, whoever draws it. For the hands and feet. */
  readonly frame: Object3D;
  readonly car: Car;
  readonly mesh: CarMesh | null;
  readonly wheelBaseM: number;
  readonly wheelRadiusM: number;
  /** Not on any street until somebody has been seen in it. */
  isSeen: boolean;
  headingRad: number;
  speedMps: number;
  steerRad: number;
  spinRad: number;
  /** Whose stream moved it last. After they have got out it goes on until they are seen to. */
  movedBy: PlayerId | null;
  isMoved: boolean;
  /** What it rolls out from, and how far it has got. */
  letGoAt: WheelPose | null;
  rollOut: RollOut | null;
}

/**
 * The player's own bicycle is drawn as one of the street's: it is two wheels and a frame either
 * way, and those the traffic already knows how to draw.
 */
const streetKind = (kind: FriendRideKind): VehicleKind =>
  // A sedan is as large as the player's own car, for whoever has to stop for it.
  kind === 'bike' ? 'cyclist' : kind === 'car' ? 'sedan' : kind;

function seatIn(kind: FriendRideKind): Ride['seat'] {
  if (!isCarKind(kind)) return { x: 0, y: STREET_SADDLE.y, z: STREET_SADDLE.z };
  return bodyAt(kind, WHEEL);
}

/** Shared cars are kept beside those of one friend each, whose numbers start at nought. */
const keyOf = (carId: number): number => -carId;

const isSamePose = (a: WheelPose | null, b: WheelPose | null): boolean =>
  a === b || (a !== null && b !== null && a.x === b.x && a.z === b.z && a.speedMps === b.speedMps);

export function createFriendRides(options: FriendRidesOptions): FriendRides {
  const { scene, budget, materials, ground } = options;
  /** By player, or by {@link keyOf} of a shared car. */
  const rides = new Map<number, Ride>();
  let shared: readonly SharedCar[] = [];
  let hosted: HostedCar | null = null;
  const poses = new Map<PlayerId, { readonly rider: RiderPose; readonly seat: SeatPose }>();
  let drawn: readonly Car[] = [];
  let solid: readonly Car[] = [];
  /** Hidden and used again: their geometry belongs to the budget until the game ends. */
  const freeMeshes: CarMesh[] = [];
  /** Counted down, so that none is ever taken for a car of the street. */
  let ids = 0;

  const facing = new Quaternion();
  const seat = new Vector3();
  const euler = new Euler(0, 0, 0, 'YXZ');
  const ahead = new Vector3();
  const turning = new Quaternion();
  const place: SeatPlace = { position: new Vector3(), rotation: new Quaternion() };

  function meshOfOurs(): CarMesh {
    const free = freeMeshes.pop();
    if (free !== undefined) return free;
    const mesh = createCarMesh(budget, materials);
    mesh.root.traverse((part) => {
      // The one shadow light is spent on the player's own things.
      if (part instanceof Mesh) part.castShadow = false;
    });
    mesh.setLamps(true);
    mesh.root.visible = false;
    scene.add(mesh.root);
    return mesh;
  }

  function build(said: FriendRide): Ride {
    const fresh = {
      said,
      seat: seatIn(said.kind),
      isSeen: false,
      headingRad: 0,
      speedMps: 0,
      steerRad: 0,
      spinRad: 0,
      movedBy: null,
      isMoved: false,
      letGoAt: null,
      rollOut: null,
    };
    ids -= 1;
    const car = createCar(ids, streetKind(said.kind), said.paint, NOWHERE);
    car.isTaken = true;
    if (said.kind === 'car') {
      const mesh = meshOfOurs();
      const { wheelRadiusM } = mesh;
      return { ...fresh, frame: mesh.root, car, mesh, wheelBaseM: 2.6, wheelRadiusM };
    }
    const { wheelBaseM, wheelRadiusM } = car.spec;
    return { ...fresh, frame: new Group(), car, mesh: null, wheelBaseM, wheelRadiusM };
  }

  function list(): void {
    const seen = [...rides.values()].filter(({ isSeen }) => isSeen);
    // The one the player drives would be in its own way, and thrown out of itself every frame.
    const driven = hosted === null ? undefined : rides.get(keyOf(hosted.id));
    solid = seen.filter((ride) => ride !== driven).map(({ car }) => car);
    drawn = seen.filter(({ mesh }) => mesh === null).map(({ car }) => car);
  }

  function letGo(playerId: PlayerId): void {
    const pose = poses.get(playerId);
    pose?.rider.release();
    pose?.seat.release();
  }

  function scrap(key: number): void {
    const ride = rides.get(key);
    if (ride === undefined) return;
    rides.delete(key);
    if (ride.mesh !== null) {
      ride.mesh.root.visible = false;
      freeMeshes.push(ride.mesh);
    }
    list();
  }

  /** The whole vehicle to there, with the wheels turning as far as it went. */
  function move(ride: Ride, x: number, y: number, z: number, deltaS: number): void {
    const { frame, car, mesh } = ride;
    euler.setFromQuaternion(facing);
    const headingRad = euler.y;
    const alongM =
      (x - frame.position.x) * Math.sin(headingRad) + (z - frame.position.z) * Math.cos(headingRad);
    const isJump = !ride.isSeen || Math.hypot(x - frame.position.x, z - frame.position.z) > JUMP_M;
    let accelMps2 = 0;
    if (isJump) {
      ride.speedMps = 0;
      ride.steerRad = 0;
    } else if (deltaS > 0) {
      const ease = Math.min(1, deltaS * SPEED_EASE);
      const speedMps = ride.speedMps + (alongM / deltaS - ride.speedMps) * ease;
      accelMps2 = (Math.abs(speedMps) - Math.abs(ride.speedMps)) / deltaS;
      ride.speedMps = speedMps;
      ride.spinRad = wrapAngle(ride.spinRad + alongM / ride.wheelRadiusM);
      // The front wheels point where a vehicle this long has to have pointed them to turn so.
      const turnedRad = wrapAngle(headingRad - ride.headingRad);
      const steerRad =
        Math.abs(speedMps) < STEERS_FROM_MPS
          ? 0
          : clamp(
              Math.atan((turnedRad / deltaS / speedMps) * ride.wheelBaseM),
              -MOST_STEER_RAD,
              MOST_STEER_RAD,
            );
      ride.steerRad += (steerRad - ride.steerRad) * ease;
    }
    ride.headingRad = headingRad;
    frame.position.set(x, y, z);
    frame.quaternion.copy(facing);
    frame.updateMatrixWorld();
    const isBike = car.kind === 'cyclist';
    car.x = x;
    car.y = y;
    car.z = z;
    car.headingRad = headingRad;
    car.pitchRad = euler.x;
    car.bankRad = euler.z;
    car.speedMps = ride.speedMps;
    car.accelMps2 = accelMps2;
    car.steerRad = ride.steerRad;
    car.spinRad = ride.spinRad;
    // Kept apart from the wheel: a wheel's angle that wraps would throw the cranks round.
    car.rearSpinRad = isBike
      ? wrapAngle(car.rearSpinRad + (isJump ? 0 : (alongM / ride.wheelRadiusM) * CRANK_RATIO))
      : ride.spinRad;
    mesh?.setWheelPose(-ride.steerRad, ride.spinRad);
    if (ride.isSeen) return;
    ride.isSeen = true;
    list();
  }

  /** A shared car towards where it should be, on from where it was at the speed it is going. */
  function draw(
    ride: Ride,
    x: number,
    y: number,
    z: number,
    velocity: LocalPosition,
    deltaS: number,
  ): void {
    const { frame } = ride;
    const { position, quaternion } = frame;
    const offM = Math.hypot(x - position.x, z - position.z);
    if (!ride.isSeen || offM > JUMP_M) {
      move(ride, x, y, z, deltaS);
      return;
    }
    const pull = 1 - Math.exp(-PULL * deltaS);
    const nextX = position.x + velocity.x * deltaS;
    const nextZ = position.z + velocity.z * deltaS;
    const shownX = nextX + (x - nextX) * pull;
    const shownZ = nextZ + (z - nextZ) * pull;
    // On a hill the height belongs to the place, and the place is not quite the stream's.
    ahead.set(0, 0, 1).applyQuaternion(facing);
    const flatSq = Math.max(0.1, ahead.x * ahead.x + ahead.z * ahead.z);
    const alongM = ((shownX - x) * ahead.x + (shownZ - z) * ahead.z) / flatSq;
    turning.copy(quaternion).slerp(facing, 1 - Math.exp(-TURN * deltaS));
    facing.copy(turning);
    move(ride, shownX, y + ahead.y * alongM, shownZ, deltaS);
  }

  /** The shared car whose driver this is, or was a moment ago on this screen. */
  function drivenBy(playerId: PlayerId): number | null {
    const at = shared.find(({ seats }) => seats[WHEEL] === playerId);
    if (at !== undefined) return at.id;
    return shared.find(({ id }) => rides.get(keyOf(id))?.movedBy === playerId)?.id ?? null;
  }

  const isShared = (playerId: PlayerId): boolean =>
    shared.some(({ keeper, seats }) => keeper === playerId || seats.includes(playerId));

  /** On the ground at both axles and both sides. */
  function rollTo(ride: Ride, rollOut: RollOut, deltaS: number): void {
    const { x, z, headingRad, speedMps } = rollOut;
    const nearY = ride.isSeen ? ride.frame.position.y : (ride.letGoAt?.y ?? 0) - ride.seat.y;
    const sin = Math.sin(headingRad);
    const cos = Math.cos(headingRad);
    const heightAt = (sideM: number, alongM: number): number => {
      const y = ground.heightAt(
        x + cos * sideM + sin * alongM,
        z - sin * sideM + cos * alongM,
        nearY,
      );
      return Number.isFinite(y) ? y : nearY;
    };
    const { wheelBaseM } = ride;
    const { trackM } = ride.car.spec;
    const [front, back] = [heightAt(0, wheelBaseM / 2), heightAt(0, -wheelBaseM / 2)];
    const [left, right] = [heightAt(trackM / 2, 0), heightAt(-trackM / 2, 0)];
    euler.set(Math.atan2(back - front, wheelBaseM), headingRad, Math.atan2(left - right, trackM));
    facing.setFromEuler(euler);
    const velocity = { x: sin * speedMps, y: 0, z: cos * speedMps };
    draw(ride, x, (front + back) / 2, z, velocity, deltaS);
  }

  function frameOf(carId: number): Object3D | null {
    if (carId === hosted?.id) return hosted.frame;
    const ride = rides.get(keyOf(carId));
    return ride?.isSeen === true ? ride.frame : null;
  }

  return {
    get drawn() {
      return drawn;
    },
    get solid() {
      return solid;
    },

    setRide(playerId, said): void {
      if (said === null || isShared(playerId)) return;
      const had = rides.get(playerId);
      if (had?.said.kind === said.kind && had.said.paint === said.paint) return;
      letGo(playerId);
      scrap(playerId);
      rides.set(playerId, build(said));
    },

    rideOf(playerId): Seated | null {
      const at = seatOf(shared, playerId);
      if (at !== null && at.car.id === hosted?.id) {
        const { x, z } = hosted.frame.position;
        return { kind: at.car.ride.kind, x, z };
      }
      const ride = rides.get(at === null ? playerId : keyOf(at.car.id));
      if (ride?.isSeen !== true) return null;
      return { kind: ride.said.kind, x: ride.car.x, z: ride.car.z };
    },

    follow(playerId, at, rotation, deltaS, velocity): void {
      const carId = drivenBy(playerId);
      if (carId !== null && carId === hosted?.id) return;
      const ride = rides.get(carId === null ? playerId : keyOf(carId));
      if (ride === undefined) return;
      facing.set(rotation.x, rotation.y, rotation.z, rotation.w);
      seat.set(ride.seat.x, ride.seat.y, ride.seat.z).applyQuaternion(facing);
      const x = at.x - seat.x;
      const y = at.y - seat.y;
      const z = at.z - seat.z;
      if (carId === null || velocity === undefined) {
        move(ride, x, y, z, deltaS);
        return;
      }
      ride.movedBy = playerId;
      ride.isMoved = true;
      ride.rollOut = null;
      ride.letGoAt = null;
      draw(ride, x, y, z, velocity, deltaS);
    },

    roll(deltaS): void {
      for (const { id, seats, at } of shared) {
        const ride = rides.get(keyOf(id));
        if (ride === undefined || id === hosted?.id) continue;
        const { isMoved } = ride;
        ride.isMoved = false;
        if (isMoved) continue;
        if (seats[WHEEL] !== ride.movedBy) ride.movedBy = null;
        const isDriven = seats[WHEEL] !== null && seats[WHEEL] === ride.movedBy;
        if (at !== null && !isDriven && !isSamePose(ride.letGoAt, at)) {
          ride.letGoAt = at;
          ride.rollOut = createRollOut(at, ride.seat, ground.isClear(ride.car));
          // Seen for the first time, it has long come to rest: its story was over before.
          if (!ride.isSeen) for (let i = 0; i < 200; i += 1) ride.rollOut.step(0.1);
        }
        const { rollOut } = ride;
        if (rollOut === null) continue;
        rollOut.step(deltaS);
        rollTo(ride, rollOut, deltaS);
      }
    },

    setCars(cars, host): void {
      const was = hosted;
      shared = cars;
      hosted = host;
      for (const key of [...rides.keys()]) {
        if (key < 0 && !cars.some(({ id }) => keyOf(id) === key)) scrap(key);
      }
      for (const { id, ride: said } of cars) {
        const key = keyOf(id);
        if (id === host?.id) {
          // The player's own model of car is there already, with the player's own hands on it.
          if (said.kind === 'car') scrap(key);
          continue;
        }
        const ride = rides.get(key) ?? build(said);
        rides.set(key, ride);
        if (was?.id !== id) continue;
        ride.letGoAt = null;
        ride.rollOut = null;
        // Out of the player's hands, on from exactly where they had it.
        const { position, quaternion } = was.frame;
        facing.copy(quaternion);
        move(ride, position.x, position.y, position.z, 0);
      }
      for (const playerId of [...rides.keys()]) {
        if (playerId >= 0 && isShared(playerId)) {
          letGo(playerId);
          scrap(playerId);
        }
      }
      if (was?.id !== host?.id) list();
    },

    placeOf(playerId): SeatPlace | null {
      const at = seatOf(shared, playerId);
      if (at === null || !isCarKind(at.car.ride.kind)) return null;
      const frame = frameOf(at.car.id);
      if (frame === null) return null;
      const { x, y, z } = bodyAt(at.car.ride.kind, at.seat);
      place.rotation.copy(frame.quaternion);
      place.position.set(x, y, z).applyQuaternion(frame.quaternion).add(frame.position);
      return place;
    },

    bodyOf(carId): FriendBody | null {
      const ride = rides.get(keyOf(carId));
      return ride?.isSeen === true ? ride : null;
    },

    hold(playerId, rider): void {
      const at = seatOf(shared, playerId);
      const ride = rides.get(at === null ? playerId : keyOf(at.car.id));
      const frame = at === null ? (ride?.isSeen === true ? ride.frame : null) : frameOf(at.car.id);
      const kind = at?.car.ride.kind ?? ride?.said.kind;
      if (frame === null || kind === undefined) return;
      let pose = poses.get(playerId);
      if (pose === undefined) {
        pose = { rider: createRiderPose(), seat: createSeatPose() };
        poses.set(playerId, pose);
      }
      if (isCarKind(kind)) pose.seat.hold(rider, frame, cabinAt(kind, at?.seat ?? WHEEL));
      else pose.rider.hold(rider, frame, ride?.car.rearSpinRad ?? 0, STREET_SADDLE.fit);
    },

    update({ x, z }): void {
      for (const { mesh, isSeen } of rides.values()) {
        if (mesh === null) continue;
        const { position } = mesh.root;
        mesh.root.visible = isSeen && Math.hypot(position.x - x, position.z - z) < DRAWN_WITHIN_M;
      }
    },

    release: letGo,

    forget(playerId): void {
      letGo(playerId);
      poses.delete(playerId);
      scrap(playerId);
    },

    dispose(): void {
      for (const key of [...rides.keys()]) scrap(key);
      poses.clear();
    },
  };
}
