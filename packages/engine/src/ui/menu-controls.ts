/**
 * What every button does, as data, for the Controls page and for anything else that explains
 * the game. `docs/GAMEPLAY.md` has the same table; `input/gamepad.ts` and `input/keyboard.ts`
 * are what actually happens.
 *
 * Buttons are written `{south}` and printed as whatever the pad in the player's hands calls
 * them. Keys are written `{W}` and printed as they stand.
 */

import type { PadLabels } from '../input/gamepad.js';
import type { IconName } from './icons.js';

export interface ControlRow {
  readonly action: string;
  /** Empty where the controller has no button for it. */
  readonly pad: string;
  readonly keys: string;
}

export interface ControlSection {
  readonly id: string;
  readonly label: string;
  readonly rows: readonly ControlRow[];
}

const row = (action: string, pad: string, keys: string): ControlRow =>
  Object.freeze({ action, pad, keys });

export const CONTROL_SECTIONS: readonly ControlSection[] = Object.freeze([
  {
    id: 'foot',
    label: 'On foot',
    rows: [
      row('Move', '{leftStick}', '{W} {A} {S} {D}'),
      row('Look around', '{rightStick}', 'Mouse'),
      row('Look behind you', 'Hold {rightStickClick}', 'Hold {Z}'),
      row('Focus: slow time down, in the stories', '{leftStickClick} and {rightStickClick}', '{F}'),
      row('Next message, in the neighborhood story', '{rightStickClick}', '{Enter}'),
      row('Jump', '{south}', '{Space}'),
      row('Punch, hold for a combo', '{rightTrigger}', '{Q}'),
      row('Sprint', '{leftStickClick}', '{Shift}'),
      row('Focus on somebody', '{leftTrigger}, hold', 'Right mouse, hold'),
      row('Say hello, while focused', '{south}', '{G}'),
      row('Be cheeky, while focused', '{west}', '{H}'),
      row('Talk, enter a shop, ride a Waymore, get in a car', '{north}', '{E}'),
      row('Eat or drink what you hold, or open your laptop in a café', '{west}', '{E}'),
      row('Inventory', '{east}', '{Tab}'),
      row('Change what you hold', '{leftShoulder} {rightShoulder}', '{1} to {7}'),
      row('Map', '{share} or {touchpad}', '{M}'),
      row('Phone, in Story Mode and Online Mode', 'Hold {share}', '{P} or {8}'),
      row(
        'With the phone camera: take the photo, zoom',
        '{rightTrigger}, {leftTrigger}',
        '{Space}, wheel',
      ),
      row('On the map: next café, then mark the way', '{dpadUp}, {south}', '{N}, {Enter}'),
      row('Pause', '{options}', '{Esc}'),
      row('Chat', '', '{T}'),
    ],
  },
  {
    id: 'driving',
    label: 'Driving',
    rows: [
      row('Steer', '{leftStick}', '{A} {D}'),
      row('Accelerate', '{rightTrigger}', '{W}'),
      row('Brake and reverse', '{leftTrigger}', '{S}'),
      row('Boost', '{east}', '{Space}'),
      row('Burnout, or drift while moving', '{leftTrigger} and {rightTrigger}', '{W} and {S}'),
      row('Handbrake, to drift around corners', '{south} or {rightShoulder}', '{Shift}'),
      row('Horn, or the bell on a bicycle', '{leftStickClick}', '{H}'),
      row('Look around', '{rightStick}', 'Mouse'),
      row('Look behind you', 'Hold {rightStickClick}', 'Hold {Z}'),
      row('Focus: slow time down, in the stories', '{leftStickClick} and {rightStickClick}', '{F}'),
      row('Skip the rest of the freeway, when offered', 'Hold {leftShoulder}', 'Hold {G}'),
      row('Inventory', '{dpadDown}', '{Tab}'),
      row('Get out', '{north}', '{E}'),
      row('Change seats, with friends', '{dpadRight}', '{V}'),
    ],
  },
  {
    id: 'flying',
    label: 'Flying',
    rows: [
      row('Take off or land', '{south} twice', '{Space} twice'),
      row('Fly', '{leftStick}', '{W} {A} {S} {D}'),
      row('Rise', '{south} or {rightTrigger}', '{Space}'),
      row('Descend', '{leftTrigger} or {east}', '{Shift} or {C}'),
      row('Look behind you', 'Hold {rightStickClick}', 'Hold {Z}'),
      row('Focus: slow time down, in the stories', '{leftStickClick} and {rightStickClick}', '{F}'),
      row('Go much faster', '{leftStick} forward twice, hold', '{W} twice, hold'),
      row('Inventory', '{north}', '{Tab}'),
    ],
  },
  {
    id: 'building',
    label: 'Building',
    rows: [
      row('Choose a building', '{dpadSides}', '{[} {]}'),
      row('Place it', '{dpadUp}', '{B}'),
      row('Turn it', '{dpadDown}', '{R}'),
      row('Remove it', '{rightStickClick}', '{X}'),
      row('Make it smaller or bigger', '', '{-} {=}'),
    ],
  },
  {
    id: 'menus',
    label: 'Menus',
    rows: [
      row('Move', '{dpad} or {leftStick}', '{Arrows} or {Tab}'),
      row('Choose', '{south}', '{Enter}'),
      row('Back', '{east}', '{Esc}'),
      row('Change section', '{leftShoulder} {rightShoulder}', '{Page Up} {Page Down}'),
    ],
  },
]);

