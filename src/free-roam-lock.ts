/**
 * Whether Free Roam may be chosen from the menu.
 *
 * A new player earns it with the first pay of a career. Whoever had played before the career
 * existed keeps what they had, so what was already in the browser is noted on the first visit,
 * before this visit saves anything itself.
 */

type LockStorage = Pick<Storage, 'getItem' | 'setItem'>;

export const FREE_ROAM_KEY = 'grandfun.freeroam';

/** Everything an older version could have left: a name, money, a story, a wardrobe. */
const OLD_KEYS = [
  'grandfun.identity',
  'grandfun.playerName',
  'grandfun.wallet',
  'grandfun.story',
  'grandfun.story.wallet',
  'grandfun.wardrobe',
] as const;

export function noteFirstVisit(storage: LockStorage | null): void {
  try {
    if (storage === null || storage.getItem(FREE_ROAM_KEY) !== null) return;
    const hasPlayed = OLD_KEYS.some((key) => storage.getItem(key) !== null);
    storage.setItem(FREE_ROAM_KEY, hasPlayed ? 'open' : 'locked');
  } catch {
    // Blocked storage is answered below, where nothing can be read either.
  }
}

/** `hasBeenPaid` opens it for good: a career started over does not take it away again. */
export function isFreeRoamOpen(storage: LockStorage | null, hasBeenPaid: boolean): boolean {
  try {
    if (storage === null) return true;
    if (hasBeenPaid) {
      storage.setItem(FREE_ROAM_KEY, 'open');
      return true;
    }
    return storage.getItem(FREE_ROAM_KEY) !== 'locked';
  } catch {
    // Where nothing can be kept, pay would never be remembered and the lock never opened.
    return true;
  }
}
