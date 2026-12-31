/** The names the areas give the map. Only the areas that have some, as the game downloads what is listed here. */

import type { OuterPlace } from './area.js';
import { BRIDGE } from './bridge.js';
import { COAST } from './coast.js';
import { FORTMASON } from './fortmason.js';
import { PARK } from './park.js';
import { PIER } from './pier.js';

export const AREA_PLACES: readonly OuterPlace[] = Object.freeze(
  [PIER, FORTMASON, BRIDGE, PARK, COAST].flatMap(({ places }) => places),
);
