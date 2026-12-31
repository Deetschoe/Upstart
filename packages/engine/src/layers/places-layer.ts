/**
 * The places that can be walked into: the shops and cafés, and the laptop.
 *
 * From the street a place is a front hung on a building that was already there. Going in swaps
 * the city for a room built a long way underneath the same spot, so the streets above stay loaded
 * and coming back out is instant. The room behind the nearest door is built while the player
 * walks up to it, so that going through is a blink; only the one he is in is ever drawn.
 */

import { isWorkHour } from '@upstart/shared';
import { Color, Mesh, type Light } from 'three';

import { minutesOfDay } from '../career/day-dial.js';
import { utcMsToClockMinutes } from '../gameplay/city-clock.js';
import type { ItemKind } from '../gameplay/inventory.js';
import { pictured } from '../hud/prompt-text.js';
import { createDoorFade } from '../places/door-fade.js';
import { swing } from '../places/door-leaf.js';
import { DOORS, fromDoor, type Door } from '../places/doors.js';
import { freeSpot } from '../places/free-spot.js';
import { opensAt } from '../places/hours.js';
import { createLaptopPanel } from '../places/laptop-panel.js';
import { canUseLaptop } from '../places/laptop-rule.js';
import type { PlacePanel } from '../places/panel.js';
import { PlaceBuilder, type Point } from '../places/place-builder.js';
import {
  addLaptop,
  bakeFor,
  SEAT_PAST_GUEST_M,
  SEAT_REACH_M,
  type MovingPart,
  type RoomPlan,
  type Seat,
  type SelfService,
} from '../places/room-kit.js';
import { armAtTable, armInRoom, armUnderLamps, overShoulder } from '../places/room-camera.js';
import { onFloor, roomWork, type BuiltRoom } from '../places/rooms.js';
import { createShopPanel } from '../places/shop-panel.js';
import { createStreetFronts } from '../places/street-fronts.js';
import { createConeMeal } from '../places/eateries/cone.js';
import { scoopOf } from '../places/eateries/flavours.js';
import { createSushiMeal } from '../places/sushi/eating.js';
import { BAR, isSushi } from '../places/sushi/kinds.js';
import { createWardrobe } from '../places/wardrobe.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type { Room, WorldFrame, WorldHost, WorldLayer, WorldPose } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';

/** Under everything, including the deepest tile skirt, and out of reach of the city's shadows. */
const ROOM_Y = -120;
const DOOR_REACH_M = 1.7;
/** The room behind a door is built from this far, which is five seconds at a run. */
const PREPARE_M = 25;
/** Of a frame, for putting that room up while there is still a way to go to its door. */
const BUILD_MS = 1.5;
/** Farther than any wall of any room and nearer than the city overhead. */
const INDOOR_FAR_M = 60;
/** Off the floor by more than this and the player has been moved by somebody else. */
const LOST_M = 5;
const LAPTOP_HEX = 0xb9bfc8;

/** Walking through: this near the middle of the door, facing it, and really walking. */
const DOORWAY_HALF_M = 1;
const THROUGH_OUT_M = 1.15;
const THROUGH_IN_M = 0.62;
const FACING_RAD = 0.9;
const WALKING_MPS = 0.5;
/** Where somebody who came in stands: past the line that would take him out again. */
const INSIDE_M = 0.95;
/** Out of a chair: this far from it. */
const STOOD_UP_M = 0.12;
/** Shoved no further than this, somebody who has not touched the stick is sat back down. */
const SHOVED_M = 0.6;
const NOTHING: readonly Blocker[] = Object.freeze([]);

interface Prepared {
  readonly door: Door;
  readonly plan: RoomPlan;
  readonly night: boolean;
  readonly page: number;
  readonly origin: { readonly x: number; readonly y: number; readonly z: number };
  readonly room: BuiltRoom;
}

interface Building extends Omit<Prepared, 'room'> {
  readonly work: Generator<undefined, BuiltRoom>;
}

interface Inside extends Prepared {
  readonly meshes: readonly Mesh[];
  readonly leaf: Mesh;
  readonly pavement: Mesh;
  readonly moving: readonly { readonly mesh: Mesh; readonly part: MovingPart }[];
  readonly floor: Room;
  /** Where he helps himself. */
  readonly visit: SelfService | null;
  swungRad: number;
  latteBought: boolean;
}

