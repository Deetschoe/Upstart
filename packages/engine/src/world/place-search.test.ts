import { readFileSync } from 'node:fs';

import { beforeAll, describe, expect, it } from 'vitest';

import { stopPin, STOPS } from '../bay/transit.js';
import { createSavedPlaces, placeOf, withSavedPins } from '../gameplay/saved-places.js';
import type { MapPin } from '../ui/map-pins.js';
import { createPlaceFinder, type PlaceFinder } from './place-search.js';
import { createAddressBook } from './sf-addresses.js';
import { SIGHT_PINS } from './sight-pins.js';

const TEXT = readFileSync(new URL('../../../../content/sf/addresses.txt', import.meta.url), 'utf8');
const HERE = { x: -1300, z: 300 };

const PINS: readonly MapPin[] = [
  ...SIGHT_PINS,
  { id: 'cafe near', name: 'The Mill', kind: 'cafe', x: -1100, z: 200 },
  { id: 'cafe far', name: 'Ritual Coffee', kind: 'cafe', x: 500, z: 1500 },
  { id: 'shop', name: 'Corner Store', kind: 'shop', x: 0, z: 0 },
  {
    id: 'building a',
    name: '510 Townsend',
    kind: 'company',
    x: 1500,
    z: 300,
    within: [
      { name: 'Stripe', type: 'money' },
      { name: 'Airtable', type: 'tools' },
    ],
  },
  {
    id: 'building b',
    name: 'Anthropic',
    kind: 'company',
    x: 1200,
    z: -900,
    within: [{ name: 'Anthropic', type: 'ai' }],
  },
  ...STOPS.map(stopPin),
  { id: 'friend 1', name: 'Marta', kind: 'friend', x: 900, z: 0 },
];

describe('searching the map', () => {
  const saved = createSavedPlaces({ getItem: () => null, setItem: () => undefined });
  let finder: PlaceFinder;
  const first = (text: string): string | undefined => finder.find(text, HERE).hits[0]?.name;

  beforeAll(async () => {
    finder = createPlaceFinder({
      pins: () => withSavedPins(PINS, saved),
      own: saved,
      hasAddresses: () => true,
      loadBook: async () => Promise.resolve(createAddressBook(TEXT)),
      frontOf: ({ x, z, outRad }) => ({ x, z, headingRad: outRad ?? 0 }),
    });
    expect(finder.find('1025 steiner', HERE).hits).toEqual([]);
    await finder.open();
  });

  it('finds the stations of the train, and what a sight is called by those who live there', () => {
    for (const [text, name] of [
      ['Embarcadero station', 'Embarcadero'],
      ['embarcadero bart', 'Embarcadero'],
      ['16th St Mission', '16th St Mission'],
      ['24th St Mission', '24th St Mission'],
      ['Montgomery', 'Montgomery St'],
      ['Balboa Park bart', 'Balboa Park'],
      ['calle 24', '24th Street'],
      ['Dragon Gate', 'Chinatown'],
      ['chinatown', 'Chinatown'],
      ['cable car', 'Powell Street Turntable'],
    ] as const) {
      expect(first(text), text).toBe(name);
    }
    for (const text of ['bart', 'train', 'subway']) {
      const stops = finder.find(text, HERE).hits.filter(({ pin }) => pin.transit !== undefined);
      expect(stops.length, text).toBeGreaterThan(4);
    }
  });

  it('finds an address however it is written', () => {
    for (const text of [
      '1025 Steiner',
      '1025 steiner street',
      '1025 STEINER ST.',
      '1025 stiener',
    ]) {
      const [hit] = finder.find(text, HERE).hits;
      expect(hit?.name).toBe('1025 Steiner St');
      expect(hit?.pin).toMatchObject({ kind: 'spot' });
      expect(hit?.pin.headingRad).toBeDefined();
      expect(hit?.awayM).toBeLessThan(400);
    }
  });

  it('finds a company behind a door it shares', () => {
    const [hit] = finder.find('airtabel', HERE).hits;
    expect(hit).toMatchObject({ name: 'Airtable', note: '510 Townsend' });
    expect(hit?.pin.id).toBe('building a');
    expect(first('anthropic')).toBe('Anthropic');
  });

  it('takes a few letters, a mistake or a kind of place', () => {
    expect(first('strip')).toBe('Stripe');
    expect(first('alamo')).toBe('Alamo Square');
    expect(first('almo square')).toBe('Alamo Square');
    expect(first('marta')).toBe('Marta');
    expect(first('sfo')).toBe('SFO Airport');
    expect(first('cafe')).toBe('The Mill');
  });

  it('says when a number is on no street here', () => {
    const { hits, isOutside } = finder.find('99999 steiner', HERE);
    expect(isOutside).toBe(true);
    expect(hits).toEqual([]);
  });

  it('starts with home, the last ones and what is near', () => {
    saved.setHome({ id: 'at 1025 Steiner St', name: '1025 Steiner St', x: -1200, z: 100 });
    finder.picked(PINS.find(({ id }) => id === 'building b') ?? PINS[0]!);
    const names = finder.find('', HERE).hits.map(({ name }) => name);
    expect(names.slice(0, 2)).toEqual(['Home', 'Anthropic']);
    expect(names).toContain('Alamo Square');
    expect(first('home')).toBe('Home');
    expect(first('1025 steiner')).toMatch(/Home|1025 Steiner St/);
    saved.setHome(null);
  });

  it('keeps nothing of a friend', () => {
    const friend = PINS.find(({ kind }) => kind === 'friend');
    const before = saved.recent.length;
    if (friend) finder.picked(friend);
    expect(saved.recent).toHaveLength(before);
    expect(friend && placeOf(friend).id).toBe('friend 1');
  });
});
