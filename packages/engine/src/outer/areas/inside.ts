/** On its own, so that who asks it does not bring the outlines of all areas into the game. */

import type { Corners } from './area.js';

export function isInside(corners: Corners, x: number, z: number): boolean {
  let inside = false;
  corners.forEach(([ax, az], n) => {
    const [bx, bz] = corners.at(n - 1)!;
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) {
      inside = !inside;
    }
  });
  return inside;
}
