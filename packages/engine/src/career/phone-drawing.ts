/**
 * The hand that holds the phone, and the picture behind its icons.
 *
 * Both are drawn the way the icons are, flat colour and one dark line, so that the phone is
 * printed on the same paper as everything else and costs the renderer nothing.
 */

import { BRIDGE, DAY_SKY, INK, NIGHT_SKY, PAPER } from '../ui/paper.js';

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

/** The bridge out of the fog, by day or by night. */
export function wallpaper(isNight: boolean): string {
  const [sky, far, near, light] = isNight
    ? [NIGHT_SKY, '#324468', '#1b2640', '#fff3c4']
    : [DAY_SKY, '#8fb7a0', '#4f8064', '#ffd23f'];
  const fog = isNight ? '#5b6b8c' : '#ffffff';
  const tower = (x: number, scale: number): string =>
    `<g transform="translate(${String(x)} 470) scale(${String(scale)})" fill="none" stroke="${BRIDGE}" stroke-width="13"><path d="M-17 0V-236M17 0V-236M-17 -222H17M-17 -168H17M-17 -112H17M-17 -56H17"/></g>`;
  return `<svg viewBox="0 0 326 640" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
<rect width="326" height="640" fill="${sky}"/>
<circle cx="256" cy="150" r="26" fill="${light}" stroke="${INK}" stroke-width="2.5"/>
<path d="M0 452C40 424 88 418 128 436C176 398 240 392 326 420V640H0Z" fill="${far}"/>
<path d="M-10 236C40 372 60 420 82 432M82 240C120 420 220 440 262 300M262 300C290 380 310 410 336 424" fill="none" stroke="${BRIDGE}" stroke-width="5"/>
${tower(82, 1)}${tower(262, 0.72)}
<path d="M-10 452H336" stroke="${BRIDGE}" stroke-width="12"/>
<path d="M0 492C30 470 62 474 84 486C112 466 150 468 172 484C206 464 246 470 268 486C290 474 312 474 326 484V640H0Z" fill="${fog}" fill-opacity=".86"/>
<path d="M0 566C52 532 116 530 168 556C222 528 280 534 326 562V640H0Z" fill="${near}"/>
</svg>`;
}
