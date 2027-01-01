/**
 * Where to stand, and where to drive, in a city that is only a grid of heights.
 *
 * The San Francisco model has no roads and no footprints: a street and a warehouse roof are both
 * "flat". What tells them apart is what is around them. A street goes on for a long way at a
 * slope a car can take, and nothing near it is far below; a roof ends in a drop.
 */
import type { GroundSurface } from '../gameplay/trash-site.js';
import type { SfHeightfield, SfWalkPoint } from './sf-heightfield.js';

export interface SfArrival {
  readonly x: number;
  readonly z: number;
  /** Along the longest open run, so the first thing in view is a street going somewhere. */
  readonly headingRad: number;
}

/**
 * Where free roam begins: the top of a street in the north of the city with houses down both
 * sides, falling away for a kilometre and climbing the next hill. The search still runs from here,
 * so that the exact spot is one with room for the camera and the car.
 */
export const SF_START = Object.freeze({ x: 606, z: -2222 });

/** How far from the wanted point to look, and how finely. Four metres is half a street. */
const SEARCH_M = 220;
const SEARCH_STEP_M = 4;
/** Room for a person with a car beside them. */
const CLEAR_M = 3.5;
const CLEAR_RISE_M = 0.9;
/** What the camera needs clear behind the player: its arm is about six metres. */
const CAMERA_ROOM_M = 8;
const CAMERA_HALF_WIDTH_M = 1.2;
const HEADINGS = 16;
const RUN_STEP_M = 2;
/** Beyond this a longer view is not a better place to start. */
const RUN_MAX_M = 140;
const RUN_MIN_M = 40;
/** A 38% grade, steeper than any street in the city, and far less than any wall. */
const RUN_RISE_M = 0.76;
/** The drop that says "edge of a roof". A steep street falls about this much in the distance. */
const ROOF_PROBE_M = 24;
const ROOF_DROP_M = 5.5;
/** A nearer spot wins unless the farther one sees this much more street per metre away. */
const DISTANCE_COST = 0.35;

function isClear(field: SfHeightfield, x: number, z: number, y: number): boolean {
  for (let index = 0; index < 8; index += 1) {
    const angle = (index * Math.PI) / 4;
    const there = field.heightAt(x + Math.sin(angle) * CLEAR_M, z + Math.cos(angle) * CLEAR_M);
    if (Math.abs(there - y) > CLEAR_RISE_M) {
      return false;
    }
  }
  return true;
}

function isRoof(field: SfHeightfield, x: number, z: number, y: number): boolean {
  for (let index = 0; index < HEADINGS; index += 1) {
    const angle = (index * Math.PI * 2) / HEADINGS;
    for (let away = ROOF_PROBE_M / 3; away <= ROOF_PROBE_M; away += ROOF_PROBE_M / 3) {
      if (
        field.heightAt(x + Math.sin(angle) * away, z + Math.cos(angle) * away) <
        y - ROOF_DROP_M
      ) {
        return true;
      }
    }
  }
  return false;
}

/** Whether the follow camera would hang in the open behind somebody facing this way. */
function hasCameraRoom(
  field: SfHeightfield,
  x: number,
  z: number,
  y: number,
  headingRad: number,
): boolean {
  const sin = Math.sin(headingRad);
  const cos = Math.cos(headingRad);
  for (const side of [-CAMERA_HALF_WIDTH_M, CAMERA_HALF_WIDTH_M]) {
    let before = y;
    for (let back = RUN_STEP_M; back <= CAMERA_ROOM_M; back += RUN_STEP_M) {
      const here = field.heightAt(x - sin * back + cos * side, z - cos * back - sin * side);
      if (here - before > RUN_RISE_M) {
        return false;
      }
      before = here;
    }
  }
  return true;
}

/** What a metre of road underfoot is worth next to a metre of merely open ground. */
const ROAD_BONUS = 1;
/** Seven and a half degrees: the difference between looking down a road and looking across it. */
const ROAD_HEADINGS = 48;

