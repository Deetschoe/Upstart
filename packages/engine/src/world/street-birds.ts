/**
 * Pigeons on the pavements and gulls by the water: where they come down, what sends them up, and
 * how they are drawn. How they behave is in `gameplay/flock.ts`.
 */

import { Color, Matrix4, Quaternion, Vector3 } from 'three';

import { shoreM } from '../audio/surroundings.js';
import {
  createFlock,
  isNear,
  movePatch,
  scare,
  settleFlock,
  stepFlock,
  type Bird,
  type Flock,
} from '../gameplay/flock.js';
import { passingCars, pedestrians } from '../people/presence.js';
import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import type { StreetBatch, StreetShape } from './street-batch.js';
import { SF_FURNITURE, slotOf, type SfFurniture } from './sf-furniture.js';
import { streetFurniture } from './street-standing.js';

const FLOCKS = 3;
const PIGEONS = 12;
const GULLS = 6;
const GULL_SCALE = 1.5;
/** Nearer the water than this, some of them are gulls. */
const BY_WATER_M = 140;
const LEAST_M = 24;
const MOST_M = 80;
const FORGOTTEN_M = 115;
/** Alarmed by somebody walking, running and standing. */
const WALKER_M = 3;
const RUNNER_M = 5.2;
const STILL_M = 1.1;
const LOOKED_EVERY_S = 0.13;
const HIGHEST_RISE_M = 22;
/** Whoever is this far over the street is on a roof or a bridge, and no worry of theirs. */
const OVERHEAD_M = 4;
/** Where the pavement has to be free, along it from the middle of a flock. */
const ALONG = [-2, 0, 2] as const;
/** What they gather beside. */
const LANDMARKS = [
  SF_FURNITURE.lamp,
  SF_FURNITURE.bench,
  SF_FURNITURE.bin,
  SF_FURNITURE.planter,
] as const;

interface Covey {
  readonly flock: Flock;
  readonly slots: number[];
  readonly poses: StreetShape[];
  readonly isGull: boolean;
  isOut: boolean;
  /** Not frightened by the same thing twice in a second. */
  calmS: number;
}

export interface StreetBirds {
  update(frame: WorldFrame): void;
  /** A bang, a punch, a burst main. */
  startle(x: number, z: number, radiusM: number): void;
  clear(): void;
}

const PIGEON_COLOURS = [0xffffff, 0xe3e6ec, 0xc9cdd6, 0xffffff, 0xd9c8ba, 0xf4f4f6] as const;