interface Lamps {
  readonly sun: Light | null;
  readonly sky: Light | null;
  readonly street: Light | null;
}

type Offer =
  | { readonly kind: 'enter'; readonly door: Door }
  | { readonly kind: 'closed'; readonly door: Door }
  | { readonly kind: 'exit' }
  | { readonly kind: 'counter' }
  | { readonly kind: 'shelf' }
  | { readonly kind: 'laptop' }
  | { readonly kind: 'eat' }
  | { readonly kind: 'seat'; readonly seat: Seat };

const byName = (host: WorldHost, name: string): Light | null => {
  const found = host.scene.getObjectByName(name);
  return found !== undefined && 'isLight' in found ? (found as Light) : null;
};

const levelOf = (light: Light | null): number =>
  light === null
    ? 0
    : (light.intensity * (light.color.r + light.color.g + light.color.b)) / (3 * Math.PI);

/** The same angle between -π and π. */
const turned = (rad: number): number => Math.atan2(Math.sin(rad), Math.cos(rad));

export function createPlacesLayer(host: WorldHost): WorldLayer {
  const { scene, budget, materials, inventory } = host;
  const fade = createDoorFade(host.container);
  const fronts = createStreetFronts(host);
  const meal = createSushiMeal(host);
  const cone = createConeMeal(host);
  const indoorWarm = new Color(1, 0.985, 0.96);

  let prepared: Prepared | null = null;
  /** One that is going up a little every frame. */
  let building: Building | null = null;
  let inside: Inside | null = null;
  let offer: Offer | null = null;
  let panel: PlacePanel | null = null;
  let panelDone = false;
  /** On his feet all the way through a door, so the controls are not held. */
  let walking = false;
  /** The chair the player is in, and where he was before it. */
  let sitting: { readonly seat: Seat; readonly from: WorldPose; settled: boolean } | null = null;
  /** How far the nearest free chair is, for whoever else would answer the button. */
  let seatM = Number.POSITIVE_INFINITY;
  let laptop: Mesh | null = null;
  let far: number | null = null;
  let streetBefore: number | null = null;
  let lamps: Lamps | null = null;
  let frameNow: WorldFrame | null = null;

  const isNight = (): boolean => CITY_UNIFORMS.night.value > 0.5;

  function findLamps(): Lamps {
    return {
      sun: byName(host, 'sun'),
      sky: byName(host, 'sky-fill'),
      street: byName(host, 'street-light'),
    };
  }

  // -- Going in and out --------------------------------------------------------------------------

  function forgetPrepared(): void {
    building = null;
    if (prepared === null) return;
    prepared.room.built.body.dispose();
    prepared.room.built.art?.dispose();
    prepared.room.leaf.dispose();
    prepared.room.pavement.dispose();
    for (const { geometry } of prepared.room.moving) geometry.dispose();
    prepared = null;
  }

  /**
   * The room behind a door, built if it is not there yet. `null` until its plan has come, and
   * while there is more to build than `forMs` allows.
   */
  function prepare(door: Door, forMs = Number.POSITIVE_INFINITY): Prepared | null {
    const plan = fronts.planOf(door.id);
    if (plan === null) return null;
    const night = isNight();
    const page = Math.max(0, fronts.pageOf(door.id));
    const isIt = (one: Omit<Prepared, 'room'> | null): boolean =>
      one !== null && one.door === door && one.night === night && one.page === page;
    if (prepared !== null && isIt(prepared)) return prepared;
    if (building === null || !isIt(building)) {
      forgetPrepared();
      fronts.paint(door.id, night);
      const origin = { x: door.x, y: ROOM_Y, z: door.z };
      building = { door, plan, night, page, origin, work: roomWork(plan, origin, night, page) };
    }
    const until = performance.now() + forMs;
    do {
      const step = building.work.next();
      if (step.done !== true) continue;
      const { origin } = building;
      building = null;
      prepared = { door, plan, night, page, origin, room: step.value };
      return prepared;
    } while (performance.now() < until);
    return null;
  }

  /** The nearest door in this world, and how far away it is. */
  function nearestDoor(frame: WorldFrame): { door: Door; away: number } | null {
    let nearest: { door: Door; away: number } | null = null;
    for (const door of DOORS) {
      if (door.world !== frame.world) continue;
      const away = Math.hypot(frame.player.x - door.x, frame.player.z - door.z);
      if (nearest === null || away < nearest.away) nearest = { door, away };
    }
    return nearest;
  }

  /** A pose turned with the door it goes through: what was ahead stays ahead. */
  function through(frame: WorldFrame, turnRad: number): { headingRad: number; lookRad: number } {
    const look = Math.atan2(frame.forwardX, frame.forwardZ);
    return {
      headingRad: turned(frame.player.headingRad + turnRad),
      lookRad: turned(look + turnRad),
    };
  }

  function hangRoom({
    plan,
    origin,
    room,
  }: Prepared): Pick<Inside, 'meshes' | 'leaf' | 'pavement' | 'moving'> {
    const hang = (name: string, geometry: Mesh['geometry'], art: boolean): Mesh => {
      const mesh = new Mesh(geometry, materials.get(art ? 'cafe-signs' : 'interiors'));
      mesh.name = name;
      mesh.position.set(origin.x, origin.y, origin.z);
      // The city's shadow map is drawn from the player outwards, and would put the street in here.
      mesh.receiveShadow = false;
      budget.addMergedStatic(name, mesh, `the inside of ${plan.name}`);
      return mesh;
    };
    const meshes = [hang('places-room', room.built.body, false)];
    if (room.built.art !== null) meshes.push(hang('places-room-art', room.built.art, true));
    const leaf = hang('places-room-door', room.leaf, false);
    leaf.position.x += 0.59;
    leaf.rotation.y = Math.PI;
    const moving = room.moving.map(({ part, geometry }) => {
      const mesh = hang(`places-room-${part.name}`, geometry, false);
      const [x, y, z] = part.at;
      mesh.position.set(origin.x + x, origin.y + y, origin.z + z);
      return { mesh, part };
    });
    const pavement = hang('places-room-pavement', room.pavement, false);
    return { meshes, leaf, pavement, moving };
  }

  /** It got dark, or light, while he was in here: the same room with the other street outside. */
  function followTheSky(): void {
    if (inside === null || panel !== null || inside.night === isNight()) return;
    const at = inside;
    takeDown(at);
    const ready = prepare(at.door);
    if (ready !== null) inside = { ...at, ...ready, ...hangRoom(ready) };
  }

  function takeDown(at: Inside): void {
    const moving = at.moving.map(({ mesh }) => mesh);
    for (const mesh of [...at.meshes, at.leaf, at.pavement, ...moving]) budget.remove(mesh.name);
  }

  function goIn(door: Door, frame: WorldFrame): void {
    const ready = prepare(door);
    if (ready === null) return;
    clearInside();
    const { plan, origin, room } = ready;
    inside = {
      ...ready,
      ...hangRoom(ready),
      floor: {
        id: door.id,
        floorAt: (x, z) => (onFloor(plan, x - origin.x, z - origin.z) ? origin.y : null),
        // In a chair he is inside something solid, and would be pushed off it.
        get blockers() {
          return sitting === null ? room.blockers : NOTHING;
        },
        get seatM() {
          return seatM;
        },
        armClear: (from, to) =>
          Math.min(
            armInRoom(plan.size, origin, from, to),
            sitting === null ? 1 : armUnderLamps(room.hung, origin, from, to),
            sitting === null || plan.servesAtTable !== true ? 1 : armAtTable(from, to),
          ),
      },
      visit: plan.selfService?.(host, origin) ?? null,
      // He has just come through it.
      swungRad: walking ? 1.6 : 0,
      latteBought: false,
    };
    // By the button from beside the door he may be facing anywhere. In he goes facing the room.
    const facing = walking
      ? through(frame, -(door.headingRad + Math.PI))
      : { headingRad: 0, lookRad: 0 };
    const along = walking ? fromDoor(door, frame.player.x, frame.player.z).along : 0;
    const x = Math.min(0.4, Math.max(-0.4, -along));
    host.movePlayer({ x: origin.x + x, z: origin.z + INSIDE_M, ...facing }, origin.y);
    host.stage(
      'places',
      [...plan.staff, ...plan.guests].map((person) => ({
        id: person.id,
        serves: plan.staff.includes(person),
        at: { x: origin.x + person.x, z: origin.z + person.z, headingRad: person.headingRad },
        y: origin.y,
        ...(person.says === undefined ? {} : { says: person.says }),
        ...(person.seated === undefined ? {} : { seated: person.seated }),
        ...(person.hands === undefined ? {} : { hands: person.hands }),
      })),
    );
    host.emit({ kind: 'enter', place: door.id });
  }

  function goOut(frame: WorldFrame): void {
    if (inside === null) return;
    const { door, origin, visit } = inside;
    visit?.leave();
    clearInside();
    const facing = walking
      ? through(frame, door.headingRad + Math.PI)
      : { headingRad: door.headingRad, lookRad: door.headingRad };
    const along = walking ? Math.min(0.4, Math.max(-0.4, origin.x - frame.player.x)) : 0;
    host.movePlayer({
      ...freeSpot(door, along, frame.car, host, fronts.collectBlockers),
      ...facing,
    });
    host.emit({ kind: 'leave', place: door.id });
  }

  /** Takes the room away without moving anybody. It is kept, unseen, in case he comes back. */
  function clearInside(): void {
    if (inside === null) return;
    standUp();
    closePanel();
    meal.stop();
    inside.visit?.dispose();
    takeDown(inside);
    inside = null;
    host.stage('places', []);
  }

  /** Out, without going through the door: somebody else says where to. */
  function abandon(): void {
    if (inside === null) return;
    const { id } = inside.door;
    clearInside();
    host.emit({ kind: 'leave', place: id });
  }

  function useDoor(door: Door | null, onFoot: boolean): void {
    if (!host.mixer.cue('shopBell')) host.mixer.doorChime();
    walking = onFoot;
    fade.run(() => {
      // A lot can happen in a fifth of a second: a car, a trip, a chapter.
      const now = frameNow;
      if (now === null || !now.player.alive || now.player.mode !== 'onFoot') return;
      if (door === null) goOut(now);
      else if (door.world === now.world) goIn(door, now);
    });
  }

  /** A rattle at the handle, and when it will be otherwise. */
  function tryClosed({ id }: Door): void {
    host.mixer.play('placeItem', { rate: 0.7, gain: 0.5 });
    const plan = fronts.planOf(id);
    const now = host.skyMs === undefined ? 0 : minutesOfDay(host.skyMs());
    const opens = plan === null ? undefined : opensAt(plan, now);
    if (opens !== undefined) host.note(pictured('clock', `Opens ${clockText(opens)}`));
  }

  /** Opens the door from inside, and takes whoever walks through one out or in. */
  function stepDoors(frame: WorldFrame): void {
    const { player } = frame;
    const onFoot = player.mode === 'onFoot' && player.alive && !player.flying;
    if (inside !== null) {
      const { x, z } = toRoom(inside, player);
      const near = Math.hypot(x, z) < 2.6;
      inside.swungRad = swing(inside.swungRad, near, frame.held ? 0 : frame.deltaS);
      inside.leaf.rotation.y = Math.PI - inside.swungRad;
      // From out in the street, where the camera is while he comes in, they are only in the way.
      const fromIndoors = frame.camera.position.z > inside.origin.z;
      inside.leaf.visible = fromIndoors;
      inside.pavement.visible = fromIndoors;
      if (
        canWalk(frame, onFoot) &&
        z < THROUGH_IN_M &&
        Math.abs(x) < DOORWAY_HALF_M &&
        Math.abs(turned(player.headingRad - Math.PI)) < FACING_RAD
      ) {
        useDoor(null, true);
      }
      return;
    }
    const nearest = nearestDoor(frame);
    if (nearest === null || nearest.away > PREPARE_M) return;
    const { door } = nearest;
    if (prepare(door, BUILD_MS) === null) return;
    const { along, out } = fromDoor(door, player.x, player.z);
    if (
      canWalk(frame, onFoot) &&
      fronts.isOpen(door.id) &&
      out < THROUGH_OUT_M &&
      out > -1.6 &&
      Math.abs(along) < DOORWAY_HALF_M &&
      Math.abs(turned(player.headingRad - door.headingRad - Math.PI)) < FACING_RAD
    ) {
      useDoor(door, true);
    }
  }

  const canWalk = (frame: WorldFrame, onFoot: boolean): boolean =>
    onFoot &&
    !frame.held &&
    !fade.busy &&
    panel === null &&
    sitting === null &&
    frame.player.speedMps > WALKING_MPS;

  /** Inside, the sky's lights are a lamp shop: the light itself is already in the walls. */
  function lightRoom(frame: WorldFrame): void {
    lamps ??= findLamps();
    const { camera } = frame;
    if (inside !== null) {
      const { sun, sky, street } = lamps;
      if (sky !== null) {
        sky.intensity = 2.55;
        sky.color.copy(indoorWarm);
        if ('groundColor' in sky) (sky.groundColor as Color).setRGB(0.8, 0.74, 0.68);
      }
      if (sun !== null) {
        sun.intensity = 0.7;
        sun.color.copy(indoorWarm);
      }
      if (street !== null) {
        streetBefore ??= street.intensity;
        street.intensity = 0;
      }
      if (!frame.detached && camera.far !== INDOOR_FAR_M) {
        far = camera.far;
        camera.far = INDOOR_FAR_M;
        camera.updateProjectionMatrix();
      }
      return;
    }
    if (streetBefore !== null) {
      if (lamps.street !== null) lamps.street.intensity = streetBefore;
      streetBefore = null;
    }
    // Asked every frame: a trip to the city from in here would have saved the short one.
    if (far !== null && camera.far === INDOOR_FAR_M) {
      camera.far = far;
      camera.updateProjectionMatrix();
    }
  }

  // -- Panels ------------------------------------------------------------------------------------

  function closePanel(): void {
    panelDone = false;
    meal.takeUp();
    panel?.dispose();
    panel = null;
    if (laptop !== null) {
      budget.remove('places-laptop');
      laptop.geometry.dispose();
      laptop = null;
    }
  }

  const wardrobe = createWardrobe({
    dress: (look) => {
      host.wear?.(look);
    },
  });

  function openShop(at: Inside): void {
    if (at.visit !== null) {
      panel = at.visit.openTill(() => {
        panelDone = true;
      });
      return;
    }
    panel = createShopPanel({
      host,
      plan: at.plan,
      wardrobe,
      onSold: (ware) => {
        if (ware.latte === true) at.latteBought = true;
        if (ware.item === 'sushi' && isSushi(ware.art)) meal.serve(ware.art, dishSpot(at));
        const scoop = scoopOf(ware.art);
        if (scoop === null) return;
        cone.start(`${scoop.vessel}-${scoop.flavour.id}`);
        host.eat?.({ item: 'food', name: ware.name, dollars: ware.price });
      },
      onClose: () => {
        panelDone = true;
      },
    });
  }

  const coffee = {
    count(): number {
      let cups = 0;
      for (const item of inventory.slots) if (item === 'coffee') cups += 1;
      return cups;
    },
    take(): boolean {
      const slot = inventory.slots.indexOf('coffee');
      if (slot < 0) return false;
      inventory.exchange(slot, null);
      host.emit({ kind: 'use', item: 'coffee' });
      return true;
    },
  };

  // -- Sitting down ------------------------------------------------------------------------------

  /** A chair holds the pose and nothing else: any step is getting up. */
  function sitDown(at: Inside, seat: Seat, frame: WorldFrame): void {
    const { x, z, headingRad } = frame.player;
    sitting = { seat, from: { x, z, headingRad }, settled: false };
    host.movePlayer(
      {
        x: at.origin.x + seat.x,
        z: at.origin.z + seat.z,
        headingRad: seat.headingRad,
        // From right behind him his own head is in front of whatever he is brought.
        ...(at.plan.servesAtTable === true
          ? { lookRad: overShoulder(at.plan.size, seat, at.plan.guests, at.visit?.comesBy?.(seat)) }
          : {}),
      },
      at.origin.y,
    );
    host.sit?.(true);
    host.mixer.play('placeItem', { rate: 0.8, gain: 0.6 });
    if (sellsLattes(at.plan)) tryLaptop();
  }

  function standUp(): void {
    if (sitting === null) return;
    sitting = null;
    host.sit?.(false);
  }

  /** Out of the bag and onto a board, wherever he is. */
  function eatSushi(): boolean {
    if (meal.busy) return true;
    const slot = inventory.slots.indexOf('sushi');
    if (slot < 0 || frameNow === null) return false;
    inventory.exchange(slot, null);
    const { player } = frameNow;
    const table = sitting !== null && inside !== null ? sitting.seat.table : null;
    const at = inside?.origin;
    meal.start(
      // At the wheel it is gone in one go, and nobody wants to see how.
      player.mode === 'onFoot' && !player.flying,
      table === null || at === undefined ? null : [at.x + table.x, at.y + table.y, at.z + table.z],
    );
    host.eat?.('sushi');
    return true;
  }

  /** Opens it, or says what is missing. */
  function tryLaptop(): void {
    // A career is paid for by its jobs. Work without end at a table would make them pointless.
    if (host.isCareer === true) {
      host.note(pictured('phone', 'Your jobs are on your phone'));
      return;
    }
    const answer = canUseLaptop({
      seatedIndoors: inside !== null && sitting !== null,
      latteBoughtThisVisit: inside?.latteBought === true,
    });
    if (answer === 'needs-seat') host.note(pictured('laptop', 'Sit down in a café first'));
    else if (answer === 'needs-latte') {
      host.note(pictured('drink', 'Buy a $6 latte first'));
    } else if (inside !== null && sitting !== null) openLaptop(inside, sitting.seat);
  }

  function openLaptop(at: Inside, seat: Seat): void {
    if (!inventory.slots.includes('laptop')) inventory.add('laptop');
    const b = new PlaceBuilder(bakeFor(at.plan, []));
    b.at(seat.table.x, seat.table.y, seat.table.z, seat.headingRad + Math.PI, () => {
      addLaptop(b, LAPTOP_HEX);
    });
    laptop = new Mesh(b.build(), materials.get('interiors'));
    laptop.name = 'laptop-out';
    laptop.position.set(at.origin.x, at.origin.y, at.origin.z);
    laptop.receiveShadow = false;
    budget.addMergedStatic('places-laptop', laptop, 'the laptop while it is open');
    if (!host.mixer.cue('laptopOpen')) host.mixer.play('placeItem', { rate: 1.1 });
    const story = frameNow?.story ?? null;
    panel = createLaptopPanel({
      host,
      coffee,
      ...(story?.job === undefined ? {} : { job: story.job }),
      ...(story?.company === undefined ? {} : { company: story.company }),
      // The neighbourhood story has its own idea of when its people are up.
      isClosed:
        story === null &&
        host.skyMs !== undefined &&
        !isWorkHour(utcMsToClockMinutes(host.skyMs())),
      onClose: () => {
        panelDone = true;
      },
    });
  }

  function stepSeat(frame: WorldFrame): void {
    if (sitting === null || inside === null || panel !== null) return;
    if (!frame.player.alive) {
      standUp();
      return;
    }
    const { x, z } = toRoom(inside, frame.player);
    const away = Math.hypot(x - sitting.seat.x, z - sitting.seat.z);
    // The frame he sat down on still says where he stood.
    if (!sitting.settled) sitting.settled = away < STOOD_UP_M * 0.8;
    else if (away > STOOD_UP_M) {
      const { from, seat } = sitting;
      const { headingRad } = frame.player;
      const lookRad = Math.atan2(frame.forwardX, frame.forwardZ);
      const { x: ox, y, z: oz } = inside.origin;
      if (frame.steerX === 0 && frame.steerZ === 0 && away < SHOVED_M) {
        // Somebody squeezed past. That is no reason to lose the chair and the lunch.
        const back = { x: ox + seat.x, z: oz + seat.z, headingRad: seat.headingRad, lookRad };
        host.movePlayer(back, y);
        return;
      }
      standUp();
      // Back to where he sat down from: getting up on the spot is standing in the chair.
      host.movePlayer({ x: from.x, z: from.z, headingRad, lookRad }, y);
    }
  }

  // -- What the button would do ------------------------------------------------------------------

  function findOffer(frame: WorldFrame): Offer | null {
    seatM = Number.POSITIVE_INFINITY;
    const { player } = frame;
    if (player.mode !== 'onFoot' || !player.alive || panel !== null || fade.busy) return null;
    if (inside === null) {
      if (player.flying) return null;
      for (const door of DOORS) {
        if (door.world !== frame.world) continue;
        const away = Math.hypot(player.x - door.stand.x, player.z - door.stand.z);
        // Asking for the plan is what fetches it, so only for a door he is at.
        if (away >= DOOR_REACH_M || fronts.planOf(door.id) === null) continue;
        if (fronts.isTrading(door.id)) {
          return { kind: 'enter', door };
        }
        return { kind: 'closed', door };
      }
      return null;
    }
    if (sitting !== null) {
      seatM = 0;
      if (inside.plan.servesAtTable === true) {
        if (inside.visit === null) return null;
        if (inside.visit.prompt() !== null) return { kind: 'shelf' };
        return inside.visit.canPay ? { kind: 'counter' } : null;
      }
      if (sellsLattes(inside.plan)) return { kind: 'laptop' };
      if (meal.busy) return null;
      return { kind: inventory.slots.includes('sushi') ? 'eat' : 'counter' };
    }
    const { x, z } = toRoom(inside, player);
    const { counter } = inside.plan;
    if (z < 1.25 && Math.abs(x) < 1.1) return { kind: 'exit' };
    const isWaitedOn = inside.plan.servesAtTable === true;
    const [seat, seatAwayM] = nearestSeat(inside.room.seats, x, z);
    if (seat !== null && seatAwayM < SEAT_REACH_M) {
      // Where a waiter comes to the table, a chair is what one came for, whoever sits nearer.
      seatM = isWaitedOn ? 0 : seatAwayM;
      return { kind: 'seat', seat };
    }
    const { visit } = inside;
    if (visit !== null && visit.prompt() !== null) {
      seatM = 0;
      return { kind: 'shelf' };
    }
    if (visit?.isUnderWay === true) {
      seatM = 0;
      return null;
    }
    if (Math.hypot(x - counter.x, z - counter.z) < counter.reachM && visit?.canPay !== false) {
      // Goods in his hand come before a chat with whoever is behind the till.
      if (visit !== null) seatM = 0;
      return { kind: 'counter' };
    }
    // The chair behind a guest's in a booth: past him, once he has had his say.
    if (isWaitedOn && seat !== null && seatAwayM < SEAT_PAST_GUEST_M) {
      seatM = seatAwayM;
      return { kind: 'seat', seat };
    }
    return null;
  }

  function stillInside(at: Inside, frame: WorldFrame): boolean {
    const { x, y, z } = toRoom(at, frame.player);
    const { width, depth } = at.plan.size;
    return (
      frame.world === at.door.world &&
      Math.abs(y) < LOST_M &&
      Math.abs(x) < width &&
      z > -LOST_M &&
      z < depth + LOST_M
    );
  }

  return {
    id: 'places',
    standIns: () => fronts.standIns(),

    update(frame): void {
      frameNow = frame;
      // The fade first: it is what moves the player, and everything below is about where he is.
      const moved = fade.step(frame.held ? 0 : frame.deltaS);
      if (inside !== null && !moved && !stillInside(inside, frame)) {
        // Moved out by somebody who did not say so first. It is still leaving.
        abandon();
      }
      if (inside === null) {
        lamps ??= findLamps();
        const level = levelOf(lamps.sky) + levelOf(lamps.street) + levelOf(lamps.sun) * 0.35;
        fronts.update(frame, { indoors: false, level });
      } else if (moved) {
        fronts.update(frame, { indoors: true, level: 1 });
      }
      lightRoom(frame);
      meal.step(frame);
      cone.step(frame);
      if (inside !== null && !moved) {
        const isBusy = panel !== null || fade.busy;
        const seat = sitting?.settled === true ? sitting.seat : null;
        inside.visit?.step(frame, toRoom(inside, frame.player), isBusy, seat);
      }
      if (inside !== null) {
        for (const { mesh, part } of inside.moving) mesh.rotation.set(...part.turn(frame.elapsedS));
      }
      if (panel !== null && (panelDone || !frame.player.alive)) closePanel();
      panel?.update(frame.held ? 0 : frame.deltaS);
      if (!moved) {
        followTheSky();
        stepSeat(frame);
        stepDoors(frame);
      }
      // On the frame of a move the frame still says where the player was.
      offer = moved ? null : findOffer(frame);
    },

    prompt(): string | null {
      switch (offer?.kind) {
        case 'enter':
          return `to enter ${offer.door.name}`;
        case 'closed':
          return 'to try the door';
        case 'exit':
          return 'to go outside';
        case 'counter':
          return inside?.plan.counterPrompt ?? null;
        case 'shelf':
          return inside?.visit?.prompt() ?? null;
        case 'seat':
          return inside?.latteBought === true && host.isCareer !== true
            ? 'to sit down and open your laptop'
            : 'to sit down';
        case 'eat':
          return 'to eat';
        case 'laptop':
          // Nothing is offered that the next press would refuse.
          if (host.isCareer === true) return null;
          return 'to open your laptop (move to stand up)';
        case undefined:
          return null;
      }
    },

    interact(): boolean {
      if (frameNow === null) return false;
      // On a chair the button is the table's: while the food is on its way, or in the mouth, it
      // must not get as far as the bag and the phone.
      if (offer === null) return sitting !== null && panel === null;
      const taken = offer;
      offer = null;
      if (taken.kind === 'enter') useDoor(taken.door, false);
      else if (taken.kind === 'closed') tryClosed(taken.door);
      else if (taken.kind === 'exit') useDoor(null, false);
      else if (taken.kind === 'laptop') tryLaptop();
      else if (taken.kind === 'eat') eatSushi();
      else if (inside !== null) {
        if (taken.kind === 'seat') sitDown(inside, taken.seat, frameNow);
        else if (taken.kind === 'shelf') inside.visit?.use();
        else openShop(inside);
      }
      return true;
    },

    useItem(kind: ItemKind): boolean {
      if (kind === 'sushi') return eatSushi();
      if (kind !== 'laptop') return false;
      if (panel === null && !fade.busy) tryLaptop();
      return true;
    },

    collectBlockers(x, z, radiusM, out: Blocker[]): void {
      if (inside === null) fronts.collectBlockers(x, z, radiusM, out);
    },

    landAt: (x, z) => fronts.landAt(x, z),

    get room(): Room | null {
      return inside?.floor ?? null;
    },

    get hands() {
      return meal.hands ?? cone.hands ?? inside?.visit?.hands ?? null;
    },

    get isSittingDown(): boolean {
      return sitting !== null;
    },

    get busy(): boolean {
      return panel !== null || (fade.busy && !walking);
    },

    vacate(): void {
      // Or a door already closing behind them takes them into the shop from wherever they end up.
      fade.forget();
      closePanel();
      abandon();
      // Now, because the picture of the new place is drawn before the next update.
      if (frameNow !== null) lightRoom(frameNow);
      offer = null;
    },

    dispose(): void {
      clearInside();
      closePanel();
      forgetPrepared();
      meal.dispose();
      cone.stop();
      if (frameNow !== null) lightRoom(frameNow);
      fronts.dispose();
      fade.dispose();
      scene.updateMatrixWorld();
    },
  };
}