function openRunM(field: SfHeightfield, x: number, z: number, y: number, heading: number): number {
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  let before = y;
  for (let away = RUN_STEP_M; away <= RUN_MAX_M; away += RUN_STEP_M) {
    const px = x + sin * away;
    const pz = z + cos * away;
    if (px < field.minX || pz < field.minZ) {
      return away - RUN_STEP_M;
    }
    const here = field.heightAt(px, pz);
    if (Math.abs(here - before) > RUN_RISE_M) {
      return away - RUN_STEP_M;
    }
    before = here;
  }
  return RUN_MAX_M;
}

export type SfRoadTest = (x: number, z: number) => boolean;

const spots = new Map<number, Int32Array>();

/**
 * Every place within {@link SEARCH_M} as `dx, dz, n`, the nearest first, with `n` its turn in rows. Where no road is
 * near, as in the middle of a park, going outward ends the search after a few metres and not after all of them.
 */
function spotsAround(step: number): Int32Array {
  const known = spots.get(step);
  if (known !== undefined) return known;
  const wide = Math.floor((2 * SEARCH_M) / step) + 1;
  const keys: number[] = [];
  for (let n = 0; n < wide * wide; n += 1) {
    const dx = -SEARCH_M + Math.floor(n / wide) * step;
    const dz = -SEARCH_M + (n % wide) * step;
    const away2 = dx * dx + dz * dz;
    if (away2 <= SEARCH_M * SEARCH_M) keys.push(away2 * wide * wide + n);
  }
  const all = new Int32Array(keys.length * 3);
  Float64Array.from(keys)
    .sort()
    .forEach((key, at) => {
      const n = key % (wide * wide);
      all.set([-SEARCH_M + Math.floor(n / wide) * step, -SEARCH_M + (n % wide) * step, n], at * 3);
    });
  spots.set(step, all);
  return all;
}

/**
 * The best street near a point, or `null` when there is none within {@link SEARCH_M}.
 *
 * @param isRoad Keeps the search on the roads, and prefers a view along one. A road is
 *   as wide as the houses allow, and the longest view along it is from near its middle.
 */
export function findSfArrival(
  field: SfHeightfield,
  nearX: number,
  nearZ: number,
  isRoad?: SfRoadTest,
): SfArrival | null {
  // Finer when looking for the middle of a road. Nearly every point is then rejected
  // by one array read, so the finer search is the cheaper one.
  const step = isRoad === undefined ? SEARCH_STEP_M : SEARCH_STEP_M / 2;
  const longest = RUN_MAX_M * (isRoad === undefined ? 1 : 1 + ROAD_BONUS);
  let best: SfArrival | null = null;
  let bestScore = -Infinity;
  let bestAt = Infinity;
  const around = spotsAround(step);
  for (let next = 0; next < around.length; next += 3) {
    const [dx = 0, dz = 0, at = 0] = [around[next], around[next + 1], around[next + 2]];
    const away = Math.hypot(dx, dz);
    // Nothing this far out can beat what is already in hand, and all the rest is farther still.
    if (longest - away * DISTANCE_COST < bestScore) break;
    const x = nearX + dx;
    const z = nearZ + dz;
    const y = field.heightAt(x, z);
    if (isRoad !== undefined && !isRoad(x, z)) {
      continue;
    }
    if (!isClear(field, x, z, y) || isRoof(field, x, z, y)) {
      continue;
    }
    const headings = isRoad === undefined ? HEADINGS : ROAD_HEADINGS;
    for (let index = 0; index < headings; index += 1) {
      const headingRad = (index * Math.PI * 2) / headings;
      const run = openRunM(field, x, z, y, headingRad);
      if (run < RUN_MIN_M) {
        continue;
      }
      let onRoadM = 0;
      for (let along = RUN_STEP_M; isRoad !== undefined && along <= run; along += RUN_STEP_M) {
        onRoadM += isRoad(x + Math.sin(headingRad) * along, z + Math.cos(headingRad) * along)
          ? RUN_STEP_M
          : 0;
      }
      const score = run + onRoadM * ROAD_BONUS - away * DISTANCE_COST;
      // Of two just as good the one whose turn came first, so that a place always leads to the same street.
      const isBetter = score > bestScore || (score === bestScore && at < bestAt);
      if (isBetter && hasCameraRoom(field, x, z, y, headingRad)) {
        bestScore = score;
        bestAt = at;
        best = { x, z, headingRad };
      }
    }
  }
  return best;
}

