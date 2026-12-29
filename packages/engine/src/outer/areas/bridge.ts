/** The Golden Gate Bridge and its southern end. */
import { SPAN, WALK_START, placeAt } from '../../bridge/bridge-plan.js';
import { NOTHING, type OuterArea } from './area.js';

const [towerX, towerZ] = placeAt(SPAN.south, 0);

export const BRIDGE: OuterArea = Object.freeze({
  ...NOTHING,
  // The pin is where the south tower stands, and one arrives at the head of the walk.
  places: Object.freeze([
    Object.freeze({ name: 'Golden Gate Bridge', x: towerX, z: towerZ, stand: WALK_START }),
  ]),
});
