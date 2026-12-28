/**
 * A page of the rules on the phone, drawn row by row.
 *
 * A row with more to it than fits opens where it is. Nothing goes a second level down, so back
 * always means the home screen.
 */

import { formatDistance } from '../hud/objective.js';
import { el } from '../places/panel.js';
import { icon } from '../ui/icons.js';
import type { CareerDirector, CareerTarget, PhoneRow } from './contract.js';
import { actionButton } from './page-panel.js';

const MOST_STEPS = 6;

/** Small counts as steps to be filled in, anything bigger as a bar. The text says it in words. */
function progress({ has, of }: { readonly has: number; readonly of: number }): HTMLElement {
  const bar = el('i', 'gfc-progress');
  bar.setAttribute('aria-hidden', 'true');
  if (of <= MOST_STEPS) {
    for (let step = 0; step < of; step += 1) {
      const mark = el('i');
      mark.dataset['on'] = String(step < has);
      bar.append(mark);
    }
    return bar;
  }
  bar.dataset['whole'] = '';
  const fill = el('i');
  fill.style.transform = `scaleX(${Math.min(1, Math.max(0, has / of)).toFixed(3)})`;
  bar.append(fill);
  return bar;
}

export interface PhoneRowOptions {
  readonly director: CareerDirector;
  /** How far a target is, or `null` where it cannot be shown. */
  readonly distanceTo: (target: CareerTarget) => number | null;
  /** Left out, no row offers to show anything. */
  readonly onTarget?: (target: CareerTarget) => void;
  readonly onClose: () => void;
  /** Everything that can hold the focus, so it can be given back after a redraw. */
  readonly stops: Map<string, HTMLElement>;
  /** Something was done with a row: the page is to be drawn again, with the focus here. */
  readonly onDone: (focus: string) => void;
}

export interface PhoneRows {
  draw(row: PhoneRow): HTMLElement;
  /** Another page: nothing on it is open yet. */
  shut(): void;
}

export function createPhoneRows(options: PhoneRowOptions): PhoneRows {
  const { director, distanceTo, onTarget, onClose, stops, onDone } = options;
  let openRow: string | null = null;

  function draw(row: PhoneRow): HTMLElement {
    const id = `row:${row.id}`;
    const away = row.target === null || onTarget === undefined ? null : distanceTo(row.target);
    const { look } = row;
    const opens = row.actions.length > 0 || away !== null || row.unread || row.text !== '';
    const isOpen = opens && openRow === row.id;
    const box = el('div', 'gfc-row');
    if (row.unread) box.dataset['unread'] = '';
    const line = el(opens ? 'button' : 'div', 'gfc-line');
    if (look !== undefined) line.append(icon(look.icon, 22));
    if (isOpen || look === undefined) line.append(el('b', '', row.title));
    else {
      // What it is about, and the picture for the rest. A screen reader is told all of it.
      const short = el('b', '', look.short ?? row.title);
      short.setAttribute('aria-hidden', 'true');
      line.append(short, el('span', 'gfc-sr', `${row.title}. `));
    }
    // A word the picture already says is only spoken. A number is always shown.
    const isShown = row.meta !== null && (look === undefined || /\d/.test(row.meta));
    if (row.meta !== null) line.append(el('em', isShown ? '' : 'gfc-sr', row.meta));
    if (look?.bar !== undefined) line.append(progress(look.bar));
    else if (!isShown && away !== null) {
      line.append(el('em', 'gfc-off', formatDistance(away)));
    }
    if (row.text !== '') {
      line.append(el('span', isOpen || look === undefined ? 'gfc-more' : 'gfc-sr', row.text));
    }
    if (row.unread) line.append(el('span', 'gfc-sr', 'Unread'));
    box.append(line);
    stops.set(id, line);
    if (!opens) {
      // Reachable all the same, or a list of plain rows could not be scrolled with a controller.
      line.tabIndex = 0;
      return box;
    }
    line.setAttribute('type', 'button');
    line.setAttribute('aria-expanded', String(isOpen));
    line.addEventListener('click', () => {
      openRow = isOpen ? null : row.id;
      if (row.unread) director.read(row.id);
      onDone(id);
    });
    if (!isOpen) return box;
    const does = el('div', 'gfc-does');
    row.actions.forEach((action, index) => {
      const button = actionButton(action, index === 0, () => {
        director.act(action.id);
        onDone(id);
      });
      stops.set(`act:${action.id}`, button);
      does.append(button);
    });
    const { target } = row;
    if (away !== null && target !== null) {
      const label = `Show me, ${formatDistance(away)}`;
      const show = actionButton({ id: 'show', label, blocked: null }, false, () => {
        onTarget?.(target);
        onClose();
      });
      show.insertBefore(icon('pin', 20), show.children[0] ?? null);
      does.append(show);
    }
    if (does.childElementCount > 0) box.append(does);
    return box;
  }

  return {
    draw,
    shut(): void {
      openRow = null;
    },
  };
}
