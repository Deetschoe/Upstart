/**
 * The Maps app: where you are, where you live, where you work and what you put a star on.
 *
 * It is the big map in a hand. The places, the search, the waypoint and the land are all the ones
 * the big map has, so what is saved or marked here is saved and marked there. A place is looked at
 * first, with the way to it, and gone to with one more press.
 */

import {
  BARE_SPOT,
  PLACE_ICONS,
  placeOf,
  savedPin,
  type SavedPlace,
  type SavedPlaces,
} from '../gameplay/saved-places.js';
import { formatDistance } from '../hud/objective.js';
import { el } from '../places/panel.js';
import type { PhoneHost } from '../runtime/world-layer.js';
import { icon, type IconName } from '../ui/icons.js';
import { keyPicture } from '../ui/key-picture.js';
import { iconNamed, PIN_COLOURS, WAYPOINT_COLOUR } from '../ui/map-look.js';
import { pinIcon, type MapPin } from '../ui/map-pins.js';
import { addStyle } from '../ui/paper.js';
import type { PlaceFinder, PlaceHit } from '../world/place-search.js';
import { isTyping, roundButton, type PhoneAppView } from './phone-app.js';
import { createPhoneMap } from './phone-map.js';
import { popIn, shake } from './phone-motion.js';
import { FIELD, SCREEN, TEXT, TEXT_SOFT, TINT } from './phone-paint.js';

const STYLE_ID = 'upstart-phone-places-style';
const DISTANCE_S = 0.4;
/** The search and the bar above it. */
const TOP_PX = 88;
const WORK_COLOUR = '#2b5c8a';
const ROOM_COLOUR = '#5b4a9c';

