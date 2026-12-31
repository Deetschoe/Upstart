/**
 * Finding a place by its name: startups, cafes, shops, parks, sights, friends, the player's own
 * places and every address, from a few letters typed in a hurry.
 *
 * Everything is found right here. What somebody types into a map says where they live, so it goes
 * to nobody, and the city's streets are a file of ours (`sf-addresses.ts`).
 */

import { COMPANY_TYPES } from '../career/company-types.js';
import { placeOf, type SavedPlaces } from '../gameplay/saved-places.js';
import type { MapPin } from '../ui/map-pins.js';
import { nameFit, plainWords } from './fuzzy.js';
import type { AddressAnswer, AddressBook, Front, StreetSpot } from './sf-addresses.js';

export interface PlaceHit {
  /** What to take the map to and to mark. An address is a pin like any other. */
  readonly pin: MapPin;
  readonly name: string;
  /** A few words under it, or nothing. */
  readonly note: string;
  /** From where the player is. */
  readonly awayM: number;
}

export interface PlaceAnswer {
  /** The best first. */
  readonly hits: readonly PlaceHit[];
  /** It was an address, of a street or a number that this city does not have. */
  readonly isOutside: boolean;
}

interface Point {
  readonly x: number;
  readonly z: number;
}

const FIT_LEAST = 0.45;
const MOST_HITS = 8;
/** Between two that fit as well as each other, the one round the corner is meant. */
const NEAR_BONUS = 0.08;
const NEAR_M = 1200;
const OWN_BONUS = 0.12;
/** What a word like "cafe" is worth against a cafe that is called so. */
const KIND_WORTH = 0.72;

/** What else people call each kind of place. */
const KIND_WORDS: Readonly<Record<MapPin['kind'], string>> = Object.freeze({
  company: 'startup company office job',
  cafe: 'cafe coffee',
  food: 'restaurant food dinner lunch eat',
  shop: 'shop store',
  park: 'park garden',
  landmark: 'sight landmark',
  airport: 'airport sfo plane',
  home: 'home house',
  saved: 'saved star favourite favorite',
  friend: 'friend',
  police: '',
  spot: '',
});

const STOP_WORDS = Object.freeze(['station', 'bart', 'bart station']);
const STOP_KIND = 'bart train station subway metro';

export const addressPin = (spot: StreetSpot, front: Front): MapPin => ({
  id: `at ${spot.label}`,
  name: spot.label,
  kind: 'spot',
  x: front.x,
  z: front.z,
  ...(spot.outRad === undefined ? {} : { headingRad: front.headingRad }),
});

/**
 * @param answer What the address book made of the same text, or `null` while there is none yet.
 * @param frontOf The pavement in front of an address.
 */
export function searchPlaces(
  text: string,
  pins: readonly MapPin[],
  from: Point,
  answer: AddressAnswer | null,
  frontOf: (spot: StreetSpot) => Front,
): PlaceAnswer {
  const typed = plainWords(text);
  if (typed.length === 0) return { hits: [], isOutside: false };
  const found: { hit: PlaceHit; worth: number }[] = [];
  const add = (pin: MapPin, name: string, note: string, fit: number): void => {
    if (fit < FIT_LEAST) return;
    const awayM = Math.hypot(pin.x - from.x, pin.z - from.z);
    const isOwn = pin.mark !== undefined || pin.kind === 'friend';
    const worth = fit + NEAR_BONUS / (1 + awayM / NEAR_M) + (isOwn ? OWN_BONUS : 0);
    found.push({ hit: { pin, name, note, awayM }, worth });
  };

  for (const pin of pins) {
    const called = nameFit(typed, plainWords(pin.name));
    const noted = pin.note === undefined ? 0 : nameFit(typed, plainWords(pin.note));
    const also = Math.max(0, ...(pin.also ?? []).map((name) => nameFit(typed, plainWords(name))));
    // "Embarcadero station", and "bart" alone for all of them.
    const stop =
      pin.transit === undefined
        ? 0
        : Math.max(
            ...STOP_WORDS.map((word) => nameFit(typed, plainWords(`${pin.name} ${word}`))),
          );
    const words = plainWords(pin.transit === undefined ? KIND_WORDS[pin.kind] : STOP_KIND);
    const kind =
      typed.length === 1 ? Math.max(0, ...words.map((w) => nameFit(typed, [w]))) * KIND_WORTH : 0;
    const within = pin.within ?? [];
    if (within.length === 0 || kind > called) {
      add(pin, pin.name, pin.note ?? '', Math.max(called, noted, kind, also, stop));
      continue;
    }
    // Somebody looks for the company, and not for the door it shares with nine others.
    let best = 0;
    for (const { name, type } of within) {
      const fit = nameFit(typed, plainWords(name));
      best = Math.max(best, fit);
      const what = type === 'other' ? '' : COMPANY_TYPES[type];
      add(pin, name, within.length > 1 ? pin.name : what, fit);
    }
    if (called > best) add(pin, pin.name, '', called);
  }
  const isNumbered = /^\d+$/.test(typed[0] ?? '') && typed.length > 1;
  for (const spot of answer?.spots ?? []) {
    // A number and a street can only be an address. A street alone is less than a place on it.
    const worth = spot.fit * (isNumbered ? 1 : spot.label.includes('&') ? 0.95 : 0.86);
    if (worth < FIT_LEAST) continue;
    add(addressPin(spot, frontOf(spot)), spot.label, '', worth + (isNumbered ? 0.1 : 0));
  }
  found.sort((a, b) => b.worth - a.worth || a.hit.awayM - b.hit.awayM);
  const seen = new Set<string>();
  const hits = found.flatMap(({ hit }) => {
    const id = `${hit.pin.id}|${hit.name}`;
    if (seen.has(id)) return [];
    seen.add(id);
    return [hit];
  });
  return { hits: hits.slice(0, MOST_HITS), isOutside: answer?.isOutside === true };
}

