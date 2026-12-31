/**
 * The map that was asked for in the blink of dark between two places. Nobody can see that a key is
 * not listened to just then, so it opens as soon as there is light again.
 */

export interface MapWish {
  /** Whether to press the map's button this frame, given what was pressed and whether it is dark. */
  step(isPressed: boolean, isDark: boolean): boolean;
  /** It was open when the player was taken away. */
  keep(): void;
}

export function createMapWish(): MapWish {
  let isWished = false;
  return {
    step(isPressed, isDark): boolean {
      if (isDark) {
        if (isPressed) isWished = !isWished;
        return false;
      }
      // Pressed again on the very frame it would have opened, it stays shut.
      const is = isWished !== isPressed;
      isWished = false;
      return is;
    },
    keep(): void {
      isWished = true;
    },
  };
}