/** Where the player stands on a pavement, and the car on the road in front of them. */
export interface SfKerbside {
  readonly player: SfArrival;
  readonly car: SfArrival;
}

/** Half the widest avenue: farther out than this the pavement belongs to another street. */
const KERB_REACH_M = 16;
const KERB_STEP_M = 0.5;
/** From the edge of the road to the middle of whoever stands beside it, or of the car parked. */
const PLAYER_IN_M = 1.4;
const CAR_IN_M = 1.5;
const CAR_AHEAD_M = 2.5;
/** Shoulders, and what a pavement may slope across them. */
const PLAYER_ROOM_M = 1;
const CAR_HALF_LENGTH_M = 2.6;

function hasShoulderRoom(field: SfHeightfield, x: number, z: number, y: number): boolean {
  return [-1, 1].every(
    (way) =>
      Math.abs(field.heightAt(x + way * PLAYER_ROOM_M, z) - y) <= CLEAR_RISE_M &&
      Math.abs(field.heightAt(x, z + way * PLAYER_ROOM_M) - y) <= CLEAR_RISE_M,
  );
}

/**
 * Moves an arrival out of the traffic: onto the pavement, with the car parked at the kerb.
 *
 * The right-hand side first, because a car left there faces the way the traffic goes. `null`
 * when neither side has a pavement with room for the player and for the camera behind them.
 */
export function findSfKerbside(
  field: SfHeightfield,
  arrival: SfArrival,
  isRoad: SfRoadTest,
): SfKerbside | null {
  const { headingRad } = arrival;
  const sin = Math.sin(headingRad);
  const cos = Math.cos(headingRad);
  for (const side of [1, -1]) {
    // `across` metres towards this side of the road, `ahead` metres along it.
    const at = (across: number, ahead: number): SfWalkPoint => ({
      x: arrival.x - cos * side * across + sin * ahead,
      z: arrival.z + sin * side * across + cos * ahead,
    });
    const onRoad = (across: number, ahead: number): boolean => {
      const { x, z } = at(across, ahead);
      return isRoad(x, z);
    };
    // A few metres back and forth, past a tree or a doorstep.
    for (const along of [0, 4, -4, 8, -8]) {
      let edge = 0;
      while (edge <= KERB_REACH_M && onRoad(edge, along)) edge += KERB_STEP_M;
      if (edge > KERB_REACH_M || edge === 0) continue;
      const { x, z } = at(edge + PLAYER_IN_M, along);
      const y = field.heightAt(x, z);
      const kerb = at(edge - CAR_IN_M, along);
      if (
        isRoad(x, z) ||
        Math.abs(field.heightAt(kerb.x, kerb.z) - y) > CLEAR_RISE_M ||
        !hasShoulderRoom(field, x, z, y) ||
        !hasCameraRoom(field, x, z, y, headingRad) ||
        openRunM(field, x, z, y, headingRad) < CAMERA_ROOM_M
      ) {
        continue;
      }
      const ahead = along + CAR_AHEAD_M;
      if (
        ![-CAR_HALF_LENGTH_M, 0, CAR_HALF_LENGTH_M].every((m) => onRoad(edge - CAR_IN_M, ahead + m))
      ) {
        continue;
      }
      return {
        player: { x, z, headingRad },
        car: {
          ...at(edge - CAR_IN_M, ahead),
          headingRad: side === 1 ? headingRad : headingRad + Math.PI,
        },
      };
    }
  }
  return null;
}

/** How far from the road the ground still counts as its pavement. */
const KERB_RAYS = 48;

/**
 * Where to leave a car for somebody who is standing at (x, z): in the road at the nearest kerb,
 * along it, and pointing as near as that allows to where they look. Null when there is no road
 * close by, or only one on another level.
 */
