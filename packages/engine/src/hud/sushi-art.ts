/** Drawings of what the sushi shop sells, in the same ink as everything else in `item-art.ts`. */

import type { SushiKind } from '../places/sushi/kinds.js';

const BOARD =
  '<path d="M4 34h40v4H4z" fill="#e8bf86"/><path d="M9 38v4h5v-4M34 38v4h5v-4" fill="#b9814a"/>';

/** One slab over one pillow of rice, for a pair of them. */
const nigiri = (x: number, y: number, over: string, line: string): string =>
  `<g transform="translate(${String(x)} ${String(y)})">` +
  '<rect x="2" y="8" width="19" height="9" rx="4.500" fill="#fffaf0"/>' +
  `<path d="M0 10C1 3 7 0 12 0s11 3 12 9c-2 2-4 1-6 1H5c-2 0-3 1-5 0z" fill="${over}"/>` +
  `<path d="M8 2l-3 6M13 1.500l-3 7M18 2.500l-3 6" stroke="${line}" stroke-width="2"/>` +
  '<path d="M0 10C1 3 7 0 12 0s11 3 12 9c-2 2-4 1-6 1H5c-2 0-3 1-5 0z"/></g>';

/** The face of a cut roll with the rice outside. */
const round = (x: number, y: number, over: string, heart: string): string =>
  `<circle cx="${String(x)}" cy="${String(y)}" r="7.500" fill="#fffaf0"/>` +
  `<path d="M${String(x - 7.5)} ${String(y)}a7.500 7.500 0 0 1 15 0c-4-3-11-3-15 0z" fill="${over}"/>` +
  `<circle cx="${String(x)}" cy="${String(y + 1.5)}" r="3.400" fill="${heart}" stroke-width="2"/>`;

export const SUSHI_SHAPES: Readonly<Record<SushiKind | 'sushi', string>> = Object.freeze({
  /** In the bag it is one of each, whatever was bought. */
  sushi:
    BOARD +
    nigiri(3, 17, '#ff8a4c', '#ffd2ae') +
    round(35, 26, '#9ccb4c', '#ff8a4c') +
    '<path d="M30 4L12 15M36 6L15 17" stroke="#b92f2a" stroke-width="2.4"/>',
  'salmon-nigiri':
    BOARD + nigiri(4, 7, '#ff8a4c', '#ffd2ae') + nigiri(19, 17, '#ff8a4c', '#ffd2ae'),
  'tuna-nigiri': BOARD + nigiri(4, 7, '#d63a4c', '#f3919a') + nigiri(19, 17, '#d63a4c', '#f3919a'),
  tamago:
    BOARD +
    '<rect x="8" y="23" width="32" height="11" rx="5" fill="#fffaf0"/>' +
    '<path d="M6 14h36v11H6z" fill="#ffcf4a"/><path d="M6 18h36M6 21.500h36" stroke="#e9a02c" stroke-width="1.300"/>' +
    '<path d="M20 13.500h8V34h-8z" fill="#26382f"/><path d="M6 14h36v11H6z"/>',
  uni:
    BOARD +
    '<path d="M9 19h30v11c0 3-6 4-15 4S9 33 9 30z" fill="#26382f"/>' +
    '<ellipse cx="24" cy="19" rx="15" ry="5" fill="#fffaf0"/>' +
    '<path d="M12 18c1-6 6-6 7-2 1-7 8-7 9-1 2-5 8-4 8 3-4 5-20 5-24 0z" fill="#f59a23"/>' +
    '<path d="M15 16.500v2M23 13v4M31.500 15v3" stroke="#ffd98a" stroke-width="1.800"/>',
  'hand-roll':
    '<path d="M11 16h26L22 44z" fill="#26382f"/><path d="M15 22l7 19 4-8" stroke="#4d6a5b" stroke-width="1.600"/>' +
    '<path d="M29 17l7-12 3 2-5 11z" fill="#7fc56b"/><circle cx="17" cy="13" r="5" fill="#ff8a4c"/>' +
    '<circle cx="25" cy="10" r="5" fill="#d63a4c"/><circle cx="31" cy="14" r="4.500" fill="#9ccb4c"/>' +
    '<ellipse cx="24" cy="17" rx="13" ry="3.800" fill="#fffaf0"/>',
  'rainbow-roll':
    BOARD +
    round(33, 15, '#ffd75e', '#7fc56b') +
    round(23, 15, '#9ccb4c', '#ff8a4c') +
    round(12, 26, '#d63a4c', '#7fc56b') +
    round(24, 26, '#ff8a4c', '#9ccb4c') +
    round(36, 26, '#f7c6bf', '#7fc56b'),
  'dragon-roll':
    BOARD +
    '<path d="M38 27c-5 0-5-13-12-13S18 29 11 28s-6-9-2-13c4-4 9 0 7 4 4-10 16-15 23-6 4 5 6 14-1 14z" fill="#8bc04a"/>' +
    '<path d="M22 12l3 6M29 9.500l1 6M36 12l-2 5M40 19l-5 2M17 20l4 4" stroke="#4f8c36" stroke-width="2"/>' +
    '<path d="M8 15L3 9M12 13l-1-7" stroke="#ff6a3a" stroke-width="2.600"/><circle cx="10.500" cy="18.500" r="1.700" fill="#ff6a2a"/>' +
    '<path d="M38 27c-5 0-5-13-12-13S18 29 11 28s-6-9-2-13c4-4 9 0 7 4 4-10 16-15 23-6 4 5 6 14-1 14z"/>',
  'sushi-boat':
    '<path d="M35 6v20" stroke-width="2.400"/><path d="M27 7h15v13H27z" fill="#fffaf0"/><circle cx="34.500" cy="13.500" r="3.800" fill="#d8462f" stroke="none"/>' +
    '<rect x="8" y="20" width="9" height="8" rx="3" fill="#ff8a4c"/><rect x="17" y="18" width="9" height="10" rx="3" fill="#ffcf4a"/>' +
    '<circle cx="30" cy="24" r="4.500" fill="#d63a4c"/><path d="M2 21c4 4 9 6 22 6s18-2 22-6c0 11-6 18-13 18H15C8 39 2 32 2 21z" fill="#e8bf86"/>' +
    '<path d="M6 31h36" stroke="#b92f2a" stroke-width="2.200"/><path d="M2 21c4 4 9 6 22 6s18-2 22-6c0 11-6 18-13 18H15C8 39 2 32 2 21z"/>',
});
