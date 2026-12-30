/**
 * Whether Online Mode may be chosen from the menu.
 *
 * A new player gets it at the end of the introduction to Story Mode, a minute and a half in. Whoever
 * had played before keeps what they had, so what was already in the browser is noted on the first
 * visit, before this visit saves anything itself.
 */

type LockStorage = Pick<Storage, 'getItem' | 'setItem'>;

export const FREE_ROAM_KEY = 'upstart.freeroam';
/** Set once the introduction has been seen to its end, or gone past. */
export const WELCOME_KEY = 'upstart.welcome';

/** Everything an older version could have left: a name, money, a story, a wardrobe. */
const OLD_KEYS = [
  'upstart.identity',
  'upstart.playerName',
  'upstart.wallet',
  'upstart.story',
  'upstart.story.wallet',
  'upstart.wardrobe',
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

/** Past the first morning: a shift worked, or a night slept. */
export function isUnderWay(
  career: { readonly day: number; readonly hasBeenPaid: boolean } | null,
): boolean {
  return career !== null && (career.hasBeenPaid || career.day > 1);
}

/** Nobody is told twice. Where nothing can be kept, they are told on every visit. */
export function isWelcomeDue(storage: LockStorage | null): boolean {
  try {
    return storage?.getItem(WELCOME_KEY) == null;
  } catch {
    return true;
  }
}

/** The introduction is over, and with it the lock, for good. */
export function noteWelcomed(storage: LockStorage | null): void {
  try {
    storage?.setItem(WELCOME_KEY, 'seen');
    storage?.setItem(FREE_ROAM_KEY, 'open');
  } catch {
    // Blocked storage never had a lock.
  }
}

/**
 * `isUnderWay` is a career that has got somewhere without the introduction, because it is older. It
 * opens the lock for good: starting over does not take it away again.
 */
export function isFreeRoamOpen(storage: LockStorage | null, isUnderWay: boolean): boolean {
  try {
    if (storage === null) return true;
    if (isUnderWay) {
      storage.setItem(FREE_ROAM_KEY, 'open');
      return true;
    }
    return storage.getItem(FREE_ROAM_KEY) !== 'locked';
  } catch {
    // Where nothing can be kept, the introduction would never be remembered and the lock never opened.
    return true;
  }
}
