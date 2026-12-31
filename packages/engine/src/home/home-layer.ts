/**
 * Home: the street door with its keypad, the stairs, the flat on the third floor and the night
 * slept in it. The same place in both modes. Story Mode ends its day in the bed, and Online Mode
 * puts the player's own clock on to the morning.
 *
 * One room exists at a time, as with the companies, and nothing of it is left on the street.
 */

import { Mesh, Vector3 } from 'three';

import { roomOrigin } from '../career/companies-layer.js';
import type { BedKind, CareerDirector } from '../career/contract.js';
import { createIndoorLight } from '../career/indoor-light.js';
import type { Origin } from '../career/office-room.js';
import { utcMsToClockMinutes } from '../gameplay/city-clock.js';
import type { SavedStorage } from '../gameplay/saved-places.js';
import { createDoorFade } from '../places/door-fade.js';
import { DOOR_W, swing } from '../places/door-leaf.js';
import { fromDoor } from '../places/doors.js';
import { freeSpot } from '../places/free-spot.js';
import type { PlacePanel } from '../places/panel.js';
import type { Spot } from '../places/room-kit.js';
import { onFloor } from '../places/rooms.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type { Room, WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';
import { createSteam, type Steam } from '../valencia/steam.js';
import { wantedStars } from '../wanted/bus.js';
import { createFallingAsleep } from './falling-asleep.js';
import { HINGE } from './bathroom.js';
import {
  AT_MUSIC,
  AT_STOVE,
  AT_WINDOW,
  BEDSIDE,
  buildFlat,
  buildRecord,
  PILLOW,
  POT,
  RECORD,
} from './flat.js';
import { createKeypadPanel } from './keypad-panel.js';
import { createLofi } from './lofi.js';
import { createOwnClock, isBedtime } from './own-clock.js';
import { HOME_PIN } from './pin.js';
import { ACROSS_Z, armInFlat, BATH_DOOR, DOOR_X, FLAT_SIZE, INSIDE, SKIN_M } from './plan.js';
import { createStovePanel } from './stove-panel.js';
import { FRONT, HOME_DOOR } from './site.js';
import { playHomeSound } from './sounds.js';
import {
  buildStairs,
  FLAT_DOOR,
  STAIRS_IN,
  STAIRS_TOP,
  STREET_DOOR_X,
  TOP_M,
  type Stairs,
} from './stairs.js';
import { hourOf, type Hour } from './view.js';

/** Past the far end of the sky that is painted outside the window. */
const INDOOR_FAR_M = 62;
const REACH_M = 1.8;
/** The front of the house stands a little proud of its wall, which keeps people off it. */
const REACH_OUTSIDE_M = 2.5;
const FACING_RAD = 0.9;
const WALKING_MPS = 0.5;
const THROUGH_IN_M = 0.62;
/** Along the pavement, as everybody who comes out of a door here. */
const ALONG_RAD = -1.55;
/** How often the light outside is compared with the one that is painted. */
const LOOK_OUT_S = 1;
/** The bathroom door opens to somebody this near in front of it, and swings no faster than so. */
const BATH_NEAR_M = 2.3;
const BATH_SWING = 0.62;
/** A second later the hinges have been heard once, whatever anybody does in the doorway. */
const BATH_QUIET_S = 1.2;
/** Thirty-three and a third, and it takes a moment to get there. */
const RECORD_RADPS = (100 / 3 / 60) * Math.PI * 2;
/** How much of the music is left in the hall and the kitchen, and behind the bathroom wall. */
const NEXT_ROOM = 0.68;
const BATHROOM = 0.42;
const PUFF_S = 0.09;

export interface HomeOptions {
  /** Where the days have an end. `null` in Online Mode, whose nights are real. */
  readonly director: CareerDirector | null;
  /** The player goes to bed, before anything else hears of it. */
  readonly beforeSleep?: () => void;
  readonly storage?: SavedStorage | null;
}

interface Inside {
  readonly where: 'stairs' | 'flat';
  readonly origin: Origin;
  readonly meshes: readonly Mesh[];
  readonly room: Room;
  readonly stairs: Stairs | null;
  /** The bathroom door, in the flat. */
  readonly door: Mesh | null;
  /** The record on the player, where there is one. */
  readonly record: Mesh | null;
  readonly bed: BedKind;
  readonly hour: Hour;
}

type Offer = 'keypad' | 'street' | 'up' | 'down' | 'bed' | 'window' | 'stove' | 'music';

