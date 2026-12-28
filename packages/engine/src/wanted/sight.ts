/**
 * Whether anybody can see anybody. Heights are all this city's model has, so a wall is wherever
 * the ground, roofs included, stands higher than the line from one pair of eyes to the other.
 */

const STEP_M = 3.5;
/** A kerb, a parked car or a hedge does not hide anybody. */
const OVER_M = 0.35;

/** @param heightAt Terrain or roof, whichever is on top. */
export function isSightClear(
  heightAt: (x: number, z: number) => number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): boolean {
  const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / STEP_M);
  for (let i = 1; i < steps; i += 1) {
    const share = i / steps;
    const y = ay + (by - ay) * share;
    if (heightAt(ax + (bx - ax) * share, az + (bz - az) * share) > y + OVER_M) return false;
  }
  return true;
}