export function findSfKerbPark(
  field: SfHeightfield,
  from: SfArrival,
  isRoad: SfRoadTest,
): SfArrival | null {
  const startsOnRoad = isRoad(from.x, from.z);
  const reached: { readonly m: number; readonly ray: number }[] = [];
  const reach: number[] = new Array<number>(KERB_RAYS).fill(Infinity);
  for (let ray = 0; ray < KERB_RAYS; ray++) {
    const angle = (ray / KERB_RAYS) * Math.PI * 2;
    let before = field.heightAt(from.x, from.z);
    for (let m = KERB_STEP_M; m <= KERB_REACH_M; m += KERB_STEP_M) {
      const x = from.x + Math.sin(angle) * m;
      const z = from.z + Math.cos(angle) * m;
      const y = field.heightAt(x, z);
      if (Math.abs(y - before) > CLEAR_RISE_M) break;
      before = y;
      if (isRoad(x, z) !== startsOnRoad) {
        reached.push({ m, ray });
        reach[ray] = m;
        break;
      }
    }
  }
  reached.sort((a, b) => a.m - b.m);
  for (const { m, ray } of reached) {
    // The nearest way to a kerb is square to it, so the car goes across that way. The grid is
    // coarse enough for a whole fan of rays to tie, and the middle of the fan is the square one.
    let first = ray;
    let last = ray;
    while (last - first < KERB_RAYS / 2 && reach.at((first - 1) % KERB_RAYS) === m) first--;
    while (last - first < KERB_RAYS / 2 && reach.at((last + 1) % KERB_RAYS) === m) last++;
    const angle = ((first + last) / 2 / KERB_RAYS) * Math.PI * 2;
    const inM = startsOnRoad ? m - CAR_IN_M : m + CAR_IN_M;
    const x = from.x + Math.sin(angle) * inM;
    const z = from.z + Math.cos(angle) * inM;
    const along = angle + Math.PI / 2;
    const headingRad = Math.cos(along - from.headingRad) >= 0 ? along : along - Math.PI;
    const y = field.heightAt(x, z);
    const fits = [-CAR_HALF_LENGTH_M, 0, CAR_HALF_LENGTH_M].every((ahead) => {
      const atX = x + Math.sin(headingRad) * ahead;
      const atZ = z + Math.cos(headingRad) * ahead;
      return isRoad(atX, atZ) && Math.abs(field.heightAt(atX, atZ) - y) < CAR_STEP_M;
    });
    if (fits) return { x, z, headingRad };
  }
  return null;
}

/**
 * Leaves somebody who comes back where they stood, with the car at the nearest kerb. Null when
 * that is in the road, on a roof, against a wall or away from every street: look for a street then.
 */
export function keepSfSpot(
  field: SfHeightfield,
  player: SfArrival,
  isRoad: SfRoadTest,
): SfKerbside | null {
  const { x, z } = player;
  if (isRoad(x, z) || !hasShoulderRoom(field, x, z, field.heightAt(x, z))) return null;
  const car = findSfKerbPark(field, player, isRoad);
  return car === null ? null : { player, car };
}

const PAVEMENT_REACH_M = 4;

/**
 * What the ground is, for whoever wants to put something on a pavement.
 *
 * A pavement is what lies beside a road and level with it. A roof next to a road is storeys
 * above it, and everything farther off is somebody's garden.
 */
export function sfSurfaceAt(
  field: SfHeightfield,
  isRoad: SfRoadTest,
  x: number,
  z: number,
): GroundSurface {
  if (isRoad(x, z)) {
    return 'road';
  }
  const y = field.heightAt(x, z);
  for (let turn = 0; turn < 8; turn += 1) {
    const angle = (turn * Math.PI) / 4;
    const roadX = x + Math.sin(angle) * PAVEMENT_REACH_M;
    const roadZ = z + Math.cos(angle) * PAVEMENT_REACH_M;
    if (isRoad(roadX, roadZ) && Math.abs(field.heightAt(roadX, roadZ) - y) < CLEAR_RISE_M) {
      return 'pavement';
    }
  }
  return 'yard';
}

/** What {@link resolveSfDrive} may change about a car. The shape collision already uses. */
export interface SfCarPose extends SfWalkPoint {
  readonly headingRad: number;
  readonly speedMps: number;
}

/**
 * How much higher the nose may be than the wheels. A steep street rises about 0.8 m over the
 * length probed; the lowest garden wall worth stopping at is over a metre.
 */
const CAR_STEP_M = 1.3;

