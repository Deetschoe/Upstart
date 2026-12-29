/**
 * A trigger read as a button.
 *
 * It travels, so one threshold is not enough: a finger resting on the edge of it would press it
 * again and again. It counts as pulled past the middle, and as let go only when it is nearly out.
 */

const PULLED = 0.5;
const LET_GO = 0.3;

export interface TriggerPull {
  /** Once a frame, 0 to 1. True on the one frame it is pulled. */
  step(value: number): boolean;
  /** What is down now is not a new pull. Also how it starts. */
  hold(): void;
}

export function createTriggerPull(): TriggerPull {
  let isDown = true;
  return {
    step(value) {
      const wasDown = isDown;
      isDown = value > (wasDown ? LET_GO : PULLED);
      return isDown && !wasDown;
    },
    hold() {
      isDown = true;
    },
  };
}
