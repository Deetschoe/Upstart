/**
 * The companies of the city: a street door, a lobby, an elevator and an office upstairs. One room
 * exists at a time, a long way under its own door, and nothing of it is left when the player is
 * outside again.
 */

import type { CompanyBuilding, CompanyCatalogue, CompanyRecord } from '@upstart/shared';
import { Mesh } from 'three';

import { createDoorFade } from '../places/door-fade.js';
import { DOOR_W } from '../places/door-leaf.js';
import { DOORS, fromDoor } from '../places/doors.js';
import { freeSpot } from '../places/free-spot.js';
import type { PlacePanel } from '../places/panel.js';
import { armInRoom } from '../places/room-camera.js';
import type { Spot } from '../places/room-kit.js';
import { onFloor } from '../places/rooms.js';
import { placeStandIns } from '../places/stand-ins.js';
import { utcMsToClockMinutes } from '../gameplay/city-clock.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type {
  Room,
  StagedPerson,
  WorldFrame,
  WorldHost,
  WorldLayer,
} from '../runtime/world-layer.js';
import { setOfficeDoorways } from '../world/doorways.js';
import type { CareerDoor, CompaniesOptions, WorkJob } from './contract.js';
import { parcelStandIn } from './courier-parcel.js';
import { createElevatorPanel, elevatorStops } from './elevator-panel.js';
import { markOf, streetColour } from './entrance-marks.js';
import { createIndoorLight } from './indoor-light.js';
import { createStreetDoors, type Entrance } from './lobby-doors.js';
import { buildLobby, LOBBY_ARRIVAL, LOBBY_ELEVATOR } from './lobby.js';
import { staffLobby, staffOffice, stagePerson } from './office-people.js';
import { FROM_ELEVATOR, type CareerRoom, type Origin } from './office-room.js';
import { createSigns } from './office-signs.js';
import { createOfficeTalk } from './office-talk.js';
import { accentOf } from './office-themes.js';
import { buildOffice, hexOf, type Office } from './offices.js';
import { createRallyCorner } from './rally-corner.js';
import type { RallyPanel } from './rally-panel.js';

const OWNER = 'companies';
/** As far down as the shops, which are never open at the same time. */
const ROOM_Y = -120;
/**
 * Metres between a room and the nearest café door, on the map. Whoever keeps the shops looks only
 * at where the player is on it, and would open one of them for somebody a hundred metres below.
 */
const CLEAR_OF_SHOPS_M = 45;
/** Not the shops' own number, which their layer takes as a sign that it has to put it back. */
const INDOOR_FAR_M = 61;
const REACH_M = 1.8;
/** From the free pad on the sofa to whoever may pick it up. */
const PAD_REACH_M = 2.2;
const FACING_RAD = 0.9;
const WALKING_MPS = 0.5;
const THROUGH_IN_M = 0.62;
const THROUGH_OUT_M = 1.15;
const INSIDE_M = 0.95;
/** The next chair is closer than it looks: somebody at his own desk means the desk. */
const DESK_FIRST = 0.6;
/**
 * Who comes out looks along the pavement: looking straight out puts the camera in the doorway.
 * And towards the hinge, for from there the open door would stand between the camera and them.
 */
const ALONG_RAD = -1.55;
/** What is left of the light in an office at night: the street, and somebody's screen. */
const LIGHTS_OUT = 0.34;
const OPEN: CareerDoor = Object.freeze({ open: true, missing: [] });

type Where =
  | { readonly kind: 'lobby'; readonly building: CompanyBuilding }
  | {
      readonly kind: 'office';
      readonly building: CompanyBuilding;
      readonly company: CompanyRecord;
    };

interface Inside {
  readonly where: Where;
  readonly entrance: Entrance;
  readonly origin: Origin;
  readonly built: CareerRoom;
  readonly office: Office | null;
  readonly meshes: readonly Mesh[];
  /** What moves by itself in here, if anything does. */
  readonly arm: Mesh | null;
  readonly room: Room;
}

type Offer =
  | { readonly kind: 'enter'; readonly entrance: Entrance }
  | { readonly kind: 'exit' }
  | { readonly kind: 'elevator' }
  | { readonly kind: 'play' }
  | { readonly kind: 'work'; readonly job: WorkJob | null; readonly noWork: string };