function carBlocked(
  field: SfHeightfield,
  x: number,
  z: number,
  groundY: number,
  headingRad: number,
  halfLengthM: number,
): boolean {
  const sin = Math.sin(headingRad) * halfLengthM;
  const cos = Math.cos(headingRad) * halfLengthM;
  const ceiling = groundY + CAR_STEP_M;
  return (
    field.isSea?.(x + sin, z + cos) === true ||
    field.isSea?.(x - sin, z - cos) === true ||
    field.heightAt(x, z) > ceiling ||
    field.heightAt(x + sin, z + cos) > ceiling ||
    field.heightAt(x - sin, z - cos) > ceiling
  );
}

const EASE_M: readonly number[] = [0.1, 0.25, 0.5, 0.9];
const EASE_WAYS = 8;

/**
 * For a car that turned until an end of it was in a wall, without its middle getting there.
 *
 * Letting it carry on is how cars used to drive through houses: one touch of the nose, and
 * nothing was solid any more. It may drive away from the end that is caught; otherwise it is moved
 * over by as little as frees it, and never with its middle into the wall.
 */
function easeCarOut<Pose extends SfCarPose>(
  field: SfHeightfield,
  from: SfWalkPoint,
  pose: Pose,
  groundY: number,
  halfLengthM: number,
): Pose {
  const { headingRad } = pose;
  const sin = Math.sin(headingRad);
  const cos = Math.cos(headingRad);
  const isCaught = (alongM: number): boolean => {
    const x = from.x + sin * alongM;
    const z = from.z + cos * alongM;
    return field.isSea?.(x, z) === true || field.heightAt(x, z) > groundY + CAR_STEP_M;
  };
  const isMiddleFree =
    field.isSea?.(pose.x, pose.z) !== true &&
    field.heightAt(pose.x, pose.z) <= groundY + CAR_STEP_M;
  const isForward = (pose.x - from.x) * sin + (pose.z - from.z) * cos >= 0;
  if (isMiddleFree && !isCaught(isForward ? halfLengthM : -halfLengthM)) return pose;

  for (const base of [pose, from]) {
    for (const m of EASE_M) {
      for (let way = 0; way < EASE_WAYS; way++) {
        const angle = headingRad + Math.PI / 2 + (way / EASE_WAYS) * Math.PI * 2;
        const x = base.x + Math.sin(angle) * m;
        const z = base.z + Math.cos(angle) * m;
        if (!carBlocked(field, x, z, groundY, headingRad, halfLengthM)) return { ...pose, x, z };
      }
    }
  }
  const isWedged = isCaught(halfLengthM) && isCaught(-halfLengthM);
  return isWedged && isMiddleFree ? pose : { ...pose, x: from.x, z: from.z, speedMps: 0 };
}

/**
 * Keeps a car out of the buildings. It slides along what it hits and loses the speed that was
 * going into it, so a glancing touch is a scrape and a square one is a stop.
 */
export function resolveSfDrive<Pose extends SfCarPose>(
  field: SfHeightfield,
  from: SfWalkPoint,
  pose: Pose,
  halfLengthM: number,
): Pose {
  const { headingRad } = pose;
  const groundY = field.heightAt(from.x, from.z);
  if (
    !carBlocked(field, pose.x, pose.z, groundY, headingRad, halfLengthM) ||
    // Out in the water already, however that came about. Refusing would be a car stuck for good.
    field.isSea?.(from.x, from.z) === true
  ) {
    return pose;
  }
  if (carBlocked(field, from.x, from.z, groundY, headingRad, halfLengthM)) {
    return easeCarOut(field, from, pose, groundY, halfLengthM);
  }
  const wanted = Math.hypot(pose.x - from.x, pose.z - from.z);
  let x = from.x;
  let z = from.z;
  if (!carBlocked(field, pose.x, from.z, groundY, headingRad, halfLengthM)) {
    x = pose.x;
  } else if (!carBlocked(field, from.x, pose.z, groundY, headingRad, halfLengthM)) {
    z = pose.z;
  }
  const kept = wanted === 0 ? 1 : Math.hypot(x - from.x, z - from.z) / wanted;
  return { ...pose, x, z, speedMps: pose.speedMps * kept };
}
