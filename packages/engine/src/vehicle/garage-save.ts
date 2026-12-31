/**
 * What the player owns, in the save of the mode they own it in: the story has a garage of its
 * own, as it has a wallet of its own.
 */

import { usedModel } from './used-models.js';

export const GARAGE_KEYS = {
  story: 'upstart.garage.story',
  online: 'upstart.garage',
};

export interface OwnedVehicle {
  /** Which one, see `used-models.ts`. There is one of each in the city. */
  readonly model: string;
  readonly paid: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly headingRad: number;
  /** Only about there: it is put at the nearest kerb once that is known. */
  readonly isRough?: true;
}

/** What was agreed, and with whom. One at a time: nobody can drive two home. */
export interface Deal {
  readonly key: string;
  readonly model: string;
  readonly dollars: number;
  /** The seller keeps it for a while from here on. */
  readonly day: number;
}

/** What was offered for an advert, and what came back. */
export interface Haggle {
  readonly key: string;
  readonly offer: number;
  readonly kind: 'yes' | 'no' | 'counter';
  readonly dollars: number;
  readonly says: string;
}

export interface Garage {
  readonly seed: number;
  /** The first day of it: the market counts from there. */
  readonly since: number;
  /** The last day the market was open. An earlier one is another game. */
  readonly day: number;
  readonly owned: readonly OwnedVehicle[];
  readonly deal: Deal | null;
  readonly haggles: readonly Haggle[];
  /** Keys of the adverts the player has bought from. */
  readonly taken: readonly string[];
}

const MOST_HAGGLES = 24;
const MOST_TAKEN = 24;

export const emptyGarage = (seed: number, day = 0): Garage => ({
  seed,
  since: day,
  day,
  owned: [],
  deal: null,
  haggles: [],
  taken: [],
});

/** Storage that is full or forbidden costs the player what was in it on a reload, not the game. */
export function attempt<T>(what: () => T): T | null {
  try {
    return what();
  } catch {
    return null;
  }
}

type Raw = Readonly<Record<string, unknown>>;
const isRaw = (value: unknown): value is Raw => typeof value === 'object' && value !== null;
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

/** Whether it has all of these words, all of these numbers, and nothing owed to the player. */
const has = (value: unknown, words: readonly string[], numbers: readonly string[]): boolean =>
  isRaw(value) &&
  words.every((key) => typeof value[key] === 'string') &&
  numbers.every((key) => isNumber(value[key])) &&
  !['paid', 'dollars', 'offer'].some((key) => Number(value[key]) < 0) &&
  (typeof value['model'] !== 'string' || usedModel(value['model']) !== null);

const isOwned = (value: unknown): value is OwnedVehicle =>
  has(value, ['model'], ['paid', 'x', 'y', 'z', 'headingRad']);
const isDeal = (value: unknown): value is Deal => has(value, ['key', 'model'], ['dollars', 'day']);
const isHaggle = (value: unknown): value is Haggle =>
  has(value, ['key', 'says', 'kind'], ['offer', 'dollars']);

/** One broken entry costs that entry and not the garage. */
export function parseGarage(text: string | null): Garage | null {
  const raw: unknown = attempt(() => JSON.parse(text ?? ''));
  if (!isRaw(raw)) return null;
  const { seed, since, day } = raw;
  if (!isNumber(seed) || !isNumber(since) || !isNumber(day)) return null;
  const owned = listOf(raw['owned']).filter(isOwned);
  return {
    seed,
    since,
    day,
    taken: listOf(raw['taken'])
      .filter((key) => typeof key === 'string')
      .slice(-MOST_TAKEN),
    // There is one of each.
    owned: owned.filter(({ model }, i) => owned.findIndex((one) => one.model === model) === i),
    deal: isDeal(raw['deal']) ? raw['deal'] : null,
    haggles: listOf(raw['haggles']).filter(isHaggle).slice(-MOST_HAGGLES),
  };
}

export const withHaggle = (garage: Garage, haggle: Haggle): Garage => ({
  ...garage,
  haggles: [...garage.haggles.filter(({ key }) => key !== haggle.key), haggle].slice(-MOST_HAGGLES),
});

/** An advert somebody has bought from does not come back, whatever becomes of the car. */
export const withTaken = (garage: Garage, key: string): Garage => ({
  ...garage,
  taken: [...garage.taken.filter((one) => one !== key), key].slice(-MOST_TAKEN),
});

export function withOwned(garage: Garage, vehicle: OwnedVehicle): Garage {
  const others = garage.owned.filter(({ model }) => model !== vehicle.model);
  return { ...garage, owned: [...others, vehicle] };
}

export const withoutOwned = (garage: Garage, model: string): Garage => ({
  ...garage,
  owned: garage.owned.filter((one) => one.model !== model),
});
