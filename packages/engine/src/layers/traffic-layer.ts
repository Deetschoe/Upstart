/**
 * Traffic, on the street and in the way: ties the driving to the drawing and the player.
 * Everything it decides itself is about who bumped into whom and who gets to honk.
 */

import { Frustum, Matrix4, Vector3, Sphere } from 'three';

import { FRIEND_ROOM_CAPACITY } from '@upstart/shared';

import { minutesOfDay } from '../career/day-dial.js';
import { clamp } from '../core/math.js';
import { withoutFreeway } from '../crossing/plan.js';
import { carHeight, isAloft, isOffStreets, isUnderDeck } from '../freeway/aloft.js';
import { reportTown } from '../freeway/let-out.js';
import { isDeck, withoutDecks } from '../freeway/plan.js';
import { spacesNear } from '../district/bays.js';
import { insideM } from '../district/edge.js';
import { besideRoads } from '../district/roads.js';
import { pedestrians, reportCars, reportLeftCars } from '../people/presence.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type {
  RoadLine,
  WorldFrame,
  WorldHost,
  WorldKind,
  WorldLayer,
  WorldPose,
} from '../runtime/world-layer.js';
import {
  createMovingBlocker,
  gapBetween,
  gapToPoint,
  moveClear,
  placeBlocker,
  type MovingBlocker,
  type Touch,
} from '../traffic/contact.js';
import { isOnTramway } from '../missionbay/tramway.js';
import { createDrive, type Car, type Drive, type Obstacle } from '../traffic/driving.js';
import { createFleetView, type FleetView, type Post } from '../traffic/fleet-view.js';
import {
  createLaneGraph,
  lightAt,
  pointAlong,
  type LaneGraph,
  type Light,
} from '../traffic/lanes.js';
import { createHonked } from '../traffic/honked.js';
import { createKerb } from '../traffic/kerb.js';
import { createPosts, MOST_POSTS, type Posts } from '../traffic/posts.js';
import { createRide } from '../traffic/ride.js';
import { nearestLane } from '../traffic/routes.js';
import type { Blocking } from '../traffic/anger.js';
import { honkEveryS, patienceOf } from '../traffic/anger.js';
import { createHighwayFlow, MOST_REAL, type HighwayFlow } from '../traffic/highway.js';
import { withHighway } from '../traffic/highway-map.js';
import { createHighwayView, type HighwayView } from '../traffic/highway-view.js';
import { createStanding, type Standing, type StandingHooks } from '../traffic/standing.js';
import { createTrafficSounds } from '../traffic/sounds.js';
import { createHighwaySounds } from '../traffic/highway-sounds.js';
import { createTaking, isOwnNearer } from '../traffic/taking.js';
import { createSpawner, type Spawner, type Watcher } from '../traffic/spawn.js';
import { loadStreetMap } from '../traffic/street-maps.js';
import { FREEWAY_JOIN, withRoadLines, type StreetMap } from '../traffic/streets.js';
import { createTrafficShapes } from '../traffic/vehicle-shapes.js';
import { marketFleet, MOST_MARKET_CARS, reportVehicleShapes } from '../vehicle/market-bus.js';
import { policeCars, reportCrime, reportPoliceStreets, wantedStars } from '../wanted/bus.js';
import { VEHICLES } from '../traffic/vehicles.js';
import { MOST_POLICE_CARS } from '../wanted/rules.js';
import type { Blocker } from '../world/blockers.js';

const NO_FRIENDS = Object.freeze({ drawn: Object.freeze([]), solid: Object.freeze([]) });
const friends = (frame: WorldFrame | null): NonNullable<WorldFrame['friendCars']> =>
  frame?.friendCars ?? NO_FRIENDS;

const CARS = 28;
/** The highway's own come on top of {@link CARS}, and the five that may be after somebody. */
const CAPACITY = 32 + MOST_REAL + MOST_POLICE_CARS + FRIEND_ROOM_CAPACITY + MOST_MARKET_CARS;
/** Further than anybody walks between two frames: a door, a taxi, a restart. */
const JUMP_M = 60;
const PEOPLE_EVERY_S = 0.15;
const PEOPLE_WITHIN_M = 75;
/** A car from a ramp goes on in a lane that begins within this, metres. */
const TAKEN_WITHIN_M = 9;
const ROADS_EVERY_S = 1;
const WHEELS_WITHIN_M = 140;
/** Above the street by this much is a roof, not a road. */
const OFF_STREET_M = 3;

/** The player's own vehicles, for deciding who touched whom. */
const CAR_HALF_WIDTH_M = 0.95;
const CAR_HALF_LENGTH_M = 2.2;
const OWN_SIZE = Object.freeze({ halfWidthM: CAR_HALF_WIDTH_M, halfLengthM: CAR_HALF_LENGTH_M });
const BIKE_HALF_WIDTH_M = 0.35;
const BIKE_HALF_LENGTH_M = 0.9;
/** The game has already pushed the two apart by the time this looks. */
const TOUCH_M = 0.25;
/** The same for somebody on foot. Less, or a car passing them at the kerb would count. */
const BRUSH_M = 0.12;
const BODY_M = 0.35;
const HIT_MPS = 2;
/** Harder than this into somebody who was only driving home, and they call somebody. */
const CRASH_MPS = 9;
const KNOCK_MPS = 2.5;
/** For walking into the side of one. */
const SIDE_HURT = 3;