const STYLE = `
.gpm{position:absolute;inset:0;overflow:hidden;overflow:clip}
.gpm .gpa-map{position:absolute;inset:0}
.gpm::before{content:'';position:absolute;z-index:1;left:0;right:0;top:0;height:calc(var(--gph-top) + 30px);background:linear-gradient(${SCREEN} 40%,rgba(255,255,255,0));pointer-events:none}
.gpm .gpa-search{position:absolute;z-index:3;left:12px;right:12px;top:calc(var(--gph-top) + 5px);height:44px;margin:0;border-radius:16px;background:${SCREEN};box-shadow:0 2px 12px rgba(10,20,40,.26)}
.gpm .gpa-search:focus-within{box-shadow:0 0 0 2.5px ${TINT}}
.gfp .gpm .gpa-search button{display:grid;place-items:center;width:32px;height:32px;padding:0;margin-right:-3px;border-radius:50%;background:${FIELD};line-height:0}
.gpm .gpa-tools{z-index:2;top:calc(var(--gph-top) + 60px)}
.gpm-found{position:absolute;z-index:2;inset:var(--gph-top) 0 0;padding:60px 10px 48px;overflow-y:auto;background:${SCREEN}}
.gfp .gpm-hit{display:grid;grid-template-columns:40px minmax(0,1fr) auto;align-items:center;gap:0 11px;width:100%;min-height:56px;padding:6px 8px;border-radius:12px;background:none;text-align:left;scroll-margin:60px 0 48px}
.gfp .gpm-hit:hover{background:${FIELD}}
.gpm-badge{display:grid;place-items:center;width:40px;height:40px;border-radius:13px;color:#fff;line-height:0}
.gpm-hit b{font-size:16px;line-height:1.2;font-weight:650;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.gpm-hit small{display:block;font-size:13px;font-weight:500;color:${TEXT_SOFT};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gpm-hit>span:last-child{font-size:14px;font-weight:600;color:${TEXT_SOFT};font-variant-numeric:tabular-nums}
.gpm-none{display:flex;justify-content:center;padding:44px 0;color:${TEXT_SOFT}}
.gpm-sheet{position:absolute;z-index:2;left:0;right:0;bottom:0;padding:12px 0 44px;border-radius:24px 24px 0 0;background:${SCREEN};box-shadow:0 -4px 20px rgba(10,20,40,.2)}
.gpm-sheet[hidden],.gpm-found[hidden]{display:none}
.gpm-row{display:flex;gap:4px;padding:4px 12px 2px;overflow-x:auto;scrollbar-width:none}
.gpm-row::-webkit-scrollbar{display:none}
.gfp .gpm-to{flex:none;display:flex;flex-direction:column;align-items:center;gap:5px;width:68px;padding:3px 0 2px;border-radius:14px;background:none;font-size:13px;line-height:1.15;font-weight:600;scroll-margin:20px}
.gpm-to i{display:grid;place-items:center;width:50px;height:50px;border-radius:50%;color:#fff;background-image:linear-gradient(rgba(255,255,255,.18),rgba(0,0,0,.08));line-height:0}
.gpm-to i[data-none]{color:${TEXT_SOFT};background:${FIELD}}
.gpm-to span{max-width:66px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gfp .gpm-to:hover i{filter:brightness(1.12)}
.gfp.gph .gpm-to:is(:focus-visible,:focus){outline-offset:-3px}
.gpm-card{padding:2px 16px 0}
.gpm-name{display:grid;grid-template-columns:48px minmax(0,1fr) 38px;align-items:center;gap:0 12px}
.gpm-name .gpm-badge{width:48px;height:48px;border-radius:16px;padding:0}
.gfp button.gpm-badge{position:relative;color:#fff}
.gfp button.gpm-badge::after{content:'';position:absolute;right:-3px;bottom:-3px;width:12px;height:12px;border-radius:50%;background:${TINT};box-shadow:0 0 0 2.5px ${SCREEN}}
.gpm-name h3{margin:0;font-size:18px;line-height:1.18;font-weight:700;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.gpm-name p{margin:2px 0 0;font-size:15px;font-weight:600;color:${TEXT_SOFT};font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gpm-do{display:flex;gap:9px;margin-top:12px}
.gfp .gpm-do .gpa-round{width:48px;height:48px}
.gfp .gpm-do .gpa-round[aria-pressed=true]{background:${PIN_COLOURS.home};color:#fff}
.gpm-do .gpa-round[data-fill][aria-pressed=true] svg{fill:currentColor}
.gfp .gpm-go{flex:1;display:flex;align-items:center;justify-content:center;gap:8px;height:48px;border-radius:24px;background:${TINT};color:#fff;font-size:18px;font-weight:700}
.gfp .gpm-go:hover{background:#1755ab}
.gfp .gpm-go[data-on]{background:${WAYPOINT_COLOUR};color:${TEXT};}
.gpm-icons{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin-top:12px;justify-items:center}
.gfp .gpm-icons .gpa-round{width:42px;height:42px}
.gfp .gpm-icons .gpa-round[aria-pressed=true]{background:${PIN_COLOURS.home};color:#fff}
@media (max-height:640px){.gpm-sheet{padding:8px 0 48px}.gpm-do,.gpm-icons{margin-top:8px}.gfp .gpm-do .gpa-round,.gfp .gpm-go{height:42px}.gfp .gpm-do .gpa-round{width:42px}.gfp .gpm-icons .gpa-round{width:36px;height:36px}.gpm-to i{width:44px;height:44px}.gfp .gpa-tools .gpm-zoom{display:none}}
[data-touch] .gfp .gpm .gpa-search button{width:44px;height:44px;margin-right:-8px;background:none}
[data-touch] .gpm-name{grid-template-columns:48px minmax(0,1fr) 44px}
[data-touch] .gfp .gpm :is(.gpm-do,.gpm-icons) .gpa-round{width:44px;height:44px}
[data-touch] .gfp .gpm-go{height:44px}
[data-touch] .gfp .gpa-tools .gpm-zoom{display:grid}
@media (max-height:560px){[data-touch] .gpm .gpa-tools{flex-direction:row}}
@media (prefers-reduced-motion:no-preference){
.gpm-sheet[data-new]{animation:gpm-up .28s cubic-bezier(.2,.9,.25,1)}
.gpm-found[data-new] .gpm-hit{animation:gph-row .22s cubic-bezier(.2,.85,.25,1) backwards}
}
@keyframes gpm-up{from{transform:translateY(46%)}}
`;

