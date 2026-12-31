/** The buttons of the map: what to show along the top, how to look at it down the side. */

import { COMPANY_TYPE_IDS, COMPANY_TYPES, type CompanyType } from '../career/company-types.js';
import {
  countPins,
  MAP_GROUP_IDS,
  MAP_GROUPS,
  type MapFilter,
  type MapGroup,
} from './map-filter.js';
import { make, makeButton, mapIcon, type MapIcon } from './map-look.js';
import type { MapPin } from './map-pins.js';

const GROUP_ICONS: Readonly<Record<MapGroup, MapIcon>> = Object.freeze({
  startups: 'company',
  cafes: 'cafe',
  food: 'food',
  shops: 'shop',
  parks: 'park',
  sights: 'landmark',
  home: 'home',
});

export interface MapBarOptions {
  readonly onGroup: (group: MapGroup) => void;
  readonly onType: (type: CompanyType) => void;
  readonly onZoom: (closer: boolean) => void;
  readonly onMe: () => void;
  /** Left out, there is nothing to search with. */
  readonly onSearch?: () => void;
  readonly onClose: () => void;
}

export interface MapBar {
  readonly nodes: readonly HTMLElement[];
  /** Shows what is chosen, and only the kinds that this world has any of. */
  update(pins: readonly MapPin[], filter: MapFilter): void;
}

interface Chip {
  readonly node: HTMLButtonElement;
  readonly count: HTMLElement;
}

function chip(icon: MapIcon, text: string, onPress: () => void): Chip {
  const node = make('button');
  node.type = 'button';
  node.innerHTML = mapIcon(icon, 19);
  const name = make('span');
  name.textContent = text;
  const count = make('b');
  node.append(name, count);
  node.addEventListener('click', onPress);
  return { node, count };
}

function show({ node, count }: Chip, many: number, isChosen: boolean): void {
  node.style.display = many === 0 ? 'none' : '';
  count.textContent = String(many);
  node.setAttribute('aria-pressed', String(isChosen));
}

export function createMapBar(options: MapBarOptions): MapBar {
  const bars = make('div', 'upm-bars');
  const groups = make('div', 'upm-bar');
  groups.setAttribute('role', 'group');
  groups.setAttribute('aria-label', 'Show only');
  const types = make('div', 'upm-bar upm-types');
  types.setAttribute('role', 'group');
  types.setAttribute('aria-label', 'Kinds of company');
  bars.append(groups, types);

  const groupChips = new Map(
    MAP_GROUP_IDS.map((id) => {
      const one = chip(GROUP_ICONS[id], MAP_GROUPS[id], () => {
        options.onGroup(id);
      });
      groups.append(one.node);
      return [id, one] as const;
    }),
  );
  const typeChips = new Map(
    COMPANY_TYPE_IDS.map((id) => {
      const one = chip(id, COMPANY_TYPES[id], () => {
        options.onType(id);
      });
      types.append(one.node);
      return [id, one] as const;
    }),
  );

  const tools = make('div', 'upm-tools');
  const zoom = make('div');
  zoom.append(
    makeButton('plus', 'Closer (+)', () => {
      options.onZoom(true);
    }),
    makeButton('minus', 'Farther (-)', () => {
      options.onZoom(false);
    }),
  );
  tools.append(
    makeButton('close', 'Close the map (M)', options.onClose),
    ...(options.onSearch === undefined
      ? []
      : [makeButton('search', 'Search (F)', options.onSearch)]),
    zoom,
    makeButton('me', 'Find me (Home)', options.onMe),
  );

  return {
    nodes: [bars, tools],
    update(pins, filter): void {
      const counts = countPins(pins);
      for (const [id, one] of groupChips) {
        show(one, counts.groups[id], filter.groups.includes(id));
      }
      const hasTypes = filter.groups.includes('startups') && counts.groups.startups > 0;
      types.style.display = hasTypes ? '' : 'none';
      for (const [id, one] of typeChips) show(one, counts.types[id], filter.types.includes(id));
    },
  };
}
