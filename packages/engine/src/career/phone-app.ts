/**
 * What an app on the phone is: a tile on the home screen, and a screen of its own.
 *
 * Most apps are a page the rules hand over, drawn by `phone-rows.ts`. The ones that need more than
 * rows bring a {@link PhoneAppView}.
 */

import { el } from '../places/panel.js';
import type { MenuSticks } from '../ui/menu-pad.js';
import { icon, type IconName } from '../ui/icons.js';
import type { PhoneOut } from '../runtime/world-layer.js';
import type { PhoneApp } from './contract.js';

export type PhoneScreen =
  PhoneApp | 'startups' | 'camera' | 'photos' | 'friends' | 'settings' | 'market';

export interface PhoneTile {
  readonly label: string;
  readonly icon: IconName;
  /** Under its picture, and what the screen of the app grows out of. */
  readonly colour: string;
}

export const TILES: Readonly<Record<PhoneScreen, PhoneTile>> = Object.freeze({
  messages: { label: 'Messages', icon: 'message', colour: '#24a15a' },
  map: { label: 'Maps', icon: 'map', colour: '#8cc4f0' },
  startups: { label: 'Companies', icon: 'company', colour: '#d9603a' },
  jobs: { label: 'Jobs', icon: 'work', colour: '#2f6fd6' },
  camera: { label: 'Camera', icon: 'camera', colour: '#5c6474' },
  photos: { label: 'Photos', icon: 'picture', colour: '#7fc4f2' },
  bank: { label: 'Bank', icon: 'bank', colour: '#11857d' },
  calendar: { label: 'Calendar', icon: 'calendar', colour: '#f1f2f6' },
  company: { label: 'My company', icon: 'star', colour: '#6a55cf' },
  friends: { label: 'Friends', icon: 'people', colour: '#d24a85' },
  settings: { label: 'Settings', icon: 'gear', colour: '#737b8a' },
  market: { label: 'Stoop', icon: 'car', colour: '#ffc93d' },
});

/** The order they stand in, which is also what their numbers and Q and E go by. */
export const TILE_ORDER = Object.freeze(Object.keys(TILES)) as readonly PhoneScreen[];

export interface PhoneAppView {
  readonly root: HTMLElement;
  /** What has the focus once it is open. */
  first(): HTMLElement | null;
  /** One thing in it, by its id: the conversation a notice was about. */
  goTo?(id: string): void;
  /** Every frame while it is on the screen. */
  update?(deltaS: number): void;
  onKey?(event: KeyboardEvent): boolean;
  /** @returns Whether the left stick was used, and so must not also go through the buttons. */
  onSticks?(sticks: MenuSticks): boolean;
  /** One step back inside the app. False when there is none, and the home screen comes next. */
  onBack?(): boolean;
  /** What it asks of the picture behind the phone. Left out, that is a phone being read. */
  readonly out?: PhoneOut;
  /** Held on its side, and to be seen through. */
  readonly isWide?: boolean;
  /** Which finger does what, for whoever has just picked up something else. */
  relabel?(): void;
  /** It has gone from the screen, and may be back. */
  hide?(): void;
  dispose(): void;
}

/** An app's name, in large, at the top of its screen. */
export function bandOf(app: PhoneScreen, title: string = TILES[app].label): HTMLElement {
  const band = el('div', 'gfc-top gph-band');
  const heading = el('div');
  heading.append(el('h2', '', title));
  band.append(heading);
  return band;
}

/** A button that is a picture, and says what it is to whoever cannot see that. */
export function roundButton(name: IconName, says: string, press: () => void): HTMLButtonElement {
  const button = el('button', 'gpa-round');
  button.type = 'button';
  button.setAttribute('aria-label', says);
  button.title = says;
  button.append(icon(name, 21));
  button.addEventListener('click', press);
  return button;
}

/** Keys belong to the text while there is some being written. */
export function isTyping(): boolean {
  return document.activeElement?.tagName === 'INPUT';
}
