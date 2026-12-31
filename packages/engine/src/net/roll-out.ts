/**
 * A shared car nobody drives any more, until it stands.
 *
 * No message says where it is on the way. Everybody has the place and the speed it was let go
 * of with, and lets it brake in a straight line from there up to the first wall, so it comes to
 * rest in the same place for all of them.
 */

import type { WheelPose } from '@upstart/shared';

/** As the car's own brakes would, with nobody frightened. */
const BRAKE_MPS2 = 7;

export interface RollOut {
  /** The middle of the car on the ground. */
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
  /** Nought once it stands. */
  readonly speedMps: number;
  step(deltaS: number): void;
}

/** Whether the car may go there from where it is. */
export type IsClear = (
  from: { readonly x: number; readonly z: number },
  to: { readonly x: number; readonly z: number },
  headingRad: number,
) => boolean;

export function createRollOut(
  at: WheelPose,
  seat: { readonly x: number; readonly z: number },
  isClear: IsClear,
): RollOut {
  const sin = Math.sin(at.headingRad);
  const cos = Math.cos(at.headingRad);
  let x = at.x - (seat.x * cos + seat.z * sin);
  let z = at.z - (seat.z * cos - seat.x * sin);
  let { speedMps } = at;
  return {
    get x() {
      return x;
    },
    get z() {
      return z;
    },
    headingRad: at.headingRad,
    get speedMps() {
      return speedMps;
    },
    step(deltaS): void {
      if (speedMps === 0) return;
      const nextMps = Math.sign(speedMps) * Math.max(0, Math.abs(speedMps) - BRAKE_MPS2 * deltaS);
      // The whole of the way down to a stop, so that a slow frame ends where a fast one does.
      const brakedS = Math.abs(speedMps - nextMps) / BRAKE_MPS2;
      const alongM = ((speedMps + nextMps) / 2) * brakedS;
      const to = { x: x + sin * alongM, z: z + cos * alongM };
      if (!isClear({ x, z }, to, at.headingRad)) {
        speedMps = 0;
        return;
      }
      ({ x, z } = to);
      speedMps = nextMps;
    },
  };
}
