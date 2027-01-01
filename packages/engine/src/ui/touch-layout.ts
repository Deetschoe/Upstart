/**
 * Which buttons are under the right thumb at this moment, and where.
 *
 * Only what does something is there. The places are counted from the corner the thumb comes from,
 * so upright and on its side are the same hand; `ui/touch-controls.ts` keeps them clear of the
 * notch and the home bar.
 */

import { promptParts } from '../hud/prompt-text.js';
import type { TouchButton, TouchPlace } from '../input/touch.js';
import type { IconName } from './icons.js';
import { touchKey } from './touch-labels.js';

export interface TouchView {
  place: TouchPlace;
  /** `cab` is a ride that has its own card to get out with: there is only a street to look at. */
  seat: 'foot' | 'car' | 'bike' | 'passenger' | 'cab';
  isDead: boolean;
  /** Lying there for long enough to get up again. */
  mayStartAgain: boolean;
  /** Sitting down or looking through something: no legs, no fists. */
  isStill: boolean;
  /** In a boat or on a ride: the stick turns the view, and a boat goes where one looks. */
  isRiding: boolean;
  /** The line the HUD would show, which says what can be done here. */
  prompt: string | null;
  /** The drawing of what is in the hand and can be eaten, drunk or used. */
  item: string | null;
  mayFly: boolean;
  isFocusing: boolean;
  /** Creative mode, or a house in the hand. */
  builds: string | null;
  /** Where the rest of the drive could be left out to. */
  skipTo: string | null;
  hasPhone: boolean;
  /** Somebody wrote, and it has not been read. */
  hasNews: boolean;
  isPhoneOut: boolean;
  maySlow: boolean;
  /** What is on the horn: a bell on a bicycle. */
  isSounding: boolean;
}

export function createTouchView(): TouchView {
  return {
    place: 'menu',
    seat: 'foot',
    isDead: false,
    mayStartAgain: false,
    isStill: false,
    isRiding: false,
    prompt: null,
    item: null,
    mayFly: false,
    isFocusing: false,
    builds: null,
    skipTo: null,
    hasPhone: false,
    hasNews: false,
    isPhoneOut: false,
    maySlow: false,
    isSounding: false,
  };
}

export interface TouchSpot {
  readonly name: TouchButton;
  readonly icon: IconName;
  /** For a screen reader, and on the glass where {@link told} says so. */
  readonly says: string;
  /** For the screen reader alone, where the glass says less. */
  readonly label?: string;
  readonly told?: 'inside' | 'beside';
  /** Up from the corner and in from the side, to the near edges, in CSS pixels. */
  readonly right: number;
  readonly bottom: number;
  readonly size: number;
  /** A red dot: something on it has not been seen. */
  readonly isNew?: boolean;
  /** Degrees the drawing is turned by. */
  readonly turned?: number;
}

/** The arc a right thumb draws: the corner itself, beside it, above it, and what is between. */
const CORNER = { right: 16, bottom: 16, size: 76 };
const BESIDE = { right: 104, bottom: 14, size: 64 };
const ABOVE = { right: 16, bottom: 106, size: 72 };
const BETWEEN = { right: 98, bottom: 90, size: 58 };
const FAR = { right: 180, bottom: 16, size: 50 };
const HIGH = { right: 26, bottom: 187, size: 50 };
const OUTSIDE = { right: 168, bottom: 78, size: 48 };
/** Upright the stick has the room those two would have, so they go up instead. */
const FAR_UPRIGHT = { right: 92, bottom: 158, size: 50 };
const OUTSIDE_UPRIGHT = { right: 28, bottom: 241, size: 46 };

export interface Offer {
  readonly icon: IconName;
  readonly words: string;
  /** The same with the drawing put into words, for whoever cannot see it. */
  readonly says: string;
}

