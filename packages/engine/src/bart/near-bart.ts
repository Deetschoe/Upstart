/**
 * Going down, through the gates, into a train and out again somewhere else. Fetched when somebody
 * comes near a station.
 *
 * A ride is a trick with two parts. The player stands still, forty metres under where they got in,
 * and the station goes by; friends on the platform do not see them hang in the air. Half way, where
 * there is nothing but tunnel, they are put into the next station's tunnel, which looks the same.
 */

import type { PerspectiveCamera } from 'three';

import { createVoices } from '../audio/voices.js';
import { createDoorFade } from '../places/door-fade.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type { Room, StagedPerson, WorldFrame, WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import type { Purse } from './card-key.js';
import { createCard } from './card.js';
import { createGates, isPaid } from './gates.js';
import { createKit, trainSpan, WAYS, type Kit, type TrainNow } from './kit.js';
import { AIRPORT, DOORS_CLOSE_S, DOORS_SHUT_S, DWELL_S, FULL_MPS, isLast, LEAST_FARE, nextStop, type Way } from './line.js'; // prettier-ignore
import { createOutdoors, LEVEL_BELOW } from './outdoors.js';
import { openMachine, openStops, type PlacePanel } from './panels.js';
import { isTaken, type Riders } from './people.js';
import { acrossShaft, alongShaft, APRON_M, BOOTH, GATES_Z, HALL, HOLE_M, isAir, PLATFORM, PLATFORM_Y, shaftFloor, shaftX, shaftZ, STAIR, zoneAt, type Shaft, type Wall, type Zone } from './plan.js'; // prettier-ignore
import { ridingAt } from './ride.js';
import type { Site } from './site.js';
import { createSites } from './sites.js';
import { collectSolids, solidOf, type Solid } from './solid.js';
import { createSounds } from './sounds.js';
import { localX, localZ, STATIONS, worldX, worldZ } from './stations.js';
import { COURT_U, houseAt } from './street-plan.js';
import { aisleWalls, CAR_HIGH_M, inX, inZ, isAboard, outX, outZ, SEATS, SIDE_M, trackOf, TRAIN_M, trainWalls, type Track } from './train-plan.js'; // prettier-ignore
import { abs, atan2, clamp, cosOf, hypot, max, min, PI, signOf, sinOf } from './numbers.js'; // prettier-ignore

const OWNER = 'bart';
const BUILD_M = 320;
const OPEN_M = 250;
const SHUT_M = 300;
const LOOK_DOWN_M = 90;
const STEPS_M = 60;
const PEOPLE_M = 75;
const CHECK_S = 0.25;
/** So far down is whoever rides, and the tunnel with them. */
const RIDE_Y = -40;
/** This far above the floor of the train, and they are not on it any more. */
const OFF_RIDE_M = 12;
const FALL_S = 2.6;
/** Out of a station's house: so far from its door, and looking so much along the front of it. */
const OUT_OF_DOOR_M = 2.2;
const OUT_LOOK_RAD = 1.1;
const FALL_HURT = 25;
const FALL_FINE = 10;
const JUMP_FINE = 25;
const JUMP_FINED = 0.35;
const CAMERA_STEPS = 14;
/** 24th St Mission. */
const HOME_STATION = 5;
/** South of here a place on the map is the airport's. */
const AIRPORT_Z = 16_500;
const TURN = PI * 2;

interface Ride {
  readonly way: Way;
  readonly run: number;
  readonly track: Track;
  /** The station whose metres the player stands in. */
  at: number;
  boardedAt: number;
  /** What was called out last. */
  called: number;
}

type Offer =
  | { readonly kind: 'down' | 'up' | 'machine' | 'busker' | 'stops' }
  | { readonly kind: 'sit'; readonly way: Way; readonly seat: number };

export interface NearBart {
  readonly room: Room | null;
  readonly busy: boolean;
  readonly isSitting: boolean;
  step(frame: WorldFrame): void;
  prompt(): string | null;
  interact(): boolean;
  landAt(x: number, z: number): number | null;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  collectMovers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  vacate(): void;
  /** The card in the save has been thrown away: no longer the one in the pocket either. */
  forgetCard(): void;
  dispose(): void;
}

type Point = Readonly<Record<'x' | 'y' | 'z', number>>;
const within = ({ f, plan }: Site, { x, y, z }: Point): readonly [number, number, number] => [
  localX(f, x, z),
  y - plan.y,
  localZ(f, x, z),
];
const outside = ({ f }: Site, x: number, z: number): { x: number; z: number } => ({
  x: worldX(f, x, z),
  z: worldZ(f, x, z),
});

/** The nearest way into a station from the street, for whoever is up there. */
export function awayFrom(station: number, x: number, z: number): number {
  const at = STATIONS[station];
  if (at === undefined) return Infinity;
  if (at.house !== null) return hypot(at.house.x - x, at.house.z - z);
  const f = { x: at.x, z: at.z, sin: sinOf(at.yaw), cos: cosOf(at.yaw) };
  return min(...at.entrances.map((e) => hypot(worldX(f, e.x, e.z) - x, worldZ(f, e.x, e.z) - z)));
}

