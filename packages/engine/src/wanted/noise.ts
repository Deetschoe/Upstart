/** What the police sound like: the one far off, the ones near, their radio, and the stars. */

import type { CueLoop } from '../audio/cue-player.js';
import type { Mixer } from '../audio/mixer.js';
import type { Car } from '../traffic/driving.js';
import { WANTED, type Phase } from './rules.js';

/** The nearest two. More is only louder. */
const MOST_SIRENS = 2;
const HEARD_M = 190;
/** From here on somebody has picked up the phone. */
const FAR_FROM_S = 7;
/** Once one is this near, it is that one that is heard. */
const FAR_UNTIL_M = 110;
const SQUAWK_EVERY_S = 9;

interface Siren {
  readonly car: Car;
  readonly loop: CueLoop;
}

export interface NoiseView {
  readonly deltaS: number;
  readonly phase: Phase;
  readonly sinceS: number;
  readonly cars: readonly Car[];
  readonly x: number;
  readonly z: number;
}

export interface Noise {
  update(view: NoiseView): void;
  /** Quiet, over this long. */
  hush(fadeS: number): void;
}

export function createNoise(mixer: Mixer, random: () => number): Noise {
  const sirens: Siren[] = [];
  let far: CueLoop | null = null;
  let squawkS = SQUAWK_EVERY_S;
  const near: Car[] = [];

  function hush(fadeS: number): void {
    for (const { loop } of sirens) loop.stop(fadeS);
    sirens.length = 0;
    far?.stop(fadeS);
    far = null;
  }

  return {
    hush,
    update({ deltaS, phase, sinceS, cars, x, z }): void {
      const away = (car: Car): number => Math.hypot(car.x - x, car.z - z);
      near.length = 0;
      for (const car of cars) if (car.hazardsS > 0 && away(car) < HEARD_M) near.push(car);
      near.sort((a, b) => away(a) - away(b));
      for (let i = sirens.length - 1; i >= 0; i -= 1) {
        const siren = sirens[i]!;
        // A little beyond the second, or two that are level would take turns all the time.
        const rank = near.indexOf(siren.car);
        const third = near[MOST_SIRENS - 1];
        const isKept =
          rank >= 0 &&
          (rank < MOST_SIRENS || third === undefined || away(siren.car) < away(third) + 12);
        if (isKept) {
          siren.loop.setAt(siren.car.x, siren.car.z);
          continue;
        }
        siren.loop.stop(0.6);
        sirens.splice(i, 1);
      }
      for (const car of near) {
        if (sirens.length >= MOST_SIRENS) break;
        if (sirens.some((siren) => siren.car === car)) continue;
        // Two that are not quite in tune are two cars.
        const rate = 0.965 + (Math.abs(car.id) % 4) * 0.022;
        sirens.push({ car, loop: mixer.cueLoop('siren', { at: car, rate, fadeInS: 0.7 }) });
      }

      const nearest = near[0];
      const isFar =
        phase !== 'clear' &&
        sinceS > FAR_FROM_S &&
        phase !== 'searching' &&
        (nearest === undefined || away(nearest) > FAR_UNTIL_M);
      if (isFar) {
        far ??= mixer.cueLoop('sirenFar', { fadeInS: 4 });
        const share = Math.min(1, (sinceS - FAR_FROM_S) / (WANTED.arriveS - FAR_FROM_S));
        far.setGain(0.25 + 0.75 * share);
      } else if (far !== null) {
        far.stop(2.5);
        far = null;
      }

      squawkS -= deltaS;
      if (squawkS > 0 || nearest === undefined || away(nearest) > 38) return;
      squawkS = SQUAWK_EVERY_S * (0.7 + random() * 0.9);
      mixer.cue('radioSquawk', { at: nearest });
    },
  };
}
