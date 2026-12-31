/**
 * What the player owns, in the save of the mode they own it in: the story has a garage of its
 * own, as it has a wallet of its own.
 */

import { usedModel } from './used-models.js';

export const GARAGE_KEYS = Object.freeze({
  story: 'upstart.garage.story',
  online: 'upstart.garage',
});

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

export const emptyGarage = (seed: number, day = 0): Garage =>
  Object.freeze({ seed, since: day, day, owned: [], deal: null, haggles: [], taken: [] });

type Raw = Readonly<Record<string, unknown>>;
const isRaw = (value: unknown): value is Raw => typeof value === 'object' && value !== null;
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const isPrice = (value: unknown): value is number => isNumber(value) && value >= 0;
const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

function ownedFrom(value: unknown): OwnedVehicle | null {
  if (!isRaw(value)) return null;
  const { model, paid, x, y, z, headingRad, isRough } = value;
  if (typeof model !== 'string' || usedModel(model) === null || !isPrice(paid)) return null;
  if (!isNumber(x) || !isNumber(y) || !isNumber(z) || !isNumber(headingRad)) return null;
  const owned = { model, paid, x, y, z, headingRad };
  return isRough === true ? { ...owned, isRough } : owned;
}

function dealFrom(value: unknown): Deal | null {
  if (!isRaw(value)) return null;
  const { key, model, dollars, day } = value;
  if (typeof key !== 'string' || typeof model !== 'string') return null;
  if (!isPrice(dollars) || !isNumber(day)) return null;
  return usedModel(model) === null ? null : { key, model, dollars, day };
}

function haggleFrom(value: unknown): Haggle | null {
  if (!isRaw(value)) return null;
  const { key, offer, kind, dollars, says } = value;
  if (typeof key !== 'string' || typeof says !== 'string') return null;
  if (!isPrice(offer) || !isPrice(dollars)) return null;
  if (kind !== 'yes' && kind !== 'no' && kind !== 'counter') return null;
  return { key, offer, kind, dollars, says };
}

/** One broken entry costs that entry and not the garage. */
export function parseGarage(text: string | null): Garage | null {
  if (text === null) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRaw(raw)) return null;
  const { seed, since, day } = raw;
  if (!isNumber(seed) || !isNumber(since) || !isNumber(day)) return null;
  const seen = new Set<string>();
  const owned = listOf(raw['owned'])
    .map(ownedFrom)
    .filter((one): one is OwnedVehicle => {
      if (one === null || seen.has(one.model)) return false;
      seen.add(one.model);
      return true;
    });
  return {
    seed,
    since,
    day,
    taken: listOf(raw['taken'])
      .filter((key) => typeof key === 'string')
      .slice(-MOST_TAKEN),
    owned,
    deal: dealFrom(raw['deal']),
    haggles: listOf(raw['haggles'])
      .map(haggleFrom)
      .filter((one) => one !== null)
      .slice(-MOST_HAGGLES),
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
