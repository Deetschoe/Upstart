/**
 * How a thing on wheels stands on whatever is under them.
 *
 * Four heights in, a height and two slopes out. There is no suspension to fight over a kerb, so
 * the body takes the plane that fits all four best. It gets there over a few frames: the road is
 * made of flat pieces, and a car that took each new one at once would knock at every seam.
 */

import { clamp } from '../core/math.js';

export interface Stance {
  /** The road under the middle of the car. */
  readonly y: number;
  /** Positive is nose up. */
  readonly pitchRad: number;
  /** Positive is left side up. */
  readonly rollRad: number;
  /** Takes the next place. Anything further than a car could have driven is taken at once. */
  settle(x: number, z: number, headingRad: number, deltaS: number): void;
}

/** Half the distance between the axles, and half that between the wheels on one. */
export interface Footing {
  readonly halfBaseM: number;
  readonly halfTrackM: number;
}

/** One in two. Filbert is one in three. More than this and a wheel is on something else. */
const MOST_PITCH = 0.5;
const MOST_ROLL = 0.42;
/** A wheel this far off the road under the middle has a wall over it, or nothing under it. */
const ODD_M = 1.1;
const RATE_PER_S = 16;
const JUMP_M = 3;

export function createStance(
  { halfBaseM, halfTrackM }: Footing,
  heightAt: (x: number, z: number) => number,
): Stance {
  let y = 0;
  let pitch = 0;
  let roll = 0;
  let lastX = Infinity;
  let lastZ = Infinity;

  return {
    get y(): number {
      return y;
    },
    get pitchRad(): number {
      return Math.atan(pitch);
    },
    get rollRad(): number {
      return Math.atan(roll);
    },

    settle(x, z, headingRad, deltaS): void {
      const fx = Math.sin(headingRad);
      const fz = Math.cos(headingRad);
      const middle = heightAt(x, z);
      const probe = (along: number, left: number): number | null => {
        const y = heightAt(x + fx * along + fz * left, z + fz * along - fx * left);
        return Math.abs(y - middle) > ODD_M ? null : y;
      };
      // A car against a house has a wheel where the map knows only the roof. That wheel goes on
      // with the slope the one opposite is on.
      const at = (along: number, left: number): number => {
        const y = probe(along, left);
        if (y !== null) return y;
        const opposite = probe(-along, -left);
        return opposite === null ? middle : middle * 2 - opposite;
      };
      let mean: number;
      let rise: number;
      let lean = 0;
      if (halfTrackM === 0) {
        const front = at(halfBaseM, 0);
        const rear = at(-halfBaseM, 0);
        mean = (front + rear) / 2;
        rise = (front - rear) / (halfBaseM * 2);
      } else {
        const frontLeft = at(halfBaseM, halfTrackM);
        const frontRight = at(halfBaseM, -halfTrackM);
        const rearLeft = at(-halfBaseM, halfTrackM);
        const rearRight = at(-halfBaseM, -halfTrackM);
        mean = (frontLeft + frontRight + rearLeft + rearRight) / 4;
        rise = (frontLeft + frontRight - rearLeft - rearRight) / (halfBaseM * 4);
        lean = (frontLeft + rearLeft - frontRight - rearRight) / (halfTrackM * 4);
      }
      rise = clamp(rise, -MOST_PITCH, MOST_PITCH);
      lean = clamp(lean, -MOST_ROLL, MOST_ROLL);
      const movedX = x - lastX;
      const movedZ = z - lastZ;
      lastX = x;
      lastZ = z;
      const ease =
        Math.hypot(movedX, movedZ) < JUMP_M && Math.abs(mean - y) < JUMP_M
          ? 1 - Math.exp(-deltaS * RATE_PER_S)
          : 1;
      if (ease < 1) {
        // Up or down the hill with it first, or it would trail the slope by a hand's width.
        y += (movedX * fx + movedZ * fz) * pitch;
      }
      y += (mean - y) * ease;
      pitch += (rise - pitch) * ease;
      roll += (lean - roll) * ease;
    },
  };
}
