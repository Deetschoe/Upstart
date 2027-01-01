/**
 * When sound may start, and when it has to stop.
 *
 * A browser lets a page be heard only after it was touched, and which of the events of a touch
 * counts differs: on an iPhone the first that does is the finger coming off. A phone call or a
 * locked screen takes the sound away again, so all of them are listened to for good. A page that
 * nobody looks at is not heard either: nothing moves in it, and a motor would hum on one note.
 */

const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;
const QUIETLY = Object.freeze({ capture: true, passive: true });

export interface Audible {
  /** Called inside every gesture and when the page is seen again: starts what is not running. */
  wake(): void;
  /** The page is out of sight. */
  rest(): void;
}

/** @returns What stops the listening. */
export function keepAwake({ wake, rest }: Audible, page: Document = document): () => void {
  const onLook = (): void => {
    if (page.visibilityState === 'hidden') rest();
    else wake();
  };
  for (const gesture of GESTURES) page.addEventListener(gesture, wake, QUIETLY);
  page.addEventListener('visibilitychange', onLook);
  return () => {
    for (const gesture of GESTURES) page.removeEventListener(gesture, wake, QUIETLY);
    page.removeEventListener('visibilitychange', onLook);
  };
}
