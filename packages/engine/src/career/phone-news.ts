/** Whether the phone has something unread on it, for the mark on its tile in the item bar. */

import type { CareerDirector } from './contract.js';

/** Fit for every frame: the pages are only looked through again when the rules have moved. */
export function watchPhoneNews(
  director: Pick<CareerDirector, 'revision' | 'phone'>,
): () => boolean {
  let seenAt = NaN;
  let hasNews = false;
  return () => {
    if (director.revision !== seenAt) {
      seenAt = director.revision;
      hasNews = director.phone().some(({ unread }) => unread > 0);
    }
    return hasNews;
  };
}
