/**
 * A drawing of everything that fits in the bag, for the hotbar, the bag and the shops.
 *
 * Drawings are used as background pictures rather than as elements: a cell stays one element to
 * click, to drag and to test, and the browser keeps one decoded copy of each.
 */

import type { ItemKind } from '../gameplay/inventory.js';
import type { Scoop } from '../places/eateries/flavours.js';
import type { SushiKind } from '../places/sushi/kinds.js';
import { FOOD_SHAPES, type Baked } from './food-art.js';
import { SCOOP_SHAPES } from './scoop-art.js';
import { SUSHI_SHAPES } from './sushi-art.js';

const INK = '#1a2130';

/** Under the drawing: enough of a tint on the paper to tell two boxes apart from the corner of an eye. */
export const ITEM_TINT: Readonly<Record<ItemKind, string>> = Object.freeze({
  food: '#dcebcf',
  drink: '#f6e2b8',
  building: '#d5e0ea',
  laptop: '#dbe0e8',
  coffee: '#ead9c8',
  boardingPass: '#cfe5ec',
  sushi: '#d3dcf1',
});

/**
 * Food is one thing in the bag, but nobody sells a bun with a picture of a burrito on it. The phone
 * is on the bar and never in the bag.
 */
export type Drawing = ItemKind | SushiKind | 'bun' | 'toast' | 'chips' | 'phone' | Baked | Scoop;

