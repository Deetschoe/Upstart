/**
 * What is on the board, in the pot and on the plate, drawn as `hud/item-art.ts` draws: an ink line
 * and flat colours. Everything on the stove is seen from above.
 */

import type { CookingStep, Dish } from './cooking.js';

const INK = '#1a2130';
/** For the pictures that fill the panel, in their own units. */
export const SCENE = Object.freeze({ wide: 320, high: 220 });

interface Thing {
  /** Whole, in a box of 48. */
  readonly whole: string;
  /** A slice of it: the rim, the inside and what is in the middle. */
  readonly slice: readonly [string, string, string];
}

const egg = '<path d="M24 8c8 0 13 12 13 19a13 13 0 0 1-26 0c0-7 5-19 13-19z" fill="#f6e3c5"/><path d="M18 17c1-3 3-4 5-5" stroke="#fff8ea" stroke-width="2.6"/>'; // prettier-ignore
const THINGS_OF: Readonly<Record<Dish, readonly [Thing, Thing, Thing]>> = Object.freeze({
  curry: [
    {
      whole:
        '<path d="M33 13c5 4 5 8 1 13L15 42c-3 2-5 0-3-4l12-22c3-5 6-5 9-3z" fill="#ee8a2f"/><path d="M33 13c-1-5 1-8 4-10M35 14c3-4 6-4 9-3M34 13c1-4 4-6 8-7" stroke="#4c9a4a" stroke-width="3"/><path d="M21 27l5 3M17 34l4 2" stroke="#b95d17"/>',
      slice: ['#d9701c', '#f6a14b', '#f9c27f'],
    },
    {
      whole:
        '<path d="M24 11c-3 4-15 7-15 18 0 8 7 12 15 12s15-4 15-12c0-11-12-14-15-18z" fill="#b8567c"/><path d="M24 11c-1-3-1-5 0-8M24 12c-5 7-7 12-7 17 0 5 3 9 7 12M24 12c5 7 7 12 7 17 0 5-3 9-7 12" stroke="#7d2f52"/>',
      slice: ['#a2466c', '#f3dbe6', '#d99ab7'],
    },
    {
      whole:
        '<path d="M31 11c7 4 6 13-1 20-6 6-13 9-21 10 7-5 11-10 13-17 2-8 4-14 9-13z" fill="#d7372c"/><path d="M31 12c0-4 2-6 6-7" stroke="#4c9a4a" stroke-width="3.4"/><path d="M29 17c2 3 1 7-2 11" stroke="#f4867a" stroke-width="2.4"/>',
      slice: ['#c22b22', '#f1a296', '#f6e4b4'],
    },
  ],
  ramen: [
    { whole: egg, slice: ['#e6d3b4', '#fffaf0', '#f3a52c'] },
    {
      whole:
        '<path d="M10 40l5 4 13-20-5-4z" fill="#f4f1dd"/><path d="M23 20l5 4L43 6l-9 5 1-8z" fill="#5fae57"/><path d="M12 37l11-15M27 21l6-9" stroke="#8cc27f"/>',
      slice: ['#4f9d49', '#cfe8b9', '#f7f7e4'],
    },
    {
      whole:
        '<path d="M19 26h10l2 13c0 4-14 4-14 0z" fill="#efe0c4"/><path d="M6 26C6 15 14 8 24 8s18 7 18 18c0 3-36 3-36 0z" fill="#a9714a"/><path d="M15 17l2 1M24 13l2 1M32 18l2 1" stroke="#dcb48f" stroke-width="3"/>',
      slice: ['#8f5b38', '#f0e2c9', '#d7bd98'],
    },
  ],
  pancakes: [
    {
      whole:
        '<path d="M24 14c10-3 15 2 14 9-1 8-8 17-14 19-6-2-13-11-14-19-1-7 4-12 14-9z" fill="#e0433f"/><path d="M24 15l-8-5 6 1 2-6 2 6 6-1z" fill="#5fae57"/><path d="M18 24h1M27 22h1M23 31h1M31 27h1M28 35h1" stroke="#f9d27a" stroke-width="2.6"/>',
      slice: ['#c9302d', '#f58a80', '#fbe0d6'],
    },
    {
      whole:
        '<path d="M8 12c1 15 11 27 29 27 4 0 5-4 2-6C27 31 17 24 14 11c-1-4-6-3-6 1z" fill="#f6cf45"/><path d="M8 12l1-4 4 1" stroke-width="3"/><path d="M12 19c4 9 12 15 22 17" stroke="#c99a1e"/>',
      slice: ['#e8bd3a', '#fdf3cd', '#e2c98d'],
    },
    { whole: egg, slice: ['#e6d3b4', '#fffaf0', '#f3a52c'] },
  ],
  pasta: [
    {
      whole:
        '<path d="M24 13c11-3 17 4 17 13s-8 15-17 15S7 35 7 26s6-16 17-13z" fill="#dd4433"/><path d="M24 14l-7-4M24 14l7-4M24 14V6M24 14l-4 5M24 14l4 5" stroke="#4c9a4a" stroke-width="3"/><path d="M13 24c0-3 1-5 3-6" stroke="#f6a294" stroke-width="2.6"/>',
      slice: ['#c33225', '#f0776a', '#f9d79a'],
    },
    {
      whole:
        '<path d="M24 9c1 7 14 9 14 20 0 8-6 11-14 11s-14-3-14-11C10 18 23 16 24 9z" fill="#f7f1e4"/><path d="M24 9l1-5M24 14c-5 6-6 12-5 25M24 14c5 6 6 12 5 25" stroke="#b9a88c"/>',
      slice: ['#ded2ba', '#fffaf0', '#ebdfc6'],
    },
    {
      whole:
        '<path d="M24 41C12 38 7 27 11 13c10 0 16 6 15 20M25 35c-1-11 4-19 14-21 3 12-3 21-14 25z" fill="#4f9d49"/><path d="M14 17c4 5 8 11 10 24M36 18c-5 4-8 9-10 17" stroke="#a5d596"/>',
      slice: ['#3c8440', '#7cc070', '#a5d596'],
    },
  ],
});

