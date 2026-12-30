/**
 * The police themselves: the cars that come, who gets out of them, what they can see and when
 * they have somebody. How wanted the player is stands in `rules.ts`, which this only answers.
 *
 * Nobody appears where somebody is looking. A car starts out of sight a block or two away and
 * drives the rest, and one that has been shaken off is taken away and starts again nearer.
 */

import { clamp } from '../core/math.js';
import type { Haptics } from '../input/haptics.js';
import type { Mixer } from '../audio/mixer.js';
import { isFloored, type Walker } from '../people/walker.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { gapBetween, type Body, type Touch } from '../traffic/contact.js';
import { createCar, type Car } from '../traffic/driving.js';
import { pointAlong, type Lane } from '../traffic/lanes.js';
import { createBelief } from './belief.js';
import { atLevel, deckCarsNow, isAloft } from '../freeway/aloft.js';
import { policeOfficers, policeStreets, reportCrime, type PoliceStreets } from './bus.js';
import { createPursuer, type Hazard, type Pursuer, type Quarry, type Terrain } from './pursuit.js';
import { lanesOfTheRoad } from './same-road.js';
import { MOST_POLICE_CARS, MOST_STARS, WANTED, type Phase } from './rules.js';
import { isSightClear } from './sight.js';
import { standOnStreet } from './stand.js';
import { STRIP_HALF_M } from './strip.js';
import { OFFICERS } from './uniform.js';

/** Whoever is wanted, as the police need to know them. Rewritten every frame. */
export interface Suspect {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  /** What they are in, `null` on their feet. */
  ride: Body | null;
  /** In somebody else's car, which can be stopped but not run into. */
  isPassenger: boolean;
  isIndoors: boolean;
  isFlying: boolean;
}

export interface ForceView {
  readonly deltaS: number;
  readonly stars: number;
  readonly phase: Phase;
  readonly sinceS: number;
  readonly isNight: boolean;
  readonly suspect: Suspect;
  readonly camera: { readonly x: number; readonly y: number; readonly z: number };
}

/** Somebody to be shown on the map and at the edge of the screen. */
export interface PoliceMark {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly isCar: boolean;
}

/** The middle of the strip, and which way whoever drives into it is going. */
export interface Blockade {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly headingRad: number;
}

export interface Force {
  /** Live. */
  readonly cars: readonly Car[];
  readonly officers: readonly Walker[];
  /** Somebody can see the player, or could a moment ago. */
  readonly isSeen: boolean;
  /** Somebody has a hand on them. */
  readonly hasCaught: boolean;
  /** Where they believe the player is. */
  readonly known: { readonly x: number; readonly z: number };
  update(view: ForceView): void;
  /**
   * Somewhere up the road that the player is on and cannot see yet, for a strip of spikes, with
   * one of the cars across the other side of it where there is one to spare. `null` for now.
   */
  block(view: ForceView): Blockade | null;
  /** The player has been and gone. */
  unblock(): void;
  /** It is over. They get back in and drive off, and are gone once nobody looks. */
  standDown(): void;
  /** Gone, now: the screen is dark, or this is another world. */
  clear(): void;
}

interface Crew {
  readonly who: Walker;
  readonly side: 1 | -1;
}

interface Unit {
  readonly car: Car;
  readonly pursuer: Pursuer;
  readonly crew: Crew[];
  readonly quarry: { x: number; z: number; vx: number; vz: number; stopM: number };
  /** Where in the search this one looks, and for how much longer. */
  searchX: number;
  searchZ: number;
  searchS: number;
  unseenS: number;
  lostS: number;
  sawAgoS: number;
  bumpS: number;
  outCoolS: number;
  /** Standing across the road until the player has been and gone. */
  isBarrier: boolean;
}

/** By stars. */
const CARS = Object.freeze([0, 1, 2, 3, MOST_POLICE_CARS]);
const ON_FOOT = Object.freeze([0, 2, 3, 4, 5]);
const TOP_MPS = Object.freeze([0, 23, 26, 30, 34]);
const RUN_MPS = Object.freeze([0, 4.7, 5.1, 5.6, 6.1]);
/** Nothing of theirs is quicker than this, whatever it is after. */
const FASTEST_MPS = 47;
/** So that the first one is there when the clock says so. */
const SET_OFF_S = WANTED.arriveS - 9;
const NEXT_CAR_S = 3.5;
const START_NEAR_M = 95;
const START_FAR_M = 165;
/** Shaken off: further than this, and out of sight, it starts again nearer. */
const LOST_M = 230;
const LOST_AFTER_S = 5;
const LEFT_M = 26;
const SEE_DAY_M = 78;
const SEE_NIGHT_M = 55;
const SEE_BEHIND_M = 30;
/** Seen by anybody this lately is seen. */
const FRESH_S = 0.4;
const EYES_A_FRAME = 2;
const OUT_WITHIN_M = 17;
const OUT_AT_MPS = 2.2;
/** Officers on their feet give up on somebody who has driven off. */
const BACK_IN_M = 34;
const REACH_M = 1.15;
const REACH_DOOR_M = 2.3;
const HOLD_S = 0.45;
const HOLD_DOOR_S = 1.1;
const WALL_M = 0.95;
/** How far ahead a road is closed: time to see it, and to do something about it. */
const BLOCK_NEAR_M = 110;
const BLOCK_FAR_M = 230;
/** From the middle of the strip to the middle of the car beside it. */
const BESIDE_STRIP_M = STRIP_HALF_M + 2.9;
const ASIDE_M = 45;
/** So far above or below, something is on another road. */
const LEVEL_M = 7;
const TOUCH_M = 0.25;
/** A tap while parking is nothing. */
const RAM_MPS = 5;
/** Ids of their own, where the friends' cars and the traffic have none. */
const FIRST_ID = -9000;

