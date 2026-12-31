import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { takeComeback, type Comeback } from './come-back.js';
import { createPageLife, type PageLife } from './page-life.js';

const AT = Object.freeze({ x: 12, z: -40, headingRad: 0.5 });

function tabOf(): Storage {
  const kept = new Map<string, string>();
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  } as unknown as Storage;
}

function start(options: { patienceMs?: number; back?: Comeback | null } = {}): {
  readonly tab: Storage;
  readonly life: PageLife;
  readonly save: ReturnType<typeof vi.fn>;
  readonly uncover: ReturnType<typeof vi.fn>;
  readonly cover: ReturnType<typeof vi.fn>;
  readonly startOver: ReturnType<typeof vi.fn>;
  readonly toMenu: ReturnType<typeof vi.fn>;
  look(state: DocumentVisibilityState): void;
  leave(): void;
  picture(what: 'lost' | 'restored', isConnected?: boolean): void;
} {
  const document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const page = Object.assign(new EventTarget(), {
    document,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  });
  const tab = tabOf();
  const [save, uncover, startOver, toMenu] = [vi.fn(), vi.fn(), vi.fn(), vi.fn()];
  const cover = vi.fn(() => uncover as () => void);
  const life = createPageLife({
    page: page as unknown as Window,
    tab,
    back: options.back ?? null,
    patienceMs: options.patienceMs ?? 0,
    cover,
    startOver: startOver as () => void,
    toMenu: toMenu as () => void,
  });
  life.setGame({ mode: 'career', where: () => AT, save: save as () => void });
  return {
    ...{ tab, life, save, uncover, cover, startOver, toMenu },
    look(state) {
      document.visibilityState = state;
      document.dispatchEvent(new Event('visibilitychange'));
    },
    leave() {
      page.dispatchEvent(new Event('pagehide'));
    },
    picture(what, isConnected = true) {
      const event = new Event(`webglcontext${what}`);
      Object.defineProperty(event, 'target', { value: { isConnected } });
      document.dispatchEvent(event);
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('a page that is put away', () => {
  it('saves, and keeps the place until somebody looks again', () => {
    const { tab, save, look } = start();
    look('hidden');
    expect(save).toHaveBeenCalledTimes(1);
    expect(takeComeback(tab, Date.now())).toMatchObject({ mode: 'career', at: AT, losses: 0 });
    look('hidden');
    look('visible');
    expect(takeComeback(tab, Date.now())).toBeNull();
  });

  it('keeps no place when it is left on purpose, but saves', () => {
    const { tab, save, look, leave } = start();
    leave();
    look('hidden');
    expect(save).toHaveBeenCalledTimes(1);
    expect(takeComeback(tab, Date.now())).toBeNull();
  });

  it('keeps nothing while there is no game', () => {
    const { tab, life, look } = start();
    life.setGame(null);
    look('hidden');
    expect(takeComeback(tab, Date.now())).toBeNull();
  });
});

describe('a picture that is lost', () => {
  it('is covered at once, and the game starts over where the player stood', () => {
    const { tab, save, cover, startOver, leave, picture } = start();
    picture('lost');
    expect(cover).toHaveBeenCalledTimes(1);
    vi.runAllTimers();
    expect(startOver).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalled();
    // Which is us going, and not the player.
    leave();
    expect(takeComeback(tab, Date.now())).toMatchObject({ at: AT, losses: 1 });
  });

  it('waits for somebody to look', () => {
    const { startOver, look, picture } = start();
    look('hidden');
    picture('lost');
    vi.runAllTimers();
    expect(startOver).not.toHaveBeenCalled();
    look('visible');
    vi.runAllTimers();
    expect(startOver).toHaveBeenCalledTimes(1);
  });

  it('may come back by itself on a computer', () => {
    const { startOver, uncover, picture } = start({ patienceMs: 4000 });
    picture('lost');
    vi.advanceTimersByTime(1000);
    picture('restored');
    vi.runAllTimers();
    expect(uncover).toHaveBeenCalledTimes(1);
    expect(startOver).not.toHaveBeenCalled();
    picture('lost');
    vi.runAllTimers();
    expect(startOver).toHaveBeenCalledTimes(1);
  });

  it('ends at the menu when it is lost again and again', () => {
    const back = { mode: 'career', at: AT, sinceMs: Date.now(), losses: 2 } as const;
    const { tab, startOver, toMenu, picture } = start({ back });
    picture('lost');
    vi.runAllTimers();
    expect(startOver).not.toHaveBeenCalled();
    expect(toMenu).toHaveBeenCalledTimes(1);
    expect(takeComeback(tab, Date.now())).toBeNull();
  });

  it('is none when it was put down on purpose', () => {
    const { cover, picture } = start();
    picture('lost', false);
    expect(cover).not.toHaveBeenCalled();
  });
});