export interface TouchSection {
  readonly id: string;
  readonly label: string;
  /** The button as it is on the glass, and what it does. */
  readonly glass: readonly { readonly icons: readonly IconName[]; readonly says: string }[];
}

const press = (icons: readonly IconName[], says: string) => Object.freeze({ icons, says });

/** The same page for fingers. Which buttons there are is up to `touch-layout.ts`. */
export const TOUCH_SECTIONS: readonly TouchSection[] = Object.freeze([
  {
    id: 'foot',
    label: 'On foot',
    glass: [
      press(['stick'], 'Walk. To the edge to run'),
      press(['swipe'], 'Look around'),
      press(['touch'], 'Talk, enter, get in: the big button that comes up'),
      press(['jump'], 'Jump'),
      press(['fist'], 'Punch. Hold for a combo'),
      press(['map', 'phone'], 'Map and phone'),
      press(['dots'], 'Bag, chat, saying hello and the rest'),
    ],
  },
  {
    id: 'driving',
    label: 'Driving',
    glass: [
      press(['stick'], 'Steer'),
      press(['pedal', 'reverse'], 'Accelerate, and brake or reverse'),
      press(['brake'], 'Handbrake, to drift around corners'),
      press(['boost'], 'Boost'),
      press(['carHorn'], 'Horn'),
      press(['behind'], 'Look behind'),
      press(['leave'], 'Get out'),
    ],
  },
  {
    id: 'flying',
    label: 'Flying',
    glass: [
      press(['fly'], 'Take off'),
      press(['stick'], 'Fly'),
      press(['up', 'land'], 'Go up, come down'),
      press(['boost'], 'Go fast'),
    ],
  },
]);

/** The names `PadLabels` does not carry. The touchpad is the only button one of them lacks. */
export function padButtonNames(labels: PadLabels): Readonly<Record<string, string>> {
  const playStation = labels.south === '✕';
  return {
    ...labels,
    leftStick: 'Left stick',
    rightStick: 'Right stick',
    leftStickClick: playStation ? 'L3' : 'LS',
    rightStickClick: playStation ? 'R3' : 'RS',
    options: playStation ? 'Options' : 'Menu',
    share: playStation ? 'Create' : 'View',
    touchpad: playStation ? 'Touchpad' : '',
    dpad: 'D-pad',
    dpadUp: 'D-pad up',
    dpadDown: 'D-pad down',
    dpadRight: 'D-pad right',
    dpadSides: 'D-pad left, right',
  };
}

export interface BindingPart {
  readonly text: string;
  readonly key: boolean;
}

/** Splits a binding into keys to draw as keys and the words between them. */
export function bindingParts(
  binding: string,
  names: Readonly<Record<string, string>> = {},
): readonly BindingPart[] {
  const parts: BindingPart[] = [];
  for (const piece of binding.split(/(\{[^}]+\}|\{\}\})/)) {
    const token = /^\{(.+)\}$/.exec(piece)?.[1];
    if (token === undefined) {
      if (piece.trim() !== '') {
        parts.push({ text: piece.trim(), key: false });
      }
      continue;
    }
    const text = names[token] ?? token;
    if (text === '') {
      // This pad has no such button, so neither does the "or" that led to it.
      if (parts.at(-1)?.key === false) {
        parts.pop();
      }
      continue;
    }
    parts.push({ text, key: true });
  }
  return parts;
}
