/**
 * Who is new here, and who has been shown the keys.
 *
 * Both modes can be chosen from the first visit on. Each begins with an introduction for somebody new,
 * and whichever is played first tells the keys. Whoever had played before is not new, so what was already
 * in the browser is noted on the first visit, before this visit saves anything itself.
 */

type VisitStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Its name and values are older than what it says now: `locked` is new, `open` is not. */
export const PLAYED_KEY = 'upstart.freeroam';
/** Set once the introduction of Story Mode has been seen to its end, or gone past. */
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

/** Where nothing can be kept, nothing is known either. */
function read(storage: VisitStorage | null, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(storage: VisitStorage | null, key: string, value: string): void {
  try {
    storage?.setItem(key, value);
  } catch {
    // Then they are told again next time.
  }
}

export function noteFirstVisit(storage: VisitStorage | null): void {
  if (read(storage, PLAYED_KEY) !== null) return;
  const hasPlayed = OLD_KEYS.some((key) => read(storage, key) !== null);
  write(storage, PLAYED_KEY, hasPlayed ? 'open' : 'locked');
}

/** Past the first morning: a shift worked, or a night slept. */
export function isUnderWay(
  career: { readonly day: number; readonly hasBeenPaid: boolean } | null,
): boolean {
  return career !== null && (career.hasBeenPaid || career.day > 1);
}

/**
 * Nobody has been shown anything yet. `isUnderWay` is a career that has got somewhere without an
 * introduction, because it is older. It settles this for good: starting over makes nobody new again.
 */
export function isNewPlayer(storage: VisitStorage | null, isUnderWay: boolean): boolean {
  if (isUnderWay) write(storage, PLAYED_KEY, 'open');
  return read(storage, PLAYED_KEY) === 'locked';
}

/** Has played here, or been through one of the introductions: Story Mode need not tell the keys. */
export function knowsKeys(storage: VisitStorage | null): boolean {
  return read(storage, PLAYED_KEY) === 'open';
}

/** Nobody is told twice what Story Mode is about. Where nothing can be kept, they are on every visit. */
export function isStoryWelcomeDue(storage: VisitStorage | null): boolean {
  return read(storage, WELCOME_KEY) === null;
}

/** An introduction is over. That of Online Mode says nothing of Story Mode, which still has its own. */
export function noteWelcomed(storage: VisitStorage | null, mode: 'career' | 'free'): void {
  if (mode === 'career') write(storage, WELCOME_KEY, 'seen');
  write(storage, PLAYED_KEY, 'open');
}