/** With nothing typed yet: home, what was looked for last, what has a star, and what is near. */
export function suggestPlaces(
  pins: readonly MapPin[],
  own: Pick<SavedPlaces, 'home' | 'starred' | 'recent'>,
  from: Point,
): readonly PlaceHit[] {
  const known = new Map(pins.map((pin) => [pin.id, pin]));
  const seen = new Set<string>();
  const hits: PlaceHit[] = [];
  const add = (pin: MapPin | undefined): void => {
    if (pin === undefined || seen.has(pin.id) || hits.length >= MOST_HITS) return;
    seen.add(pin.id);
    const awayM = Math.hypot(pin.x - from.x, pin.z - from.z);
    hits.push({ pin, name: pin.name, note: pin.note ?? '', awayM });
  };
  if (own.home !== null) add(known.get(own.home.id));
  for (const place of own.recent) add(known.get(place.id) ?? { ...place, kind: 'spot' });
  for (const { id } of own.starred.slice(0, 3)) add(known.get(id));
  const near = pins
    .filter(({ kind }) => kind !== 'spot')
    .map((pin) => ({ pin, m: Math.hypot(pin.x - from.x, pin.z - from.z) }))
    .sort((a, b) => a.m - b.m);
  // One of each, or a street of startups would be all there is to see.
  const kinds = new Set<string>();
  for (const { pin } of near) {
    if (kinds.has(pin.kind)) continue;
    kinds.add(pin.kind);
    add(pin);
  }
  return hits;
}

export interface PlaceFinderHost {
  /** The pins of the map as it is now. */
  readonly pins: () => readonly MapPin[];
  readonly own: SavedPlaces;
  /** Whether the streets of the address book are the ones out there. */
  readonly hasAddresses: () => boolean;
  readonly loadBook: () => Promise<AddressBook>;
  readonly frontOf: (spot: StreetSpot) => Front;
}

/** One search for the big map and for whatever else has a field to type in. */
export interface PlaceFinder {
  /** Somebody is about to type: gets the address book, the first time. Resolves once it is there. */
  open(): Promise<void>;
  /** Suggestions, where nothing has been typed. */
  find(text: string, from: Point): PlaceAnswer;
  /** It was picked, and is suggested the next time. */
  picked(pin: MapPin): void;
}

export function createPlaceFinder(host: PlaceFinderHost): PlaceFinder {
  const { own, pins } = host;
  let book: AddressBook | null = null;
  return {
    async open(): Promise<void> {
      if (book !== null || !host.hasAddresses()) return;
      try {
        book = await host.loadBook();
      } catch {
        // Offline before it was ever fetched. The places are found all the same.
      }
    },
    find(text, from): PlaceAnswer {
      if (text.trim() === '') return { hits: suggestPlaces(pins(), own, from), isOutside: false };
      const answer = host.hasAddresses() ? (book?.find(text, from) ?? null) : null;
      return searchPlaces(text, pins(), from, answer, host.frontOf);
    },
    picked(pin): void {
      if (pin.kind !== 'friend') own.remember(placeOf(pin));
    },
  };
}
