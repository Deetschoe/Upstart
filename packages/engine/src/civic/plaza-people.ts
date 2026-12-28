/**
 * Who is about on Civic Center: parents and children at the playgrounds, somebody on a bench or two,
 * the market people behind their crates, and a messenger who is always on the way to City Hall.
 *
 * Some of them are in the hall as well, which is never seen at the same time.
 */

import type { StagedPerson, WorldPose } from '../runtime/world-layer.js';
import { type Place, onAxis, PLAYGROUNDS, plantCivicCenter, STALLS } from './plaza-plan.js';
import { HILLS } from './plaza-things.js';
import { SF_FURNITURE } from '../world/sf-furniture.js';

const NEAR_M = 260;
const MIDDLE = onAxis(200, 0);
const WALK_MPS = 1.3;
const WAIT_S = 9;
/** Along the paving on Polk Street, between the lamps and the tall poles. */
const ROUND: readonly [Place, Place] = [
  [91.4, -52],
  [91.4, 46],
];

const SAYS = Object.freeze({
  parent: Object.freeze(['Five more minutes. I said that an hour ago.']),
  lunch: Object.freeze(['Best seat in the house. And the house is City Hall.']),
  reader: Object.freeze(['The pigeons have a quorum.']),
  oranges: Object.freeze(['Oranges, two pounds, and I throw in a lemon.']),
  greens: Object.freeze(['That is chard. No, the other one is kale.']),
});

export interface PlazaPeople {
  readonly staged: readonly StagedPerson[];
  isNear(player: { readonly x: number; readonly z: number }): boolean;
  update(deltaS: number): void;
}

export function staffPlaza(): PlazaPeople {
  const facing = (at: Place, to: Place): WorldPose => {
    const [from, look] = [onAxis(...at), onAxis(...to)];
    return { ...from, headingRad: Math.atan2(look.x - from.x, look.z - from.z) };
  };
  const benches = plantCivicCenter().filter(({ kind }) => kind === SF_FURNITURE.bench);
  const seat = (bench: number, asideM: number): WorldPose => {
    const { x, z, headingRad } = benches[bench] ?? { x: 0, z: 0, headingRad: 0 };
    return {
      x: x + Math.cos(headingRad) * asideM + Math.sin(headingRad) * 0.04,
      z: z - Math.sin(headingRad) * asideM + Math.cos(headingRad) * 0.04,
      headingRad,
    };
  };
  // From the plan of a playground to that of the centre.
  const [[playAlong, playAcross] = [0, 0]] = PLAYGROUNDS;
  const inPlay = (x: number, z: number): Place => [playAlong + x, playAcross - z];
  const [hill] = HILLS;
  const behind = (stall: number): WorldPose => {
    const { at, faces } = STALLS[stall] ?? { at: [0, 0] as const, faces: 1 as const };
    return facing([at[0], at[1] - faces * 0.45], [at[0], at[1] + faces * 5]);
  };

  const [from, to] = ROUND;
  const [start, end] = [facing(from, to), facing(to, from)];
  const long = Math.hypot(end.x - start.x, end.z - start.z);
  const lead = { ...start };
  let walkedM = 0;
  let way = 1;
  let waitS = 0;

  const sitting = { seated: true } as const;
  const staged: readonly StagedPerson[] = Object.freeze([
    { id: 'office4', at: seat(2, 0.3), ...sitting, role: 'At lunch', says: SAYS.lunch },
    { id: 'office9', at: seat(9, -0.2), ...sitting, role: 'On a break', says: SAYS.reader },
    { id: 'mara', at: facing(inPlay(-8.6, 3), inPlay(4, -2)), role: 'Parent', says: SAYS.parent },
    { id: 'pupil1', at: facing(inPlay(hill.x, hill.z), inPlay(-4, 0)) },
    { id: 'pupil2', at: facing(inPlay(2.6, -2.4), inPlay(hill.x, hill.z)) },
    { id: 'pupil3', at: facing(inPlay(-0.2, 7.2), inPlay(0, 0)) },
    { id: 'office7', at: behind(2), role: 'Orange grower', says: SAYS.oranges },
    { id: 'office2', at: behind(5), role: 'At the market', says: SAYS.greens },
    { id: 'office11', at: start, role: 'Clerk', lead },
  ]);

  return {
    staged,
    isNear: ({ x, z }) => Math.hypot(x - MIDDLE.x, z - MIDDLE.z) < NEAR_M,
    update(deltaS): void {
      if (waitS > 0) {
        waitS -= deltaS;
        return;
      }
      walkedM += way * WALK_MPS * deltaS;
      const at = Math.min(long, Math.max(0, walkedM));
      const share = at / long;
      lead.x = start.x + (end.x - start.x) * share;
      lead.z = start.z + (end.z - start.z) * share;
      if (at !== walkedM) {
        walkedM = at;
        way = -way;
        waitS = WAIT_S;
      }
      lead.headingRad = way > 0 ? start.headingRad : end.headingRad;
    },
  };
}
