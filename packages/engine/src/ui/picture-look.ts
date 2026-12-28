/**
 * Which of its two looks the city has: the printed poster it was made as, or the photograph.
 *
 * One shared state, like `picture-quality.ts`, for the same reason: menus set it and the renderer
 * obeys it, and the two are built by different halves of the program.
 */

export type PictureLookName = 'print' | 'real';

export interface PictureLook {
  readonly name: PictureLookName;
  setName(name: PictureLookName): void;
  /** Subscribes to changes. @returns An unsubscribe function. */
  onChange(listener: () => void): () => void;
}

const STORAGE_KEY = 'upstart.look';

export function isPictureLookName(value: unknown): value is PictureLookName {
  return value === 'print' || value === 'real';
}

/** `asked` is what the address says. It holds for this page and is not remembered. */
export function createPictureLook(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null,
  asked: string | null = null,
): PictureLook {
  const listeners = new Set<() => void>();
  let name: PictureLookName = 'print';
  try {
    const stored = storage?.getItem(STORAGE_KEY);
    if (isPictureLookName(stored)) name = stored;
  } catch {
    // Storage that refuses to be read is a player with no preference.
  }
  if (isPictureLookName(asked)) name = asked;
  return {
    get name(): PictureLookName {
      return name;
    },
    setName(next: PictureLookName): void {
      if (next === name) return;
      name = next;
      try {
        storage?.setItem(STORAGE_KEY, next);
      } catch {
        // Private browsing. The choice holds until the page is closed.
      }
      for (const listener of listeners) listener();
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

let shared: PictureLook | null = null;

/** The one the menus show and the renderer obeys. */
export function pictureLook(): PictureLook {
  shared ??= createPictureLook(
    browserStorage(),
    typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('look'),
  );
  return shared;
}
