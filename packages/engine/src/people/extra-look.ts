/**
 * A full body's clothes from the few colours that a simple figure is made of. Across a meadow the
 * two are one and the same; what only a face has comes from the same dice as any passer-by's.
 */

import { strangerLook, type CharacterLook } from '../character/look.js';
import type { Extra } from './extras.js';

const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

const SHORT = ['short', 'side-part', 'curly', 'short'] as const;
const LONG = ['long', 'bob', 'long'] as const;
const SLEEVES = ['long-sleeve', 'hoodie', 'jacket', 'long-sleeve'] as const;
const HAT = Object.freeze({ none: 'none', cap: 'cap', sun: 'bucket', helmet: 'helmet' } as const);

/** The same for the same figure every time: it comes and goes, and is still the same person. */
export function lookOf({ clothes, size }: Pick<Extra, 'clothes' | 'size'>): CharacterLook {
  const seed =
    (clothes.top * 31 + clothes.legs * 17 + clothes.hair * 7 + clothes.skin + Math.round(size * 1e4)) >>> 0; // prettier-ignore
  const face = strangerLook(seed);
  const pick = <T>(from: readonly T[]): T => from[seed % from.length]!;
  return {
    ...face,
    skin: css(clothes.skin),
    // Everybody's height is the figure's, which is put on the whole body at once.
    height: 0.5,
    headSize: 0.5,
    build: 0.4 + (seed % 5) * 0.05,
    hair: pick<CharacterLook['hair']>(clothes.isLongHaired ? LONG : SHORT),
    hairColour: css(clothes.hair),
    facialHair: clothes.isLongHaired ? 'none' : face.facialHair,
    top: clothes.isBare ? 'tee' : pick<CharacterLook['top']>(SLEEVES),
    topColour: css(clothes.top),
    bottom: 'trousers',
    bottomColour: css(clothes.legs),
    shoeColour: css(clothes.shoe),
    hat: HAT[clothes.hat],
    hatColour: css(clothes.accent),
    extra: clothes.hasPack ? 'backpack' : 'none',
    prints: [],
  };
}
