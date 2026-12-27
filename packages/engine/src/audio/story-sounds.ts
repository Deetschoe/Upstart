/** The story's own punctuation, read off what the screen is already told. */

import type { StoryView } from '../gameplay/story.js';
import type { Mixer } from './mixer.js';

/** A marker that moved less than this is the same place, or somebody walking. */
const SAME_PLACE_M = 6;
const ARRIVED_M = 5;

export function createStorySounds(
  mixer: Pick<Mixer, 'cue'>,
): (view: StoryView | null, alive: boolean) => void {
  let chapter = 0;
  let marker: StoryView['marker'] = null;
  let hasArrived = false;
  let wasAlive = true;

  return (view, alive) => {
    const died = wasAlive && !alive;
    wasAlive = alive;
    if (view === null || !view.active || view.finished) {
      chapter = 0;
      marker = null;
      return;
    }
    if (died) mixer.cue('storyFail', { delayS: 0.5 });
    const isNew = view.chapter.number !== chapter;
    if (isNew) {
      chapter = view.chapter.number;
      mixer.cue('chapterStart');
    }
    const next = view.marker;
    const isElsewhere =
      next !== null &&
      (marker === null || Math.hypot(next.x - marker.x, next.z - marker.z) > SAME_PLACE_M);
    marker = next;
    if (isElsewhere) {
      hasArrived = false;
      if (!isNew) mixer.cue('waypoint', { delayS: 0.7 });
    }
    if (next !== null && view.distanceM !== null && !hasArrived && view.distanceM < ARRIVED_M) {
      hasArrived = true;
      if (!isElsewhere) mixer.cue('arrived');
    }
  };
}
