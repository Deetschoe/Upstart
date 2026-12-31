/**
 * What a phone does to a page: puts it away, takes its picture, or shuts it for the memory.
 *
 * Whenever the page goes out of sight the game is saved, and where the player stands is kept for
 * this tab. If the browser has thrown the page away by the time they return, the game goes on
 * from there. The same place is used when the graphics card is taken away for good.
 */

import type { SessionMode } from '@upstart/engine';

import { keepComeback, type Comeback } from './come-back.js';

/** A game that is loading or being played. */
export interface InPlay {
  readonly mode: SessionMode;
  where(): Comeback['at'];
  save(): void;
}

export interface PageLifeOptions {
  readonly page: Window;
  readonly tab: Storage | null;
  /** What this start came back from. */
  readonly back: Comeback | null;
  /**
   * How long a lost picture may take to be given back, else the game starts over. Nothing on a
   * phone, which has let go of what it would have to send again (`render/let-go.ts`).
   */
  readonly patienceMs: number;
  /** Something to look at in place of a black picture. @returns What takes it away. */
  readonly cover: () => () => void;
  readonly startOver: () => void;
  readonly toMenu: () => void;
}

export interface PageLife {
  setGame(game: InPlay | null): void;
  dispose(): void;
}

/** Lost again so soon after it came back is one loss after another. */
const SOON_MS = 5 * 60 * 1000;
/** After so many the menu opens, which needs next to nothing. */
const MOST_LOSSES = 2;
/** For the cover to be drawn before the page goes. */
const COVER_MS = 60;

export function createPageLife(options: PageLifeOptions): PageLife {
  const { page, tab, back, patienceMs, cover, startOver, toMenu } = options;
  const { document } = page;
  let game: InPlay | null = null;
  let uncover: (() => void) | null = null;
  let timer: number | null = null;
  /** The page is going, by the player's wish or by ours: what is kept is settled. */
  let isGoing = false;

  const lossesSoFar = (): number =>
    back !== null && Date.now() - back.sinceMs < SOON_MS ? back.losses : 0;

  const keep = (losses: number): void => {
    if (game === null) return;
    game.save();
    keepComeback(tab, { mode: game.mode, at: game.where(), sinceMs: Date.now(), losses });
  };

  const goAgain = (): void => {
    timer = null;
    if (document.visibilityState === 'hidden') return;
    const losses = lossesSoFar() + 1;
    keep(losses);
    isGoing = true;
    if (losses > MOST_LOSSES) {
      keepComeback(tab, null);
      toMenu();
    } else {
      startOver();
    }
  };

  /** Not while nobody looks: an iPhone would only take the next one too. */
  const goAgainSoon = (): void => {
    if (uncover === null || timer !== null || document.visibilityState === 'hidden') return;
    timer = page.setTimeout(goAgain, Math.max(COVER_MS, patienceMs));
  };

  const onLost = ({ target }: Event): void => {
    // A picture that was put down on purpose has left the page by the time it says so.
    if (uncover !== null || !(target as Node).isConnected) return;
    uncover = cover();
    goAgainSoon();
  };
  const onRestored = (): void => {
    if (uncover === null || patienceMs === 0) return;
    if (timer !== null) page.clearTimeout(timer);
    timer = null;
    uncover();
    uncover = null;
  };
  const onLook = (): void => {
    if (isGoing) return;
    if (document.visibilityState === 'hidden') {
      keep(lossesSoFar());
    } else {
      keepComeback(tab, null);
      goAgainSoon();
    }
  };
  // Left or reloaded on purpose, unless it is by us.
  const onHide = (): void => {
    if (isGoing) return;
    game?.save();
    keepComeback(tab, null);
    isGoing = true;
  };
  const onShow = (): void => {
    isGoing = false;
  };

  document.addEventListener('webglcontextlost', onLost, true);
  document.addEventListener('webglcontextrestored', onRestored, true);
  document.addEventListener('visibilitychange', onLook);
  page.addEventListener('pagehide', onHide);
  page.addEventListener('pageshow', onShow);

  return {
    setGame(next) {
      game = next;
    },
    dispose() {
      if (timer !== null) page.clearTimeout(timer);
      uncover?.();
      document.removeEventListener('webglcontextlost', onLost, true);
      document.removeEventListener('webglcontextrestored', onRestored, true);
      document.removeEventListener('visibilitychange', onLook);
      page.removeEventListener('pagehide', onHide);
      page.removeEventListener('pageshow', onShow);
    },
  };
}
