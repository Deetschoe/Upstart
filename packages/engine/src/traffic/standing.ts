/**
 * The vehicles that can be pushed out of the road: the player's own, the one they sit in, and
 * whatever they took and left somewhere. One of these each, kept, so that a driver can hold a
 * grudge against it.
 *
 * Traffic decides who pushes and which way. This is what keeps it honest: nothing goes through a
 * wall, off a drop, away from the street, or further from where it was left than a short walk.
 */

import type { Haptics } from '../input/haptics.js';
import { resolveCarCollision } from '../vehicle/collision.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Blocking } from './anger.js';
import { gapBetween, type Touch } from './contact.js';
import type { Car } from './driving.js';
import { isLarge } from './vehicles.js';

/** What to move: the player's own, the one they are in, or one that this layer draws. */
type How = 'car' | 'bike' | 'ride' | Car;

export interface Standing extends Blocking {
  /** Where it is this frame. Anything but a push starts it afresh. */
  see(x: number, z: number, headingRad: number, speedMps: number, how: How): void;
}

export interface StandingHooks {
  readonly host: Pick<WorldHost, 'push' | 'footprintsNear' | 'isRoad' | 'streetAt' | 'wheelAt'>;
  readonly haptics: Pick<Haptics, 'crash'>;
  clang(x: number, z: number, closingMps: number): void;
  /** The other things of this layer that stand about. */
  readonly others: () => readonly Car[];
}

/** From where it was left, in all. Its owner has to find it again. */
export const MOST_AWAY_M = 14;
/** Moved this far without a push, somebody has driven it. */
const DRIVEN_M = 0.8;
/** A kerb is climbed, a wall or a quay is not. */
const STEP_M = 0.55;
/** How far on to the pavement it may end up. */
const OFF_ROAD_M = 4;

export function createStanding(
  halfWidthM: number,
  halfLengthM: number,
  { host, haptics, clang, others }: StandingHooks,
): Standing {
  let how: How = 'car';
  let homeX = Infinity;
  let homeZ = Infinity;
  let jolt = 0;
  const touch: Touch = { gapM: 0, nx: 0, nz: 0 };
  const theirs = { x: 0, z: 0, headingRad: 0, halfWidthM: 0, halfLengthM: 0 };
  const next = { x: 0, z: 0, headingRad: 0, halfWidthM, halfLengthM };
  const size = Object.freeze({ halfWidthM, halfLengthM });
  const heightAt = (x: number, z: number): number => host.wheelAt?.(x, z) ?? host.streetAt(x, z);

  const isByRoad = (x: number, z: number): boolean => {
    if (host.isRoad(x, z) !== false) return true;
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      if (host.isRoad(x + Math.sin(angle) * OFF_ROAD_M, z + Math.cos(angle) * OFF_ROAD_M) === true)
        return true;
    }
    return false;
  };

  /** One that is only drawn: nothing else in the game looks after where it goes. */
  function pushDrawn(car: Car, dx: number, dz: number, turnRad: number): boolean {
    const wanted = {
      x: car.x + dx,
      z: car.z + dz,
      headingRad: car.headingRad + turnRad,
      speedMps: 0,
    };
    const { x, z, headingRad } = resolveCarCollision(
      wanted,
      size,
      host.footprintsNear(wanted.x, wanted.z, halfLengthM + 1),
    );
    next.x = x;
    next.z = z;
    next.headingRad = headingRad;
    for (const other of others()) {
      if (other === car || Math.hypot(other.x - x, other.z - z) > 14) continue;
      theirs.x = other.x;
      theirs.z = other.z;
      theirs.headingRad = other.headingRad;
      theirs.halfWidthM = other.spec.widthM / 2;
      theirs.halfLengthM = other.spec.lengthM / 2;
      gapBetween(next, theirs, touch);
      const afterM = touch.gapM;
      gapBetween(it, theirs, touch);
      if (afterM < 0 && afterM < touch.gapM) return false;
    }
    const fx = Math.sin(headingRad) * (car.spec.wheelBaseM / 2);
    const fz = Math.cos(headingRad) * (car.spec.wheelBaseM / 2);
    const front = heightAt(x + fx, z + fz);
    const back = heightAt(x - fx, z - fz);
    const rise = front - back;
    const steepest = car.spec.wheelBaseM * 0.4;
    if (Math.abs((front + back) / 2 - car.y) > STEP_M || Math.abs(rise) > steepest) return false;
    if (!isByRoad(x, z)) return false;
    car.x = x;
    car.z = z;
    car.y = (front + back) / 2;
    car.headingRad = headingRad;
    car.pitchRad = -Math.atan(rise / car.spec.wheelBaseM);
    return true;
  }

  const it = {
    x: 0,
    z: 0,
    headingRad: 0,
    halfWidthM,
    halfLengthM,
    speedMps: 0,
    isDriven: false,
    by: null as number | null,
    defeats: 0,

    see(x: number, z: number, headingRad: number, speedMps: number, by: How): void {
      if (Math.hypot(x - it.x, z - it.z) > DRIVEN_M || homeX === Infinity || speedMps > 1.5) {
        homeX = x;
        homeZ = z;
        it.defeats = 0;
      }
      it.x = x;
      it.z = z;
      it.headingRad = headingRad;
      it.speedMps = speedMps;
      how = by;
      it.isDriven = by === 'ride';
    },

    push(dx: number, dz: number, turnRad: number): boolean {
      const toX = it.x + dx;
      const toZ = it.z + dz;
      const awayM = Math.hypot(toX - homeX, toZ - homeZ);
      if (awayM > MOST_AWAY_M && awayM > Math.hypot(it.x - homeX, it.z - homeZ)) return false;
      const asked = Math.hypot(dx, dz);
      const wasX = it.x;
      const wasZ = it.z;
      if (typeof how === 'string') {
        const now = host.push?.(how, dx, dz, turnRad, jolt) ?? null;
        if (now === null) return false;
        it.x = now.x;
        it.z = now.z;
        it.headingRad = now.headingRad;
      } else {
        if (!pushDrawn(how, dx, dz, turnRad)) return false;
        how.rollRad += jolt;
        it.x = how.x;
        it.z = how.z;
        it.headingRad = how.headingRad;
      }
      jolt = 0;
      const went = asked < 1e-6 ? 1 : ((it.x - wasX) * dx + (it.z - wasZ) * dz) / (asked * asked);
      return went > 0.4;
    },

    hit(kind: Car['kind'], x: number, z: number, closingMps: number): void {
      clang(x, z, closingMps);
      jolt = (isLarge(kind) ? 0.07 : 0.045) * Math.min(1, closingMps / 2.5);
      if (how === 'ride') haptics.crash(Math.min(14, closingMps * (isLarge(kind) ? 3.4 : 2.4)));
    },
  };
  return it;
}
