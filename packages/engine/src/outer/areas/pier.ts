/** Pier 39 and Fisherman's Wharf, built by hand in `wharf/`, whose plan says what it stands on. */
import { wharfOwns } from '../../wharf/wharf-plan.js';
import { NOTHING, type OuterArea } from './area.js';

export const PIER: OuterArea = Object.freeze({ ...NOTHING, ...wharfOwns() });
