/**
 * The Startups app: who is hiring, for what, for how much and how far away, as a list or a map.
 *
 * One press on a company puts the waypoint at its door and opens the row, a second takes it away
 * again. There is no other button to learn.
 */

import { formatDistance } from '../hud/objective.js';
import { el } from '../places/panel.js';
import type { PhoneHost } from '../runtime/world-layer.js';
import { icon, type IconName } from '../ui/icons.js';
import { keyPicture } from '../ui/key-picture.js';
import { mapIcon, WAYPOINT_COLOUR } from '../ui/map-look.js';
import type { MapPin } from '../ui/map-pins.js';
import { BRIDGE, INK, INK_SOFT, PAPER, PAPER_SHADE, PARK, addStyle } from '../ui/paper.js';
import { COMPANY_TYPE_IDS, COMPANY_TYPES } from './company-types.js';
import { isTyping, TILES, type PhoneAppView } from './phone-app.js';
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

const STYLE_ID = 'upstart-phone-startups-style';
/** Rows made a frame. All of the city at once would be one long frame. */
const ROWS_A_FRAME = 12;
const DISTANCE_S = 1;

const STYLE = `
.gpa{display:flex;flex-direction:column;flex:1;min-height:0}
.gph .gpa .gfc-top{gap:8px;border:0;padding-bottom:7px}
.gfp .gpa-round{flex:none;display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:${PAPER_SHADE};line-height:0}
.gfp .gpa-round:hover,.gfp .gpa-round[aria-pressed=true],.gfp .gpa-round[aria-checked=true]{background:${INK};color:${PAPER}}
.gph .gpa-pair{flex:none;display:flex;padding:2px;border-radius:21px;background:${PAPER_SHADE}}
.gpa-search{display:flex;align-items:center;gap:8px;margin:0 14px;height:40px;padding:0 9px 0 12px;border-radius:20px;box-shadow:inset 0 0 0 1.5px ${INK}}
.gpa-search:focus-within{box-shadow:inset 0 0 0 2.5px ${BRIDGE}}
.gfp.gph .gpa-search input:focus{outline:none!important}
.gfp .gpa-search input{flex:1;min-width:0;height:100%;border:0;padding:0;background:none;color:${INK};font:inherit;font-size:16px;font-weight:650;outline:none;user-select:text;-webkit-user-select:text}
.gpa-search input::placeholder{color:${INK_SOFT};opacity:1}
.gpa-search input::-webkit-search-cancel-button{display:none}
.gpa-by{display:flex;gap:4px;margin:9px 14px 0;padding:3px;border-radius:11px;background:${PAPER_SHADE}}
.gfp .gpa-by button{flex:1;display:flex;align-items:center;justify-content:center;gap:5px;height:32px;border-radius:8px;background:none;font-size:14.5px;font-weight:750}
.gfp .gpa-by button[aria-checked=true]{background:${INK};color:${PAPER}}
.gpa-chips{flex:none;display:flex;gap:6px;margin-top:8px;padding:3px 14px 8px;overflow-x:auto;scrollbar-width:none;border-bottom:1.5px dashed rgba(23,35,58,.38)}
.gpa-chips::-webkit-scrollbar{display:none}
.gfp .gpa-chips button{flex:none;display:flex;align-items:center;gap:5px;height:34px;padding:0 11px 0 8px;border-radius:17px;background:none;box-shadow:inset 0 0 0 1.5px ${INK};font-size:14.5px;font-weight:700;scroll-margin:14px}
.gfp .gpa-chips button[aria-pressed=true]{background:${INK};color:${PAPER}}
.gfp .gpa-chips button[data-hiring][aria-pressed=true]{background:${PARK};box-shadow:none}
.gpa .up-icon{display:block;line-height:0}
.gpa .gfc-rows{padding-top:2px}
.gfp .gpa-row{position:relative;flex:none;display:grid;grid-template-columns:42px minmax(0,1fr) auto;align-items:center;gap:1px 11px;width:100%;min-height:62px;padding:8px 9px;border-radius:9px;background:none;scroll-margin:10px}
.gpa-row+.gpa-row{box-shadow:0 -1.5px 0 -.2px rgba(23,35,58,.16)}
.gfp .gpa-row:hover{background:${PAPER_SHADE}}
.gfp .gpa-row[aria-pressed=true]{background:${INK};color:${PAPER}}
.gpa-sign{grid-row:1/3;display:grid;place-items:center;width:42px;height:42px;border-radius:11px;color:#fff;font-size:21px;font-weight:800;box-shadow:inset 0 0 0 2px rgba(23,35,58,.55);text-shadow:0 1px 2px rgba(0,0,0,.45)}
.gpa-row b{font-size:16px;line-height:1.2;font-weight:750;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gpa-row .gpa-role{grid-column:2;display:flex;align-items:center;gap:5px;font-size:14px;line-height:1.25;color:${INK_SOFT};white-space:nowrap;overflow:hidden}
.gpa-row .gpa-pay{grid-column:3;grid-row:1;text-align:right;font-size:17px;font-weight:800;font-variant-numeric:tabular-nums;color:${PARK}}
.gpa-row[data-state=locked] .gpa-pay{color:${INK_SOFT}}
.gpa-row .gpa-off{grid-column:3;grid-row:2;text-align:right;font-size:14px;font-weight:600;color:${INK_SOFT};font-variant-numeric:tabular-nums}
.gpa-row .gpa-says{grid-column:1/4;padding:6px 0 3px;font-size:14.5px;line-height:1.36;font-weight:550}
.gfp .gpa-row[aria-pressed=true] :is(.gpa-role,.gpa-off){color:#c9d0dc}
.gfp .gpa-row[aria-pressed=true] .gpa-pay{color:#ffd23f}
.gfp .gpa-row[aria-pressed=true] .gpa-off{color:${WAYPOINT_COLOUR};font-weight:800}
.gpa-map{position:relative;flex:1;min-height:0;overflow:hidden;background:#a9cbd6;cursor:grab;touch-action:none}
.gpa-map[data-hand=drag]{cursor:grabbing}
.gpa-map canvas{position:absolute;inset:0;width:100%;height:100%}
.gfp.gph .gpa-map canvas:focus-visible{outline-offset:-4px}
.gpa-cross{display:none;position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-13px;border-radius:50%;box-shadow:0 0 0 2px ${INK},inset 0 0 0 2px ${PAPER};pointer-events:none}
.gpa-map[data-hand=aim] .gpa-cross{display:block}
.gpa-tools{position:absolute;right:10px;top:10px;display:flex;flex-direction:column;gap:7px}
.gfp .gpa-tools button{background:${PAPER};box-shadow:0 0 0 1.5px ${INK}}
.gfp .gpa-tools button:hover{background:${INK};color:${PAPER}}
.gpa-here{position:absolute;left:8px;right:8px;bottom:8px;max-height:60%;overflow-y:auto;border-radius:13px;background:${PAPER};box-shadow:0 0 0 1.5px ${INK},0 3px 0 1px rgba(23,35,58,.5);padding:4px}
.gpa-here .gpa-none{padding:10px 0;gap:8px}
.gpa-none{margin:auto;display:flex;flex-direction:column;align-items:center;gap:12px;color:${INK_SOFT}}
@media (max-height:640px){.gfp .gpa-row{min-height:54px;padding:5px 9px}.gpa-by{margin-top:6px}.gpa-chips{margin-top:4px}}
`;

