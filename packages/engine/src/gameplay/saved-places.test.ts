import { describe, expect, it } from 'vitest';

import type { MapPin } from '../ui/map-pins.js';
import {
  createSavedPlaces,
  MOST_RECENT,
  MOST_SAVED,
  placeOf,
  readSavedPlaces,
  SAVED_PLACES_KEY,
  savedPin,
  withSavedPins,
  type SavedStorage,
} from './saved-places.js';

function memory(text: string | null = null): SavedStorage & { text: string | null } {
  return {
    text,
    getItem(key) {
      return key === SAVED_PLACES_KEY ? this.text : null;
    },
    setItem(_, value) {
      this.text = value;
    },
  };
}

const cafe: MapPin = { id: 'cafe a', name: 'A Cafe', kind: 'cafe', x: 10, z: 20 };
const house: MapPin = {
  id: 'at 100 Main St',
  name: '100 Main St',
  kind: 'spot',
  x: 1.234,
  z: 5,
  headingRad: 1,
};

describe('the home everybody has', () => {
  const flat = { ...placeOf(house), id: 'flat', name: 'Your flat' };

  it('is home until another one is chosen, and again when that one is given up', () => {
    const storage = memory();
    const places = createSavedPlaces(storage, flat);
    expect(places.home?.id).toBe('flat');
    expect(places.isHomeChosen).toBe(false);
    expect(storage.text).toBeNull();

    places.setHome(placeOf(cafe));
    expect(places.isHomeChosen).toBe(true);
    expect(createSavedPlaces(storage, flat).home?.id).toBe('cafe a');

    places.setHome(null);
    expect(places.home?.id).toBe('flat');
  });

  it('is called Home on the map, in place of its own name', () => {
    const pin: MapPin = { id: 'flat', name: 'Your flat', kind: 'home', x: 1, z: 2 };
    const places = createSavedPlaces(memory(), flat);
    expect(withSavedPins([pin], places).find(({ id }) => id === 'flat')?.name).toBe('Home');
    places.setHome(placeOf(cafe));
    expect(withSavedPins([pin], places).find(({ id }) => id === 'flat')?.name).toBe('Your flat');
  });
});

describe('saved places', () => {
  it('can have a picture of their own, which is still there the next time', () => {
    const storage = memory();
    const first = createSavedPlaces(storage);
    first.toggleStar(placeOf(cafe));
    first.setIcon(cafe.id, 'love');
    first.setIcon('nowhere', 'love');
    const again = createSavedPlaces(storage);
    expect(again.starred).toMatchObject([{ id: cafe.id, icon: 'love' }]);
    expect(savedPin(again.starred[0] ?? placeOf(cafe)).own).toBe('love');
    // One that somebody wrote in by hand is no picture.
    const text = (storage.text ?? '').replace('love', 'skull');
    expect(readSavedPlaces(text).starred[0]).not.toHaveProperty('icon');
  });

  it('are there again the next time', () => {
    const storage = memory();
    const first = createSavedPlaces(storage);
    first.setHome(placeOf(house));
    expect(first.toggleStar(placeOf(cafe))).toBe(true);
    first.remember(placeOf(cafe));

    const again = createSavedPlaces(storage);
    expect(again.home).toEqual({ id: house.id, name: house.name, x: 1.2, z: 5, headingRad: 1 });
    expect(again.starred.map(({ id }) => id)).toEqual(['cafe a']);
    expect(again.recent.map(({ id }) => id)).toEqual(['cafe a']);
    expect(again.isHome(house.id)).toBe(true);
    expect(again.toggleStar(placeOf(cafe))).toBe(false);
    expect(again.starred).toEqual([]);
  });

  it('stay few enough to keep', () => {
    const places = createSavedPlaces(memory());
    for (let n = 0; n < MOST_SAVED + 9; n += 1) {
      const place = { id: String(n), name: String(n), x: n, z: n };
      places.toggleStar(place);
      places.remember(place);
    }
    expect(places.starred).toHaveLength(MOST_SAVED);
    expect(places.recent).toHaveLength(MOST_RECENT);
    expect(places.recent[0]?.id).toBe(String(MOST_SAVED + 8));
  });

  it('survive anything that is in the storage', () => {
    for (const text of [null, '', '{', '3', '[]', '{"version":9}', '{"version":1,"home":4}']) {
      expect(readSavedPlaces(text)).toEqual({ home: null, starred: [], recent: [] });
    }
    const good = { id: 'a', name: 'A', x: 1, z: 2 };
    const starred = [good, good, { ...good, id: 'b', x: null }, { ...good, id: 'c', z: 1e9 }, 7];
    const read = readSavedPlaces(JSON.stringify({ version: 1, starred }));
    expect(read.starred).toEqual([good]);
    expect(() => {
      createSavedPlaces({
        getItem: () => {
          throw new Error('switched off');
        },
        setItem: () => {
          throw new Error('full');
        },
      }).setHome(good);
    }).not.toThrow();
  });

  it('tell whoever asked, until they have heard enough', () => {
    const places = createSavedPlaces(memory());
    let told = 0;
    const stop = places.subscribe(() => {
      told += 1;
    });
    places.setHome(placeOf(cafe));
    stop();
    places.setHome(null);
    expect(told).toBe(1);
    expect(places.version).toBe(2);
  });
});

describe('the map with them on it', () => {
  it('is the same list while there are none', () => {
    const pins = [cafe];
    expect(withSavedPins(pins, { home: null, starred: [] })).toBe(pins);
  });

  it('marks what is there and adds what is not', () => {
    const pins = withSavedPins([cafe], { home: placeOf(house), starred: [placeOf(cafe)] });
    expect(pins).toEqual([
      { ...cafe, mark: 'star' },
      expect.objectContaining({ id: house.id, kind: 'home', name: 'Home', note: '100 Main St' }),
    ]);
  });

  it('keeps the real name of a home that is given a star as well', () => {
    const [home] = withSavedPins([], { home: placeOf(house), starred: [] });
    expect(home && placeOf(home).name).toBe('100 Main St');
  });
});
