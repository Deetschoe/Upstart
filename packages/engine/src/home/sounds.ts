/** The small sounds of coming home and going to sleep, made of the same notes as the phone's. */

import { playNotes, type PhoneNote } from '../audio/phone-sound.js';

const wood = (atS: number, hz: number, longS: number, gain: number, toHz?: number): PhoneNote => ({
  of: 'wood',
  atS,
  hz,
  longS,
  gain,
  ...(toHz === undefined ? {} : { toHz }),
});
const bell = (atS: number, hz: number, longS: number, gain: number, toHz?: number): PhoneNote => ({
  ...wood(atS, hz, longS, gain, toHz),
  of: 'bell',
});
const air = (atS: number, hz: number, toHz: number, longS: number, gain: number): PhoneNote => ({
  ...wood(atS, hz, longS, gain, toHz),
  of: 'air',
});

const SOUNDS = Object.freeze({
  /** A steel key on a spring: down, and up again. */
  key: [wood(0, 1480, 0.018, 0.1), wood(0.045, 2100, 0.012, 0.035)],
  /** Not angry. Just no. */
  wrong: [bell(0, 131, 0.16, 0.17), bell(0.2, 117, 0.24, 0.17)],
  /** The bolt goes back, and the door comes loose in its frame. */
  unlock: [
    bell(0, 1568, 0.12, 0.05),
    wood(0.09, 150, 0.08, 0.32, 92),
    wood(0.13, 860, 0.03, 0.14),
    air(0.24, 420, 190, 0.3, 0.07),
  ],
  /** The door at the top of the stairs, which has a bolt and nothing else. */
  door: [wood(0, 420, 0.03, 0.16), wood(0.06, 128, 0.09, 0.26, 84)],
  /** The one to the bathroom: a latch, and hinges that somebody means to oil. */
  bathDoor: [
    wood(0, 940, 0.02, 0.07),
    wood(0.05, 310, 0.16, 0.035, 390),
    wood(0.22, 380, 0.14, 0.022, 340),
  ],
  /** Springs, and then the blanket. */
  bed: [
    wood(0, 210, 0.12, 0.1, 260),
    wood(0.17, 250, 0.1, 0.07, 205),
    air(0.35, 700, 300, 0.55, 0.09),
  ],
  /** Four notes that do not quite end, and somebody breathing. */
  dream: [
    bell(0, 392, 1.5, 0.05),
    bell(0.42, 587, 1.5, 0.045),
    bell(0.84, 494, 1.6, 0.045),
    bell(1.3, 880, 2.1, 0.035, 872),
    air(0.2, 260, 520, 0.9, 0.05),
    air(1.35, 520, 230, 1.1, 0.05),
  ],
  /** Light on the ceiling. */
  morning: [bell(0, 784, 0.7, 0.04), bell(0.16, 1175, 1.1, 0.04)],
});

export type HomeSound = keyof typeof SOUNDS;

export const playHomeSound = (name: HomeSound): void => {
  playNotes(SOUNDS[name]);
};
