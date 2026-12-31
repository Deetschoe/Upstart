/**
 * Where to put somebody down who pointed at a map: the nearest place they could have walked to.
 *
 * A point on a map is as likely to be a roof, a light well or the Bay as it is a pavement, and the
 * ground is only a grid with the highest thing in each square. So a place is judged by what can be
 * reached from it on foot. Out of a courtyard or off a roof there is no way to a street, however
 * flat it is; from a lawn in a park there is.
 */

import { pushOut, type Blocker } from './blockers.js';
import { findSfKerbPark, sfSurfaceAt, type SfArrival, type SfRoadTest } from './sf-arrival.js';
import { SF_STEP_M, type SfHeightfield } from './sf-heightfield.js';
import { isSfPond } from './sf-ponds.js';

/** What the ground is, for somebody about to be put down on it. */
export type LandSurface = 'pavement' | 'road' | 'yard' | 'freeway' | 'sea';

export interface LandingGround {
  /** What is stood on, engine metres. */
  heightAt(x: number, z: number): number;
  isSea(x: number, z: number): boolean;
  /** Never asked of the sea. */
  surfaceAt(x: number, z: number): LandSurface;
  /** Whether a wall, a car or anything else that the heights do not know of is there. */
  isBlocked(x: number, z: number): boolean;
}

export interface Landing {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
}

/**
 * The model stands in a frame: a wall round its outer edge, metres high, that belongs to no place
 * and that nobody sees from inside. The heights have it as land like any other.
 */
const FRAME_M = 16;

/** What the ground of the model is, for a map and for somebody who points at one. */
export function sfLandAt(
  field: SfHeightfield,
  isRoad: SfRoadTest,
  x: number,
  z: number,
): LandSurface {
  const east = field.minX + field.cols * field.cellM;
  const south = field.minZ + field.rows * field.cellM;
  const inside = Math.min(x - field.minX, east - x, z - field.minZ, south - z);
  if (inside < FRAME_M || field.isSea?.(x, z) === true || isSfPond(x, z)) return 'sea';
  const surface = sfSurfaceAt(field, isRoad, x, z);
  return surface === 'road' || surface === 'pavement' ? surface : 'yard';
}

/** Between the player and the camera at his back, a car is all there is to see. */
const VIEW_BACK_M = 7;
const VIEW_ASIDE_M = 3.4;
/** Nor does he want its door in his face, or it before what he came to see. */
const AHEAD_M = 9;
const AHEAD_ASIDE_M = 2.4;
const ALONG_M = 5.5;

/** The kerb for the car of somebody who has just landed: near him, and out of his picture. */
export function findKerbBeside(
  field: SfHeightfield,
  spot: SfArrival,
  isRoad: SfRoadTest,
): SfArrival | null {
  const sin = Math.sin(spot.headingRad);
  const cos = Math.cos(spot.headingRad);
  let nearest: SfArrival | null = null;
  for (const asideM of [0, ALONG_M, -ALONG_M, 2 * ALONG_M, -2 * ALONG_M]) {
    const from = { ...spot, x: spot.x + cos * asideM, z: spot.z - sin * asideM };
    const kerb = findSfKerbPark(field, from, isRoad);
    if (kerb === null) continue;
    const x = kerb.x - spot.x;
    const z = kerb.z - spot.z;
    const aheadM = x * sin + z * cos;
    const offM = Math.abs(x * cos - z * sin);
    const isInView =
      aheadM < 0 ? aheadM > -VIEW_BACK_M && offM < VIEW_ASIDE_M : aheadM < AHEAD_M && offM < AHEAD_ASIDE_M; // prettier-ignore
    if (!isInView) return kerb;
    nearest ??= kerb;
  }
  return nearest;
}

interface Spot {
  readonly x: number;
  readonly z: number;
}

/** How far from the point to look: farther than any building, or any freeway, is wide. */
export const LANDING_REACH_M = 240;
const FINE_M = 2;
const FINE_REACH_M = 60;
const COARSE_M = 4;
/** What it costs to land there, in metres somebody would rather have been put down farther off. */
const COST_M: Readonly<Record<Exclude<LandSurface, 'sea' | 'freeway'>, number>> = Object.freeze({
  pavement: 0,
  yard: 12,
  road: 14,
});
/** Open country, from which no street is near, is still better than half a kilometre away. */
const COUNTRY_COST_M = 40;

/** A body, and the step that is left beside it. */
const BODY_RINGS_M: readonly number[] = Object.freeze([0.7, 1.5]);
/** Something solid is as good as a wall, whatever the ground under it says. */
const WALL_M = 10;

