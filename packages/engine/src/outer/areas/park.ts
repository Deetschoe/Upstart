/** Golden Gate Park, whose great places are built by hand in `park/`: its plan says where. */
import { parkOwns } from '../../park/park-plan.js';
import { POND_LEVELS } from '../../park/ponds.js';
import { NOTHING, type OuterArea } from './area.js';

const OWNS = parkOwns();

export const PARK: OuterArea = Object.freeze({
  ...NOTHING,
  ...OWNS,
  level: Object.freeze([...OWNS.level, ...POND_LEVELS]),
});
