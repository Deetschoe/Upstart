/** Under the career card during a round: what is still being carried, where to, and the clock. */

import { formatClock, formatDistance } from '../hud/objective.js';
import { el } from '../places/panel.js';
import { iconMarkup, type IconName } from '../ui/icons.js';
import type { CourierDrop } from './contract.js';
import type { CourierRun, Parcel } from './courier-run.js';
import { setText } from './screens-style.js';

/** The clock changes colour with this much of it left. */
const HURRY_S = 60;

export interface CourierHud {
  /** `hint` takes the place of what to do at the next door: "Get out of the car first." */
  update(run: CourierRun, placeOf: (drop: CourierDrop) => DropPlace | null, hint: string): void;
  dispose(): void;
}

export interface DropPlace {
  readonly name: string;
  readonly distanceM: number;
}

/** What became of each, as a picture. The words are beside it for a screen reader. */
const STATES: Readonly<
  Record<Parcel['state'], { readonly icon: IconName; readonly says: string }>
> = Object.freeze({
  carried: { icon: 'parcel', says: '' },
  delivered: { icon: 'check', says: 'done' },
  late: { icon: 'clock', says: 'late' },
});

interface DropRow {
  readonly picture: HTMLElement;
  readonly row: HTMLElement;
  readonly to: HTMLElement;
  readonly where: HTMLElement;
}

export function createCourierHud(parent: HTMLElement, title: string): CourierHud {
  const root = el('div', 'gfc-panel gfc-round');
  const top = el('div', 'gfc-small');
  const clock = el('span');
  const face = el('span');
  face.setAttribute('aria-hidden', 'true');
  face.style.lineHeight = '0';
  face.innerHTML = iconMarkup('clock', 20);
  top.append(el('span', 'gfc-sr', title), face, clock);
  const list = el('div');
  const todo = el('div', 'gfc-note');
  root.append(top, list, todo);
  parent.append(root);
  const rows = new Map<string, DropRow>();

  return {
    update(run, placeOf, hint): void {
      const [next] = run.carried;
      for (const { drop, state } of run.parcels) {
        let entry = rows.get(drop.id);
        if (entry === undefined) {
          entry = {
            row: el('div', 'gfc-drop'),
            picture: el('span'),
            to: el('span'),
            where: el('span', 'gfc-far'),
          };
          const words = el('div');
          words.append(entry.to, el('small', '', drop.item));
          entry.picture.setAttribute('aria-hidden', 'true');
          entry.picture.style.lineHeight = '0';
          entry.row.append(entry.picture, words, entry.where);
          list.append(entry.row);
          rows.set(drop.id, entry);
        }
        const { row, picture, to, where } = entry;
        const place = state === 'carried' ? placeOf(drop) : null;
        // Once it is handed over the street has no more to say, and the thing itself is enough.
        setText(to, place === null ? '' : place.name);
        if (state === 'carried') {
          setText(where, place === null ? '' : formatDistance(place.distanceM));
        } else {
          setText(where, STATES[state].says);
        }
        if (row.dataset['state'] !== state) {
          row.dataset['state'] = state;
          picture.innerHTML = iconMarkup(STATES[state].icon, 20);
        }
        // Every frame of a round comes past here: an attribute is written only when it changes.
        const isNext = drop === next;
        if (isNext !== 'next' in row.dataset) {
          if (isNext) row.dataset['next'] = '';
          else delete row.dataset['next'];
        }
      }
      const isLate = run.leftS < 0;
      setText(clock, isLate ? 'Late' : formatClock(run.leftS));
      const pace = run.leftS < HURRY_S ? 'gfc-hurry' : '';
      if (clock.className !== pace) clock.className = pace;
      setText(todo, hint === '' ? (next?.todo ?? '') : hint);
    },
    dispose(): void {
      root.remove();
    },
  };
}
