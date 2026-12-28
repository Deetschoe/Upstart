/** Whether there is music while the police are after the player, and how loud. Kept between visits. */

const KEY = 'upstart.chaseMusic';

type SettingsStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface ChaseSettings {
  readonly isOn: boolean;
  /** `0`–`1`. */
  readonly level: number;
  /** What it comes to: `0` while it is off. */
  readonly gain: number;
  set(change: { readonly isOn?: boolean; readonly level?: number }): void;
  watch(listener: () => void): () => void;
}

function browserStorage(): SettingsStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // Blocked storage throws on the property itself. The choice then lasts one visit.
    return null;
  }
}

/** `on:80`, or `off:80`: the level is remembered while it is off. */
function read(storage: SettingsStorage | null): { isOn: boolean; level: number } {
  try {
    const found = /^(on|off):(\d{1,3})$/.exec(storage?.getItem(KEY) ?? '');
    if (found !== null) {
      return { isOn: found[1] === 'on', level: Math.min(1, Number(found[2]) / 100) };
    }
  } catch {
    // The same as nothing kept.
  }
  return { isOn: true, level: 1 };
}

export function createChaseSettings(
  storage: SettingsStorage | null = browserStorage(),
): ChaseSettings {
  let { isOn, level } = read(storage);
  const listeners = new Set<() => void>();
  return {
    get isOn() {
      return isOn;
    },
    get level() {
      return level;
    },
    get gain() {
      return isOn ? level : 0;
    },
    set(change) {
      isOn = change.isOn ?? isOn;
      level = Math.max(0, Math.min(1, change.level ?? level));
      try {
        storage?.setItem(KEY, `${isOn ? 'on' : 'off'}:${String(Math.round(level * 100))}`);
      } catch {
        // Full or blocked. It still holds for this visit.
      }
      for (const listener of listeners) listener();
    },
    watch(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** The page's one: both menus change it, and the game's mixer listens. */
export const CHASE_SETTINGS: ChaseSettings = createChaseSettings();
