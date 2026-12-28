/**
 * How a sea lion holds itself, whatever it is doing: a handful of numbers for each posture, that
 * glide from one to the next. No movement was ever recorded, and none looks quite like the last.
 */

import { isUp, periscope, turnTo, type Lion } from './lion-mind.js';

/** How it holds itself. All of it glides towards where it should be. */
export interface Hold {
  chest: number;
  neck: number;
  /** Of the head against the horizon. */
  head: number;
  bend: number;
  crane: number;
  roll: number;
  mouth: number;
  eye: number;
  /** 0 along the body, 1 the hand flat on the ground beside it. */
  prop: number;
  /** 0 trailing, 1 turned out to the sides, as they walk. */
  hind: number;
  /** One arm in the air. */
  wave: number;
  sway: number;
}
export const KEYS = [
  'chest',
  'neck',
  'head',
  'bend',
  'crane',
  'roll',
  'mouth',
  'eye',
  'prop',
  'hind',
  'wave',
  'sway',
] as const;

export const still = (): Hold => ({
  chest: 0,
  neck: 0,
  head: 0,
  bend: 0,
  crane: 0,
  roll: 0,
  mouth: 0,
  eye: 1,
  prop: 0,
  hind: 0,
  wave: 0,
  sway: 0,
});

/** What each of them wants its body to look like right now. */
export function posture(lion: Lion, nowS: number, to: Hold): number {
  Object.assign(to, STILL);
  const { act, actS, side, id } = lion;
  const slow = Math.sin(nowS * 0.7 + id * 1.9);
  let quick = 3.2;
  let up = 0;
  if (act === 'sleep') {
    to.eye = 0;
    to.bend = Math.sin(id * 3.1) * 0.55;
    to.crane = Math.sin(id * 5.3) * 0.6;
    to.head = -0.05;
    to.hind = 0.25 + 0.2 * Math.sin(id);
    to.prop = 0.12;
    // They dream.
    if (Math.sin(nowS * 0.31 + id * 2.7) > 0.93) to.wave = 0.12 + 0.12 * Math.sin(nowS * 11);
    quick = 1.6;
  } else if (act === 'side') {
    to.eye = Math.sin(nowS * 0.23 + id) > 0.8 ? 0.6 : 0;
    to.roll = side * 1.25;
    to.bend = Math.sin(id * 2.3) * 0.5;
    to.crane = -side * 0.25;
    to.wave = Math.max(0, 0.12 + 0.2 * slow);
    quick = 1.5;
  } else if (act === 'sit') {
    up = 0.75 + 0.12 * Math.sin(id * 4.1);
    to.crane = Math.sin(nowS * 0.45 + id * 2.2) * 0.7 + Math.sin(nowS * 0.17 + id) * 0.4;
    to.head = 0.1 + 0.18 * slow;
  } else if (act === 'bark') {
    const beat = Math.sin(actS * 9.5);
    up = 0.95 + 0.06 * Math.max(0, beat);
    to.head = 0.5 + 0.16 * beat;
    to.mouth = Math.max(0, beat);
    to.crane = Math.sin(nowS * 0.8 + id) * 0.35;
    quick = 9;
  } else if (act === 'stretch') {
    up = 1.15 * Math.sin(Math.min(1, actS / 1.2) * 1.57);
    to.head = 1.15;
    to.eye = 0.2;
    to.mouth = actS > 0.9 && actS < 1.9 ? 0.8 : 0.1;
    quick = 2.6;
  } else if (act === 'scratch') {
    up = 0.35;
    to.bend = side * 1.25;
    to.crane = side * 1.1;
    to.head = -0.25;
    to.wave = 0.9 + 0.22 * Math.sin(actS * 26);
    to.eye = 0.3;
    quick = 6;
  } else if (act === 'fight') {
    up = 0.95 + 0.12 * Math.sin(actS * 5.3 + id);
    to.head = 0.25 + 0.3 * Math.sin(actS * 6.1 + id * 1.7);
    to.mouth = 0.75 + 0.25 * Math.sin(actS * 13);
    to.crane = 0.45 * Math.sin(actS * 4.4 + id);
    to.bend = 0.2 * Math.sin(actS * 3.7 + id);
    quick = 10;
  } else if (act === 'shuffle' || act === 'slide') {
    const heave = Math.sin(actS * 7.4);
    up = 0.62 + 0.2 * heave;
    to.head = 0.05 - 0.15 * heave;
    to.sway = 0.1 * heave;
    to.hind = 0.9;
    quick = 9;
  } else if (act === 'shake') {
    up = 0.7;
    to.roll = Math.sin(actS * 34) * 0.28 * Math.max(0, 1 - actS / 1.1);
    to.crane = Math.sin(actS * 34 + 1.4) * 0.5 * Math.max(0, 1 - actS / 1.1);
    to.eye = actS < 1 ? 0 : 1;
    to.head = 0.2;
    quick = 22;
  } else if (act === 'climb') {
    up = 0.55;
    to.head = 0.3;
    to.prop = 1;
    quick = 6;
  } else if (act === 'leap') {
    to.wave = 0;
    to.sway = Math.sin(actS * 9) * 0.12;
    to.head = lion.pitch * 0.6;
    quick = 8;
  } else {
    // In the water: the head up to see and to breathe, the rest of it hidden.
    const isSeen = isUp(lion);
    // In no hurry it looks about; under way only the crown and the nose are out.
    const high = isSeen ? periscope(lion) : 0;
    to.chest = high * 0.85;
    to.neck = high * 0.95;
    to.head = isSeen ? 0.05 + 0.12 * slow : 0;
    to.crane = isSeen ? Math.sin(nowS * 0.6 + id) * 0.5 : 0;
    to.sway = Math.sin(nowS * 5 + id) * 0.1;
    to.bend = Math.sin(nowS * 2.4 + id) * 0.16;
    return 3;
  }
  if (up > 0) {
    to.chest = up * 0.92;
    to.neck = up * 0.5;
    to.prop = Math.min(1, up * 1.5);
    to.hind = Math.max(to.hind, 0.85);
  }
  if (lion.gaze !== null && act !== 'side' && act !== 'scratch' && act !== 'fight') {
    const wanted = turnTo(lion.yaw, Math.atan2(lion.gaze[0] - lion.x, lion.gaze[1] - lion.z));
    to.crane = Math.min(1.25, Math.max(-1.25, wanted));
    to.bend = Math.min(0.8, Math.max(-0.8, wanted * 0.35));
    to.eye = 1;
    if (act === 'sleep') {
      // Half an eye, and the chin off the boards.
      to.neck = 0.5;
      to.head = 0.25;
      to.eye = 0.7;
    }
  }
  if (to.eye > 0.5 && Math.sin(nowS * 1.3 + id * 7) > 0.985) to.eye = 0;
  return quick;
}
const STILL: Hold = Object.freeze(still());
