/**
 * The phone, at the end of the item bar.
 *
 * It looks like the slots beside it and is not one of them: nothing can be put in it, and it is
 * the only one that is a button, for a player whose pointer is free. The bar gives it the look of
 * a slot, so that the two cannot come apart; only what is on top of it is drawn here.
 */

import { itemPicture } from './item-art.js';

export interface PhoneTileState {
  /** What is printed on the key or the button that opens it now. */
  readonly key: string;
  /** That button has to be held down. */
  readonly isHeld: boolean;
  /** Something on it has not been read. */
  readonly isNew: boolean;
  /** Lit, like the slot whose item is in hand. */
  readonly isInHand: boolean;
}

export interface PhoneTileOptions {
  /** The style of a slot, and the two rings it can have. */
  readonly style: string;
  readonly ringInHand: string;
  readonly ringWaiting: string;
  readonly onOpen: () => void;
}

export interface PhoneTile {
  readonly element: HTMLElement;
  update(state: PhoneTileState): void;
}

/** With the bar's own gap, enough to read as "and this" rather than as an eighth slot. */
const GAP_PX = 8;
const TINT = 'rgba(214,196,150,0.45)';

const TILE_STYLE = [
  'position:relative',
  'flex:none',
  `margin-left:${String(GAP_PX)}px`,
  'padding:0',
  'border:0',
  'pointer-events:auto',
  'cursor:pointer',
  `background-color:${TINT}`,
  `background-image:${itemPicture('phone')}`,
].join(';');

const KEY_STYLE = [
  'position:absolute',
  'left:50%',
  'bottom:-7px',
  'transform:translateX(-50%)',
  'box-sizing:border-box',
  'min-width:17px',
  'height:16px',
  'padding:0 4px',
  'border-radius:4px',
  'background:#1a2130',
  'color:#f7f0df',
  'font:700 11px/16px ui-sans-serif,system-ui,-apple-system,sans-serif',
  'letter-spacing:0',
  'text-align:center',
  'text-shadow:none',
  'white-space:nowrap',
].join(';');
/** A line under the cap: down, and kept down. */
const HELD_RING = '0 2.5px 0 #f7f0df';

const DOT_STYLE = [
  'position:absolute',
  'top:-4px',
  'right:-4px',
  'width:12px',
  'height:12px',
  'border-radius:50%',
  'background:#d4513a',
  'box-shadow:0 0 0 2px #f7f0df',
].join(';');

export function createPhoneTile(options: PhoneTileOptions): PhoneTile {
  const tile = document.createElement('button');
  tile.type = 'button';
  // Reached with its own key, and a tile that took the focus would take Space from the jump.
  tile.tabIndex = -1;
  tile.style.cssText = `${options.style};${TILE_STYLE}`;
  tile.addEventListener('mousedown', (event) => {
    event.preventDefault();
  });
  tile.addEventListener('click', () => {
    options.onOpen();
  });
  const cap = document.createElement('span');
  cap.style.cssText = KEY_STYLE;
  cap.setAttribute('aria-hidden', 'true');
  const dot = document.createElement('span');
  dot.style.cssText = `${DOT_STYLE};display:none`;
  tile.append(cap, dot);

  // What is on the screen. Asked sixty times a second and different a few times an hour.
  let keyDrawn = '';
  let isHeldDrawn: boolean | null = null;
  let isNewDrawn: boolean | null = null;
  let isInHandDrawn: boolean | null = null;

  return {
    element: tile,
    update({ key, isHeld, isNew, isInHand }): void {
      if (key !== keyDrawn) {
        keyDrawn = key;
        cap.textContent = key;
      }
      if (isHeld !== isHeldDrawn) {
        isHeldDrawn = isHeld;
        cap.style.boxShadow = isHeld ? HELD_RING : 'none';
      }
      if (isNew !== isNewDrawn) {
        isNewDrawn = isNew;
        dot.style.display = isNew ? 'block' : 'none';
        tile.setAttribute('aria-label', isNew ? 'Phone, something new' : 'Phone');
      }
      if (isInHand !== isInHandDrawn) {
        isInHandDrawn = isInHand;
        tile.style.boxShadow = isInHand ? options.ringInHand : options.ringWaiting;
      }
    },
  };
}
