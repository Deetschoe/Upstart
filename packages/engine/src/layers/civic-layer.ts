/**
 * City Hall: its two doors in the street, the hall under the dome behind them, and Civic Center in
 * front (`civic/plaza.ts`). The hall is one room, whichever door is taken, so that friends who go in meet there.
 *
 * It is ten times the stone of a shop. So it is begun when somebody walks up to a door, a little
 * every frame, and the door only darkens once it is all there.
 */

import {
  Color,
  type DirectionalLight,
  type HemisphereLight,
  type Light,
  type Object3D,
  type PerspectiveCamera,
} from 'three';

import type { createHall, Hall, HallToy } from '../civic/hall.js';
import { HALL_DOORS, polkStepAt, vanNessApronAt, type HallDoor } from '../civic/hall-doors.js';
import { createPlaza } from '../civic/plaza.js';
import { staffPlaza } from '../civic/plaza-people.js';
import { createHallStreetDoors } from '../civic/street-door.js';
import { createDoorFade } from '../places/door-fade.js';
import { DOOR_W } from '../places/door-leaf.js';
import { DOORS, fromDoor } from '../places/doors.js';
import { freeSpot } from '../places/free-spot.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type { WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';

const OWNER = 'civic';
const ROOM_Y = -120;
/** As far as a room of a company keeps from the doors of the shops. */
const CLEAR_OF_SHOPS_M = 45;
const HALL_M = 38;
/** From the door to the lit shell over the far side of the dome, and nobody else's number. */
const INDOOR_FAR_M = 111;
const REACH_M = 2.1;
const FACING_RAD = 0.9;
const WALKING_MPS = 0.5;
const THROUGH_IN_M = 0.62;
const THROUGH_OUT_M = 1.15;
/** Far enough in for the camera to be in the hall behind him, and not in the wall. */
const INSIDE_M = 4.9;
const ALONG_RAD = -1.55;
/**
 * What is of the street. The hall lies under it, and in its dome one would look up at the city from
 * below. Much of it is drawn wherever the camera looks, too, and is more than the people in here.
 */
const OUTDOORS =
  /^(sf-|airport-|car-|traffic|trash-|sky-dome|sun-disc|clouds|stars|placed-buildings|street-life)/;
/** Frames between looking for more of it: the city goes on arriving in the meantime. */
const LOOK_AGAIN = 20;
/** A layer no camera has. Whether a mesh is `visible` is for whoever made it to say. */
const UNSEEN = 31;
/** On foot and this near, somebody may be about to go in. */
const BEGIN_M = 24;
const FORGET_M = 60;
/** Milliseconds of a frame for building: in passing, and once he is waiting for it. */
const PASSING_MS = 2;
const WAITING_MS = 7;

type Offer =
  | { readonly kind: 'enter'; readonly door: HallDoor }
  | { readonly kind: 'exit' }
  | { readonly kind: HallToy };

const turned = (rad: number): number => Math.atan2(Math.sin(rad), Math.cos(rad));

/** Below the door on Polk Street, or as near to that as the shops let it. */
export function hallOrigin(): { readonly x: number; readonly y: number; readonly z: number } {
  const [door] = HALL_DOORS;
  const foot = door ?? { x: 0, z: 0 };
  const steps = [0, 60, -60, 120, -120];
  for (const dx of steps) {
    for (const dz of steps) {
      const at = { x: foot.x + dx, y: ROOM_Y, z: foot.z + dz };
      const isClear = DOORS.every(
        ({ world, x, z }) =>
          world !== 'city' ||
          Math.hypot(
            Math.max(0, Math.abs(x - at.x) - HALL_M / 2),
            Math.max(0, at.z - z, z - at.z - HALL_M),
          ) > CLEAR_OF_SHOPS_M,
      );
      if (isClear) return at;
    }
  }
  return { x: foot.x, y: ROOM_Y, z: foot.z };
}

