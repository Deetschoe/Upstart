/** Golden Gate Park, whose great places are built by hand in `park/`: its plan says where. */
import { PARK_OWNS } from '../../park/park-plan.js';
import { POND_LEVELS } from '../../park/ponds.js';
import { NOTHING, type OuterArea } from './area.js';

export const PARK: OuterArea = Object.freeze({
  ...NOTHING,
  ...PARK_OWNS,
  level: Object.freeze([...PARK_OWNS.level, ...POND_LEVELS]),
});