export interface PhonePlacesOptions {
  readonly lens: PhoneHost;
  readonly player: () => { readonly x: number; readonly z: number; readonly headingRad: number };
  readonly saved: SavedPlaces;
  readonly finder: PlaceFinder;
  /** Everything on the big map. The same list until something in it changes. */
  readonly pins: () => readonly MapPin[];
  /** Where they sleep in the story, which need not be where they say home is. */
  readonly room: MapPin | null;
  /** The door of the company they work for. */
  readonly work: () => MapPin | null;
  /** Shows a place to the friends in the room. Left out where there is nobody to show it to. */
  readonly onShare?: () => ((pin: MapPin) => void) | null;
  readonly sound: (what: 'mark' | 'unmark' | 'tick' | 'error') => void;
  /** The way is set: into the pocket with it, and off. */
  readonly close: () => void;
  readonly focus: (node: HTMLElement) => void;
}

/** One of the round buttons at the bottom. */
interface Shortcut {
  readonly id: string;
  readonly name: string;
  readonly says: string;
  readonly icon: IconName;
  readonly colour: string;
  /** `null` is the home there is not yet. */
  readonly pin: MapPin | null;
}

/** The pin of somebody's home, as the big map has it too. */
export function homePin(home: SavedPlace, pins: readonly MapPin[]): MapPin {
  const known = pins.find(({ id }) => id === home.id);
  return known ?? { id: home.id, name: home.name, kind: 'home', x: home.x, z: home.z };
}

/** The round buttons, those that everybody has first. */
export function shortcutsOf(have: {
  readonly saved: Pick<SavedPlaces, 'home' | 'starred'>;
  readonly pins: readonly MapPin[];
  readonly room: MapPin | null;
  readonly work: MapPin | null;
  readonly waypoint: MapPin | null;
}): readonly Shortcut[] {
  const { saved, pins, room, work, waypoint } = have;
  const { home, starred } = saved;
  const all: Shortcut[] = [
    {
      id: 'home',
      name: 'Home',
      says: home === null ? 'Set your home' : 'Home',
      icon: 'rent',
      colour: PIN_COLOURS.home,
      pin: home === null ? null : homePin(home, pins),
    },
  ];
  if (room !== null && room.id !== home?.id) {
    all.push({
      id: 'room',
      name: 'Room',
      says: room.name,
      icon: 'bed',
      colour: ROOM_COLOUR,
      pin: room,
    });
  }
  if (work !== null) {
    const says = `Work, ${work.name}`;
    all.push({ id: 'work', name: 'Work', says, icon: 'work', colour: WORK_COLOUR, pin: work });
  }
  for (const place of starred) {
    const pin = pins.find(({ id }) => id === place.id) ?? savedPin(place);
    const face = { icon: pinIcon(pin), colour: PIN_COLOURS[pin.kind] };
    all.push({ id: `saved ${place.id}`, name: pin.name, says: pin.name, ...face, pin });
  }
  // Where they are going, unless one of the others is that.
  if (waypoint !== null && !all.some(({ pin }) => pin?.id === waypoint.id)) {
    all.unshift({
      id: 'going',
      name: waypoint.name,
      says: `On the way to ${waypoint.name}`,
      icon: 'flag',
      colour: PIN_COLOURS.spot,
      pin: waypoint,
    });
  }
  return all;
}

export function addPlacesStyle(): void {
  addStyle(STYLE_ID, STYLE);
}

