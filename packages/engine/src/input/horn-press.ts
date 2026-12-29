/**
 * What L3 amounts to at the wheel: the horn, unless it turns out to be half of L3 and R3 together.
 *
 * Two thumbs never land in the same frame, so the horn waits a moment for the other one. A tap
 * shorter than that still counts, on the frame it is let go. Once both have been down together the
 * press belongs to the pair, and L3 has to come up before it is a horn again.
 */

/** Longer than two thumbs are apart, shorter than anybody hears between a press and a horn. */
export const PAIR_MS = 70;

export interface HornPress {
  /** Once a frame. Whether the horn is asked for in this one. */
  read(isLeftDown: boolean, isRightDown: boolean): boolean;
  /** Forgets a press, for a button that only seems to have been let go. */
  reset(): void;
}

export function createHornPress(now: () => number): HornPress {
  let downAtMs: number | null = null;
  let isPair = false;

  return {
    read(isLeftDown, isRightDown): boolean {
      if (!isLeftDown) {
        const isTap = downAtMs !== null && !isPair && now() - downAtMs < PAIR_MS;
        downAtMs = null;
        isPair = false;
        return isTap;
      }
      downAtMs ??= now();
      if (isRightDown) isPair = true;
      return !isPair && now() - downAtMs >= PAIR_MS;
    },
    reset(): void {
      downAtMs = null;
      isPair = false;
    },
  };
}
