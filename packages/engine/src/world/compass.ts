/**
 * The sums behind the compass at the top of the screen: which way something is from where the
 * camera looks, where on the strip that is, and whether somebody is heading for it.
 */

import { wrapAngle } from '../core/math.js';

/** What is this far to one side is at the end of the strip. */
export const COMPASS_SPAN_RAD = (70 * Math.PI) / 180;
/** Straight behind, the shorter way round changes with every step. It keeps to the side it was. */
const BEHIND_RAD = (155 * Math.PI) / 180;

/** Heading for it, and until this far off, still heading for it. */
const ON_RAD = (9 * Math.PI) / 180;
const OFF_RAD = (19 * Math.PI) / 180;
/** Only swept past it: that is not a direction yet. */
const SETTLE_S = 0.14;
/** The sound is for finding the way again, and not for looking round on it. */
const LOST_S = 1.4;
const QUIET_S = 6;

/** How far to the right of the middle of the picture something is, in radians. Left is minus. */
export function offCentre(yawRad: number, dx: number, dz: number): number {
  return wrapAngle(Math.atan2(dx, -dz) + yawRad);
}

export type Side = -1 | 0 | 1;

export interface StripPlace {
  /** `-1` at the left end, `1` at the right one. */
  readonly across: number;
  /** Which way to turn for what is not on the strip. `0` for what is. */
  readonly side: Side;
}

/** `wasSide` is the answer of the frame before, so that nothing behind flickers end to end. */
export function placeOnStrip(offRad: number, wasSide: Side): StripPlace {
  const much = Math.abs(offRad);
  if (much <= COMPASS_SPAN_RAD) return { across: offRad / COMPASS_SPAN_RAD, side: 0 };
  const side = much > BEHIND_RAD && wasSide !== 0 ? wasSide : offRad < 0 ? -1 : 1;
  return { across: side, side };
}

export interface OnTrack {
  readonly isOn: boolean;
  /** True when that is worth a sound: the way was lost for a while, and here it is. */
  update(offRad: number, deltaS: number): boolean;
  /** Somewhere else to go: the first time that is found is worth a sound again. */
  reset(): void;
}

export function createOnTrack(): OnTrack {
  let isOn = false;
  let settledS = 0;
  let lostS = LOST_S;
  let sinceS = QUIET_S;
  return {
    get isOn(): boolean {
      return isOn;
    },
    update(offRad, deltaS): boolean {
      const much = Math.abs(offRad);
      sinceS += deltaS;
      if (isOn) {
        if (much > OFF_RAD) {
          isOn = false;
          lostS = 0;
          settledS = 0;
        }
        return false;
      }
      lostS += deltaS;
      settledS = much < ON_RAD ? settledS + deltaS : 0;
      if (settledS < SETTLE_S) return false;
      isOn = true;
      if (lostS < LOST_S || sinceS < QUIET_S) return false;
      sinceS = 0;
      return true;
    },
    reset(): void {
      isOn = false;
      settledS = 0;
      lostS = LOST_S;
      sinceS = QUIET_S;
    },
  };
}
