/** Everywhere in Mission Bay that is put up when somebody comes near it. */

import type { ParkSite } from '../park/parts.js';
import { BRIDGE_SITES } from './bridges.js';
import { HOME_SITES } from './homes.js';
import { TRACK_SITES } from './track.js';

export const BAY_SITES: readonly ParkSite[] = Object.freeze([
  ...TRACK_SITES,
  ...BRIDGE_SITES,
  ...HOME_SITES,
]);