/** Where the bits of one thing fall once it is cut. */
const BITS = Object.freeze([
  [10, 14, 8],
  [27, 10, 7.4],
  [40, 21, 7],
  [18, 31, 7.6],
  [34, 36, 8],
] as const);

const line = `stroke="${INK}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"`;
const at = (x: number, y: number, by: number, inside: string, turn = 0): string =>
  `<g transform="translate(${String(x)} ${String(y)}) rotate(${String(turn)}) scale(${String(by)})">${inside}</g>`;

function slices([rim, flesh, core]: Thing['slice'], count: number): string {
  return BITS.slice(0, count)
    .map(
      ([x, y, r]) =>
        `<circle cx="${String(x)}" cy="${String(y)}" r="${String(r)}" fill="${flesh}" stroke="${rim}" stroke-width="2.6"/>` +
        `<circle cx="${String(x)}" cy="${String(y)}" r="${String(r * 0.38)}" fill="${core}" stroke="none"/>`,
    )
    .join('');
}

const scene = (inside: string, says: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(SCENE.wide)} ${String(SCENE.high)}" fill="none" role="img" aria-label="${says}" ${line}>${inside}</svg>`;

/** @param cuts How many have been made, over all three things. */
export function boardSvg(dish: Dish, cuts: number, cutsEach: number): string {
  const things = THINGS_OF[dish].map((thing, i) => {
    const mine = Math.min(cutsEach, Math.max(0, cuts - i * cutsEach));
    const x = 34 + i * 87;
    if (mine === cutsEach) return at(x, 66, 1.62, slices(thing.slice, BITS.length));
    if (mine === 0) return at(x, 66, 1.62, thing.whole);
    // One half of it is still in one piece.
    return at(x - 4, 60, 1.05, thing.whole) + at(x + 26, 96, 1.1, slices(thing.slice, 4));
  });
  const now = Math.min(2, Math.floor(cuts / cutsEach));
  const knife =
    '<path d="M0 0h62c5 0 9 6 9 14H0z" fill="#dfe5e6"/><path d="M0 9h69" stroke="#a9b3b6"/><path d="M0-1h-34c-5 0-6 12 0 12H0z" fill="#7b5234"/><path d="M-26 5h1M-12 5h1" stroke="#e6cfa6" stroke-width="3"/>';
  return scene(
    '<rect x="12" y="30" width="296" height="166" rx="20" fill="#d9a676"/>' +
      '<path d="M26 62h70M120 48h150M30 178h120M190 184h96M286 90v60" stroke="#c08a58"/>' +
      '<circle cx="288" cy="50" r="7" fill="#b27c4c"/>' +
      things.join('') +
      `<g class="ghc-knife" data-cut="${String(cuts % 2)}">${at(62 + now * 87, 32, 0.95, knife, 58)}</g>`,
    'A chopping board',
  );
}

