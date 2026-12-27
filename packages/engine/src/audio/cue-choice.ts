/**
 * Which take of a cue, whether at all, and how loud from where: the parts of playing one that
 * are decisions rather than Web Audio.
 */

import { clamp } from '../core/math.js';
import { CUES, type CueName } from './cues.js';

/** How far a cue's pitch wanders when it does not say. */
const VARY = 0.05;
/** Enough that two of the same are not the same, not enough to sound like a mistake. */
const VARY_GAIN = 0.12;
const RANGE_M = 45;
/** Everything inside this is at full level, or a sound at your feet would depend on inches. */
const NEAR_M = 2;
/** Never all the way over to one ear. */
const WIDEST = 0.7;

export interface CueChoice {
  readonly take: number;
  readonly rate: number;
  readonly gain: number;
}

export interface CuePicker {
  /** `null` when it was played so recently that this one is not wanted. */
  pick(name: CueName, nowS: number): CueChoice | null;
}

export function createCuePicker(random: () => number = Math.random): CuePicker {
  const last = new Map<CueName, { take: number; atS: number }>();
  return {
    pick(name, nowS) {
      const { takes, gapS = 0, vary = VARY } = CUES[name];
      const before = last.get(name);
      if (before !== undefined && nowS - before.atS < gapS) {
        return null;
      }
      let take = Math.min(takes - 1, Math.floor(random() * takes));
      if (before !== undefined && takes > 1) {
        // One of the others, each as likely.
        take = (before.take + 1 + Math.floor(random() * (takes - 1) * 0.9999)) % takes;
      }
      last.set(name, { take, atS: nowS });
      return {
        take,
        rate: 1 + (random() * 2 - 1) * vary,
        gain: 1 - random() * VARY_GAIN,
      };
    },
  };
}

export interface Listener {
  readonly x: number;
  readonly z: number;
  /** The way the ears face, a unit vector on the ground. */
  readonly forwardX: number;
  readonly forwardZ: number;
}

export interface Placed {
  readonly gain: number;
  /** `-1` left to `1` right. */
  readonly pan: number;
}

/** @returns Gain zero past the edge of earshot. */
export function placeCue(
  name: CueName,
  at: { readonly x: number; readonly z: number },
  ear: Listener,
): Placed {
  const rangeM = CUES[name].rangeM ?? RANGE_M;
  const dx = at.x - ear.x;
  const dz = at.z - ear.z;
  const awayM = Math.hypot(dx, dz);
  const near = clamp(1 - (awayM - NEAR_M) / (rangeM - NEAR_M), 0, 1);
  // Facing south, +z, right is west, -x.
  const side = awayM < 0.01 ? 0 : (dz * ear.forwardX - dx * ear.forwardZ) / awayM;
  return {
    gain: near * near,
    pan: side * WIDEST * clamp(awayM / 6, 0, 1),
  };
}