const point = { x: 0, y: 0, z: 0 };
const touch: Touch = { gapM: 0, nx: 0, nz: 0 };

interface Solid {
  x: number;
  z: number;
  headingRad: number;
  halfWidthM: number;
  halfLengthM: number;
}
const solid = (): Solid => ({ x: 0, z: 0, headingRad: 0, halfWidthM: 0, halfLengthM: 0 });

function bodyOf(car: Car, into: Solid): Solid {
  into.x = car.x;
  into.z = car.z;
  into.headingRad = car.headingRad;
  into.halfWidthM = car.spec.widthM / 2;
  into.halfLengthM = car.spec.lengthM / 2;
  return into;
}

interface MutableHazard {
  x: number;
  y: number;
  z: number;
  radiusM: number;
  vx: number;
  vz: number;
  isPerson: boolean;
}

export interface ForceHost {
  readonly world: Pick<
    WorldHost,
    'groundAt' | 'streetAt' | 'wheelAt' | 'push' | 'slowRide' | 'isRoad'
  >;
  readonly mixer: Mixer;
  readonly haptics: Haptics;
  readonly random: () => number;
}

export function createForce({ world, mixer, haptics, random }: ForceHost): Force {
  const units: Unit[] = [];
  /** The same cars, for whoever only draws them. */
  const cars: Car[] = [];
  const officers: Walker[] = [];
  let nextId = FIRST_ID;
  let isLeaving = false;
  let sinceCarS = 0;
  let sawAgoS = Infinity;
  let holdS = 0;
  let hasCaught = false;
  let eye = 0;
  let planner = 0;
  const belief = createBelief(random);
  const { known } = belief;
  const lanes: Lane[] = [];
  const hazards: MutableHazard[] = [];
  let hazardCount = 0;
  const nearby: Hazard[] = [];
  /** Traffic that has pulled over, and until when. */
  const aside = new Map<Car, number>();
  const mine = solid();
  const theirs = solid();
  let beforeVx = 0;
  let beforeVz = 0;

  const wheelAt = (x: number, z: number): number => world.wheelAt?.(x, z) ?? world.streetAt(x, z);
  /** What stands in the way stands up: the map of the city is one height for each place. */
  const isOpen = (fromX: number, fromZ: number, toX: number, toZ: number): boolean =>
    Math.abs(world.groundAt(toX, toZ) - world.groundAt(fromX, fromZ)) < WALL_M;

  const isClearBetween = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
  ): boolean => isSightClear(world.groundAt, ax, ay, az, bx, by, bz);

  /** On screen, and with nothing in front of it. */
  function isWatched(
    streets: PoliceStreets,
    { camera }: ForceView,
    x: number,
    z: number,
    furthestM = 260,
  ): boolean {
    const y = world.streetAt(x, z) + 1;
    if (Math.hypot(x - camera.x, z - camera.z) > furthestM) return false;
    return streets.sees(x, y, z, 4) && isClearBetween(camera.x, camera.y, camera.z, x, y, z);
  }

  // ---- coming and going --------------------------------------------------------

  /** A stretch of lane out of sight, near a point but not on top of it. */
  function findStart(streets: PoliceStreets, view: ForceView, unit: Unit | null): boolean {
    const { suspect } = view;
    const speed = Math.hypot(known.vx, known.vz);
    // Ahead of somebody who is driving off, or it would never be anything but behind them.
    // Not on a freeway, where nobody comes from the front, and faster ones come from behind.
    const lead = suspect.ride === null || streets.isUp ? 0 : Math.min(4.5, (speed / 12) * 3);
    // Round where they are believed to be: a car that started next to somebody hidden would find them.
    const x = known.x + known.vx * lead;
    const z = known.z + known.vz * lead;
    lanes.length = 0;
    if (streets.isUp) lanesOfTheRoad(streets.graph, suspect, START_NEAR_M, START_FAR_M, lanes);
    else streets.graph.near(x, z, START_FAR_M, lanes);
    if (lanes.length === 0) return false;
    for (let i = 0; i < 7; i += 1) {
      const lane = lanes[Math.floor(random() * lanes.length)];
      if (lane === undefined || lane.lengthM < 14) continue;
      const s = 6 + random() * (lane.lengthM - 12);
      pointAlong(lane, s, point);
      const awayM = Math.hypot(point.x - x, point.z - z);
      if (awayM < START_NEAR_M || awayM > START_FAR_M) continue;
      const fromM = Math.hypot(point.x - suspect.x, point.z - suspect.z);
      if (fromM < START_NEAR_M * 0.7) continue;
      const { x: atX, y: atY, z: atZ } = point;
      if (!streets.isOpenRoad(atX, atZ)) continue;
      if (atLevel(atY + 1, () => isWatched(streets, view, atX, atZ))) continue;
      if (streets.traffic.some((car) => Math.hypot(car.x - atX, car.z - atZ) < 9)) continue;
      if (cars.some((car) => car !== unit?.car && Math.hypot(car.x - atX, car.z - atZ) < 12)) {
        continue;
      }
      pointAlong(lane, s + 3, point);
      const headingRad = Math.atan2(point.x - atX, point.z - atZ);
      put(unit ?? recruit(lane), atX, atY, atZ, headingRad, streets.isUp ? Math.max(9, speed) : 9);
      return true;
    }
    return false;
  }

  function recruit(lane: Lane): Unit {
    const car = createCar(nextId, 'police', Math.floor(random() * 1000), lane);
    nextId -= 1;
    const unit: Unit = {
      car,
      pursuer: createPursuer(car),
      crew: [],
      quarry: { x: 0, z: 0, vx: 0, vz: 0, stopM: 5 },
      searchX: 0,
      searchZ: 0,
      searchS: 0,
      unseenS: 0,
      lostS: 0,
      sawAgoS: Infinity,
      bumpS: 0,
      outCoolS: 0,
      isBarrier: false,
    };
    units.push(unit);
    cars.push(car);
    return unit;
  }

  function put(
    unit: Unit,
    x: number,
    y: number,
    z: number,
    headingRad: number,
    speedMps: number,
  ): void {
    unit.pursuer.place(x, z, headingRad, speedMps);
    unit.lostS = 0;
    unit.searchS = 0;
    unit.isBarrier = false;
    atLevel(y + 1, () => {
      standOnStreet(unit.car, wheelAt, 0, true);
    });
  }

  function recall(unit: Unit, one: Crew): void {
    const at = unit.crew.indexOf(one);
    if (at >= 0) unit.crew.splice(at, 1);
    const index = officers.indexOf(one.who);
    if (index >= 0) officers.splice(index, 1);
    const people = policeOfficers();
    if (people?.isThere(one.who) === true) people.recall(one.who);
    if (unit.crew.length === 0) unit.car.isVacant = false;
  }

  function dismiss(unit: Unit): void {
    for (const one of [...unit.crew]) recall(unit, one);
    units.splice(units.indexOf(unit), 1);
    cars.splice(cars.indexOf(unit.car), 1);
  }

  function doorOf({ car }: Unit, side: 1 | -1): { x: number; z: number } {
    const sin = Math.sin(car.headingRad);
    const cos = Math.cos(car.headingRad);
    const out = car.spec.widthM / 2 + 0.55;
    return { x: car.x + sin * 0.3 + cos * out * side, z: car.z + cos * 0.3 - sin * out * side };
  }

  function getOut(unit: Unit, view: ForceView): void {
    const people = policeOfficers();
    if (people === null) return;
    const left = (ON_FOOT[view.stars] ?? 0) - officers.length;
    const count = Math.min(left, view.stars === 1 ? 2 : 1 + Number(unit.car.id % 2 === 0), 2);
    for (let i = 0; i < count; i += 1) {
      const side = i === 0 ? 1 : -1;
      const at = doorOf(unit, side);
      if (!isOpen(unit.car.x, unit.car.z, at.x, at.z)) continue;
      const look = OFFICERS[(officers.length + Math.abs(unit.car.id)) % OFFICERS.length];
      if (look === undefined) continue;
      const who = people.deploy(at.x, at.z, unit.car.headingRad, look);
      if (who === null) continue;
      unit.crew.push({ who, side });
      officers.push(who);
      mixer.cue('carDoorOpen', { at, strength: 0.8, delayS: i * 0.18 });
    }
    if (unit.crew.length > 0) {
      unit.car.isVacant = true;
      unit.outCoolS = 2.5;
      mixer.cue('policeRadio', { at: unit.car });
    }
  }

  // ---- seeing ------------------------------------------------------------------

  function canSee(
    x: number,
    y: number,
    z: number,
    headingRad: number,
    { suspect, isNight }: ForceView,
  ): boolean {
    const dx = suspect.x - x;
    const dz = suspect.z - z;
    const awayM = Math.hypot(dx, dz, suspect.y - y);
    if (awayM < 3) return true;
    const isAhead = dx * Math.sin(headingRad) + dz * Math.cos(headingRad) > 0;
    // A car is bigger than a person, and has lights on it.
    const far = (isNight ? SEE_NIGHT_M : SEE_DAY_M) * (suspect.ride === null ? 1 : 1.35);
    if (awayM > (isAhead ? far : SEE_BEHIND_M)) return false;
    return isClearBetween(x, y, z, suspect.x, suspect.y + 1.1, suspect.z);
  }

  /** A couple of pairs of eyes a frame: nobody notices a tenth of a second. */
  function watch(view: ForceView): void {
    sawAgoS += view.deltaS;
    for (const unit of units) unit.sawAgoS += view.deltaS;
    const count = units.length + officers.length;
    if (count === 0 || view.suspect.isIndoors) return;
    for (let i = 0; i < Math.min(EYES_A_FRAME, count); i += 1) {
      eye = (eye + 1) % count;
      const unit = units[eye];
      if (unit !== undefined) {
        const { car } = unit;
        if (!canSee(car.x, car.y + 1.4, car.z, car.headingRad, view)) continue;
        unit.sawAgoS = 0;
      } else {
        const who = officers[eye - units.length];
        if (who === undefined || isFloored(who)) continue;
        if (!canSee(who.x, who.y + 1.6, who.z, who.headingRad, view)) continue;
      }
      sawAgoS = 0;
    }
  }

  /** Everybody knows where the player is, seen this moment or not. */
  const isSure = ({ stars, phase }: ForceView): boolean =>
    sawAgoS < FRESH_S || phase === 'called' || stars === MOST_STARS;

  function believe(view: ForceView): void {
    const { suspect, deltaS, sinceS } = view;
    if (!belief.step(deltaS, isSure(view), suspect, sinceS)) return;
    for (const unit of units) unit.searchS = 0;
  }

  // ---- driving -----------------------------------------------------------------

  function hazard(
    x: number,
    y: number,
    z: number,
    radiusM: number,
    vx: number,
    vz: number,
    isPerson: boolean,
  ): void {
    const one = (hazards[hazardCount] ??= { x, y, z, radiusM, vx, vz, isPerson });
    one.x = x;
    one.y = y;
    one.z = z;
    one.radiusM = radiusM;
    one.vx = vx;
    one.vz = vz;
    one.isPerson = isPerson;
    hazardCount += 1;
  }

  function gather(streets: PoliceStreets, { suspect }: ForceView): void {
    hazardCount = 0;
    for (const { x, z, radiusM, vx, vz, kind } of streets.obstacles) {
      // Whatever the player is in is what they are after.
      if (kind === 'ride' && suspect.ride !== null) continue;
      hazard(
        x,
        streets.isUp ? -Infinity : suspect.y,
        z,
        radiusM,
        vx,
        vz,
        kind === 'person' || kind === 'player',
      );
    }
    for (const { x, y, z, headingRad, speedMps, spec } of streets.traffic) {
      const fx = Math.sin(headingRad);
      const fz = Math.cos(headingRad);
      const radiusM = spec.widthM / 2;
      const out = spec.lengthM / 2 - radiusM;
      hazard(x + fx * out, y, z + fz * out, radiusM, fx * speedMps, fz * speedMps, false);
      hazard(x - fx * out, y, z - fz * out, radiusM, fx * speedMps, fz * speedMps, false);
    }
    for (const unit of units) {
      const { x, y, z, headingRad, speedMps } = unit.car;
      const fx = Math.sin(headingRad);
      const fz = Math.cos(headingRad);
      hazard(x + fx * 1.3, y, z + fz * 1.3, 0.95, fx * speedMps, fz * speedMps, false);
      hazard(x - fx * 1.3, y, z - fz * 1.3, 0.95, fx * speedMps, fz * speedMps, false);
    }
  }

  /** And whoever else is up on the freeway, while they are. */
  function gatherDeck({ suspect }: ForceView): void {
    for (const { x, y, z, headingRad, mps, isAway } of deckCarsNow()) {
      if (isAway || Math.hypot(x - suspect.x, z - suspect.z) > 130) continue;
      const fx = Math.sin(headingRad);
      const fz = Math.cos(headingRad);
      for (const out of [1.4, -1.4]) hazard(x + fx * out, y, z + fz * out, 1, fx * mps, fz * mps, false); // prettier-ignore
    }
  }

  function hazardsFor({ car }: Unit, isUp: boolean): readonly Hazard[] {
    nearby.length = 0;
    for (let i = 0; i < hazardCount; i += 1) {
      const one = hazards[i];
      if (one === undefined) continue;
      const awayM = Math.hypot(one.x - car.x, one.z - car.z);
      // Its own shape is in there too, under more than one name.
      if (awayM > 60 || awayM < 1.75 || (isUp && Math.abs(one.y - car.y) > LEVEL_M)) continue;
      nearby.push(one);
    }
    return nearby;
  }

  /** Somewhere on a street round about, for a car that has lost them. */
  function look(unit: Unit, streets: PoliceStreets): void {
    unit.searchS = 7 + random() * 5;
    unit.searchX = known.x;
    unit.searchZ = known.z;
    // The first of them goes to the place itself.
    if (unit === units[0] && random() < 0.6) return;
    lanes.length = 0;
    streets.graph.near(known.x, known.z, 85, lanes);
    const lane = lanes[Math.floor(random() * lanes.length)];
    if (lane === undefined) return;
    pointAlong(lane, random() * lane.lengthM, point);
    if (Math.hypot(point.x - known.x, point.z - known.z) > 110) return;
    unit.searchX = point.x;
    unit.searchZ = point.z;
  }

  function aim(unit: Unit, index: number, view: ForceView, streets: PoliceStreets): Quarry {
    const { quarry, car } = unit;
    const { suspect, stars, phase, deltaS } = view;
    unit.searchS -= deltaS;
    if (isLeaving) {
      if (unit.searchS <= 0) {
        look(unit, streets);
        unit.searchS = 30;
        const awayM = Math.hypot(car.x - suspect.x, car.z - suspect.z) || 1;
        unit.searchX = car.x + ((car.x - suspect.x) / awayM) * 200;
        unit.searchZ = car.z + ((car.z - suspect.z) / awayM) * 200;
      }
      quarry.x = unit.searchX;
      quarry.z = unit.searchZ;
      quarry.vx = 0;
      quarry.vz = 0;
      quarry.stopM = 4;
      return quarry;
    }
    if (phase === 'searching') {
      const there = Math.hypot(unit.searchX - car.x, unit.searchZ - car.z) < 9;
      if (unit.searchS <= 0 || (there && unit.searchS < 6)) look(unit, streets);
      quarry.x = unit.searchX;
      quarry.z = unit.searchZ;
      quarry.vx = 0;
      quarry.vz = 0;
      quarry.stopM = 5;
      return quarry;
    }
    const awayM = Math.hypot(known.x - car.x, known.z - car.z);
    const lead =
      suspect.ride === null ? 0 : Math.min(1.1, awayM / 40) * (index % 2 === 0 ? 1 : 1.6);
    quarry.x = known.x + known.vx * lead;
    quarry.z = known.z + known.vz * lead;
    quarry.vx = known.vx;
    quarry.vz = known.vz;
    const isDriving = suspect.ride !== null && !suspect.isPassenger;
    const isMoving = Math.hypot(known.vx, known.vz) > 3;
    // At one star they follow and wait for a stop. After that they lean on the bumper.
    quarry.stopM = isDriving && isMoving ? (stars >= 2 ? 0.5 : 7) : 5.5 + index * 1.4;
    return quarry;
  }

  function driveOne(
    unit: Unit,
    index: number,
    view: ForceView,
    streets: PoliceStreets,
    terrain: Terrain,
  ): void {
    const { car, pursuer } = unit;
    const { suspect, deltaS, stars } = view;
    const quarry = aim(unit, index, view, streets);
    if (unit.crew.length > 0 || unit.isBarrier) {
      pursuer.hold(deltaS);
      // What it was still doing when they jumped out.
      return;
    }
    if (pursuer.wantsPlan && index === planner) pursuer.plan(quarry, terrain);
    const awayM = Math.hypot(suspect.x - car.x, suspect.z - car.z);
    const theirsMps = Math.hypot(suspect.vx, suspect.vz);
    let topMps = TOP_MPS[stars] ?? 14;
    if (isLeaving) topMps = 13;
    else if (view.phase === 'searching') topMps = 15;
    else if (suspect.ride !== null && awayM > 25) {
      // Whatever the player drives, they are not simply driven away from.
      topMps = Math.min(FASTEST_MPS, Math.max(topMps, theirsMps + 3 + awayM / 16));
    }
    pursuer.step(deltaS, quarry, topMps, terrain, hazardsFor(unit, streets.isUp));
  }

  /** Two that got into each other are pushed apart, and the player's car is run into. */
  function collide(unit: Unit, view: ForceView): void {
    const { car, pursuer } = unit;
    const { suspect, stars } = view;
    if (Math.abs(suspect.y - car.y) > LEVEL_M) return;
    for (const other of units) {
      if (other === unit || other.car.id > car.id) continue;
      if (Math.hypot(other.car.x - car.x, other.car.z - car.z) > 5) continue;
      gapBetween(bodyOf(car, mine), bodyOf(other.car, theirs), touch);
      if (touch.gapM >= 0) continue;
      nudge(car, touch.nx * touch.gapM, touch.nz * touch.gapM);
    }
    unit.bumpS -= view.deltaS;
    if (suspect.ride === null) return;
    if (Math.hypot(suspect.ride.x - car.x, suspect.ride.z - car.z) > 7) return;
    gapBetween(suspect.ride, bodyOf(car, theirs), touch);
    if (touch.gapM > TOUCH_M) return;
    const { nx, nz } = touch;
    const mineMps = beforeVx * nx + beforeVz * nz;
    const theirMps =
      -car.speedMps * (Math.sin(car.headingRad) * nx + Math.cos(car.headingRad) * nz);
    const closing = mineMps + theirMps;
    if (touch.gapM < 0) nudge(car, -nx * touch.gapM, -nz * touch.gapM);
    // Nobody runs into somebody who is only being driven.
    if (closing < 1.5 || unit.bumpS > 0 || suspect.isPassenger) return;
    unit.bumpS = 0.8;
    mixer.cue(closing > 9 ? 'crashHard' : closing > 4.5 ? 'crashMid' : 'crashSoft', { at: car });
    haptics.crash(Math.min(14, closing));
    if (mineMps > 3) {
      const side = (suspect.x - car.x) * Math.cos(car.headingRad);
      const across = side - (suspect.z - car.z) * Math.sin(car.headingRad);
      pursuer.knock(
        nx * mineMps * 0.55,
        nz * mineMps * 0.55,
        clamp(-across * mineMps * 0.05, -1.5, 1.5),
      );
    }
    if (mineMps > RAM_MPS && mineMps > theirMps) {
      reportCrime('officer');
      return;
    }
    if (theirMps < 2 || stars < 2) return;
    // Rammed: it costs speed, and turns the car a little.
    world.slowRide?.(0.72);
    const turn = clamp((random() - 0.5) * theirMps * 0.04, -0.14, 0.14);
    world.push?.('ride', -nx * 0.2, -nz * 0.2, turn, 0.05);
  }

  function nudge(car: Car, dx: number, dz: number): void {
    if (!isOpen(car.x, car.z, car.x + dx, car.z + dz)) return;
    car.x += dx;
    car.z += dz;
  }

  /** Whoever hears one coming up behind them goes to the kerb and waits. */
  function clearTheWay(streets: PoliceStreets, deltaS: number): void {
    for (const [other, leftS] of aside) {
      if (leftS > deltaS) {
        aside.set(other, leftS - deltaS);
        continue;
      }
      aside.delete(other);
      if (other.passingM <= 0) other.sideTarget = 0;
    }
    if (isLeaving) return;
    for (const { car } of units) {
      if (car.speedMps < 6) continue;
      const fx = Math.sin(car.headingRad);
      const fz = Math.cos(car.headingRad);
      for (const other of streets.traffic) {
        const dx = other.x - car.x;
        const dz = other.z - car.z;
        const ahead = dx * fx + dz * fz;
        if (ahead < 2 || ahead > ASIDE_M || Math.abs(dx * fz - dz * fx) > 6) continue;
        if (other.path.kind !== 'lane' || other.passingM > 0) continue;
        aside.set(other, 2.2);
        other.sideTarget = clamp(other.path.kerbM - other.spec.widthM / 2 - 0.3, 0, 0.7);
        // Not in the first car lengths, where it could only be run into.
        if (ahead > 9) other.pauseS = Math.max(other.pauseS, 0.5);
      }
    }
  }

  // ---- on their feet -----------------------------------------------------------

  function command(view: ForceView): void {
    const { suspect, stars, deltaS } = view;
    const people = policeOfficers();
    let isHolding = false;
    const isKnown = sawAgoS < 1.5 || stars === MOST_STARS;
    const speed = Math.hypot(suspect.vx, suspect.vz);
    for (const unit of [...units]) {
      for (const one of [...unit.crew]) {
        const { who } = one;
        const { duty } = who;
        if (people === null || duty === null || !people.isThere(who)) {
          recall(unit, one);
          continue;
        }
        const awayM = Math.hypot(suspect.x - who.x, suspect.z - who.z);
        const goesBack =
          isLeaving ||
          (suspect.ride !== null && speed > 4 && awayM > 9) ||
          awayM > BACK_IN_M ||
          (!isKnown && sawAgoS > 7);
        if (goesBack) {
          const door = doorOf(unit, one.side);
          duty.x = door.x;
          duty.z = door.z;
          duty.paceMps = isLeaving ? 2.2 : 5;
          if (Math.hypot(door.x - who.x, door.z - who.z) > 0.9 && who.stuckS < 1.5) continue;
          mixer.cue('carDoorClose', { at: unit.car, strength: 0.8 });
          recall(unit, one);
          continue;
        }
        const goalX = isKnown ? suspect.x : known.x;
        const goalZ = isKnown ? suspect.z : known.z;
        const isHigh = Math.abs(suspect.y - who.y) > 1.9;
        let toX = goalX;
        let toZ = goalZ;
        if (isKnown && suspect.ride !== null) {
          // To the driver's side if that is nearer, and to the other one otherwise.
          const { headingRad, halfWidthM } = suspect.ride;
          const across = (who.x - suspect.x) * Math.cos(headingRad);
          const side = across - (who.z - suspect.z) * Math.sin(headingRad) >= 0 ? 1 : -1;
          toX += Math.cos(headingRad) * (halfWidthM + 0.5) * side;
          toZ -= Math.sin(headingRad) * (halfWidthM + 0.5) * side;
        }
        const leftM = Math.hypot(toX - who.x, toZ - who.z);
        duty.x = toX;
        duty.z = toZ;
        duty.headingRad = Math.atan2(goalX - who.x, goalZ - who.z);
        const stopM = suspect.ride !== null ? 0.4 : isHigh ? 2.5 : 0.8;
        duty.paceMps = leftM > stopM ? (RUN_MPS[stars] ?? 5) : 0;
        if (isFloored(who) || who.doing !== 'duty' || isHigh || suspect.isIndoors) continue;
        if (suspect.isFlying || speed > (suspect.ride === null ? 99 : 1.6)) continue;
        isHolding ||= awayM < (suspect.ride === null ? REACH_M : REACH_DOOR_M);
      }
    }
    holdS = isHolding && !isLeaving ? holdS + deltaS : 0;
    hasCaught = holdS > (suspect.ride === null ? HOLD_S : HOLD_DOOR_S);
  }

  /** Out where there is somebody to run after, and not before. */
  function mayGetOut(unit: Unit, view: ForceView): boolean {
    const { suspect, phase, stars } = view;
    if (isLeaving || unit.crew.length > 0 || unit.outCoolS > 0 || phase === 'called') return false;
    if (suspect.isIndoors || officers.length >= (ON_FOOT[stars] ?? 0)) return false;
    const { car, pursuer } = unit;
    const awayM = Math.hypot(suspect.x - car.x, suspect.z - car.z);
    const speed = Math.hypot(suspect.vx, suspect.vz);
    if (Math.abs(suspect.y - car.y) > LEVEL_M) return false;
    if (suspect.ride !== null && speed > 1.6) return false;
    if (car.speedMps > OUT_AT_MPS || unit.sawAgoS > 1.2) return false;
    return awayM < OUT_WITHIN_M || (pursuer.isStranded && awayM < BACK_IN_M);
  }

  // ---- every frame -------------------------------------------------------------

  function keepUp(unit: Unit, view: ForceView, streets: PoliceStreets): void {
    const { car, pursuer } = unit;
    const { deltaS } = view;
    unit.outCoolS = Math.max(0, unit.outCoolS - deltaS);
    if (unit.crew.length > 0 || unit.isBarrier) return;
    const awayM = Math.hypot(known.x - car.x, known.z - car.z);
    const isAway = awayM > LOST_M || (pursuer.isStranded && awayM > 25) || unit.unseenS > 14;
    unit.unseenS = unit.sawAgoS < 1 || awayM < 60 ? 0 : unit.unseenS + deltaS;
    unit.lostS = isAway ? unit.lostS + deltaS : 0;
    if (unit.lostS < (awayM > LOST_M ? 1.5 : LOST_AFTER_S)) return;
    if (isWatched(streets, view, car.x, car.z)) return;
    if (findStart(streets, view, unit)) unit.unseenS = 0;
    else unit.lostS -= 0.6;
  }

  /** Whoever is furthest from where it is happening, and not on screen. */
  function spare(streets: PoliceStreets, view: ForceView): Unit | null {
    let best: Unit | null = null;
    let bestM = 45;
    for (const unit of units) {
      if (unit.crew.length > 0) continue;
      const { x, z } = unit.car;
      const awayM = Math.hypot(x - view.suspect.x, z - view.suspect.z);
      if (awayM < bestM || isWatched(streets, view, x, z)) continue;
      best = unit;
      bestM = awayM;
    }
    return best;
  }

  function leave(unit: Unit, view: ForceView, streets: PoliceStreets): void {
    if (unit.crew.length > 0) return;
    const { x, z } = unit.car;
    if (Math.hypot(x - view.suspect.x, z - view.suspect.z) < LEFT_M) return;
    if (!isWatched(streets, view, x, z, 170)) dismiss(unit);
  }

  return {
    cars,
    officers,
    known,
    get isSeen() {
      return sawAgoS < FRESH_S;
    },
    get hasCaught() {
      return hasCaught;
    },

    update(view): void {
      const streets = policeStreets();
      if (streets === null) {
        this.clear();
        return;
      }
      const { deltaS, stars, sinceS, suspect } = view;
      if (stars > 0) isLeaving = false;
      if (deltaS > 0) {
        watch(view);
        believe(view);
        sinceCarS += deltaS;
        const wanted = CARS[stars] ?? 0;
        if (sinceS >= SET_OFF_S && units.length < wanted && sinceCarS > NEXT_CAR_S) {
          sinceCarS = findStart(streets, view, null) ? 0 : NEXT_CAR_S - 0.4;
        }
        gather(streets, view);
        if (streets.isUp) gatherDeck(view);
        const terrain: Terrain = { graph: streets.graph, isOpen };
        planner = units.length === 0 ? 0 : (planner + 1) % units.length;
        for (const [index, unit] of [...units].entries()) {
          const { car } = unit;
          // Its own ground, which up on a freeway is not that of somebody below.
          atLevel(car.y, () => {
            driveOne(unit, index, view, streets, terrain);
            collide(unit, view);
            const isNear = Math.hypot(car.x - suspect.x, car.z - suspect.z) < 110;
            standOnStreet(car, isNear ? wheelAt : world.streetAt, deltaS);
            // What the lights on the roof go by.
            car.hazardsS = isLeaving ? 0 : 1;
            if (isLeaving) leave(unit, view, streets);
            else {
              keepUp(unit, view, streets);
              if (mayGetOut(unit, view)) getOut(unit, view);
            }
          });
        }
        clearTheWay(streets, deltaS);
        command(view);
      }
      beforeVx = suspect.vx;
      beforeVz = suspect.vz;
    },

    block(view): Blockade | null {
      const streets = policeStreets();
      const { suspect } = view;
      const speed = Math.hypot(suspect.vx, suspect.vz);
      if (streets === null || speed < 1) return null;
      const ux = suspect.vx / speed;
      const uz = suspect.vz / speed;
      const aheadM = (BLOCK_NEAR_M + BLOCK_FAR_M) / 2;
      lanes.length = 0;
      streets.graph.near(suspect.x + ux * aheadM, suspect.z + uz * aheadM, 80, lanes);
      for (let i = 0; i < 8; i += 1) {
        const lane = lanes[Math.floor(random() * lanes.length)];
        if (lane === undefined || lane.lengthM < 20) continue;
        const s = 8 + random() * (lane.lengthM - 16);
        pointAlong(lane, s, point);
        const { x, y, z } = point;
        const dx = x - suspect.x;
        const dz = z - suspect.z;
        const along = dx * ux + dz * uz;
        if (along < BLOCK_NEAR_M || along > BLOCK_FAR_M) continue;
        if (Math.abs(dx * uz - dz * ux) > along * 0.4) continue;
        pointAlong(lane, s + 3, point);
        const headingRad = Math.atan2(point.x - x, point.z - z);
        const sin = Math.sin(headingRad);
        const cos = Math.cos(headingRad);
        if (sin * ux + cos * uz < 0.6) continue;
        if (!streets.isOpenRoad(x, z)) continue;
        if (atLevel(y + 1, () => isWatched(streets, view, x, z))) continue;
        if (streets.traffic.some((car) => Math.hypot(car.x - x, car.z - z) < 10)) continue;
        const besideX = x + cos * BESIDE_STRIP_M;
        const besideZ = z - sin * BESIDE_STRIP_M;
        const wallX = besideX + cos * 2.6;
        const wallZ = besideZ - sin * 2.6;
        const hasRoom = streets.isUp
          ? isAloft(besideX, y, besideZ) && isAloft(wallX, y, wallZ)
          : streets.isOpenRoad(besideX, besideZ);
        const unit = hasRoom ? spare(streets, view) : null;
        if (unit !== null && !isWatched(streets, view, besideX, besideZ)) {
          put(unit, besideX, y, besideZ, headingRad + Math.PI / 2, 0);
          unit.isBarrier = true;
        }
        return { x, y, z, headingRad };
      }
      return null;
    },

    unblock(): void {
      for (const unit of units) unit.isBarrier = false;
    },

    standDown(): void {
      isLeaving = true;
      holdS = 0;
      hasCaught = false;
      sawAgoS = Infinity;
      for (const unit of units) {
        unit.searchS = 0;
        unit.isBarrier = false;
      }
    },

    clear(): void {
      for (const unit of [...units]) dismiss(unit);
      aside.clear();
      isLeaving = false;
      sinceCarS = NEXT_CAR_S;
      sawAgoS = Infinity;
      holdS = 0;
      hasCaught = false;
    },
  };
}
