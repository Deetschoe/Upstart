/**
 * The street that gives way: what stands on the kerb, what a car or a fist does to it, and where
 * it lies afterwards. The rules are in `gameplay/knock.ts`; this finds what was touched, moves
 * it over the real ground, and has it drawn, heard and felt.
 *
 * Whatever is hit is back in its place once nobody can see either the place or the thing.
 */

import { Matrix4, Quaternion, Vector3 } from 'three';

import {
  BIKE_KG,
  CAR_KG,
  KNOCKS,
  bounceOff,
  createBody,
  givesWay,
  launch,
  speedKept,
  standBody,
  stepBody,
  stepRock,
  touchedAt,
  type KnockBody,
  type KnockKind,
} from '../gameplay/knock.js';
import { DRY_S } from '../gameplay/hydrant.js';
import { withinPunchArc } from '../gameplay/melee.js';
import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from './blockers.js';
import { doorways, isInDoorway } from './doorways.js';
import { planKerbside, type Kerbside, type KerbsideItem } from './kerbside.js';
import { chanceAt, SF_FURNITURE, slotOf, type SfFurniture } from './sf-furniture.js';
import { shapeOf, type StreetBatch, type StreetShape } from './street-batch.js';
import type { StreetBits } from './street-bits.js';
import type { StreetSpray } from './street-spray.js';
import {
  BREAKABLE,
  isDown,
  putBack,
  standingVersion,
  streetFurniture,
  takeAway,
} from './street-standing.js';

/** Things of the kerb are numbered on from here, those of the file by their place in it. */
const KERB = 1_000_000;
/** What stands at a kerb has a road no further off than this, on one side of it. */
const KERB_REACH_M = [1.2, 2.4, 3.6, 5];
/** How far off the things of the kerb are drawn, and how many of them. */
const DRAWN_M = 62;
const GROWS_M = 8;
const MOST_DRAWN = 56;
const REDRAWN_AFTER_M = 4;
/** How far off anything can be reached before the list is made again. */
const REACH_M = 13;
const RELISTED_AFTER_M = 4;
const MOST_LYING = 14;
const MOST_ROCKING = 6;
const FORGETS_PUNCHES_S = 25;
const PUNCH_M = 1.35;
/** More than this above it or below it is another floor, a roof or a bridge. */
const FLOOR_M = 2.2;
/** The water keeps its own time in steps no longer than this. */
const LONGEST_STEP_S = 0.05;
const BACK_M = 40;
const BACK_ANYWAY_M = 170;
/** Over a kerb the two ends of a step make a cliff of it. It is only a step. */
const STEEPEST = 0.45;
const PROBE_M = 0.8;
/** Cars, by half their size, when nobody says otherwise. */
const CAR_HALF_WIDTH_M = 0.93;
const CAR_HALF_LENGTH_M = 2.2;
const BIKE_HALF_WIDTH_M = 0.3;
const BIKE_HALF_LENGTH_M = 0.85;
/** The car was already through when it slowed: do not catch it inside. */
const THROUGH = 0.8;

interface Lying {
  id: number;
  kind: KnockKind;
  slot: number;
  readonly body: KnockBody;
  readonly slope: { x: number; y: number; z: number; nx: number; ny: number; nz: number };
  probedX: number;
  probedZ: number;
  kickedS: number;
  heardS: number;
  isLanternWhole: boolean;
  readonly solid: { minX: number; maxX: number; minZ: number; maxZ: number; maxY: number }[];
}

interface Rocker {
  id: number;
  slot: number;
  readonly rock: { angleRad: number; speed: number };
  dirX: number;
  dirZ: number;
  hits: number;
  agoS: number;
  isMoving: boolean;
}

/** An empty place, and since when. */
interface Gap {
  readonly id: number;
  readonly x: number;
  readonly z: number;
  ageS: number;
}

interface Drawn {
  readonly slot: number;
  readonly item: Kerbside['items'][number];
  readonly solid: Blocker;
}

const steep = (rise: number): number => Math.max(-STEEPEST, Math.min(STEEPEST, rise / PROBE_M));

function isSeen(frame: WorldFrame, x: number, z: number): boolean {
  const dx = x - frame.camera.position.x;
  const dz = z - frame.camera.position.z;
  const away = Math.hypot(dx, dz);
  return away < BACK_ANYWAY_M && dx * frame.forwardX + dz * frame.forwardZ > away * 0.35;
}