interface Pot {
  readonly sauce: string;
  readonly light: string;
  readonly rim: string;
}
const POTS: Readonly<Record<Dish, Pot>> = Object.freeze({
  curry: { sauce: '#e09a34', light: '#f2bf62', rim: '#c2543f' },
  ramen: { sauce: '#d9a65c', light: '#efcd8f', rim: '#3b6b86' },
  pancakes: { sauce: '#f4dfae', light: '#fbf0cf', rim: '#3f6f6a' },
  pasta: { sauce: '#d4513a', light: '#ec8068', rim: '#c2543f' },
});
const [CX, CY] = [160, 110];

function potSvg(dish: Dish, isWithSpoon: boolean, turns: number): string {
  const { sauce, light, rim } = POTS[dish];
  const bits = THINGS_OF[dish]
    .flatMap(({ slice }, i) =>
      [0, 1, 2].map((n) => {
        const turn = i * 0.7 + n * 2.09;
        const out = 24 + ((i * 17 + n * 11) % 30);
        return `<circle cx="${(Math.cos(turn) * out).toFixed(1)}" cy="${(Math.sin(turn) * out).toFixed(1)}" r="6.5" fill="${slice[1]}" stroke="${slice[0]}" stroke-width="2.4"/>`;
      }),
    )
    .join('');
  const swirl = `<path d="M-46 0a46 46 0 0 1 58-44M46 6a46 46 0 0 1-54 40M-22-4a22 22 0 0 1 30-16M22 6a22 22 0 0 1-28 15" stroke="${light}" stroke-width="5"/>`;
  const spoon =
    '<path d="M4-4L74-64l8 9L12 5z" fill="#c58a5a"/><ellipse cx="0" cy="4" rx="15" ry="11" transform="rotate(-40)" fill="#d9a676"/>';
  return (
    `<path d="M${String(CX - 104)} 98h24v24h-24zM${String(CX + 80)} 98h24v24h-24z" fill="${rim}"/>` +
    `<circle cx="${String(CX)}" cy="${String(CY)}" r="86" fill="${rim}"/>` +
    `<circle cx="${String(CX)}" cy="${String(CY)}" r="74" fill="${sauce}"/>` +
    `<g class="ghc-turn" style="transform:translate(${String(CX)}px,${String(CY)}px) rotate(${String(turns * 100)}deg)">${swirl}${bits}</g>` +
    (isWithSpoon
      ? `<g class="ghc-turn" style="transform:translate(${String(CX)}px,${String(CY)}px) rotate(${String(turns * 100)}deg)"><g transform="translate(38 0)"><g class="ghc-upright" style="transform:rotate(${String(-turns * 100)}deg)">${spoon}</g></g></g>`
      : '')
  );
}

export function stirSvg(dish: Dish, stirs: number): string {
  return scene(potSvg(dish, true, stirs), 'A pot and a spoon');
}

const RING_R = 98;
const pointAt = (share: number): string => {
  const turn = share * Math.PI * 2 - Math.PI / 2;
  return `${(CX + Math.cos(turn) * RING_R).toFixed(1)} ${(CY + Math.sin(turn) * RING_R).toFixed(1)}`;
};
const arc = (from: number, to: number): string =>
  `M${pointAt(from)}A${String(RING_R)} ${String(RING_R)} 0 ${to - from > 0.5 ? '1' : '0'} 1 ${pointAt(to)}`;

