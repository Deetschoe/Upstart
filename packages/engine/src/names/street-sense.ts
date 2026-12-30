/**
 * Which street somebody is on, said the way a passenger would: not one name at every corner, but
 * the street he is following, until he has turned into another.
 */

import type { Corner, Street, StreetBook, StreetNear, StreetSize } from './street-book.js';

export interface Whereabouts {
  /** The street, or null in a park, on a square or in the middle of nowhere. */
  readonly street: Street | null;
  /** The nearest street that crosses it. */
  readonly cross: Street | null;
  /** Where one is, off the streets. */
  readonly place: string | null;
}

export interface SenseInput {
  readonly x: number;
  readonly z: number;
  /** Unit vector the way one looks or drives. */
  readonly lookX: number;
  readonly lookZ: number;
  readonly speedMps: number;
  readonly riding: boolean;
  /** Up on a freeway, or under one. Left out where there is none, or it lies on the ground. */
  readonly level?: 'up' | 'under' | null;
  readonly deltaS: number;
}

export interface StreetSense {
  /** The same object as before when nothing has changed. */
  update(input: SenseInput): Whereabouts;
  /** Somebody was put down somewhere else. */
  reset(): void;
}

/** From the middle of a street to the house fronts, by how wide the city says it is. */
const REACH_M: Readonly<Record<StreetSize, number>> = Object.freeze({
  1: 20,
  2: 20,
  3: 17,
  4: 14,
  5: 12,
  6: 8,
});
/** In a yard, on a car park: the street next to it is still the answer. */
const FAR_REACH_M = 90;
/** How long another street has to be the better answer before it is given. */
const TURN_S = 0.5;
const TURN_RIDING_S = 0.35;
/** Faster than this one goes along a street and does not stand on it. */
const ALONG_MPS = 6;
/** Cosine of the most that one drives across the street one is on. */
const ALONG = 0.7;
/**
 * A freeway runs over streets. Whoever did not drive onto it is below, on the nearest of them: this
 * is more than any street within reach can be away.
 */
const UNDER_M = FAR_REACH_M + 20;
/**
 * 13th Street lies right under 101 and Iowa beside 280, and the model has both on the ground. With a
 * street this near that goes the same way, a car has to have come along the freeway to be on it.
 */
const BESIDE_M = 14;
const SAME_WAY = 0.9;
/** Nobody in a yard says he is on the freeway behind it. */
const FREEWAY_REACH_M = 30;
/** How much nearer another corner has to be to be the next one. */
const CORNER_SLACK_M = 12;
const AHEAD_M = 25;
/** Somebody who has moved this far between two frames did not walk. */
const JUMP_M = 60;
const LOOK_EVERY_S = 0.12;

const NOWHERE: Whereabouts = Object.freeze({ street: null, cross: null, place: null });

/** Whether somebody who drives along a freeway may as well be on the street under it. */
function isBesideStreet(freeway: StreetNear, nears: readonly StreetNear[]): boolean {
  return nears.some(
    (near) =>
      !near.street.isFreeway &&
      near.distanceM < BESIDE_M &&
      Math.abs(near.dirX * freeway.dirX + near.dirZ * freeway.dirZ) > SAME_WAY,
  );
}

function badness(
  near: StreetNear,
  nears: readonly StreetNear[],
  input: SenseInput,
  was: Street | null,
): number {
  const along = Math.abs(near.dirX * input.lookX + near.dirZ * input.lookZ);
  const fast = input.speedMps > ALONG_MPS;
  let bad = near.distanceM - REACH_M[near.size];
  // Standing still in its traffic is being on it as well.
  const isUp = (): boolean =>
    input.riding &&
    (near.street === was || (fast && along > ALONG && !isBesideStreet(near, nears)));
  const { level = null } = input;
  const isOther =
    level === null
      ? near.street.isFreeway && !isUp()
      : near.street.isFreeway !== (level === 'up');
  if (isOther) bad += UNDER_M;
  // Driving over a crossing, the street one crosses is nearer for a moment.
  if (fast && along < ALONG) bad += 30;
  return bad;
}

