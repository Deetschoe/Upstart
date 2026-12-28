/** St Mary's Cathedral: the court it stands on, its glass from outside, and the church. */

import type { Mesh } from 'three';

import { PlaceBuilder, type Point } from '../../places/place-builder.js';
import type { Building, Sight, SightHost, Yard } from '../scene.js';
import { layOut, meshesOf } from '../shapes.js';
import { isNear } from '../street-doors.js';
import { MARY_ART, paintMary, stripUv } from './mary-art.js';
import { maryChurch } from './mary-church.js';
import { MARY, roofAt } from './mary-plan.js';

const HALL_Y = -400;
/** The court, and the flight of steps round it that the city's model has as a slope. */
const COURT_HALF = 34.2;
const LAID = layOut({ x: MARY.x, y: MARY.courtY, z: MARY.z }, MARY.turnRad);

/** Glass is dark from outside by day, and the whole cross stands in the sky after dark. */
function* courtyard({ host }: SightHost): Building<Yard> {
  const b = new PlaceBuilder();
  b.shining(() => {
    // The altar's window is the south one: the same sides as inside.
    for (let side = 0; side < 4; side += 1) {
      b.at(0, 0, 0, (side * Math.PI) / 2, () => {
        const cuts = 12;
        const at = (across: number, up: number): Point => [across, up, roofAt(up).arm + 0.8];
        const pane = MARY.wide - 0.25;
        for (let i = 0; i < cuts; i += 1) {
          const [t0, t1] = [i / cuts, (i + 1) / cuts];
          const [y0, y1] = [t0, t1].map(
            (t) => MARY.eaves + 0.4 + (MARY.top - MARY.eaves - 0.6) * t,
          ) as [number, number];
          b.quad(
            at(-pane, y0),
            at(pane, y0),
            at(pane, y1),
            at(-pane, y1),
            { uv: stripUv(side), glow: 0.62 },
            [0, t0, 1, t1],
          );
        }
      });
    }
  });
  yield;
  const built = b.finish();
  const meshes: Mesh[] = meshesOf(host, 'sight-mary-glass', built, LAID.at);
  for (const mesh of meshes) mesh.rotation.y = LAID.yawRad;
  const walls = LAID.solid(-MARY.half, -MARY.half, MARY.half, MARY.half, MARY.top);
  let boost = 0;
  const isOnCourt = (x: number, z: number): boolean => {
    const [a, b2] = LAID.into(x, z);
    return Math.abs(a) < COURT_HALF && Math.abs(b2) < COURT_HALF;
  };
  return {
    meshes,
    // Measured from above, the court under the eaves is the roof.
    landAt: (x, z) => (isOnCourt(x, z) ? MARY.courtY : null),
    surfaceAt: (x, z) => (isOnCourt(x, z) ? 'pavement' : null),
    collectBlockers(x, z, radiusM, out): void {
      if (isNear(walls, x, z, radiusM)) out.push(walls);
    },
    step(now): void {
      if (Math.abs(now.boost - boost) < 0.04) return;
      boost = now.boost;
      built.light(boost);
    },
  };
}

export function maryCathedral(sight: SightHost): Sight {
  // The doors are on the side towards the avenue, away from the altar.
  const [x, z] = LAID.out(0, -MARY.half - 0.02);
  const hall = { x, y: HALL_Y, z };
  return {
    doors: [
      {
        x,
        z,
        headingRad: LAID.yawRad + Math.PI,
        name: "St Mary's Cathedral",
        hex: 0x8a3b2f,
        sign: MARY_ART.name,
        mark: MARY_ART.mark,
        view: MARY_ART.view,
        groundY: MARY.courtY,
        way: {
          hall: 'church',
          to: { x, z: z + 1, headingRad: 0, lookRad: 0 },
          y: HALL_Y,
        },
      },
    ],
    paint: () => paintMary(sight.picture),
    yard: () => courtyard(sight),
    halls: { church: (night) => maryChurch(sight, hall, night) },
  };
}
