/**
 * Where somebody's feet go when they leave a car or a bike.
 *
 * Their own door, unless there is a wall, a drop or another car on that side. Then the other
 * door, then round the back and the front, and then the same again a step further out.
 */

export interface StepOutFrom {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
}

export interface StepOutReach {
  /** From the middle to beside the door. */
  readonly sideM: number;
  /** And to clear of the bumper. */
  readonly endM: number;
  /** 1 for the left door first, as a driver, and -1 for the right. */
  readonly door: 1 | -1;
  /** The doors, ahead of the middle. In a bus that is four metres. */
  readonly doorM?: number;
}

export interface Spot {
  readonly x: number;
  readonly z: number;
}

const FURTHER_M = [0, 0.7, 1.6] as const;

/** The first place `isFree` agrees to. Their own door if it agrees to none of them. */
export function findStepOut(
  { x, z, headingRad }: StepOutFrom,
  { sideM, endM, door, doorM = 0 }: StepOutReach,
  isFree: (x: number, z: number) => boolean,
): Spot {
  const fx = Math.sin(headingRad);
  const fz = Math.cos(headingRad);
  const at = (left: number, along: number): Spot => ({
    x: x + fz * left + fx * along,
    z: z - fx * left + fz * along,
  });
  for (const further of FURTHER_M) {
    const side = (sideM + further) * door;
    const end = endM + further;
    for (const spot of [
      at(side, doorM),
      at(-side, doorM),
      at(side, -endM * 0.7),
      at(-side, -endM * 0.7),
      at(0, -end),
      at(0, end),
    ]) {
      if (isFree(spot.x, spot.z)) return spot;
    }
  }
  return at(sideM * door, doorM);
}
