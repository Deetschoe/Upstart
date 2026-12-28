/**
 * Keys and a controller on the map. Walking stays on `WASD` and the left stick.
 *
 * With the search open the pad goes up and down its list, and the keyboard is the field's alone.
 */

import { padLabels } from '../input/gamepad.js';

const STICK_REST = 0.2;
const TRIGGER_REST = 0.12;
/** Buttons of the standard pad, by what they do here. */
const PAD = Object.freeze({
  way: 0,
  close: 1,
  go: 2,
  search: 3,
  filterBack: 4,
  filterNext: 5,
  star: 11,
  next: 12,
  me: 13,
  farther: 14,
  closer: 15,
});
const PAD_ACTIONS = Object.keys(PAD) as readonly (keyof typeof PAD)[];
const LEFT_TRIGGER = 6;
const RIGHT_TRIGGER = 7;
/** A key pressed this recently is the one that opened the map. */
const KEY_OPENED_MS = 250;

export type MapAction = keyof typeof PAD;

const KEYS: Readonly<Record<string, MapAction>> = Object.freeze({
  Equal: 'closer',
  NumpadAdd: 'closer',
  Minus: 'farther',
  NumpadSubtract: 'farther',
  Home: 'me',
  KeyN: 'next',
  Enter: 'way',
  NumpadEnter: 'way',
  KeyG: 'go',
  KeyF: 'search',
  Slash: 'search',
  Escape: 'close',
});
/** Held, these repeat like the wheel does; the rest are one press each. */
const REPEATS: ReadonlySet<MapAction> = new Set<MapAction>(['closer', 'farther', 'next']);

/** What is in the player's hands, as far as the map can tell. */
export type MapInput = 'mouse' | 'keys' | 'pad';

export interface MapSteer {
  /** Right and down, up to one each. */
  readonly x: number;
  readonly z: number;
  /** Closer above nought, farther below. */
  readonly zoom: number;
}

export interface MapKeysOptions {
  readonly root: HTMLElement;
  readonly isOpen: () => boolean;
  readonly onAction: (action: MapAction) => void;
  /** A field on the map has the keys: true where it did something with this one. */
  readonly onTyping: (event: KeyboardEvent) => boolean;
  /** The filter with this number was asked for, counted from the left and from one. */
  readonly onNumber: (nth: number) => void;
  /** The keys or the pad were used to do something here. */
  readonly onHand: (hand: Exclude<MapInput, 'mouse'>) => void;
}

export interface MapKeys {
  /** What a controller's buttons are called here. */
  readonly labels: ReturnType<typeof padLabels>;
  /** @param isDriving The triggers are the pedals, map or no map. */
  steer(isDriving: boolean): MapSteer;
  /** What was in hand when the map was asked for: `pad` or, more often, nothing to say. */
  reset(): MapInput;
  dispose(): void;
}

const standardPad = (): Gamepad | null =>
  navigator.getGamepads().find((pad) => pad?.mapping === 'standard') ?? null;

export function createMapKeys(options: MapKeysOptions): MapKeys {
  const { root, isOpen, onAction, onNumber, onHand, onTyping } = options;
  const held = new Set<string>();
  let padWas: readonly boolean[] = [];
  let keyAtMs = -Infinity;
  /** The key that opened the search, until it is let go: held, it would go on into the field. */
  let opener = '';

  function onKey(event: KeyboardEvent): void {
    keyAtMs = performance.now();
    if (event.code !== opener) opener = '';
    else if (event.repeat) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (!isOpen() || event.metaKey || event.ctrlKey || event.altKey) return;
    const { target, code } = event;
    if (target instanceof HTMLElement) {
      // Seen here first and shown to nobody else, or a street with a W in it would be a walk.
      if (target instanceof HTMLInputElement && root.contains(target)) {
        event.stopImmediatePropagation();
        if (onTyping(event)) event.preventDefault();
        return;
      }
      // Somebody typing in the chat, or a menu that is up over this, has the keys.
      const other = target.closest('input,textarea,[role=dialog]');
      if (other !== null && other !== root) return;
      // A button of the map that was reached with Tab is pressed the way any button is.
      if (target.closest('button') !== null && (code === 'Enter' || code === 'Space')) {
        event.stopImmediatePropagation();
        return;
      }
    }
    if (code === 'Tab') {
      event.stopImmediatePropagation();
      return;
    }
    const nth = /^Digit([1-9])$/.exec(code)?.[1];
    const action = Object.hasOwn(KEYS, code) ? KEYS[code] : undefined;
    if (code.startsWith('Arrow')) held.add(code);
    else if (nth !== undefined) {
      if (!event.repeat) onNumber(Number(nth));
    } else if (action === undefined) return;
    else if (!event.repeat || REPEATS.has(action)) {
      if (action !== 'close') onHand('keys');
      if (action === 'search') opener = code;
      onAction(action);
    }
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  function onKeyUp(event: KeyboardEvent): void {
    held.delete(event.code);
    if (event.code === opener) opener = '';
  }
  const letGo = (): void => {
    held.clear();
  };
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKeyUp, true);
  window.addEventListener('blur', letGo);

  return {
    get labels() {
      return padLabels(standardPad()?.id ?? '');
    },

    steer(isDriving): MapSteer {
      let x = Number(held.has('ArrowRight')) - Number(held.has('ArrowLeft'));
      let z = Number(held.has('ArrowDown')) - Number(held.has('ArrowUp'));
      let zoom = 0;
      if (x !== 0 || z !== 0) onHand('keys');
      const pad = standardPad();
      if (pad === null) return { x, z, zoom };
      const stickX = pad.axes[2] ?? 0;
      const stickZ = pad.axes[3] ?? 0;
      if (Math.hypot(stickX, stickZ) > STICK_REST) {
        x += stickX;
        z += stickZ;
        onHand('pad');
      }
      if (!isDriving) {
        const pull =
          (pad.buttons[RIGHT_TRIGGER]?.value ?? 0) - (pad.buttons[LEFT_TRIGGER]?.value ?? 0);
        if (Math.abs(pull) > TRIGGER_REST) {
          zoom = pull;
          onHand('pad');
        }
      }
      const now = PAD_ACTIONS.map((action) => pad.buttons[PAD[action]]?.pressed === true);
      const hits = PAD_ACTIONS.filter((_, n) => now[n] === true && padWas[n] !== true);
      padWas = now;
      for (const action of hits) {
        if (action !== 'close') onHand('pad');
        onAction(action);
      }
      return { x, z, zoom };
    },

    reset(): MapInput {
      held.clear();
      // Whatever was pressed to get here is not also a press in here.
      padWas = PAD_ACTIONS.map(() => true);
      // Opened with a key, it is no pad's map, even with a controller lying on the desk.
      return performance.now() - keyAtMs > KEY_OPENED_MS && standardPad() !== null
        ? 'pad'
        : 'mouse';
    },

    dispose(): void {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', letGo);
    },
  };
}
