/**
 * The companies of the city: a street door, a lobby, an elevator and an office upstairs, and the
 * room the player goes home to. One room exists at a time, a long way under its own door, and
 * nothing of it is left when the player is outside again.
 */

import type { CompanyBuilding, CompanyCatalogue, CompanyRecord } from '@upstart/shared';
import {
  Color,
  Mesh,
  type DirectionalLight,
  type HemisphereLight,
  type Light,
  type PerspectiveCamera,
} from 'three';

import { createDoorFade } from '../places/door-fade.js';
import { DOOR_W } from '../places/door-leaf.js';
import { DOORS, fromDoor } from '../places/doors.js';
import { freeSpot } from '../places/free-spot.js';
import type { PlacePanel } from '../places/panel.js';
import { armInRoom } from '../places/room-camera.js';
import type { Spot } from '../places/room-kit.js';
import { onFloor } from '../places/rooms.js';
import { placeStandIns } from '../places/stand-ins.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type {
  Room,
  StagedPerson,
  WorldFrame,
  WorldHost,
  WorldLayer,
  WorldLayerFactory,
} from '../runtime/world-layer.js';
import { setOfficeDoorways } from '../world/doorways.js';
import type { CareerDoor, CompaniesOptions, WorkJob } from './contract.js';
import { parcelStandIn } from './courier-parcel.js';
import { createElevatorPanel, elevatorStops } from './elevator-panel.js';
import { markOf, streetColour } from './entrance-marks.js';
import { buildHome, CAREER_HOME, type BedKind, type HomeRoom } from './home.js';
import { createStreetDoors, type Entrance } from './lobby-doors.js';
import { buildLobby, LOBBY_ARRIVAL, LOBBY_ELEVATOR } from './lobby.js';
import { staffLobby, staffOffice, stagePerson } from './office-people.js';
import { FROM_ELEVATOR, type CareerRoom, type Origin } from './office-room.js';
import { createSigns } from './office-signs.js';
import { buildOffice, type Office } from './offices.js';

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
const FACING_RAD = 0.9;
const WALKING_MPS = 0.5;
const THROUGH_IN_M = 0.62;
const THROUGH_OUT_M = 1.15;
const INSIDE_M = 0.95;
/** The next chair is closer than it looks: somebody at his own desk means the desk. */
const DESK_FIRST = 0.6;
/** The red of the bridge, which no company has. */
const HOME_HEX = 0xb23a24;
/**
 * Who comes out looks along the pavement: looking straight out puts the camera in the doorway.
 * And towards the hinge, for from there the open door would stand between the camera and them.
 */
const ALONG_RAD = -1.55;
const HOME_ID = 'home';
const OPEN: CareerDoor = Object.freeze({ open: true, missing: [] });

type Where =
  | { readonly kind: 'home'; readonly bed: BedKind }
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
  readonly home: HomeRoom | null;
  readonly meshes: readonly Mesh[];
  readonly room: Room;
}

type Offer =
  | { readonly kind: 'enter'; readonly entrance: Entrance }
  | { readonly kind: 'exit' }
  | { readonly kind: 'elevator' }
  | { readonly kind: 'work'; readonly job: WorkJob | null; readonly noWork: string }
  | { readonly kind: 'sleep' };

/** Into (-pi, pi]. */
const turned = (rad: number): number => Math.atan2(Math.sin(rad), Math.cos(rad));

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

export function createCompaniesLayer(options: CompaniesOptions): WorldLayerFactory {
  return (host) => createLayer(host, options);
}

