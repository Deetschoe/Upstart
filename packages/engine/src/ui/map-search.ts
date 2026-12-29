/**
 * The field on the map: a few letters, and what they could mean under it.
 *
 * While it is open every key is its own. It looks at them before anybody else does, so typing a
 * street neither walks nor filters, and what it does not know it leaves to the field.
 */

import { formatDistance } from '../hud/objective.js';
import type { PlaceAnswer, PlaceHit } from '../world/place-search.js';
import { make, makeButton, mapIcon, PIN_COLOURS } from './map-look.js';
import { iconOf } from './map-pins.js';

export interface MapSearchOptions {
  readonly find: (text: string) => PlaceAnswer;
  readonly onPick: (hit: PlaceHit) => void;
  readonly onClose: () => void;
  /** Another row, one was taken, or it was left. */
  readonly onStep: () => void;
}

export interface MapSearch {
  readonly node: HTMLElement;
  readonly isOpen: boolean;
  /** @param isTyping A controller has nothing to type with, and picks from what is suggested. */
  open(isTyping: boolean): void;
  close(): void;
  /** True when the key was one of the field's, and nobody else's. */
  key(event: KeyboardEvent): boolean;
  move(by: number): void;
  pick(): void;
  /** Something that could be found has only just arrived. */
  refresh(): void;
}

export function createMapSearch(options: MapSearchOptions): MapSearch {
  const node = make('div', 'upm-search');
  const line = make('label', 'upm-field');
  line.innerHTML = mapIcon('search', 20);
  const field = make('input');
  field.type = 'text';
  field.placeholder = 'Company, cafe, address';
  field.maxLength = 60;
  field.autocomplete = 'off';
  field.spellcheck = false;
  field.setAttribute('aria-label', 'Search the map');
  field.setAttribute('role', 'combobox');
  field.setAttribute('aria-expanded', 'true');
  field.setAttribute('aria-controls', 'upm-found');
  const list = make('ul', 'upm-found');
  list.id = 'upm-found';
  list.setAttribute('role', 'listbox');
  const shut = makeButton('close', 'Close the search (Esc)', () => {
    options.onStep();
    close();
  });
  line.append(field, shut);
  node.append(line, list);

  let isOpen = false;
  let hits: readonly PlaceHit[] = [];
  let at = 0;

  function row(hit: PlaceHit, n: number): HTMLElement {
    const one = make('li');
    one.id = `upm-found-${String(n)}`;
    one.setAttribute('role', 'option');
    const badge = make('i');
    badge.innerHTML = mapIcon(hit.pin.mark === 'home' ? 'home' : iconOf(hit.pin), 18);
    badge.style.background = PIN_COLOURS[hit.pin.kind];
    const name = make('span');
    name.textContent = hit.name;
    if (hit.note !== '') {
      const note = make('small');
      note.textContent = hit.note;
      name.append(note);
    }
    const away = make('b');
    away.textContent = formatDistance(hit.awayM);
    one.append(badge, name, away);
    one.addEventListener('click', () => {
      at = n;
      pick();
    });
    one.addEventListener('pointermove', () => {
      if (at !== n) mark(n);
    });
    return one;
  }

  let rows: readonly HTMLElement[] = [];

  function mark(n: number): void {
    at = n;
    rows.forEach((one, index) => {
      one.setAttribute('aria-selected', String(index === n));
      if (index === n) one.scrollIntoView({ block: 'nearest' });
    });
    if (rows.length > 0) field.setAttribute('aria-activedescendant', `upm-found-${String(n)}`);
    else field.removeAttribute('aria-activedescendant');
  }

  function refresh(): void {
    if (!isOpen) return;
    const found = options.find(field.value);
    ({ hits } = found);
    rows = hits.map(row);
    list.replaceChildren(...rows);
    if (hits.length === 0 || found.isOutside) {
      const nothing = make('li', 'upm-nothing');
      nothing.innerHTML = mapIcon(found.isOutside ? 'spot' : 'search', 18);
      nothing.append(found.isOutside ? 'Not on this map' : 'Nothing by that name');
      list.prepend(nothing);
    }
    mark(0);
    list.scrollTop = 0;
  }

  function move(by: number): void {
    if (hits.length === 0) return;
    options.onStep();
    mark((at + by + hits.length) % hits.length);
  }

  function pick(): void {
    const hit = hits[at];
    if (hit === undefined) return;
    close();
    options.onPick(hit);
  }

  function close(): void {
    if (!isOpen) return;
    isOpen = false;
    node.style.display = 'none';
    field.blur();
    options.onClose();
  }

  field.addEventListener('input', refresh);
  // The map keeps the mouse from taking the keys away from the walking. Here that is the point.
  line.addEventListener('mousedown', () => {
    if (isOpen) field.focus();
  });

  return {
    node,
    get isOpen(): boolean {
      return isOpen;
    },
    open(isTyping): void {
      isOpen = true;
      node.style.display = 'flex';
      field.value = '';
      refresh();
      if (isTyping) field.focus();
    },
    close,
    key({ code, isComposing }): boolean {
      if (isComposing) return false;
      if (code === 'ArrowDown' || code === 'ArrowUp') move(code === 'ArrowDown' ? 1 : -1);
      else if (code === 'Enter' || code === 'NumpadEnter') pick();
      else if (code === 'Escape') {
        options.onStep();
        close();
      } else return false;
      return true;
    },
    move,
    pick,
    refresh,
  };
}
