/**
 * The few things nobody would guess: that the character can fly, how to come down again, that
 * there is a phone, and that the view behind is one button away.
 *
 * Each is a key and a small picture of what it does. It is shown at the moment it is of use, not
 * all at once at the start, and only {@link TIMES_EACH} times in all: after that the player knows,
 * or has the Controls page in the menu.
 */

import type { PadLabels } from '../input/gamepad.js';
import { key, picture } from './prompt-text.js';

export type ControlHint = 'phone' | 'fly' | 'flying' | 'lookBack';

export const HINTS_KEY = 'upstart.hints';
const TIMES_EACH = 2;

type HintStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface ControlHints {
  /** The prompt to show, or `null` once this one has been seen often enough. Counts it. */
  take(hint: ControlHint, pad: PadLabels | null): string | null;
}

function drawHint(hint: ControlHint, pad: PadLabels | null): string {
  switch (hint) {
    case 'phone':
      // A tap of the same button is the map, so on a controller the one word has to be there.
      return `${pad === null ? key('P') : `Hold${key(pad.create)}`}${picture('phone', 'phone')}`;
    case 'fly': {
      const jump = key(pad?.south ?? 'Space');
      return `${jump}${jump}${picture('fly', 'fly')}`;
    }
    case 'flying': {
      const ahead = pad === null ? key('W') : key(pad.leftStick);
      return `${key(pad?.leftTrigger ?? 'Shift')}${picture('land', 'come down')}${ahead}${ahead}${picture('boost', 'go fast')}`;
    }
    case 'lookBack':
      return `Hold${key(pad?.rightStickPress ?? 'Z')}${picture('behind', 'look behind')}`;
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
  return {
    take(hint, pad): string | null {
      const seen = counts[hint] ?? 0;
      if (seen >= TIMES_EACH) return null;
      counts[hint] = seen + 1;
      try {
        storage?.setItem(HINTS_KEY, JSON.stringify(counts));
      } catch {
        // Full or blocked. The count above still holds until the page is closed.
      }
      return drawHint(hint, pad);
    },
  };
}
