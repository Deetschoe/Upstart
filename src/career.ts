/**
 * Joins the rules of a career, which are in `packages/game`, to the offices, the phone and the
 * street, which are in the engine and may not know about them.
 *
 * A chunk of its own, with the list of companies fetched beside it: neither is of any use on the
 * Mission block, and neither is paid for there.
 */

import {
  createCareerLayer,
  createHomeLayer,
  defaultStoryStorage,
  HOME_SPAWN,
  type WorldLayerFactory,
} from '@upstart/engine';
import { createCareer, loadCareerSummary } from '@upstart/game';
import { isCompanyCatalogue, type CompanyCatalogue } from '@upstart/shared';

import {
  isNewPlayer,
  isStoryWelcomeDue,
  isUnderWay,
  knowsKeys,
  noteWelcomed,
} from './first-visit.js';

const COMPANIES_URL = '/content/companies/companies.json';

export interface CityWork {
  readonly layer: WorldLayerFactory;
  /** Every visit begins outside the player's own door. */
  readonly startsAt: typeof HOME_SPAWN;
  startOver(): void;
  /** The player is in: from here on it is saved. */
  keep(): void;
}

async function fetchCompanies(signal: AbortSignal): Promise<CompanyCatalogue> {
  const response = await fetch(COMPANIES_URL, { signal });
  if (!response.ok) throw new Error(`${COMPANIES_URL} answered ${String(response.status)}`);
  const catalogue: unknown = await response.json();
  if (!isCompanyCatalogue(catalogue))
    throw new Error(`${COMPANIES_URL} is not a list of companies`);
  return catalogue;
}

/** Without the companies there is no career, but Free Roam still has a home to go to. */
export async function openCityWork(
  mode: 'career' | 'free',
  signal: AbortSignal,
): Promise<CityWork> {
  let catalogue: CompanyCatalogue;
  try {
    catalogue = await fetchCompanies(signal);
  } catch (error) {
    if (signal.aborted) throw error;
    console.warn('The companies did not load:', error);
    if (mode === 'free') {
      return {
        layer: createHomeLayer({ director: null, storage: defaultStoryStorage() }),
        startsAt: HOME_SPAWN,
        startOver: () => undefined,
        keep: () => undefined,
      };
    }
    throw new Error('The companies could not be loaded. Check the connection and try again.', {
      cause: error,
    });
  }
  signal.throwIfAborted();
  let isNight = false;
  // Asked when the player is in, by when a career begun over is at its first morning.
  const storage = defaultStoryStorage();
  const welcome = {
    isDue: () => {
      const isOlder = isUnderWay(loadCareerSummary(storage));
      return mode === 'free'
        ? isNewPlayer(storage, isOlder)
        : isStoryWelcomeDue(storage) && !isOlder;
    },
    knowsKeys: () => knowsKeys(storage),
    onDone: () => {
      noteWelcomed(storage, mode);
    },
  };
  const director = createCareer({
    storage,
    catalogue,
    seed: Math.floor(Math.random() * 2 ** 31),
    freeWork: mode === 'free',
    isNight: () => isNight,
    // Or a load cancelled from here on would leave the first morning of a career nobody began.
    held: true,
  });
  return {
    layer: createCareerLayer({
      catalogue: () => Promise.resolve(catalogue),
      director,
      kind: mode,
      onNight: (is) => {
        isNight = is;
      },
      welcome,
    }),
    startsAt: HOME_SPAWN,
    startOver: () => {
      director.startOver();
    },
    keep: () => {
      director.keep();
    },
  };
}
