/** Sutro Heights: what is left of the battlements a rich man built round his garden over the sea. */

import { bench, paint } from '../park/parts.js';
import type { PlaceBuilder } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { solid } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { PARAPET } from './greens-plan.js';
import { barrier, marks, type GroundAt } from './lines.js';

const ROUGH = [paint(0xa99c86), paint(0x9b8e79), paint(0xb5a992), paint(0x8f8471)] as const;
const COPING = paint(0xc4b9a3);
const WALL_HIGH = 0.72;
const TOOTH_HIGH = 0.5;
const THICK = 0.5;

export function* parapet(
  b: PlaceBuilder,
  groundAt: GroundAt,
  roll: () => number,
  solids: Blocker[],
): Building<void> {
  for (const line of PARAPET.walls) {
    for (const [{ x, z, yawRad }, long] of marks(line, 1.5)) {
      const [nx, nz] = [x + Math.cos(yawRad) * long, z - Math.sin(yawRad) * long];
      const [here, next] = [groundAt(x, z), groundAt(nx, nz)];
      // A step for every length, as they are built on a slope, and down into the bank outside.
      const foot = Math.max(here, next);
      b.at((x + nx) / 2, foot, (z + nz) / 2, yawRad, () => {
        const deep = foot - Math.min(here, next) + 0.7;
        for (const side of [-1, 1])
          b.box((side * long) / 4, -deep, 0, long / 2 + 0.03, deep + WALL_HIGH, THICK, ROUGH[Math.floor(roll() * 4)]!); // prettier-ignore
        b.box(0, WALL_HIGH, 0, long + 0.06, 0.1, THICK + 0.12, COPING);
        b.box(0, WALL_HIGH + 0.1, 0, long * 0.54, TOOTH_HIGH, THICK - 0.04, ROUGH[Math.floor(roll() * 4)]!); // prettier-ignore
        b.box(0, WALL_HIGH + 0.1 + TOOTH_HIGH, 0, long * 0.54 + 0.12, 0.09, THICK + 0.1, COPING);
      });
    }
    solids.push(...barrier(line, THICK + 0.1, WALL_HIGH + TOOTH_HIGH, groundAt));
    yield;
  }
  for (const [x, z, yaw] of PARAPET.benches) {
    const y = groundAt(x, z);
    bench(b, x, y, z, yaw);
    solids.push(solid({ x, y, z }, 0, 0, 1.6, 1.2, 0.6));
  }
}
