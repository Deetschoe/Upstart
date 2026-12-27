/**
 * Joins the rules of a career, which are in `packages/game`, to the offices, the phone and the
 * street, which are in the engine and may not know about them.
 *
 * A chunk of its own, with the list of companies fetched beside it: neither is of any use on the
 * Mission block, and neither is paid for there.
 */

import {
  CAREER_HOME,
  createCareerLayer,
  defaultStoryStorage,
  type WorldLayerFactory,
} from '@grandfun/engine';
import { createCareer } from '@grandfun/game';
import { isCompanyCatalogue, type CompanyCatalogue } from '@grandfun/shared';

const COMPANIES_URL = '/content/companies/companies.json';

export interface CityWork {
  readonly layer: WorldLayerFactory;
  /** A career begins every visit outside the player's own door. */
  readonly startsAt?: { readonly x: number; readonly z: number };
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

/**
 * `null` when the companies are missing and the mode is as good without them, which is so for
 * Free Roam and not for a career.
 */
export async function openCityWork(
  mode: 'career' | 'free',
  signal: AbortSignal,
): Promise<CityWork | null> {
  let catalogue: CompanyCatalogue;
  try {
    catalogue = await fetchCompanies(signal);
  } catch (error) {
    if (signal.aborted) throw error;
    console.warn('The companies did not load:', error);
    if (mode === 'free') return null;
    throw new Error('The companies could not be loaded. Check the connection and try again.', {
      cause: error,
    });
  }
  signal.throwIfAborted();
  const director = createCareer({
    storage: defaultStoryStorage(),
    catalogue,
    seed: Math.floor(Math.random() * 2 ** 31),
    freeWork: mode === 'free',
    // Or a load cancelled from here on would leave the first morning of a career nobody began.
    held: true,
  });
  return {
    layer: createCareerLayer({
      catalogue: () => Promise.resolve(catalogue),
      director,
      kind: mode,
    }),
    ...(mode === 'career' ? { startsAt: { x: CAREER_HOME.x, z: CAREER_HOME.z } } : {}),
    startOver: () => {
      director.startOver();
    },
    keep: () => {
      director.keep();
    },
  };
}
