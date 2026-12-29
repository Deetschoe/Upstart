/** Everything of the park that there is to be put up, and who is to be found where. */

import { ACADEMY_POSTS, ACADEMY_SITE } from './academy.js';
import { BISON_POSTS, BISON_SITE } from './bison.js';
import { CONCOURSE_POSTS, CONCOURSE_SITE } from './concourse.js';
import { DE_YOUNG_POSTS, DE_YOUNG_SITE } from './de-young.js';
import type { Post, Trail } from './folk.js';
import { GLASSHOUSE, GLASSHOUSE_POSTS } from './glasshouse.js';
import { LAKE_BRIDGE_SITES } from './lake-bridges.js';
import { LAKE_POSTS, LAKE_SITES, LAKE_TRAIL } from './lake.js';
import { MEADOW_POSTS, MEADOW_SITES, MEADOW_TRAIL } from './meadows.js';
import { PROMENADE } from './park-plan.js';
import type { ParkSite } from './parts.js';
import { PORTALS_POSTS, PORTALS_SITE } from './portals.js';
import { RINK_POSTS, RINK_SITE } from './rink.js';
import { TEA_GARDEN_SITE, TEA_POSTS, TEA_TRAIL } from './tea-garden.js';
import { POLO_TRAIL, WEST_POSTS, WEST_SITES } from './west.js';

export const PARK_SITES: readonly ParkSite[] = Object.freeze([
  GLASSHOUSE,
  CONCOURSE_SITE,
  DE_YOUNG_SITE,
  ACADEMY_SITE,
  TEA_GARDEN_SITE,
  RINK_SITE,
  ...LAKE_SITES,
  ...LAKE_BRIDGE_SITES,
  ...MEADOW_SITES,
  ...WEST_SITES,
  BISON_SITE,
  PORTALS_SITE,
]);
export const PARK_POSTS: readonly Post[] = Object.freeze([
  ...GLASSHOUSE_POSTS,
  ...CONCOURSE_POSTS,
  ...DE_YOUNG_POSTS,
  ...ACADEMY_POSTS,
  ...TEA_POSTS,
  ...RINK_POSTS,
  ...LAKE_POSTS,
  ...MEADOW_POSTS,
  ...WEST_POSTS,
  ...BISON_POSTS,
  ...PORTALS_POSTS,
]);
export const PARK_TRAILS: readonly Trail[] = Object.freeze([
  { line: PROMENADE, isClosed: false, halfM: 4.6, hasWheels: true },
  TEA_TRAIL,
  LAKE_TRAIL,
  MEADOW_TRAIL,
  POLO_TRAIL,
]);
