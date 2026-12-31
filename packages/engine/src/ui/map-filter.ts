/**
 * Which kinds of place the map shows.
 *
 * Nothing chosen is everything shown. Pressing a kind shows that and hides the rest, and pressing
 * a second adds it: one press answers "where are the cafés?", which is what a filter is for.
 *
 * What a map is read by stays, quietly: a park or a tower tells somebody where the cafés are. So
 * does whatever the player has put on it.
 */

import { COMPANY_TYPE_IDS, type CompanyType } from '../career/company-types.js';
import type { MapPin } from './map-pins.js';

export type MapGroup = 'startups' | 'cafes' | 'food' | 'shops' | 'parks' | 'sights' | 'home';

/** In the order of the buttons, with their names. */
export const MAP_GROUPS: Readonly<Record<MapGroup, string>> = Object.freeze({
  startups: 'Companies',
  cafes: 'Cafes',
  food: 'Food',
  shops: 'Shops',
  parks: 'Parks',
  sights: 'Sights',
  home: 'Mine',
});
export const MAP_GROUP_IDS = Object.freeze(Object.keys(MAP_GROUPS)) as readonly MapGroup[];

const GROUP_OF: Readonly<Record<MapPin['kind'], MapGroup | null>> = Object.freeze({
  company: 'startups',
  cafe: 'cafes',
  food: 'food',
  shop: 'shops',
  park: 'parks',
  landmark: 'sights',
  airport: 'sights',
  home: 'home',
  spot: null,
  friend: null,
  saved: 'home',
  police: null,
});

/** What several of a kind are called, as their button says it. */
export function groupName(kind: MapPin['kind']): string {
  const group = GROUP_OF[kind];
  return group === null ? '' : MAP_GROUPS[group];
}

export interface MapFilter {
  readonly groups: readonly MapGroup[];
  /** Which startups, while startups are chosen. Empty is all of them. */
  readonly types: readonly CompanyType[];
}

export const NO_FILTER: MapFilter = Object.freeze({ groups: [], types: [] });

export interface MapCounts {
  readonly groups: Readonly<Record<MapGroup, number>>;
  readonly types: Readonly<Record<CompanyType, number>>;
}

/** How many there are of each. Companies are counted, not the doors they share. */
export function countPins(pins: readonly MapPin[]): MapCounts {
  const groups = { startups: 0, cafes: 0, food: 0, shops: 0, parks: 0, sights: 0, home: 0 };
  const types = {
    ai: 0,
    tools: 0,
    science: 0,
    health: 0,
    money: 0,
    hardware: 0,
    moving: 0,
    people: 0,
    other: 0,
  };
  for (const { kind, within } of pins) {
    const group = GROUP_OF[kind];
    if (group !== null) groups[group] += within?.length ?? 1;
    for (const { type } of within ?? []) types[type] += 1;
  }
  return { groups, types };
}

/** The kinds this world has any of, which is what the buttons are and what the numbers count. */
export function groupsHere({ groups }: MapCounts): readonly MapGroup[] {
  return MAP_GROUP_IDS.filter((id) => groups[id] > 0);
}

const STAYS: ReadonlySet<MapPin['kind']> = new Set<MapPin['kind']>(['park', 'landmark', 'airport']);

const quietly = (pin: MapPin): MapPin => ({ ...pin, isQuiet: true });

/** The pins that are left, each with only those of its companies that were asked for. */
export function filterPins(pins: readonly MapPin[], filter: MapFilter): readonly MapPin[] {
  const { groups, types } = filter;
  if (groups.length === 0) return pins;
  return pins.flatMap((pin) => {
    // Whoever asks for cafes has not stopped wanting to know where their friends are.
    if (pin.kind === 'friend' || pin.kind === 'police') return [pin];
    const group = GROUP_OF[pin.kind];
    if (pin.mark !== undefined || pin.kind === 'home') return [pin];
    if (group === null) return [];
    if (!groups.includes(group)) return STAYS.has(pin.kind) ? [quietly(pin)] : [];
    if (pin.within === undefined || types.length === 0) return [pin];
    const within = pin.within.filter(({ type }) => types.includes(type));
    if (within.length === pin.within.length) return [pin];
    const [first] = within;
    if (first === undefined) return [];
    return [{ ...pin, name: within.length === 1 ? first.name : pin.name, within }];
  });
}

const flip = <T>(list: readonly T[], one: T): readonly T[] =>
  list.includes(one) ? list.filter((each) => each !== one) : [...list, one];

export function flipGroup(filter: MapFilter, group: MapGroup): MapFilter {
  const groups = flip(filter.groups, group);
  // Kinds of startup go with the startups, and are not left behind for the next time.
  return { groups, types: groups.includes('startups') ? filter.types : [] };
}

export function flipType(filter: MapFilter, type: CompanyType): MapFilter {
  return { ...filter, types: flip(filter.types, type) };
}

/** For a controller: one filter after another, everything first, and round again. */
export function stepFilter(filter: MapFilter, by: number, counts: MapCounts): MapFilter {
  const all: MapFilter[] = [NO_FILTER];
  for (const group of groupsHere(counts)) {
    all.push({ groups: [group], types: [] });
    if (group !== 'startups') continue;
    for (const type of COMPANY_TYPE_IDS) {
      if (counts.types[type] > 0) all.push({ groups: [group], types: [type] });
    }
  }
  const at = all.findIndex((one) => isSame(one, filter));
  return all[(Math.max(0, at) + by + all.length) % all.length] ?? NO_FILTER;
}

function isSame(a: MapFilter, b: MapFilter): boolean {
  return a.groups.join() === b.groups.join() && a.types.join() === b.types.join();
}

const KEY = 'upstart.map';

/** What was chosen last time. Anything that is not understood is no filter. */
export function readFilter(store: Pick<Storage, 'getItem'>): MapFilter {
  try {
    const saved: unknown = JSON.parse(store.getItem(KEY) ?? 'null');
    if (typeof saved !== 'object' || saved === null) return NO_FILTER;
    const list = (name: string): readonly unknown[] => {
      const value: unknown = Reflect.get(saved, name);
      return Array.isArray(value) ? value : [];
    };
    const groups = MAP_GROUP_IDS.filter((id) => list('groups').includes(id));
    const types = COMPANY_TYPE_IDS.filter((id) => list('types').includes(id));
    return { groups, types: groups.includes('startups') ? types : [] };
  } catch {
    return NO_FILTER;
  }
}

export function writeFilter(store: Pick<Storage, 'setItem'>, filter: MapFilter): void {
  try {
    store.setItem(KEY, JSON.stringify(filter));
  } catch {
    // Storage that is full or switched off costs the player one press next time.
  }
}
