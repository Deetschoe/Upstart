import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTouchMode } from './touch-mode.js';

class Page extends EventTarget {
  readonly marks = new Set<string>();
  readonly document = {
    documentElement: {
      toggleAttribute: (name: string, on: boolean) =>
        on ? this.marks.add(name) : this.marks.delete(name),
    },
  };
  constructor(readonly isPhone: boolean) {
    super();
  }
  matchMedia(): { matches: boolean } {
    return { matches: this.isPhone };
  }
  press(pointerType: string): void {
    this.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType }));
  }
}

const modeOf = (page: Page) => createTouchMode(page as unknown as Window);

describe('touch mode', () => {
  beforeEach(() => {
    vi.stubGlobal('HTMLElement', class {});
    return () => vi.unstubAllGlobals();
  });

  it('is on from the start on a phone, and off on a computer', () => {
    expect(modeOf(new Page(true)).active).toBe(true);
    expect(modeOf(new Page(false)).active).toBe(false);
  });

  it('follows what was used last, and says so once', () => {
    const page = new Page(false);
    const mode = modeOf(page);
    const told = vi.fn();
    const stop = mode.onChange(told);
    page.press('touch');
    page.press('touch');
    expect(mode.active).toBe(true);
    expect(page.marks.has('data-touch')).toBe(true);
    page.press('mouse');
    expect(mode.active).toBe(false);
    expect(page.marks.has('data-touch')).toBe(false);
    expect(told).toHaveBeenCalledTimes(2);
    stop();
    mode.set(true);
    expect(told).toHaveBeenCalledTimes(2);
  });
});