export function createNearBart(host: WorldHost): NearBart {
  const { scene, mixer, wallet, haptics } = host;
  const sites = createSites(host);
  const outdoors = createOutdoors(scene);
  const gates = createGates();
  const sounds = createSounds(mixer);
  const voices = createVoices(mixer);
  const fade = createDoorFade(host.container);
  let purse: Purse = host.isCareer === true ? 'career' : 'own';
  const card = createCard(purse);

  let kit: Kit | null = null;
  let kitJob: Generator<undefined, Kit> | null = createKit(host);
  /** Whose floor the player is on, `null` up in the street. */
  let here: number | null = null;
  let ride: Ride | null = null;
  /** How far the start of the train has moved them from its doors into the aisle, 0–1. */
  let aisle = 0;
  /** Where they are being taken in the dark. */
  let target: number | null = null;
  let zone: Zone | null = null;
  let offer: Offer | null = null;
  let panel: PlacePanel | null = null;
  let isPanelDone = false;
  let isSeated = false;
  let isStaged = false;
  /** Lent by the agent. Nobody stops somebody with a traffic cone. */
  let hasCone = false;
  let fallS = 0;
  let checkS = 0;
  let nearest: number | null = null;
  let isDriving = false;
  let level = LEVEL_BELOW;
  let pausedS = 0;
  let wasAtMs = performance.now();
  let nowS = Date.now() / 1000;
  let stepS = 1 / 60;
  let warned = '';
  let isShown = false;
  const me = { x: 0, y: 0, z: 0 };

  const siteHere = (): Site | null => (here === null ? null : sites.get(here));
  const deepY = (): number => (ride === null ? 0 : RIDE_Y);

  // -- Walls -------------------------------------------------------------------------------------

  let leafOf: readonly Wall[] = [];
  let leafAt: Site | null = null;
  let leafSolids: Solid[] = [];
  function leaves(site: Site): Solid[] {
    if (leafOf !== gates.walls || leafAt !== site) {
      leafOf = gates.walls;
      leafAt = site;
      leafSolids = leafOf.map((at) => solidOf(site.f, at, site.plan.y));
    }
    return leafSolids;
  }
  const hulls = new Map<string, readonly Solid[]>();
  function hull(site: Site, track: Track, isOpen: boolean, dy: number): readonly Solid[] {
    const key = [site.station.index, track, isOpen, dy].join();
    let known = hulls.get(key);
    if (known === undefined) {
      known = trainWalls(track, 0, isOpen).map((at) => solidOf(site.f, at, site.plan.y + dy));
      if (hulls.size > 16) hulls.clear();
      hulls.set(key, known);
    }
    return known;
  }
  const isStanding = ({ offset }: TrainNow): boolean => offset !== null && abs(offset) < 0.02;

  function trainInWay(site: Site, now: TrainNow): readonly Solid[] {
    if (now.offset === null) return [];
    if (isStanding(now)) return hull(site, now.track, now.doors > 0.6, 0);
    const [z0, z1] = trainSpan(now);
    const [from, to] = [max(z0, -PLATFORM.z), min(z1, PLATFORM.z)];
    if (from >= to) return [];
    const x = now.track * (PLATFORM.x + 0.15);
    const at = { ax: x, az: from, bx: x, bz: to, low: PLATFORM_Y - 1, high: PLATFORM_Y + 3, half: 0.05 }; // prettier-ignore
    return [solidOf(site.f, at, site.plan.y)];
  }

  /** A step of an escalator takes along who stands on it, by pushing from behind. */
  function belt(site: Site, x: number, z: number, out: Blocker[]): void {
    if (hypot(x - me.x, z - me.z) > 0.6) return;
    const [lx, , lz] = within(site, { x, y: 0, z });
    for (const at of [...site.plan.shafts, site.plan.well]) {
      const [s, u] = [alongShaft(at, lx, lz), acrossShaft(at, lx, lz)];
      const way = signOf(u);
      if (abs(u) < STAIR.belt.from - 0.1 || abs(u) > STAIR.half) continue;
      if (way > 0 ? s < 0.05 || s > at.run + 0.15 : s < -0.1 || s > at.run) continue;
      if (abs(me.y - site.plan.y - shaftFloor(at, s)) > 0.6) continue;
      const behind = s - way * (0.35 - STAIR.mps * stepS + 0.05);
      const [a, b] = [u - 0.3, u + 0.3];
      const wall = { ...across(at, behind, a, b), low: at.foot - 1, high: at.top + 2, half: 0.05 };
      out.push(solidOf(site.f, wall, site.plan.y).blocker);
    }
  }
  const across = (at: Shaft, s: number, a: number, b: number): Pick<Wall, 'ax' | 'az' | 'bx' | 'bz'> => ({
    ax: shaftX(at, s, a), az: shaftZ(at, s, a), bx: shaftX(at, s, b), bz: shaftZ(at, s, b),
  }); // prettier-ignore

  /** The low sides of an escalator, as far as they are at the height of whoever stands there. */
  function balustrades(site: Site, out: Blocker[]): void {
    const { plan, f } = site;
    const [lx, , lz] = within(site, me);
    for (const at of [...plan.shafts, plan.well]) {
      const s = alongShaft(at, lx, lz);
      if (s < -1 || s > at.run + 1 || abs(acrossShaft(at, lx, lz)) > STAIR.half) continue;
      const [from, to] = [clamp(s - 1, 0.2, at.run - 0.2), clamp(s + 1, 0.2, at.run - 0.2)];
      if (to - from < 0.05) continue;
      const high = shaftFloor(at, s) + 0.9;
      for (const u of [-STAIR.rail, STAIR.rail]) {
        const wall = {
          ax: shaftX(at, from, u), az: shaftZ(at, from, u), bx: shaftX(at, to, u), bz: shaftZ(at, to, u),
          low: at.foot - 1, high, half: 0.06,
        }; // prettier-ignore
        out.push(solidOf(f, wall, plan.y).blocker);
      }
    }
  }

  // -- The room ----------------------------------------------------------------------------------

  /** The train that stands there with this place inside it, or in its doors. */
  function trainAt(lx: number, lz: number): TrainNow | null {
    if (kit === null) return null;
    for (const way of WAYS) {
      const now = kit.trains[way];
      if (ride !== null ? ride.way !== way : !isStanding(now)) continue;
      if (abs(inX(now.track, lx)) < SIDE_M + 0.25 && abs(inZ(now.track, lz, 0)) < TRAIN_M)
        return now;
    }
    return null;
  }

  const room: Room = {
    id: 'bart',
    blockers: [],
    nearM: 0.12,
    floorAt(x, z): number | null {
      const site = siteHere();
      if (site === null) return null;
      const { plan } = site;
      if (ride !== null) return plan.y + RIDE_Y + PLATFORM_Y;
      const [lx, ly, lz] = within(site, { x, y: me.y, z });
      if (ly < PLATFORM_Y + 3 && ly > PLATFORM_Y - 0.7 && trainAt(lx, lz) !== null)
        return plan.y + PLATFORM_Y;
      const floor = zoneAt(plan, lx, ly, lz)?.floor(lx, lz) ?? null;
      return floor === null ? null : plan.y + floor;
    },
    armClear(from, to): number {
      const site = siteHere();
      if (site === null) return 1;
      const { plan } = site;
      const deep = deepY();
      const [ax, ay, az] = within(site, { ...from, y: from.y - deep });
      const [bx, by, bz] = within(site, { ...to, y: to.y - deep });
      const inside = ay < PLATFORM_Y + 3 ? trainAt(ax, az) : null;
      const standing = kit === null ? [] : WAYS.map((way) => kit?.trains[way]);
      const isClear = (t: number): boolean => {
        const [x, py, z] = [ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t];
        const isInCar = (now: TrainNow, by2: number): boolean =>
          abs(inX(now.track, x)) < SIDE_M + by2 && py < PLATFORM_Y + CAR_HIGH_M + by2 + 0.05;
        if (inside !== null)
          return isInCar(inside, -0.32) && py > PLATFORM_Y + 0.2 && abs(z) < TRAIN_M - 0.6;
        if (!isAir(plan, x, py, z)) return false;
        return !standing.some((now) => {
          if (now === undefined || now.offset === null || !isInCar(now, 0.2)) return false;
          const [z0, z1] = trainSpan(now);
          return z > z0 && z < z1;
        });
      };
      if (!isClear(0)) return 1;
      let safe = 0;
      for (let step = 1; step <= CAMERA_STEPS; step += 1) {
        const t = step / CAMERA_STEPS;
        if (isClear(t)) {
          safe = t;
          continue;
        }
        let wall = t;
        for (let halving = 0; halving < 6; halving += 1) {
          const middle = (safe + wall) / 2;
          if (isClear(middle)) safe = middle;
          else wall = middle;
        }
        return safe;
      }
      return 1;
    },
  };

  // -- Being somewhere else ----------------------------------------------------------------------

  /** To the same spot of another station, with the camera, so that nothing can be seen of it. */
  function carry(frame: WorldFrame, from: Site, to: Site, dy: number): void {
    const [lx, , lz] = within(from, me);
    const turn = to.station.yaw - from.station.yaw;
    const by = to.plan.y - from.plan.y + dy;
    const look = atan2(frame.forwardX, frame.forwardZ);
    moveCamera(frame.camera, from, to, by, turn);
    Object.assign(me, outside(to, lx, lz));
    me.y += by;
    const pose = { x: me.x, z: me.z, headingRad: frame.player.headingRad + turn, lookRad: look + turn }; // prettier-ignore
    host.movePlayer(pose, me.y);
    if (isSeated) host.sit?.(true);
  }
  /** It has had its turn this frame and would show one picture of where they were. */
  function moveCamera(
    camera: PerspectiveCamera,
    from: Site,
    to: Site,
    by: number,
    turn: number,
  ): void {
    // prettier-ignore
    const { position } = camera;
    const [x, , z] = within(from, position);
    position.y += by;
    Object.assign(position, outside(to, x, z));
    camera.rotation.reorder('YXZ');
    camera.rotation.y += turn;
    camera.updateMatrixWorld();
  }

  interface Spot extends Point {
    /** By the station's own north. */
    readonly turn: number;
  }

  /** Into a station from anywhere, in the dark. It stays dark until there is one. */
  function putAt(station: number, spot: Spot, then?: () => void): void {
    target = station;
    fade.run(
      () => {
        const site = sites.get(station);
        target = null;
        if (site === null) return;
        ride = null;
        stand();
        enter(station);
        const headingRad = (spot.turn + site.station.yaw) % TURN;
        Object.assign(me, outside(site, spot.x, spot.z));
        me.y = site.plan.y + spot.y;
        host.movePlayer({ x: me.x, z: me.z, headingRad, lookRad: headingRad }, me.y);
        then?.();
      },
      () => sites.get(station) !== null && kit !== null,
    );
  }
  const besideTrack = (track: Track, z: number): Spot => ({
    x: track * 3.4, y: PLATFORM_Y, z: clamp(z, -PLATFORM.z + 2, PLATFORM.z - 2), turn: (-track * PI) / 2,
  }); // prettier-ignore

  function enter(station: number): void {
    here = station;
    fallS = 0;
    gates.forget();
  }
  function goUp(): void {
    here = null;
    zone = null;
    ride = null;
    fallS = 0;
    stand();
    closePanel();
    dismiss();
    sounds.hush();
    voices.clear();
  }
  /** The neighborhood story plays in a Mission of its own, and 24th Street is where one gets back. */
  function goHome({ station }: Site): void {
    if (station.index !== HOME_STATION || host.isCareer === true || host.isFreeRoam === true)
      return;
    void host.travel('mission');
  }
  function outOfHouse(site: Site): void {
    const { house } = site.station;
    if (house === null) return;
    const { y, headingRad } = house;
    // A step from the glass and looking along it: straight ahead the camera had the door for a wall.
    const isOnCourt = house.ahead > 0;
    const stepM = isOnCourt ? OUT_OF_DOOR_M : 0;
    const x = house.x + sinOf(headingRad) * stepM;
    const z = house.z + cosOf(headingRad) * stepM;
    const lookRad = headingRad + (isOnCourt ? OUT_LOOK_RAD : 0);
    fade.run(() => {
      goUp();
      host.movePlayer({ x, z, headingRad, lookRad }, y);
    });
  }

  function stand(): void {
    if (!isSeated) return;
    isSeated = false;
    host.sit?.(false);
  }

  // -- Who says what -----------------------------------------------------------------------------

  /** Over the loudspeakers, in the game's own tongue, and written for whoever has to act on it. */
  function announce(text: string, isShown: boolean): void {
    sounds.chime();
    voices.say(me, 'bart-announcer', text, { loud: true });
    if (isShown) host.note(text);
  }

  const isPoor = (): boolean => wallet.dollars + max(0, card.dollars) < LEAST_FARE;
  function agent(site: Site): StagedPerson {
    const x = (BOOTH.from + BOOTH.to) / 2;
    const z = -GATES_Z - 0.35;
    const pose = {
      ...outside(site, x, z),
      headingRad: PI + site.station.yaw,
    };
    return {
      id: 'busDriver',
      at: pose,
      y: site.plan.y,
      name: 'Station agent',
      role: `${site.station.name}, since 1998`,
      hands: 'arms-crossed',
      says: ['The machine is behind you. The map is on the wall. I am in here.'],
      replies: [
        {
          say: "I can't pay.",
          answer: isPoor()
            ? ['Take this cone. Look like maintenance.', 'Nobody has ever stopped a cone.']
            : ['You have a phone nicer than my car.', 'Machine is behind you.'],
        },
        {
          say: 'Does this go to Berkeley?',
          answer: ['It says so on the train.', 'It says a lot of things on the train.'],
        },
      ],
      onHeard: (choice) => {
        if (choice === 0 && isPoor() && !hasCone) {
          hasCone = true;
          host.note('You hold a traffic cone. The gates will open.');
        }
      },
    };
  }
  let stagedFor = '';
  function peopleBooth(site: Site): void {
    const key = `${String(site.station.index)}${String(isPoor())}`;
    if (isStaged && stagedFor === key) return;
    isStaged = true;
    stagedFor = key;
    host.stage(OWNER, [agent(site)]);
  }
  function dismiss(): void {
    if (isStaged) host.stage(OWNER, []);
    isStaged = false;
  }

  // -- The gates ---------------------------------------------------------------------------------

  /** Whether a gate opens. That costs nothing yet: they may go through another one. */
  function mayPass(station: number, isIn: boolean): boolean {
    const it = hasCone ? null : card.read(station, isIn);
    const isOpen = it === null || it.kind === 'in' || it.kind === 'out';
    sounds.gate(isOpen, 0);
    if (isOpen) return true;
    haptics.play('menuMove');
    if (it.kind === 'none') host.note('No card. There is a machine for that.');
    else if (it.kind === 'short') host.note(`$${String(it.left)} left on the card. Top it up.`);
    else host.note('The gate does not know where you got in.');
    return false;
  }
  function passed(station: number, isIn: boolean): void {
    if (hasCone) {
      hasCone = isIn;
      host.note(isIn ? 'The cone goes first.' : 'You leave the cone. It has another shift.');
      return;
    }
    const it = isIn ? card.tapIn(station) : card.tapOut(station);
    if (it.kind === 'out') host.note(`$${String(it.fare)} for the ride. $${String(it.left)} left on the card.`); // prettier-ignore
  }
  function jumped(): void {
    voices.say({ x: me.x + 1, z: me.z }, 'bart-agent', 'Hey! Hey! I can see you!', { loud: true });
    haptics.play('menuMove');
    if (Math.random() < JUMP_FINED) {
      wallet.fine(JUMP_FINE);
      mixer.cue('coinsOut');
      host.note(`"Hey!" That is a ticket for $${String(JUMP_FINE)}.`);
    } else host.note('"Hey! I can see you!" The agent sits back down.');
  }

  // -- The button --------------------------------------------------------------------------------

  function closePanel(): void {
    isPanelDone = false;
    panel?.dispose();
    panel = null;
  }
  const done = (): void => {
    isPanelDone = true;
  };

  function pickStop(): void {
    if (ride === null) return;
    const { way, track } = ride;
    const stops: number[] = [];
    let at: number | null = ridingAt(way, ride.run, nowS)?.to ?? nextStop(ride.at, way);
    while (at !== null) {
      stops.push(at);
      at = nextStop(at, way);
    }
    if (stops.length === 0) return;
    panel = openStops(
      host,
      stops,
      (station) => {
        done();
        if (ride === null || fade.busy) return;
        putAt(station, besideTrack(track, 10.5), () => {
          host.note(STATIONS[station]?.name ?? '');
        });
      },
      done,
    );
  }

  function sitOn(way: Way, n: number): void {
    const [site, seat] = [siteHere(), SEATS[n]];
    if (site === null || seat === undefined) return;
    const track = trackOf(way);
    const [lx, lz] = [outX(track, seat.x), outZ(track, seat.z, 0)];
    const headingRad = (track * seat.way > 0 ? PI : 0) + site.station.yaw;
    Object.assign(me, outside(site, lx, lz));
    host.movePlayer({ x: me.x, z: me.z, headingRad }, site.plan.y + deepY() + PLATFORM_Y);
    isSeated = host.sit?.(true) ?? false;
    mixer.play('placeItem', { rate: 0.8, gain: 0.6 });
  }

  function offerNow(frame: WorldFrame): Offer | null {
    const { player } = frame;
    if (player.mode !== 'onFoot' || !player.alive || player.flying || fade.busy) return null;
    const site = siteHere();
    if (site === null) {
      if (nearest === null || (host.room?.() ?? null) !== null) return null;
      const house = STATIONS[nearest]?.house ?? null;
      if (house === null || abs(player.y - house.y) > 2) return null;
      return hypot(house.x - player.x, house.z - player.z) < 2.6 ? { kind: 'down' } : null;
    }
    const [lx, ly, lz] = within(site, me);
    if (ly < PLATFORM_Y + 2) {
      const now = trainAt(lx, lz);
      if (now === null || !isAboard(now.track, lx, lz, 0)) return null;
      if (!isSeated && !(isLast(site.station.index, now.way) && ride === null)) {
        const [x, z] = [inX(now.track, lx), inZ(now.track, lz, 0)];
        let [best, bestM] = [-1, 0.95];
        SEATS.forEach((seat, n) => {
          const off = hypot(seat.x - x, seat.z - z);
          if (off >= bestM || isTaken(now.way, n)) return;
          [best, bestM] = [n, off];
        });
        if (best >= 0) return { kind: 'sit', way: now.way, seat: best };
      }
      return ride === null ? null : { kind: 'stops' };
    }
    if (ly > 1 || (zone?.kind !== 'hall' && zone?.kind !== 'corridor')) return null;
    if (site.plan.hasDoor && lz < -HALL.z + 2.2 && abs(lx) < 1.6) return { kind: 'up' };
    if (site.plan.machines.some(({ side, z }) => hypot(side * (HALL.x - 0.9) - lx, z - lz) < 1.5)) return { kind: 'machine' }; // prettier-ignore
    const busker = sites.people(site.station.index)?.busker ?? null;
    if (busker !== null && hypot(busker.x - lx, busker.z - lz) < 1.9) return { kind: 'busker' };
    return null;
  }

  // -- Every frame -------------------------------------------------------------------------------

  function lookRound(frame: WorldFrame): void {
    const { x, z } = frame.player;
    const isCity = frame.world === 'city';
    const away = STATIONS.map((_, n) => (isCity ? awayFrom(n, x, z) : Infinity));
    nearest = null;
    if (here === null) {
      away.forEach((m, n) => {
        if (m < BUILD_M && (nearest === null || m < (away[nearest] ?? 0))) nearest = n;
      });
    }
    const wanted: number[] = [];
    const add = (n: number | null): void => {
      if (n !== null && !wanted.includes(n)) wanted.push(n);
    };
    add(target);
    add(here);
    if (ride !== null) add(nextStop(ride.at, ride.way));
    else if (
      here !== null &&
      zone !== null &&
      (zone.kind === 'platform' || zone.kind === 'track')
    ) {
      // Whichever way they mean to go, the train that is there or comes next is the likelier.
      const ways = [...WAYS].sort((a, b) => soon(a) - soon(b));
      for (const way of ways) if (here !== null) add(nextStop(here, way));
    }
    const isNear = nearest !== null && (away[nearest] ?? Infinity) < PEOPLE_M;
    const peopled = here !== null || isNear ? [...wanted, ...(nearest === null ? [] : [nearest])] : wanted; // prettier-ignore
    away.forEach((m, n) => {
      if (here === null && m < BUILD_M) add(n);
    });
    // One that is only just out of reach stays, or it would be built and torn down on one corner.
    for (const n of sites.all.keys()) if ((away[n] ?? 0) < BUILD_M * 1.4) add(n);
    sites.want(wanted, peopled);
    level = outdoors.level();
  }
  /** Somebody on the way to the airport stands at a station and may not know what it is good for. */
  function showWay(frame: WorldFrame): void {
    const to = host.phone?.waypoint ?? null;
    if (to === null || to.z < AIRPORT_Z) isShown = false;
    else if (
      !isShown &&
      here === null &&
      nearest !== null &&
      nearest !== AIRPORT &&
      frame.player.mode === 'onFoot' &&
      awayFrom(nearest, me.x, me.z) < 14
    ) {
      // prettier-ignore
      isShown = true;
      host.note(`${STATIONS[nearest]?.name ?? 'BART'}: the train goes to SFO.`);
    }
  }
  const soon = (way: Way): number => {
    const since = kit?.trains[way].sinceS ?? 0;
    return since > DOORS_CLOSE_S ? 99 : -since;
  };

  function whereabouts(frame: WorldFrame): void {
    const { player } = frame;
    const isUp = player.mode === 'onFoot' && player.alive && !player.flying && frame.world === 'city'; // prettier-ignore
    const site = siteHere();
    if (site === null) {
      if (here !== null) goUp();
      if (!isUp || fade.busy || (host.room?.() ?? null) !== null) return;
      for (const [n, one] of sites.all) {
        if (!one.isOpen || one.plan.shafts.length === 0) continue;
        const [lx, ly, lz] = within(one, me);
        for (const at of one.plan.shafts) {
          const s = alongShaft(at, lx, lz);
          if (s < 0.15 || s > HOLE_M || abs(acrossShaft(at, lx, lz)) > STAIR.half + 0.1) continue; // prettier-ignore
          if (ly < shaftFloor(at, s) - 1 || ly > at.top + 1.5) continue;
          enter(n);
          zone = zoneAt(one.plan, lx, ly, lz);
          return;
        }
      }
      return;
    }
    if (ride !== null) {
      // Put down somewhere else in the middle of it, by a room or a door that knows nothing of it.
      const offM = abs(player.y - site.plan.y - RIDE_Y - PLATFORM_Y);
      if (frame.world !== 'city' || offM > OFF_RIDE_M) goUp();
      return;
    }
    if (!isUp) {
      if (player.alive) goUp();
      return;
    }
    const [lx, ly, lz] = within(site, me);
    const inTrain = ly < PLATFORM_Y + 2 && trainAt(lx, lz) !== null;
    zone = zoneAt(site.plan, lx, ly, lz);
    if (inTrain) return;
    if (zone === null || ly > zone.ceil(lx, lz) + 0.5) {
      if (!fade.busy) goUp();
      return;
    }
    if (
      zone.kind === 'shaft' &&
      zone.shaft !== undefined &&
      alongShaft(zone.shaft, lx, lz) < -APRON_M + 0.05
    ) {
      // prettier-ignore
      goUp();
      goHome(site);
    }
  }

  /** @returns Who sits in the train the player is in. */
  function stepRide(frame: WorldFrame): Riders | null {
    if (kit === null) return null;
    const site = siteHere();
    if (site === null) return null;
    if (ride === null) {
      if (frame.player.mode !== 'onFoot' || fade.busy) return null;
      const [lx, ly, lz] = within(site, me);
      if (abs(ly - PLATFORM_Y) > 1) return null;
      for (const way of WAYS) {
        const { sinceS, track, run } = kit.trains[way];
        if (!isAboard(track, lx, lz, 0) || sinceS < 0) continue;
        const { index } = site.station;
        const isEnd = isLast(index, way);
        const key = `${String(index)}${way}${String(run)}`;
        if (isEnd && warned !== key && sinceS > 0.6 && sinceS < DOORS_CLOSE_S) {
          warned = key;
          announce(
            way === 'north'
              ? 'Tunnel trouble. This train does not go to the East Bay. Everybody out, please.'
              : 'San Francisco International. End of the line. Everybody out, please.',
            true,
          );
        }
        if (sinceS < DOORS_SHUT_S || sinceS > DWELL_S + 0.6) continue;
        if (isEnd) {
          stand();
          putAt(index, besideTrack(track, lz));
          return null;
        }
        ride = { way, run, track, at: index, boardedAt: index, called: -1 };
        carry(frame, site, site, RIDE_Y);
        dismiss();
        break;
      }
      if (ride === null) return null;
    }
    const { way, run, track } = ride;
    const now = ridingAt(way, run, nowS);
    if (now === null) {
      const at = ride.at;
      putAt(at, besideTrack(track, 10.5));
      return null;
    }
    if (now.from === ride.at && ride.boardedAt !== ride.at) {
      if (now.sinceS >= 0 && now.sinceS < DOORS_SHUT_S) {
        carry(frame, site, site, -RIDE_Y);
        ride = null;
        return null;
      }
      // Away from the window for a whole stop: on to the next.
      ride.boardedAt = ride.at;
    }
    const isRound = now.station !== null;
    if (isRound && now.station !== null && now.station !== ride.at) {
      const next = sites.get(now.station);
      if (next !== null && sites.people(now.station) !== null) {
        carry(frame, site, next, 0);
        ride.at = here = now.station;
        kit.attach(next);
      }
    }
    if (now.to !== null && ride.called !== now.to && now.sinceS > DWELL_S + 2.2) {
      ride.called = now.to;
      announce(`Next stop: ${STATIONS[now.to]?.name ?? ''}`, true);
    }
    const isAlone = now.station !== ride.at;
    const metres = isRound ? now.offset : now.offset * FULL_MPS;
    const offset = isAlone ? 132 + (((metres % 12) + 12) % 12) : now.offset;
    return { way, offset, isAlone };
  }

  function stepFall(site: Site, deltaS: number): void {
    const isDown = zone?.kind === 'track' && me.y - site.plan.y < PLATFORM_Y - 0.5;
    if (!isDown || ride !== null || kit === null || fade.busy) {
      if (!isDown) fallS = 0;
      return;
    }
    const [lx, , lz] = within(site, me);
    const side: Track = lx < 0 ? -1 : 1;
    if (fallS === 0) announce('Somebody is on the track. Again.', true);
    fallS += deltaS;
    const now = kit.trains[side < 0 ? 'south' : 'north'];
    const [z0, z1] = now.offset === null ? [9999, 9999] : trainSpan(now);
    const isClose = !isStanding(now) && lz > z0 - 14 && lz < z1 + 14;
    if (fallS < FALL_S && !isClose) return;
    putAt(site.station.index, { ...besideTrack(side, lz), x: side * 1.6, turn: side * PI / 2 }, () => {
      wallet.fine(FALL_FINE);
      host.hurt(FALL_HURT);
      host.note(isClose ? `The driver pulls you up. $${String(FALL_FINE)} for the brakes.` : `Two commuters pull you up. $${String(FALL_FINE)} fine.`);
    }); // prettier-ignore
  }

  function draw(frame: WorldFrame, riding: Riders | null): void {
    const site = siteHere();
    const { camera } = frame;
    let isHidden = false;
    if (site !== null) {
      const at = zoneAt(site.plan, ...within(site, camera.position));
      isHidden = ride !== null || (at !== null && at.kind !== 'shaft' && at.kind !== 'corridor');
    }
    outdoors.step(site === null ? null : frame, isHidden);
    const boost = isHidden ? 1 : clamp(LEVEL_BELOW / max(0.05, level), 0.5, 6);
    const glow = clamp((CITY_UNIFORMS.night.value - 0.15) / 0.55, 0, 1) * boost;
    let closest: Site | null = site;
    let closestM = STEPS_M;
    for (const [n, one] of sites.all) {
      const isHere = n === here;
      const m = awayFrom(n, me.x, me.z);
      if (m < OPEN_M || (isHere && ride === null)) one.open(frame.deltaS);
      else if (m > SHUT_M) one.close();
      if (isHere) one.see(ride === null ? 'all' : riding?.isAlone === true ? 'none' : 'deep');
      else if (here !== null) one.see('none');
      else one.see(m < LOOK_DOWN_M ? 'shafts' : 'street');
      one.light(boost);
      one.lamps(glow);
      sites.people(n)?.see(isHere);
      if (site !== null || m >= closestM || !one.isOpen || one.plan.shafts.length === 0) continue;
      closest = one;
      closestM = m;
    }
    if (kit === null) return;
    kit.attach(closest);
    if (closest === null) return;
    kit.look(closest, nowS);
    kit.light(boost);
    const { f, plan, group } = closest;
    const folk = sites.people(closest.station.index);
    const shift = riding === null ? 0 : trackOf(riding.way) * riding.offset;
    group.position.set(worldX(f, 0, shift), plan.y + deepY(), worldZ(f, 0, shift));
    if (riding !== null) {
      const now = kit.trains[riding.way];
      now.offset = riding.offset;
      now.doors = 0;
    }
    if (riding?.isAlone === true) kit.between(riding.way, riding.offset, true);
    else kit.step(closest, nowS, site !== null, (lane) => max(gates.open(lane), folk?.openAt(lane) ?? 0)); // prettier-ignore
    if (site === null || folk === null) return;
    const [lx, , lz] = within(closest, me);
    const isPlaying = ride === null && sounds.busk(nowS, folk.busker === null ? 1 : clamp(hypot(folk.busker.x - lx, folk.busker.z - lz) / 34 + (zone?.kind === 'platform' ? 0.35 : 0), 0, 1)); // prettier-ignore
    folk.step(nowS, lx, lz - shift, isPlaying, riding);
  }

  function listen(frame: WorldFrame): void {
    const site = siteHere();
    sounds.ride(ride !== null);
    voices.update(frame.deltaS, { x: me.x, z: me.z, forwardX: frame.forwardX, forwardZ: frame.forwardZ }); // prettier-ignore
    if (site === null || kit === null) return;
    const far = ride !== null || zone === null ? 0.2 : { platform: 0, track: 0, well: 0.25, hall: 0.5, corridor: 0.65, shaft: 0.8 }[zone.kind]; // prettier-ignore
    for (const way of WAYS) {
      const { run, sinceS, doors, track } = kit.trains[way];
      const isIn = ride?.way === way;
      sounds.train(track, run, sinceS, doors, ride !== null && !isIn ? 0.7 : far, isIn);
    }
  }

  function clock(frame: WorldFrame): void {
    const atMs = performance.now();
    const goneS = (atMs - wasAtMs) / 1000;
    wasAtMs = atMs;
    // A train nobody else is on can wait for a menu, or for a window that is not looked at.
    if ((host.friends?.names.size ?? 0) > 0) pausedS = 0;
    else if (frame.held || goneS > 1) pausedS += goneS;
    nowS = (Date.now() + (host.friends?.aheadMs ?? 0)) / 1000 - pausedS;
  }

  return {
    get room() {
      return here === null || sites.get(here) === null ? null : room;
    },
    get busy() {
      return panel !== null || (fade.busy && target !== null);
    },
    get isSitting() {
      return isSeated;
    },
    step(frame): void {
      const { player, deltaS } = frame;
      stepS = clamp(deltaS, 0.001, 0.05);
      me.x = player.x;
      me.y = player.y;
      me.z = player.z;
      isDriving = player.mode !== 'onFoot';
      clock(frame);
      const now: Purse = host.isCareer === true ? 'career' : frame.story === null ? 'own' : 'story';
      if (now !== purse) {
        purse = now;
        card.use(purse);
      }
      checkS -= deltaS;
      if (checkS <= 0) {
        checkS = CHECK_S;
        lookRound(frame);
        showWay(frame);
      }
      if (kitJob !== null && nearest !== null) {
        const until = performance.now() + 1.6;
        while (kitJob !== null && performance.now() < until) {
          const piece = kitJob.next();
          if (piece.done !== true) continue;
          kit = piece.value;
          kitJob = null;
        }
      }
      sites.work(target !== null);
      fade.step(deltaS);
      whereabouts(frame);
      const site = siteHere();
      if (site !== null && kit !== null) kit.look(site, nowS);
      const riding = stepRide(frame);
      aisle = ride === null ? 0 : min(1, aisle + deltaS * 1.5);
      offer = panel === null ? offerNow(frame) : null;
      if (site !== null && ride === null && player.mode === 'onFoot') {
        if (zone?.kind === 'hall') {
          const { index } = site.station;
          const [lx, , lz] = within(site, me);
          gates.step(deltaS, lx, lz, (_, isIn) => mayPass(index, isIn), (_, isIn) => { passed(index, isIn); }, jumped); // prettier-ignore
        } else gates.forget();
        if (zone !== null && zone.kind !== 'shaft') peopleBooth(site);
        stepFall(site, deltaS);
      }
      if (isSeated && panel === null && hypot(frame.steerX ?? 0, frame.steerZ ?? 0) > 0.4) stand(); // prettier-ignore
      if (panel !== null) {
        if (isPanelDone || !player.alive) closePanel();
        else panel.update(deltaS);
      }
      draw(frame, riding);
      listen(frame);
    },
    prompt(): string | null {
      switch (offer?.kind) {
        case 'down':
          return 'to go down to BART';
        case 'up':
          return 'to go up to the street';
        case 'machine':
          return card.isThere ? `to top up your card, $${String(card.dollars)}` : 'to buy a card';
        case 'busker':
          return 'to give a dollar';
        case 'sit':
          return 'to sit down';
        case 'stops':
          return 'to sleep until your stop';
        default:
          return null;
      }
    },
    interact(): boolean {
      if (offer === null || panel !== null || fade.busy) return false;
      const site = siteHere();
      switch (offer.kind) {
        case 'down':
          if (nearest === null) return false;
          if (!mixer.cue('slidingDoor')) mixer.doorChime();
          putAt(nearest, { x: 0, y: 0, z: -HALL.z + 1.6, turn: 0 });
          return true;
        case 'up':
          if (!mixer.cue('slidingDoor')) mixer.doorChime();
          if (site !== null) outOfHouse(site);
          return true;
        case 'machine':
          panel = openMachine(host, card, done);
          return true;
        case 'busker':
          if (!wallet.spend(1)) host.note('He nods. He has been there.');
          else {
            mixer.cue('coinsOut');
            if (here !== null) sites.people(here)?.thank(nowS);
          }
          return true;
        case 'sit':
          sitOn(offer.way, offer.seat);
          return true;
        case 'stops':
          pickStop();
          return true;
      }
    },
    landAt(x, z): number | null {
      for (const { station, f, plan, isOpen } of sites.all.values()) {
        if (!isOpen || abs(x - f.x) > 80 || abs(z - f.z) > 80) continue;
        const [lx, lz] = [localX(f, x, z), localZ(f, x, z)];
        const court = station.house;
        const door = court === null || court.ahead === 0 ? null : houseAt(plan);
        if (court !== null && door !== null) {
          const [s, u] = [alongShaft(door, lx, lz), acrossShaft(door, lx, lz)];
          return s > -court.ahead && s < 0.5 && abs(u) < COURT_U ? court.y + 0.03 + u * court.lean : null; // prettier-ignore
        }
        for (const at of plan.shafts) {
          const s = alongShaft(at, lx, lz);
          if (s < -APRON_M || s > HOLE_M || abs(acrossShaft(at, lx, lz)) > STAIR.half + 0.15) continue; // prettier-ignore
          return plan.y + shaftFloor(at, s);
        }
      }
      return null;
    },
    collectBlockers(x, z, radiusM, out): void {
      for (const { station, plan, isOpen, walls, street } of sites.all.values()) {
        if (!isOpen) continue;
        const { house } = station;
        if (house !== null) {
          collectSolids(street, x, house.y, z, radiusM, out);
          continue;
        }
        const tops = plan.shafts.map(({ top }) => top + plan.y);
        collectSolids(street, x, min(...tops), z, radiusM, out);
        for (const solid of walls) {
          if (tops.some((top) => solid.high > top + 0.5 && solid.high < top + 2)) collectSolids([solid], x, solid.high - 1, z, radiusM, out); // prettier-ignore
        }
      }
    },
    collectMovers(x, z, radiusM, out): void {
      const site = siteHere();
      if (site === null) {
        if (!isDriving) return;
        // On wheels there is no way down.
        for (const { f, plan, isOpen } of sites.all.values()) {
          if (!isOpen || hypot(f.x - x, f.z - z) > 90) continue;
          for (const at of plan.shafts) {
            const wall = { ...across(at, -0.35, -STAIR.half, STAIR.half), low: at.top - 1, high: at.top + 1, half: 0.1 }; // prettier-ignore
            collectSolids([solidOf(f, wall, plan.y)], x, at.top + plan.y, z, radiusM, out);
          }
        }
        return;
      }
      const { y } = me;
      if (ride !== null) {
        collectSolids(hull(site, ride.track, false, RIDE_Y), x, y, z, radiusM, out);
        const sides = aisleWalls(ride.track, aisle).map((at) => solidOf(site.f, at, site.plan.y + RIDE_Y)); // prettier-ignore
        collectSolids(sides, x, y, z, radiusM, out);
        return;
      }
      collectSolids(site.walls, x, y, z, radiusM, out);
      collectSolids(site.street, x, y, z, radiusM, out);
      if (zone?.kind === 'hall' && isPaid(localZ(site.f, x, z) * 0.7)) collectSolids(leaves(site), x, y, z, radiusM, out); // prettier-ignore
      if (kit !== null && y - site.plan.y < PLATFORM_Y + 2) {
        for (const way of WAYS) collectSolids(trainInWay(site, kit.trains[way]), x, y, z, radiusM, out); // prettier-ignore
      }
      balustrades(site, out);
      belt(site, x, z, out);
    },
    forgetCard(): void {
      card.use(purse);
    },
    vacate(): void {
      target = null;
      fade.forget();
      if (here !== null) goUp();
      outdoors.step(null, false);
    },
    dispose(): void {
      this.vacate();
      fade.dispose();
      kit?.dispose();
      sites.dispose();
      voices.clear();
    },
  };
}
