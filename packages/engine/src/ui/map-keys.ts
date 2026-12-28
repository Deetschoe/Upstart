/** Keys and a controller on the map. Walking stays on `WASD` and the left stick. */

import { padLabels } from '../input/gamepad.js';
import { MAP_GROUP_IDS, type MapGroup } from './map-filter.js';

const STICK_REST = 0.2;
const TRIGGER_REST = 0.12;
/** Buttons of the standard pad, by what they do here. */
const PAD = Object.freeze({
  way: 0,
  close: 1,
  go: 2,
  filterBack: 4,
  filterNext: 5,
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
  readonly onGroup: (group: MapGroup) => void;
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
  const { root, isOpen, onAction, onGroup, onHand } = options;
  const held = new Set<string>();
  let padWas: readonly boolean[] = [];
  let keyAtMs = -Infinity;

  function onKey(event: KeyboardEvent): void {
    keyAtMs = performance.now();
    if (!isOpen() || event.metaKey || event.ctrlKey || event.altKey) return;
    const { target, code } = event;
    if (target instanceof HTMLElement) {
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
    const group = /^Digit([1-9])$/.exec(code)?.[1];
    const action = Object.hasOwn(KEYS, code) ? KEYS[code] : undefined;
    if (code.startsWith('Arrow')) held.add(code);
    else if (group !== undefined) {
      const id = MAP_GROUP_IDS[Number(group) - 1];
      if (id !== undefined && !event.repeat) onGroup(id);
    } else if (action === undefined) return;
    else if (!event.repeat || REPEATS.has(action)) {
      if (action !== 'close') onHand('keys');
      onAction(action);
    }
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  function onKeyUp(event: KeyboardEvent): void {
    held.delete(event.code);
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