/** How heavy it sounds. */
const HEAVY: Readonly<Record<KnockKind, number>> = {
  bin: 0.55,
  newsbox: 0.6,
  meter: 0.45,
  hydrant: 0.8,
  bench: 0.7,
  lamp: 0.9,
  planter: 0.9,
  shelter: 1,
};
const DUST: Readonly<Record<KnockKind, readonly [number, number, number, number]>> = {
  bin: [1, 0.62, 0.59, 0.54],
  newsbox: [0.8, 0.66, 0.63, 0.58],
  meter: [0.6, 0.66, 0.64, 0.6],
  hydrant: [1, 0.66, 0.64, 0.6],
  bench: [1.3, 0.6, 0.53, 0.45],
  lamp: [1.3, 0.66, 0.64, 0.6],
  planter: [1.9, 0.42, 0.33, 0.25],
  shelter: [2.1, 0.74, 0.76, 0.77],
};

/** Where a lying thing is in the way of somebody walking, along its own length. */
const LYING_AT: Partial<Record<KnockKind, readonly number[]>> = {
  bench: [-0.5, 0.5],
  planter: [-0.4, 0.4],
  shelter: [-1.3, 0, 1.3],
};

export interface StreetKnocks {
  update(frame: WorldFrame): void;
  punch(x: number, z: number, headingRad: number): boolean;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  clear(): void;
}

export interface KnocksOptions {
  readonly host: WorldHost;
  readonly batch: StreetBatch;
  readonly bits: StreetBits;
  readonly spray: StreetSpray;
  readonly rng: () => number;
  /** Something loud happened here. */
  onBang(x: number, z: number, radiusM: number): void;
}

