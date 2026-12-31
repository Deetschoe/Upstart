/**
 * Brings along what was saved while the game was called GrandFun.
 *
 * Careers, money, clothes and settings are kept in the browser under the game's name, so the new
 * name on its own would have started everybody from nothing. The old entries are copied and left
 * where they are. It happens once: something thrown away since then must not come back.
 */

type SaveStorage = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem'>;

const OLD_PREFIX = 'grandfun.';
const NEW_PREFIX = 'upstart.';
export const MOVED_KEY = 'upstart.moved';

export function bringOldSaves(storage: SaveStorage | null): void {
  try {
    if (storage === null || storage.getItem(MOVED_KEY) !== null) return;
    // Listed first, because adding to the storage while walking it may change the order.
    const old: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith(OLD_PREFIX) === true) old.push(key);
    }
    for (const key of old) {
      const kept = storage.getItem(key);
      const name = NEW_PREFIX + key.slice(OLD_PREFIX.length);
      if (kept !== null && storage.getItem(name) === null) storage.setItem(name, kept);
    }
    storage.setItem(MOVED_KEY, '1');
  } catch {
    // Blocked or full. Without the mark, the next visit tries again.
  }
}

/** What only this tab knows, and forgets with it. */
export function tabStorage(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

/** The browser's storage, or `null` where even asking for it is refused. */
export function browserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