/** Into (-pi, pi]. */
const turned = (rad: number): number => Math.atan2(Math.sin(rad), Math.cos(rad));

/** In the room's own metres. */
const STREET_DOOR = Object.freeze({ x: 0, z: 0 });
const OFFICE_ELEVATOR = Object.freeze({ x: 0, z: 0.6 });

/** Where to put the rooms of one entrance. */
export function roomOrigin(foot: { readonly x: number; readonly z: number }): Origin {
  const steps = [0, 60, -60, 120, -120];
  for (const dx of steps) {
    for (const dz of steps) {
      const at = { x: foot.x + dx, y: ROOM_Y, z: foot.z + dz };
      // Rooms run up to thirty metres the way of z.
      const clear = DOORS.every(
        (door) =>
          door.world !== 'city' ||
          Math.hypot(door.x - at.x, Math.max(0, at.z - door.z, door.z - at.z - 34)) >
            CLEAR_OF_SHOPS_M,
      );
      if (clear) return at;
    }
  }
  return { x: foot.x, y: ROOM_Y, z: foot.z };
}

export interface CompaniesLayer extends WorldLayer {
  /**
   * Where to go next in the room the player is in, on the way to a company or, with `null`, to
   * anywhere outside: the elevator, the street door, whoever is waiting, the desk. `null` outside.
   */
  stepTo(companyId: string | null): { readonly x: number; readonly z: number } | null;
}

export function createCompaniesLayer(
  options: CompaniesOptions,
): (host: WorldHost) => CompaniesLayer {
  return (host) => createLayer(host, options);
}

