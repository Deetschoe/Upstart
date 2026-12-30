/** Everywhere in Mission Bay that is put up when somebody comes near it. */

import type { ParkSite } from '../park/parts.js';
import { BRIDGE_SITES } from './bridges.js';
import { CRANE_SITES } from './cranes.js';
import { HOME_SITES } from './homes.js';
import { LOBBY_SITES } from './lobbies.js';
import { LOT_SITES } from './lots.js';
import { PLAZA_SITES } from './plaza.js';
import { SPHERE_SITES } from './spheres.js';
import { TRACK_SITES } from './track.js';
import { YARD_SITES } from './yard.js';

export const BAY_SITES: readonly ParkSite[] = Object.freeze([
  ...TRACK_SITES,
  ...BRIDGE_SITES,
  ...HOME_SITES,
  ...PLAZA_SITES,
  ...SPHERE_SITES,
  ...LOBBY_SITES,
  ...LOT_SITES,
  ...YARD_SITES,
  ...CRANE_SITES,
]);