/** The ring round the pot. `ghc-hand` is what goes round, and is turned by the panel. */
export function heatSvg(dish: Dish, ready: { readonly from: number; readonly to: number }): string {
  const bubbles = [
    [-34, -20, 7],
    [22, -38, 5],
    [40, 14, 8],
    [-12, 34, 6],
    [-46, 22, 5],
    [6, -4, 7],
  ]
    .map(
      ([x = 0, y = 0, r = 6], i) =>
        `<circle class="ghc-bubble" style="animation-delay:${String(-i * 0.23)}s" cx="${String(CX + x)}" cy="${String(CY + y)}" r="${String(r)}" fill="${POTS[dish].light}" stroke-width="1.4"/>`,
    )
    .join('');
  const pancake =
    `<path d="M${String(CX + 78)} 100h80v20h-80z" fill="#2c2a2b"/><circle cx="${String(CX)}" cy="${String(CY)}" r="86" fill="#3a3d42"/>` +
    `<circle cx="${String(CX)}" cy="${String(CY)}" r="74" fill="#54585e"/><circle cx="${String(CX)}" cy="${String(CY)}" r="54" fill="#e7b565"/>` +
    `<circle cx="${String(CX)}" cy="${String(CY)}" r="43" fill="#f4d08a" stroke="none"/>`;
  return scene(
    (dish === 'pancakes' ? pancake : potSvg(dish, false, 0)) +
      bubbles +
      `<circle cx="${String(CX)}" cy="${String(CY)}" r="${String(RING_R)}" stroke-width="13"/>` +
      `<circle cx="${String(CX)}" cy="${String(CY)}" r="${String(RING_R)}" stroke="#efe6d2" stroke-width="9"/>` +
      `<path d="${arc(ready.from, ready.to)}" stroke="#4fae5b" stroke-width="9" stroke-linecap="butt"/>` +
      `<g class="ghc-hand"><circle cx="${String(CX)}" cy="${String(CY - RING_R)}" r="9" fill="#ffc45e"/></g>`,
    'On the stove',
  );
}

const PLATES: Readonly<Record<Dish, string>> = Object.freeze({
  curry:
    '<path d="M-62-12a62 62 0 0 1 98-40c-20 24-24 60-6 94a62 62 0 0 1-92-54z" fill="#fdfaf0"/><path d="M36-52a62 62 0 0 1-6 94c-18-34-14-70 6-94z" fill="#fdfaf0"/>' +
    '<path d="M22-58a62 62 0 0 1 0 116C-6 40-16 18-12-6c3-20 14-38 34-52z" fill="#e09a34"/>' +
    '<path d="M-44-18l5-2M-34 6l5 1M-46 16l5-2M-28-30l5 1M-30 28l4-3M-20 44l5-1" stroke="#cfc6ae" stroke-width="2.400"/>' +
    '<path d="M8-20l14-8 9 11-12 9zM22 14l15-3 3 14-14 3z" fill="#ee8a2f"/><path d="M-2 14l11-6 8 10-10 8zM36-22l9 4-3 10-10-3z" fill="#f4dfa0"/>' +
    '<path d="M24 34c4-6 9-7 14-5-3 6-8 8-14 5zM-4-2c3-6 8-8 14-6-2 6-7 9-14 6z" fill="#5fae57"/>',
  ramen:
    '<circle r="62" fill="#d9a65c"/><path d="M-48-14c14-14 28 12 44-2s28 10 42-4M-52 2c14-14 30 12 46-2s30 12 46-2M-46 18c14-12 28 10 42-2s28 10 40-2" stroke="#b98230" stroke-width="7.500"/>' +
    '<path d="M-48-14c14-14 28 12 44-2s28 10 42-4M-52 2c14-14 30 12 46-2s30 12 46-2M-46 18c14-12 28 10 42-2s28 10 40-2" stroke="#f8e2a4" stroke-width="4.600"/>' +
    '<path d="M22-54l30 18-12 22-31-18z" fill="#27483d"/><ellipse cx="-24" cy="-32" rx="17" ry="14" fill="#fffaf0"/><circle cx="-24" cy="-32" r="7.500" fill="#f3a52c"/>' +
    '<ellipse cx="-14" cy="38" rx="17" ry="13" fill="#d99a7e"/><path d="M-26 36c8-6 16 6 24 0" stroke="#f3d3c2" stroke-width="3"/>' +
    '<g fill="#cfe8b9" stroke="#4f9d49" stroke-width="2.600"><circle cx="24" cy="34" r="5"/><circle cx="36" cy="24" r="4.500"/><circle cx="16" cy="22" r="4.500"/></g>',
  pancakes:
    '<circle cx="4" cy="8" r="52" fill="#c9863a"/><circle cx="-2" cy="3" r="51" fill="#dc9c48"/><circle cx="0" cy="-3" r="50" fill="#c9863a"/><circle cx="0" cy="-3" r="43" fill="#eab765" stroke="none"/>' +
    '<path d="M-30-14c8-18 26-10 32-22 8 10 26 6 26 22 10 14-4 20-6 32-10-6-14 4-26 2-4-10-28-14-26-34z" fill="#a8581c" stroke-width="1.400"/><path d="M-10-12h20v18h-20z" fill="#fbe58a"/>' +
    '<path d="M24 14c8-4 14 0 13 6-1 7-7 13-11 14-5-2-10-8-10-14 0-5 3-8 8-6zM-34 16c8-4 14 0 13 6-1 7-7 13-11 14-5-2-10-8-10-14 0-5 3-8 8-6z" fill="#e0433f"/>' +
    '<g fill="#fdf3cd" stroke="#d8a92f" stroke-width="2.400"><circle cx="-26" cy="-30" r="8"/><circle cx="28" cy="-28" r="8"/></g>',
  pasta:
    '<circle r="52" fill="#f3cf77"/><path d="M-42-8c10-30 50-38 72-16M-36 22C-20 46 22 48 40 20M-44 6c0-22 20-38 42-36M44 2c0 24-20 40-42 38M-24-4c4-18 26-24 40-12M24 6c-4 18-26 24-40 12" stroke="#c99a34" stroke-width="3"/>' +
    '<path d="M-26-8c4-20 26-22 36-14 14-2 24 14 16 26 2 14-14 24-26 18-16 4-32-12-26-30z" fill="#d4513a"/><path d="M-12-8c6-6 12-6 18-2M-8 8c8 4 16 2 20-4" stroke="#f0907c" stroke-width="3.400"/>' +
    '<path d="M0 2C-8-8-4-18 6-20c4 8 2 18-6 22zM2 2c6-10 16-10 22-4-6 8-14 10-22 4z" fill="#4f9d49"/><path d="M-20 16h1M18 20h1M-14-20h1M28-14h1" stroke="#fffaf0" stroke-width="4"/>',
});

