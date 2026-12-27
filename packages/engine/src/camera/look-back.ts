/**
 * Looking behind: a request that is held, and a moment that may or may not allow it.
 *
 * The request is `Z` or a held R3. A menu, a chat line or another window ends it, and it stays
 * ended until the button has been let go: a view that flipped again by itself as the menu
 * closed would be the camera doing something nobody had just asked for.
 */

export interface LookBack {
  /** Once a frame. @returns Whether to show what is behind. */
  step(wanted: boolean, allowed: boolean): boolean;
}

export function createLookBack(): LookBack {
  let isSpent = false;
  return {
    step(wanted, allowed): boolean {
      if (!wanted) {
        isSpent = false;
        return false;
      }
      isSpent ||= !allowed;
      return !isSpent;
    },
  };
}
