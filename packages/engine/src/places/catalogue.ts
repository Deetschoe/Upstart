/** What the shops sell, and what it costs in a city where it costs that. */

import type { CharacterLook, PrintLayer } from '../character/look.js';
import type { ItemKind } from '../gameplay/inventory.js';
import type { Drawing } from '../hud/item-art.js';

interface Listing {
  readonly name: string;
  readonly line: string;
  readonly price: number;
}

export interface Ware extends Listing {
  readonly item: ItemKind;
  /** Where it does not look like what the bag calls it. */
  readonly art?: Drawing;
  /** A picture made for it, as a CSS `background-image`. Goes before the drawing. */
  readonly picture?: string;
  /** The one that buys an afternoon at a table. See `laptop-rule.ts`. */
  readonly latte?: true;
  /** Handed over and eaten on the spot. It is never in the bag. */
  readonly eatenHere?: true;
}

/** On every café's menu, at the same price everywhere. */
export const LATTE: Ware = Object.freeze({
  item: 'coffee',
  name: 'Latte',
  line: 'Six dollars. The table comes with it.',
  price: 6,
  latte: true,
});

/** Which part of the player it goes on, so that a second hat replaces the first. */
export type GarmentPart = 'top' | 'hat' | 'eyewear' | 'extra';

export interface Garment extends Listing {
  readonly id: string;
  readonly part: GarmentPart;
  readonly wear: Partial<CharacterLook>;
  /** For the swatch beside its name. */
  readonly swatch: string;
}

const print = (text: string, colour: string, area: PrintLayer['area'] = 'front'): PrintLayer => ({
  id: `shop-${area}`,
  area,
  kind: 'text',
  text,
  colour,
  x: 0.5,
  y: area === 'front' ? 0.29 : 0.35,
  scale: 0.62,
  rotationRad: 0,
});

const top = (
  id: string,
  name: string,
  line: string,
  price: number,
  kind: CharacterLook['top'],
  colour: string,
  prints: readonly PrintLayer[],
): Garment => ({
  id,
  name,
  line,
  price,
  part: 'top',
  swatch: colour,
  wear: { top: kind, topColour: colour, prints },
});

export const GARMENTS: readonly Garment[] = Object.freeze([
  top(
    'series-a',
    'Series A hoodie',
    'Raised forty million. The zip still works.',
    28,
    'hoodie',
    '#3c5fa8',
    [print('SERIES A', '#f8f2df')],
  ),
  top('nine-nine-six', '996 tee', 'Previous owner never took it home.', 14, 'tee', '#d9573b', [
    print('996', '#f8f2df'),
  ]),
  top('stealth', 'Stealth tee', 'We cannot tell you what is on it.', 16, 'tee', '#23262d', [
    print('[redacted]', '#8f98a8'),
  ]),
  top(
    'runway',
    'Two weeks of runway',
    'Long sleeves, short future.',
    18,
    'long-sleeve',
    '#5b8f55',
    [print('2 WEEKS LEFT', '#ffe9a8')],
  ),
  top(
    'vest',
    'Investor vest',
    'Warms the chest, leaves the arms free to pass.',
    32,
    'vest',
    '#4b5260',
    [],
  ),
  top(
    'founder-mode',
    'Founder mode jacket',
    'Comes with opinions about your org chart.',
    40,
    'jacket',
    '#7a4a80',
    [print('FOUNDER MODE', '#f2c7cd', 'back')],
  ),
  {
    id: 'beanie',
    name: 'Karl beanie',
    line: 'Knitted from actual July.',
    price: 12,
    part: 'hat',
    swatch: '#8fa3b8',
    wear: { hat: 'beanie', hatColour: '#8fa3b8' },
  },
  {
    id: 'cap',
    name: 'Agent-made cap',
    line: 'It has six panels and a seventh.',
    price: 11,
    part: 'hat',
    swatch: '#e9b23c',
    wear: { hat: 'cap', hatColour: '#e9b23c' },
  },
  {
    id: 'bucket',
    name: 'Bucket hat',
    line: 'An S3 one, the guy said. It holds rain.',
    price: 13,
    part: 'hat',
    swatch: '#5b8f55',
    wear: { hat: 'bucket', hatColour: '#5b8f55' },
  },
  {
    id: 'headphones',
    name: 'Locked-in headphones',
    line: 'Not plugged into anything. Nobody has to know.',
    price: 26,
    part: 'hat',
    swatch: '#23262d',
    wear: { hat: 'headphones', hatColour: '#23262d' },
  },
  {
    id: 'visor',
    name: 'Face computer',
    line: 'Cost $3,499 last year.',
    price: 19,
    part: 'eyewear',
    swatch: '#9fb4c8',
    wear: { eyewear: 'visor' },
  },
  {
    id: 'shades',
    name: 'Post-economic shades',
    line: 'For looking past people.',
    price: 9,
    part: 'eyewear',
    swatch: '#17191d',
    wear: { eyewear: 'shades' },
  },
  {
    id: 'tote',
    name: 'Conference tote',
    line: 'From a conference about totes.',
    price: 6,
    part: 'extra',
    swatch: '#f0dfba',
    wear: { extra: 'tote' },
  },
  {
    id: 'backpack',
    name: 'Offsite backpack',
    line: 'Has a snack in it. From the offsite.',
    price: 17,
    part: 'extra',
    swatch: '#8a5a3c',
    wear: { extra: 'backpack' },
  },
  {
    id: 'lanyard',
    name: "Someone else's lanyard",
    line: 'You are now Head of Vibes.',
    price: 5,
    part: 'extra',
    swatch: '#e2574c',
    wear: { extra: 'lanyard' },
  },
]);

/** Whether a look already has a garment on, by everything the garment would change. */
export function isWorn(look: CharacterLook, garment: Garment): boolean {
  const { wear } = garment;
  return (
    (wear.top === undefined || (look.top === wear.top && look.topColour === wear.topColour)) &&
    (wear.prints === undefined || samePrints(look.prints, wear.prints)) &&
    (wear.hat === undefined || (look.hat === wear.hat && look.hatColour === wear.hatColour)) &&
    (wear.eyewear === undefined || look.eyewear === wear.eyewear) &&
    (wear.extra === undefined || look.extra === wear.extra)
  );
}

function samePrints(a: readonly PrintLayer[], b: readonly PrintLayer[]): boolean {
  return (
    a.length === b.length &&
    a.every((layer, i) => {
      const other = b[i];
      return (
        layer.text === other?.text && layer.imageId === other?.imageId && layer.area === other?.area
      );
    })
  );
}

export function putOn(look: CharacterLook, garment: Garment): CharacterLook {
  return { ...look, ...garment.wear };
}

/** A hat comes off. A top does not: it is a family neighbourhood. `null` where it stays on. */
export function takeOff(look: CharacterLook, garment: Garment): CharacterLook | null {
  if (garment.part === 'top') return null;
  return { ...look, [garment.part]: 'none' };
}
