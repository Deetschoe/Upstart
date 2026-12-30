/**
 * What pressing the sticks amounts to: L3 by itself, R3 by itself, or both at once.
 *
 * Two thumbs never land in the same frame, so either press may turn out to be half of a chord.
 * The chord wins: once it is known, neither stick means anything until it has been let go. Further
 * apart than {@link CHORD_MS} they are two buttons, and one may be held while the other is used.
 *
 * It knows no pad and no clock, only what is down and when, so that everybody who gives a stick a
 * meaning asks the same one.
 */

/** L3 and R3 this close together were pressed at once. Under {@link STICK_TAP_MS} on purpose. */
export const CHORD_MS = 200;
/**
 * L3 waits this long for the other thumb before it counts. Most chords are closer than this and
 * are never heard as a horn; a slower one cuts it off. Nobody notices the wait.
 */
export const LEFT_WAIT_MS = 70;
/**
 * R3 let go before this was a tap; still down after it, a look behind. Short enough that the
 * view answers the thumb, long enough that nobody taps slower.
 */
export const STICK_TAP_MS = 250;

/** What R3 amounts to this frame. */
export type StickClick = 'none' | 'tap' | 'hold';

export interface StickPresses {
  /** Both at once. True once, on the frame it is known. */
  readonly both: boolean;
  /**
   * L3 by itself, for as long as it is down. One let go within {@link LEFT_WAIT_MS} counts on the
   * frame it comes up, so that the shortest tap is not lost.
   */
  readonly left: boolean;
  /** R3 by itself: a tap on the frame it comes up, or held. */
  readonly right: StickClick;
}

export interface StickChord {
  /** Once a frame, with a clock that only goes forwards. */
  step(atMs: number, isLeftDown: boolean, isRightDown: boolean): StickPresses;
  /** What is down now belongs to something that has ended, and means nothing until let go. */
  reset(): void;
}

export function createStickChord(): StickChord {
  /** When each went down. `null` while it is up, or down and used up. */
  let leftAtMs: number | null = null;
  let rightAtMs: number | null = null;
  let wasLeftDown = false;
  let wasRightDown = false;

  return {
    step(atMs, isLeftDown, isRightDown): StickPresses {
      if (isLeftDown && !wasLeftDown) leftAtMs = atMs;
      if (isRightDown && !wasRightDown) rightAtMs = atMs;
      wasLeftDown = isLeftDown;
      wasRightDown = isRightDown;

      const both =
        isLeftDown &&
        isRightDown &&
        leftAtMs !== null &&
        rightAtMs !== null &&
        Math.abs(leftAtMs - rightAtMs) <= CHORD_MS;
      if (both) {
        leftAtMs = null;
        rightAtMs = null;
        return { both, left: false, right: 'none' };
      }

      const hasWaited = leftAtMs !== null && atMs - leftAtMs >= LEFT_WAIT_MS;
      const left = leftAtMs !== null && isLeftDown === hasWaited;
      if (!isLeftDown) leftAtMs = null;

      let right: StickClick = 'none';
      if (rightAtMs !== null) {
        const isLong = atMs - rightAtMs >= STICK_TAP_MS;
        if (isRightDown === isLong) right = isLong ? 'hold' : 'tap';
      }
      if (!isRightDown) rightAtMs = null;
      return { both, left, right };
    },

    reset(): void {
      leftAtMs = null;
      rightAtMs = null;
    },
  };
}
