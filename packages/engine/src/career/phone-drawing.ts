/**
 * The hand that holds the phone.
 *
 * It is drawn the way the icons are, flat colour and one dark line, so that the phone is
 * printed on the same paper as everything else and costs the renderer nothing.
 */

import { INK, PAPER } from '../ui/paper.js';

const LINE = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;

const drawing = (box: string, inside: string): string =>
  `<svg viewBox="${box}" preserveAspectRatio="none" aria-hidden="true" focusable="false">${inside}</svg>`;

/** The size the hand was drawn for: the phone upright, in its own pixels. */
const UPRIGHT = '0 0 344 640';
/** Lying on its side. */
const ASIDE = '0 0 900 560';

/** A sleeve, a wrist and the ball of the thumb, all of them behind the phone. */
export function palmDrawing(skin: string): string {
  return drawing(
    UPRIGHT,
    `<path d="M196 640C250 604 330 480 344 372C392 396 414 470 402 556C398 600 420 660 452 730L214 730Z" fill="${skin}" ${LINE}/>
<path d="M206 706C290 690 380 684 462 692L500 800L196 800Z" fill="${INK}" stroke="${PAPER}" stroke-width="3"/>`,
  );
}

/** Four fingertips round the far edge and the thumb along the near one, in front of the case. */
export function fingersDrawing(skin: string): string {
  const tips = [352, 402, 452, 499]
    .map(
      (y, at) =>
        `<path d="M-19 ${String(y + 4)}C-20 ${String(y - 13)} 6 ${String(y - 16)} 13 ${String(y - 3)}C18 ${String(y + 9)} 15 ${String(y + 24 - at)} 6 ${String(y + 30 - at)}C-6 ${String(y + 36 - at)} -18 ${String(y + 26 - at)} -19 ${String(y + 4)}Z" fill="${skin}" ${LINE}/>`,
    )
    .join('');
  return drawing(
    UPRIGHT,
    `${tips}<path d="M396 470C398 424 372 366 354 322C347 303 326 306 328 330C331 366 338 398 336 432C335 462 352 500 372 528" fill="${skin}" ${LINE}/>
<path d="M334 322C338 314 345 314 349 322C351 329 351 335 349 339C343 341 338 340 334 337C332 332 332 327 334 322Z" fill="#fff" fill-opacity=".42"/>`,
  );
}

/** Two thumbs, one at each end, for a phone held up in front of the eyes. */
export function thumbsDrawing(skin: string): string {
  const thumb = `<path d="M-34 600C-40 540 -30 480 -8 452C6 434 26 446 20 470C12 502 22 540 40 600Z" fill="${skin}" ${LINE}/><path d="M0 456C6 449 14 453 13 463C11 472 9 478 5 482C-1 480 -5 476 -6 471C-5 465 -3 460 0 456Z" fill="#fff" fill-opacity=".42"/>`;
  return drawing(ASIDE, `${thumb}<g transform="translate(900 0) scale(-1 1)">${thumb}</g>`);
}