export function createCivicLayer(host: WorldHost): WorldLayer {
  const { scene, mixer } = host;
  const doors = createHallStreetDoors(host);
  const plaza = createPlaza(host);
  const crowd = staffPlaza();
  const fade = createDoorFade(host.container);
  const origin = hallOrigin();
  const indoorWarm = new Color(1, 0.985, 0.96);

  let raise: typeof createHall | null = null;
  let isAsked = false;
  let isGone = false;
  let hall: Hall | null = null;
  let isHallNight = false;
  let isReady = false;
  /** The door the player is in by, which is the one he comes out of. */
  let cameBy: HallDoor | null = null;
  /** He has pressed the button, or walked on, and the hall is not finished. */
  let waiting: { readonly door: HallDoor; readonly isWalking: boolean } | null = null;
  let offer: Offer | null = null;
  let isWalkingThrough = false;
  /** Who is about on this layer's behalf: those of the hall, those of the plaza, or nobody. */
  let staged: 'hall' | 'plaza' | null = null;
  let frameNow: WorldFrame | null = null;
  let farBefore: { readonly camera: PerspectiveCamera; readonly far: number } | null = null;
  let streetBefore: number | null = null;
  const unseen: Object3D[] = [];
  let lookedFrames = 0;

  const isNight = (): boolean => CITY_UNIFORMS.night.value > 0.5;

  function fetchCode(): void {
    if (isAsked) return;
    isAsked = true;
    import('../civic/hall.js')
      .then((module) => {
        if (!isGone) raise = module.createHall;
      })
      .catch((error: unknown) => {
        // Asked for again by whoever comes to the door next.
        isAsked = false;
        waiting = null;
        console.warn('[upstart] City Hall is closed.', error);
      });
  }

  function forgetHall(): void {
    hall?.dispose();
    hall = null;
    isReady = false;
  }

  function dismiss(): void {
    if (staged !== null) host.stage(OWNER, []);
    staged = null;
  }

  /** The people of the plaza, while the player is about there. */
  function peoplePlaza(frame: WorldFrame, isOutside: boolean): void {
    if (cameBy !== null) return;
    if (!isOutside || frame.world !== 'city' || !crowd.isNear(frame.player)) {
      dismiss();
      return;
    }
    if (staged === null) host.stage(OWNER, crowd.staged);
    staged = 'plaza';
    if (!frame.held) crowd.update(frame.deltaS);
  }

  function clear(): void {
    if (cameBy === null) return;
    cameBy = null;
    showOutdoors();
    dismiss();
    forgetHall();
  }

  /** A bit of the hall, while somebody is near enough to be on the way in. */
  function prepare(frame: WorldFrame): void {
    if (cameBy !== null) return;
    const { player } = frame;
    const awayM = Math.min(...HALL_DOORS.map(({ x, z }) => Math.hypot(x - player.x, z - player.z)));
    if (frame.world !== 'city' || awayM > FORGET_M) {
      waiting = null;
      if (hall !== null) forgetHall();
      return;
    }
    const mayEnter = player.mode === 'onFoot' && player.alive && !player.flying;
    if (hall === null && (awayM > BEGIN_M || !mayEnter)) return;
    fetchCode();
    if (raise === null) return;
    if (hall !== null && isHallNight !== isNight() && !fade.busy) forgetHall();
    if (hall === null) {
      isHallNight = isNight();
      hall = raise(host, origin, isHallNight);
    }
    if (!isReady) isReady = hall.build(waiting === null ? PASSING_MS : WAITING_MS);
    hall.show(false);
  }

  function hideOutdoors(): void {
    scene.traverse((thing) => {
      if (!OUTDOORS.test(thing.name) || !thing.layers.isEnabled(0)) return;
      thing.layers.set(UNSEEN);
      unseen.push(thing);
    });
  }

  function showOutdoors(): void {
    for (const thing of unseen) thing.layers.set(0);
    unseen.length = 0;
  }

  // -- Light -------------------------------------------------------------------------------------

  function lightRoom(frame: WorldFrame | null): void {
    const street = scene.getObjectByName('street-light') as Light | undefined;
    if (cameBy === null || frame === null) {
      if (streetBefore !== null && street !== undefined) street.intensity = streetBefore;
      streetBefore = null;
      if (farBefore !== null && farBefore.camera.far === INDOOR_FAR_M) {
        farBefore.camera.far = farBefore.far;
        farBefore.camera.updateProjectionMatrix();
      }
      farBefore = null;
      return;
    }
    // The sky sets these again on every frame out of doors, so there is nothing to put back.
    const sun = scene.getObjectByName('sun') as DirectionalLight | undefined;
    const sky = scene.getObjectByName('sky-fill') as HemisphereLight | undefined;
    if (sky !== undefined) {
      sky.intensity = 2.55;
      sky.color.copy(indoorWarm);
      sky.groundColor.setRGB(0.8, 0.74, 0.68);
    }
    if (sun !== undefined) {
      sun.intensity = 0.7;
      sun.color.copy(indoorWarm);
    }
    if (street !== undefined) {
      streetBefore ??= street.intensity;
      street.intensity = 0;
    }
    const { camera } = frame;
    if (!frame.detached && camera.far !== INDOOR_FAR_M) {
      farBefore = { camera, far: camera.far };
      camera.far = INDOOR_FAR_M;
      camera.updateProjectionMatrix();
    }
  }

  // -- Going in and out --------------------------------------------------------------------------

  function go(isWalking: boolean, atDark: (frame: WorldFrame) => void): void {
    isWalkingThrough = isWalking;
    if (!mixer.cue('shopBell')) mixer.doorChime();
    fade.run(() => {
      if (frameNow === null || !frameNow.player.alive || frameNow.player.mode !== 'onFoot') return;
      atDark(frameNow);
    });
  }

  const through = (frame: WorldFrame, turnRad: number) => ({
    headingRad: turned(frame.player.headingRad + turnRad),
    lookRad: turned(Math.atan2(frame.forwardX, frame.forwardZ) + turnRad),
  });
  const nearMiddle = (along: number): number => Math.min(0.5, Math.max(-0.5, along));

  function enter(door: HallDoor, isWalking: boolean): void {
    waiting = null;
    go(isWalking, (frame) => {
      if (hall === null || !isReady) return;
      const { along } = fromDoor(door, frame.player.x, frame.player.z);
      const facing = isWalking
        ? through(frame, -(door.headingRad + Math.PI))
        : { headingRad: 0, lookRad: 0 };
      cameBy = door;
      hall.show(true);
      hall.welcome();
      hideOutdoors();
      const x = isWalking ? nearMiddle(-along) : 0;
      host.movePlayer({ x: origin.x + x, z: origin.z + INSIDE_M, ...facing }, origin.y);
      staged = 'hall';
      host.stage(OWNER, hall.people);
    });
  }

  function leave(isWalking: boolean): void {
    go(isWalking, (frame) => {
      if (cameBy === null) return;
      const door = cameBy;
      const along = isWalking ? nearMiddle(origin.x - frame.player.x) : 0;
      const facing = isWalking
        ? through(frame, door.headingRad + Math.PI)
        : { headingRad: door.headingRad + ALONG_RAD, lookRad: door.headingRad + ALONG_RAD };
      clear();
      const ground = {
        ...(host.moversNear === undefined ? {} : { moversNear: host.moversNear.bind(host) }),
        streetAt: () => door.groundY,
      };
      host.movePlayer({
        ...freeSpot(door, along, frame.car, ground, doors.collectBlockers),
        ...facing,
      });
    });
  }

  function indoorOffer(frame: WorldFrame): Offer | null {
    if (hall === null) return null;
    const { player } = frame;
    const [x, y, z] = [player.x - origin.x, player.y - origin.y, player.z - origin.z];
    if (y < 2 && Math.abs(x) < DOOR_W && z < REACH_M) {
      const isWalkingOut =
        z < THROUGH_IN_M &&
        player.speedMps > WALKING_MPS &&
        Math.abs(turned(player.headingRad - Math.PI)) < FACING_RAD;
      if (isWalkingOut) leave(true);
      return { kind: 'exit' };
    }
    const toy = hall.offer(frame);
    return toy === null ? null : { kind: toy };
  }

  function outdoorOffer(frame: WorldFrame): Offer | null {
    const { player } = frame;
    if (frame.world !== 'city' || (host.room?.() ?? null) !== null) return null;
    const door = doors.nearest(player.x, player.z);
    if (door === null || Math.abs(player.y - door.groundY) > 1) return null;
    const { along, out } = fromDoor(door, player.x, player.z);
    if (out < -0.6 || Math.hypot(along, out) > REACH_M) return null;
    const isWalkingIn =
      doors.isOpen(door) &&
      out < THROUGH_OUT_M &&
      Math.abs(along) < DOOR_W / 2 &&
      player.speedMps > WALKING_MPS &&
      Math.abs(turned(player.headingRad - door.headingRad - Math.PI)) < FACING_RAD;
    if (isWalkingIn) ask(door, true);
    return { kind: 'enter', door };
  }

  /** Through the door, as soon as there is something behind it. */
  function ask(door: HallDoor, isWalking: boolean): void {
    if (isReady) enter(door, isWalking);
    else waiting = { door, isWalking };
  }

  function findOffer(frame: WorldFrame): Offer | null {
    const { alive, mode, flying } = frame.player;
    if (!alive || mode !== 'onFoot' || flying || frame.held || fade.busy) return null;
    const found = cameBy === null ? outdoorOffer(frame) : indoorOffer(frame);
    if (waiting === null) return found;
    // He has walked on. Otherwise nothing more is asked of him: the door is about to open.
    if (found?.kind !== 'enter') waiting = null;
    else if (isReady) enter(waiting.door, waiting.isWalking);
    return null;
  }

  function abandon(): void {
    waiting = null;
    clear();
  }

  return {
    id: OWNER,

    update(frame): void {
      frameNow = frame;
      const isMoved = fade.step(frame.held ? 0 : frame.deltaS);
      if (cameBy !== null) {
        // On the frame of a move the frame still says where, and how high, the player was.
        if (!isMoved) {
          lookedFrames += 1;
          if (lookedFrames % LOOK_AGAIN === 0) hideOutdoors();
          hall?.update(frame);
          if (hall?.isInside(frame) !== true) abandon();
        }
      }
      prepare(frame);
      lightRoom(frame);
      const isOutside = cameBy === null && (host.room?.() ?? null) === null;
      const isInRoom = (host.room?.() ?? null) !== null;
      plaza.update(frame, !isInRoom);
      peoplePlaza(frame, isOutside);
      doors.update(frame, { shown: isOutside && frame.world === 'city', night: isNight() });
      offer = isMoved ? null : findOffer(frame);
    },

    prompt(): string | null {
      switch (offer?.kind) {
        case 'enter':
          return 'to enter City Hall';
        case 'exit':
          return 'to go outside';
        case 'stamp':
          return 'to get a paper stamped';
        case 'confetti':
          return 'to throw confetti';
        case undefined:
          return null;
      }
    },

    interact(): boolean {
      if (offer === null || fade.busy || frameNow === null) return false;
      const { kind } = offer;
      if (kind === 'enter') ask(offer.door, false);
      else if (kind === 'exit') leave(false);
      else hall?.play(kind, frameNow);
      offer = null;
      return true;
    },

    collectBlockers(x, z, radiusM, out): void {
      if (cameBy !== null) return;
      doors.collectBlockers(x, z, radiusM, out);
      plaza.collectBlockers(x, z, radiusM, out);
    },
    landAt: (x, z) =>
      cameBy === null
        ? (doors.landAt(x, z) ?? polkStepAt(x, z) ?? vanNessApronAt(x, z) ?? plaza.landAt(x, z))
        : null,

    get room() {
      return cameBy === null ? null : (hall?.room ?? null);
    },
    get busy() {
      return fade.busy && !isWalkingThrough;
    },

    vacate(): void {
      fade.forget();
      abandon();
      dismiss();
      lightRoom(null);
      offer = null;
    },

    dispose(): void {
      isGone = true;
      fade.dispose();
      clear();
      dismiss();
      forgetHall();
      lightRoom(null);
      doors.dispose();
      plaza.dispose();
    },
  };
}
