/** A page of the story, or how a day ended. It is read, and closed with one of its own buttons. */

import { el, openPanel, type PlacePanel } from '../places/panel.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { icon } from '../ui/icons.js';
import type { ActionLook, CareerPage, PageFact, PhoneAction } from './contract.js';
import { addCareerStyle } from './screens-style.js';

/** A button that comes up under a thumb already pressing something is not pressed by it. */
const SETTLE_S = 0.4;

export interface PagePanelOptions {
  readonly host: WorldHost;
  readonly page: CareerPage;
  /** `null` when the page had nothing to choose and was only closed. */
  readonly onChoice: (actionId: string | null) => void;
}

function marksOf({ marks }: ActionLook): HTMLElement {
  const all = el('span', 'gfc-marks');
  for (const { icon: name, way, text } of marks) {
    const mark = el('span', 'gfc-mark');
    mark.append(icon(name, 19));
    if (text !== undefined) mark.append(el('span', '', text));
    if (way !== undefined) mark.append(icon('arrow', 15, `gfc-way-${way}`));
    all.append(mark);
  }
  return all;
}

export function factOf({ icon: name, says, text, bar }: PageFact): HTMLElement {
  const fact = el('li', 'gfc-fact');
  fact.append(icon(name, 22), el('span', 'gfc-sr', says));
  if (text !== undefined) {
    const seen = el('b', '', text);
    seen.setAttribute('aria-hidden', 'true');
    fact.append(seen);
  }
  if (bar !== undefined) {
    const track = el('span', 'gfc-progress');
    track.dataset['whole'] = '';
    const fill = el('i');
    fill.style.transform = `scaleX(${String(Math.min(1, Math.max(0, bar.has / bar.of)))})`;
    track.append(fill);
    fact.append(track);
  }
  return fact;
}

/** One of the career's buttons. A blocked one stays readable, and says what is in the way. */
export function actionButton(action: PhoneAction, isMain: boolean, run: () => void): HTMLElement {
  const { label, blocked, look } = action;
  const button = el('button', 'gfc-do', look === undefined ? label : '');
  button.type = 'button';
  if (look !== undefined) {
    button.dataset['pictured'] = '';
    button.setAttribute('aria-label', blocked === null ? label : `${label} ${blocked}`);
    button.append(icon(look.icon, 24), el('b', '', look.short), marksOf(look));
  }
  if (blocked !== null) {
    button.setAttribute('aria-disabled', 'true');
    if (look === undefined) button.append(el('small', '', blocked));
    return button;
  }
  if (isMain) button.dataset['main'] = '';
  button.addEventListener('click', run);
  return button;
}

/** The box, the title and the buttons, for this and for the page after a shift. */
export function openPage(
  host: WorldHost,
  title: string,
  body: readonly HTMLElement[],
  buttons: readonly HTMLElement[],
  onBack?: () => void,
): PlacePanel & { readonly settled: boolean } {
  addCareerStyle();
  let settleS = SETTLE_S;
  const frame = openPanel(host, title, 'gfc gfc-dim', {
    ...(onBack === undefined
      ? {}
      : {
          onBack: () => {
            if (settleS <= 0) onBack();
          },
        }),
  });
  const box = el('div', 'gfp-box gfc-paper gfc-page');
  const text = el('div');
  text.id = 'gfc-page-text';
  text.append(...body);
  const does = el('div', 'gfc-does');
  does.append(...buttons);
  box.append(el('h2', '', title), text, does);
  frame.root.setAttribute('aria-describedby', text.id);
  frame.root.append(box);
  frame.pad.focus(buttons.find((button) => button.getAttribute('aria-disabled') !== 'true'));
  return {
    get settled() {
      return settleS <= 0;
    },
    update(deltaS): void {
      settleS -= deltaS;
    },
    dispose(): void {
      frame.dispose();
    },
  };
}

export function createPagePanel({ host, page, onChoice }: PagePanelOptions): PlacePanel {
  let chosen = false;
  const choose = (id: string | null): void => {
    if (chosen || !panel.settled) return;
    chosen = true;
    onChoice(id);
  };
  const buttons = page.choices.map((action, index) =>
    actionButton(action, index === 0, () => {
      choose(action.id);
    }),
  );
  // Nobody is ever kept on a page with no way off it.
  const stuck = page.choices.every(({ blocked }) => blocked !== null);
  const close = (): void => {
    choose(null);
  };
  if (stuck) {
    buttons.push(actionButton({ id: 'close', label: 'Close', blocked: null }, true, close));
  }
  const body: HTMLElement[] = page.lines.map((line) => el('p', '', line));
  if (page.facts !== undefined) {
    const facts = el('ul', 'gfc-facts');
    facts.append(...page.facts.map(factOf));
    body.unshift(facts);
  }
  const panel = openPage(host, page.title, body, buttons, stuck ? close : undefined);
  return panel;
}
