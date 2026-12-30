/** Everything of the park that there is to be put up, and who is to be found where. */

import { ACADEMY_POSTS, ACADEMY_SITE } from './academy.js';
import { BISON_POSTS, BISON_SITE } from './bison.js';
import { CONCOURSE_POSTS, CONCOURSE_SITE } from './concourse.js';
import { DE_YOUNG_POSTS, DE_YOUNG_SITE } from './de-young.js';
import type { ExtraPlace } from '../people/extras.js';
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
/** What those who are there have to talk about. */
const about = (place: ExtraPlace, posts: readonly Post[]): readonly Post[] =>
  posts.map((post) => ({ ...post, place }));
export const PARK_POSTS: readonly Post[] = Object.freeze([
  ...about('garden', GLASSHOUSE_POSTS),
  ...CONCOURSE_POSTS,
  ...about('museum', DE_YOUNG_POSTS),
  ...about('museum', ACADEMY_POSTS),
  ...about('garden', TEA_POSTS),
  ...about('rink', RINK_POSTS),
  ...about('lake', LAKE_POSTS),
  ...about('hill', MEADOW_POSTS),
  ...WEST_POSTS,
  ...about('bison', BISON_POSTS),
  ...PORTALS_POSTS,
]);
export const PARK_TRAILS: readonly Trail[] = Object.freeze([
  { line: PROMENADE, isClosed: false, halfM: 4.6, hasWheels: true },
  TEA_TRAIL,
  { ...LAKE_TRAIL, place: 'lake' },
  { ...MEADOW_TRAIL, place: 'hill' },
  POLO_TRAIL,
]);
