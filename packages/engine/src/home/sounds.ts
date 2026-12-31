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
  /** A knife through something and on to the board, and the same with less under it. */
  chop: [air(0, 3400, 1500, 0.03, 0.05), wood(0.025, 510, 0.035, 0.2, 380)],
  chopped: [
    air(0, 3400, 1500, 0.03, 0.05),
    wood(0.025, 560, 0.03, 0.18, 410),
    wood(0.1, 760, 0.02, 0.07),
  ],
  /** A wooden spoon once round the pot. */
  stir: [wood(0, 340, 0.05, 0.07, 300), air(0.03, 620, 980, 0.2, 0.05), wood(0.2, 390, 0.04, 0.05)],
  /** Something wet goes into something hot. */
  sizzle: [
    air(0, 5200, 4200, 0.9, 0.05),
    air(0.12, 3800, 5400, 0.7, 0.035),
    air(0.5, 6100, 4600, 0.8, 0.025),
  ],
  /** The lid, lifted to see. */
  lid: [bell(0, 1245, 0.12, 0.03), air(0.02, 900, 2100, 0.25, 0.05), wood(0.3, 620, 0.03, 0.09)],
  /** Off the heat at the right moment, and at some other one. */
  perfect: [bell(0, 784, 0.35, 0.05), bell(0.1, 988, 0.35, 0.05), bell(0.2, 1319, 0.8, 0.055)],
  served: [wood(0, 480, 0.04, 0.12), bell(0.05, 784, 0.4, 0.04)],
  bite: [wood(0, 900, 0.02, 0.06), wood(0.06, 240, 0.05, 0.1, 180)],
  /** The needle goes down, or comes up. */
  needle: [
    wood(0, 190, 0.05, 0.12),
    air(0.05, 1800, 2600, 0.16, 0.03),
    wood(0.2, 1250, 0.012, 0.05),
  ],
  /** Light on the ceiling. */
  morning: [bell(0, 784, 0.7, 0.04), bell(0.16, 1175, 1.1, 0.04)],
});

export type HomeSound = keyof typeof SOUNDS;

export const playHomeSound = (name: HomeSound): void => {
  playNotes(SOUNDS[name]);
};
