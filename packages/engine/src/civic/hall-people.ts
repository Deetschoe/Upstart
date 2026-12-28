/**
 * Who is in the hall: a wedding on the stairs, a class that is being told about the dome, somebody
 * at the desk, somebody up on the gallery, and a clerk who never stops carrying things across.
 */

import type { StagedPerson, WorldPose } from '../runtime/world-layer.js';
import { DESK, GALLERY_M, MIDDLE_M, stairsAt } from './hall-plan.js';

interface Point {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Where the couple stands, from the middle of the hall, and where confetti is thrown at. */
export const COUPLE = Object.freeze({ x: 0, z: 6.2 });

/** Across the floor and back, behind the photographer and in front of the class. */
const ROUND = Object.freeze({ from: { x: -7.6, z: -9.9 }, to: { x: 9.2, z: -3.4 } });
const WALK_MPS = 1.15;
const WAIT_S = 7;

/** Said once each, and the same arrays every time, or they would all begin again. */
const SAYS = Object.freeze({
  guest: Object.freeze(['They met in the queue at the permit office.', 'It was a long queue.']),
  friend: Object.freeze(['If you have confetti, now is the moment.']),
  teacher: Object.freeze(['Ninety four metres, class. Nobody shout.', 'I said nobody.']),
  watcher: Object.freeze(['Up here you see every parting in the city.']),
});

type Stand = readonly [x: number, z: number, toX: number, toZ: number];

export interface HallPeople {
  readonly staged: readonly StagedPerson[];
  update(deltaS: number): void;
}

/** @param origin The street door of the hall, in the world. */
export function staffHall(origin: Point): HallPeople {
  const pose = ([x, z, toX, toZ]: Stand): WorldPose => ({
    x: origin.x + x,
    z: origin.z + MIDDLE_M + z,
    headingRad: Math.atan2(toX - x, toZ - z),
  });
  const person = (
    id: StagedPerson['id'],
    stand: Stand,
    more: Partial<StagedPerson> = {},
  ): StagedPerson => ({
    id,
    at: pose(stand),
    y: origin.y + stairsAt(stand[0], stand[1]),
    ...more,
  });

  const { from, to } = ROUND;
  const long = Math.hypot(to.x - from.x, to.z - from.z);
  const there = Math.atan2(to.x - from.x, to.z - from.z);
  const lead = { ...pose([from.x, from.z, to.x, to.z]) };
  let walkedM = 0;
  let way = 1;
  let waitS = 2;

  const staged: readonly StagedPerson[] = Object.freeze([
    person('bride', [-0.36, COUPLE.z, 0.5, 1]),
    person('groom', [0.4, COUPLE.z, -0.5, 1]),
    person('weddingPhotographer', [0.7, -0.9, 0, COUPLE.z]),
    person('office4', [-3.3, 0.2, 0, COUPLE.z], { name: 'Ada', role: 'Guest', says: SAYS.guest }),
    person('office7', [3.1, 0.7, 0, COUPLE.z], { name: 'Omar', role: 'Guest', says: SAYS.friend }),
    person('office2', [DESK.x + 0.95, DESK.z - 0.5, 0, DESK.z - 0.5], {
      role: 'Clerk',
      serves: true,
    }),
    person('mara', [-9.2, -3.4, -6.8, -4], {
      name: 'Ms Oyelaran',
      role: 'Teacher',
      says: SAYS.teacher,
    }),
    person('pupil1', [-7.2, -5, -9.2, -3.4]),
    person('pupil2', [-6.8, -3.9, -9.2, -3.4]),
    person('pupil3', [-7.2, -2.7, -9.2, -3.4]),
    person('office9', [13.75, -2.2, 0, 1], {
      y: origin.y + GALLERY_M,
      name: 'Lou',
      role: 'On a break',
      says: SAYS.watcher,
    }),
    person('office11', [from.x, from.z, to.x, to.z], { role: 'Clerk', lead }),
  ]);

  return {
    staged,
    update(deltaS): void {
      if (waitS > 0) {
        waitS -= deltaS;
        return;
      }
      walkedM += way * WALK_MPS * deltaS;
      const at = Math.min(long, Math.max(0, walkedM));
      lead.x = origin.x + from.x + (to.x - from.x) * (at / long);
      lead.z = origin.z + MIDDLE_M + from.z + (to.z - from.z) * (at / long);
      if (at !== walkedM) {
        walkedM = at;
        way = -way;
        waitS = WAIT_S;
      }
      lead.headingRad = way > 0 ? there : there - Math.PI;
    },
  };
}
