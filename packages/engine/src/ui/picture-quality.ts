/**
 * How the player wants sharpness traded against smoothness.
 *
 * One shared state rather than one per menu: the main menu, the pause menu and the renderer all
 * have to agree, and the first two are built by different halves of the program.
 */

export type PictureQualityMode = 'auto' | 'sharp' | 'fast';

export interface PictureQuality {
  readonly mode: PictureQualityMode;
  setMode(mode: PictureQualityMode): void;
  /** Subscribes to changes. @returns An unsubscribe function. */
  onChange(listener: () => void): () => void;
}

const STORAGE_KEY = 'grandfun.picture';

export function isPictureQualityMode(value: unknown): value is PictureQualityMode {
  return value === 'auto' || value === 'sharp' || value === 'fast';
}

export function createPictureQuality(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null,
): PictureQuality {
  const listeners = new Set<() => void>();
  let mode: PictureQualityMode = 'auto';
  try {
    const stored = storage?.getItem(STORAGE_KEY);
    if (isPictureQualityMode(stored)) {
      mode = stored;
    }
  } catch {
    // Storage that refuses to be read is a player with no preference.
  }
  return {
    get mode(): PictureQualityMode {
      return mode;
    },
    setMode(next: PictureQualityMode): void {
      if (next === mode) {
        return;
      }
      mode = next;
      try {
        storage?.setItem(STORAGE_KEY, next);
      } catch {
        // Private browsing. The choice holds until the page is closed.
      }
      for (const listener of listeners) {
        listener();
      }
    },
    onChange(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

function browserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Reading the property itself throws where site data is blocked.
    return null;
  }
}

let shared: PictureQuality | null = null;

/** The one the menus show and the renderer obeys. */
export function pictureQuality(): PictureQuality {
  shared ??= createPictureQuality(browserStorage());
  return shared;
}