/** How far a street may be, on foot, and how much open ground makes up for having none. */
const WALK_CELL_M = 2;
const WALK_REACH_M = 100;
const OPEN_M = 60;
/** A drop from one square to the next that no slope makes: the edge of a roof, or of a bridge. */
const EDGE_M = 3.2;
const EDGE_REACH_M = 18;

const VIEW_WAYS = 32;
const VIEW_STEP_M = 2;
const VIEW_MAX_M = 90;
const VIEW_RISE_M = 0.8;
/** What the camera wants clear behind somebody. Its arm is about six metres. */
const CAMERA_M = 7;
const CAMERA_WORTH_M = 200;
/** A wall nearer than this is all there is to see, however well the camera hangs. */
const FACED_WALL_M = 12;

/** The way ashore, for somebody who pointed at the middle of the Bay. */
const SHORE_WAYS = 96;
const SHORE_STEP_M = 6;
const SHORE_MAX_M = 9000;

/** Coarse enough to be quick to fill, fine enough that a square holds a handful of walls. */
const WALLS_CELL_M = 16;
/** Half a body. */
const BODY_M = 0.4;

/** `isBlocked` for a list of walls too long to go through at every step. */
export function blockedBy(walls: readonly Blocker[]): LandingGround['isBlocked'] {
  const cells = new Map<string, Blocker[]>();
  const cellOf = (value: number): number => Math.floor(value / WALLS_CELL_M);
  for (const wall of walls) {
    for (let col = cellOf(wall.minX - BODY_M); col <= cellOf(wall.maxX + BODY_M); col++) {
      for (let row = cellOf(wall.minZ - BODY_M); row <= cellOf(wall.maxZ + BODY_M); row++) {
        const key = `${col} ${row}`;
        const cell = cells.get(key);
        if (cell === undefined) cells.set(key, [wall]);
        else cell.push(wall);
      }
    }
  }
  return (x, z) =>
    cells.size > 0 &&
    (cells.get(`${cellOf(x)} ${cellOf(z)}`)?.some((wall) => pushOut(x, z, BODY_M, wall) !== null) ??
      false);
}

type Way = 'street' | 'open' | 'shut';

/** The questions a landing asks of the ground, with the answers to the slow one kept. */
class Survey {
  readonly #ways = new Map<number, Way>();

  constructor(readonly ground: LandingGround) {}

  /** The ground, with whatever stands on it. */
  topAt(x: number, z: number): number {
    return this.ground.heightAt(x, z) + (this.ground.isBlocked(x, z) ? WALL_M : 0);
  }

  hasRoom(x: number, z: number): boolean {
    if (this.ground.isSea(x, z) || this.ground.isBlocked(x, z)) return false;
    const y = this.ground.heightAt(x, z);
    return BODY_RINGS_M.every((ring) => {
      for (let turn = 0; turn < 8; turn++) {
        const angle = (turn * Math.PI) / 4;
        const atX = x + Math.sin(angle) * ring;
        const atZ = z + Math.cos(angle) * ring;
        if (this.ground.isSea(atX, atZ)) return false;
        if (Math.abs(this.topAt(atX, atZ) - y) > SF_STEP_M) return false;
      }
      return true;
    });
  }

  /** On something that stands over its surroundings with nothing at its edge. */
  isOnEdge(x: number, z: number): boolean {
    for (let turn = 0; turn < 16; turn++) {
      const sin = Math.sin((turn * Math.PI) / 8);
      const cos = Math.cos((turn * Math.PI) / 8);
      let before = this.ground.heightAt(x, z);
      for (let away = WALK_CELL_M; away <= EDGE_REACH_M; away += WALK_CELL_M) {
        const here = this.ground.heightAt(x + sin * away, z + cos * away);
        // Up again is a wall, and what is behind a wall is not an edge to fall off.
        if (here - before > SF_STEP_M) break;
        if (before - here > EDGE_M && !this.ground.isSea(x + sin * away, z + cos * away)) {
          return true;
        }
        before = here;
      }
    }
    return false;
  }

