/** One change to look at, written on one line: the file, what is new, what the agent says about it,
 * what comes of it, and what was there before. */

import type { ReviewCard } from '@upstart/engine';

type Parts = readonly [string, string, string, string, string?];

const card = (good: boolean, [file, plus, says, why, minus]: Parts): ReviewCard =>
  Object.freeze({ file, plus, says, why, good, ...(minus === undefined ? {} : { minus }) });

export const good = (...parts: Parts): ReviewCard => card(true, parts);
export const slop = (...parts: Parts): ReviewCard => card(false, parts);