const PROMPTS: Readonly<Record<Exclude<Offer, 'bed' | 'music'>, string>> = Object.freeze({
  keypad: 'to enter Home',
  street: 'to go outside',
  up: 'to go in',
  down: 'to go to the stairs',
  window: 'to climb down the fire escape',
  stove: 'to cook something',
});

/** Into (-pi, pi]. */
const turned = (rad: number): number => Math.atan2(Math.sin(rad), Math.cos(rad));
const nearMiddle = (along: number): number => Math.min(0.3, Math.max(-0.3, along));

/** What the room does and the city need not know: a lamp that comes and goes, as `0`–`1`. */
export function flicker(atS: number): number {
  // Eleven seconds of nothing, and then it cannot make up its mind.
  const t = atS % 11;
  if (t < 8.6 || t > 10.1) return 1;
  return Math.sin(t * 47) + Math.sin(t * 83) > 0.35 ? 0.66 : 0.97;
}

export interface HomeLayer extends WorldLayer {
  /** Slept here to the end of a day in Story Mode, and not been out of the house since. */
  readonly isJustUp: boolean;
}

export function createHomeLayer(options: HomeOptions): (host: WorldHost) => HomeLayer {
  return (host) => createLayer(host, options);
}

function createLayer(host: WorldHost, options: HomeOptions): HomeLayer {
  const { director } = options;
  const { budget, materials, mixer } = host;
  const fade = createDoorFade(host.container);
  const asleep = createFallingAsleep(host.container);
  const indoor = createIndoorLight(host.scene, INDOOR_FAR_M);
  const clock = director === null ? createOwnClock(options.storage ?? null) : null;

  let inside: Inside | null = null;
  let offer: Offer | null = null;
  let panel: PlacePanel | null = null;
  let isPanelDone = false;
  let isWalkingThrough = false;
  let isJustUp = false;
  let frameNow: WorldFrame | null = null;
  /** Two storeys lie over one another, so the stairs have to know which the player is on. */
  let feetY = 0;
  let lookedS = 0;
  let bathRad = 0;
  let bathHeardS = 0;
  const lofi = createLofi();
  /** Off is remembered until the game is closed: nobody has to turn it off twice. */
  let isMusicWanted = true;
  let spin = 0;
  let steam: Steam | null = null;
  let steamMuch = 0;
  let puffS = 0;

  const minutesNow = (): number => utcMsToClockMinutes(host.skyMs?.() ?? Date.now());
  const hourNow = (): Hour => hourOf(minutesNow(), CITY_UNIFORMS.night.value);
  // Nobody asks for rent online, so there it is the flat with everything in it.
  const bedNow = (): BedKind => (director === null ? 'good' : (director.bed?.() ?? 'plain'));

  // -- Rooms -------------------------------------------------------------------------------------

  function clear(): void {
    if (inside === null) return;
    endSteam();
    for (const mesh of inside.meshes) {
      budget.remove(mesh.name);
      mesh.geometry.dispose();
    }
    inside = null;
  }

  function put(mesh: Mesh, name: string, origin: Origin): Mesh {
    mesh.name = name;
    mesh.position.set(origin.x, origin.y, origin.z);
    mesh.castShadow = false;
    // The sun is on its way through the city above.
    mesh.receiveShadow = false;
    budget.addMergedStatic(name, mesh, 'the stairs or the flat the player is in');
    return mesh;
  }

  function show(where: Inside['where']): Inside {
    clear();
    const origin = roomOrigin(HOME_DOOR);
    const material = materials.get('interiors');
    const hour = hourNow();
    const bed = bedNow();
    if (where === 'stairs') {
      const stairs = buildStairs(origin, hour === 'night', () => feetY);
      inside = {
        where,
        origin,
        bed,
        hour,
        stairs,
        door: null,
        record: null,
        room: stairs.room,
        meshes: [put(new Mesh(stairs.body, material), 'home-stairs', origin)],
      };
      return inside;
    }
    const flat = buildFlat(bed, origin, hour);
    const door = put(new Mesh(flat.door, material), 'home-bath-door', {
      x: origin.x + HINGE.x,
      y: origin.y,
      z: origin.z + HINGE.z,
    });
    door.rotation.y = -bathRad;
    const record =
      bed === 'good'
        ? put(new Mesh(buildRecord(hour), material), 'home-record', {
            x: origin.x + RECORD.x,
            y: origin.y + RECORD.y,
            z: origin.z + RECORD.z,
          })
        : null;
    inside = {
      where,
      origin,
      bed,
      hour,
      stairs: null,
      door,
      record,
      meshes: [
        put(new Mesh(flat.body, material), 'home-flat', origin),
        put(new Mesh(flat.view, material), 'home-view', origin),
        door,
        ...(record === null ? [] : [record]),
      ],
      room: {
        id: 'home',
        floorAt: (x, z) =>
          onFloor({ size: FLAT_SIZE }, x - origin.x, z - origin.z) ? origin.y : null,
        blockers: flat.blockers,
        nearM: 0.2,
        armClear: (from, to) => armInFlat(origin, from, to),
      },
    };
    return inside;
  }

  function placeAt({ origin }: Inside, spot: Spot, y = 0, facing?: { lookRad: number }): void {
    feetY = origin.y + y;
    host.movePlayer(
      {
        x: origin.x + spot.x,
        z: origin.z + spot.z,
        headingRad: spot.headingRad,
        ...(facing ?? {}),
      },
      feetY,
    );
  }

  function isStillInside({ origin, room }: Inside, { player }: WorldFrame): boolean {
    const up = player.y - origin.y;
    return up > -4 && up < TOP_M + 4 && room.floorAt(player.x, player.z) !== null;
  }

  // -- Doors -------------------------------------------------------------------------------------

  /** Into the dark and out of it, unless something has happened to the player on the way. */
  function go(isWalking: boolean, atDark: (frame: WorldFrame) => void): void {
    isWalkingThrough = isWalking;
    fade.run(() => {
      if (frameNow === null || !frameNow.player.alive || frameNow.player.mode !== 'onFoot') return;
      atDark(frameNow);
    });
  }

  /** From one side of a door inside the house to the other: every one of them is a half turn. */
  function pass(to: Inside['where'], spot: Spot, y: number, isWalking: boolean): void {
    playHomeSound('door');
    go(isWalking, (frame) => {
      const look = turned(Math.atan2(frame.forwardX, frame.forwardZ) + Math.PI);
      placeAt(show(to), spot, y, isWalking ? { lookRad: look } : undefined);
    });
  }

  function leave(isWalking: boolean, isByWindow = false): void {
    playHomeSound(isByWindow ? 'bed' : 'door');
    go(isWalking, (frame) => {
      if (inside === null) return;
      const { origin } = inside;
      const along = isWalking ? nearMiddle(origin.x - frame.player.x) : 0;
      const headingRad = HOME_DOOR.headingRad + ALONG_RAD;
      clear();
      host.movePlayer({
        // Down the ladder one lands between the two doors.
        ...freeSpot(
          HOME_DOOR,
          isByWindow ? (FRONT.shop - FRONT.door) / 2 : along,
          frame.car,
          host,
          () => undefined,
        ),
        headingRad,
        lookRad: headingRad,
      });
    });
  }

  function closePanel(): void {
    isPanelDone = false;
    panel?.dispose();
    panel = null;
  }

  function openKeypad(): void {
    panel = createKeypadPanel({
      host,
      rent: director?.card()?.rent ?? null,
      onOpen: () => {
        if (isPanelDone) return;
        isPanelDone = true;
        if (!mixer.cue('shopBell')) mixer.doorChime();
        go(false, () => {
          placeAt(show('stairs'), STAIRS_IN);
        });
      },
      // Taken down on the next frame: this one is still handing round the key that closed it.
      onClose: () => {
        isPanelDone = true;
      },
    });
  }

  // -- Music and something to eat ------------------------------------------------------------------

  /** Whoever does not pay the rent has sold the radio. */
  const hasMusic = ({ where, bed }: Inside): boolean => where === 'flat' && bed !== 'bad';

  function playMusic(frame: WorldFrame, deltaS: number): void {
    const isOn = inside !== null && hasMusic(inside) && isMusicWanted && !asleep.isOn;
    if (!isOn || inside === null) {
      if (lofi.isOn) lofi.stop();
      return;
    }
    if (!lofi.isOn) lofi.start(inside.bed !== 'good');
    const [x, z] = [frame.player.x - inside.origin.x, frame.player.z - inside.origin.z];
    const near = x < 0 ? 1 : z > ACROSS_Z ? BATHROOM : NEXT_ROOM;
    lofi.update(frame.held ? 0 : near);
    if (inside.record === null) return;
    spin = (spin + RECORD_RADPS * deltaS) % (Math.PI * 2);
    inside.record.rotation.y = -spin;
  }

  function endSteam(): void {
    if (steam === null) return;
    budget.remove(steam.mesh.name);
    steam.dispose();
    steam = null;
    steamMuch = 0;
  }

  function rise({ origin }: Inside, frame: WorldFrame, deltaS: number): void {
    if (steam === null) return;
    puffS += deltaS * steamMuch;
    if (puffS > PUFF_S) {
      puffS = 0;
      steam.puff(origin.x + POT.x, origin.y + POT.y, origin.z + POT.z, 0.07, 0.34);
    }
    steam.step(deltaS, frame.camera);
  }

  function openStove(at: Inside): void {
    placeAt(at, AT_STOVE);
    if (steam === null) {
      steam = createSteam(materials.get('tyre-smoke'), 'home-steam');
      budget.addMergedStatic(steam.mesh.name, steam.mesh, 'steam over the stove in the flat');
    }
    panel = createStovePanel({
      host,
      onSteam: (much) => {
        steamMuch = much;
      },
      onEaten: () => host.eat?.(),
      onClose: () => {
        isPanelDone = true;
      },
    });
  }

  // -- The night ---------------------------------------------------------------------------------

  function goToBed(): void {
    if (inside === null) return;
    if (wantedStars() > 0) {
      host.note('Not with the police outside.');
      return;
    }
    if (clock !== null && !isBedtime(minutesNow())) {
      host.note('Wide awake. After 8 in the evening.');
      return;
    }
    const { origin } = inside;
    const at = ([x, y, z]: readonly [number, number, number]): Vector3 =>
      new Vector3(origin.x + x, origin.y + y, origin.z + z);
    asleep.start({ eye: at(PILLOW.eye), to: at(PILLOW.to) }, host.lessMotion?.() === true, () => {
      options.beforeSleep?.();
      director?.sleep();
      isJustUp = director !== null;
      clock?.sleep();
      host.restUp?.();
      if (inside !== null) placeAt(inside, BEDSIDE);
      lookedS = LOOK_OUT_S;
    });
  }

  /** The sun has gone on, or the rent has been paid: the same room again, as it is now. */
  function lookOut(frame: WorldFrame): void {
    if (inside?.where !== 'flat' || fade.busy) return;
    // Behind closed eyes the morning comes at once, and it takes a frame until it is known.
    if (asleep.isOn && !asleep.isDark) return;
    lookedS += frame.deltaS;
    if (!asleep.isDark && lookedS < LOOK_OUT_S) return;
    lookedS = 0;
    if (inside.hour !== hourNow() || inside.bed !== bedNow()) show('flat');
  }

  /** Nobody has to do anything about the bathroom door. */
  function swingBathDoor(frame: WorldFrame, deltaS: number): void {
    bathHeardS += deltaS;
    if (inside === null || inside.door === null) {
      bathRad = 0;
      return;
    }
    const [x, z] = [frame.player.x - inside.origin.x, frame.player.z - inside.origin.z];
    const isIn = x > SKIN_M && z > ACROSS_Z;
    const middle = (BATH_DOOR.from + BATH_DOOR.to) / 2;
    const isOpen = isIn || (x > 0 && Math.hypot(x - middle, z - ACROSS_Z) < BATH_NEAR_M);
    const next = swing(bathRad, isOpen, deltaS * BATH_SWING);
    if (bathRad === 0 && next > 0 && bathHeardS > BATH_QUIET_S) {
      playHomeSound('bathDoor');
      bathHeardS = 0;
    }
    bathRad = next;
    inside.door.rotation.y = -bathRad;
  }

  // -- What the button would do ------------------------------------------------------------------

  /** A door in the wall at z = 0, its middle at `middle`. */
  function atDoor(at: Inside, frame: WorldFrame, middle: number): 'through' | 'near' | null {
    const { player } = frame;
    const x = player.x - at.origin.x - middle;
    const z = player.z - at.origin.z;
    if (Math.abs(x) > DOOR_W || z > REACH_M) return null;
    const isWalking =
      z < THROUGH_IN_M &&
      Math.abs(x) < DOOR_W / 2 &&
      player.speedMps > WALKING_MPS &&
      Math.abs(turned(player.headingRad - Math.PI)) < FACING_RAD;
    return isWalking ? 'through' : 'near';
  }

  function indoorOffer(at: Inside, frame: WorldFrame): Offer | null {
    const { player } = frame;
    if (at.where === 'stairs') {
      const isUp = player.y - at.origin.y > TOP_M - 1;
      const door = atDoor(at, frame, isUp ? FLAT_DOOR.x : STREET_DOOR_X);
      if (door === null || (!isUp && player.y - at.origin.y > 1)) return null;
      if (door === 'through') take(isUp ? 'up' : 'street', true);
      return isUp ? 'up' : 'street';
    }
    const isNear = (spot: Spot, reachM: number): boolean =>
      Math.hypot(at.origin.x + spot.x - player.x, at.origin.z + spot.z - player.z) < reachM;
    if (isNear(BEDSIDE, 1.15)) return 'bed';
    if (isNear(AT_STOVE, 0.8)) return 'stove';
    // The wall is between it and the hall.
    if (player.x < at.origin.x && hasMusic(at) && isNear(AT_MUSIC, 0.9)) return 'music';
    // Not through the wall beside it.
    const door = player.x - at.origin.x < -0.1 ? null : atDoor(at, frame, DOOR_X);
    if (door === 'through') take('down', true);
    if (door !== null) return 'down';
    return isNear(AT_WINDOW, 1.1) ? 'window' : null;
  }

  function take(what: Offer, isWalking: boolean): void {
    switch (what) {
      case 'keypad':
        openKeypad();
        return;
      case 'street':
        leave(isWalking);
        return;
      case 'window':
        leave(false, true);
        return;
      case 'up':
        pass('flat', INSIDE, 0, isWalking);
        return;
      case 'down':
        pass('stairs', STAIRS_TOP, TOP_M, isWalking);
        return;
      case 'bed':
        goToBed();
        return;
      case 'stove':
        if (inside !== null) openStove(inside);
        return;
      case 'music':
        playHomeSound('needle');
        isMusicWanted = !isMusicWanted;
        return;
    }
  }

  function findOffer(frame: WorldFrame): Offer | null {
    const { alive, mode, flying, x, z } = frame.player;
    if (!alive || mode !== 'onFoot' || flying) return null;
    if (panel !== null || fade.busy || asleep.isOn) return null;
    if (inside !== null) return indoorOffer(inside, frame);
    // In somebody else's room, which is under a street like any other.
    if (frame.world !== 'city' || (host.room?.() ?? null) !== null) return null;
    const { along, out } = fromDoor(HOME_DOOR, x, z);
    return out > -0.6 && Math.hypot(along, out) < REACH_OUTSIDE_M ? 'keypad' : null;
  }

  return {
    id: 'home',

    update(frame): void {
      frameNow = frame;
      feetY = frame.player.y;
      const deltaS = frame.held ? 0 : frame.deltaS;
      const isMoved = fade.step(deltaS);
      if (!isMoved && inside !== null && !fade.busy && !isStillInside(inside, frame)) {
        asleep.stop();
        clear();
      }
      if (panel !== null && (isPanelDone || !frame.player.alive)) closePanel();
      panel?.update(deltaS);
      if (asleep.isOn && !frame.player.alive) asleep.stop();
      asleep.update(deltaS, frame.detached ? null : frame.camera);
      if (inside === null) isJustUp = false;
      lookOut(frame);
      swingBathDoor(frame, deltaS);
      playMusic(frame, deltaS);
      if (inside !== null) rise(inside, frame, deltaS);
      const up = inside === null ? 0 : frame.player.y - inside.origin.y;
      const isByTheLamp = inside?.where === 'stairs' && up > 1.4 && up < 4.6;
      indoor.light(inside === null ? null : frame, isByTheLamp ? flicker(frame.elapsedS) : 1);
      // On the frame of a move the frame still says where the player was.
      offer = isMoved ? null : findOffer(frame);
    },

    prompt(): string | null {
      if (offer === null) return null;
      if (offer === 'music') {
        const what = inside?.bed === 'good' ? 'the record' : 'the radio';
        return isMusicWanted ? `to turn ${what} off` : `to put ${what} on`;
      }
      if (offer !== 'bed') return PROMPTS[offer];
      return director?.sleepPrompt() ?? 'to go to bed';
    },
    interact(): boolean {
      if (offer === null || fade.busy || panel !== null || asleep.isOn) return false;
      const what = offer;
      offer = null;
      take(what, false);
      return true;
    },

    get room() {
      return inside?.room ?? null;
    },
    get busy() {
      return panel !== null || asleep.isOn || (fade.busy && !isWalkingThrough);
    },
    get inSeat() {
      return asleep.inSeat;
    },
    get skyMs() {
      return clock?.nowMs ?? null;
    },
    get isJustUp() {
      return isJustUp;
    },
    pins: [HOME_PIN],

    vacate(): void {
      fade.forget();
      asleep.stop();
      closePanel();
      clear();
      lofi.stop();
      indoor.light(null);
      offer = null;
    },
    dispose(): void {
      fade.dispose();
      asleep.dispose();
      closePanel();
      clear();
      lofi.stop();
      indoor.light(null);
    },
  };
}
