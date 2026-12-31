/**
 * The whole screen, held sideways, and a screen that stays on: what a phone gives a game that asks.
 *
 * Android gives all of it. An iPhone keeps its bars and turns as it likes, and nothing here may
 * mind. All of it is asked for again after the page was away, because the browser takes it back.
 */

interface Lock {
  release(): Promise<void>;
}

export interface OnPhoneOptions {
  readonly page: Window;
  /** Whether the player is in the game rather than in a menu. */
  readonly isPlaying: () => boolean;
}

export interface OnPhone {
  /** To be called when what `isPlaying` says has changed. */
  update(): void;
  dispose(): void;
}

/** One of these is the first moment of a touch at which a browser lets a page ask. */
const TAPS = ['pointerup', 'click'] as const;

/** Safari has it on an iPad, where a swipe down leaves it again: worse than none for a stick. */
const isApple = (navigator: Navigator): boolean => 'standalone' in navigator;

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest('input, textarea, select') !== null;

export function createOnPhone({ page, isPlaying }: OnPhoneOptions): OnPhone {
  const { document, navigator } = page;
  let mayAsk = true;
  let lock: Lock | null = null;
  let isAsking = false;

  async function fill(): Promise<void> {
    const root = document.documentElement;
    const isInstalled = page.matchMedia('(display-mode: fullscreen)').matches;
    if (!isInstalled && document.fullscreenElement === null) {
      await root.requestFullscreen({ navigationUI: 'hide' });
    }
    // Newer than the type library, and missing where the screen cannot be held.
    const { orientation } = page.screen as { orientation?: { lock?(way: string): Promise<void> } };
    await orientation?.lock?.('landscape');
  }

  const onTap = (event: Event): void => {
    if (!mayAsk || isTyping(event.target)) return;
    if ((event as PointerEvent).pointerType !== 'touch') return;
    mayAsk = false;
    if (isApple(navigator) || typeof document.documentElement.requestFullscreen !== 'function')
      return;
    // Refused is the page as it was.
    void fill().catch(() => undefined);
  };

  async function update(): Promise<void> {
    const isWanted = (): boolean => isPlaying() && document.visibilityState === 'visible';
    if (!isWanted()) {
      const old = lock;
      lock = null;
      await old?.release();
      return;
    }
    if (lock !== null || isAsking || !('wakeLock' in navigator)) return;
    isAsking = true;
    try {
      const got = await navigator.wakeLock.request('screen');
      got.addEventListener('release', () => {
        if (lock === got) lock = null;
      });
      if (isWanted()) lock = got;
      else await got.release();
    } finally {
      isAsking = false;
    }
  }
  /** A phone that saves its battery says no. */
  const updateQuietly = (): void => void update().catch(() => undefined);

  const onLook = (): void => {
    if (document.visibilityState === 'visible') mayAsk = true;
    updateQuietly();
  };

  for (const tap of TAPS) document.addEventListener(tap, onTap, true);
  document.addEventListener('visibilitychange', onLook);

  return {
    update: updateQuietly,
    dispose() {
      for (const tap of TAPS) document.removeEventListener(tap, onTap, true);
      document.removeEventListener('visibilitychange', onLook);
      const old = lock;
      lock = null;
      void old?.release().catch(() => undefined);
    },
  };
}
