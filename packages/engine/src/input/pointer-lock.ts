/**
 * The captured mouse, asked about in a way a phone can answer.
 *
 * Safari on an iPhone has no pointer lock at all: `document.pointerLockElement` is `undefined`
 * there rather than `null`, and `document.exitPointerLock` is not a function. The DOM types say
 * otherwise, so a direct call compiles, works on every desk, and on a phone throws halfway
 * through opening a panel: the game has handed its controls to something that never appeared.
 * Lint keeps every other file away from the two.
 */

/** What holds the mouse, or null when nothing does or nothing can. */
export function pointerHolder(): Element | null {
  return document.pointerLockElement ?? null;
}

/** Gives the mouse back to the player. Does nothing when it is free already. */
export function releasePointer(): void {
  if (pointerHolder() !== null) document.exitPointerLock();
}