function createLayer(host: WorldHost, options: CompaniesOptions): WorldLayer {
  const { director, home: hasHome = director !== null } = options;
  const { budget, materials, scene, mixer } = host;
  const signs = createSigns();
  const doors = createStreetDoors(host, signs);
  const fade = createDoorFade(host.container);
  const indoorWarm = new Color(1, 0.985, 0.96);

  const buildings = new Map<string, CompanyBuilding>();
  const tenants = new Map<string, readonly CompanyRecord[]>();
  let isAsked = false;
  let isGone = false;

  let inside: Inside | null = null;
  let offer: Offer | null = null;
  /** How far the desk with work on it is, so that a neighbour does not answer for it. */
  let deskM = Number.POSITIVE_INFINITY;
  let panel: PlacePanel | null = null;
  let isPanelDone = false;
  /** Through a door on foot, he keeps walking behind the fade. */
  let isWalkingThrough = false;
  let frameNow: WorldFrame | null = null;
  /** What the people on stage were put there for. */
  let stagedFor: string | null = null;
  let hasStaged = false;
  let farBefore: { readonly camera: PerspectiveCamera; readonly far: number } | null = null;
  let streetBefore: number | null = null;

  const isNight = (): boolean => CITY_UNIFORMS.night.value > 0.5;

  // -- The companies -----------------------------------------------------------------------------

  /** The colour a building wears outside is that of whoever it is known for. */
  function colourOf(buildingId: string): string {
    const there = tenants.get(buildingId) ?? [];
    const known = there.find(({ tier }) => tier === 'landmark') ?? there[0];
    return known?.colour ?? '#3f6f8f';
  }

  function setEntrances(): void {
    const entrances: Entrance[] = [...buildings.values()].map(({ id, name, door }) => ({
      id: `building ${id}`,
      sign: name,
      foot: door,
      hex: streetColour(colourOf(id)),
      mark: markOf(id),
      roof: 'round',
    }));
    if (hasHome) {
      entrances.push({
        id: HOME_ID,
        sign: 'Rooms by the month',
        foot: CAREER_HOME,
        hex: HOME_HEX,
        mark: 'house',
        roof: 'pointed',
      });
    }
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
    let home: HomeRoom | null = null;
    let built: CareerRoom;
    if (where.kind === 'home') {
      built = home = buildHome(where.bed, origin, night);
    } else if (where.kind === 'lobby') {
      signs.directory(where.building.name, tenants.get(where.building.id) ?? []);
      built = buildLobby(where.building, origin, night);
    } else {
      signs.office(where.company);
      built = office = buildOffice(where.company, origin, night);
    }
    const body = new Mesh(built.body, materials.get('interiors'));
    body.name = 'company-room';
    const meshes = [body];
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
    const { size, blockers } = built;
    inside = {
      where,
      entrance,
      origin,
      built,
      office,
      home,
      meshes,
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
    const key = `${place} ${String(director?.revision ?? 0)}`;
    if (key === stagedFor) return;
    let people: readonly StagedPerson[] = [];
    if (inside === null) {
      if (isCity && director !== null) {
        people = director.outdoors().map((person) => stagePerson(person, person, director));
      }
    } else if (inside.where.kind === 'lobby') {
      people = staffLobby(tenants.get(inside.where.building.id) ?? [], inside.origin);
    } else if (inside.where.kind === 'office' && inside.office !== null) {
      people = staffOffice(inside.where.company, inside.office, inside.origin, director);
    }
    stagedFor = key;
    if (people.length === 0 && !hasStaged) return;
    hasStaged = people.length > 0;
    host.stage(OWNER, people);
  }

  // -- Light -------------------------------------------------------------------------------------

  function lightRoom(frame: WorldFrame | null): void {
    const street = scene.getObjectByName('street-light') as Light | undefined;
    if (inside === null || frame === null) {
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

  // -- Going in, up and out ----------------------------------------------------------------------

  /** Into the dark and out of it, unless something has happened to the player on the way. */
  function go(
    sound: 'street' | 'elevator' | 'none',
    isWalking: boolean,
    atDark: (frame: WorldFrame) => void,
  ): void {
    isWalkingThrough = sound === 'street' && isWalking;
    if (sound === 'elevator' || (sound === 'street' && !mixer.cue('shopBell'))) mixer.doorChime();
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
      const where: Where | null =
        entrance.id === HOME_ID
          ? { kind: 'home', bed: director?.bed?.() ?? 'plain' }
          : building === undefined
            ? null
            : { kind: 'lobby', building };
      if (where === null) return;
      const { along } = fromDoor(entrance.foot, frame.player.x, frame.player.z);
      const { origin } = show(where, entrance, roomOrigin(entrance.foot));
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
    go('elevator', false, () => {
      if (inside === null || inside.where.kind === 'home') return;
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
    panel = null;
  }

  function openElevator(): void {
    if (inside === null || inside.where.kind === 'home') return;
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

  function sleep(): void {
    if (director === null) return;
    go('none', false, () => {
      if (inside === null) return;
      options.beforeSleep?.();
      director.sleep();
      options.onSleep?.();
      const bed = director.bed?.() ?? 'plain';
      const { where, entrance, origin } = inside;
      // Paid for, or not: it is there in the morning.
      if (where.kind === 'home' && where.bed !== bed) show({ kind: 'home', bed }, entrance, origin);
      if (inside.home !== null) placeAt(inside, inside.home.bedside);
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
      return isNear({ x: 0, z: 0.6 }, 1.4) ? { kind: 'elevator' } : null;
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
    if (at.where.kind === 'lobby') return isNear(LOBBY_ELEVATOR, 1.5) ? { kind: 'elevator' } : null;
    return at.home !== null && isNear(at.home.bedside, 1.4) ? { kind: 'sleep' } : null;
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
      lightRoom(frame);
      if (panel !== null && (isPanelDone || !frame.player.alive || inside === null)) closePanel();
      panel?.update(frame.held ? 0 : frame.deltaS);
      const isOutside = inside === null && (host.room?.() ?? null) === null;
      doors.update(frame, { shown: isOutside && frame.world === 'city', night: isNight() });
      stage();
      // On the frame of a move the frame still says where the player was.
      offer = isMoved ? null : findOffer(frame);
    },

    prompt(): string | null {
      switch (offer?.kind) {
        case 'enter':
          return offer.entrance.id === HOME_ID ? 'to go home' : `to enter ${offer.entrance.sign}`;
        case 'exit':
          return 'to go outside';
        case 'elevator':
          return 'to call the elevator';
        case 'work':
          return offer.job === null ? 'to ask about work' : `to start: ${offer.job.title}`;
        case 'sleep':
          return director?.sleepPrompt() ?? null;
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
      else if (kind === 'sleep') sleep();
      else if (offer.job !== null && options.onWork !== undefined) options.onWork(offer.job);
      else host.note(offer.noWork);
      offer = null;
      return true;
    },

    collectBlockers(x, z, radiusM, out): void {
      if (inside === null) doors.collectBlockers(x, z, radiusM, out);
    },
    landAt: (x, z) => (inside === null ? doors.landAt(x, z) : null),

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
      lightRoom(null);
      offer = null;
    },

    dispose(): void {
      isGone = true;
      fade.dispose();
      closePanel();
      clear();
      lightRoom(null);
      if (hasStaged) host.stage(OWNER, []);
      doors.dispose();
      setOfficeDoorways([]);
      signs.dispose();
    },
  };
}
