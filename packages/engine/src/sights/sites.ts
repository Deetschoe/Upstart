/** Where the famous places are, and the code of each, which is only fetched on the way there. */

import { BALLPARK } from '../world/landmarks/ballpark-plan.js';
import { COIT } from '../world/landmarks/coit-plan.js';
import { PALACE_PLAN } from '../world/landmarks/palace-plan.js';
import { WHARF } from '../wharf/wharf-plan.js';
import { NORTH_SITES } from '../northshore/sites-plan.js';
import { MARY } from './mary/mary-plan.js';
import type { Sight, SightHost } from './scene.js';

export interface SightSite {
  readonly id: string;
  /** Somewhere in the middle of it. */
  readonly x: number;
  readonly z: number;
  /** From how far off it is put up. */
  readonly nearM: number;
  /** What is painted here is looked at from close by: twice the picture's usual size. */
  readonly isFine?: boolean;
  load(): Promise<(host: SightHost) => Sight>;
}

export const SIGHT_SITES: readonly SightSite[] = Object.freeze([
  {
    id: 'ferry-building',
    x: 2261.5,
    z: -1853.1,
    nearM: 330,
    load: async () => (await import('./ferry/ferry-building.js')).ferryBuilding,
  },
  {
    id: 'coit-tower',
    x: COIT.x,
    z: COIT.z,
    nearM: 260,
    isFine: true,
    load: async () => (await import('./coit/coit-tower.js')).coitTower,
  },
  {
    id: 'palace',
    x: PALACE_PLAN.x,
    z: PALACE_PLAN.z,
    nearM: 330,
    load: async () => (await import('./palace/palace.js')).palaceOfFineArts,
  },
  {
    id: 'st-marys-cathedral',
    x: MARY.x,
    z: MARY.z,
    nearM: 260,
    load: async () => (await import('./mary/mary-cathedral.js')).maryCathedral,
  },
  {
    id: 'oracle-park',
    x: BALLPARK.x,
    z: BALLPARK.z,
    nearM: 420,
    load: async () => (await import('./ball/ball-park.js')).ballPark,
  },
  {
    // Pier 39, its sea lions and Fisherman's Wharf: from far off, for one hears them first.
    id: 'wharf',
    x: WHARF.x,
    z: WHARF.z,
    nearM: 660,
    isFine: true,
    load: async () => (await import('../wharf/wharf.js')).wharf,
  },
  {
    // Fort Mason Center, with Founders, Inc. in one of its houses, and the meadow above.
    id: 'fort-mason',
    ...NORTH_SITES.fortMason,
    isFine: true,
    load: async () => (await import('../northshore/fort-mason.js')).fortMason,
  },
  {
    // The cove with the bathhouse, the old ships at Hyde Street Pier and the turntable.
    id: 'aquatic-park',
    ...NORTH_SITES.aquatic,
    isFine: true,
    load: async () => (await import('../northshore/aquatic.js')).aquaticPark,
  },
  {
    // The Marina Green, the yacht harbours beside it, the houses and the organ of the waves.
    id: 'marina',
    ...NORTH_SITES.marina,
    isFine: true,
    load: async () => (await import('../northshore/marina-green.js')).marinaGreen,
  },
  {
    // Crissy Field: the hangars by the bridge, the hut, the beach and the marsh.
    id: 'crissy-field',
    ...NORTH_SITES.crissy,
    isFine: true,
    load: async () => (await import('../northshore/crissy.js')).crissyField,
  },
]);
