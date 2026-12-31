/** Fort Mason, Aquatic Park, the Marina and Crissy Field: `northshore/` builds them. */
import { northOwns } from '../../northshore/shore-plan.js';
import { NOTHING, type OuterArea } from './area.js';
import { NORTH_SHORE } from './places.js';

export const FORTMASON: OuterArea = Object.freeze({
  ...NOTHING,
  ...northOwns(),
  places: NORTH_SHORE,
});