function createLayer(host: WorldHost, options: CompaniesOptions): CompaniesLayer {
  const { director } = options;
  const { budget, materials, mixer } = host;
  const signs = createSigns();
  const doors = createStreetDoors(host, signs);
  const fade = createDoorFade(host.container);
  const indoor = createIndoorLight(host.scene, INDOOR_FAR_M);
  const talk = createOfficeTalk(() => utcMsToClockMinutes(host.skyMs?.() ?? Date.now()));
  const corner = createRallyCorner(host, (hasCup) => {
    talk.passOn(
      hasCup
        ? 'You won the cup! It never leaves the room, so you have to keep coming in to look at it.'
        : 'We all watched that. Go again. Everybody goes again.',
    );
  });

  const buildings = new Map<string, CompanyBuilding>();
  const tenants = new Map<string, readonly CompanyRecord[]>();
  let isAsked = false;
  let isGone = false;

  let inside: Inside | null = null;
  let workedS = 0;
  let offer: Offer | null = null;
  /** How far the desk with work on it is, so that a neighbour does not answer for it. */
  let deskM = Number.POSITIVE_INFINITY;
  let panel: PlacePanel | null = null;
  /** The same as `panel` while that is the one with the game in it. */
  let game: RallyPanel | null = null;
  let isPanelDone = false;
  /** Through a door on foot, he keeps walking behind the fade. */
  let isWalkingThrough = false;
  let frameNow: WorldFrame | null = null;
  /** What the people on stage were put there for. */
  let stagedFor: string | null = null;
  let hasStaged = false;
  /** Whoever the director has waiting in this office. */
  let waiting: Readonly<{ x: number; z: number }> | null = null;

  const isNight = (): boolean => CITY_UNIFORMS.night.value > 0.5;
  /** Nobody works at night, whatever the sky does by then. */
  const isClosed = (): boolean => director?.isNight?.() === true;

  // -- The companies -----------------------------------------------------------------------------

  /** The colour a building wears outside is that of whoever it is known for. */
  function colourOf(buildingId: string): string {
    const there = tenants.get(buildingId) ?? [];
    const known = there.find(({ tier }) => tier === 'landmark') ?? there[0];
    return known === undefined ? '#3f6f8f' : accentOf(known, there.indexOf(known));
  }
  /** Which of the building's companies it is, so that the one upstairs gets another room. */
  const neighbourOf = (company: CompanyRecord): number =>
    Math.max(0, (tenants.get(company.buildingId) ?? []).indexOf(company));

  function setEntrances(): void {
    const entrances: Entrance[] = [...buildings.values()].map(({ id, name, door }) => ({
      id: `building ${id}`,
      sign: name,
      foot: door,
      hex: streetColour(colourOf(id)),
      mark: markOf(id),
    }));
    doors.setEntrances(entrances);
    setOfficeDoorways(entrances.map(({ foot }) => foot));
  }

  function open(catalogue: CompanyCatalogue): void {
    for (const building of catalogue.buildings) {
      const there = catalogue.companies
        .filter(({ buildingId, withdrawn }) => buildingId === building.id && !withdrawn)
        .sort((a, b) => a.floor - b.floor || a.name.localeCompare(b.name));
      // A door with nobody behind it is a wall.
      if (there.length === 0) continue;
      buildings.set(`building ${building.id}`, building);
      tenants.set(building.id, there);
    }
    setEntrances();
  }

  function load(): void {
    isAsked = true;
    setEntrances();
    // Through a promise, so that one that throws at once is caught like any other.
    Promise.resolve()
      .then(() => options.catalogue())
      .then((catalogue) => {
        if (!isGone) open(catalogue);
      })
      .catch((error: unknown) => {
        console.warn('[upstart] The city has no companies in it.', error);
      });
  }

  const doorOf = (companyId: string): CareerDoor => director?.door(companyId) ?? OPEN;

  // -- Rooms -------------------------------------------------------------------------------------

  function clear(): void {
    if (inside === null) return;
    for (const mesh of inside.meshes) {
      budget.remove(mesh.name);
      mesh.geometry.dispose();
    }
    inside = null;
  }

  function show(where: Where, entrance: Entrance, origin: Origin): Inside {
    clear();
    const night = isNight();
    let office: Office | null = null;
    let built: CareerRoom;
    if (where.kind === 'lobby') {
      const { id, name } = where.building;
      const colour = colourOf(id);
      signs.directory(name, tenants.get(id) ?? [], colour);
      built = buildLobby(where.building, origin, night, hexOf(colour));
    } else {
      const neighbour = neighbourOf(where.company);
      signs.office(where.company, accentOf(where.company, neighbour));
      built = office = buildOffice(where.company, origin, night, neighbour);
    }
    const paint = materials.get('interiors');
    const body = new Mesh(built.body, paint);
    body.name = 'company-room';
    const meshes: Mesh[] = [body];
    if (built.signs !== null) {
      const names = new Mesh(built.signs, signs.material);
      names.name = 'company-room-signs';
      meshes.push(names);
    }
    for (const mesh of meshes) {
      mesh.position.set(origin.x, origin.y, origin.z);
      mesh.castShadow = false;
      // The sun is on its way through the city above.
      mesh.receiveShadow = false;
      budget.addMergedStatic(mesh.name, mesh, 'the office, lobby or room the player is in');
    }
    if (office?.arena !== undefined) {
      const picture = corner.screen(office.arena, origin);
      budget.addMergedStatic(picture.name, picture, 'the tournament on the big screen');
      meshes.push(picture);
    }
    const { size, blockers, moving } = built;
    let arm: Mesh | null = null;
    if (moving !== undefined) {
      const robot = new Mesh(moving.geometry, paint);
      robot.name = 'company-room-arm';
      robot.castShadow = robot.receiveShadow = false;
      robot.position.set(origin.x + moving.at.x, origin.y + moving.at.y, origin.z + moving.at.z);
      budget.addMergedStatic(
        robot.name,
        robot,
        'what moves by itself in there: a robot, a satellite',
      );
      meshes.push(robot);
      arm = robot;
    }
    inside = {
      where,
      entrance,
      origin,
      built,
      office,
      meshes,
      arm,
      room: {
        id: where.kind === 'office' ? where.company.id : entrance.id,
        floorAt: (x, z) => (onFloor({ size }, x - origin.x, z - origin.z) ? origin.y : null),
        blockers,
        get seatM() {
          return deskM;
        },
        armClear: (from, to) => armInRoom(size, origin, from, to),
      },
    };
    if (where.kind === 'office') {
      director?.visited(where.company.id);
      options.onVisit?.(where.company);
    }
    stage();
    return inside;
  }

  const placeAt = (at: Inside, spot: Spot): void => {
    host.movePlayer(
      { x: at.origin.x + spot.x, z: at.origin.z + spot.z, headingRad: spot.headingRad },
      at.origin.y,
    );
  };

  /** The robot goes on while the player talks, and stops when the game does. */
  function work(deltaS: number): void {
    const moving = inside?.built.moving;
    if (inside === null || inside.arm === null || moving === undefined) return;
    workedS += deltaS;
    const { turnRad, downM } = moving.pose(workedS);
    // Everything along the back wall is built facing it.
    inside.arm.rotation.y = Math.PI + turnRad;
    inside.arm.position.y = inside.origin.y + moving.at.y - downM;
  }

  /** The player has been taken somewhere else, or the world has. */
  function abandon(): void {
    if (inside === null) return;
    clear();
    stage();
  }

  const isStillInside = (at: Inside, { player }: WorldFrame): boolean =>
    Math.abs(player.y - at.origin.y) < 6 &&
    onFloor({ size: at.built.size }, player.x - at.origin.x, player.z - at.origin.z);

  // -- People ------------------------------------------------------------------------------------

  /** Only when there is somebody new: whoever is staged again starts his day again. */
  function stage(): void {
    const isCity = frameNow?.world === 'city';
    const place = inside === null ? (isCity ? 'street' : 'nowhere') : inside.room.id;
    const key = `${place} ${String(director?.revision ?? 0)} ${String(isClosed())}`;
    if (key === stagedFor) return;
    let people: readonly StagedPerson[] = [];
    const here = inside?.where.kind === 'office' ? inside.where.company : null;
    if (inside === null) {
      if (isCity && director !== null) {
        people = director.outdoors().map((person) => stagePerson(person, person, director));
      }
    } else if (inside.where.kind === 'lobby') {
      people = staffLobby(tenants.get(inside.where.building.id) ?? [], inside.origin, talk);
    } else if (inside.where.kind === 'office' && inside.office !== null) {
      people = staffOffice(inside.where.company, inside.office, inside.origin, director, talk);
    }
    stagedFor = key;
    const first = here === null ? undefined : director?.office(here.id).people[0]?.id;
    waiting = people.find(({ id }) => id === first)?.at ?? null;
    if (people.length === 0 && !hasStaged) return;
    hasStaged = people.length > 0;
    host.stage(OWNER, people);
  }

  // -- Going in, up and out ----------------------------------------------------------------------

  /** Into the dark and out of it, unless something has happened to the player on the way. */
  function go(
    sound: 'street' | 'elevator',
    isWalking: boolean,
    atDark: (frame: WorldFrame) => void,
  ): void {
    isWalkingThrough = sound === 'street' && isWalking;
    if (sound === 'elevator' || !mixer.cue('shopBell')) mixer.doorChime();
    fade.run(() => {
      if (frameNow === null || !frameNow.player.alive || frameNow.player.mode !== 'onFoot') return;
      atDark(frameNow);
    });
  }

  /** The way he was going and looking, seen from the other side of the door. */
  const through = (frame: WorldFrame, turnRad: number) => ({
    headingRad: turned(frame.player.headingRad + turnRad),
    lookRad: turned(Math.atan2(frame.forwardX, frame.forwardZ) + turnRad),
  });
  const nearMiddle = (along: number): number => Math.min(0.4, Math.max(-0.4, along));

  function enter(entrance: Entrance, isWalking: boolean): void {
    go('street', isWalking, (frame) => {
      const building = buildings.get(entrance.id);
      if (building === undefined) return;
      const { along } = fromDoor(entrance.foot, frame.player.x, frame.player.z);
      const { origin } = show({ kind: 'lobby', building }, entrance, roomOrigin(entrance.foot));
      const facing = isWalking
        ? through(frame, -(entrance.foot.headingRad + Math.PI))
        : { headingRad: 0, lookRad: 0 };
      const x = isWalking ? nearMiddle(-along) : 0;
      host.movePlayer({ x: origin.x + x, z: origin.z + INSIDE_M, ...facing }, origin.y);
    });
  }

  function leave(isWalking: boolean): void {
    go('street', isWalking, (frame) => {
      if (inside === null) return;
      const { entrance, origin } = inside;
      const { foot } = entrance;
      const along = isWalking ? nearMiddle(origin.x - frame.player.x) : 0;
      const facing = isWalking
        ? through(frame, foot.headingRad + Math.PI)
        : { headingRad: foot.headingRad + ALONG_RAD, lookRad: foot.headingRad + ALONG_RAD };
      clear();
      host.movePlayer({
        ...freeSpot(foot, along, frame.car, host, doors.collectBlockers),
        ...facing,
      });
      stage();
    });
  }

  function ride(company: CompanyRecord | null): void {
    // It has as long as the elevator takes.
    if (company !== null) talk.prepare(company);
    go('elevator', false, () => {
      if (inside === null) return;
      const { entrance, origin, where } = inside;
      // It may have been locked again since the panel was opened.
      if (company !== null && !doorOf(company.id).open) return;
      const { building } = where;
      if (company === null)
        placeAt(show({ kind: 'lobby', building }, entrance, origin), LOBBY_ARRIVAL);
      else placeAt(show({ kind: 'office', building, company }, entrance, origin), FROM_ELEVATOR);
    });
  }

  function closePanel(): void {
    isPanelDone = false;
    panel?.dispose();
    panel = game = null;
  }

  function openElevator(): void {
    if (inside === null) return;
    const { where } = inside;
    const { building } = where;
    const here = where.kind === 'office' ? where.company : null;
    panel = createElevatorPanel({
      host,
      building,
      stops: elevatorStops(tenants.get(building.id) ?? [], here, doorOf),
      onGo: (company) => {
        if (isPanelDone) return;
        isPanelDone = true;
        ride(company);
      },
      // Taken down on the next frame: this one is still handing round the key that closed it.
      onClose: () => {
        isPanelDone = true;
      },
    });
  }

  function play(): void {
    panel = game = corner.play(() => {
      isPanelDone = true;
    });
  }

  // -- What the button would do ------------------------------------------------------------------

  function indoorOffer(at: Inside, frame: WorldFrame): Offer | null {
    deskM = Number.POSITIVE_INFINITY;
    const { player } = frame;
    const x = player.x - at.origin.x;
    const z = player.z - at.origin.z;
    const isNear = (spot: { x: number; z: number }, reachM: number): boolean =>
      Math.hypot(spot.x - x, spot.z - z) < reachM;
    if (at.where.kind === 'office') {
      if (
        director !== null &&
        at.office !== null &&
        options.isWorking?.() !== true &&
        isNear(at.office.workDesk, 1.5)
      ) {
        const { work, noWork } = director.office(at.where.company.id);
        if (work !== null) {
          const { workDesk } = at.office;
          deskM = DESK_FIRST * Math.hypot(workDesk.x - x, workDesk.z - z);
        }
        return { kind: 'work', job: work, noWork };
      }
      const pad = at.office?.arena?.pad;
      if (pad !== undefined && isNear(pad, PAD_REACH_M)) {
        deskM = DESK_FIRST * Math.hypot(pad.x - x, pad.z - z);
        return { kind: 'play' };
      }
      return isNear(OFFICE_ELEVATOR, 1.4) ? { kind: 'elevator' } : null;
    }
    if (Math.abs(x) < DOOR_W && z < REACH_M) {
      const isWalkingOut =
        z < THROUGH_IN_M &&
        Math.abs(x) < DOOR_W / 2 &&
        player.speedMps > WALKING_MPS &&
        Math.abs(turned(player.headingRad - Math.PI)) < FACING_RAD;
      if (isWalkingOut) leave(true);
      return { kind: 'exit' };
    }
    return isNear(LOBBY_ELEVATOR, 1.5) ? { kind: 'elevator' } : null;
  }

  function outdoorOffer(frame: WorldFrame): Offer | null {
    const { player } = frame;
    // In somebody else's room, which is under a street like any other.
    if (frame.world !== 'city' || (host.room?.() ?? null) !== null) return null;
    const entrance = doors.nearest(player.x, player.z);
    if (entrance === null) return null;
    const { foot, id } = entrance;
    const { along, out } = fromDoor(foot, player.x, player.z);
    if (out < -0.6 || Math.hypot(along, out) > REACH_M + 0.3) return null;
    const isWalkingIn =
      doors.isOpen(id) &&
      out < THROUGH_OUT_M &&
      Math.abs(along) < DOOR_W / 2 &&
      player.speedMps > WALKING_MPS &&
      Math.abs(turned(player.headingRad - foot.headingRad - Math.PI)) < FACING_RAD;
    if (isWalkingIn) enter(entrance, true);
    return { kind: 'enter', entrance };
  }

  function findOffer(frame: WorldFrame): Offer | null {
    const { alive, mode, flying } = frame.player;
    if (!alive || mode !== 'onFoot' || flying || panel !== null || fade.busy) return null;
    return inside === null ? outdoorOffer(frame) : indoorOffer(inside, frame);
  }

  return {
    id: OWNER,
    standIns: () => [...placeStandIns([signs.material]), parcelStandIn(materials)],

    update(frame): void {
      frameNow = frame;
      if (!isAsked && frame.world === 'city') load();
      const isMoved = fade.step(frame.held ? 0 : frame.deltaS);
      if (!isMoved && inside !== null && !isStillInside(inside, frame)) abandon();
      const isDark = inside?.where.kind === 'office' && isClosed();
      indoor.light(inside === null ? null : frame, isDark ? LIGHTS_OUT : 1);
      if (panel !== null && (isPanelDone || !frame.player.alive || inside === null)) closePanel();
      panel?.update(frame.held ? 0 : frame.deltaS);
      work(frame.held ? 0 : frame.deltaS);
      if (inside?.office?.arena !== undefined) {
        corner.step(frame.held ? 0 : frame.deltaS, frame.player, game, !isClosed());
      }
      const isOutside = inside === null && (host.room?.() ?? null) === null;
      doors.update(frame, {
        shown: isOutside && frame.world === 'city',
        light: isClosed() ? 'closed' : isNight() ? 'night' : 'day',
      });
      stage();
      // On the frame of a move the frame still says where the player was.
      offer = isMoved ? null : findOffer(frame);
    },

    prompt(): string | null {
      switch (offer?.kind) {
        case 'enter':
          return `to enter ${offer.entrance.sign}`;
        case 'exit':
          return 'to go outside';
        case 'elevator':
          return 'to call the elevator';
        case 'play':
          return 'to join the tournament';
        case 'work':
          return offer.job === null ? 'to ask about work' : `to start: ${offer.job.title}`;
        case undefined:
          return null;
      }
    },

    interact(): boolean {
      if (offer === null || fade.busy || panel !== null) return false;
      const { kind } = offer;
      if (kind === 'enter') enter(offer.entrance, false);
      else if (kind === 'exit') leave(false);
      else if (kind === 'elevator') openElevator();
      else if (kind === 'play') play();
      else if (offer.job !== null && options.onWork !== undefined) options.onWork(offer.job);
      else host.note(offer.noWork);
      offer = null;
      return true;
    },

    collectBlockers(x, z, radiusM, out): void {
      if (inside === null) doors.collectBlockers(x, z, radiusM, out);
    },
    landAt: (x, z) => (inside === null ? doors.landAt(x, z) : null),

    stepTo(companyId) {
      if (inside === null) return null;
      const { where, origin, office } = inside;
      const inWorld = (spot: { readonly x: number; readonly z: number }) => ({
        x: origin.x + spot.x,
        z: origin.z + spot.z,
      });
      if (where.kind === 'lobby') {
        const isUpstairs = (tenants.get(where.building.id) ?? []).some(
          ({ id }) => id === companyId,
        );
        return inWorld(isUpstairs ? LOBBY_ELEVATOR : STREET_DOOR);
      }
      if (where.company.id !== companyId || office === null) return inWorld(OFFICE_ELEVATOR);
      const hasWork = director !== null && director.office(companyId).work !== null;
      return hasWork || waiting === null ? inWorld(office.workDesk) : waiting;
    },

    get room() {
      return inside?.room ?? null;
    },
    get busy() {
      return panel !== null || (fade.busy && !isWalkingThrough);
    },

    vacate(): void {
      fade.forget();
      closePanel();
      abandon();
      indoor.light(null);
      offer = null;
    },

    dispose(): void {
      isGone = true;
      fade.dispose();
      closePanel();
      clear();
      indoor.light(null);
      if (hasStaged) host.stage(OWNER, []);
      doors.dispose();
      setOfficeDoorways([]);
      corner.dispose();
      signs.dispose();
    },
  };
}
