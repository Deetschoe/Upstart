/**
 * The Companies app: every company in the city, as a list or a map, hiring or not. What the player
 * works on is in Jobs, and this is where to look somebody up.
 *
 * One press on a company puts the waypoint at its door and opens the row, a second takes it away
 * again. There is no other button to learn.
 */

import { formatDistance } from '../hud/objective.js';
import { el } from '../places/panel.js';
import type { PhoneHost } from '../runtime/world-layer.js';
import { icon, type IconName } from '../ui/icons.js';
import { keyPicture } from '../ui/key-picture.js';
import { mapIcon } from '../ui/map-look.js';
import type { MapPin } from '../ui/map-pins.js';
import { addStyle } from '../ui/paper.js';
import { COMPANY_TYPE_IDS, COMPANY_TYPES } from './company-types.js';
import { bandOf, isTyping, roundButton, type PhoneAppView } from './phone-app.js';
import { createPhoneMap, type PhoneMap } from './phone-map.js';
import {
  awayFrom,
  FIRST_WISH,
  listStartups,
  pinsOf,
  type Startup,
  type StartupOrder,
  type StartupWish,
} from './startup-list.js';
import { FIELD, GO, HAIR, SCREEN, TEXT_SOFT, TINT } from './phone-paint.js';

const STYLE_ID = 'upstart-phone-startups-style';
/** Rows made a frame. All of the city at once would be one long frame. */
const ROWS_A_FRAME = 12;
const DISTANCE_S = 1;

const STYLE = `
.gpa{display:flex;flex-direction:column;flex:1;min-height:0}
.gph .gpa .gfc-top{gap:8px}
.gph .gpa-pair{flex:none;display:flex;padding:2px;border-radius:21px;background:${FIELD}}
.gpa-by{display:flex;gap:4px;margin:9px 14px 0;padding:3px;border-radius:11px;background:${FIELD}}
.gfp .gpa-by button{flex:1;display:flex;align-items:center;justify-content:center;gap:5px;height:32px;border-radius:8px;background:none;font-size:14.5px;font-weight:650}
.gfp .gpa-by button[aria-checked=true]{background:${SCREEN};box-shadow:0 1px 4px rgba(10,20,40,.18)}
.gpa-chips{flex:none;display:flex;gap:6px;margin-top:8px;padding:3px 14px 8px;overflow-x:auto;scrollbar-width:none;border-bottom:1px solid ${HAIR}}
.gpa-chips::-webkit-scrollbar{display:none}
.gfp .gpa-chips button{flex:none;display:flex;align-items:center;gap:5px;height:34px;padding:0 11px 0 8px;border-radius:17px;background:${FIELD};font-size:14.5px;font-weight:600;scroll-margin:14px}
.gfp .gpa-chips button[aria-pressed=true]{background:${TINT};color:#fff}
.gfp .gpa-chips button[data-hiring][aria-pressed=true]{background:${GO}}
.gpa .up-icon{display:block;line-height:0}
.gpa .gfc-rows{padding-top:6px}
.gfp .gpa-row{position:relative;flex:none;display:grid;grid-template-columns:42px minmax(0,1fr) auto;align-items:center;gap:1px 11px;width:100%;min-height:62px;padding:8px 9px;border-radius:9px;background:none;scroll-margin:10px}
.gfp .gpa-row:hover{background:${FIELD}}
.gfp .gpa-row[aria-pressed=true]{background:#e4eefb}
.gpa-sign{grid-row:1/3;display:grid;place-items:center;width:42px;height:42px;border-radius:11px;color:#fff;font-size:21px;font-weight:700;background-image:linear-gradient(rgba(255,255,255,.2),rgba(0,0,0,.1));text-shadow:0 1px 2px rgba(0,0,0,.45)}
.gpa-row b{font-size:16px;line-height:1.2;font-weight:650;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gpa-row .gpa-role{grid-column:2;display:flex;align-items:center;gap:5px;font-size:14px;line-height:1.25;color:${TEXT_SOFT};white-space:nowrap;overflow:hidden}
.gpa-row .gpa-pay{grid-column:3;grid-row:1;display:flex;align-items:center;justify-content:end;gap:5px;font-size:17px;font-weight:700;font-variant-numeric:tabular-nums;color:${GO}}
.gpa-row[data-state=locked] .gpa-pay{color:${TEXT_SOFT}}
.gpa-row .gpa-off{grid-column:3;grid-row:2;text-align:right;font-size:14px;font-weight:500;color:${TEXT_SOFT};font-variant-numeric:tabular-nums}
.gpa-row .gpa-says{grid-column:1/4;padding:6px 0 3px;font-size:14.5px;line-height:1.36;font-weight:450}
.gpa-job{display:flex;align-items:center;gap:6px;margin-bottom:3px;font-weight:650}
.gfp .gpa-row[aria-pressed=true] .gpa-off{color:${TINT};font-weight:650}
.gpa-here{position:absolute;left:8px;right:8px;bottom:8px;max-height:60%;overflow-y:auto;border-radius:13px;background:${SCREEN};box-shadow:0 4px 18px rgba(10,20,40,.3);padding:4px}
.gpa-here .gpa-none{padding:10px 0;gap:8px}
.gpa-none{margin:auto;display:flex;flex-direction:column;align-items:center;gap:12px;color:${TEXT_SOFT}}
[data-touch] .gfp :is(.gpa-by,.gpa-chips) button{height:44px;border-radius:22px}
[data-touch] .gpa-by{border-radius:25px}
[data-touch] .gpa:has(input:focus)>:is(.gfc-top,.gpa-by,.gpa-chips){display:none}
@media (max-height:560px){
[data-touch] .gpa:has(>.gpa-by){overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y}
[data-touch] .gpa>.gpa{flex:1 0 200px}
[data-touch] .gpa>.gfc-rows{flex:none;overflow:visible}
}
@media (max-height:640px){.gfp .gpa-row{min-height:54px;padding:5px 9px}.gpa-by{margin-top:6px}.gpa-chips{margin-top:4px}}
`;

