import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { watchPauseKey } from './pause-menu.js';

/** The two globals `Escape` arrives through, with a pointer lock the test holds. */
class FakeDocument extends EventTarget {
  pointerLockElement: object | null = null;

  lock(element: object | null): void {
    this.pointerLockElement = element;
    this.dispatchEvent(new Event('pointerlockchange'));
  }
}

function press(code: string, extra: { repeat?: boolean } = {}): Event {
  return Object.assign(new Event('keydown', { cancelable: true }), {
    code,
    repeat: extra.repeat ?? false,
  });
}

describe('watchPauseKey', () => {
  const canvas = {} as HTMLElement;
  let page: FakeDocument;
  let view: EventTarget;
  let allowed: boolean;
  let pauses: number;
  let stop: () => void;

  beforeEach(() => {
    page = new FakeDocument();
    view = new EventTarget();
    vi.stubGlobal('document', page);
    vi.stubGlobal('window', view);
    allowed = true;
    pauses = 0;
    stop = watchPauseKey({
      canvas,
      canPause: () => allowed,
      onPause: () => {
        pauses += 1;
      },
    });
  });

  afterEach(() => {
    stop();
    vi.unstubAllGlobals();
  });

  it('pauses when the browser takes the mouse back', () => {
    page.lock(canvas);
    expect(pauses).toBe(0);
    page.lock(null);
    expect(pauses).toBe(1);
  });

  it('does not pause when the game let the mouse go for a panel of its own', () => {
    page.lock(canvas);
    allowed = false;
    page.lock(null);
    expect(pauses).toBe(0);
  });

  it('ignores a lock that was never the camera’s', () => {
    page.lock({});
    page.lock(null);
    expect(pauses).toBe(0);
  });

  it('pauses on Escape with the mouse free, once, and claims the key', () => {
    const event = press('Escape');
    view.dispatchEvent(event);
    expect(pauses).toBe(1);
    expect(event.defaultPrevented).toBe(true);
    view.dispatchEvent(press('Escape', { repeat: true }));
    view.dispatchEvent(press('KeyP'));
    expect(pauses).toBe(1);
  });

  it('leaves an Escape alone that has already closed something', () => {
    const event = press('Escape');
    event.preventDefault();
    view.dispatchEvent(event);
    expect(pauses).toBe(0);
  });

  it('counts one Escape once where the key arrives as well as the lock', () => {
    page.lock(canvas);
    view.dispatchEvent(press('Escape'));
    page.lock(null);
    expect(pauses).toBe(1);
  });

  it('stops listening to both', () => {
    page.lock(canvas);
    stop();
    page.lock(null);
    view.dispatchEvent(press('Escape'));
    expect(pauses).toBe(0);
  });
});
