/** Pier 39 and Fisherman's Wharf, built by hand in `wharf/`, whose plan says what it stands on. */
import { WHARF_OWNS } from '../../wharf/wharf-plan.js';
import { NOTHING, type OuterArea } from './area.js';

export const PIER: OuterArea = Object.freeze({ ...NOTHING, ...WHARF_OWNS });
