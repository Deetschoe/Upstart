/**
 * How the screens of the phone come and go: out of their icon and back into it, and past each
 * other sideways.
 *
 * Only transforms and opacity, which the browser moves without laying the page out again, and
 * nothing at all for somebody who has asked their computer to keep still. Whatever is moving can
 * be used already, and whatever is leaving cannot be used any more, so nobody waits for any of it.
 */

export const GROW_MS = 300;
const SHRINK_MS = 230;
const SLIDE_MS = 250;
/** Goes fast at once and settles late, a little past its end, as something with weight does. */
const SPRING = 'cubic-bezier(.22,1.12,.36,1)';
const SETTLE = 'cubic-bezier(.2,.85,.25,1)';

export function isCalm(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

type Moves = Pick<HTMLElement, 'animate'>;
const canMove = (node: HTMLElement): node is HTMLElement & Moves => 'animate' in node && !isCalm();

/** `box` as it has to be moved and squeezed to lie exactly on `onto`. */
export function squeezedOnto(box: DOMRectReadOnly, onto: DOMRectReadOnly): string {
  const [wide, high] = [onto.width / Math.max(1, box.width), onto.height / Math.max(1, box.height)];
  const x = onto.left + onto.width / 2 - box.left - box.width / 2;
  const y = onto.top + onto.height / 2 - box.top - box.height / 2;
  return `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${wide.toFixed(4)},${high.toFixed(4)})`;
}

/** The app grows out of its icon. `cover` is its colour, which clears as the app comes up. */
export function growFrom(
  box: HTMLElement,
  cover: HTMLElement,
  tile: HTMLElement | null,
  done: () => void,
): void {
  if (tile === null || !canMove(box)) {
    done();
    return;
  }
  const from = squeezedOnto(box.getBoundingClientRect(), tile.getBoundingClientRect());
  box
    .animate([{ transform: from }, { transform: 'none' }], { duration: GROW_MS, easing: SETTLE })
    .addEventListener('finish', done);
  cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: GROW_MS * 0.7, easing: 'ease-out' });
}

/** And goes back into it. `done` is when nothing is left of it. */
export function shrinkInto(
  box: HTMLElement,
  cover: HTMLElement,
  tile: HTMLElement | null,
  done: () => void,
): void {
  if (tile === null || !canMove(box)) {
    done();
    return;
  }
  const to = squeezedOnto(box.getBoundingClientRect(), tile.getBoundingClientRect());
  cover.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: SHRINK_MS * 0.6,
    easing: 'ease-out',
    fill: 'forwards',
  });
  box
    .animate(
      [
        { transform: 'none', opacity: 1 },
        { opacity: 1, offset: 0.7 },
        { transform: to, opacity: 0 },
      ],
      { duration: SHRINK_MS, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'forwards' },
    )
    .addEventListener('finish', done);
}

/** One screen after the other, as if they lay side by side. */
export function slidePast(
  coming: HTMLElement,
  going: HTMLElement | null,
  step: number,
  done: () => void,
): void {
  if (!canMove(coming)) {
    done();
    return;
  }
  const timing = { duration: SLIDE_MS, easing: SETTLE };
  const side = step < 0 ? -100 : 100;
  coming.animate([{ transform: `translateX(${String(side)}%)` }, { transform: 'none' }], timing);
  if (going === null) {
    done();
    return;
  }
  going
    .animate([{ transform: 'none' }, { transform: `translateX(${String(-side)}%)` }], {
      ...timing,
      fill: 'forwards',
    })
    .addEventListener('finish', done);
}

/** Something small that has just come up: a badge, a stamp, a heart. */
export function popIn(node: HTMLElement): void {
  if (!canMove(node)) return;
  node.animate([{ transform: 'scale(.3)', opacity: 0 }, { transform: 'none' }], {
    duration: 260,
    easing: SPRING,
  });
}

/** No. */
export function shake(node: HTMLElement): void {
  if (!canMove(node)) return;
  const to = (x: number): Keyframe => ({ transform: `translateX(${String(x)}px)` });
  node.animate([to(0), to(-7), to(6), to(-4), to(2), to(0)], { duration: 260 });
}
