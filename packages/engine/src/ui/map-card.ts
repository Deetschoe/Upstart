/** What a place on the map is, and what can be done about it: a small card beside the place. */

import { LINE_BLUE } from '../bay/transit.js';
import { COMPANY_TYPES } from '../career/company-types.js';
import { make, makeButton, mapIcon, PIN_COLOURS, type MapIcon } from './map-look.js';
import { keyPicture } from './key-picture.js';
import { INK } from './paper.js';
import { iconOf, type MapPin } from './map-pins.js';

const KINDS: Readonly<Record<MapPin['kind'], string>> = Object.freeze({
  company: 'Companies',
  cafe: 'Cafe',
  food: 'Restaurant',
  shop: 'Shop',
  park: 'Park',
  landmark: 'Landmark',
  airport: 'Airport',
  home: 'Home',
  spot: '',
  friend: 'Friend',
  saved: 'Saved',
  police: 'Police',
});

/** The few words under a name. */
export function kindOf(pin: MapPin): string {
  if (pin.note !== undefined) return pin.note;
  if (pin.kind === 'home' && pin.mark === 'home') return '';
  const [only, ...more] = pin.within ?? [];
  if (only === undefined) return KINDS[pin.kind];
  if (more.length > 0) return `${String(more.length + 1)} companies`;
  // "Other" is an answer to "which kinds?", and none to "what is this?".
  return only.type === 'other' ? 'Company' : COMPANY_TYPES[only.type];
}

export interface CardState {
  /** Whether somebody can simply be there. */
  readonly canGo: boolean;
  readonly isWaypoint: boolean;
  /** Whether it is the player's home and whether it has a star. `null` where neither can be. */
  readonly own?: {
    readonly isHome: boolean;
    /** It is their home without their having said so, and there is nothing to take back. */
    readonly isGiven?: boolean;
    readonly isStarred: boolean;
  } | null;
  /** The keys that do the same, or `null` for a hand on the mouse. */
  readonly keys: { readonly go: string; readonly way: string } | null;
}

export interface MapCard {
  readonly node: HTMLElement;
  show(pin: MapPin | null, state: CardState): void;
  /** Beside a point, in CSS pixels, and inside a map this wide and high. */
  place(x: number, y: number, wide: number, high: number): void;
}

/** From the middle of a sign to the edge of its card. */
const BESIDE_PX = 24;
const EDGE_PX = 12;
/** What the buttons down the right-hand side need. */
const TOOLS_PX = 68;

export function createMapCard(options: {
  readonly onGo: () => void;
  readonly onWay: () => void;
  readonly onStar?: () => void;
  readonly onHome?: () => void;
}): MapCard {
  const node = make('div', 'upm-card');
  const head = make('div', 'upm-name');
  const badge = make('i');
  const words = make('div');
  const list = make('ul', 'upm-list');
  const buttons = make('div', 'upm-do');
  const own = make('div', 'upm-own');
  const star = makeButton('star', 'Save', () => {
    options.onStar?.();
  });
  const live = makeButton('home', 'Make this home', () => {
    options.onHome?.();
  });
  live.classList.add('upm-as-home');
  own.append(star, live);
  head.append(badge, words, own);
  node.append(head, list, buttons);
  let wide = 0;
  let high = 0;
  let shownAs = '';

  function button(icon: MapIcon, text: string, key: string | undefined, act: () => void): void {
    const one = make('button');
    one.type = 'button';
    one.innerHTML = mapIcon(icon, 18);
    const name = make('span');
    name.textContent = text;
    one.append(name);
    if (key !== undefined) {
      one.append(keyPicture(key));
    }
    one.addEventListener('click', act);
    // The first is what most people came for, and looks it.
    if (buttons.childElementCount === 0) one.className = 'upm-first';
    buttons.append(one);
  }

  return {
    node,
    show(pin, { canGo, isWaypoint, keys, own: mine = null }): void {
      const as =
        pin === null
          ? ''
          : [
              pin.id,
              pin.name,
              pin.within?.length,
              canGo,
              isWaypoint,
              mine?.isHome,
              mine?.isGiven,
              mine?.isStarred,
              pin.kind,
              keys === null ? '' : keys.go + keys.way,
            ].join('|');
      if (as === shownAs) return;
      shownAs = as;
      node.style.display = pin === null ? 'none' : 'flex';
      if (pin === null) return;
      own.style.display = mine === null || pin.transit === 'soon' ? 'none' : '';
      star.setAttribute('aria-pressed', String(mine?.isStarred === true));
      live.setAttribute('aria-pressed', String(mine?.isHome === true));
      live.style.display = mine?.isHome === true && mine.isGiven === true ? 'none' : '';
      badge.innerHTML = mapIcon(iconOf(pin), 20);
      badge.style.background = pin.transit === undefined ? PIN_COLOURS[pin.kind] : LINE_BLUE;
      // A place nobody can go to yet: what it is, and nothing to press.
      const isSoon = pin.transit === 'soon';
      node.classList.toggle('upm-soon', isSoon);
      buttons.style.display = isSoon ? 'none' : '';
      words.textContent = pin.name;
      const kind = kindOf(pin);
      if (kind !== '') {
        const small = make('span');
        small.textContent = kind;
        words.append(small);
      }
      const within = pin.within ?? [];
      list.style.display = within.length > 1 ? '' : 'none';
      list.replaceChildren(
        ...within.map(({ name, type }) => {
          const row = make('li');
          row.innerHTML = mapIcon(type, 16);
          row.style.color = INK;
          row.title = COMPANY_TYPES[type];
          row.append(name);
          return row;
        }),
      );
      list.scrollTop = 0;
      buttons.replaceChildren();
      if (canGo) button('go', 'Go here', keys?.go, options.onGo);
      button('way', isWaypoint ? 'Clear' : 'Waypoint', keys?.way, options.onWay);
      wide = node.offsetWidth;
      high = node.offsetHeight;
    },
    place(x, y, mapWide, mapHigh): void {
      const isRight = x + BESIDE_PX + wide + TOOLS_PX < mapWide;
      const left = isRight ? x + BESIDE_PX : x - BESIDE_PX - wide;
      const top = Math.min(mapHigh - high - EDGE_PX, Math.max(EDGE_PX, y - 28));
      const at = `translate(${String(Math.round(Math.max(EDGE_PX, left)))}px,${String(Math.round(top))}px)`;
      if (node.style.transform !== at) node.style.transform = at;
    },
  };
}
