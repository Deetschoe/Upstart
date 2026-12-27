/**
 * The card at the top left: the day, what there is to do, and what is in the bank.
 *
 * It looks like the Mission's card and never shows at the same time. Nothing anybody says is
 * written here; that is over their heads.
 */

import { formatDistance } from '../hud/objective.js';
import { el } from '../places/panel.js';
import type { CareerCard } from './contract.js';
import { addCareerStyle, dollarsText, setText } from './screens-style.js';

export interface CareerCardHud {
  /** Under the card, for whatever is on just now. */
  readonly below: HTMLElement;
  /** `null` hides all of it. `distanceM` is to the card's target, `null` where it has none. */
  update(card: CareerCard | null, distanceM: number | null): void;
  /** Read out, once, without being shown. */
  announce(text: string): void;
  dispose(): void;
}

export function createCareerCard(container: HTMLElement): CareerCardHud {
  addCareerStyle();
  const root = el('section', 'gfc-hud');
  root.setAttribute('aria-label', 'Career');
  root.hidden = true;
  const card = el('div', 'gfc-panel');
  const top = el('div', 'gfc-small');
  const [when, distance] = [el('span'), el('span')];
  top.append(when, distance);
  const goal = el('div', 'gfc-goal');
  const note = el('div', 'gfc-note');
  const cash = el('div', 'gfc-cash');
  card.append(top, goal, note, cash);
  const below = el('div');
  // The goal is spoken when it changes. The distance is not, or nothing else ever would be.
  const live = el('div', 'gfc-sr');
  live.setAttribute('aria-live', 'polite');
  root.append(card, below, live);
  container.append(root);
  let spoken = '';

  return {
    below,
    update(shown, distanceM): void {
      root.hidden = shown === null;
      if (shown === null) return;
      setText(when, shown.when);
      setText(goal, shown.goal);
      setText(note, shown.note ?? '');
      note.hidden = shown.note === null;
      setText(cash, dollarsText(shown.dollars));
      setText(distance, distanceM === null ? '' : formatDistance(distanceM));
      const speech = [shown.goal, shown.note ?? ''].join(' ').trim();
      if (speech !== spoken) {
        spoken = speech;
        live.textContent = speech;
      }
    },
    announce(text): void {
      live.textContent = text;
    },
    dispose(): void {
      root.remove();
    },
  };
}
