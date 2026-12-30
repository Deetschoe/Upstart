/** Walls and fences that follow a line over uneven ground. */

import { facingOut, outlined } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';

export type GroundAt = (x: number, z: number) => number;
export type Line = readonly (readonly [x: number, z: number])[];

export interface Mark {
  readonly x: number;
  readonly z: number;
  /** For somebody who builds along local +x: the way the line goes. */
  readonly yawRad: number;
}

/** Points along a line about so far apart, each looking down it. Its corners are always among them. */
export function* marks(
  line: Line,
  everyM: number,
): Generator<readonly [from: Mark, longM: number]> {
  for (let n = 0; n + 1 < line.length; n += 1) {
    const [[ax, az], [bx, bz]] = [line[n]!, line[n + 1]!];
    const long = Math.hypot(bx - ax, bz - az);
    const count = Math.max(1, Math.round(long / everyM));
    const yawRad = Math.atan2(-(bz - az), bx - ax);
    for (let k = 0; k < count; k += 1) {
      const share = k / count;
      yield [{ x: ax + (bx - ax) * share, z: az + (bz - az) * share, yawRad }, long / count];
    }
  }
}

/** What keeps people on their side of a line, a piece for each stretch of it. */
export function barrier(line: Line, thickM: number, highM: number, groundAt: GroundAt): Blocker[] {
  return line.slice(1).map(([bx, bz], n) => {
    const [ax, az] = line[n]!;
    const long = Math.hypot(bx - ax, bz - az) || 1;
    const [sx, sz] = [((bz - az) / long) * (thickM / 2), (-(bx - ax) / long) * (thickM / 2)];
    return outlined(
      facingOut([
        [ax + sx, az + sz],
        [bx + sx, bz + sz],
        [bx - sx, bz - sz],
        [ax - sx, az - sz],
      ]),
      Math.max(groundAt(ax, az), groundAt(bx, bz)) + highM,
    );
  });
}

/** How far a place is from the edge of an outline. */
export function toEdge(outline: Line, x: number, z: number): number {
  return Math.min(
    ...outline.map(([ax, az], n) => {
      const [bx, bz] = outline[(n + 1) % outline.length]!;
      const [dx, dz] = [bx - ax, bz - az];
      const share = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(x - ax - dx * share, z - az - dz * share);
    }),
  );
}
