/**
 * A key or a button as it looks under the thumb.
 *
 * The four face buttons of a PlayStation pad are symbols in four colours, and nobody who holds one
 * thinks of them as words. The colours are the pad's own hues, lifted until each is readable on
 * the dark cap.
 *
 * Every key the game draws outside the places' own panels comes from here, so that the look of a
 * key is changed in one place.
 */

/** By the name a pad gives the button, and by the symbol itself. */
const FACES: Readonly<Record<string, { readonly symbol: string; readonly colour: string }>> =
  (() => {
    const cross = { symbol: '✕', colour: '#8fb4ff' };
    const circle = { symbol: '○', colour: '#ff8a8a' };
    const square = { symbol: '□', colour: '#f2a3d6' };
    const triangle = { symbol: '△', colour: '#6fe0c0' };
    return Object.freeze({
      Cross: cross,
      Circle: circle,
      Square: square,
      Triangle: triangle,
      '✕': cross,
      '○': circle,
      '□': square,
      '△': triangle,
    });
  })();

/** What is printed on the cap. `colour` is set for the four face buttons. */
export function keyFace(key: string): { readonly text: string; readonly colour: string | null } {
  const face = Object.hasOwn(FACES, key) ? FACES[key] : undefined;
  return face === undefined
    ? { text: key, colour: null }
    : { text: face.symbol, colour: face.colour };
}

/** The cap. `isHeld` marks one that is held down rather than pressed. Style: `addPaperStyle`. */
export function keyPicture(key: string, isHeld = false): HTMLElement {
  const { text, colour } = keyFace(key);
  const cap = document.createElement('span');
  cap.className = 'up-key';
  cap.textContent = text;
  if (colour !== null) {
    cap.dataset['face'] = '';
    cap.style.color = colour;
  }
  if (isHeld) cap.dataset['hold'] = '';
  return cap;
}
