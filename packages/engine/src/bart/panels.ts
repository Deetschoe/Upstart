/** The ticket machine, and the list of stops for whoever does not want to sit through them. */

import { el, keyHint, openPanel, type PlacePanel } from '../places/panel.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { icon } from '../ui/icons.js';
import type { Card } from './card.js';
import { fareOf, LEAST_FARE } from './line.js';
import { STATIONS } from './stations.js';

export type { PlacePanel };

const SUMS: readonly number[] = Object.freeze([5, 10, 20]);

interface Box {
  readonly list: HTMLElement;
  say(text: string, tone?: 'good' | 'bad'): void;
  row(name: string, line: string, price: string, picture: Element | null, onPick: () => void): HTMLButtonElement; // prettier-ignore
  open(): PlacePanel;
}

function box(host: WorldHost, title: string, label: string, onClose: () => void): Box {
  const it = el('div', 'gfp-box');
  const head = el('div', 'gfp-head');
  const words = el('div');
  words.append(el('h2', '', title));
  head.append(words);
  const list = el('div', 'gfp-list');
  list.dataset['menuScroll'] = '';
  const foot = el('div', 'gfp-foot');
  const status = el('div', 'gfp-status');
  status.setAttribute('role', 'status');
  const keys = el('div', 'gfp-keys');
  foot.append(status, keys);
  it.append(head, list, foot);
  return {
    list,
    say(text, tone): void {
      status.textContent = text;
      if (tone === undefined) delete status.dataset['tone'];
      else status.dataset['tone'] = tone;
    },
    row(name, line, price, picture, onPick): HTMLButtonElement {
      const button = el('button', 'gfp-ware');
      button.type = 'button';
      const art = el('i');
      art.style.display = 'grid';
      art.style.placeItems = 'center';
      if (picture !== null) art.append(picture);
      const text = el('div');
      text.append(el('b', '', name));
      if (line !== '') text.append(el('span', '', line));
      button.append(art, text, el('em', '', price));
      button.addEventListener('click', onPick);
      list.append(button);
      return button;
    },
    open(): PlacePanel {
      const frame = openPanel(host, label, 'gfp-shop', {
        onBack: onClose,
        onDeviceChange: (pad) => {
          const onPad = pad.device === 'pad';
          keys.replaceChildren(
            keyHint(onPad ? pad.labels.south : 'Enter', 'This one'),
            keyHint(onPad ? pad.labels.east : 'Esc', 'Done'),
          );
        },
      });
      frame.root.append(it);
      frame.root.addEventListener('click', (event) => {
        if (event.target === frame.root) onClose();
      });
      frame.pad.focus();
      list.querySelector('button')?.focus();
      return {
        update(): void {},
        dispose: () => {
          frame.dispose();
        },
      };
    },
  };
}

export function openMachine(host: WorldHost, card: Card, onClose: () => void): PlacePanel {
  const { mixer, haptics, wallet } = host;
  const panel = box(host, 'Tickets', 'Ticket machine', onClose);
  const show = (): void => {
    if (card.isThere) panel.say(`On your card: $${String(card.dollars)}`);
    else panel.say(`A ride in the city is $${String(LEAST_FARE)} or $${String(fareOf(0, 7))}.`);
  };
  for (const sum of SUMS) {
    const line =
      sum === 5 ? 'There and back, in the city.' : sum === 10 ? 'For a week of good intentions.' : 'To the airport, and change your mind.'; // prettier-ignore
    panel.row(`$${String(sum)} on the card`, line, `$${String(sum)}`, icon('train', 26), () => {
      if (!wallet.spend(sum)) {
        mixer.cue('refused');
        haptics.play('menuMove');
        panel.say('The machine gives your card back. Slowly.', 'bad');
        return;
      }
      if (!mixer.cue('coinsIn')) mixer.play('placeItem', { rate: 1.3 });
      card.topUp(sum);
      panel.say(`On your card: $${String(card.dollars)}. No change, no refunds.`, 'good');
    });
  }
  show();
  return panel.open();
}

/** @param stops In the order the train gets to them. */
export function openStops(
  host: WorldHost,
  stops: readonly number[],
  onPick: (station: number) => void,
  onClose: () => void,
): PlacePanel {
  // prettier-ignore
  const panel = box(host, 'Sleep until', 'Stops', onClose);
  stops.forEach((station, n) => {
    const at = STATIONS[station];
    if (at === undefined) return;
    const dot = el('span');
    dot.style.cssText = `width:14px;height:14px;border-radius:50%;background:#fff;box-shadow:0 0 0 4px ${n === 0 ? '#0a7bbf' : '#7fb6d8'}`; // prettier-ignore
    panel.row(at.name, n === 0 ? 'The next one.' : '', '', dot, () => {
      onPick(station);
    });
  });
  panel.say('Somebody will wake you. Probably.');
  return panel.open();
}
