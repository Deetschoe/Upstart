/**
 * What the game's own signs are made of.
 *
 * A Muni transfer is a slip of off-white paper with one dark ink, a stub to tear off and a time
 * punched into it; a street sign here is a white enamel plate with a dark line just inside its
 * edge. Everything that belongs to the game and not to a computer in it is one of the two: the
 * card at the top left, the keys, the choices on the first screen, the phone's pages. Light on a
 * street that is mostly dark at the edges, so nothing needs a shadow or a blur to be read.
 *
 * ## A panel under a finger
 *
 * One way for every panel, so that they close, scroll and fit alike on a phone. All of it waits for
 * `html[data-touch]` (`input/touch-mode.ts`), so nothing changes for a mouse.
 * - {@link closeButton}: the way out, 44 px, the drawn cross, in the flow of a head row. With
 *   `'screen'` it sits in the top right corner of a layer that fills the glass, inside the notch's
 *   margin; with `'box'` in the corner of the nearest positioned box.
 * - `up-scroll` on what scrolls: it scrolls alone, and the page under it stays where it is.
 * - `up-fit` on the box: never larger than the glass less the notch and the home bar.
 * - `up-safe` on a layer that fills the glass: its padding keeps clear of both.
 * - `up-tap` on whatever is pressed and smaller than a fingertip: 44 px at least.
 * - `var(--sa-t)`, `--sa-r`, `--sa-b`, `--sa-l` are the safe areas, and `var(--kb)` is how much of
 *   the bottom the phone's keyboard covers: `bottom:calc(8px + var(--kb))` keeps a line above it.
 */

import { iconMarkup } from './icons.js';

/**
 * The ground of every panel, menu, card and sign. This and the shade under it are the one place to
 * make all of them warmer, cooler or darker: the veil and the wells below are mixed from the two.
 */
export const PAPER = '#fcfaf5';
/** For the part of a slip that is torn off, and for whatever is pressed. */
export const PAPER_SHADE = '#ece8de';
export const INK = '#17233a';
/** The second colour of anything written small. 7:1 on paper. */
export const INK_SOFT = '#4a556b';
/** The bridge, for what matters now. 5.8:1 on paper, and paper on it the same. */
export const BRIDGE = '#b23a24';
/** Paid, open, done, and the button that goes on. 6.3:1 on paper. */
export const PARK = '#1d6a47';
/** Round whatever the stick or the keys stand on. Over 3:1 on paper, on ink and on the street. */
export const FOCUS = '#d45812';
/** The day on the little dial, and the night. */
export const DAY_SKY = '#a8d3ea';
export const NIGHT_SKY = '#23304f';
/** The green and the red of the page, light enough for letters that stand on the street itself. */
export const ON_STREET_GOOD = '#a5e3b4';
export const ON_STREET_BAD = '#ffb08c';
/** Tight for the edge of a letter, wide for a bright sky behind a whole line. */
export const ON_STREET_SHADOW = '0 1px 2px rgba(8,12,20,.9),0 0 7px rgba(8,12,20,.55)';

function mixed(hex: string, alpha: number): string {
  const [r, g, b] = [1, 3, 5].map((at) => String(parseInt(hex.slice(at, at + 2), 16)));
  return `rgba(${r!},${g!},${b!},${String(alpha)})`;
}

/** Paper that something shows through: 0 is clear, 1 is paper. */
export function paperVeil(alpha: number): string {
  return mixed(PAPER, alpha);
}

export function inkVeil(alpha: number): string {
  return mixed(INK, alpha);
}

/** Over the street while a menu is up: the fog that comes in. Ink on it is over 7:1 at night. */
export const FOG = paperVeil(0.88);
/** Behind a panel that leaves the street to be seen. Nothing is written on it. */
export const MIST = paperVeil(0.34);
/** A choice on a panel that is not the one taken, and the same under the mouse. */
export const WELL = inkVeil(0.07);
export const WELL_OVER = inkVeil(0.13);
/** Between one row and the next. */
export const HAIR = inkVeil(0.16);

const FONT = "ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif";

/** The plate: paper, a thin dark edge, and the line inside it that every street sign has. */
export const PLATE = `background:${PAPER};color:${INK};border-radius:7px;box-shadow:0 0 0 1.5px ${INK},inset 0 0 0 3px ${PAPER},inset 0 0 0 4px rgba(23,35,58,.5)`;

const STYLE_ID = 'upstart-paper-style';