/** A prompt that is one press of the use button becomes that button, with its words beside it. */
export function offerOf(prompt: string | null): Offer | null {
  if (prompt === null) return null;
  let isUse = false;
  let icon: IconName = 'touch';
  const words: string[] = [];
  const says: string[] = [];
  for (const part of promptParts(prompt)) {
    if (part.kind === 'key') {
      if (isUse || words.length > 0 || touchKey(part.name)?.button !== 'use') return null;
      isUse = true;
    } else if (!isUse || part.kind === 'gauge') {
      return null;
    } else if (part.kind === 'icon') {
      icon = part.name;
      says.push(part.says);
    } else {
      words.push(part.text);
      says.push(part.text);
    }
  }
  return isUse ? { icon, words: words.join(' '), says: says.join(' ') } : null;
}

/** What is left for the HUD's own line once the button says it. */
export function lineLeft(prompt: string | null): string | null {
  return offerOf(prompt) === null ? prompt : null;
}

/** @param isUpright A phone held upright has its room above the thumb, one on its side beside it. */
export function thumbSpots(view: TouchView, isUpright: boolean): readonly TouchSpot[] {
  const spots: TouchSpot[] = [];
  const offer = offerOf(view.prompt);
  const far = isUpright ? FAR_UPRIGHT : FAR;
  const outside = isUpright ? OUTSIDE_UPRIGHT : OUTSIDE;

  // The builder's panels have that side of the glass; its way out is at the top.
  if (view.place === 'menu' || view.place === 'builder') return spots;
  if (view.isDead) {
    return view.mayStartAgain
      ? [{ name: 'again', icon: 'again', says: 'Start again', told: 'beside', ...CORNER }]
      : spots;
  }
  if (view.isPhoneOut) {
    // The hand is full. What is on the phone is pressed on the phone.
    return spots;
  }

  // Above where the card of the ride lies, also on a phone held upright.
  if (view.seat === 'cab') {
    return [{ name: 'lookBack', icon: 'behind', says: 'Look behind', ...ABOVE, size: 64 }];
  }
  if (view.seat === 'passenger') {
    spots.push({ name: 'use', icon: 'leave', says: 'Get out', ...CORNER });
    spots.push({ name: 'lookBack', icon: 'behind', says: 'Look behind', ...BESIDE });
    return spots;
  }
  if (view.seat === 'bike') {
    return [
      { name: 'gas', icon: 'bike', says: 'Pedal', ...CORNER },
      { name: 'brake', icon: 'brake', says: 'Brake', ...BESIDE },
      { name: 'use', icon: 'leave', says: 'Hop off', ...ABOVE, size: 60, right: 24 },
      { name: 'horn', icon: view.isSounding ? 'bellRinging' : 'bell', says: 'Bell', ...BETWEEN },
      { name: 'lookBack', icon: 'behind', says: 'Look behind', ...outside },
    ];
  }
  if (view.seat === 'car') {
    spots.push(
      { name: 'gas', icon: 'pedal', says: 'Accelerate', ...CORNER },
      { name: 'brake', icon: 'reverse', says: 'Brake and reverse', ...BESIDE },
      { name: 'boost', icon: 'boost', says: 'Boost', ...ABOVE, size: 62, right: 23 },
      { name: 'handbrake', icon: 'brake', says: 'Handbrake', ...BETWEEN },
      {
        name: 'horn',
        icon: view.isSounding ? 'carHornSounding' : 'carHorn',
        says: 'Horn',
        ...far,
      },
      { name: 'use', icon: 'leave', says: 'Get out', ...HIGH },
      { name: 'lookBack', icon: 'behind', says: 'Look behind', ...outside },
    );
    if (view.skipTo !== null) {
      spots.push({
        name: 'skip',
        icon: 'skip',
        says: view.skipTo,
        told: 'beside',
        ...(isUpright ? { ...far, bottom: 216 } : { ...HIGH, right: 86 }),
      });
    }
    return spots;
  }
  if (view.place === 'flying') {
    return [
      { name: 'descend', icon: 'land', says: 'Come down', ...CORNER },
      { name: 'dash', icon: 'boost', says: 'Go fast', ...BESIDE },
      { name: 'rise', icon: 'up', says: 'Go up', ...ABOVE },
    ];
  }

  if (offer !== null) {
    spots.push({
      name: 'use',
      icon: offer.icon,
      says: offer.words,
      label: offer.says,
      told: 'beside',
      ...ABOVE,
    });
  }
  if (view.isStill || view.isRiding) return spots;
  spots.push({ name: 'jump', icon: 'jump', says: 'Jump', ...CORNER });
  if (view.isFocusing) {
    spots.push(
      { name: 'greet', icon: 'talk', says: 'Hello', told: 'inside', ...BESIDE },
      { name: 'tease', icon: 'face', says: 'Cheeky', told: 'inside', ...BETWEEN },
    );
    return spots;
  }
  spots.push({ name: 'hit', icon: 'fist', says: 'Hit', ...BESIDE });
  if (view.item !== null) {
    spots.push({ name: 'item', icon: 'touch', says: 'Use what you hold', ...BETWEEN });
  }
  if (view.mayFly) spots.push({ name: 'fly', icon: 'fly', says: 'Fly', ...HIGH });
  if (view.builds !== null) {
    const row = { bottom: isUpright ? 241 : 198, size: 44 };
    const from = isUpright ? 16 : 86;
    spots.push(
      {
        name: 'build',
        icon: 'company',
        says: view.builds,
        told: 'inside',
        ...(isUpright ? far : outside),
        size: 56,
      },
      { name: 'buildRemove', icon: 'cross', says: 'Remove', right: from, ...row },
      { name: 'buildBigger', icon: 'plus', says: 'Bigger', right: from + 50, ...row },
      { name: 'buildSmaller', icon: 'minus', says: 'Smaller', right: from + 100, ...row },
      { name: 'buildRotate', icon: 'again', says: 'Turn', right: from + 150, ...row },
      { name: 'buildNext', icon: 'arrow', says: 'Next', turned: 90, right: from + 200, ...row },
      {
        name: 'buildPrevious',
        icon: 'arrow',
        says: 'Previous',
        turned: -90,
        right: from + 250,
        ...row,
      },
    );
  }
  return spots;
}

