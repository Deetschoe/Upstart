import { describe, expect, it } from 'vitest';

import {
  countPins,
  filterPins,
  flipGroup,
  flipType,
  groupsHere,
  NO_FILTER,
  readFilter,
  stepFilter,
  writeFilter,
} from './map-filter.js';
import { groupingScale, groupPins, placesIn } from './map-groups.js';
import type { MapPin } from './map-pins.js';

const TOWER: MapPin = {
  id: 'tower',
  name: '101 Main Street',
  kind: 'company',
  x: 0,
  z: 0,
  within: [
    { name: 'Heartbeat', type: 'health' },
    { name: 'Robot', type: 'ai' },
    { name: 'Other robot', type: 'ai' },
  ],
};
const PINS: readonly MapPin[] = [
  TOWER,
  {
    id: 'bank',
    name: 'Bank',
    kind: 'company',
    x: 20,
    z: 0,
    within: [{ name: 'Bank', type: 'money' }],
  },
  { id: 'beans', name: 'Beans', kind: 'cafe', x: 10, z: 0 },
  { id: 'lawn', name: 'Lawn', kind: 'park', x: 5, z: 5 },
  { id: 'plane', name: 'Airport', kind: 'airport', x: 900, z: 0 },
];
const ids = (pins: readonly MapPin[]): string[] => pins.map(({ id }) => id);
/** What was asked for, without the parks and sights that stay to find one's way by. */
const asked = (pins: readonly MapPin[]): readonly MapPin[] =>
  pins.filter(({ isQuiet }) => isQuiet !== true);

describe('the filters of the map', () => {
  it('counts companies rather than the doors they share', () => {
    const { groups, types } = countPins(PINS);
    expect(groups).toEqual({
      startups: 4,
      cafes: 1,
      food: 0,
      shops: 0,
      parks: 1,
      sights: 1,
      home: 0,
    });
    expect(types).toMatchObject({ ai: 2, health: 1, money: 1, hardware: 0 });
  });

  it('shows everything until something is chosen, and then only that', () => {
    expect(filterPins(PINS, NO_FILTER)).toBe(PINS);
    const parks = flipGroup(NO_FILTER, 'parks');
    expect(ids(asked(filterPins(PINS, parks)))).toEqual(['lawn']);
    expect(ids(asked(filterPins(PINS, flipGroup(parks, 'cafes'))))).toEqual(['beans', 'lawn']);
    expect(filterPins(PINS, flipGroup(parks, 'parks'))).toBe(PINS);
  });

  it('keeps parks and sights to find the way by, and says that they were not asked for', () => {
    const quiet = filterPins(PINS, flipGroup(NO_FILTER, 'cafes')).filter(({ isQuiet }) => isQuiet);
    expect(ids(quiet)).toEqual(['lawn', 'plane']);
  });

  it('never hides what the player saved', () => {
    const own: readonly MapPin[] = [
      { id: 'home', name: 'Home', kind: 'home', x: 0, z: 0, mark: 'home' },
      { ...TOWER, mark: 'star' },
      { id: 'at 1 Main St', name: '1 Main St', kind: 'saved', x: 9, z: 9, mark: 'star' },
    ];
    expect(ids(asked(filterPins(own, flipGroup(NO_FILTER, 'cafes'))))).toEqual(ids(own));
  });

  it('shows only the companies of a building that were asked for', () => {
    const startups = flipGroup(NO_FILTER, 'startups');
    const [robots, ...rest] = asked(filterPins(PINS, flipType(startups, 'ai')));
    expect(rest).toEqual([]);
    expect(robots?.name).toBe('101 Main Street');
    expect(robots?.within?.map(({ name }) => name)).toEqual(['Robot', 'Other robot']);
    // Alone behind the door, it is the company somebody is looking for and not the building.
    expect(filterPins(PINS, flipType(startups, 'health'))[0]?.name).toBe('Heartbeat');
    expect(flipGroup(flipType(startups, 'ai'), 'startups')).toEqual(NO_FILTER);
  });

  it('goes through them one at a time for a controller, past those with nothing in them', () => {
    const counts = countPins(PINS);
    const seen: string[] = [];
    let filter = NO_FILTER;
    do {
      seen.push([...filter.groups, ...filter.types].join(' '));
      filter = stepFilter(filter, 1, counts);
    } while (filter.groups.length > 0);
    expect(seen).toEqual([
      '',
      'startups',
      'startups ai',
      'startups health',
      'startups money',
      'cafes',
      'parks',
      'sights',
    ]);
    expect(stepFilter(NO_FILTER, -1, counts).groups).toEqual(['sights']);
  });

  it('numbers the kinds that are there, with no gap for one that is not', () => {
    const pins: readonly MapPin[] = [
      { id: 'a', name: 'A', kind: 'park', x: 0, z: 0 },
      { id: 'b', name: 'B', kind: 'cafe', x: 0, z: 0 },
    ];
    expect(groupsHere(countPins(pins))).toEqual(['cafes', 'parks']);
  });

  it('remembers what was chosen, and survives a save it cannot read', () => {
    let saved = '';
    const store = {
      getItem: () => saved,
      setItem: (_: string, value: string) => {
        saved = value;
      },
    };
    const chosen = flipType(flipGroup(NO_FILTER, 'startups'), 'ai');
    writeFilter(store, chosen);
    expect(readFilter(store)).toEqual(chosen);
    for (saved of ['', '{', '7', '{"groups":["castles"],"types":["ai"]}']) {
      expect(readFilter(store)).toEqual(NO_FILTER);
    }
  });
});

describe('pins close together', () => {
  it('are one sign from far off and their own from near by', () => {
    const far = groupPins(PINS, groupingScale(0.05));
    expect(far.map(({ pins }) => ids(pins))).toEqual([
      ['tower', 'bank'],
      ['beans'],
      ['lawn'],
      ['plane'],
    ]);
    expect(placesIn(far[0]?.pins ?? [])).toBe(4);
    expect(far[0]?.x).toBe(10);
    expect(groupPins(PINS, groupingScale(2))).toHaveLength(PINS.length);
  });

  it('count the parks too once the whole city is on the map, and name them before that', () => {
    const lawns = [0, 60].map((x): MapPin => ({ id: `${x}`, name: 'Lawn', kind: 'park', x, z: 0 }));
    expect(groupPins(lawns, groupingScale(0.1))).toHaveLength(1);
    expect(groupPins(lawns, groupingScale(0.3))).toHaveLength(2);
  });

  it('keep their groups through the small steps of one zoom', () => {
    expect(groupingScale(0.13)).toBe(groupingScale(0.17));
    expect(groupingScale(0.13)).not.toBe(groupingScale(0.27));
  });

  it('never hides a friend, who is no kind of place', () => {
    const friend: MapPin = { id: 'friend:2', name: 'Ada', kind: 'friend', x: 5, z: 5 };
    const cafes = filterPins([...PINS, friend], { groups: ['cafes'], types: [] });
    expect(cafes).toContain(friend);
    expect(cafes).not.toContain(TOWER);
  });
});