export function createPhonePlaces(options: PhonePlacesOptions): PhoneAppView {
  const { lens, player, saved, finder, room, sound, close, focus } = options;
  addPlacesStyle();
  let picked: MapPin | null = null;
  /** The address about to be typed is where they live. */
  let isMovingIn = false;
  let isDressing = false;
  let isSearching = false;
  let hits: readonly PlaceHit[] = [];
  let pins: readonly MapPin[] = [];
  let way: ArrayLike<number> | null = null;
  let drawnFor = '';
  let distanceS = Infinity;
  let isUp = true;

  const root = el('div', 'gpm');
  const map = createPhoneMap({
    lens,
    player,
    isAtlas: true,
    way: () => way,
    onPick: (pin, { x, z }) => {
      sound('tick');
      choose(pin ?? spotAt(x, z), false);
    },
  });

  const search = el('label', 'gpa-search');
  const field = el('input');
  field.type = 'search';
  field.setAttribute('aria-label', 'Search the map');
  field.autocomplete = 'off';
  field.spellcheck = false;
  field.maxLength = 60;
  const clear = el('button');
  clear.type = 'button';
  clear.setAttribute('aria-label', 'Close the search');
  clear.append(icon('cross', 18));
  clear.addEventListener('click', (event) => {
    event.preventDefault();
    endSearch();
  });
  const key = keyPicture('F');
  search.append(icon('search', 20), field, key, clear);
  const found = el('div', 'gpm-found');
  found.setAttribute('role', 'group');
  found.setAttribute('aria-label', 'Found');

  const tools = el('div', 'gpa-tools');
  const closer = roundButton('plus', 'Closer', () => {
    map.zoomBy(1.6);
  });
  const farther = roundButton('minus', 'Farther', () => {
    map.zoomBy(1 / 1.6);
  });
  for (const button of [closer, farther]) button.className = 'gpa-round gpm-zoom';
  tools.append(
    roundButton('here', 'Where I am', () => {
      map.findMe();
    }),
    closer,
    farther,
  );
  const sheet = el('div', 'gpm-sheet');
  const off = el('p');
  root.append(map.root, search, found, tools, sheet);

  // --- Which place -------------------------------------------------------------------------------

  /** A bare point of the city, which the big map would call the same. */
  function spotAt(x: number, z: number): MapPin {
    return { id: `spot ${x.toFixed(1)} ${z.toFixed(1)}`, name: BARE_SPOT, kind: 'spot', x, z };
  }

  /** @param isShown Take the map there. A place that was pressed on the map is on it already. */
  function choose(pin: MapPin | null, isShown = true): void {
    picked = pin;
    isDressing = false;
    way = null;
    map.pick(null);
    drawSheet(true);
    if (pin === null) return;
    if (isShown) {
      map.showWay(pin, { topPx: TOP_PX, bottomPx: sheet.offsetHeight });
    } else map.showOnly(pin);
    distanceS = Infinity;
  }

  /** What has the same id now: it may have got a star, moved on, or be nobody's any more. */
  function renew(): void {
    if (picked === null) return;
    const was = picked;
    const now = pins.find(({ id }) => id === was.id);
    if (now !== undefined) picked = now;
    else if (was.kind === 'saved' || was.mark === 'home') {
      const { id, x, z } = was;
      const name = was.kind === 'home' ? (was.note ?? was.name) : was.name;
      picked = { id, name, kind: 'spot', x, z };
    }
    if (picked !== was) map.showOnly(picked);
  }

  function setHome(pin: MapPin): void {
    const isIt = saved.isHome(pin.id);
    saved.setHome(isIt ? null : placeOf(pin));
    sound(isIt ? 'unmark' : 'mark');
  }

  function go(pin: MapPin): void {
    const isOn = lens.waypoint?.id === pin.id;
    lens.toggleWaypoint(pin);
    if (isOn) drawSheet();
    else close();
  }

  // --- The search --------------------------------------------------------------------------------

  function beginSearch(): void {
    if (isSearching) return;
    isSearching = true;
    void finder.open().then(() => {
      if (isSearching && isUp) find();
    });
    field.value = '';
    drawSearch();
    find(true);
  }

  function endSearch(): void {
    if (!isSearching) return;
    isSearching = false;
    isMovingIn = false;
    field.value = '';
    drawSearch();
    focus(firstStop());
  }

  function drawSearch(): void {
    field.placeholder = isMovingIn ? 'Your address' : 'Search';
    search.dataset['for'] = isMovingIn ? 'home' : '';
    found.hidden = !isSearching;
    sheet.hidden = isSearching;
    tools.hidden = isSearching;
    clear.hidden = !isSearching;
    key.hidden = isSearching;
  }

  function find(isNew = false): void {
    const answer = finder.find(field.value, player());
    ({ hits } = answer);
    // A home is not asked for by what somebody looked for last.
    if (isMovingIn && field.value.trim() === '') hits = [];
    if (isNew) found.dataset['new'] = '';
    else delete found.dataset['new'];
    found.replaceChildren(...hits.map(hitRow));
    found.scrollTop = 0;
    // Whoever holds a controller cannot type an address, and can still live where they stand.
    if (isMovingIn && field.value.trim() === '') found.append(hereRow());
    if (hits.length > 0) return;
    const none = el('div', 'gpm-none');
    none.append(icon(isMovingIn ? 'rent' : answer.isOutside ? 'pin' : 'search', 78));
    if (answer.isOutside) none.append(el('span', 'gfc-sr', 'Not in this city.'));
    found.append(none);
  }

  function hereRow(): HTMLElement {
    const { x, z } = player();
    const pin = spotAt(x, z);
    const row = hitRow({ pin, name: 'Right here', note: '', awayM: 0 });
    row.firstElementChild?.replaceChildren(icon('here', 23));
    row.lastElementChild?.remove();
    return row;
  }

  function hitRow(hit: PlaceHit): HTMLElement {
    const row = el('button', 'gpm-hit');
    row.type = 'button';
    const name = el('div');
    name.append(el('b', '', hit.name));
    if (hit.note !== '') name.append(el('small', '', hit.note));
    row.append(badgeOf(hit.pin), name, el('span', '', formatDistance(hit.awayM)));
    row.addEventListener('click', () => {
      take(hit);
    });
    return row;
  }

  function take({ pin }: PlaceHit): void {
    finder.picked(pin);
    const isHome = isMovingIn;
    endSearch();
    if (isHome && !saved.isHome(pin.id)) setHome(pin);
    pins = options.pins();
    choose(pins.find(({ id }) => id === pin.id) ?? pin);
    focus(firstStop());
  }

  field.addEventListener('focus', beginSearch);
  field.addEventListener('input', () => {
    if (!isSearching) beginSearch();
    find();
  });

  // --- The sheet ---------------------------------------------------------------------------------

  function badgeOf(pin: MapPin): HTMLElement {
    const badge = el('i', 'gpm-badge');
    badge.style.background = PIN_COLOURS[pin.kind];
    badge.append(icon(pinIcon(pin), 23));
    return badge;
  }

  function shortcut(one: Shortcut): HTMLElement {
    const button = el('button', 'gpm-to');
    button.type = 'button';
    button.dataset['stop'] = one.id;
    button.setAttribute('aria-label', one.says);
    const face = el('i');
    if (one.pin === null) face.dataset['none'] = '';
    else face.style.background = one.colour;
    face.append(icon(one.icon, 25));
    button.append(face, el('span', '', one.name));
    button.addEventListener('click', () => {
      if (one.pin !== null) {
        choose(one.pin);
        focus(firstStop());
        return;
      }
      isMovingIn = true;
      beginSearch();
      drawSearch();
      field.focus();
    });
    return button;
  }

  function rowOfPlaces(): HTMLElement {
    const row = el('div', 'gpm-row');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Your places');
    const work = options.work();
    const { waypoint } = lens;
    row.append(...shortcutsOf({ saved, pins, room, work, waypoint }).map(shortcut));
    // A wheel turns one way, and this goes the other.
    row.addEventListener('wheel', ({ deltaX, deltaY }) => {
      if (deltaX === 0) row.scrollLeft += deltaY;
    });
    return row;
  }

  function stop(button: HTMLButtonElement, id: string, isOn: boolean): HTMLButtonElement {
    button.dataset['stop'] = id;
    button.setAttribute('aria-pressed', String(isOn));
    return button;
  }

  function cardOf(pin: MapPin): HTMLElement {
    const card = el('div', 'gpm-card');
    const [isStarred, isHome] = [saved.isStarred(pin.id), saved.isHome(pin.id)];
    const top = el('div', 'gpm-name');
    let badge = badgeOf(pin);
    // Home has its own picture, whatever was chosen for the place before.
    const canDress = isStarred && !isHome;
    if (canDress) {
      const dress = el('button', 'gpm-badge');
      dress.type = 'button';
      dress.dataset['stop'] = 'dress';
      dress.style.background = PIN_COLOURS[pin.kind];
      dress.setAttribute('aria-label', 'Another picture for this place');
      dress.setAttribute('aria-expanded', String(isDressing));
      dress.append(icon(pinIcon(pin), 27));
      dress.addEventListener('click', () => {
        isDressing = !isDressing;
        drawSheet();
      });
      badge = dress;
    }
    const words = el('div');
    words.append(el('h3', '', pin.name), off);
    top.append(
      badge,
      words,
      roundButton('cross', 'Close', () => {
        sound('tick');
        choose(null);
        focus(firstStop());
      }),
    );

    const row = el('div', 'gpm-do');
    const isGoing = lens.waypoint?.id === pin.id;
    const start = el('button', 'gpm-go');
    start.type = 'button';
    start.dataset['stop'] = 'go';
    if (isGoing) start.dataset['on'] = '';
    start.append(icon(isGoing ? 'cross' : 'arrow', 24), isGoing ? 'Stop' : 'Go');
    start.addEventListener('click', () => {
      go(pin);
    });
    row.append(start);
    if (pin.kind !== 'friend') {
      const star = roundButton('star', isStarred ? 'Take the star away' : 'Save', () => {
        const isOn = saved.toggleStar(placeOf(pin));
        isDressing = isOn;
        sound(isOn ? 'mark' : 'unmark');
        refresh();
        const now = sheet.querySelector<HTMLElement>('[data-stop=star]');
        if (isOn && now !== null) popIn(now);
      });
      star.dataset['fill'] = '';
      row.append(stop(star, 'star', isStarred));
    }
    // The home everybody has is given up by choosing another.
    if (pin.kind !== 'friend' && (!isHome || saved.isHomeChosen)) {
      row.append(
        stop(
          roundButton('rent', isHome ? 'No longer home' : 'This is my home', () => {
            setHome(pin);
            refresh();
            const now = sheet.querySelector<HTMLElement>('[data-stop=live]');
            if (now !== null) popIn(now);
          }),
          'live',
          isHome,
        ),
      );
    }
    const share = options.onShare?.() ?? null;
    if (share !== null && !isHome && pin.kind !== 'friend') {
      const send = roundButton('send', 'Show it to your friends', () => {
        share(pin);
      });
      send.dataset['stop'] = 'send';
      row.append(send);
    }
    card.append(top, row);
    if (canDress && isDressing) card.append(wardrobe(pin));
    return card;
  }

  function wardrobe(pin: MapPin): HTMLElement {
    const icons = el('div', 'gpm-icons');
    // Not a radio group: a menu takes that as one stop, and down would pass the second row.
    icons.setAttribute('role', 'group');
    icons.setAttribute('aria-label', 'Picture');
    const now = saved.starred.find(({ id }) => id === pin.id)?.icon;
    icons.append(
      ...PLACE_ICONS.map((name) => {
        const button = roundButton(iconNamed(name), name, () => {
          saved.setIcon(pin.id, name);
          sound('mark');
          refresh();
          const badge = sheet.querySelector<HTMLElement>('[data-stop=dress]');
          if (badge !== null) popIn(badge);
        });
        button.dataset['stop'] = `icon ${name}`;
        button.setAttribute('aria-pressed', String(name === now));
        return button;
      }),
    );
    return icons;
  }

  /** Something was saved or taken away, and the map and the sheet say so at once. */
  function refresh(): void {
    pins = options.pins();
    map.setPins(pins);
    renew();
    drawSheet();
  }

  function drawSheet(isNew = false): void {
    const held = document.activeElement;
    const at = held instanceof HTMLElement && sheet.contains(held) ? held.dataset['stop'] : null;
    drawnFor = madeOf();
    sheet.replaceChildren(picked === null ? rowOfPlaces() : cardOf(picked));
    if (isNew) {
      // Taken away and put back it starts again, and that is what a new place looks like.
      delete sheet.dataset['new'];
      void sheet.offsetWidth;
      sheet.dataset['new'] = '';
    } else delete sheet.dataset['new'];
    if (at === null) return;
    const again = [...sheet.querySelectorAll<HTMLElement>('[data-stop]')].find(
      ({ dataset }) => dataset['stop'] === at,
    );
    focus(again ?? firstStop());
  }

  const madeOf = (): string =>
    [saved.version, lens.waypoint?.id, options.work()?.id, picked?.id].join('|');

  function firstStop(): HTMLElement {
    return (
      sheet.querySelector<HTMLElement>(picked === null ? '.gpm-to' : '[data-stop=go]') ?? map.stage
    );
  }

  pins = options.pins();
  map.setPins(pins);
  drawSearch();
  drawSheet();

  return {
    root,
    first: firstStop,
    update(deltaS): void {
      isUp = true;
      const now = options.pins();
      if (now !== pins) {
        pins = now;
        map.setPins(pins);
        renew();
      }
      if (madeOf() !== drawnFor) drawSheet();
      if (!isSearching) map.update(deltaS);
      const to = picked ?? lens.waypoint;
      if (to === null) {
        way = null;
        return;
      }
      const { leftM, xz } = lens.wayTo(to, deltaS);
      way = xz;
      distanceS += deltaS;
      if (distanceS < DISTANCE_S || picked === null) return;
      distanceS = 0;
      const note = picked.note === undefined ? '' : `, ${picked.note}`;
      const text = `${formatDistance(leftM)}${note}`;
      if (off.textContent !== text) off.textContent = text;
    },
    onKey(event): boolean {
      if (isTyping()) {
        if (event.code === 'Enter' || event.code === 'NumpadEnter') {
          const [best] = hits;
          if (best === undefined) {
            sound('error');
            shake(search);
          } else take(best);
          return true;
        }
        if (event.code !== 'ArrowDown') return false;
        const first = found.querySelector<HTMLElement>('.gpm-hit');
        if (first !== null) focus(first);
        return true;
      }
      if (event.code === 'KeyF') {
        beginSearch();
        field.focus();
        return true;
      }
      return !isSearching && map.onKey(event);
    },
    onSticks: (sticks) => !isSearching && map.onSticks(sticks),
    onBack(): boolean {
      if (isSearching) {
        endSearch();
        return true;
      }
      if (picked === null) return false;
      if (isDressing) {
        isDressing = false;
        drawSheet();
        return true;
      }
      choose(null);
      focus(firstStop());
      return true;
    },
    hide(): void {
      isUp = false;
    },
    dispose(): void {
      isUp = false;
      isSearching = false;
    },
  };
}
