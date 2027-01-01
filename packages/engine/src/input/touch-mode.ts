/**
 * Whether the game is being played with fingers on the screen.
 *
 * Everybody who shows a key, lays out a panel or draws a button asks here, so they never disagree.
 * It starts from what the device is, and then follows what is used last: a keyboard on a tablet
 * turns it off, the next finger turns it on again. Style sheets read `data-touch` on the page.
 */

export interface TouchMode {
  readonly active: boolean;
  /** Told after every change. Gives back what stops it. */
  onChange(listener: () => void): () => void;
  /** For whoever hears a device this file cannot, such as a controller. */
  set(active: boolean): void;
}

/** Keys that an on-screen keyboard sends too. They say nothing about what is being held. */
const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement); // prettier-ignore

export function createTouchMode(page: Window): TouchMode {
  const listeners = new Set<() => void>();
  const root = page.document.documentElement;
  let active = false;

  const set = (next: boolean): void => {
    if (next === active) return;
    active = next;
    root.toggleAttribute('data-touch', active);
    for (const listener of [...listeners]) listener();
  };

  // First of all listeners, so that whoever handles the same event already knows.
  page.addEventListener('pointerdown', ({ pointerType }) => set(pointerType === 'touch'), true);
  page.addEventListener(
    'keydown',
    ({ isTrusted, target }) => {
      if (isTrusted && !isTyping(target)) set(false);
    },
    true,
  );
  set(page.matchMedia('(hover: none) and (pointer: coarse)').matches);

  return {
    get active() {
      return active;
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set,
  };
}

let shared: TouchMode | null = null;

/** The one of this page. */
export function touchMode(): TouchMode {
  shared ??= createTouchMode(window);
  return shared;
}
