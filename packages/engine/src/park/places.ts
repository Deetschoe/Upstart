/** Everything of the park that there is to be put up, and who is to be found where. */

import { ACADEMY_POSTS, ACADEMY_SITE } from './academy.js';
import { CONCOURSE_POSTS, CONCOURSE_SITE } from './concourse.js';
import { DE_YOUNG_POSTS, DE_YOUNG_SITE } from './de-young.js';
import type { Post, Trail } from './folk.js';
import { GLASSHOUSE, GLASSHOUSE_POSTS } from './glasshouse.js';
import { PROMENADE } from './park-plan.js';
import type { ParkSite } from './parts.js';
import { TEA_GARDEN_SITE, TEA_POSTS, TEA_TRAIL } from './tea-garden.js';

export const PARK_SITES: readonly ParkSite[] = Object.freeze([
  GLASSHOUSE,
  CONCOURSE_SITE,
  DE_YOUNG_SITE,
  ACADEMY_SITE,
  TEA_GARDEN_SITE,
]);
export const PARK_POSTS: readonly Post[] = Object.freeze([
  ...GLASSHOUSE_POSTS,
  ...CONCOURSE_POSTS,
  ...DE_YOUNG_POSTS,
  ...ACADEMY_POSTS,
  ...TEA_POSTS,
]);
export const PARK_TRAILS: readonly Trail[] = Object.freeze([
  { line: PROMENADE, isClosed: false, halfM: 4.6, hasWheels: true },
  TEA_TRAIL,
]);
