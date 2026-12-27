import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createTimeOfDayState } from '../gameplay/time-of-day.js';

import { watchPauseKey } from './pause-menu.js';
import { createSettingsPanel, type SettingsPanel } from './settings.js';

/** Enough of an element for the panel to be built out of. */
class FakeElement extends EventTarget {
  readonly style: Record<string, string> = {};
  textContent = '';
  value = '';
  append(): void {
    // Nothing here is looked up through the tree.
  }
  setAttribute(): void {
    // Nor read back.
  }
  remove(): void {
    // Nor left behind.
  }
}

class FakeDocument extends EventTarget {
  pointerLockElement: object | null = null;

  createElement(): FakeElement {
    return new FakeElement();
  }

  exitPointerLock(): void {
    if (this.pointerLockElement !== null) {
      this.pointerLockElement = null;
      this.dispatchEvent(new Event('pointerlockchange'));
    }
  }
}

const press = (code: string): Event =>
  Object.assign(new Event('keydown', { cancelable: true }), { code, repeat: false });

describe('the F4 panel and the pause menu', () => {
  const canvas = {} as HTMLElement;
  let page: FakeDocument;
  let view: EventTarget;
  let panel: SettingsPanel;
  let pauses: number;
  let stop: () => void;

  beforeEach(() => {
    page = new FakeDocument();
    view = new EventTarget();
    vi.stubGlobal('document', page);
    vi.stubGlobal('window', view);
    vi.stubGlobal('getComputedStyle', () => ({ position: 'relative' }));
    panel = createSettingsPanel({
      container: new FakeElement() as unknown as HTMLElement,
      time: createTimeOfDayState(),
    });
    pauses = 0;
    // The order the runtime builds them in, which is the order they hear a key.
    stop = watchPauseKey({
      canvas,
      canPause: () => !panel.open,
      onPause: () => {
        pauses += 1;
      },
    });
  });

  afterEach(() => {
    stop();
    panel.dispose();
    vi.unstubAllGlobals();
  });

  it('opens on its own when F4 takes the mouse from the camera', () => {
    page.pointerLockElement = canvas;
    page.dispatchEvent(new Event('pointerlockchange'));
    view.dispatchEvent(press('F4'));
    expect(page.pointerLockElement).toBeNull();
    expect(panel.open).toBe(true);
    expect(pauses).toBe(0);
  });

  it('closes on Escape without pausing, and the next Escape pauses', () => {
    panel.setOpen(true);
    view.dispatchEvent(press('Escape'));
    expect(panel.open).toBe(false);
    expect(pauses).toBe(0);
    view.dispatchEvent(press('Escape'));
    expect(pauses).toBe(1);
  });
});
