/** Where a door is: the foot of a wall and the way it faces. Knows nothing of what is behind it. */

/** The foot of the wall in the middle of a door, facing out of it. Forward is `(sin θ, cos θ)`. */
export interface WallFoot {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
}

/** A point beside a door: metres along the wall, and metres out from it. */
export function beside(foot: WallFoot, alongM: number, outM: number): { x: number; z: number } {
  const [sin, cos] = [Math.sin(foot.headingRad), Math.cos(foot.headingRad)];
  return { x: foot.x + cos * alongM + sin * outM, z: foot.z - sin * alongM + cos * outM };
}

/** The other way round: where a point is, seen from a door. */
export function fromDoor(foot: WallFoot, x: number, z: number): { along: number; out: number } {
  const [sin, cos] = [Math.sin(foot.headingRad), Math.cos(foot.headingRad)];
  const [dx, dz] = [x - foot.x, z - foot.z];
  return { along: dx * cos - dz * sin, out: dx * sin + dz * cos };
}
