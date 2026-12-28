/** How somebody has set up their phone: what is behind the icons, how it rings, who is hushed. */

import { PHONE_RINGS, type PhoneRing } from '../audio/phone-sound.js';

export const PHONE_PREFS_KEY = 'upstart.phone';
const VERSION = 1;
const MOST_HUSHED = 60;
const MOST_LETTERS = 120;

/** Drawn in `phone-wallpapers.ts`. */
export const WALLPAPERS = Object.freeze(['bridge', 'houses', 'fog', 'waves'] as const);
export type WallpaperName = (typeof WALLPAPERS)[number];

interface Kept {
  readonly wallpaper: WallpaperName;
  readonly ring: PhoneRing;
  /** Conversations that make no noise and put nothing over the street. */
  readonly hushed: readonly string[];
}
const FIRST: Kept = Object.freeze({ wallpaper: 'bridge', ring: 'blocks', hushed: [] });

export interface PhonePrefs {
  readonly wallpaper: WallpaperName;
  readonly ring: PhoneRing;
  setWallpaper(name: WallpaperName): void;
  setRing(ring: PhoneRing): void;
  isHushed(talkId: string): boolean;
  /** @returns Whether it is hushed now. */
  toggleHush(talkId: string): boolean;
}

/** Whatever of it can be understood, and the first setting for the rest. */
export function readPhonePrefs(text: string | null): Kept {
  try {
    const saved: unknown = JSON.parse(text ?? 'null');
    if (typeof saved !== 'object' || saved === null) return FIRST;
    if (Reflect.get(saved, 'version') !== VERSION) return FIRST;
    const [paper, sound, quiet] = ['wallpaper', 'ring', 'hushed'].map((name): unknown =>
      Reflect.get(saved, name),
    );
    return {
      wallpaper: WALLPAPERS.find((name) => name === paper) ?? FIRST.wallpaper,
      ring: PHONE_RINGS.find((name) => name === sound) ?? FIRST.ring,
      hushed: (Array.isArray(quiet) ? (quiet as readonly unknown[]) : [])
        .filter((id): id is string => typeof id === 'string' && id.length <= MOST_LETTERS)
        .slice(0, MOST_HUSHED),
    };
  } catch {
    return FIRST;
  }
}

/** The browser's own, or a notebook that is thrown away where that is switched off. */
function browserStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  try {
    return localStorage;
  } catch {
    return { getItem: () => null, setItem: () => undefined };
  }
}

export function createPhonePrefs(
  storage: Pick<Storage, 'getItem' | 'setItem'> = browserStorage(),
): PhonePrefs {
  let kept = FIRST;
  try {
    kept = readPhonePrefs(storage.getItem(PHONE_PREFS_KEY));
  } catch {
    // Storage that may not be read is storage with nothing in it.
  }
  function keep(next: Partial<Kept>): void {
    kept = { ...kept, ...next };
    try {
      storage.setItem(PHONE_PREFS_KEY, JSON.stringify({ version: VERSION, ...kept }));
    } catch {
      // Full or switched off: it lasts for this visit.
    }
  }
  return {
    get wallpaper() {
      return kept.wallpaper;
    },
    get ring() {
      return kept.ring;
    },
    setWallpaper(wallpaper): void {
      keep({ wallpaper });
    },
    setRing(ring): void {
      keep({ ring });
    },
    isHushed: (talkId) => kept.hushed.includes(talkId),
    toggleHush(talkId): boolean {
      const isOn = kept.hushed.includes(talkId);
      const others = kept.hushed.filter((id) => id !== talkId);
      keep({ hushed: isOn ? others : [talkId, ...others].slice(0, MOST_HUSHED) });
      return !isOn;
    },
  };
}
