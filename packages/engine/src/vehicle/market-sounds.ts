/** What old cars say for themselves, made of the same notes as the phone's. */

import { playNotes, type PhoneNote } from '../audio/phone-sound.js';

const wood = (atS: number, hz: number, longS: number, gain: number, toHz?: number): PhoneNote => ({
  of: 'wood',
  atS,
  hz,
  longS,
  gain,
  ...(toHz === undefined ? {} : { toHz }),
});
const bell = (atS: number, hz: number, longS: number, gain: number): PhoneNote => ({
  of: 'bell',
  atS,
  hz,
  longS,
  gain,
});

const SOUNDS = Object.freeze({
  /** Keys, thrown and caught. */
  keys: [
    bell(0, 3120, 0.12, 0.05),
    bell(0.05, 3710, 0.1, 0.04),
    bell(0.31, 2960, 0.14, 0.06),
    bell(0.36, 3480, 0.2, 0.04),
  ],
  /** Out of the exhaust, and once more. */
  cough: [
    wood(0, 92, 0.12, 0.42, 48),
    { ...wood(0.02, 420, 0.1, 0.14, 160), of: 'air' },
    wood(0.24, 104, 0.09, 0.3, 58),
    { ...wood(0.26, 520, 0.08, 0.1, 200), of: 'air' },
  ],
  /** Hydraulics nobody has oiled either. */
  hop: [{ ...wood(0, 700, 0.2, 0.1, 2300), of: 'air' }, wood(0.2, 78, 0.14, 0.4, 44)],
} satisfies Record<string, readonly PhoneNote[]>);

export function playMarketSound(name: keyof typeof SOUNDS): void {
  playNotes(SOUNDS[name]);
}
