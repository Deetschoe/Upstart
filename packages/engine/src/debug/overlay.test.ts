/**
 * The overlay's numbers are the renderer's; what is worth testing here is who gets told when
 * the panel appears. A control elsewhere paints itself from `onVisibleChange`, so a missed
 * notification is a settings panel that quietly disagrees with the screen.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WebGLRenderer } from 'three';

import {
  PING_AMBER_MS,
  PING_RED_MS,
  createDebugOverlay,
  formatPing,
  type DebugOverlay,
} from './overlay.js';

/** Enough of an element for the overlay to build its rows into. */
function stubElement(): HTMLElement {
  const node = {
    style: { display: '' },
    textContent: '',
    setAttribute: (): void => {},
    append: (): void => {},
    remove: (): void => {},
  };
  return node as unknown as HTMLElement;
}

describe('createDebugOverlay', () => {
  let overlay: DebugOverlay;
  /** The handlers the overlay actually registered, so a test fires its code and not a name. */
  let windowHandlers: Map<string, (event: unknown) => void>;

  function pressKey(code: string): void {
    const handler = windowHandlers.get('keydown');
    if (handler === undefined) {
      throw new Error('The overlay registered no keydown listener.');
    }
    handler({ code, preventDefault: (): void => {} });
  }

  beforeEach(() => {
    windowHandlers = new Map();

    // vitest runs `environment: 'node'`, so both globals have to be supplied. Only the
    // members the overlay touches are needed.
    vi.stubGlobal('document', {
      createElement: stubElement,
      addEventListener: (): void => {},
      removeEventListener: (): void => {},
      visibilityState: 'visible',
    });
    vi.stubGlobal('window', {
      addEventListener: (type: string, handler: (event: unknown) => void): void => {
        windowHandlers.set(type, handler);
      },
      removeEventListener: (type: string): void => {
        windowHandlers.delete(type);
      },
    });

    // Never sampled: `renderer.info` is only read from `update`, which these tests do not call.
    const renderer = {} as unknown as WebGLRenderer;
    overlay = createDebugOverlay({ renderer, mount: stubElement() });
  });

  afterEach(() => {
    overlay.dispose();
    vi.unstubAllGlobals();
  });

  it('reports the toggle key to its subscribers', () => {
    const seen: boolean[] = [];
    overlay.onVisibleChange((visible) => seen.push(visible));

    pressKey('F3');
    pressKey('F3');

    expect(seen).toEqual([false, true]);
    expect(overlay.visible).toBe(true);
  });

  it('ignores a key that is not the toggle', () => {
    const listener = vi.fn();
    overlay.onVisibleChange(listener);

    pressKey('F4');

    expect(listener).not.toHaveBeenCalled();
    expect(overlay.visible).toBe(true);
  });

  it('reports a change made through the API', () => {
    const listener = vi.fn();
    overlay.onVisibleChange(listener);

    overlay.setVisible(false);

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(false);
  });

  it('reports a toggle', () => {
    const listener = vi.fn();
    overlay.onVisibleChange(listener);

    overlay.toggle();
    overlay.toggle();

    expect(listener).toHaveBeenNthCalledWith(1, false);
    expect(listener).toHaveBeenNthCalledWith(2, true);
  });

  it('says nothing when told what it already is', () => {
    // A subscriber repaints on this. Firing for a no-op means a button that redraws under a
    // cursor that never asked for anything to change.
    const listener = vi.fn();
    overlay.onVisibleChange(listener);

    overlay.setVisible(true);
    overlay.setVisible(false);
    overlay.setVisible(false);

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('stops reporting once unsubscribed', () => {
    const listener = vi.fn();
    const unsubscribe = overlay.onVisibleChange(listener);

    unsubscribe();
    overlay.setVisible(false);

    expect(listener).not.toHaveBeenCalled();
  });

  it('survives a listener that unsubscribes itself while being notified', () => {
    // The `Set` exists for this: a settings panel disposing from inside its own repaint.
    const other = vi.fn();
    const unsubscribe = overlay.onVisibleChange(() => {
      unsubscribe();
    });
    overlay.onVisibleChange(other);

    overlay.setVisible(false);
    overlay.setVisible(true);

    expect(other).toHaveBeenCalledTimes(2);
  });
});

describe('formatPing', () => {
  it('reads — when there is no connection to measure', () => {
    expect(formatPing(null).text).toBe('—');
    expect(formatPing(undefined).text).toBe('—');
  });

  it('bands green below 100 ms, amber to 250 ms, red past the extrapolation ceiling', () => {
    const green = formatPing(PING_AMBER_MS - 1);
    const amber = formatPing(PING_AMBER_MS);
    const red = formatPing(PING_RED_MS);
    expect(green.text).toBe(`${String(PING_AMBER_MS - 1)} ms`);
    // Three distinct colours, in severity order — the exact hexes are the panel's business.
    expect(new Set([green.colour, amber.colour, red.colour]).size).toBe(3);
    expect(formatPing(PING_RED_MS + 100).colour).toBe(red.colour);
    expect(formatPing(PING_AMBER_MS + 50).colour).toBe(amber.colour);
    expect(formatPing(7.4).text).toBe('7 ms');
    expect(formatPing(7.4).colour).toBe(green.colour);
  });
});