const HONK_AFTER_S = 4;
const QUEUE_HONK_S = 12;
const REACH_M = 1.9;
/** How much nearer the car somebody is looking at seems, metres. */
const LOOKING_M = 0.5;
const NO_CARS: readonly Car[] = Object.freeze([]);

interface Streets {
  readonly world: WorldKind;
  readonly graph: LaneGraph;
  readonly drive: Drive;
  readonly spawner: Spawner;
  readonly highway: HighwayFlow | null;
  readonly posts: Posts;
  readonly roads: string;
}

export function createTrafficLayer(host: WorldHost): WorldLayer {
  const { mixer, haptics } = host;
  let view: FleetView | null = null;
  let highwayView: HighwayView | null = null;
  let streets: Streets | null = null;
  let world: WorldKind | null = null;
  let map: { readonly world: WorldKind; readonly streets: StreetMap } | null = null;
  let isDisposed = false;

  /** Rooms are a long way under the street at the same x and z, so distance alone cannot tell. */
  const isIndoors = (): boolean => (host.room?.() ?? null) !== null;
  const sounds = createTrafficSounds(mixer);
  const road = createHighwaySounds(mixer);

  // ---- things in the way -----------------------------------------------------

  const obstacles: Obstacle[] = [];
  const pool: Obstacle[] = [];
  const people: Obstacle[] = [];
  const peopleFound: Blocker[] = [];
  let peopleCount = 0;
  let peopleInS = 0;
  /** While this asks who else is about, it must not answer itself. */
  let isAsking = false;

  const blank = (): Obstacle => ({
    x: 0,
    z: 0,
    radiusM: 0,
    vx: 0,
    vz: 0,
    kind: 'person',
    blocking: null,
  });

  function put(
    x: number,
    z: number,
    radiusM: number,
    vx: number,
    vz: number,
    kind: Obstacle['kind'],
    blocking: Blocking | null = null,
  ): void {
    const thing = (pool[obstacles.length] ??= blank());
    thing.x = x;
    thing.z = z;
    thing.radiusM = radiusM;
    thing.vx = vx;
    thing.vz = vz;
    thing.kind = kind;
    thing.blocking = blocking;
    obstacles.push(thing);
  }

  function putCar(
    x: number,
    z: number,
    headingRad: number,
    speed: number,
    isParked: boolean,
    halfWidthM = CAR_HALF_WIDTH_M,
    halfLengthM = CAR_HALF_LENGTH_M,
    blocking: Blocking | null = null,
  ): void {
    const fx = Math.sin(headingRad);
    const fz = Math.cos(headingRad);
    // A row of circles, close enough together for nobody to aim between two.
    const each = Math.max(1, Math.round((halfLengthM - halfWidthM) / 1.25));
    for (let i = -each; i <= each; i += 1) {
      const along = (i / each) * (halfLengthM - halfWidthM);
      put(
        x + fx * along,
        z + fz * along,
        halfWidthM,
        fx * speed,
        fz * speed,
        isParked ? 'parked' : 'ride',
        blocking,
      );
    }
  }

  function findPeople(x: number, z: number): void {
    peopleFound.length = 0;
    if (host.moversNear !== undefined) {
      isAsking = true;
      host.moversNear(x, z, PEOPLE_WITHIN_M, peopleFound);
      isAsking = false;
    }
    peopleCount = 0;
    const add = (
      px: number,
      pz: number,
      radiusM: number,
      kind: Obstacle['kind'] = 'person',
    ): void => {
      const person = (people[peopleCount] ??= blank());
      person.x = px;
      person.z = pz;
      person.radiusM = radiusM;
      person.kind = kind;
      peopleCount += 1;
    };
    for (const box of peopleFound) {
      const radiusM = Math.max(box.maxX - box.minX, box.maxZ - box.minZ) / 2;
      add(
        (box.minX + box.maxX) / 2,
        (box.minZ + box.maxZ) / 2,
        box.isSetDown === true ? radiusM : clamp(radiusM, 0.3, 2),
        box.isSetDown === true ? 'parked' : 'person',
      );
    }
    if (host.moversNear === undefined) {
      for (const { at } of host.staged()) {
        if (Math.hypot(at.x - x, at.z - z) < PEOPLE_WITHIN_M) add(at.x, at.z, 0.35);
      }
    }
  }

  // ---- things that get pushed out of the way ------------------------------------

  const pushing: StandingHooks = {
    host,
    haptics,
    others: () => taking.cars,
    clang(x, z, closingMps) {
      if (isIndoors()) return;
      mixer.cue(closingMps > 2.2 ? 'crashMid' : 'crashSoft', { at: { x, z } });
    },
  };
  const ownCar = createStanding(CAR_HALF_WIDTH_M, CAR_HALF_LENGTH_M, pushing);
  const ownBike = createStanding(BIKE_HALF_WIDTH_M, BIKE_HALF_LENGTH_M, pushing);
  const tookThem = new WeakMap<Car, Standing>();

  /** `null` for what stays put: locked at the kerb, or in a street that others are looking at. */
  function standingOf(car: Car): Standing | null {
    if (host.mayLend !== true || taking.isLocked(car)) return null;
    let one = tookThem.get(car);
    if (one === undefined) {
      one = createStanding(car.spec.widthM / 2, car.spec.lengthM / 2, pushing);
      tookThem.set(car, one);
    }
    return one;
  }

  let isUp = false;
  function gather(frame: WorldFrame): void {
    obstacles.length = 0;
    const { player, car, bike } = frame;
    // Whoever is up on a freeway is in nobody's way down here.
    isUp = isOffStreets(player.x, player.y, player.z);
    const ride = isUp ? null : frame.ride;
    const mayPush = host.mayLend === true;
    const seated =
      ride === null || !mayPush
        ? null
        : ride.loan != null
          ? taking.driven === null
            ? null
            : standingOf(taking.driven)
          : ride.kind === 'car'
            ? ownCar
            : ownBike;
    if (ride !== null)
      seated?.see(ride.x, ride.z, ride.headingRad, Math.abs(ride.speedMps), 'ride');
    if (!isUp && isOnFoot(frame)) {
      put(
        player.x,
        player.z,
        0.4,
        Math.sin(player.headingRad) * player.speedMps,
        Math.cos(player.headingRad) * player.speedMps,
        'player',
      );
    }
    if (ride !== null) {
      if (ride.kind === 'car') {
        const { halfWidthM, halfLengthM } = ride.loan ?? OWN_SIZE;
        putCar(
          ride.x,
          ride.z,
          ride.headingRad,
          ride.speedMps,
          false,
          halfWidthM,
          halfLengthM,
          seated,
        );
      } else {
        put(
          ride.x,
          ride.z,
          0.7,
          Math.sin(ride.headingRad) * ride.speedMps,
          Math.cos(ride.headingRad) * ride.speedMps,
          'ride',
          seated,
        );
      }
    }
    const isCarBelow = car !== null && !isAloft(car.x, carHeight(), car.z);
    if (isCarBelow && (ride?.kind !== 'car' || ride.loan != null)) {
      ownCar.see(car.x, car.z, car.headingRad, 0, 'car');
      putCar(
        car.x,
        car.z,
        car.headingRad,
        0,
        true,
        CAR_HALF_WIDTH_M,
        CAR_HALF_LENGTH_M,
        mayPush ? ownCar : null,
      );
    }
    // Their bicycle too, or the next car takes it along: a chapter may be waiting at its saddle.
    if (bike != null && (ride?.kind !== 'bike' || ride.loan != null)) {
      const { x, z, headingRad } = bike;
      ownBike.see(x, z, headingRad, 0, 'bike');
      putCar(
        x,
        z,
        headingRad,
        0,
        true,
        BIKE_HALF_WIDTH_M,
        BIKE_HALF_LENGTH_M,
        mayPush ? ownBike : null,
      );
    }
    for (const other of [
      ...taking.cars,
      ...friends(frame).solid,
      ...policeCars(),
      ...marketFleet().cars,
    ]) {
      const { x, z, headingRad, spec, speedMps } = other;
      if (ride !== null && ride.loan != null && Math.hypot(ride.x - x, ride.z - z) < 0.5) continue;
      if (Math.hypot(player.x - x, player.z - z) > PEOPLE_WITHIN_M * 2) continue;
      if (isAloft(x, other.y, z)) continue;
      // Where a friend's car goes is up to the friend, whoever leans on it here.
      const standing = other.id < 0 ? null : standingOf(other);
      standing?.see(x, z, headingRad, speedMps, other);
      putCar(x, z, headingRad, speedMps, true, spec.widthM / 2, spec.lengthM / 2, standing);
    }
    for (let i = 0; i < peopleCount; i += 1) {
      const person = people[i];
      if (person !== undefined) put(person.x, person.z, person.radiusM, 0, 0, person.kind);
    }
    // Whoever is only out for a walk is solid to nobody, so nothing above has heard of them.
    for (const { x, z, headingRad, speedMps } of pedestrians()) {
      put(x, z, BODY_M, 0, 0, 'person');
      if (speedMps < 0.5) continue;
      // And where they will be in a moment: a driver brakes for the step off the kerb.
      const nextX = x + Math.sin(headingRad) * speedMps;
      const nextZ = z + Math.cos(headingRad) * speedMps;
      put(nextX, nextZ, BODY_M, 0, 0, 'person');
    }
  }

  /** On the ground, on their feet, and not sitting in the back of one of these. */
  function isOnFoot({ player }: WorldFrame): boolean {
    return (
      player.mode === 'onFoot' &&
      player.alive &&
      !player.flying &&
      !taxi.isTravelling &&
      Math.abs(player.y - host.streetAt(player.x, player.z)) < OFF_STREET_M
    );
  }

  // ---- the streets -----------------------------------------------------------

  async function load(next: WorldKind): Promise<void> {
    try {
      const streets = await loadStreetMap(next);
      if (!isDisposed && world === next) map = { world: next, streets };
    } catch (error) {
      console.warn('[upstart] no traffic today:', error);
    }
  }

  const signatureOf = (): string =>
    host
      .roads()
      .map(({ points }) => `${String(points.length)}:${String(points[0]?.x ?? 0)}`)
      .join();

  function clear(): void {
    const were = streets;
    streets = null;
    reportCars([]);
    reportPoliceStreets(null);
    reportTown(null);
    peopleCount = 0;
    pulledOver = null;
    taxi.drop();
    // Whoever was at a vehicle of the player's lets go of it, or nobody else ever could.
    were?.drive.clear();
    sounds.silence();
    road.silence();
    view?.update(taking.cars, [], null, { x: 0, y: 0, z: 0 }, 0);
    view?.setPosts([]);
  }

  /** What the layers have laid, and the way up to it from the streets there already were. */
  function cityRoads(): readonly RoadLine[] {
    const roads = host.roads();
    return roads.length === 0 ? roads : [...roads, FREEWAY_JOIN];
  }

  /** Not in a house, and not where the world knows there is no road. */
  const isOpenRoad = (x: number, z: number): boolean =>
    host.isRoad(x, z) !== false && host.footprintsNear(x, z, 1).length === 0;

  function build(source: StreetMap, kind: WorldKind, roads: string): Streets {
    const roadsOf = kind === 'mission' ? besideRoads() : cityRoads();
    const highway = withHighway(withRoadLines(source, roadsOf, host.streetAt));
    const graph = createLaneGraph(
      highway.map,
      // A street that stops at the edge of the world goes on, in the fog.
      kind === 'mission' ? { openAt: (x, z) => insideM(x, z) < 12 } : {},
    );
    const drive = createDrive(graph);
    reportCars(drive.cars);
    if (kind === 'city') {
      let onDecks: LaneGraph | null = null;
      reportPoliceStreets({
        get graph() {
          if (!isUp || map === null) return graph;
          const { junctions, streets } = map.streets;
          // Nobody gets there until the player does, and by then most never have.
          return (onDecks ??= createLaneGraph({ junctions, streets: streets.filter(isDeck) }, { openAt: () => true, isPart: true })); // prettier-ignore
        },
        get isUp() {
          return isUp;
        },
        traffic: drive.cars,
        obstacles,
        sees: watcher.sees,
        isOpenRoad: (x, z) => isUp || isOpenRoad(x, z),
        confiscate: taking.confiscate,
      });
    }
    drive.walls = (x, z, radiusM, out) =>
      moveClear(x, z, radiusM, host.footprintsNear(x, z, radiusM), out);
    if (kind === 'city') {
      // Past that a wheel is smaller than a pixel, and the line will do.
      // Nor under a freeway, where for whoever is up there the deck is the ground.
      drive.ground = (x, z) =>
        Math.hypot(x - watcher.x, z - watcher.z) < WHEELS_WITHIN_M && !isUnderDeck(x, z)
          ? (host.wheelAt?.(x, z) ?? null)
          : null;
      reportTown(({ kind: what, look, x, z, headingRad, mps }) => {
        const place = nearestLane(graph, x, z, TAKEN_WITHIN_M);
        if (place === null) return false;
        const { lane } = place;
        const s = Math.max(place.s, VEHICLES[what].wheelBaseM + 1.5);
        const [along, ahead] = [
          { x: 0, y: 0, z: 0 },
          { x: 0, y: 0, z: 0 },
        ];
        pointAlong(lane, s, along);
        pointAlong(lane, s + 2, ahead);
        const cos = Math.sin(headingRad) * (ahead.x - along.x) + Math.cos(headingRad) * (ahead.z - along.z); // prettier-ignore
        if (
          cos < 1.2 ||
          drive.cars.length > CAPACITY - 8 ||
          !drive.isFree(lane, s, what, obstacles)
        )
          return false;
        drive.add(what, lane, s, look, mps);
        return true;
      });
    }
    return {
      world: kind,
      graph,
      drive,
      highway: createHighwayFlow(graph, highway, drive),
      spawner: createSpawner(graph, drive, Math.random, isOpenRoad),
      posts: createPosts(
        graph,
        (x, z) => host.footprintsNear(x, z, 0.3).length === 0,
        // Nor between the rails of the T, which run up the middle of a street.
        (x, z) => host.isRoad(x, z) === true || (world === 'city' && isOnTramway(x, z)),
      ),
      roads,
    };
  }

  let roadsInS = 0;
  let isAsked = false;
  function prepare(frame: WorldFrame): Streets | null {
    if (frame.world !== world) {
      world = frame.world;
      map = null;
      taking.clear();
      clear();
      isAsked = false;
    }
    // Nobody waits for the streets of the whole city behind a loading screen, and nothing drives.
    if (!isAsked && !(frame.held && world === 'city')) {
      isAsked = true;
      void load(world);
    }
    if (map === null) return null;
    roadsInS -= frame.deltaS;
    if (streets === null || roadsInS <= 0) {
      roadsInS = ROADS_EVERY_S;
      const roads = map.world === 'city' ? signatureOf() : '';
      // Not from under somebody in the back seat.
      if (streets === null || (streets.roads !== roads && !taxi.busy)) {
        clear();
        const laid = map.world === 'city' ? withoutDecks(withoutFreeway(map.streets)) : map.streets; // prettier-ignore
        streets = build(laid, map.world, roads);
        lastX = Infinity;
      }
    }
    return streets;
  }

  // ---- who is looking --------------------------------------------------------

  const frustum = new Frustum();
  const projected = new Matrix4();
  const ball = new Sphere(new Vector3(), 1);
  const watcher: { -readonly [Key in keyof Watcher]: Watcher[Key] } = {
    x: 0,
    z: 0,
    forwardX: 0,
    forwardZ: -1,
    sees(x, y, z, radiusM) {
      ball.center.set(x, y, z);
      ball.radius = radiusM;
      return frustum.intersectsSphere(ball);
    },
  };
  let lastX = Infinity;
  let lastZ = Infinity;

  function watch(frame: WorldFrame): void {
    const at = taxi.aboard ?? frame.player;
    watcher.x = at.x;
    watcher.z = at.z;
    // A glance behind must not send the street ahead away: for as long as it lasts there is no
    // behind, and only the picture says what may not appear.
    watcher.forwardX = frame.lookBack ? 0 : frame.forwardX;
    watcher.forwardZ = frame.lookBack ? 0 : frame.forwardZ;
    const { camera } = frame;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      projected.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
  }

  // ---- manners ---------------------------------------------------------------

  const honkedAt = new WeakMap<Car, number>();
  let nowS = 0;
  let queueHonkS = -QUEUE_HONK_S;
  let hailInS = 6;
  let pulledOver: { readonly car: Car; leftS: number } | null = null;

  const awayFrom = (car: Car): number => Math.hypot(car.x - watcher.x, car.z - watcher.z);

  function honk(car: Car, everyS: number): boolean {
    if (nowS - (honkedAt.get(car) ?? -99) < everyS) return false;
    honkedAt.set(car, nowS);
    if (isIndoors()) return true;
    sounds.honk(car, awayFrom(car));
    return true;
  }

  /** Drivers taking the player's own horn personally. */
  const honked = createHonked(Math.random);

  function grumble(drive: Drive): void {
    for (const car of drive.cars) {
      if (car.loose !== null || car.pauseS > 0 || car === taxi.car) continue;
      const by = car.blockedBy;
      if (car.angerS > 0 || car.ram !== null) {
        // Behind something that somebody left there on purpose. More of it, and sooner.
        const patienceS = patienceOf(car.id);
        honk(car, honkEveryS(car.angerS, patienceS, car.ram !== null) + (car.id % 3) * 0.2);
      } else if (by === 'player' || by === 'ride' || by === 'person') {
        // A robotaxi waits twice as long before it can bring itself to beep.
        const afterS = car.kind === 'waymore' ? HONK_AFTER_S * 2 : HONK_AFTER_S;
        if (car.blockedS > afterS) honk(car, 5 + (car.id % 4));
      } else if (by === 'car' && car.blockedS > 9 && car.kind !== 'waymore') {
        // One horn at a time speaks for the queue. A whole block of them is just a noise.
        if (nowS - queueHonkS > QUEUE_HONK_S && honk(car, 13 + (car.id % 7))) {
          queueHonkS = nowS;
        }
      }
    }
  }

  /** One robotaxi at a time stops for somebody who looks like a fare. */
  function hail(frame: WorldFrame, drive: Drive, deltaS: number): void {
    hailInS -= deltaS;
    const { player } = frame;
    if (pulledOver !== null) {
      const { car } = pulledOver;
      const awayM = awayFrom(car);
      pulledOver.leftS -= deltaS;
      const isOver = pulledOver.leftS <= (awayM < 4.5 ? -16 : 0) || awayM > 34 || !isOnFoot(frame);
      if (car.loose !== null || (isOver && car !== taxi.car)) {
        if (car.passingM <= 0) car.sideTarget = 0;
        pulledOver = null;
        hailInS = 18 + Math.random() * 8;
        return;
      }
      const ahead =
        (player.x - car.x) * Math.sin(car.headingRad) +
        (player.z - car.z) * Math.cos(car.headingRad);
      if (ahead < 1 + (car.speedMps * car.speedMps) / 5 || car.pauseS > 0) {
        car.pauseS = Math.max(car.pauseS, 0.5);
        car.hazardsS = Math.max(car.hazardsS, 0.8);
      }
      return;
    }
    if (hailInS > 0 || taxi.busy || !isOnFoot(frame) || player.speedMps > 3.2) return;
    // The software has read the news.
    if (wantedStars() > 0) return;
    for (const car of drive.cars) {
      if (car.kind !== 'waymore' || car.path.kind !== 'lane' || car.loose !== null) continue;
      if (car.path.index > 0 || car.pauseS > 0 || car.passingM > 0) continue;
      const dx = player.x - car.x;
      const dz = player.z - car.z;
      const fx = Math.sin(car.headingRad);
      const fz = Math.cos(car.headingRad);
      const ahead = dx * fx + dz * fz;
      const right = dz * fx - dx * fz;
      if (ahead < 6 + (car.speedMps * car.speedMps) / 4 || ahead > 34) continue;
      if (right < -1 || right > 9 || car.path.lengthM - car.s < ahead + 5) continue;
      car.sideTarget = clamp(car.path.kerbM - car.spec.widthM / 2 - 0.3, 0, 0.7);
      pulledOver = { car, leftS: 15 };
      return;
    }
  }

  // ---- bumps -----------------------------------------------------------------

  const touch: Touch = { gapM: 0, nx: 0, nz: 0 };
  const mine = {
    x: 0,
    z: 0,
    headingRad: 0,
    halfWidthM: CAR_HALF_WIDTH_M,
    halfLengthM: CAR_HALF_LENGTH_M,
  };
  const theirs = { x: 0, z: 0, headingRad: 0, halfWidthM: 0, halfLengthM: 0 };
  /** The ride's speed before the game stopped it dead against somebody's door. */
  let beforeVx = 0;
  let beforeVz = 0;
  let bumpInS = 0;
  let hurtInS = 0;

  function bump(frame: WorldFrame, drive: Drive, deltaS: number): void {
    bumpInS = Math.max(0, bumpInS - deltaS);
    hurtInS = Math.max(0, hurtInS - deltaS);
    const { ride, player } = frame;
    const isWalking = isOnFoot(frame);
    let vx = 0;
    let vz = 0;
    if (ride !== null) {
      mine.x = ride.x;
      mine.z = ride.z;
      mine.headingRad = ride.headingRad;
      const isCar = ride.kind === 'car';
      const size = ride.loan ?? OWN_SIZE;
      mine.halfWidthM = isCar ? size.halfWidthM : BIKE_HALF_WIDTH_M;
      mine.halfLengthM = isCar ? size.halfLengthM : BIKE_HALF_LENGTH_M;
      vx = Math.sin(ride.headingRad) * ride.speedMps;
      vz = Math.cos(ride.headingRad) * ride.speedMps;
      if (Math.hypot(beforeVx, beforeVz) < Math.hypot(vx, vz)) {
        beforeVx = vx;
        beforeVz = vz;
      }
    }
    if (ride !== null || isWalking) {
      const at = ride ?? player;
      for (const car of drive.cars) {
        if (Math.hypot(car.x - at.x, car.z - at.z) > car.spec.lengthM / 2 + 3.5) continue;
        theirs.x = car.x;
        theirs.z = car.z;
        theirs.headingRad = car.headingRad;
        theirs.halfWidthM = car.spec.widthM / 2;
        theirs.halfLengthM = car.spec.lengthM / 2;
        if (ride === null) touchOnFoot(car, player.x, player.z, player.speedMps);
        else touchDriving(car, ride.kind === 'car');
      }
    }
    beforeVx = vx;
    beforeVz = vz;
  }

  function touchDriving(car: Car, isCar: boolean): void {
    gapBetween(mine, theirs, touch);
    if (touch.gapM > TOUCH_M) return;
    // They know, and they are not going to stop and stare at it.
    if (car.ram !== null && beforeVx * touch.nx + beforeVz * touch.nz < HIT_MPS) return;
    const mineMps = beforeVx * touch.nx + beforeVz * touch.nz;
    const closing =
      mineMps -
      car.speedMps * (Math.sin(car.headingRad) * touch.nx + Math.cos(car.headingRad) * touch.nz);
    if (closing < HIT_MPS) return;
    // Being run into from behind is still a story, but only the one who hit gets shoved about.
    const push = Math.max(mineMps, 0) * (isCar ? 0.62 : 0.12);
    if (push > 0.8) {
      const side =
        (mine.x - car.x) * Math.cos(car.headingRad) - (mine.z - car.z) * Math.sin(car.headingRad);
      const along =
        (mine.x - car.x) * Math.sin(car.headingRad) + (mine.z - car.z) * Math.cos(car.headingRad);
      const spin = clamp((-Math.sign(side) * along * push) / 9, -1.6, 1.6);
      drive(car, push, spin);
    } else {
      car.pauseS = Math.max(car.pauseS, 4);
      car.hazardsS = Math.max(car.hazardsS, 5);
    }
    if (bumpInS > 0) return;
    bumpInS = 0.9;
    // Nobody is inside a robotaxi to be hurt, and a bicycle is no match for a door.
    if (isCar && closing > CRASH_MPS && mineMps > CRASH_MPS * 0.8 && car.kind !== 'waymore') {
      reportCrime(car.spec.trackM === 0 ? 'runOver' : 'crash');
    }
    haptics.crash(Math.min(14, closing));
    mixer.play(closing > 9 ? 'impact3' : closing > 5 ? 'impact2' : 'impact1', {
      gain: clamp(closing / 14, 0.25, 0.8),
    });
  }

  function drive(car: Car, push: number, spin: number): void {
    streets?.drive.shove(car, touch.nx * push, touch.nz * push, spin);
  }

  function touchOnFoot(car: Car, x: number, z: number, walkingMps: number): void {
    gapToPoint(theirs, x, z, touch);
    if (touch.gapM > BODY_M + TOUCH_M || hurtInS > 0) return;
    const speed = car.loose === null ? car.speedMps : Math.hypot(car.loose.vx, car.loose.vz);
    // Towards the player, or alongside. The side only counts for somebody walking into it.
    const facing =
      car.loose === null
        ? Math.sin(car.headingRad) * touch.nx + Math.cos(car.headingRad) * touch.nz
        : 1;
    if (speed < KNOCK_MPS) return;
    const isHead = facing > 0.4;
    if (!isHead && (touch.gapM > BODY_M + BRUSH_M || walkingMps < 0.5)) return;
    hurtInS = 1.6;
    host.hurt(isHead ? Math.round(clamp(speed * 1.1, 4, 12)) : SIDE_HURT);
    mixer.play('impact1', { gain: isHead ? 0.5 : 0.25 });
    car.pauseS = Math.max(car.pauseS, 3);
    car.hazardsS = Math.max(car.hazardsS, 3);
    honk(car, 1);
  }

  // ---- the taxi --------------------------------------------------------------

  const taxi = createRide({
    host,
    streets: () => streets,
    onArrive: (fare) => {
      // The one that brought them is standing at the kerb when the picture comes back.
      arrival = fare.at ?? null;
      lastX = Infinity;
    },
  });
  let arrival: WorldPose | null = null;
  const spot = { x: 0, y: 0, z: 0 };

  function dropOff({ graph, drive: fleet }: Streets): void {
    if (arrival === null) return;
    const { headingRad } = arrival;
    const found = nearestLane(graph, arrival.x, arrival.z, 40);
    arrival = null;
    if (found === null) return;
    const { lane } = found;
    // Up the street from the player rather than behind their back.
    pointAlong(lane, found.s + 1, spot);
    const isOnward =
      (spot.x - found.x) * Math.sin(headingRad) + (spot.z - found.z) * Math.cos(headingRad) > 0;
    for (const away of [6, 9, 3, 13, -3, -8]) {
      const shift = isOnward ? away : -away;
      const s = clamp(found.s + shift, 4, Math.max(4, lane.lengthM - 3));
      pointAlong(lane, s, spot);
      if (!fleet.isFree(lane, s, 'waymore', obstacles) || !isOpenRoad(spot.x, spot.z)) continue;
      const car = fleet.add('waymore', lane, s, 3);
      car.speedMps = 0;
      car.pauseS = 9;
      car.hazardsS = 9;
      hailInS = 25;
      return;
    }
  }

  let near: Car | null = null;
  const reachable: Touch = { gapM: 0, nx: 0, nz: 0 };

  /** How far away somebody would call it: the one they are looking at counts as nearer. */
  function distanceTo(car: Car, player: WorldFrame['player']): number {
    theirs.x = car.x;
    theirs.z = car.z;
    theirs.headingRad = car.headingRad;
    theirs.halfWidthM = car.spec.widthM / 2;
    theirs.halfLengthM = car.spec.lengthM / 2;
    gapToPoint(theirs, player.x, player.z, reachable);
    const { headingRad } = player;
    const away = Math.sin(headingRad) * reachable.nx + Math.cos(headingRad) * reachable.nz;
    return reachable.gapM + away * LOOKING_M;
  }

  function findTaxi(frame: WorldFrame, fleet: Drive): void {
    near = null;
    if (taxi.busy || !isOnFoot(frame) || wantedStars() > 0) return;
    let best = REACH_M;
    for (const car of fleet.cars) {
      if (car.kind !== 'waymore' || car.loose !== null || car.speedMps > 0.6) continue;
      if (Math.hypot(car.x - frame.player.x, car.z - frame.player.z) > 6) continue;
      theirs.x = car.x;
      theirs.z = car.z;
      theirs.headingRad = car.headingRad;
      theirs.halfWidthM = car.spec.widthM / 2;
      theirs.halfLengthM = car.spec.lengthM / 2;
      gapToPoint(theirs, frame.player.x, frame.player.z, reachable);
      if (reachable.gapM >= best) continue;
      best = reachable.gapM;
      near = car;
    }
    if (near !== null && isOwnNearer(frame, best)) near = null;
  }

  // ---- taking them ---

  const taking = createTaking({
    mixer,
    lend: (ride) => host.lend?.(ride) ?? false,
    mayLend: () => host.mayLend === true && !isIndoors(),
    tug: () => {
      haptics.play('lockHit');
    },
    robbed: () => {
      reportCrime('carjacking');
    },
    took: () => host.playPlayerLine?.('steal'),
  });
  reportLeftCars(taking.cars);
  const kerb = createKerb(
    taking,
    isOpenRoad,
    (x, z) => host.wheelAt?.(x, z) ?? host.streetAt(x, z),
    Math.random,
    (x, z, withinM) => (world === null ? [] : spacesNear(world === 'mission', x, z, withinM)),
  );

  // ---- solid -----------------------------------------------------------------

  /** One each for life: several lists of what is solid may be holding it at once. */
  const solids = new WeakMap<Car, MovingBlocker>();
  const lightOf = (post: Post): Light => lightAt(post.junction, post.phase, nowS);
  let latest: WorldFrame | null = null;
  const keep = (car: Car): boolean => car === taxi.car || car === pulledOver?.car;

  return {
    id: 'traffic',

    get busy() {
      return taxi.busy;
    },
    get inSeat() {
      return taxi.aboard !== null;
    },

    update(frame): void {
      latest = frame;
      const now = prepare(frame);
      if (now === null) {
        taxi.update(frame);
        return;
      }
      if (view === null) {
        const shapes = createTrafficShapes();
        reportVehicleShapes(shapes);
        const paint = host.materials.get('car-body');
        const glass = host.materials.get('car-glass');
        view = createFleetView(host.budget, paint, glass, shapes, CAPACITY, MOST_POSTS);
        highwayView = createHighwayView(host.budget, paint, shapes);
      }
      const { drive: fleet, spawner, highway, posts } = now;
      const deltaS = frame.held ? 0 : Math.min(frame.deltaS, 0.1);
      nowS += deltaS;
      watch(frame);
      peopleInS -= deltaS;
      const isJump = Math.hypot(watcher.x - lastX, watcher.z - lastZ) > JUMP_M;
      if (peopleInS <= 0 || isJump) {
        peopleInS = PEOPLE_EVERY_S;
        findPeople(watcher.x, watcher.z);
      }
      gather(frame);
      if (isJump) {
        if (!taxi.busy || lastX === Infinity) {
          highway?.recall();
          for (let i = fleet.cars.length - 1; i >= 0; i -= 1) {
            const car = fleet.cars[i];
            if (car !== undefined && !keep(car) && awayFrom(car) > 160) fleet.remove(car);
          }
          dropOff(now);
          spawner.fill(watcher, CARS, obstacles);
        }
      }
      lastX = watcher.x;
      lastZ = watcher.z;

      if (deltaS > 0) {
        // A slow frame is two short ones, so nobody brakes a car's length late.
        const steps = deltaS > 0.035 ? Math.ceil(deltaS / 0.034) : 1;
        for (let i = 0; i < steps; i += 1) fleet.step(deltaS / steps, nowS, obstacles);
        for (const car of fleet.cars) {
          if (car.loose !== null && fleet.ground === null) car.y = host.streetAt(car.x, car.z);
        }
        const count = CARS + (highway?.realCount ?? 0);
        spawner.step(
          watcher,
          count,
          obstacles,
          (car) => keep(car) || highway?.isOurs(car) === true,
        );
        bump(frame, fleet, deltaS);
        hail(frame, fleet, deltaS);
        grumble(fleet);
        honked.update(deltaS, (car) => void honk(car, 0.5));
      }
      const minutes = minutesOfDay(host.skyMs?.() ?? 0);
      highway?.step(deltaS, watcher, minutes, obstacles, policeCars(), keep);
      if (deltaS > 0) {
        taking.update(frame, fleet, isOnFoot(frame) && !taxi.busy, deltaS, watcher.sees);
        if (host.mayLend === true) kerb.step(deltaS, watcher, now.graph, fleet, obstacles);
      }
      findTaxi(frame, fleet);
      // Between a robotaxi and somebody else's door, the button means the nearer of the two.
      const other = taking.near;
      if (
        near !== null &&
        (taking.isBusy ||
          (other !== null && distanceTo(other, frame.player) < distanceTo(near, frame.player)))
      ) {
        near = null;
      }
      taxi.update(frame);

      if (posts.update(frame.deltaS, watcher.x, watcher.z)) view.setPosts(posts.list);
      view.setLights(lightOf);
      const night = CITY_UNIFORMS.night.value;
      highwayView?.update(highway, frame.camera.position, watcher.sees, night);
      view.update(
        [...taking.cars, ...friends(frame).drawn, ...policeCars(), ...marketFleet().cars],
        fleet.cars,
        taxi.aboard,
        frame.camera.position,
        nowS,
      );
      sounds.update(isIndoors() ? NO_CARS : fleet.cars, watcher.x, watcher.z, taxi.aboard);
      road.update(
        deltaS,
        isIndoors() ? null : highway,
        watcher.x,
        watcher.z,
        frame.player.headingRad,
      );
    },

    prompt: () => (near === null ? taking.prompt : 'to ride'),

    interact(): boolean {
      if (near === null) return taking.interact();
      if (latest === null) return false;
      taxi.offer(near, latest);
      near = null;
      return true;
    },

    punch(x, z, headingRad): boolean {
      if (streets === null || isIndoors()) return false;
      for (const car of [...streets.drive.cars, ...policeCars()]) {
        if (Math.hypot(car.x - x, car.z - z) > car.spec.lengthM / 2 + 2) continue;
        theirs.x = car.x;
        theirs.z = car.z;
        theirs.headingRad = car.headingRad;
        theirs.halfWidthM = car.spec.widthM / 2;
        theirs.halfLengthM = car.spec.lengthM / 2;
        gapToPoint(theirs, x, z, reachable);
        if (reachable.gapM > 1.1) continue;
        // The fist goes where they are looking, so not at the car behind them.
        const facing = Math.sin(headingRad) * reachable.nx + Math.cos(headingRad) * reachable.nz;
        if (facing > -0.35) continue;
        car.rollRad += 0.05;
        if (car.kind === 'police') {
          reportCrime('officer');
          return true;
        }
        car.pauseS = Math.max(car.pauseS, 2.5);
        car.hazardsS = Math.max(car.hazardsS, 4);
        honk(car, 2);
        return true;
      }
      return false;
    },

    hear(noise): void {
      if (streets === null || isIndoors()) return;
      honked.hear(noise, streets.drive.cars, keep);
    },

    vacate(): void {
      // Or the car would go on pulling them back into its seat.
      taxi.drop();
    },

    collectBlockers(x, z, radiusM, out): void {
      if (streets === null) return;
      for (const post of streets.posts.blockers) {
        if (Math.hypot(post.minX - x, post.minZ - z) < radiusM) out.push(post);
      }
    },

    collectMovers(x, z, radiusM, out): void {
      if (streets === null || isAsking || isIndoors()) return;
      const lists = [
        streets.drive.cars,
        taking.cars,
        friends(latest).solid,
        policeCars(),
        marketFleet().cars,
      ];
      for (const list of lists) {
        for (const car of list) {
          // Whatever the player is in cannot also be in their way.
          if (car === taxi.aboard || car === taking.driven || car === marketFleet().driven)
            continue;
          if (Math.hypot(car.x - x, car.z - z) > radiusM + car.spec.lengthM / 2) continue;
          let solid = solids.get(car);
          if (solid === undefined) {
            solid = createMovingBlocker();
            solids.set(car, solid);
          }
          placeBlocker(solid, car);
          out.push(solid);
        }
      }
    },

    dispose(): void {
      isDisposed = true;
      reportCars([]);
      reportLeftCars([]);
      reportPoliceStreets(null);
      taking.clear();
      taxi.dispose();
      sounds.dispose();
      road.silence();
      view?.dispose();
      highwayView?.dispose();
    },
  };
}
