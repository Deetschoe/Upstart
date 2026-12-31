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
import { createCareer, loadCareerSummary, readTradeText, type TradeText } from '@upstart/game';
import { isCompanyCatalogue, type CompanyCatalogue, type CompanyTrade } from '@upstart/shared';

import {
  isNewPlayer,
  isStoryWelcomeDue,
  isUnderWay,
  knowsKeys,
  noteWelcomed,
} from './first-visit.js';

const COMPANIES_URL = '/content/companies/companies.json';

/** Until then the desk says that the work is being printed. After it, there is ordinary work. */
const TRADE_TIMEOUT_MS = 8000;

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

/** Beside the companies and not in the bundle: nobody needs more than the few trades they visit. */
async function fetchTradeText(trade: CompanyTrade): Promise<TradeText> {
  const url = `/content/companies/work/${trade}.txt`;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TRADE_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`${url} answered ${String(response.status)}`);
    return readTradeText(trade, await response.text());
  } catch (error) {
    console.warn('There is only ordinary work:', error);
    throw error;
  }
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
    tradeText: fetchTradeText,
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
