/**
 * A button that has to be held for something to happen.
 *
 * For what cannot be taken back and must not come from a knee on the keyboard: the press has to
 * begin while it is on offer, and letting go early undoes it.
 */

export interface Hold {
  /** `0`–`1`, for the gauge. */
  readonly share: number;
  /** True once, on the frame it has been held for long enough. */
  step(isOffered: boolean, isDown: boolean, deltaS: number): boolean;
}

export function createHold(needS: number): Hold {
  let heldS = 0;
  /** Down since before the offer, or since it last fired. Has to come up first. */
  let isStale = true;

  return {
    get share() {
      return Math.min(1, heldS / needS);
    },
    step(isOffered, isDown, deltaS) {
      if (!isOffered || !isDown) {
        heldS = 0;
        isStale = isDown;
        return false;
      }
      if (isStale) return false;
      heldS += deltaS;
      if (heldS < needS) return false;
      heldS = 0;
      isStale = true;
      return true;
    },
  };
}