  /** Where somebody could get to from here on their own feet. */
  wayFrom(x: number, z: number): Way {
    const startCol = Math.round(x / WALK_CELL_M);
    const startRow = Math.round(z / WALK_CELL_M);
    const keyOf = (col: number, row: number): number => (col + 50_000) * 200_000 + row + 50_000;
    const known = this.#ways.get(keyOf(startCol, startRow));
    if (known !== undefined) return known;

    const { ground } = this;
    const seen = new Set<number>([keyOf(startCol, startRow)]);
    const cols = [startCol];
    const rows = [startRow];
    const heights = [ground.heightAt(x, z)];
    let hasEdge = false;
    let isWide = false;
    let answer: Way = 'shut';
    for (let at = 0; at < cols.length && answer === 'shut'; at++) {
      const col = cols[at]!;
      const row = rows[at]!;
      const y = heights[at]!;
      const surface = ground.surfaceAt(col * WALK_CELL_M, row * WALK_CELL_M);
      if (surface === 'road' || surface === 'pavement') {
        answer = 'street';
        break;
      }
      const awayM = Math.hypot(col - startCol, row - startRow) * WALK_CELL_M;
      if (awayM > OPEN_M) isWide = true;
      if (awayM > WALK_REACH_M) continue;
      for (const [dCol, dRow] of NEXT) {
        const key = keyOf(col + dCol, row + dRow);
        if (seen.has(key)) continue;
        const toX = (col + dCol) * WALK_CELL_M;
        const toZ = (row + dRow) * WALK_CELL_M;
        if (ground.isSea(toX, toZ) || ground.isBlocked(toX, toZ)) continue;
        const there = ground.heightAt(toX, toZ);
        if (y - there > EDGE_M) hasEdge = true;
        if (Math.abs(there - y) > SF_STEP_M) continue;
        seen.add(key);
        cols.push(col + dCol);
        rows.push(row + dRow);
        heights.push(there);
      }
    }
    if (answer === 'shut' && isWide && !hasEdge) answer = 'open';
    for (const key of seen) this.#ways.set(key, answer);
    return answer;
  }

  /** Whether the camera would hang in the open behind somebody looking this way. */
  hasCameraRoom(x: number, z: number, headingRad: number): boolean {
    const sin = Math.sin(headingRad);
    const cos = Math.cos(headingRad);
    let before = this.ground.heightAt(x, z);
    for (let back = VIEW_STEP_M / 2; back <= CAMERA_M; back += VIEW_STEP_M / 2) {
      const here = this.topAt(x - sin * back, z - cos * back);
      if (here - before > VIEW_RISE_M) return false;
      before = here;
    }
    return true;
  }

  /** The way with the longest view, along the street where there is one. */
  viewFrom(x: number, z: number): number {
    let best = 0;
    let bestScore = -1;
    for (let way = 0; way < VIEW_WAYS; way++) {
      const headingRad = (way / VIEW_WAYS) * Math.PI * 2;
      const sin = Math.sin(headingRad);
      const cos = Math.cos(headingRad);
      let score = 0;
      let before = this.ground.heightAt(x, z);
      let away = VIEW_STEP_M;
      for (; away <= VIEW_MAX_M; away += VIEW_STEP_M) {
        const atX = x + sin * away;
        const atZ = z + cos * away;
        const here = this.topAt(atX, atZ);
        if (here - before > VIEW_RISE_M) break;
        before = here;
        const surface = this.ground.surfaceAt(atX, atZ);
        score += surface === 'road' || surface === 'pavement' ? VIEW_STEP_M * 2 : VIEW_STEP_M;
      }
      if (away > FACED_WALL_M && this.hasCameraRoom(x, z, headingRad)) score += CAMERA_WORTH_M;
      if (score > bestScore) {
        bestScore = score;
        best = headingRad;
      }
    }
    return best;
  }

  /** A few steps on, off the wall at somebody's back, where the camera fits in behind him. */
  stepOut(from: Spot, headingRad: number): Spot {
    if (this.hasCameraRoom(from.x, from.z, headingRad)) return from;
    const cost = this.costOf(from.x, from.z) ?? 0;
    for (let on = VIEW_STEP_M / 2; on <= CAMERA_M + 1; on += VIEW_STEP_M / 2) {
      const x = from.x + Math.sin(headingRad) * on;
      const z = from.z + Math.cos(headingRad) * on;
      const there = this.costOf(x, z);
      // Not off the pavement into the traffic, for a picture.
      if (there === null || there > cost) break;
      if (this.hasCameraRoom(x, z, headingRad)) return { x, z };
    }
    return from;
  }

  /** What landing here costs, `null` where nobody should. */
  costOf(x: number, z: number): number | null {
    if (!this.hasRoom(x, z)) return null;
    const surface = this.ground.surfaceAt(x, z);
    if (surface === 'freeway' || surface === 'sea') return null;
    const way = this.wayFrom(x, z);
    if (way === 'shut' || this.isOnEdge(x, z)) return null;
    return way === 'open' ? COUNTRY_COST_M : COST_M[surface];
  }

