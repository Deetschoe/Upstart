/**
 * Double-tap `Space` to take off, double-tap again to come down.
 *
 * Pure timing, like `combat.ts` and for the same reason: this is the part with rules in it,
 * and rules are what is worth testing. No scene, no controller, no animator — the runtime
 * feeds it the jump edge and the mode's permission and acts on what comes back.
 *
 * ## Why the first tap still jumps
 *
 * It would be tidier to swallow the first tap until the gesture resolves, and it would be
 * wrong. A jump that waits 300 ms to find out whether it was really a jump is a jump that
 * feels broken, and the player takes far more of them than they take flights. So the first
 * tap is an ordinary jump, always, and the second tap converts the hop that is already in
 * the air into flight. That is also how it reads on screen — you jump, and then you keep
 * going up — which is what makes the gesture legible without a tutorial.
 *
 * Nothing here has to suppress the second tap's jump either. By the time it arrives the
 * character is airborne, and the controller already refuses a mid-air jump.
 *
 * ## Why this is not in `gamemode.ts`
 *
 * Creative grants *permission* to fly. It is not the same statement as "is flying right
 * now", and folding them together is what the first version did: entering creative put the
 * character permanently in the air, so there was no way to walk around in it. A mode is a
 * standing rule; flight is a thing you are currently doing.
 */

/**
 * How close together two taps must be, seconds.
 *
 * 300 ms is the usual double-click threshold and is what a player's hands already expect.
 * Shorter and the gesture starts failing for people who do not mash; longer and a rhythm of
 * ordinary hops up a staircase starts taking off by itself.
 */
export const DOUBLE_TAP_S = 0.3;

export interface FlightStep {
  readonly flying: boolean;
  /** True on the single frame flight begins, so the caller can start the clip once. */
  readonly entered: boolean;
  /** True on the single frame flight ends, however it ended. */
  readonly exited: boolean;
}

export interface Flight {
  /**
   * @param jumpPressed The press edge, not the held state — a held key is ascent, not a tap.
   * @param mayFly Whether the current game mode permits it. Losing permission lands you.
   */
  step(elapsedS: number, jumpPressed: boolean, mayFly: boolean): FlightStep;
  /**
   * Puts the character in the air without a gesture, for a world that is entered mid-flight
   * — `/sf` drops you 250 m over San Francisco and there is nothing under you to jump off.
   *
   * The next `step` reports `entered`, exactly as a double-tap would. Without that latch the
   * caller has to start the flying clip itself, and the one place it would matter is the one
   * where it is easy to miss: the character model finishes loading after the command runs.
   */
  start(): void;
  /** Forces the character down and forgets any half-finished gesture. */
  cancel(): void;
  readonly flying: boolean;
}

const LEVEL: FlightStep = Object.freeze({ flying: false, entered: false, exited: false });
const AIRBORNE: FlightStep = Object.freeze({ flying: true, entered: false, exited: false });

export function createFlight(): Flight {
  let flying = false;
  /**
   * When the last tap landed. Starts at negative infinity rather than 0 so that a tap on the
   * very first frame cannot pair with the initial value and take off on its own.
   */
  let lastTapS = Number.NEGATIVE_INFINITY;
  /** A `start()` whose `entered` has not been reported yet. */
  let announcing = false;

  function stop(): FlightStep {
    const wasFlying = flying;
    flying = false;
    announcing = false;
    lastTapS = Number.NEGATIVE_INFINITY;
    return wasFlying ? { flying: false, entered: false, exited: true } : LEVEL;
  }

  return {
    get flying(): boolean {
      return flying;
    },

    start(): void {
      // Idempotent: two calls are one flight, and the second must not re-announce an entry
      // the caller has already started a clip for.
      if (!flying) {
        flying = true;
        announcing = true;
      }
      lastTapS = Number.NEGATIVE_INFINITY;
    },

    cancel(): void {
      flying = false;
      announcing = false;
      lastTapS = Number.NEGATIVE_INFINITY;
    },

    step(elapsedS: number, jumpPressed: boolean, mayFly: boolean): FlightStep {
      // Checked every frame rather than only on the mode change, so there is no way to be
      // left hovering in survival by any route — a command, a respawn, a future mode.
      if (!mayFly) {
        return stop();
      }
      if (announcing) {
        // Reported before the tap is read, so the frame a granted flight begins is the frame
        // its clip starts — the same contract the double-tap has.
        announcing = false;
        return { flying: true, entered: true, exited: false };
      }
      if (!jumpPressed) {
        return flying ? AIRBORNE : LEVEL;
      }

      const paired = elapsedS - lastTapS <= DOUBLE_TAP_S;
      lastTapS = elapsedS;
      if (!paired) {
        return flying ? AIRBORNE : LEVEL;
      }

      // A completed gesture is spent. Without this, three taps inside one window would read
      // as two overlapping pairs and toggle twice, so a mash would land you back where you
      // started — see the test.
      lastTapS = Number.NEGATIVE_INFINITY;
      if (flying) {
        return stop();
      }
      flying = true;
      return { flying: true, entered: true, exited: false };
    },
  };
}