/** Minutes of the day as a sign on a door has them: 7 am, 8:30 am. */
function clockText(minutes: number): string {
  const [hour, past] = [Math.floor(minutes / 60) % 24, minutes % 60];
  const shown = `${String(hour % 12 === 0 ? 12 : hour % 12)}${past === 0 ? '' : `:${String(past).padStart(2, '0')}`}`;
  return `${shown} ${hour < 12 ? 'am' : 'pm'}`;
}

/** Where there is no coffee there is no office either. */
const sellsLattes = (plan: RoomPlan): boolean => plan.menu.some(({ latte }) => latte === true);

function nearestSeat(seats: readonly Seat[], x: number, z: number): [Seat | null, number] {
  let [nearest, nearestM]: [Seat | null, number] = [null, Number.POSITIVE_INFINITY];
  for (const seat of seats) {
    const away = Math.hypot(x - seat.x, z - seat.z);
    if (away < nearestM) [nearest, nearestM] = [seat, away];
  }
  return [nearest, nearestM];
}

/** On the counter in front of whoever is ordering. */
const dishSpot = ({ origin, plan }: Pick<Inside, 'origin' | 'plan'>): Point => [
  origin.x + plan.counter.x - 0.42,
  origin.y + BAR.ledgeY + 0.01,
  origin.z + BAR.ledgeZ,
];

function toRoom(
  at: { readonly origin: Inside['origin'] },
  point: { readonly x: number; readonly y: number; readonly z: number },
): { x: number; y: number; z: number } {
  return { x: point.x - at.origin.x, y: point.y - at.origin.y, z: point.z - at.origin.z };
}