const ORDERS: readonly (readonly [StartupOrder, string, IconName | null])[] = Object.freeze([
  ['near', 'Near', 'pin'],
  ['pay', 'Pay', 'coin'],
  ['name', 'A to Z', null],
]);
const STATE_ICON = Object.freeze({ mine: 'star', hiring: null, locked: 'lock', none: 'cross' });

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

export function createPhoneStartups(options: PhoneStartupsOptions): PhoneAppView {
  const { lens, startups, player, memory, home, feedback } = options;
  addStyle(STYLE_ID, STYLE);
  let all = startups();
  let shown: readonly Startup[] = [];
  let made = 0;
  let distanceS = 0;
  let markedFor: MapPin | null | undefined;
  let here: readonly Startup[] = [];
  const rows = new Map<Startup, { readonly row: HTMLElement; readonly off: HTMLElement }>();

  const root = el('div', 'gpa');
  const top = el('div', 'gfc-top');
  const mark = icon(TILES.startups.icon, 22, 'gph-mark');
  mark.style.background = TILES.startups.colour;
  const title = el('div');
  title.append(el('h2', '', TILES.startups.label));
  top.append(mark, title);

  function roundButton(name: IconName, says: string, press: () => void): HTMLButtonElement {
    const button = el('button', 'gpa-round');
    button.type = 'button';
    button.setAttribute('aria-label', says);
    button.title = says;
    button.append(icon(name, 21));
    button.addEventListener('click', press);
    return button;
  }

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
  field.setAttribute('aria-label', 'Search the startups');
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
  list.setAttribute('aria-label', 'Startups');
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
    const { name, role, payDollars, state, colour, text, icon: picture } = startup;
    const row = el('button', 'gpa-row');
    row.type = 'button';
    row.dataset['state'] = state;
    const sign = el('i', 'gpa-sign', [...name][0]?.toUpperCase() ?? '');
    sign.style.background = colour;
    sign.style.fontStyle = 'normal';
    sign.setAttribute('aria-hidden', 'true');
    const job = el('span', 'gpa-role');
    const face = STATE_ICON[state] ?? picture;
    if (face !== null) job.append(icon(face, 16));
    job.append(role ?? 'No job', el('span', 'gfc-sr', `, ${spokenState(state)}`));
    const off = el('span', 'gpa-off', formatDistance(awayFrom(player(), startup)));
    const says = el('span', 'gpa-says', text);
    says.hidden = true;
    row.append(
      sign,
      el('b', '', name),
      el('span', 'gpa-pay', payDollars > 0 ? `$${String(payDollars)}` : ''),
      job,
      off,
      says,
    );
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
