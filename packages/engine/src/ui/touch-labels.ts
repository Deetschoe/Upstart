/**
 * What a hint calls a control when the player has no keys: `touch:use`, `touch:jump`.
 *
 * Whoever draws a hint asks for a key by the name of the device, and draws what it is given with
 * `keyPicture`. For fingers that name is one of these, and the picture is the button itself, which
 * can be pressed right there in the hint. A control that has no button here is named
 * {@link NO_KEY}, and nothing is drawn for it.
 */

import type { PadLabels } from '../input/gamepad.js';
import { isTouchButton, type TouchButton } from '../input/touch.js';
import type { IconName } from './icons.js';

const PREFIX = 'touch:';
export const NO_KEY = PREFIX;

/** What each button shows. Those for `use` and `item` change with what is there to be used. */
export const TOUCH_ICONS: Readonly<Record<TouchButton, IconName>> = Object.freeze({
  use: 'touch',
  item: 'touch',
  jump: 'jump',
  again: 'again',
  hit: 'fist',
  greet: 'talk',
  tease: 'face',
  slowTime: 'slow',
  swapSeat: 'person',
  map: 'map',
  phone: 'phone',
  pause: 'pause',
  bag: 'bag',
  gas: 'pedal',
  brake: 'reverse',
  handbrake: 'brake',
  boost: 'boost',
  horn: 'carHorn',
  skip: 'skip',
  lookBack: 'behind',
  rise: 'up',
  descend: 'land',
  fly: 'fly',
  dash: 'boost',
  build: 'company',
  buildPrevious: 'arrow',
  buildNext: 'arrow',
  buildRotate: 'again',
  buildSmaller: 'minus',
  buildBigger: 'plus',
  buildRemove: 'cross',
  leaveBuilder: 'leave',
});

const label = (name: TouchButton | 'stick' | 'turn'): string => `${PREFIX}${name}`;

/** One table for the life of the page: hints are drawn again when it is another one. */
export const TOUCH_LABELS: PadLabels = Object.freeze({
  south: label('jump'),
  east: label('bag'),
  west: label('item'),
  north: label('use'),
  leftShoulder: label('skip'),
  rightShoulder: NO_KEY,
  leftTrigger: label('brake'),
  rightTrigger: label('hit'),
  options: label('pause'),
  create: label('map'),
  touchpad: label('map'),
  home: NO_KEY,
  leftStick: label('stick'),
  rightStick: label('turn'),
  leftStickPress: NO_KEY,
  rightStickPress: label('lookBack'),
  dpad: NO_KEY,
  dpadUp: label('build'),
  dpadDown: label('buildRotate'),
  dpadLeft: label('buildPrevious'),
  dpadRight: label('buildNext'),
});

export interface TouchKey {
  /** `null` for the two that are not a button: the stick and the drag. */
  readonly button: TouchButton | null;
  readonly icon: IconName | null;
}

/** Whether these are the names of what is on the glass, and not of a controller. */
export const isTouchLabels = (labels: Partial<PadLabels> | null): boolean =>
  labels === TOUCH_LABELS;

/** What to draw for the name of a control, or `null` when it is a key on something real. */
export function touchKey(name: string): TouchKey | null {
  if (!name.startsWith(PREFIX)) return null;
  const rest = name.slice(PREFIX.length);
  if (rest === 'stick') return { button: null, icon: 'stick' };
  if (rest === 'turn') return { button: null, icon: 'swipe' };
  return isTouchButton(rest)
    ? { button: rest, icon: TOUCH_ICONS[rest] }
    : { button: null, icon: null };
}
