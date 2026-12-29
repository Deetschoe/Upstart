/**
 * The places a player has made their own: a home, a few with a star, and where they last went
 * looking.
 *
 * Kept in this browser and nowhere else. It may well be somebody's real address, so nothing here
 * is ever sent to a friend, put into a link or written to a log.
 */

import type { MapPin } from '../ui/map-pins.js';

export const SAVED_PLACES_KEY = 'upstart.places';
const VERSION = 1;
export const MOST_SAVED = 60;
export const MOST_RECENT = 6;
const MOST_LETTERS = 80;
/** Farther out than the airport. A number past this came from something broken. */
const FARTHEST_M = 40_000;

/** The pictures a player can give a place of their own. The names are those of the map's icons. */
export const PLACE_ICONS = Object.freeze([
  'star',
  'love',
  'work',
  'cafe',
  'drink',
  'shop',
  'park',
  'landmark',
  'sleep',
  'drive',
  'photo',
  'friend',
] as const);
export type PlaceIcon = (typeof PLACE_ICONS)[number];

/** Somewhere to go back to. It is written out whole, since what it was made of may be gone. */
export interface SavedPlace {
  /** That of the pin it was made from, so that both are known to be one place. */
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly z: number;
  /** Out of its door, where it has one. */
  readonly headingRad?: number;
  /** The picture they gave it. Without one it has the star, or that of what it is. */
  readonly icon?: PlaceIcon;
}

export type SavedStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface SavedPlaces {
  readonly home: SavedPlace | null;
  /** They said so themselves. Otherwise it is where the game has given them a bed. */
  readonly isHomeChosen: boolean;
  /** Those with a star, the newest first. */
  readonly starred: readonly SavedPlace[];
  /** What was picked in a search, the last first. */
  readonly recent: readonly SavedPlace[];
  /** Counts up with every change. */
  readonly version: number;
  /** `null` goes back to the home everybody has, where there is one. */
  setHome(place: SavedPlace | null): void;
  /** Adds a star, or takes it away again. True when it has one now. */
  toggleStar(place: SavedPlace): boolean;
  /** Another picture for a place that has a star. */
  setIcon(id: string, icon: PlaceIcon): void;
  remember(place: SavedPlace): void;
  isHome(id: string): boolean;
  isStarred(id: string): boolean;
  /** Told after every change. Returns the way to stop being told. */
  subscribe(listener: () => void): () => void;
}

interface Kept {
  readonly home: SavedPlace | null;
  readonly starred: readonly SavedPlace[];
  readonly recent: readonly SavedPlace[];
}
const NOTHING: Kept = Object.freeze({ home: null, starred: [], recent: [] });

const tenth = (metres: number): number => Math.round(metres * 10) / 10;

/** What a bare point on the map is called, and what it is called once it is somebody's own. */
export const BARE_SPOT = 'This spot';
const OWN_SPOT = 'My place';

/** What there is to keep of a pin on the map. */
export function placeOf(pin: MapPin): SavedPlace {
  const { id, x, z, headingRad } = pin;
  // The pin of a home is called just that, and what it really is stands under it.
  const isHome = pin.kind === 'home' && pin.mark === 'home';
  const called = isHome ? (pin.note ?? OWN_SPOT) : pin.name;
  const name = called === BARE_SPOT ? OWN_SPOT : called;
  return {
    id,
    name: name.slice(0, MOST_LETTERS),
    x: tenth(x),
    z: tenth(z),
    ...(headingRad === undefined ? {} : { headingRad: Math.round(headingRad * 100) / 100 }),
  };
}

function readPlace(value: unknown): SavedPlace | null {
  if (typeof value !== 'object' || value === null) return null;
  const get = (name: string): unknown => Reflect.get(value, name);
  const [id, name, x, z, headingRad] = ['id', 'name', 'x', 'z', 'headingRad'].map(get);
  const isPlace = (metres: unknown): metres is number =>
    typeof metres === 'number' && Math.abs(metres) <= FARTHEST_M;
  if (typeof id !== 'string' || typeof name !== 'string' || !isPlace(x) || !isPlace(z)) return null;
  if (id === '' || name.trim() === '' || id.length > MOST_LETTERS * 2) return null;
  const icon = PLACE_ICONS.find((one) => one === get('icon'));
  const isTurned = typeof headingRad === 'number' && Number.isFinite(headingRad);
  return {
    id,
    name: name.slice(0, MOST_LETTERS),
    x,
    z,
    ...(isTurned ? { headingRad } : {}),
    ...(icon === undefined ? {} : { icon }),
  };
}

function readPlaces(value: unknown, most: number): readonly SavedPlace[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value
    .map(readPlace)
    .filter((place): place is SavedPlace => {
      if (place === null || seen.has(place.id)) return false;
      seen.add(place.id);
      return true;
    })
    .slice(0, most);
}

