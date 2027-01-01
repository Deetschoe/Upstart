/**
 * The few things nobody would guess: that the character can fly, how to come down again, that the
 * view behind is one button away, and that time can be slowed. The phone needs none: it is on the
 * item bar with its key.
 *
 * Each is a key and a small picture of what it does. It is shown at the moment it is of use, not
 * all at once at the start, and only a time or two in all, see {@link TIMES}: after that the player
 * knows, or has the Controls page in the menu.
 */

import type { PadLabels } from '../input/gamepad.js';
import { isTouchLabels } from '../ui/touch-labels.js';
import { key, picture } from './prompt-text.js';

export type ControlHint = 'fly' | 'flying' | 'drive' | 'lookBack' | 'slowTime';

export const HINTS_KEY = 'upstart.hints';
const TIMES: Readonly<Record<ControlHint, number>> = Object.freeze({
  fly: 2,
  flying: 2,
  drive: 1,
  lookBack: 2,
  slowTime: 1,
});

type HintStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface ControlHints {
  /** The prompt to show, or `null` once this one has been seen often enough. Counts it. */
  take(hint: ControlHint, pad: PadLabels | null): string | null;
  /** They have done it by themselves, so it is not news to them any more. */
  learnt(hint: ControlHint): void;
}

/** The cap is the very picture on the button, so a second drawing of it would say nothing. */
const TOUCH_HINTS: Readonly<Record<ControlHint, string>> = Object.freeze({
  fly: `${key('touch:fly')}Fly`,
  flying: `${key('touch:descend')}Come down ${key('touch:dash')}Go fast`,
  drive: `Hold ${key('touch:gas')}Drive ${key('touch:brake')}Stop, go back`,
  lookBack: `Hold ${key('touch:lookBack')}Look behind`,
  slowTime: `${key('touch:slowTime')}Slow time`,
});

export function drawHint(hint: ControlHint, pad: PadLabels | null): string {
  if (isTouchLabels(pad)) return TOUCH_HINTS[hint];
  switch (hint) {
    case 'fly': {
      const jump = key(pad?.south ?? 'Space');
      return `${jump}${jump}${picture('fly', 'fly')}`;
    }
    case 'flying': {
      const ahead = pad === null ? key('W') : key(pad.leftStick);
      return `${key(pad?.leftTrigger ?? 'Shift')}${picture('land', 'come down')}${ahead}${ahead}${picture('boost', 'go fast')}`;
    }
    // Only fingers are told, see the runtime: this is for a keyboard picked up while it is shown.
    case 'drive':
      return pad === null
        ? `Hold${key('W')}Drive ${key('S')}Stop, go back`
        : `Hold${key(pad.rightTrigger)}Drive ${key(pad.leftTrigger)}Stop, go back`;
    case 'lookBack':
      return `Hold${key(pad?.rightStickPress ?? 'Z')}${picture('behind', 'look behind')}`;
    case 'slowTime': {
      const both =
        pad === null ? key('F') : `${key(pad.leftStickPress)}+${key(pad.rightStickPress)}`;
      return `${both}${picture('slow', 'slow time down')}`;
    }
  }
}

function readCounts(storage: HintStorage | null): Record<string, number> {
  try {
    const kept: unknown = JSON.parse(storage?.getItem(HINTS_KEY) ?? '{}');
    if (typeof kept !== 'object' || kept === null) return {};
    return Object.fromEntries(
      Object.entries(kept).filter((entry): entry is [string, number] => Number.isFinite(entry[1])),
    );
  } catch {
    // Blocked storage, or something that is not ours. Then they are counted for this visit only.
    return {};
  }
}

export function createControlHints(storage: HintStorage | null): ControlHints {
  const counts = readCounts(storage);
  function count(hint: ControlHint, times: number): void {
    counts[hint] = times;
    try {
      storage?.setItem(HINTS_KEY, JSON.stringify(counts));
    } catch {
      // Full or blocked. The count above still holds until the page is closed.
    }
  }
  return {
    take(hint, pad): string | null {
      const seen = counts[hint] ?? 0;
      if (seen >= TIMES[hint]) return null;
      count(hint, seen + 1);
      return drawHint(hint, pad);
    },
    learnt(hint): void {
      if ((counts[hint] ?? 0) < TIMES[hint]) count(hint, TIMES[hint]);
    },
  };
}
