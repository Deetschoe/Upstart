/**
 * The keyboard's two stateful rules: the sprint latch, and the `/` that opens chat.
 *
 * Everything else here is a `Set` lookup, and a test of it would be a test of `Set`. These two
 * hold state across frames, which is where input bugs actually live — a latch that survives an
 * alt-tab is the "character walks off on its own" bug wearing a different hat.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { QUICK_SLOTS } from '../gameplay/inventory.js';
import { SLOT_CODES, createKeyboard, inALine, onAChair, type Keyboard } from './keyboard.js';

/** Records what was registered, so a test fires the handler the keyboard actually installed. */
function recorder(): {
  handlers: Map<string, (event: unknown) => void>;
  target: HTMLElement;
} {
  const handlers = new Map<string, (event: unknown) => void>();
  return {
    handlers,
    target: {
      addEventListener: (type: string, handler: (event: unknown) => void): void => {
        handlers.set(type, handler);
      },
      removeEventListener: (type: string): void => {
        handlers.delete(type);
      },
      dispatchEvent: (): boolean => true,
    } as unknown as HTMLElement,
  };
}

describe('createKeyboard', () => {
  let keys: ReturnType<typeof recorder>;
  let win: ReturnType<typeof recorder>;
  let keyboard: Keyboard;
  let preventDefault: ReturnType<typeof vi.fn>;

  function down(code: string, repeat = false, target: { tagName: string } | null = null): void {
    preventDefault = vi.fn();
    keys.handlers.get('keydown')?.({ code, repeat, target, preventDefault });
  }

  function up(code: string): void {
    keys.handlers.get('keyup')?.({ code });
  }

  beforeEach(() => {
    keys = recorder();
    win = recorder();
    // vitest runs `environment: 'node'`. The keyboard listens for `blur` on `window` whatever
    // target it was given, so that one has to exist even when the target is not it.
    vi.stubGlobal('window', win.target);
    keyboard = createKeyboard(keys.target);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('has a digit for every quick slot, and the next one for the phone', () => {
    expect(SLOT_CODES).toHaveLength(QUICK_SLOTS);
    for (const [index, code] of SLOT_CODES.entries()) {
      down(code);
      const { slot, edges } = keyboard.sample();
      expect(slot).toBe(index);
      expect(edges.phone).toBe(false);
    }
    for (const code of [`Digit${String(QUICK_SLOTS + 1)}`, 'KeyP']) {
      down(code);
      const { slot, edges } = keyboard.sample();
      expect(slot).toBeNull();
      expect(edges.phone).toBe(true);
    }
  });

  it('focuses while the right button is down over the picture, and not over a panel', () => {
    class Canvas {}
    vi.stubGlobal('HTMLCanvasElement', Canvas);
    const press = (button: number, target: unknown): void => {
      keys.handlers.get('mousedown')?.({ button, target });
    };
    press(2, {});
    press(0, new Canvas());
    expect(keyboard.sample().focusHeld).toBe(false);
    press(2, new Canvas());
    expect(keyboard.sample().focusHeld).toBe(true);
    keys.handlers.get('mouseup')?.({ button: 2 });
    expect(keyboard.sample().focusHeld).toBe(false);
  });

  it("keeps the browser's own menu off the picture, which would swallow the release", () => {
    class Canvas {}
    vi.stubGlobal('HTMLCanvasElement', Canvas);
    const preventDefault = vi.fn();
    keys.handlers.get('contextmenu')?.({ target: {}, preventDefault });
    expect(preventDefault).not.toHaveBeenCalled();
    keys.handlers.get('contextmenu')?.({ target: new Canvas(), preventDefault });
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });

  it('says hello on G and something else on H, once a press', () => {
    down('KeyG');
    expect(keyboard.sample().edges).toMatchObject({ greet: true, tease: false });
    expect(keyboard.sample().edges.greet).toBe(false);
    down('KeyH');
    expect(keyboard.sample().edges).toMatchObject({ greet: false, tease: true });
  });

  it('slows time on F, once a press, and never while somebody is typing', () => {
    down('KeyF');
    expect(keyboard.sample().edges.slowTime).toBe(true);
    expect(keyboard.sample().edges.slowTime).toBe(false);
    keyboard.setCaptured(true);
    down('KeyF');
    expect(keyboard.sample().edges.slowTime).toBe(false);
  });

  it('changes seats on V, once a press', () => {
    down('KeyV');
    expect(keyboard.sample().edges.swapSeat).toBe(true);
    expect(keyboard.sample().edges.swapSeat).toBe(false);
  });

  describe('sprint', () => {
    it('follows the key while held, by default', () => {
      down('ShiftLeft');
      expect(keyboard.sample().sprint).toBe(true);
      expect(keyboard.sample().sprint).toBe(true);

      up('ShiftLeft');
      expect(keyboard.sample().sprint).toBe(false);
    });

    it('latches on a press and stays on after the release, when toggled', () => {
      keyboard.setSprintToggle(true);
      down('ShiftLeft');
      up('ShiftLeft');

      expect(keyboard.sample().sprint).toBe(true);
      // The point of the setting: the hand comes off the key and the character keeps running.
      expect(keyboard.sample().sprint).toBe(true);

      down('ShiftLeft');
      expect(keyboard.sample().sprint).toBe(false);
    });

    it('reports the raw key either way, for the handbrake', () => {
      keyboard.setSprintToggle(true);
      down('ShiftLeft');
      up('ShiftLeft');

      const intent = keyboard.sample();
      // Latched sprint must not become a latched *handbrake*: driving reads `sprintHeld`
      // precisely so the car keeps sliding only while the key is down.
      expect(intent.sprint).toBe(true);
      expect(intent.sprintHeld).toBe(false);
    });

    it('drops the latch on a blur, a capture and a mode change', () => {
      keyboard.setSprintToggle(true);

      down('ShiftLeft');
      keyboard.sample();
      win.handlers.get('blur')?.({});
      expect(keyboard.sample().sprint).toBe(false);

      down('ShiftLeft');
      keyboard.sample();
      keyboard.setCaptured(true);
      keyboard.setCaptured(false);
      expect(keyboard.sample().sprint).toBe(false);

      down('ShiftLeft');
      keyboard.sample();
      keyboard.setSprintToggle(true);
      expect(keyboard.sample().sprint).toBe(false);
    });

    it('does not flip twice on one held key', () => {
      keyboard.setSprintToggle(true);
      down('ShiftLeft');
      // Key repeat is not a press. Without the `event.repeat` guard, holding Shift would
      // strobe the latch at the OS repeat rate.
      down('ShiftLeft', true);
      down('ShiftLeft', true);

      expect(keyboard.sample().sprint).toBe(true);
    });
  });

  describe('the chat keys', () => {
    it('raises a separate edge for `/`, and swallows the browser default', () => {
      down('Slash');
      const intent = keyboard.sample();

      expect(intent.edges.chatCommand).toBe(true);
      expect(intent.edges.chat).toBe(false);
      // Firefox opens quick-find on `/`, which eats every keystroke after it.
      expect(preventDefault).toHaveBeenCalled();
    });

    it('fires for one frame only', () => {
      down('Slash');
      keyboard.sample();

      expect(keyboard.sample().edges.chatCommand).toBe(false);
    });

    it('is silent while chat has the keys, so a typed slash stays a character', () => {
      keyboard.setCaptured(true);
      down('Slash');

      expect(keyboard.sample().edges.chatCommand).toBe(false);
    });

    it('still lets `T` through while captured, which is how the field is closed', () => {
      keyboard.setCaptured(true);
      down('KeyT');

      expect(keyboard.sample().edges.chat).toBe(true);
    });
  });

  describe('inventory', () => {
    it('is Tab, and the browser does not get it while somebody is playing', () => {
      down('Tab', false, { tagName: 'BODY' });
      expect(preventDefault).toHaveBeenCalled();
      expect(keyboard.sample().edges.inventory).toBe(true);
      down('KeyE');
      expect(keyboard.sample().edges.inventory).toBe(false);
    });

    it('leaves Tab to the browser on a button, and to whoever is typing', () => {
      down('Tab', false, { tagName: 'BUTTON' });
      expect(preventDefault).not.toHaveBeenCalled();
      keyboard.sample();
      keyboard.setCaptured(true);
      down('Tab');
      expect(preventDefault).not.toHaveBeenCalled();
      expect(keyboard.sample().edges.inventory).toBe(false);
    });
  });

  describe('vehicle', () => {
    it('rises together with consume, because `E` is one key with two meanings', () => {
      // The runtime decides which: a car within reach wins, otherwise the held item is used.
      // If these ever came apart, one of the two verbs would silently stop being reachable.
      down('KeyE');
      const intent = keyboard.sample();

      expect(intent.edges.vehicle).toBe(true);
      expect(intent.edges.consume).toBe(true);
    });

    it('does not rise for `Space`, which is the accelerator now', () => {
      // The regression this exists for: `Space` used to board the car, so a player who jumped
      // next to one got in instead. Jump still has to work — it is the same key.
      down('Space');
      const intent = keyboard.sample();

      expect(intent.edges.vehicle).toBe(false);
      expect(intent.edges.jump).toBe(true);
    });

    it('fires for one frame only, so holding `E` does not board and leave repeatedly', () => {
      down('KeyE');
      keyboard.sample();

      expect(keyboard.sample().edges.vehicle).toBe(false);

      up('KeyE');
      down('KeyE');
      expect(keyboard.sample().edges.vehicle).toBe(true);
    });
  });

  describe('both pedals', () => {
    it('is brake and throttle together, on either throttle key', () => {
      down('KeyS');
      expect(keyboard.sample().bothPedals).toBe(0);
      down('KeyW');
      expect(keyboard.sample().bothPedals).toBe(1);
      up('KeyW');
      down('Space');
      expect(keyboard.sample().bothPedals).toBe(1);
      up('KeyS');
      expect(keyboard.sample().bothPedals).toBe(0);
    });
  });

  describe('looking behind', () => {
    it('lasts as long as `Z` is down and leaves the driving keys alone', () => {
      down('KeyW');
      down('KeyZ');
      expect(keyboard.sample()).toMatchObject({ lookBackHeld: true, x: 0, z: 1 });
      expect(keyboard.sample().lookBackHeld).toBe(true);
      up('KeyZ');
      expect(keyboard.sample()).toMatchObject({ lookBackHeld: false, z: 1 });
    });

    it('ends when chat takes the keys', () => {
      down('KeyZ');
      keyboard.setCaptured(true);
      expect(keyboard.sample().lookBackHeld).toBe(false);
      keyboard.setCaptured(false);
      expect(keyboard.sample().lookBackHeld).toBe(false);
    });
  });

  it('says for as long as `G` is down that the rest of a drive can go', () => {
    down('KeyG');
    expect(keyboard.sample()).toMatchObject({ skipHeld: true });
    expect(keyboard.sample().skipHeld).toBe(true);
    up('KeyG');
    expect(keyboard.sample().skipHeld).toBe(false);
  });

  it('holds the horn for as long as its key is down, and not while somebody types', () => {
    down('KeyH');
    expect(keyboard.sample().hornHeld).toBe(true);
    expect(keyboard.sample().hornHeld).toBe(true);
    keyboard.setCaptured(true);
    expect(keyboard.sample().hornHeld).toBe(false);
    keyboard.setCaptured(false);
    up('KeyH');
    expect(keyboard.sample().hornHeld).toBe(false);
  });

  it('neither jumps nor punches from a chair, and still gets up', () => {
    down('Space');
    down('KeyQ');
    down('KeyW');
    const seated = onAChair(keyboard.sample());
    expect(seated).toMatchObject({ jumpHeld: false, punchHeld: false, z: 1 });
    expect(seated.edges).toMatchObject({ jump: false, punch: false });
  });

  it('walks up a line by itself, and lets a hand on the keys go first', () => {
    // Looking along -z, so ahead is +z of the sticks.
    const up = inALine(keyboard.sample(), { x: 0, z: -2 }, 0);
    expect(up.x).toBeCloseTo(0);
    expect(up.z).toBeGreaterThan(0.3);
    const side = inALine(keyboard.sample(), { x: 2, z: 0 }, 0);
    expect(side.x).toBeGreaterThan(0.3);
    expect(side.z).toBeCloseTo(0);
    expect(inALine(keyboard.sample(), { x: 0.05, z: 0 }, 0)).toMatchObject({ x: 0, z: 0 });
    down('KeyS');
    expect(inALine(keyboard.sample(), { x: 0, z: -2 }, 0)).toMatchObject({ x: 0, z: -1 });
  });
});