const ORDERS: readonly (readonly [StartupOrder, string, IconName | null])[] = Object.freeze([
  ['near', 'Near', 'pin'],
  ['pay', 'Pay', 'coin'],
  ['name', 'A to Z', null],
]);
/** Beside what they pay. The briefcase is that of the Jobs app: there is work here. */
const STATE_ICON = Object.freeze({ mine: 'star', hiring: 'work', locked: 'lock', none: null });

/** What the app remembers for as long as the game runs: how it was left. */
export interface StartupsMemory {
  wish: StartupWish;
  isMap: boolean;
}

export const createStartupsMemory = (): StartupsMemory => ({ wish: FIRST_WISH, isMap: false });

export interface PhoneStartupsOptions {
  readonly lens: PhoneHost;
  /** Every one on the map. The same array until something in it changes. */
  readonly startups: () => readonly Startup[];
  readonly player: () => { readonly x: number; readonly z: number; readonly headingRad: number };
  readonly memory: StartupsMemory;
  /** The player's own room, where there is one. */
  readonly home: MapPin | null;
  readonly feedback: (what: 'mark' | 'unmark' | 'turn') => void;
}

export function addStartupsStyle(): void {
  addStyle(STYLE_ID, STYLE);
}

export function createPhoneStartups(options: PhoneStartupsOptions): PhoneAppView {
  const { lens, startups, player, memory, home, feedback } = options;
  addStartupsStyle();
  let all = startups();
  let shown: readonly Startup[] = [];
  let made = 0;
  let distanceS = 0;
  let markedFor: MapPin | null | undefined;
  let here: readonly Startup[] = [];
  const rows = new Map<Startup, { readonly row: HTMLElement; readonly off: HTMLElement }>();

  const root = el('div', 'gpa');
  const top = bandOf('startups');

  if (home !== null) {
    top.append(
      roundButton('bed', 'Way to your room', () => {
        toggle(home);
      }),
    );
  }
  const pair = el('div', 'gpa-pair');
  pair.setAttribute('role', 'radiogroup');
  pair.setAttribute('aria-label', 'Show as');
  const [asList, asMap] = (['list', 'map'] as const).map((name) => {
    const button = roundButton(name, name === 'list' ? 'List' : 'Map', () => {
      setMap(name === 'map');
    });
    button.setAttribute('role', 'radio');
    pair.append(button);
    return button;
  });
  top.append(pair);

  const search = el('label', 'gpa-search');
  const field = el('input');
  field.type = 'search';
  field.placeholder = 'Name or job';
  field.setAttribute('aria-label', 'Search the companies');
  field.autocomplete = 'off';
  field.spellcheck = false;
  field.maxLength = 40;
  field.value = memory.wish.text;
  field.addEventListener('input', () => {
    wishFor({ text: field.value });
  });
  search.append(icon('search', 20), field, keyPicture('F'));

  const by = el('div', 'gpa-by');
  by.setAttribute('role', 'radiogroup');
  by.setAttribute('aria-label', 'Sort by');
  const orders = ORDERS.map(([order, label, name]) => {
    const button = el('button');
    button.type = 'button';
    button.setAttribute('role', 'radio');
    if (name !== null) button.append(icon(name, 17));
    button.append(label);
    button.addEventListener('click', () => {
      wishFor({ order });
    });
    by.append(button);
    return [order, button] as const;
  });

  const chips = el('div', 'gpa-chips');
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', 'Show only');
  const hiring = el('button');
  hiring.type = 'button';
  hiring.dataset['hiring'] = '';
  hiring.append(icon('check', 18), 'Hiring now');
  hiring.addEventListener('click', () => {
    wishFor({ onlyHiring: !memory.wish.onlyHiring });
  });
  const types = COMPANY_TYPE_IDS.map((type) => {
    const button = el('button');
    button.type = 'button';
    const face = el('span', 'up-icon');
    face.setAttribute('aria-hidden', 'true');
    face.innerHTML = mapIcon(type, 18);
    button.append(face, COMPANY_TYPES[type]);
    button.addEventListener('click', () => {
      const { types: on } = memory.wish;
      wishFor({ types: on.includes(type) ? on.filter((one) => one !== type) : [...on, type] });
    });
    return [type, button] as const;
  });
  chips.append(hiring, ...types.map(([, button]) => button));

  const list = el('div', 'gfc-rows');
  list.setAttribute('aria-label', 'Companies');
  const body = el('div', 'gpa');
  root.append(top, search, by, chips, body);

  // --- The map, made when it is first asked for --------------------------------------------------

  let map: PhoneMap | null = null;
  const card = el('div', 'gpa-here');
  function theMap(): PhoneMap {
    if (map !== null) return map;
    const one = createPhoneMap({ lens, player, onPick: showHere });
    const tools = el('div', 'gpa-tools');
    tools.append(
      roundButton('plus', 'Closer', () => {
        one.zoomBy(1.6);
      }),
      roundButton('minus', 'Farther', () => {
        one.zoomBy(1 / 1.6);
      }),
      roundButton('here', 'Where I am', () => {
        one.findMe();
      }),
    );
    card.hidden = true;
    one.root.append(tools, card);
    map = one;
    return one;
  }

  /** Who is behind the door that was pressed, or that a search left the map with no doors at all. */
  function showHere(pin: MapPin | null): void {
    here = pin === null ? [] : shown.filter((one) => one.pin.id === pin.id);
    const isBare = shown.length === 0;
    card.replaceChildren(...(isBare ? [nobody()] : here.map((one) => rowOf(one).row)));
    card.hidden = here.length === 0 && !isBare;
    markRows(true);
  }

  // --- Rows --------------------------------------------------------------------------------------

  function rowOf(startup: Startup): { readonly row: HTMLElement; readonly off: HTMLElement } {
    const before = rows.get(startup);
    if (before !== undefined) return before;
    const { name, role, payDollars, state, colour, text, type, icon: picture } = startup;
    const row = el('button', 'gpa-row');
    row.type = 'button';
    row.dataset['state'] = state;
    const sign = el('i', 'gpa-sign', [...name][0]?.toUpperCase() ?? '');
    sign.style.background = colour;
    sign.style.fontStyle = 'normal';
    sign.setAttribute('aria-hidden', 'true');
    // What they do is what they are listed by. What they are looking for is in the open row.
    const does = el('span', 'gpa-role');
    const kind = el('span', 'up-icon');
    kind.setAttribute('aria-hidden', 'true');
    kind.innerHTML = mapIcon(type, 16);
    does.append(kind, COMPANY_TYPES[type], el('span', 'gfc-sr', `, ${spokenState(state)}`));
    const pay = el('span', 'gpa-pay');
    const face = STATE_ICON[state];
    if (face !== null) pay.append(icon(face, 16));
    if (payDollars > 0) pay.append(`$${String(payDollars)}`);
    const off = el('span', 'gpa-off', formatDistance(awayFrom(player(), startup)));
    const says = el('span', 'gpa-says');
    if (role !== null) {
      const job = el('span', 'gpa-job');
      if (picture !== null) job.append(icon(picture, 17));
      job.append(role);
      says.append(job);
    }
    says.append(text);
    says.hidden = true;
    row.append(sign, el('b', '', name), pay, does, off, says);
    row.setAttribute('aria-pressed', 'false');
    row.addEventListener('click', () => {
      toggle({ ...startup.pin, name });
      // The row has just grown by what the company does, which at the bottom is out of sight.
      row.scrollIntoView({ block: 'nearest' });
    });
    const entry = { row, off };
    rows.set(startup, entry);
    return entry;
  }

  /** The waypoint is one for the whole game, and two companies can share a door. */
  function toggle(pin: MapPin): void {
    const { waypoint } = lens;
    const isOther = waypoint?.id === pin.id && waypoint.name !== pin.name;
    if (isOther) lens.clearWaypoint();
    lens.toggleWaypoint(pin);
    feedback(lens.waypoint === null ? 'unmark' : 'mark');
    markRows();
  }

  function markRows(isAnyway = false): void {
    const { waypoint } = lens;
    if (waypoint === markedFor && !isAnyway) return;
    markedFor = waypoint;
    for (const [startup, { row }] of rows) {
      const isMarked = waypoint?.id === startup.pin.id && waypoint.name === startup.name;
      const isOpen = isMarked || (memory.isMap && here.includes(startup) && here.length === 1);
      row.setAttribute('aria-pressed', String(isMarked));
      const says = row.lastElementChild;
      if (says instanceof HTMLElement) says.hidden = !isOpen;
    }
  }

  function wishFor(change: Partial<StartupWish>): void {
    memory.wish = { ...memory.wish, ...change };
    arrange();
  }

  function setMap(isMap: boolean): void {
    if (memory.isMap === isMap) return;
    memory.isMap = isMap;
    feedback('turn');
    arrange();
    // The arrows are for the map now, and not for the button that brought it.
    if (isMap) map?.stage.focus();
  }

  function nobody(): HTMLElement {
    const none = el('div', 'gpa-none');
    none.append(icon('search', 72), el('b', '', 'Nobody like that'));
    const again = el('button', 'gfc-do', 'Show all');
    again.type = 'button';
    again.addEventListener('click', () => {
      field.value = '';
      wishFor({ text: '', onlyHiring: false, types: [] });
      asList?.focus();
    });
    none.append(again);
    return none;
  }

  function arrange(): void {
    const { wish, isMap } = memory;
    const at = document.activeElement;
    shown = listStartups(all, wish, player());
    for (const [order, button] of orders) {
      button.setAttribute('aria-checked', String(order === wish.order));
    }
    hiring.setAttribute('aria-pressed', String(wish.onlyHiring));
    for (const [type, button] of types) {
      button.setAttribute('aria-pressed', String(wish.types.includes(type)));
    }
    asList?.setAttribute('aria-checked', String(!isMap));
    asMap?.setAttribute('aria-checked', String(isMap));
    // Which comes first is nothing a map could show.
    by.hidden = isMap;
    made = 0;
    if (isMap) {
      const one = theMap();
      one.setPins(pinsOf(shown));
      showHere(null);
      body.replaceChildren(one.root);
    } else {
      here = [];
      list.replaceChildren();
      list.scrollTop = 0;
      if (shown.length === 0) list.append(nobody());
      body.replaceChildren(list);
      makeRows();
    }
    markRows(true);
    // A row that was moved lost the focus, and it is still the same row.
    if (at instanceof HTMLElement && root.contains(at) && at !== document.activeElement) at.focus();
  }

  function makeRows(): void {
    const next = shown.slice(made, made + ROWS_A_FRAME);
    if (next.length === 0) return;
    list.append(...next.map((one) => rowOf(one).row));
    made += next.length;
    markRows(true);
  }

  arrange();

  return {
    root,
    first: () => (memory.isMap ? (map?.stage ?? asMap ?? null) : (firstRow() ?? asList ?? null)),
    update(deltaS): void {
      const now = startups();
      if (now !== all) {
        all = now;
        rows.clear();
        arrange();
      }
      if (memory.isMap) map?.update(deltaS);
      else makeRows();
      markRows();
      distanceS += deltaS;
      if (distanceS < DISTANCE_S) return;
      distanceS = 0;
      const at = player();
      for (const startup of memory.isMap ? here : shown.slice(0, made)) {
        const off = rows.get(startup)?.off;
        const text = formatDistance(awayFrom(at, startup));
        if (off !== undefined && off.textContent !== text) off.textContent = text;
      }
    },
    onKey(event): boolean {
      if (isTyping()) {
        // The rest of the keys are the word. Enter is done with it, and down is the first row.
        if (event.code !== 'Enter' && event.code !== 'ArrowDown') return false;
        (firstRow() ?? asList)?.focus();
        return true;
      }
      if (event.code === 'KeyF') {
        field.focus();
        field.select();
        return true;
      }
      return memory.isMap && map !== null && map.onKey(event);
    },
    onSticks: (sticks) => memory.isMap && map !== null && map.onSticks(sticks),
    onBack(): boolean {
      if (document.activeElement === field) {
        (firstRow() ?? asList)?.focus();
        return true;
      }
      if (!memory.isMap || here.length === 0) return false;
      map?.pick(null);
      showHere(null);
      map?.stage.focus();
      return true;
    },
    dispose(): void {
      rows.clear();
    },
  };

  function firstRow(): HTMLElement | null {
    const [first] = shown;
    return memory.isMap || first === undefined ? null : rowOf(first).row;
  }
}

function spokenState(state: Startup['state']): string {
  return { mine: 'you work here', hiring: 'hiring now', locked: 'not yet', none: 'nobody wanted' }[
    state
  ];
}
