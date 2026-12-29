/**
 * The blink of dark in a doorway, while the street is swapped for a room or back.
 *
 * It is a cut in the picture and not a thing in the world, so slowed time does not stretch it.
 */

import { SLOW_LOOK } from '../render/slow-look.js';

const DOWN_S = 0.22;
/** Two frames: long enough for the first picture of the room to be drawn unseen. */
const DARK_S = 0.06;
const UP_S = 0.25;

export interface DoorFade {
  /** Going dark or dark. Lifting does not count: the player is there and can move. */
  readonly busy: boolean;
  /** Goes dark, calls `atDark` once, and comes back. It stays dark until `isReady` says so. */
  run(atDark: () => void, isReady?: () => boolean): void;
  /** Forgets what was to happen in the dark. The dark itself still lifts by itself. */
  forget(): void;
  /** True on the frame `atDark` was called. */
  step(deltaS: number): boolean;
  dispose(): void;
}

export function createDoorFade(container: HTMLElement): DoorFade {
  const cover = document.createElement('div');
  cover.style.cssText =
    'position:absolute;inset:0;z-index:58;display:none;' + 'background:#10141b;pointer-events:none';
  container.append(cover);
  let atS = Number.POSITIVE_INFINITY;
  let act: (() => void) | null = null;
  let mayAct: () => boolean = () => true;

  return {
    get busy(): boolean {
      return atS < DOWN_S + DARK_S;
    },
    run(atDark, isReady = () => true): void {
      // Straight back through the same door: from however dark it still is, without a flash.
      const dark = cover.style.display === 'none' ? 0 : Number(cover.style.opacity);
      cover.style.opacity = String(dark);
      cover.style.display = 'block';
      atS = dark * DOWN_S;
      act = atDark;
      mayAct = isReady;
    },
    forget(): void {
      act = null;
    },
    step(deltaS): boolean {
      if (atS === Number.POSITIVE_INFINITY) return false;
      // A long frame is usually the one that built the room. It does not get to skip the dark.
      atS += Math.min(deltaS / SLOW_LOOK.pace, 0.05);
      if (act !== null && atS >= DOWN_S && !mayAct()) atS = DOWN_S - 0.001;
      const up = (atS - DOWN_S - DARK_S) / UP_S;
      cover.style.opacity = String(Math.min(1, atS / DOWN_S, 1 - up));
      if (up >= 1) {
        cover.style.display = 'none';
        atS = Number.POSITIVE_INFINITY;
      }
      if (atS < DOWN_S || act === null) return false;
      const now = act;
      act = null;
      now();
      return true;
    },
    dispose(): void {
      cover.remove();
    },
  };
}
