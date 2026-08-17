/**
 * Double-tap `W` to fly fast, and keep flying fast until you let go of `W`.
 *
 * Pure timing, like `flight.ts` and `combat.ts`: the runtime feeds it the forward press, the
 * forward hold and whether the character is airborne, and acts on what comes back.
 *
 * ## Why the boost moved off `Shift`
 *
 * It was `Shift` held, which is a key you have to keep down for the three and a half minutes
 * it takes to cross San Francisco, and which every player already has under a finger for
 * something else — sprinting on the ground, the handbrake in the car. Moving it to a latch
 * frees `Shift` to be the one thing flight was still missing a comfortable key for, which is
 * *down*, and it puts both verbs where Minecraft's creative mode puts them. That is not
 * imitation for its own sake: it is the flight control scheme the most people have already
 * learned, and a gesture nobody has to be told about is worth more than a better one nobody
 * finds.
 *
 * ## Why releasing `W` drops it
 *
 * A latch that survived a stop would leave you crawling forward at 32 m/s the next time you
 * nudged the stick, in a city where a block is 100 m. Tying it to the key that is holding you
 * forward makes the fast state exactly as long as the journey it was engaged for, and makes
 * stopping — the thing you do when you have arrived — the way out of it.
 */

import { DOUBLE_TAP_S } from './flight.js';

export interface FlightBoost {
  readonly engaged: boolean;
  /**
   * @param forwardPressed The `W` press edge. Two inside {@link DOUBLE_TAP_S} engage.
   * @param forwardHeld `W` still down. Releasing it disengages.
   * @param flying Landing disengages, so a takeoff never begins already boosted.
   * @returns Whether the boost applies this frame.
   */
  step(elapsedS: number, forwardPressed: boolean, forwardHeld: boolean, flying: boolean): boolean;
  /** Forces it off and forgets a half-finished gesture. */
  cancel(): void;
}

export function createFlightBoost(): FlightBoost {
  let engaged = false;
  /** Negative infinity rather than 0, so a tap on the first frame cannot pair with it. */
  let lastTapS = Number.NEGATIVE_INFINITY;

  function reset(): boolean {
    engaged = false;
    lastTapS = Number.NEGATIVE_INFINITY;
    return false;
  }

  return {
    get engaged(): boolean {
      return engaged;
    },

    cancel(): void {
      reset();
    },

    step(
      elapsedS: number,
      forwardPressed: boolean,
      forwardHeld: boolean,
      flying: boolean,
    ): boolean {
      if (!flying) {
        return reset();
      }
      if (engaged) {
        // The hold is what keeps it, and only the hold. Checked before the press so that a
        // tap-tap-release-tap sequence re-engages from scratch rather than inheriting a
        // pairing from the journey before it.
        return forwardHeld ? true : reset();
      }
      if (!forwardPressed) {
        return false;
      }
      const paired = elapsedS - lastTapS <= DOUBLE_TAP_S;
      lastTapS = elapsedS;
      if (!paired) {
        return false;
      }
      // Spent, for the same reason `flight.ts` spends its own: three taps inside one window
      // would otherwise read as two overlapping pairs.
      lastTapS = Number.NEGATIVE_INFINITY;
      engaged = true;
      return true;
    },
  };
}