/** Whatever of it can be understood. A place that cannot is left out, and the rest stays. */
export function readSavedPlaces(text: string | null): Kept {
  try {
    const saved: unknown = JSON.parse(text ?? 'null');
    if (typeof saved !== 'object' || saved === null) return NOTHING;
    if (Reflect.get(saved, 'version') !== VERSION) return NOTHING;
    return {
      home: readPlace(Reflect.get(saved, 'home')),
      starred: readPlaces(Reflect.get(saved, 'starred'), MOST_SAVED),
      recent: readPlaces(Reflect.get(saved, 'recent'), MOST_RECENT),
    };
  } catch {
    return NOTHING;
  }
}

/** The browser's own, or a notebook that is thrown away where that is switched off. */
function browserStorage(): SavedStorage {
  try {
    return localStorage;
  } catch {
    return { getItem: () => null, setItem: () => undefined };
  }
}

/** @param given The home of whoever has not said that they live anywhere else. Never stored. */
export function createSavedPlaces(
  storage: SavedStorage = browserStorage(),
  given: SavedPlace | null = null,
): SavedPlaces {
  let kept = NOTHING;
  try {
    kept = readSavedPlaces(storage.getItem(SAVED_PLACES_KEY));
  } catch {
    // Storage that may not be read is storage with nothing in it.
  }
  let version = 0;
  const listeners = new Set<() => void>();

  function keep(next: Partial<Kept>): void {
    kept = { ...kept, ...next };
    version += 1;
    try {
      storage.setItem(SAVED_PLACES_KEY, JSON.stringify({ version: VERSION, ...kept }));
    } catch {
      // Full or switched off: it lasts for this visit.
    }
    for (const listener of [...listeners]) listener();
  }
  const without = (list: readonly SavedPlace[], id: string): readonly SavedPlace[] =>
    list.filter((place) => place.id !== id);

  const homeNow = (): SavedPlace | null => kept.home ?? given;

  return {
    get home() {
      return homeNow();
    },
    get isHomeChosen() {
      return kept.home !== null;
    },
    get starred() {
      return kept.starred;
    },
    get recent() {
      return kept.recent;
    },
    get version() {
      return version;
    },
    setHome(place): void {
      keep({ home: place });
    },
    toggleStar(place): boolean {
      const isOn = kept.starred.some(({ id }) => id === place.id);
      const others = without(kept.starred, place.id);
      keep({ starred: isOn ? others : [place, ...others].slice(0, MOST_SAVED) });
      return !isOn;
    },
    setIcon(id, icon): void {
      if (kept.starred.find((place) => place.id === id)?.icon === icon) return;
      keep({ starred: kept.starred.map((one) => (one.id === id ? { ...one, icon } : one)) });
    },
    remember(place): void {
      if (kept.recent[0]?.id === place.id) return;
      keep({ recent: [place, ...without(kept.recent, place.id)].slice(0, MOST_RECENT) });
    },
    isHome: (id) => homeNow()?.id === id,
    isStarred: (id) => kept.starred.some((place) => place.id === id),
    subscribe(listener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const ownIcon = ({ icon }: SavedPlace): Pick<MapPin, 'own'> =>
  icon === undefined ? {} : { own: icon };

/** A place with a star that is nothing else on the map. */
export function savedPin(place: SavedPlace): MapPin {
  const { id, name, x, z, headingRad } = place;
  const turned = headingRad === undefined ? {} : { headingRad };
  return { id, name, x, z, ...turned, ...ownIcon(place), kind: 'saved', mark: 'star' };
}

/**
 * The pins of the map with the player's own places among them. One that is there already gets a
 * mark, so that a cafe with a star is still a cafe; anywhere else gets a pin of its own.
 */
export function withSavedPins(
  pins: readonly MapPin[],
  { home, starred }: Pick<SavedPlaces, 'home' | 'starred'>,
): readonly MapPin[] {
  if (home === null && starred.length === 0) return pins;
  const stars = new Map(starred.map((place) => [place.id, place]));
  const all = pins.map((pin): MapPin => {
    if (pin.id === home?.id) {
      // A cafe somebody lives in is still that cafe. The player's own flat is just home.
      const called = pin.kind === 'home' ? { name: 'Home', note: pin.name } : {};
      return { ...pin, ...called, mark: 'home' };
    }
    const star = stars.get(pin.id);
    if (star === undefined) return pin;
    stars.delete(pin.id);
    return { ...pin, mark: 'star', ...ownIcon(star) };
  });
  if (home !== null) {
    stars.delete(home.id);
    if (!pins.some(({ id }) => id === home.id)) {
      const note = home.name === OWN_SPOT ? {} : { note: home.name };
      all.push({ ...home, ...note, name: 'Home', kind: 'home', mark: 'home' });
    }
  }
  for (const place of stars.values()) all.push(savedPin(place));
  return all;
}
