/**
 * What the drivers make of the player's horn.
 *
 * Whoever is right in front gets a move on, and gets annoyed. Often they say so, with a horn of
 * their own. It can put them halfway to losing their temper and no further: honking alone never
 * gets anybody rammed. A Waymore says sorry with its hazard lights.
 */

import type { Honk } from '../vehicle/horn.js';
import { canRam, isCalmOne, patienceOf } from './anger.js';
import type { Car } from './driving.js';

/** From the player's bumper, and to either side of the lane. */
const AHEAD_M = 24;
const LANE_M = 2.6;
const NEARBY_M = 26;
/** For how long somebody who was honked at drives as if they were late. */
export const PRESSED_S = 6;
/** What is left of a pause once somebody has honked. */
const WAKES_S = 0.35;
const HONK_ANGERS_S = 2;
/** Short of where they start to edge up to things. */
export const MOST_ANGERED = 0.5;
const SORRY_S = 1.6;
/** After an answer it is quiet for a bit. Two horns are a conversation, five are a noise. */
const ANSWER_EVERY_S = 2.4;

export interface Honked {
  /** @param isSpoken Whoever has orders of their own, like the taxi the player has called. */
  hear(honk: Honk, cars: readonly Car[], isSpoken: (car: Car) => boolean): void;
  /** @param answer Sounds the horn of that car. */
  update(deltaS: number, answer: (car: Car) => void): void;
  clear(): void;
}

/** The one the horn is meant for: next in the lane, and going the same way. */
export function meantBy(honk: Honk, cars: readonly Car[]): Car | null {
  const sin = Math.sin(honk.headingRad);
  const cos = Math.cos(honk.headingRad);
  let nearest: Car | null = null;
  let nearestM = AHEAD_M;
  for (const car of cars) {
    if (car.isTaken || car.isVacant || car.loose !== null) continue;
    const dx = car.x - honk.x;
    const dz = car.z - honk.z;
    const aheadM = dx * sin + dz * cos - honk.noseM - car.spec.lengthM / 2;
    if (aheadM < -1 || aheadM > nearestM || Math.abs(dx * cos - dz * sin) > LANE_M) continue;
    if (Math.cos(car.headingRad - honk.headingRad) < 0.5) continue;
    nearest = car;
    nearestM = aheadM;
  }
  return nearest;
}

export function createHonked(random: () => number): Honked {
  let answering: Car | null = null;
  let answerInS = 0;
  let quietS = 0;
  /** Honks that each of them has had. */
  const had = new WeakMap<Car, number>();

  const answerWith = (car: Car): void => {
    if (answering !== null || quietS > 0) return;
    answering = car;
    answerInS = 0.45 + random() * 0.8;
  };

  return {
    hear(honk, cars, isSpoken) {
      if (honk.isBell) return;
      const car = meantBy(honk, cars);
      if (car === null || isSpoken(car)) {
        // Meant for nobody in particular. Now and then somebody joins in all the same.
        if (honk.nth === 0 && random() > 0.3) return;
        const others = cars.filter(
          (one) =>
            one.kind !== 'waymore' &&
            !one.isTaken &&
            !one.isVacant &&
            one.loose === null &&
            !isSpoken(one) &&
            Math.hypot(one.x - honk.x, one.z - honk.z) < NEARBY_M,
        );
        const other = others[Math.floor(random() * others.length)];
        if (other !== undefined) answerWith(other);
        return;
      }
      const times = (had.get(car) ?? 0) + 1;
      had.set(car, times);
      if (car.kind === 'waymore') {
        // It is going as fast as it means to. But it did hear.
        if (car.speedMps < 1) car.hazardsS = Math.max(car.hazardsS, SORRY_S);
        return;
      }
      car.pauseS = Math.min(car.pauseS, WAKES_S);
      car.pressedS = PRESSED_S;
      if (canRam(car) && !isCalmOne(car.id)) {
        const most = patienceOf(car.id) * MOST_ANGERED;
        if (car.angerS < most) car.angerS = Math.min(most, car.angerS + HONK_ANGERS_S);
      }
      if (random() < (times > 1 ? 0.8 : 0.4)) answerWith(car);
    },

    update(deltaS, answer) {
      quietS = Math.max(0, quietS - deltaS);
      if (answering === null) return;
      answerInS -= deltaS;
      if (answerInS > 0) return;
      const car = answering;
      answering = null;
      quietS = ANSWER_EVERY_S;
      if (!car.done && !car.isTaken && car.loose === null) answer(car);
    },

    clear() {
      answering = null;
    },
  };
}
