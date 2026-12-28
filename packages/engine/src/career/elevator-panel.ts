/** The buttons in the elevator: who is on which floor, and what is missing to be let out there. */

import type { CompanyBuilding, CompanyRecord } from '@upstart/shared';

import { el, openPanel, type PlacePanel } from '../places/panel.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { icon } from '../ui/icons.js';
import { INK, PAPER } from '../ui/paper.js';
import type { CareerDoor } from './contract.js';
import { REAL_COMPANY_NOTE } from './office-signs.js';
import { addCareerStyle } from './screens-style.js';

/** One button. `company` is `null` for the lobby. */
export interface ElevatorStop {
  readonly company: CompanyRecord | null;
  readonly floor: number;
  readonly name: string;
  readonly line: string;
  /** On the right: the floor, or why not. */
  readonly state: string;
  /** What is said when it is pressed and nothing happens. `null` when it goes there. */
  readonly refused: string | null;
}

export function elevatorStops(
  companies: readonly CompanyRecord[],
  here: CompanyRecord | null,
  doorOf: (companyId: string) => CareerDoor,
): readonly ElevatorStop[] {
  const mixed = companies.some(({ kind }) => kind === 'real');
  const lobby: ElevatorStop = {
    company: null,
    floor: 1,
    name: 'Lobby',
    line: 'Reception and the street.',
    state: here === null ? 'You are here' : 'Floor 1',
    refused: here === null ? 'You are in the lobby.' : null,
  };
  const stops = [...companies]
    .filter(({ withdrawn }) => !withdrawn)
    .sort((a, b) => a.floor - b.floor || a.name.localeCompare(b.name))
    .map((company): ElevatorStop => {
      const door = doorOf(company.id);
      const missing = door.missing.length === 0 ? 'Not open to you yet.' : door.missing.join(' ');
      const isHere = company.id === here?.id;
      return {
        company,
        floor: company.floor,
        name: mixed && company.kind === 'invented' ? `${company.name} (invented)` : company.name,
        line: door.open || isHere ? company.line : missing,
        state: isHere ? 'You are here' : door.open ? `Floor ${String(company.floor)}` : 'Locked',
        refused: isHere ? 'You are on this floor.' : door.open ? null : missing,
      };
    });
  return [lobby, ...stops];
}

export function createElevatorPanel(options: {
  readonly host: WorldHost;
  readonly building: CompanyBuilding;
  readonly stops: readonly ElevatorStop[];
  readonly onGo: (company: CompanyRecord | null) => void;
  readonly onClose: () => void;
}): PlacePanel {
  const { host, building, stops, onGo, onClose } = options;
  const { mixer, haptics } = host;

  addCareerStyle();
  const box = el('div', 'gfp-box gfc-paper');
  const head = el('div', 'gfp-head');
  const title = el('div');
  const real = stops.some(({ company }) => company?.kind === 'real');
  title.append(
    el('h2', '', building.name),
    real ? el('p', 'gfp-muted', REAL_COMPANY_NOTE) : el('p', 'gfc-sr', 'Which floor?'),
  );
  head.append(title);
  const list = el('div', 'gfp-list');
  list.dataset['menuScroll'] = '';
  const foot = el('div', 'gfp-foot');
  const status = el('div', 'gfp-status');
  status.setAttribute('role', 'status');
  foot.append(status);
  box.append(head, list, foot);

  /** The first floor that opens, and if none does the first with a reason worth reading. */
  let first: HTMLButtonElement | null = null;
  let elsewhere: HTMLButtonElement | null = null;
  for (const stop of stops) {
    const button = el('button', 'gfp-ware');
    button.type = 'button';
    const number = el('i', '', String(stop.floor));
    number.setAttribute('aria-hidden', 'true');
    Object.assign(number.style, {
      display: 'grid',
      placeItems: 'center',
      font: '700 17px/1 system-ui, sans-serif',
      color: PAPER,
      backgroundColor: INK,
      borderBottom: `4px solid ${stop.company?.colour ?? '#d9b25c'}`,
    });
    const words = el('div');
    const { refused } = stop;
    // The number is the floor, a pin is where the player is and a padlock is shut. What the place
    // does, or what it wants, is spoken, and comes up below when a shut one is pressed.
    words.append(el('b', '', stop.name), el('span', 'gfc-sr', `${stop.line} ${stop.state}`));
    button.append(number, words);
    if (refused !== null) button.append(icon(stop.state === 'Locked' ? 'lock' : 'pin', 20));
    // Not `aria-disabled`, which the menu keys step over: a reason nobody can get to is not one.
    // That it is locked is in the words on the button.
    if (refused !== null) words.style.opacity = '0.7';
    else if (stop.company !== null) first ??= button;
    if (stop.state === 'Locked') elsewhere ??= button;
    button.addEventListener('click', () => {
      if (refused === null) {
        onGo(stop.company);
        return;
      }
      status.textContent = refused;
      status.dataset['tone'] = 'bad';
      mixer.cue('refused');
      haptics.play('menuMove');
    });
    list.append(button);
  }

  const frame = openPanel(host, `Elevator, ${building.name}`, 'gfc gfp-shop', { onBack: onClose });
  frame.root.append(box);
  frame.root.addEventListener('click', (event) => {
    if (event.target === frame.root) onClose();
  });
  frame.pad.focus();
  (first ?? elsewhere)?.focus();
  return {
    update(): void {
      // Nothing in it moves.
    },
    dispose(): void {
      frame.dispose();
    },
  };
}