/** Small, out of the way, and always the same: what one opens. */
export function topSpots(view: TouchView): readonly TouchSpot[] {
  const at = { right: 0, bottom: 0, size: 44 };
  if (view.seat === 'cab') return [];
  const spots: TouchSpot[] = [{ name: 'pause', icon: 'pause', says: 'Pause', ...at }];
  if (view.place === 'builder') {
    return [{ name: 'leaveBuilder', icon: 'leave', says: 'Stop building', ...at }, ...spots];
  }
  spots.push({ name: 'map', icon: 'map', says: 'Map', ...at });
  if (view.hasPhone) {
    spots.push({ name: 'phone', icon: 'phone', says: 'Phone', isNew: view.hasNews, ...at });
  }
  return spots;
}

export interface SheetRow {
  readonly name: TouchButton | 'chat' | 'chatCommand';
  readonly icon: IconName;
  readonly says: string;
}

/** Everything that is wanted now and then, behind the three dots. */
export function sheetRows(view: TouchView): readonly SheetRow[] {
  const isBuilding = view.place === 'builder';
  const isWalking = view.seat === 'foot' && !view.isDead && !view.isStill && !isBuilding;
  const rows: SheetRow[] = [];
  const slow: SheetRow = { name: 'slowTime', icon: 'slow', says: 'Slow time' };
  if (view.seat === 'cab') return view.maySlow ? [slow] : rows;
  if (!view.isDead && !isBuilding) rows.push({ name: 'bag', icon: 'bag', says: 'Bag' });
  rows.push(
    { name: 'chat', icon: 'message', says: 'Chat' },
    { name: 'chatCommand', icon: 'compose', says: 'Command' },
  );
  if (isWalking && !view.isRiding && view.place === 'onFoot') {
    rows.push(
      { name: 'greet', icon: 'talk', says: 'Hello' },
      { name: 'tease', icon: 'face', says: 'Cheeky' },
    );
  }
  if (isWalking) rows.push({ name: 'lookBack', icon: 'behind', says: 'Look behind' });
  if (view.maySlow) rows.push(slow);
  return rows;
}
