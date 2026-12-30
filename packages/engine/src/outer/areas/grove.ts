/** Stern Grove: `greens/` builds its stage, and the house of the open data stands in the way. */
import { GROVE as GREEN } from '../../greens/greens-plan.js';
import { NOTHING, type OuterArea } from './area.js';

export const GROVE: OuterArea = Object.freeze({
  ...NOTHING,
  houses: Object.freeze([GREEN.house]),
  furniture: Object.freeze([GREEN.house]),
});
