/**
 * What an app on the phone is: a tile on the home screen, and a screen of its own.
 *
 * Most apps are a page the rules hand over, drawn by `phone-rows.ts`. The ones that need more than
 * rows bring a {@link PhoneAppView}.
 */

import type { MenuSticks } from '../ui/menu-pad.js';
import type { IconName } from '../ui/icons.js';
import type { PhoneOut } from '../runtime/world-layer.js';
import type { PhoneApp } from './contract.js';

export type PhoneScreen = PhoneApp | 'startups' | 'camera' | 'photos';

export interface PhoneTile {
  readonly label: string;
  readonly icon: IconName;
  readonly colour: string;
}

export const TILES: Readonly<Record<PhoneScreen, PhoneTile>> = Object.freeze({
  messages: { label: 'Messages', icon: 'message', colour: '#1d6a47' },
  startups: { label: 'Startups', icon: 'company', colour: '#b23a24' },
  jobs: { label: 'Jobs', icon: 'work', colour: '#2b5c8a' },
  map: { label: 'Map', icon: 'map', colour: '#4f6b2a' },
  camera: { label: 'Camera', icon: 'camera', colour: '#17233a' },
  photos: { label: 'Photos', icon: 'picture', colour: '#8a5a00' },
  bank: { label: 'Bank', icon: 'bank', colour: '#0f6668' },
  calendar: { label: 'Calendar', icon: 'calendar', colour: '#7a3b6d' },
  company: { label: 'Company', icon: 'star', colour: '#5b4a9c' },
});

/** The order they stand in, which is also what their numbers and Q and E go by. */
export const TILE_ORDER = Object.freeze(Object.keys(TILES)) as readonly PhoneScreen[];

export interface PhoneAppView {
  readonly root: HTMLElement;
  /** What has the focus once it is open. */
  first(): HTMLElement | null;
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

/** Keys belong to the text while there is some being written. */
export function isTyping(): boolean {
  return document.activeElement?.tagName === 'INPUT';
}