function nearestCross(book: StreetBook, street: Street, input: SenseInput, was: Street | null) {
  let best: Street | null = null;
  let bestM = Infinity;
  let wasM = Infinity;
  const crossOf = ({ arms }: Corner): Street | null => {
    // The one that says most about where on the street this is: the widest of the others.
    for (const arm of arms) if (arm.street !== street) return arm.street;
    return null;
  };
  for (const corner of book.cornersNear(input.x, input.z, 260)) {
    if (!corner.arms.some((arm) => arm.street === street)) continue;
    const cross = crossOf(corner);
    if (cross === null) continue;
    const dx = corner.x - input.x;
    const dz = corner.z - input.z;
    const ahead = dx * input.lookX + dz * input.lookZ > 0 ? AHEAD_M : 0;
    const distanceM = Math.hypot(dx, dz) - ahead;
    if (cross === was) wasM = Math.min(wasM, distanceM);
    if (distanceM >= bestM) continue;
    best = cross;
    bestM = distanceM;
  }
  return was !== null && wasM < bestM + CORNER_SLACK_M ? was : best;
}

export function createStreetSense(book: StreetBook): StreetSense {
  let now: Whereabouts = NOWHERE;
  let started = false;
  let lastX = 0;
  let lastZ = 0;
  let sinceLookS = 0;
  /** What would be said instead, and for how long it has been the better answer. */
  let next: Street | string | null = null;
  let nextS = 0;

  const say = (street: Street | null, cross: Street | null, place: string | null): void => {
    if (street === now.street && cross === now.cross && place === now.place) return;
    now = Object.freeze({ street, cross, place });
  };

  return {
    update(input): Whereabouts {
      const jumped = Math.hypot(input.x - lastX, input.z - lastZ) > JUMP_M;
      lastX = input.x;
      lastZ = input.z;
      if (!started || jumped) {
        now = NOWHERE;
        next = null;
        nextS = 0;
        sinceLookS = LOOK_EVERY_S;
      }
      const atOnce = !started || jumped;
      started = true;
      sinceLookS += input.deltaS;
      if (sinceLookS < LOOK_EVERY_S) return now;
      const passedS = sinceLookS;
      sinceLookS = 0;

      const nears = book.near(input.x, input.z, FAR_REACH_M);
      const isUp = input.level === 'up';
      const isFreeway = ({ street, distanceM }: StreetNear): boolean =>
        street.isFreeway && distanceM <= FREEWAY_REACH_M;
      // The book leaves out the ramps between two of them.
      if (isUp && now.street?.isFreeway === true && !nears.some(isFreeway)) return now;
      let best: StreetNear | null = null;
      let bestBad = Infinity;
      let nowBad = Infinity;
      for (const near of nears) {
        if (near.street.isFreeway && near.distanceM > FREEWAY_REACH_M) continue;
        const bad = badness(near, nears, input, now.street);
        if (near.street === now.street) nowBad = bad;
        if (bad >= bestBad) continue;
        best = near;
        bestBad = bad;
      }

      // On a path through a park the park is the answer, but not on the pavement round it.
      const place = bestBad > 0 && !isUp ? book.placeAt(input.x, input.z) : null;
      const answer: Street | string | null = place ?? best?.street ?? null;
      const said: Street | string | null = now.place ?? now.street;
      if (answer === said) {
        next = null;
        nextS = 0;
      } else if (now.street !== null && place === null && nowBad < 1 && !atOnce) {
        // Still between the houses of the street one came along: crossing another is not turning
        // into it. Turning is, and that shows in the way one goes.
        const mine = nears.find(({ street }) => street === now.street);
        const other = best;
        const turned =
          mine !== undefined &&
          other !== null &&
          Math.abs(other.dirX * input.lookX + other.dirZ * input.lookZ) > 0.87 &&
          mine.distanceM > other.distanceM + 4;
        if (!turned) {
          next = null;
          nextS = 0;
        } else {
          nextS = next === answer ? nextS + passedS : 0;
          next = answer;
        }
      } else {
        nextS = next === answer ? nextS + passedS : 0;
        next = answer;
      }

      const waitS = input.riding ? TURN_RIDING_S : TURN_S;
      const settled = answer === said || atOnce || said === null || nextS >= waitS;
      if (settled && answer !== said) {
        next = null;
        nextS = 0;
      }
      const street = settled ? (typeof answer === 'string' ? null : answer) : now.street;
      const at = settled ? place : now.place;
      const cross =
        street === null || street.isFreeway
          ? null
          : nearestCross(book, street, input, street === now.street ? now.cross : null);
      say(street, cross, at);
      return now;
    },
    reset(): void {
      started = false;
      now = NOWHERE;
    },
  };
}