export function createStreetKnocks(options: KnocksOptions): StreetKnocks {
  const { host, batch, bits, spray, rng, onBang } = options;
  const surfaceAt = (x: number, z: number): number => host.wheelAt?.(x, z) ?? host.streetAt(x, z);

  let furniture: SfFurniture | null = null;
  let ways = doorways();
  let kerb: Kerbside | null = null;
  /** Height of each thing on the kerb, `NaN` until asked, `Infinity` where it cannot stand. */
  let kerbY = new Float32Array(0);
  const kerbGone = new Set<number>();
  const drawn = new Map<number, Drawn>();
  let drawnX = Infinity;
  let drawnZ = 0;
  const reach: number[] = [];
  let reachX = Infinity;
  let reachZ = 0;
  let reachVersion = -1;
  const lying: Lying[] = [];
  const spare: Lying[] = Array.from({ length: MOST_LYING }, () => ({
    id: -1,
    kind: 'bin' as KnockKind,
    slot: -1,
    body: createBody(),
    slope: { x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0 },
    probedX: Infinity,
    probedZ: 0,
    kickedS: 0,
    heardS: 0,
    isLanternWhole: false,
    solid: [0, 1, 2].map(() => ({ minX: 0, maxX: 0, minZ: 0, maxZ: 0, maxY: 0 })),
  }));
  const rockers: Rocker[] = Array.from({ length: MOST_ROCKING }, () => ({
    id: -1,
    slot: -1,
    rock: { angleRad: 0, speed: 0 },
    dirX: 0,
    dirZ: 1,
    hits: 0,
    agoS: 0,
    isMoving: false,
  }));
  const gaps: Gap[] = [];
  let ride: WorldFrame['ride'] = null;
  let rideKg = CAR_KG;
  let cameX = Infinity;
  let cameZ = 0;
  let isRiding = false;

  const matrix = new Matrix4();
  const at = new Vector3();
  const foot = new Vector3();
  const turn = new Quaternion();
  const tilt = new Quaternion();
  const one = new Vector3(1, 1, 1);
  const size = new Vector3();
  const up = new Vector3(0, 1, 0);
  const axis = new Vector3();
  const spot = { x: 0, y: 0, z: 0, headingRad: 0 };
  const fist = { x: 0, y: 0, z: 0 };
  const near = { x: 0, y: 0, z: 0 };
  let playerY = 0;
  const ram = {
    x: 0,
    z: 0,
    headingRad: 0,
    halfWidthM: 0,
    halfLengthM: 0,
    cameM: 0,
    speedMps: 0,
  };

  function kindOf(id: number): KnockKind {
    if (id >= KERB) return kerb!.items[id - KERB]!.kind;
    const { first, cols, rows } = furniture!;
    for (let kind = SF_FURNITURE.lamp; kind < SF_FURNITURE.planter; kind += 1) {
      if (id < first[(kind + 1) * cols * rows]!) return BREAKABLE[kind]!;
    }
    return 'planter';
  }

  /** Where it belongs, into `spot`. */
  function homeOf(id: number): void {
    if (id >= KERB) {
      const item = kerb!.items[id - KERB]!;
      spot.x = item.x;
      spot.y = kerbHeight(id - KERB);
      spot.z = item.z;
      spot.headingRad = item.headingRad;
      return;
    }
    spot.x = furniture!.x[id]!;
    spot.y = furniture!.y[id]!;
    spot.z = furniture!.z[id]!;
    spot.headingRad = furniture!.headingRad[id]!;
  }

  const isByRoad = ({ x, z, headingRad }: KerbsideItem): boolean => {
    const [sin, cos] = [Math.sin(headingRad), Math.cos(headingRad)];
    return KERB_REACH_M.some((m) =>
      [m, -m].some(
        (by) =>
          host.isRoad(x + sin * by, z + cos * by) === true ||
          host.isRoad(x + cos * by, z - sin * by) === true,
      ),
    );
  };

  function kerbHeight(index: number): number {
    const known = kerbY[index]!;
    if (!Number.isNaN(known)) return known;
    const { x, z } = kerb!.items[index]!;
    const y = surfaceAt(x, z);
    // In the mouth of a side street, in somebody's front room, in the way to a door, or by a
    // footpath, whose lamps and bins look the same but where nobody parks.
    const cannot =
      host.isRoad(x, z) !== false ||
      host.groundAt(x, z) > y + 1 ||
      isInDoorway(x, z) ||
      !isByRoad(kerb!.items[index]!);
    kerbY[index] = cannot ? Infinity : y;
    return kerbY[index]!;
  }

  const isStanding = (id: number): boolean => (id >= KERB ? !kerbGone.has(id) : !isDown(id));

  function shapeFor(id: number, kind: KnockKind): StreetShape {
    homeOf(id);
    return shapeOf(kind, chanceAt(spot.x, spot.z, 31));
  }

  function adopt(loaded: SfFurniture | null): void {
    clear();
    furniture = loaded;
    kerb = loaded === null ? null : planKerbside(loaded);
    kerbY = new Float32Array(kerb?.items.length ?? 0).fill(NaN);
  }

  // --- What stands on the kerb ---------------------------------------------------------------

  function redraw(x: number, z: number): void {
    // The doors of the offices come later than the street, and what is in front of them goes.
    if (ways !== doorways()) {
      ways = doorways();
      kerbY.fill(NaN);
    }
    for (const [id, { slot }] of drawn) {
      const { x: ix, z: iz } = kerb!.items[id - KERB]!;
      const isLeftOut = kerbHeight(id - KERB) === Infinity;
      if (kerbGone.has(id) || isLeftOut || Math.hypot(ix - x, iz - z) > DRAWN_M) {
        batch.give(slot);
        drawn.delete(id);
      }
    }
    kerb!.near(x, z, DRAWN_M, (index) => {
      const id = KERB + index;
      const { x: ix, z: iz, headingRad, kind } = kerb!.items[index]!;
      if (Math.hypot(ix - x, iz - z) > DRAWN_M || kerbGone.has(id)) return;
      let entry = drawn.get(id);
      if (entry === undefined) {
        if (drawn.size >= MOST_DRAWN || kerbHeight(index) === Infinity) return;
        const slot = batch.take(shapeFor(id, kind));
        if (slot === -1) return;
        const { halfAlongM, middleM } = KNOCKS[kind];
        entry = {
          slot,
          item: kerb!.items[index]!,
          solid: {
            minX: ix - halfAlongM,
            maxX: ix + halfAlongM,
            minZ: iz - halfAlongM,
            maxZ: iz + halfAlongM,
            maxY: kerbHeight(index) + middleM * 1.9,
          },
        };
        drawn.set(id, entry);
      }
      // The last few metres it grows into, rather than being there all of a sudden.
      const grown = Math.min(1, (DRAWN_M - Math.hypot(ix - x, iz - z)) / GROWS_M + 0.15);
      batch.place(
        entry.slot,
        matrix.compose(
          at.set(ix, kerbHeight(index), iz),
          turn.setFromAxisAngle(up, headingRad),
          size.setScalar(grown),
        ),
      );
    });
  }

  function relist(x: number, z: number): void {
    reach.length = 0;
    const { squareM, minX, minZ, cols, rows, first } = furniture!;
    const toCol = Math.min(cols - 1, Math.floor((x + REACH_M - minX) / squareM));
    const toRow = Math.min(rows - 1, Math.floor((z + REACH_M - minZ) / squareM));
    for (let kind = SF_FURNITURE.lamp; kind <= SF_FURNITURE.planter; kind += 1) {
      for (
        let row = Math.max(0, Math.floor((z - REACH_M - minZ) / squareM));
        row <= toRow;
        row += 1
      ) {
        for (
          let col = Math.max(0, Math.floor((x - REACH_M - minX) / squareM));
          col <= toCol;
          col += 1
        ) {
          const slot = slotOf(furniture!, kind, col, row);
          for (let id = first[slot]!; id < first[slot + 1]!; id += 1) {
            if (Math.hypot(furniture!.x[id]! - x, furniture!.z[id]! - z) < REACH_M && !isDown(id)) {
              reach.push(id);
            }
          }
        }
      }
    }
    for (const id of drawn.keys()) {
      const { x: ix, z: iz } = kerb!.items[id - KERB]!;
      if (Math.hypot(ix - x, iz - z) < REACH_M) reach.push(id);
    }
  }

  // --- Down it goes ------------------------------------------------------------------------

  function give(thing: Lying): void {
    if (thing.slot !== -1) batch.give(thing.slot);
    thing.slot = -1;
    thing.id = -1;
    lying.splice(lying.indexOf(thing), 1);
    spare.push(thing);
  }

  function forget(rocker: Rocker): void {
    if (rocker.slot !== -1) {
      batch.give(rocker.slot);
      putBack(rocker.id);
    }
    rocker.slot = -1;
    rocker.id = -1;
    rocker.hits = 0;
    rocker.isMoving = false;
    rocker.rock.angleRad = 0;
    rocker.rock.speed = 0;
  }

  /** Off its bolts. The place is empty from this moment, and the thing somewhere else. */
  function uproot(id: number, kind: KnockKind): Lying {
    for (const rocker of rockers) if (rocker.id === id) forget(rocker);
    if (id >= KERB) {
      kerbGone.add(id);
      const entry = drawn.get(id);
      if (entry !== undefined) batch.give(entry.slot);
      drawn.delete(id);
    } else {
      takeAway(id);
    }
    const listed = reach.indexOf(id);
    if (listed !== -1) reach.splice(listed, 1);
    homeOf(id);
    gaps.push({ id, x: spot.x, z: spot.z, ageS: 0 });
    // The oldest makes room.
    if (spare.length === 0) give(lying[0]!);
    const thing = spare.pop()!;
    thing.id = id;
    thing.kind = kind;
    const shape = shapeFor(id, kind);
    thing.slot = batch.take(
      shape === 'lamp' ? 'lampOut' : shape === 'shelter' ? 'shelterBroken' : shape,
    );
    standBody(thing.body, kind, spot.x, spot.y, spot.z, spot.headingRad);
    thing.probedX = Infinity;
    thing.kickedS = 0.35;
    thing.heardS = 0.12;
    thing.isLanternWhole = kind === 'lamp';
    lying.push(thing);
    if (kind === 'hydrant') spray.gush(spot.x, spot.y, spot.z);
    return thing;
  }

  function fell(
    id: number,
    speedMps: number,
    dirX: number,
    dirZ: number,
    aside: number,
    isPunch: boolean,
  ): void {
    const kind = kindOf(id);
    const thing = uproot(id, kind);
    launch(thing.body, kind, speedMps, dirX, dirZ, aside, rng);
    homeOf(id);
    foot.set(spot.x, spot.y, spot.z);
    const vx = dirX * Math.abs(speedMps);
    const vz = dirZ * Math.abs(speedMps);
    bits.burst(kind, foot, spot.headingRad, vx, vz, isPunch ? 0.5 : 1);
    const [big, r, g, b] = DUST[kind];
    spray.dust(foot, isPunch ? big * 0.6 : big, r, g, b, vx, vz);
    const heavy = HEAVY[kind];
    const hard = isPunch ? 0.45 : Math.min(1, 0.45 + Math.abs(speedMps) / 28) * (0.6 + heavy * 0.4);
    const where = { x: spot.x, z: spot.z };
    host.haptics.play('binBurst', { strength: hard });
    if (!isPunch) {
      host.mixer.cue(heavy > 0.75 ? 'crashMid' : 'crashSoft', {
        at: where,
        strength: hard,
        rate: 1.25 - heavy * 0.35,
      });
    }
    if (kind === 'shelter' || kind === 'lamp') {
      host.mixer.cue('crashDebris', {
        at: where,
        strength: hard,
        rate: kind === 'lamp' ? 0.85 : 1.1,
      });
    }
    if (kind === 'meter') host.mixer.cue('coinsIn', { at: where, strength: 0.8, delayS: 0.12 });
    if (kind === 'hydrant') host.mixer.cue('splash', { at: where, strength: 1, rate: 0.8 });
    onBang(spot.x, spot.z, kind === 'hydrant' ? 18 : 15);
  }

  function driveInto(): void {
    if (ride === null) {
      isRiding = false;
      return;
    }
    const isBike = ride.kind === 'bike';
    rideKg = isBike ? BIKE_KG : CAR_KG;
    ram.x = ride.x;
    ram.z = ride.z;
    ram.headingRad = ride.headingRad;
    ram.speedMps = ride.speedMps;
    ram.halfWidthM = ride.loan?.halfWidthM ?? (isBike ? BIKE_HALF_WIDTH_M : CAR_HALF_WIDTH_M);
    ram.halfLengthM = ride.loan?.halfLengthM ?? (isBike ? BIKE_HALF_LENGTH_M : CAR_HALF_LENGTH_M);
    const came = isRiding ? Math.hypot(ride.x - cameX, ride.z - cameZ) : 0;
    // Put down somewhere else, not driven there.
    ram.cameM = came > 6 ? 0 : came;
    cameX = ride.x;
    cameZ = ride.z;
    isRiding = true;
    const way = ride.speedMps < 0 ? -1 : 1;
    const dirX = Math.sin(ride.headingRad) * way;
    const dirZ = Math.cos(ride.headingRad) * way;
    let kept = 1;
    for (let i = reach.length - 1; i >= 0; i -= 1) {
      const id = reach[i]!;
      const kind = kindOf(id);
      if (!givesWay(kind, ram.speedMps / THROUGH, rideKg)) continue;
      homeOf(id);
      if (Math.abs(spot.y - ride.y) > FLOOR_M) continue;
      const aside = touchedAt(ram, kind, spot.x, spot.z, spot.headingRad);
      if (aside === null) continue;
      fell(id, ram.speedMps, dirX, dirZ, aside * way, false);
      kept *= speedKept(kind, ram.speedMps, rideKg);
    }
    for (const thing of lying) kept *= kick(thing, dirX, dirZ);
    if (kept < 1) host.slowRide?.(kept);
  }

  /** What already lies there is shoved on, or skips off again. Answers what the car keeps. */
  function kick(thing: Lying, dirX: number, dirZ: number): number {
    const speed = Math.abs(ram.speedMps);
    if (thing.kickedS > 0 || speed < 1.5) return 1;
    const { body, kind } = thing;
    if (body.y - thing.slope.y > 1.3 || Math.abs(thing.slope.y - ride!.y) > FLOOR_M) return 1;
    const { halfAlongM, middleM } = KNOCKS[kind];
    // A long thing is met at its ends too: a post's length is up, everything else's is along.
    const half = kind === 'lamp' ? middleM : halfAlongM;
    turn.set(body.qx, body.qy, body.qz, body.qw);
    axis.set(kind === 'lamp' ? 0 : 1, kind === 'lamp' ? 1 : 0, 0).applyQuaternion(turn);
    for (let end = -1; end <= 1; end += 1) {
      const dx = body.x + axis.x * half * 0.85 * end - ram.x;
      const dz = body.z + axis.z * half * 0.85 * end - ram.z;
      const ahead = dx * Math.sin(ram.headingRad) + dz * Math.cos(ram.headingRad);
      const aside = dx * Math.cos(ram.headingRad) - dz * Math.sin(ram.headingRad);
      if (Math.abs(aside) > ram.halfWidthM + 0.25) continue;
      if (Math.abs(ahead) > ram.halfLengthM + 0.3 + ram.cameM) continue;
      const way = ram.speedMps < 0 ? -1 : 1;
      // From the side, a wheel or a sill pushes it out of the way and no more.
      const isMetHeadOn = ahead * way > ram.halfLengthM * 0.6;
      const outX = Math.cos(ram.headingRad) * Math.sign(aside);
      const outZ = -Math.sin(ram.headingRad) * Math.sign(aside);
      if (isMetHeadOn) {
        // Past the middle and out of the way, or a car would push the same bench down the street.
        const side = aside / ram.halfWidthM + (aside < 0 ? -0.5 : 0.5);
        launch(body, kind, speed, dirX, dirZ, side * way, rng);
      } else {
        launch(body, kind, Math.min(3, speed * 0.4), outX, outZ, 0, rng);
      }
      thing.kickedS = 0.45;
      thing.probedX = Infinity;
      const strength = Math.min(1, 0.25 + speed / 35);
      host.haptics.play('binWobble', { strength });
      host.mixer.cue('scrape', { at: { x: body.x, z: body.z }, strength: strength * 0.5 });
      const mass = KNOCKS[kind].massKg * 0.6;
      return isMetHeadOn ? rideKg / (rideKg + mass) : 1;
    }
    return 1;
  }

  // --- And lies there ------------------------------------------------------------------------

  function feelGround(thing: Lying): void {
    const { body, slope } = thing;
    if (Math.hypot(body.x - thing.probedX, body.z - thing.probedZ) < 0.45) return;
    thing.probedX = body.x;
    thing.probedZ = body.z;
    const y = surfaceAt(body.x, body.z);
    const gx = steep(surfaceAt(body.x + PROBE_M, body.z) - y);
    const gz = steep(surfaceAt(body.x, body.z + PROBE_M) - y);
    const long = Math.hypot(gx, 1, gz);
    slope.x = body.x;
    slope.y = y;
    slope.z = body.z;
    slope.nx = -gx / long;
    slope.ny = 1 / long;
    slope.nz = -gz / long;
  }

  function meetWalls(thing: Lying): void {
    const { body, slope } = thing;
    const speed = Math.hypot(body.vx, body.vz);
    if (speed < 0.6) return;
    const reachM = 0.45 + speed * 0.03;
    const nx = body.vx / speed;
    const nz = body.vz / speed;
    const highY = Math.max(slope.y + 1.2, body.y - 1);
    if (host.groundAt(body.x + nx * reachM, body.z + nz * reachM) < highY) return;
    const isWestEast = host.groundAt(body.x + Math.sign(nx) * reachM, body.z) >= highY;
    const isNorthSouth = host.groundAt(body.x, body.z + Math.sign(nz) * reachM) >= highY;
    const speedBefore = speed;
    if (isWestEast) bounceOff(body, -Math.sign(nx), 0);
    if (isNorthSouth) bounceOff(body, 0, -Math.sign(nz));
    if (!isWestEast && !isNorthSouth) bounceOff(body, -nx, -nz);
    if (speedBefore > 3 && thing.heardS <= 0) {
      thing.heardS = 0.3;
      host.mixer.cue('binHit', { at: { x: body.x, z: body.z }, strength: Math.min(1, speed / 10) });
    }
  }

  function land(thing: Lying, struckMps: number): void {
    const { body, kind, slope } = thing;
    if (thing.isLanternWhole && struckMps > 2) {
      // Is it the head that came down? It is out at the end of the arm.
      turn.set(body.qx, body.qy, body.qz, body.qw);
      at.set(0, 6.5 - KNOCKS.lamp.middleM, 1.5).applyQuaternion(turn);
      if (body.y + at.y - slope.y < 1) {
        thing.isLanternWhole = false;
        foot.set(body.x + at.x, surfaceAt(body.x + at.x, body.z + at.z), body.z + at.z);
        bits.lantern(foot);
        spray.dust(foot, 1.2, 0.66, 0.64, 0.6);
        host.mixer.cue('crashDebris', { at: { x: foot.x, z: foot.z }, strength: 0.9 });
        host.mixer.cue('crashMid', { at: { x: foot.x, z: foot.z }, strength: 0.7, rate: 0.8 });
        thing.heardS = 0.3;
        return;
      }
    }
    if (struckMps < 1.8 || thing.heardS > 0) return;
    thing.heardS = 0.16;
    const heavy = HEAVY[kind];
    host.mixer.cue(heavy > 0.65 ? 'crashSoft' : 'binFall', {
      at: { x: body.x, z: body.z },
      strength: Math.min(0.9, struckMps / 9),
      rate: 1.3 - heavy * 0.4 + rng() * 0.12,
    });
    if (struckMps > 3.5) {
      foot.set(body.x, slope.y, body.z);
      spray.dust(foot, 0.6, 0.62, 0.6, 0.55);
    }
  }

  function settleSolid(thing: Lying): void {
    const along = LYING_AT[thing.kind];
    if (along === undefined) return;
    const { body } = thing;
    axis.set(1, 0, 0).applyQuaternion(turn.set(body.qx, body.qy, body.qz, body.qw));
    along.forEach((m, i) => {
      const box = thing.solid[i]!;
      box.minX = body.x + axis.x * m - 0.32;
      box.maxX = box.minX + 0.64;
      box.minZ = body.z + axis.z * m - 0.32;
      box.maxZ = box.minZ + 0.64;
      box.maxY = body.y + 0.35;
    });
  }

  function moveLying(deltaS: number): void {
    for (const thing of lying) {
      thing.kickedS -= deltaS;
      thing.heardS -= deltaS;
      const { body, kind } = thing;
      if (body.isAsleep) continue;
      feelGround(thing);
      meetWalls(thing);
      const struck = stepBody(body, kind, thing.slope, deltaS);
      if (struck > 0) land(thing, struck);
      if (body.isAsleep) settleSolid(thing);
      if (thing.slot === -1) continue;
      turn.set(body.qx, body.qy, body.qz, body.qw);
      foot.set(0, -KNOCKS[kind].middleM, 0).applyQuaternion(turn);
      at.set(body.x, body.y, body.z).add(foot);
      batch.place(thing.slot, matrix.compose(at, turn, one));
    }
  }

  function moveRocking(deltaS: number): void {
    for (const rocker of rockers) {
      if (rocker.id === -1) continue;
      rocker.agoS += deltaS;
      if (rocker.isMoving) {
        rocker.isMoving = stepRock(rocker.rock, deltaS);
        homeOf(rocker.id);
        tilt.setFromAxisAngle(axis.set(rocker.dirZ, 0, -rocker.dirX), rocker.rock.angleRad);
        turn.setFromAxisAngle(up, spot.headingRad).premultiply(tilt);
        matrix.compose(at.set(spot.x, spot.y, spot.z), turn, one);
        const slot = rocker.slot === -1 ? (drawn.get(rocker.id)?.slot ?? -1) : rocker.slot;
        if (slot !== -1) batch.place(slot, matrix);
        if (!rocker.isMoving && rocker.slot !== -1) {
          batch.give(rocker.slot);
          rocker.slot = -1;
          putBack(rocker.id);
        }
      } else if (rocker.agoS > FORGETS_PUNCHES_S) forget(rocker);
    }
  }

  /** Back where it belongs, once nobody could see it get there. */
  function restore(frame: WorldFrame): void {
    if (frame.lookBack || frame.detached) return;
    const { player } = frame;
    for (let i = gaps.length - 1; i >= 0; i -= 1) {
      const gap = gaps[i]!;
      gap.ageS += Math.min(frame.deltaS, LONGEST_STEP_S);
      const awayM = Math.hypot(gap.x - player.x, gap.z - player.z);
      if (awayM < BACK_M || isSeen(frame, gap.x, gap.z)) continue;
      // Not into its own water, however far off the player has gone meanwhile.
      if (gap.id >= KERB && gap.ageS < DRY_S && kindOf(gap.id) === 'hydrant') continue;
      let thing: Lying | null = null;
      for (const other of lying) if (other.id === gap.id) thing = other;
      if (thing !== null) {
        const { x, z } = thing.body;
        if (isSeen(frame, x, z) || Math.hypot(x - player.x, z - player.z) < BACK_M) continue;
        give(thing);
      }
      if (gap.id >= KERB) {
        kerbGone.delete(gap.id);
        drawnX = Infinity;
      } else putBack(gap.id);
      gaps.splice(i, 1);
    }
  }

  function clear(): void {
    while (lying.length > 0) give(lying[0]!);
    for (const rocker of rockers) if (rocker.id !== -1) forget(rocker);
    for (const { slot } of drawn.values()) batch.give(slot);
    drawn.clear();
    for (const { id } of gaps) if (id < KERB) putBack(id);
    gaps.length = 0;
    kerbGone.clear();
    reach.length = 0;
    drawnX = Infinity;
    reachX = Infinity;
    isRiding = false;
    ride = null;
  }

  return {
    update(frame): void {
      const loaded = streetFurniture();
      if (loaded !== furniture) adopt(loaded);
      if (furniture === null) return;
      const { player, deltaS } = frame;
      ride = frame.ride;
      playerY = player.y;
      const x = ride?.x ?? player.x;
      const z = ride?.z ?? player.z;
      if (Math.hypot(x - drawnX, z - drawnZ) > REDRAWN_AFTER_M) {
        drawnX = x;
        drawnZ = z;
        redraw(x, z);
        reachX = Infinity;
      }
      if (
        Math.hypot(x - reachX, z - reachZ) > RELISTED_AFTER_M ||
        reachVersion !== standingVersion()
      ) {
        reachX = x;
        reachZ = z;
        reachVersion = standingVersion();
        relist(x, z);
      }
      if (deltaS <= 0) return;
      if (!frame.held) driveInto();
      moveLying(deltaS);
      moveRocking(deltaS);
      restore(frame);
    },

    punch(x, z, headingRad): boolean {
      // A room lies at the same place on the map as the street outside it.
      if (furniture === null || host.room?.() != null) return false;
      fist.x = x;
      fist.y = playerY;
      fist.z = z;
      let nearest = -1;
      // A rubbish bag that is nearer has it.
      const bagM = host.bagWithinM?.(x, z, headingRad) ?? Infinity;
      let leastM = Math.min(PUNCH_M, bagM);
      for (const id of reach) {
        if (!isStanding(id)) continue;
        homeOf(id);
        const { halfAlongM, halfAcrossM } = KNOCKS[kindOf(id)];
        const sin = Math.sin(spot.headingRad);
        const cos = Math.cos(spot.headingRad);
        // To the nearest part of it, not to the middle of a bench.
        const along = Math.max(
          -halfAlongM,
          Math.min(halfAlongM, (x - spot.x) * cos - (z - spot.z) * sin),
        );
        near.x = spot.x + cos * along;
        near.y = spot.y;
        near.z = spot.z - sin * along;
        const awayM = Math.hypot(near.x - x, near.z - z) - halfAcrossM;
        if (awayM > leastM || !withinPunchArc(fist, headingRad, near)) continue;
        leastM = awayM;
        nearest = id;
      }
      const dirX = Math.sin(headingRad);
      const dirZ = Math.cos(headingRad);
      if (nearest === -1) {
        if (bagM < Infinity) return false;
        for (const thing of lying) {
          const { body, kind } = thing;
          near.x = body.x;
          near.y = body.y;
          near.z = body.z;
          if (KNOCKS[kind].punches === Infinity || thing.kickedS > 0) continue;
          if (!withinPunchArc(fist, headingRad, near)) continue;
          launch(body, kind, 3.2, dirX, dirZ, rng() - 0.5, rng);
          thing.probedX = Infinity;
          thing.kickedS = 0.3;
          onBang(x, z, 9);
          return true;
        }
        return false;
      }
      const kind = kindOf(nearest);
      const { punches, rock } = KNOCKS[kind];
      let rocker = rockers.find((r) => r.id === nearest);
      if (rocker === undefined) {
        rocker = rockers[0]!;
        for (const r of rockers)
          if (r.id === -1 || (rocker.id !== -1 && r.agoS > rocker.agoS)) rocker = r;
        forget(rocker);
        rocker.id = nearest;
      }
      rocker.hits += 1;
      rocker.agoS = 0;
      onBang(x, z, 9);
      if (rocker.hits >= punches) {
        fell(nearest, 4.2, dirX, dirZ, (rng() - 0.5) * 0.6, true);
        return true;
      }
      if (nearest < KERB && rocker.slot === -1) {
        rocker.slot = batch.take(shapeFor(nearest, kind));
        if (rocker.slot !== -1) takeAway(nearest, true);
      }
      rocker.dirX = dirX;
      rocker.dirZ = dirZ;
      // Looser with every one.
      rocker.rock.speed += rock * (1 + 0.35 * (rocker.hits - 1));
      rocker.isMoving = true;
      host.haptics.play('binWobble', { strength: 0.5 });
      return true;
    },

    collectBlockers(x, z, radiusM, out): void {
      if (furniture === null) return;
      for (const { solid, item } of drawn.values()) {
        const { x: ix, z: iz, kind } = item;
        if (Math.hypot(ix - x, iz - z) > radiusM) continue;
        if (ride !== null && givesWay(kind, ride.speedMps, rideKg)) continue;
        out.push(solid);
      }
      // A car shoves these on. Somebody on foot walks round.
      if (ride !== null) return;
      for (const { kind, body, solid } of lying) {
        const count = LYING_AT[kind]?.length ?? 0;
        if (!body.isAsleep || Math.hypot(body.x - x, body.z - z) > radiusM) continue;
        for (let i = 0; i < count; i += 1) out.push(solid[i]!);
      }
    },
    clear,
  };
}
