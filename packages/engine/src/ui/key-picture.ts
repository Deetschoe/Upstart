/**
 * A key or a button as it looks under the thumb.
 *
 * The four face buttons of a PlayStation pad are symbols in four colours, and nobody who holds one
 * thinks of them as words. The symbols and their colours come from `input/gamepad.ts`, and each is
 * readable on the dark cap.
 *
 * For fingers it is the button on the glass itself, and pressing it here does the same: it carries
 * the name of what it does in `data-do`, which `ui/touch-controls.ts` listens for.
 *
 * Every key the game draws outside the places' own panels comes from here, so that the look of a
 * key is changed in one place.
 */

import { faceSymbolColour } from '../input/gamepad.js';
import { iconMarkup } from './icons.js';
import { touchKey } from './touch-labels.js';

/** What is printed on the cap. `colour` is set for the four face buttons. */
export function keyFace(key: string): { readonly text: string; readonly colour: string | null } {
  return { text: key, colour: faceSymbolColour(key) ?? null };
}

/** The cap. `isHeld` marks one that is held down rather than pressed. Style: `addPaperStyle`. */
export function keyPicture(key: string, isHeld = false): HTMLElement {
  const { text, colour } = keyFace(key);
  const cap = document.createElement('span');
  cap.className = 'up-key';
  const touch = touchKey(key);
  if (touch !== null) {
    cap.dataset['touch'] = '';
    if (touch.icon !== null) cap.innerHTML = iconMarkup(touch.icon, 24);
    if (touch.button !== null) cap.dataset['do'] = touch.button;
    if (isHeld) cap.dataset['hold'] = '';
    return cap;
  }
  cap.textContent = text;
  if (colour !== null) {
    cap.dataset['face'] = '';
    cap.style.color = colour;
  }
  if (isHeld) cap.dataset['hold'] = '';
  return cap;
}