const STYLE = `
.up-icon{display:inline-grid;place-items:center;flex:none;line-height:0}
.up-icon svg{display:block}
.up-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.up-key{display:inline-grid;place-items:center;flex:none;min-width:28px;height:28px;padding:0 7px;border-radius:6px;background:${INK};color:#fff;font:650 14px/1 ${FONT};white-space:nowrap;box-shadow:inset 0 -3px 0 rgba(0,0,0,.35)}
.up-key[data-face]{width:28px;padding:0;font-size:17px;border-radius:50%}
.up-gauge{display:inline-block;flex:none;width:72px;height:10px;border-radius:3px;background:rgba(23,35,58,.16);box-shadow:inset 0 0 0 1.5px ${INK};overflow:hidden}
.up-gauge i{display:block;height:100%;background:${BRIDGE};transform-origin:left}
.up-key[data-hold]{box-shadow:inset 0 -3px 0 #ffb347}
.up-sounding{color:${BRIDGE}}
.up-sounding svg{overflow:visible;animation:up-toot .13s linear infinite}
.up-sounding path:nth-child(n+2){animation:up-wave .42s ease-out infinite}
.up-sounding path:nth-child(3){animation-delay:.12s}
@keyframes up-toot{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(4deg) scale(1.06)}}
@keyframes up-wave{0%{opacity:.15}45%{opacity:1}100%{opacity:.15}}
@media (prefers-reduced-motion:reduce){.up-sounding svg,.up-sounding path:nth-child(n+2){animation:none}}
:root{--sa-t:env(safe-area-inset-top,0px);--sa-r:env(safe-area-inset-right,0px);--sa-b:env(safe-area-inset-bottom,0px);--sa-l:env(safe-area-inset-left,0px);--kb:0px}
.up-x{display:none}
[data-touch] .up-x{display:grid;place-items:center;flex:none;box-sizing:border-box;width:44px;height:44px;margin:0;padding:0;border:0;border-radius:50%;background:${PAPER};color:${INK};box-shadow:0 0 0 1.5px ${INK};-webkit-appearance:none;appearance:none;touch-action:manipulation}
[data-touch] .up-x:active{background:${INK};color:${PAPER}}
[data-touch] .up-x[data-at]{position:absolute;z-index:3;top:6px;right:6px}
[data-touch] .up-x[data-at=screen]{top:calc(8px + var(--sa-t));right:calc(10px + var(--sa-r))}
[data-touch] .up-scroll{overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y}
[data-touch] .up-fit{box-sizing:border-box;max-width:calc(100vw - var(--sa-l) - var(--sa-r) - 16px);max-height:calc(100dvh - var(--sa-t) - var(--sa-b) - var(--kb) - 16px)}
[data-touch] .up-safe{box-sizing:border-box;padding:max(8px,var(--sa-t)) max(8px,var(--sa-r)) max(8px,var(--sa-b)) max(8px,var(--sa-l))}
[data-touch] .up-tap{min-width:44px;min-height:44px}
`;

/** Once a page, however many panels ask for it. */
export function addStyle(id: string, css: string): void {
  if (document.getElementById(id) !== null) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = css;
  document.head.append(style);
}

/** How much of the page's foot a phone's keyboard covers, in CSS pixels. */
export function keyboardCover(
  pageHeight: number,
  seen: { readonly height: number; readonly offsetTop: number },
): number {
  return Math.max(0, Math.round(pageHeight - seen.height - seen.offsetTop));
}

let isWatchingKeyboard = false;

/** Keeps `--kb` at what the keyboard covers. A browser tells nobody that it is up but this way. */
function watchKeyboard(): void {
  // Not every place a panel is tried out in has a window, and not every browser has this.
  const seen = typeof window === 'undefined' ? null : (window.visualViewport ?? null);
  if (isWatchingKeyboard || seen === null) return;
  isWatchingKeyboard = true;
  const note = (): void => {
    const covered = keyboardCover(window.innerHeight, seen);
    document.documentElement.style.setProperty('--kb', `${String(covered)}px`);
  };
  seen.addEventListener('resize', note);
  seen.addEventListener('scroll', note);
}

export function addPaperStyle(): void {
  addStyle(STYLE_ID, STYLE);
  watchKeyboard();
}

/**
 * The way out of a panel for a finger. Nothing is drawn for a mouse, which has `Esc` and whatever
 * the panel already had.
 *
 * @param where Left out, it takes its place in the row it is put into.
 */
export function closeButton(
  run: () => void,
  where?: 'screen' | 'box',
  label = 'Close',
): HTMLButtonElement {
  addPaperStyle();
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'up-x';
  if (where !== undefined) button.dataset['at'] = where;
  // Sounds like going back, and is not where a controller's highlight starts.
  button.dataset['menuBack'] = '';
  button.setAttribute('aria-label', label);
  button.innerHTML = iconMarkup('cross', 22);
  button.addEventListener('click', run);
  return button;
}

/** Words for a screen reader, standing in for a picture. */
export function spoken(text: string): HTMLElement {
  const node = document.createElement('span');
  node.className = 'up-sr';
  node.textContent = text;
  return node;
}