  nearest(x: number, z: number): Spot | null {
    let best: Spot | null = null;
    let bestCost = Infinity;
    for (
      let away = 0;
      away <= LANDING_REACH_M && away < bestCost;
      away += away < FINE_REACH_M ? FINE_M : COARSE_M
    ) {
      const step = away < FINE_REACH_M ? FINE_M : COARSE_M;
      const ways = Math.max(1, Math.round((Math.PI * 2 * away) / step));
      for (let way = 0; way < ways; way++) {
        const angle = (way / ways) * Math.PI * 2;
        const atX = x + Math.sin(angle) * away;
        const atZ = z + Math.cos(angle) * away;
        const cost = this.costOf(atX, atZ);
        if (cost === null || away + cost >= bestCost) continue;
        bestCost = away + cost;
        best = { x: atX, z: atZ };
      }
    }
    return best;
  }
}

/** Whether somebody can be put down on this very spot. */
export function isLanding(ground: LandingGround, x: number, z: number): boolean {
  return new Survey(ground).costOf(x, z) !== null;
}

/** Ashore from far out. Any landing will do first, then the best one near it. */
function findShore(survey: Survey, x: number, z: number): Spot | null {
  for (let away = LANDING_REACH_M; away <= SHORE_MAX_M; away += SHORE_STEP_M) {
    for (let way = 0; way < SHORE_WAYS; way++) {
      const angle = (way / SHORE_WAYS) * Math.PI * 2;
      const atX = x + Math.sin(angle) * away;
      const atZ = z + Math.cos(angle) * away;
      if (survey.costOf(atX, atZ) !== null) return survey.nearest(atX, atZ);
    }
  }
  return null;
}

const NEXT: readonly (readonly [number, number])[] = Object.freeze([
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]);

const towards = (from: Spot, to: Spot): number => Math.atan2(to.x - from.x, to.z - from.z);

/**
 * Where to stand for somebody who pointed at (x, z), or `null` where there is nothing near.
 *
 * @param facing Something they came to see, looked at whatever else there is to see.
 */
export function findLanding(
  ground: LandingGround,
  x: number,
  z: number,
  facing?: Spot,
): Landing | null {
  const survey = new Survey(ground);
  const spot = survey.nearest(x, z) ?? findShore(survey, x, z);
  if (spot === null) return null;
  if (facing !== undefined) return { ...spot, headingRad: towards(spot, facing) };
  const headingRad = survey.viewFrom(spot.x, spot.z);
  return { ...survey.stepOut(spot, headingRad), headingRad };
}

/** Past the doorstep, where there is room to come down. */
const DOOR_OUT_M: readonly number[] = Object.freeze([3.4, 2.8, 4.2, 5]);
/** From there he walks up to it, to where the prompt to go in is showing: a café's is the shortest. */
const PROMPT_OUT_M = 1.6;
const WALK_UP_STEPS = 12;
/** Shoulders, not elbow room: he is as close to the wall as somebody who opens a door. */
const SHOULDERS_M = 0.3;
const DOOR_ALONG_M: readonly number[] = Object.freeze([0, 1.2, -1.2, 2.4, -2.4]);

/** As far from one spot to another as somebody gets on foot without climbing or squeezing. */
function walkUp(ground: LandingGround, from: Spot, to: Spot): Spot {
  let at = from;
  for (let step = 1; step <= WALK_UP_STEPS; step++) {
    const part = step / WALK_UP_STEPS;
    const next = { x: from.x + (to.x - from.x) * part, z: from.z + (to.z - from.z) * part };
    const y = ground.heightAt(at.x, at.z);
    if (ground.isBlocked(next.x, next.z)) return at;
    for (let turn = 0; turn < 8; turn++) {
      const angle = (turn * Math.PI) / 4;
      const x = next.x + Math.sin(angle) * SHOULDERS_M;
      const z = next.z + Math.cos(angle) * SHOULDERS_M;
      if (ground.isSea(x, z) || Math.abs(ground.heightAt(x, z) - y) > SF_STEP_M) return at;
    }
    at = next;
  }
  return at;
}

/** Outside a door and looking at it. `headingRad` of the door is the way out of it. */
export function findDoorLanding(ground: LandingGround, door: Landing): Landing | null {
  const survey = new Survey(ground);
  const sin = Math.sin(door.headingRad);
  const cos = Math.cos(door.headingRad);
  for (const along of DOOR_ALONG_M) {
    for (const out of DOOR_OUT_M) {
      const spot = { x: door.x + sin * out + cos * along, z: door.z + cos * out - sin * along };
      const cost = survey.costOf(spot.x, spot.z);
      // Not in the traffic while there is any pavement.
      if (cost === null || cost >= COST_M.road) continue;
      const at = walkUp(ground, spot, {
        x: door.x + sin * PROMPT_OUT_M,
        z: door.z + cos * PROMPT_OUT_M,
      });
      return { ...at, headingRad: towards(at, door) };
    }
  }
  return findLanding(ground, door.x + sin * 3, door.z + cos * 3, door);
}
