/**
 * What friends drive, drawn where they drive it.
 *
 * In Online Mode nobody owns the cars: everybody has their own city with its own traffic, and a
 * van a friend took out of theirs does not exist in ours. So the room only says what kind of thing
 * they are in and which paint it has, and the one stream there is, the friend's own seat, says
 * where. The vehicle is that seat minus where the seat is in the vehicle, so the two cannot drift
 * apart. Left, it stays where it was left until they get into something else.
 *
 * Vehicles of the street are handed to the traffic, which draws them in the draw calls it has
 * anyway. Only the player's own model of car needs a mesh of its own.
 */

import type { FriendRide, FriendRideKind, LocalPosition, PlayerId } from '@upstart/shared';
import { Euler, Group, Mesh, Quaternion, Vector3, type Object3D } from 'three';

import { clamp, wrapAngle } from '../core/math.js';
import type { MaterialRegistry } from '../render/materials.js';
import type { SceneBudget } from '../render/scene-budget.js';
import { createCar, type Car } from '../traffic/driving.js';
import { CABINS, STREET_SADDLE } from '../traffic/handling.js';
import type { Lane } from '../traffic/lanes.js';
import type { VehicleKind } from '../traffic/vehicles.js';
import { createCarMesh, type CarMesh } from '../vehicle/car-mesh.js';
import { createRiderPose, type RiderPose } from '../vehicle/rider-pose.js';
import { createSeatPose, OWN_CABIN, SEAT_HIP_Y_M, type SeatPose } from '../vehicle/seat-fit.js';
import { DRIVER_SEAT_OFFSET } from '../vehicle/vehicle.js';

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

const NONE = new Float32Array(0);
/** They drive on no lane of ours, and a car has to be on something. */
const NOWHERE: Lane = Object.freeze({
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
  /** Where their seat is this frame, while they are in it. */
  follow(playerId: PlayerId, seat: LocalPosition, rotation: Rotation, deltaS: number): void;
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

export interface FriendRidesOptions {
  readonly scene: Object3D;
  readonly budget: SceneBudget;
  readonly materials: MaterialRegistry;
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
}

/**
 * The player's own bicycle is drawn as one of the street's: it is two wheels and a frame either
 * way, and those the traffic already knows how to draw.
 */
const streetKind = (kind: FriendRideKind): VehicleKind =>
  // A sedan is as large as the player's own car, for whoever has to stop for it.
  kind === 'bike' ? 'cyclist' : kind === 'car' ? 'sedan' : kind;

function seatIn(kind: FriendRideKind): Ride['seat'] {
  if (kind === 'car') return DRIVER_SEAT_OFFSET;
  if (kind === 'bike' || kind === 'cyclist')
    return { x: 0, y: STREET_SADDLE.y, z: STREET_SADDLE.z };
  const { seatX, hipY, hipZ } = CABINS[kind];
  return { x: seatX, y: hipY - SEAT_HIP_Y_M, z: hipZ };
}

export function createFriendRides(options: FriendRidesOptions): FriendRides {
  const { scene, budget, materials } = options;
  const rides = new Map<PlayerId, Ride>();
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
    const shared = {
      said,
      seat: seatIn(said.kind),
      isSeen: false,
      headingRad: 0,
      speedMps: 0,
      steerRad: 0,
      spinRad: 0,
    };
    ids -= 1;
    const car = createCar(ids, streetKind(said.kind), said.paint, NOWHERE);
    car.isTaken = true;
    if (said.kind === 'car') {
      const mesh = meshOfOurs();
      const { wheelRadiusM } = mesh;
      return { ...shared, frame: mesh.root, car, mesh, wheelBaseM: 2.6, wheelRadiusM };
    }
    const { wheelBaseM, wheelRadiusM } = car.spec;
    return { ...shared, frame: new Group(), car, mesh: null, wheelBaseM, wheelRadiusM };
  }

  function list(): void {
    const seen = [...rides.values()].filter(({ isSeen }) => isSeen);
    solid = seen.map(({ car }) => car);
    drawn = seen.filter(({ mesh }) => mesh === null).map(({ car }) => car);
  }

  function letGo(playerId: PlayerId): void {
    const pose = poses.get(playerId);
    pose?.rider.release();
    pose?.seat.release();
  }

  function scrap(playerId: PlayerId): void {
    const ride = rides.get(playerId);
    if (ride === undefined) return;
    rides.delete(playerId);
    if (ride.mesh !== null) {
      ride.mesh.root.visible = false;
      freeMeshes.push(ride.mesh);
    }
    list();
  }

  return {
    get drawn() {
      return drawn;
    },
    get solid() {
      return solid;
    },

    setRide(playerId, said): void {
      if (said === null) return;
      const had = rides.get(playerId);
      if (had?.said.kind === said.kind && had.said.paint === said.paint) return;
      letGo(playerId);
      scrap(playerId);
      rides.set(playerId, build(said));
    },

    rideOf(playerId): Seated | null {
      const ride = rides.get(playerId);
      if (ride?.isSeen !== true) return null;
      return { kind: ride.said.kind, x: ride.car.x, z: ride.car.z };
    },

    follow(playerId, at, rotation, deltaS): void {
      const ride = rides.get(playerId);
      if (ride === undefined) return;
      const { frame, car, mesh } = ride;
      facing.set(rotation.x, rotation.y, rotation.z, rotation.w);
      seat.set(ride.seat.x, ride.seat.y, ride.seat.z).applyQuaternion(facing);
      const x = at.x - seat.x;
      const y = at.y - seat.y;
      const z = at.z - seat.z;
      euler.setFromQuaternion(facing);
      const headingRad = euler.y;
      const alongM =
        (x - frame.position.x) * Math.sin(headingRad) +
        (z - frame.position.z) * Math.cos(headingRad);
      const isJump =
        !ride.isSeen || Math.hypot(x - frame.position.x, z - frame.position.z) > JUMP_M;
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
    },

    hold(playerId, rider): void {
      const ride = rides.get(playerId);
      if (ride?.isSeen !== true) return;
      let pose = poses.get(playerId);
      if (pose === undefined) {
        pose = { rider: createRiderPose(), seat: createSeatPose() };
        poses.set(playerId, pose);
      }
      const { said, frame, car } = ride;
      if (said.kind === 'bike' || said.kind === 'cyclist')
        pose.rider.hold(rider, frame, car.rearSpinRad, STREET_SADDLE.fit);
      else pose.seat.hold(rider, frame, said.kind === 'car' ? OWN_CABIN : CABINS[said.kind]);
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
      for (const playerId of [...rides.keys()]) scrap(playerId);
      poses.clear();
    },
  };
}