const SHAPES: Readonly<Record<Drawing, string>> = Object.freeze({
  ...SUSHI_SHAPES,
  ...SCOOP_SHAPES,
  food:
    '<g transform="rotate(-38 24 24)"><rect x="6" y="15" width="36" height="18" rx="9" fill="#e9c48c"/>' +
    '<path d="M33 15h0a9 9 0 0 1 0 18h-3V15z" fill="#f4dcae"/><circle cx="37" cy="21" r="2" fill="#5ea24c"/>' +
    '<circle cx="38" cy="26" r="1.8" fill="#d4513a"/><circle cx="34" cy="28" r="1.6" fill="#7a4424"/>' +
    '<path d="M15 15h13v18H15a9 9 0 0 1 0-18z" fill="#dfe4ea"/><path d="M12 18l6 4-5 4 6 5M22 15l-3 6 5 5-4 7" stroke="#9aa5b3" stroke-width="1.5"/>' +
    '<rect x="6" y="15" width="36" height="18" rx="9"/></g>',
  drink:
    '<path d="M16 9h16l2 5v22l-2 4H16l-2-4V14z" fill="#e2574c"/><path d="M14 19h20v11H14z" fill="#f8f2df"/>' +
    '<path d="M16 9h16l2 5H14z" fill="#cfd6dd"/><path d="M14 27c5-6 9 4 20-4v7H14z" fill="#f0a24b"/>' +
    '<path d="M18 14v22" stroke="#fff" stroke-opacity=".55" stroke-width="2"/><path d="M16 9h16l2 5v22l-2 4H16l-2-4V14z"/>' +
    '<path d="M22 11h5"/>',
  building:
    '<path d="M9 22L24 9l15 13v18H9z" fill="#4d8fc7"/><path d="M6 23L24 7l18 16-3 3L24 13 9 26z" fill="#e2574c"/>' +
    '<rect x="20" y="29" width="8" height="11" fill="#7b5234"/><rect x="12.500" y="26" width="5" height="6" fill="#ffe9a8"/>' +
    '<rect x="30.500" y="26" width="5" height="6" fill="#ffe9a8"/><path d="M9 26v14h30V26M6 23L24 7l18 16-3 3L24 13 9 26z"/>',
  laptop:
    '<rect x="10" y="10" width="28" height="20" rx="2.500" fill="#c9d0d8"/><rect x="12.500" y="12.500" width="23" height="15" fill="#17202e"/>' +
    '<path d="M15 16h7M17 19h9M17 22h5" stroke="#5ec27a" stroke-width="1.800"/><path d="M28 16h4M29 22h3" stroke="#f0a24b" stroke-width="1.800"/>' +
    '<path d="M6 32h36l-2 6H8z" fill="#e3e7ec"/><path d="M20 35h8" stroke="#9aa5b3"/>' +
    '<rect x="10" y="10" width="28" height="20" rx="2.500"/><path d="M6 32h36l-2 6H8z"/>',
  coffee:
    '<path d="M14 17h20l-2.500 24h-15z" fill="#f6f1e4"/><path d="M13.500 23h21l-1.200 10H14.700z" fill="#b57a45"/>' +
    '<path d="M12 12h24l1 5H11z" fill="#3f2d25"/><path d="M15 9h18l1 3H14z" fill="#57402f"/>' +
    '<path d="M24 25.500c-3-2.500-5.500 1-3 3 1 1 2 1.600 3 2.500 1-.9 2-1.500 3-2.500 2.500-2 0-5.500-3-3z" fill="#f6f1e4" stroke="none"/>' +
    '<path d="M14 17h20l-2.500 24h-15zM12 12h24l1 5H11zM15 9h18l1 3H14z"/>',
  boardingPass:
    '<g transform="rotate(-10 24 24)"><path d="M5 14h38v7a3 3 0 0 0 0 6v7H5v-7a3 3 0 0 0 0-6z" fill="#f8f2df"/>' +
    '<path d="M5 14h38v5H5z" fill="#3c6fb8"/><path d="M33 20v13" stroke-dasharray="2 2"/>' +
    '<path d="M10 29l5-1 5-6 2 .5-2 5 5-1 1.500-2 1.500.4-1 3-1 2.800-1.500.3-.6-2-5 1.300-7.500 1.200z" fill="#3c6fb8" stroke="none"/>' +
    '<path d="M36.500 23v7M39 23v7" stroke-width="1.600"/><path d="M5 14h38v7a3 3 0 0 0 0 6v7H5v-7a3 3 0 0 0 0-6z"/></g>',
  bun:
    '<path d="M6 29c0-11 8-17 18-17s18 6 18 17c0 5-4 8-18 8S6 34 6 29z" fill="#d99548"/>' +
    '<path d="M24 31c-7 0-10-3-10-7s5-7 10-7 9 3 9 6-4 5-8 5-5-2-5-4 2-3 5-3" stroke="#8a4a1e" stroke-width="2.600"/>' +
    '<path d="M13 19l1.500 1M34 18l-1 1.500M37 26l-2 .4M18 34l1-1.500M30 34l-.6-1.700" stroke="#fff6e2" stroke-width="2.200"/>' +
    '<path d="M6 29c0-11 8-17 18-17s18 6 18 17c0 5-4 8-18 8S6 34 6 29z"/>',
  toast:
    '<path d="M10 20c-4-3-3-10 4-10h20c7 0 8 7 4 10v18H10z" fill="#c98a4b"/>' +
    '<path d="M14 20c-3-2-2-6 2-6h16c4 0 5 4 2 6v14H14z" fill="#9cc45f" stroke="none"/>' +
    '<path d="M17 19l14 4M16 25l15 4M18 31l10 1" stroke="#c9e08e" stroke-width="2.400"/>' +
    '<circle cx="22" cy="18" r="1.300" fill="#d4513a" stroke="none"/><circle cx="28" cy="27" r="1.300" fill="#d4513a" stroke="none"/>' +
    '<path d="M10 20c-4-3-3-10 4-10h20c7 0 8 7 4 10v18H10z"/>',
  chips:
    '<path d="M12 8h24l-2 5 2 27H12l2-27z" fill="#e8b23a"/><path d="M13 20h22l.6 11H12.600z" fill="#c23b32"/>' +
    '<path d="M17 29c1-6 7-8 13-5-1 6-8 8-13 5z" fill="#f8dc8c"/><path d="M12 8h24l-2 5 2 27H12l2-27zM14 13h20"/>',
  phone:
    '<g transform="rotate(8 24 24)"><rect x="13" y="5" width="22" height="38" rx="4.500" fill="#2f3b50"/>' +
    '<rect x="16" y="10" width="16" height="27" rx="1.500" fill="#f8f2df" stroke="none"/>' +
    '<rect x="18" y="12.500" width="5.500" height="5.500" rx="1.400" fill="#e2574c" stroke="none"/>' +
    '<rect x="24.800" y="12.500" width="5.500" height="5.500" rx="1.400" fill="#5ea24c" stroke="none"/>' +
    '<rect x="18" y="19.500" width="5.500" height="5.500" rx="1.400" fill="#f0a24b" stroke="none"/>' +
    '<rect x="24.800" y="19.500" width="5.500" height="5.500" rx="1.400" fill="#4d8fc7" stroke="none"/>' +
    '<path d="M18.500 29h11M18.500 33h7" stroke="#9aa5b3" stroke-width="2"/>' +
    '<path d="M22 7.500h4" stroke="#9aa5b3" stroke-width="1.500"/>' +
    '<rect x="13" y="5" width="22" height="38" rx="4.500"/></g>',
  ...FOOD_SHAPES,
});

/** An `<svg>` as text, for a caller that wants the drawing rather than a background. */
export function itemSvg(kind: Drawing): string {
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none" ' +
    `stroke="${INK}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">` +
    `${SHAPES[kind]}</svg>`
  );
}

const pictures = new Map<Drawing, string>();

/** The same as a CSS `background-image`. */
export function itemPicture(kind: Drawing): string {
  const known = pictures.get(kind);
  if (known !== undefined) return known;
  const made = `url("data:image/svg+xml,${encodeURIComponent(itemSvg(kind))}")`;
  pictures.set(kind, made);
  return made;
}