export function createStreetBirds(
  host: WorldHost,
  batch: StreetBatch,
  rng: () => number,
): StreetBirds {
  const surfaceAt = (x: number, z: number): number => host.wheelAt?.(x, z) ?? host.streetAt(x, z);
  const coveys: Covey[] = Array.from({ length: FLOCKS + 1 }, (_, i) => ({
    flock: createFlock(i === FLOCKS ? GULLS : PIGEONS, rng),
    slots: [],
    poses: [],
    isGull: i === FLOCKS,
    isOut: false,
    calmS: 0,
  }));
  const matrix = new Matrix4();
  const at = new Vector3();
  const turn = new Quaternion();
  const size = new Vector3();
  const up = new Vector3(0, 1, 0);
  const colour = new Color();
  const found = { x: 0, z: 0, headingRad: 0 };
  let lookS = 0;
  let placeS = 0;
  let playerX = 0;
  let playerZ = 0;

  /** Beside a bench, a bin or a planter, that many metres from a point. False for nowhere. */
  function findPlace(
    furniture: SfFurniture,
    fromX: number,
    fromZ: number,
    leastM: number,
    mostM: number,
    self: Flock,
  ): boolean {
    const { squareM, minX, minZ, cols, rows, first, x, z, headingRad } = furniture;
    let seen = 0;
    const col0 = Math.max(0, Math.floor((fromX - mostM - minX) / squareM));
    const col1 = Math.min(cols - 1, Math.floor((fromX + mostM - minX) / squareM));
    const row0 = Math.max(0, Math.floor((fromZ - mostM - minZ) / squareM));
    const row1 = Math.min(rows - 1, Math.floor((fromZ + mostM - minZ) / squareM));
    for (const kind of LANDMARKS) {
      for (let row = row0; row <= row1; row += 1) {
        for (let col = col0; col <= col1; col += 1) {
          const slot = slotOf(furniture, kind, col, row);
          for (let i = first[slot]!; i < first[slot + 1]!; i += 1) {
            const awayM = Math.hypot(x[i]! - fromX, z[i]! - fromZ);
            if (awayM < leastM || awayM > mostM) continue;
            const sin = Math.sin(headingRad[i]!);
            const cos = Math.cos(headingRad[i]!);
            // On from it along the pavement, where nobody has to walk through a bench.
            const px = x[i]! + cos * 3 - sin * 0.5;
            const pz = z[i]! - sin * 3 - cos * 0.5;
            // Benches are where the crumbs are. Lamps are everywhere, and only a last resort.
            const weight = kind === SF_FURNITURE.lamp ? 0.12 : kind === SF_FURNITURE.bench ? 3 : 1;
            seen += weight;
            if (rng() * seen > weight || !isFree(px, pz, headingRad[i]!, self)) continue;
            found.x = px;
            found.z = pz;
            found.headingRad = headingRad[i]!;
          }
        }
      }
    }
    return found.x !== Infinity;
  }

  function isFree(x: number, z: number, headingRad: number, self: Flock): boolean {
    for (const { flock, isOut } of coveys) {
      if (isOut && flock !== self && Math.hypot(flock.x - x, flock.z - z) < 22) return false;
    }
    const y = surfaceAt(x, z);
    for (const along of ALONG) {
      const px = x + Math.cos(headingRad) * along;
      const pz = z - Math.sin(headingRad) * along;
      if (host.isRoad(px, pz) !== false) return false;
      if (Math.abs(host.groundAt(px, pz) - y) > 1.1) return false;
    }
    return true;
  }

  /** Both where they are and where they are off to: not while they are still up in the picture. */
  function isForgotten({ x, z, birds }: Flock): boolean {
    if (Math.hypot(x - playerX, z - playerZ) <= FORGOTTEN_M) return false;
    for (const bird of birds) {
      if (Math.hypot(bird.x - playerX, bird.z - playerZ) <= FORGOTTEN_M) return false;
    }
    return true;
  }

  function showAll(covey: Covey): boolean {
    for (let i = 0; i < covey.flock.birds.length; i += 1) {
      const pose: StreetShape = covey.isGull ? 'gull-stand' : 'pigeon-stand';
      const slot = batch.take(pose);
      if (slot === -1) break;
      covey.slots.push(slot);
      covey.poses.push(pose);
      if (!covey.isGull) {
        batch.paint(slot, colour.set(PIGEON_COLOURS[i % PIGEON_COLOURS.length]!));
      }
    }
    return covey.slots.length > 0;
  }

  function putAway(covey: Covey): void {
    for (const slot of covey.slots) batch.give(slot);
    covey.slots.length = 0;
    covey.poses.length = 0;
    covey.isOut = false;
  }

  /** New ones, out of sight or too far off to be seen arriving. */
  function bringOut(frame: WorldFrame, furniture: SfFurniture, covey: Covey): void {
    if (covey.isGull && shoreM(frame.world, playerX, playerZ) > BY_WATER_M) return;
    found.x = Infinity;
    if (!findPlace(furniture, playerX, playerZ, LEAST_M, MOST_M, covey.flock)) return;
    const { camera } = frame;
    const dx = found.x - camera.position.x;
    const dz = found.z - camera.position.z;
    const awayM = Math.hypot(dx, dz);
    if (awayM < 50 && dx * frame.forwardX + dz * frame.forwardZ > awayM * 0.4) return;
    movePatch(covey.flock, found.x, found.z, found.headingRad, 2.4, 0.65);
    settleFlock(covey.flock, surfaceAt, rng);
    covey.isOut = showAll(covey);
  }

  function flush(covey: Covey, fromX: number, fromZ: number): void {
    const furniture = streetFurniture();
    const { flock } = covey;
    if (furniture === null || covey.calmS > 0) return;
    covey.calmS = 1;
    const wasX = flock.x;
    const wasZ = flock.z;
    const wasY = surfaceAt(wasX, wasZ);
    found.x = Infinity;
    const isPlace = findPlace(furniture, wasX, wasZ, 26, 75, flock);
    let cruiseY = wasY + 6;
    if (isPlace) {
      // Over whatever is in between.
      for (let step = 1; step <= 10; step += 1) {
        const t = step / 10;
        cruiseY = Math.max(
          cruiseY,
          host.groundAt(wasX + (found.x - wasX) * t, wasZ + (found.z - wasZ) * t) + 3,
        );
      }
    }
    if (isPlace && cruiseY < wasY + HIGHEST_RISE_M) {
      movePatch(flock, found.x, found.z, found.headingRad, 2.4, 0.65);
    } else {
      cruiseY = wasY + 9;
    }
    scare(flock, fromX, fromZ, cruiseY, rng);
    const where = { x: wasX, z: wasZ };
    host.mixer.cue('flyStart', { at: where, strength: 0.75, rate: 1.35 });
    host.mixer.cue('birdCall', {
      at: where,
      strength: 0.5,
      rate: covey.isGull ? 0.8 : 1.1,
      delayS: 0.15,
    });
  }

  function lookOut(frame: WorldFrame, covey: Covey): void {
    const { flock } = covey;
    const { player, ride } = frame;
    if (ride !== null) {
      const speed = Math.abs(ride.speedMps);
      const isOver = ride.y > surfaceAt(ride.x, ride.z) + OVERHEAD_M;
      if (speed > 0.6 && !isOver && isNear(flock, ride.x, ride.z, 4 + speed * 0.45)) {
        flush(covey, ride.x, ride.z);
      }
    } else if (host.room?.() == null && player.y < surfaceAt(player.x, player.z) + OVERHEAD_M) {
      const alarmM = player.speedMps > 4 ? RUNNER_M : player.speedMps > 0.3 ? WALKER_M : STILL_M;
      if (isNear(flock, player.x, player.z, alarmM)) flush(covey, player.x, player.z);
    }
    for (const { x, z, speedMps } of passingCars()) {
      // Used to the traffic, so long as it stays in the road.
      if (Math.abs(speedMps) > 1 && isNear(flock, x, z, 2.1)) flush(covey, x, z);
    }
    for (const { x, z, speedMps } of pedestrians()) {
      if (speedMps > 0.3 && isNear(flock, x, z, speedMps > 3 ? 2.6 : 0.9)) flush(covey, x, z);
    }
  }

  function poseOf(bird: Bird, isGull: boolean): StreetShape {
    let pose: 'stand' | 'peck' | 'up' | 'level' | 'down' = 'stand';
    if (bird.mood === 'peck') pose = 'peck';
    else if (bird.mood === 'fly' || bird.mood === 'land') {
      const beat = Math.floor(bird.beat * 4) % 4;
      pose = beat === 0 ? 'up' : beat === 2 ? 'down' : 'level';
    }
    return isGull ? GULL_POSES[pose] : PIGEON_POSES[pose];
  }

  function draw(covey: Covey): void {
    const { slots, poses, flock, isGull } = covey;
    for (let i = 0; i < slots.length; i += 1) {
      const bird = flock.birds[i]!;
      const slot = slots[i]!;
      const pose = poseOf(bird, isGull);
      if (pose !== poses[i]) {
        poses[i] = pose;
        batch.reshape(slot, pose);
      }
      // A walking pigeon bobs, and one in the air leans on its wings.
      const bob = bird.mood === 'walk' ? Math.abs(Math.sin(bird.beat * Math.PI)) * 0.012 : 0;
      turn.setFromAxisAngle(up, bird.headingRad);
      batch.place(
        slot,
        matrix.compose(
          at.set(bird.x, bird.y + bob, bird.z),
          turn,
          size.setScalar(isGull ? GULL_SCALE : 1.15),
        ),
      );
    }
  }

  return {
    update(frame): void {
      const furniture = streetFurniture();
      if (furniture === null) return;
      const { deltaS, player } = frame;
      playerX = player.x;
      playerZ = player.z;
      lookS -= deltaS;
      placeS -= deltaS;
      const isLooking = lookS <= 0 && !frame.held;
      if (isLooking) lookS = LOOKED_EVERY_S;
      let isPlacing = placeS <= 0 && !frame.held && !frame.lookBack;
      if (isPlacing) placeS = 0.7;
      for (const covey of coveys) {
        covey.calmS -= deltaS;
        const { flock } = covey;
        if (!covey.isOut) {
          // One at a time: it is a look through a good many benches.
          if (isPlacing) {
            bringOut(frame, furniture, covey);
            isPlacing = covey.isOut ? false : isPlacing;
          }
          if (!covey.isOut) continue;
        } else if (isForgotten(flock)) {
          putAway(covey);
          continue;
        }
        if (isLooking) lookOut(frame, covey);
        stepFlock(flock, deltaS, surfaceAt, rng);
        draw(covey);
      }
    },
    startle(x, z, radiusM): void {
      for (const covey of coveys) {
        if (covey.isOut && isNear(covey.flock, x, z, radiusM)) flush(covey, x, z);
      }
    },
    clear(): void {
      for (const covey of coveys) putAway(covey);
    },
  };
}

const PIGEON_POSES = {
  stand: 'pigeon-stand',
  peck: 'pigeon-peck',
  up: 'pigeon-up',
  level: 'pigeon-level',
  down: 'pigeon-down',
} as const;
const GULL_POSES = {
  stand: 'gull-stand',
  peck: 'gull-peck',
  up: 'gull-up',
  level: 'gull-level',
  down: 'gull-down',
} as const;