/** What the plate looks like after so many bites. */
const BITTEN = Object.freeze(['', '<circle cx="54" cy="-40" r="44"/>', '<circle cx="54" cy="-40" r="44"/><circle cx="46" cy="42" r="46"/><circle cx="6" cy="0" r="24"/>', '<circle r="66"/>']); // prettier-ignore

function plate(dish: Dish, bites: number): string {
  const isBowl = dish === 'curry' || dish === 'ramen';
  const [rim, inside] = isBowl ? ['#3b6b86', '#f6f1e4'] : ['#f6f1e4', '#fffcf4'];
  return (
    `<circle r="84" fill="${rim}"/><circle r="68" fill="${inside}"/>${PLATES[dish]}` +
    `<clipPath id="ghc-plate"><circle r="67"/></clipPath><g clip-path="url(#ghc-plate)" fill="${inside}" stroke="none">${BITTEN[Math.min(bites, 3)] ?? ''}</g>`
  );
}

export function plateSvg(dish: Dish, bites: number, isPerfect: boolean): string {
  const steam =
    '<g class="ghc-steam" stroke="#c9d0d4" stroke-width="4"><path d="M136 36c-8-9 8-14 0-24M160 32c-8-9 8-14 0-24M184 36c-8-9 8-14 0-24"/></g>';
  const cutlery =
    '<path d="M42 58v26c0 12 16 12 16 0V58M50 58v112M42 70h16" stroke-width="5"/><path d="M270 58c12 4 14 34 4 48l-4 2v62" stroke-width="5"/>';
  const star =
    '<g class="ghc-star"><path d="M250 20l8 17 18 2-13 13 3 18-16-9-16 9 3-18-13-13 18-2z" fill="#ffc45e"/></g>';
  return scene(
    cutlery +
      at(CX, CY + 6, 0.98, plate(dish, bites)) +
      (bites === 0 ? steam : '') +
      (isPerfect ? star : ''),
    isPerfect ? 'A perfect plate' : 'A full plate',
  );
}

/** For the card of a dish. */
export const dishSvg = (dish: Dish): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-88 -88 176 176" fill="none" aria-hidden="true" stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${plate(dish, 0)}</svg>`;

const TOOLS: Readonly<Record<Exclude<CookingStep, 'done'>, string>> = Object.freeze({
  cut: '<path d="M4 9h13c2 0 3 2 3 5H4zM4 9H2c-1.500 0-1.500 5 0 5h2" transform="rotate(-35 12 12)"/>',
  stir: '<path d="M3 11h18c0 6-3 9-9 9s-9-3-9-9zM13 11l5-8"/>',
  heat: '<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-2 2-5 1-8z"/>',
  eat: '<path d="M7 3v6c0 3 4 3 4 0V3M9 3v18M17 3c-3 2-3 9 0 10v8"/>',
});
export const toolSvg = (step: Exclude<CookingStep, 'done'>): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${TOOLS[step]}</svg>`;
