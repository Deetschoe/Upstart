/**
 * Whether a square of the city lies behind a hill.
 *
 * Between Twin Peaks and Buena Vista half of the far city is inside the picture and nobody can see
 * any of it. Only the land itself is asked, never the houses, and it has to stand clearly higher
 * than the line to every corner of the roof of the box: better a hidden house drawn than a hole.
 */

/** So far apart the land is asked. It is known every twenty metres or so. */
const STEP_M = 24;
/** Nearer than this the player may see over it with a jump. */
const FROM_M = 48;
/** The land is known only roughly. */
const SURE_M = 5;

export type LandAt = (x: number, z: number) => number;

export interface Roofs {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly maxY: number;
}

export interface Eye {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

function isLineCut(landAt: LandAt, eye: Eye, x: number, y: number, z: number): boolean {
  const [dx, dy, dz] = [x - eye.x, y - eye.y, z - eye.z];
  const farM = Math.hypot(dx, dz);
  for (let onM = FROM_M; onM < farM; onM += STEP_M) {
    const t = onM / farM;
    if (landAt(eye.x + dx * t, eye.z + dz * t) > eye.y + dy * t + SURE_M) return true;
  }
  return false;
}

export function isBehindHills(landAt: LandAt, eye: Eye, roofs: Roofs): boolean {
  const { minX, maxX, minZ, maxZ, maxY } = roofs;
  const [midX, midZ] = [(minX + maxX) / 2, (minZ + maxZ) / 2];
  // The middle first: it is the one that most often says no.
  if (!isLineCut(landAt, eye, midX, maxY, midZ)) return false;
  for (const x of [minX, midX, maxX]) {
    for (const z of [minZ, midZ, maxZ]) {
      if (x === midX && z === midZ) continue;
      if (!isLineCut(landAt, eye, x, maxY, z)) return false;
    }
  }
  return true;
}
