/** The palms before the gate of the ballpark, and three who are in bronze round it. */

import { palm } from '../park/plants.js';
import { paint } from '../park/parts.js';
import { ball, lathe, strut } from '../sights/shapes.js';
import type { Building } from '../sights/scene.js';
import { BRONZE, bronze, CONCRETE, GRANITE, disc, pillar, under, type Pose, type Site } from './kit.js'; // prettier-ignore
import { PALM_PLAZA, type Spot2 } from './squares-plan.js';

const BASEBALL = paint(0xe8e2d2);
const SEAM = paint(0xb5342c);
const SOIL = paint(0x5a4433);

/** A round step with a drum on it. Gives back how high its top is. */
function drum(site: Site, [x, z]: Spot2, wide: number, high: number): number {
  const { b, ground } = site;
  const [low, y] = under(ground, x, z, wide * 1.5);
  lathe(b, x, low - 0.2, z, [[wide * 1.45, 0], [wide * 1.45, y - low + 0.38], [wide, y - low + 0.4], [wide, y - low + 0.2 + high], [0, y - low + 0.2 + high]], GRANITE, 14); // prettier-ignore
  pillar(site, [x, z], wide * 1.4, high + 3);
  return y + high;
}

/** A player nine feet tall, with a cap and the numbers left off. */
function player(site: Site, at: Spot2, yaw: number, pose: Pose, rest: () => void): void {
  const { b } = site;
  const y = drum(site, at, 1.25, 1.35);
  bronze(b, [at[0], y, at[1]], yaw, 2.8, pose);
  b.at(at[0], y, at[1], yaw, () => {
    lathe(b, 0, 2.66, 0.02, [[0.17, -0.02], [0.16, 0.08], [0.08, 0.16], [0, 0.18]], BRONZE, 8);
    b.box(0, 2.65, 0.2, 0.26, 0.03, 0.2, BRONZE);
    rest();
  }); // prettier-ignore
}

/** A seal that has a baseball on its nose, as the team of long ago would have had it. */
export function* ballparkSeal(site: Site): Building<void> {
  const { b } = site;
  const [x, z] = PALM_PLAZA.seal;
  const y = drum(site, PALM_PLAZA.seal, 1.1, 0.7);
  b.at(x, y, z, 0.6, () => {
    const along = [[-1.05, 0.12, 0.1], [-0.7, 0.24, 0.24], [-0.2, 0.36, 0.36], [0.2, 0.6, 0.35], [0.38, 1.05, 0.26], [0.42, 1.45, 0.2]] as const; // prettier-ignore
    along.slice(1).forEach(([lz, ly, thick], i) => {
      const [fz, fy, thin] = along[i]!;
      strut(b, [0, fy, fz], [0, ly, lz], (thick + thin) * 0.95, BRONZE, 8);
      ball(b, 0, ly, lz, [thick, thick, thick], BRONZE, 8, 5);
    });
    ball(b, 0, 1.68, 0.5, [0.19, 0.2, 0.24], BRONZE, 8, 5);
    strut(b, [0, 1.7, 0.55], [0, 1.95, 0.8], 0.13, BRONZE, 6);
    for (const side of [-1, 1]) {
      strut(b, [side * 0.28, 0.5, 0.2], [side * 0.62, 0.04, 0.5], 0.17, BRONZE);
      strut(b, [side * 0.08, 0.12, -1], [side * 0.34, 0.06, -1.35], 0.13, BRONZE);
    }
    ball(b, 0, 2.18, 0.86, [0.24, 0.24, 0.24], BASEBALL, 10, 7);
    for (const side of [-1, 1])
      strut(b, [side * 0.18, 2.05, 0.97], [side * 0.18, 2.31, 0.75], 0.03, SEAM, 3);
  });
  yield;
}

export function* ballparkPlaza(site: Site): Building<void> {
  const { b, ground, roll } = site;
  // He has just hit it, and looks after the ball: the bat is round behind his shoulder.
  player(site, PALM_PLAZA.batter, -1.3, { left: [0.2, 0.86, -0.05], right: [0.12, 0.8, 0.09], robed: false }, () => {
    strut(b, [0.42, 2.26, 0.12], [0.86, 2.98, -0.75], 0.1, BRONZE, 6);
    strut(b, [0.72, 2.75, -0.47], [0.94, 3.11, -0.91], 0.15, BRONZE, 6);
  }); // prettier-ignore
  yield;
  // The other has a foot higher than his head, and the arm with the ball far behind him.
  player(site, PALM_PLAZA.pitcher, 2.4, { left: [0.2, 0.8, 0.2], right: [-0.24, 0.52, -0.3], robed: false }, () => {
    strut(b, [0.14, 1.3, 0.05], [0.24, 1.9, 0.75], 0.27, BRONZE);
    strut(b, [0.24, 1.9, 0.75], [0.26, 2.95, 1.05], 0.22, BRONZE);
    strut(b, [0.26, 2.9, 1], [0.26, 3.12, 1.32], 0.17, BRONZE);
    ball(b, -0.68, 1.42, -0.88, [0.11, 0.11, 0.11], BASEBALL, 7, 5);
    ball(b, 0.58, 2.26, 0.6, [0.17, 0.2, 0.12], BRONZE, 6, 4);
  }); // prettier-ignore
  yield;
  for (const at of PALM_PLAZA.palms) {
    const [x, z] = at;
    const y = ground(x, z);
    const [low] = under(ground, x, z, 1);
    lathe(
      b,
      x,
      low - 0.1,
      z,
      [
        [1, 0],
        [1, y - low + 0.14],
        [0.8, y - low + 0.16],
      ],
      CONCRETE,
      8,
    );
    disc(b, x, y + 0.05, z, 0.82, SOIL, 8);
    palm(b, x, y, z, 11 + roll() * 2, 13, 3, roll);
    pillar(site, at, 0.45, 3);
    yield;
  }
}
