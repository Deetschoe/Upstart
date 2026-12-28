/**
 * The fixed choices a character is made of, and the part of a character that may be sent.
 *
 * The lists live here rather than in the engine because the relay has to check a look before
 * it hands it to anybody else, and a server may not import the engine. What a friend is sent
 * is colours, sliders and names off these lists: never a picture, never free text, so there
 * is nothing in a look that a stranger could use to say something.
 */

import { isBoolean, isFiniteNumber, isOneOf, isRecord } from './internal/guards.js';

export const HAIR_STYLES = Object.freeze([
  'none',
  'buzz',
  'short',
  'side-part',
  'curly',
  'afro',
  'bun',
  'bob',
  'long',
  'mohawk',
] as const);
export type HairStyle = (typeof HAIR_STYLES)[number];

export const FACIAL_HAIR = Object.freeze([
  'none',
  'stubble',
  'moustache',
  'goatee',
  'beard',
] as const);
export type FacialHair = (typeof FACIAL_HAIR)[number];

export const EYE_SHAPES = Object.freeze(['round', 'almond', 'sleepy', 'wide'] as const);
export type EyeShape = (typeof EYE_SHAPES)[number];

export const MOUTH_SHAPES = Object.freeze(['smile', 'neutral', 'grin', 'smirk', 'frown'] as const);
export type MouthShape = (typeof MOUTH_SHAPES)[number];

export const TOPS = Object.freeze(['tee', 'long-sleeve', 'hoodie', 'vest', 'jacket'] as const);
export type Top = (typeof TOPS)[number];

export const BOTTOMS = Object.freeze(['trousers', 'shorts', 'joggers'] as const);
export type Bottom = (typeof BOTTOMS)[number];

export const HATS = Object.freeze([
  'none',
  'cap',
  'beanie',
  'bucket',
  'headphones',
  'helmet',
] as const);
export type Hat = (typeof HATS)[number];

export const EYEWEAR = Object.freeze(['none', 'round', 'square', 'shades', 'visor'] as const);
export type Eyewear = (typeof EYEWEAR)[number];

export const EXTRAS = Object.freeze(['none', 'backpack', 'lanyard', 'tote', 'apron'] as const);
export type Extra = (typeof EXTRAS)[number];

/** What each part of a look may be. One table, for the check and for the copying. */
const SLIDERS = Object.freeze([
  'build',
  'height',
  'headSize',
  'jaw',
  'nose',
  'eyeSize',
  'eyeSpacing',
  'browWeight',
  'browAngle',
] as const);
const COLOURS = Object.freeze([
  'skin',
  'eyeColour',
  'hairColour',
  'topColour',
  'bottomColour',
  'shoeColour',
  'hatColour',
] as const);
const CHOICES = Object.freeze({
  eyeShape: EYE_SHAPES,
  mouth: MOUTH_SHAPES,
  hair: HAIR_STYLES,
  facialHair: FACIAL_HAIR,
  top: TOPS,
  bottom: BOTTOMS,
  hat: HATS,
  eyewear: EYEWEAR,
  extra: EXTRAS,
} as const);

type Choices = { readonly [K in keyof typeof CHOICES]: (typeof CHOICES)[K][number] };
type Sliders = { readonly [K in (typeof SLIDERS)[number]]: number };
type Colours = { readonly [K in (typeof COLOURS)[number]]: string };

/** A character without the pictures and the lettering on their clothes. */
export interface PlainLook extends Choices, Sliders, Colours {
  readonly version: 1;
  readonly freckles: boolean;
}

const HEX_COLOUR = /^#[0-9a-f]{6}$/iu;
const FIELD_COUNT = SLIDERS.length + COLOURS.length + Object.keys(CHOICES).length + 2;

/**
 * Whether this is a look and nothing but a look.
 *
 * Extra fields are refused and not ignored: the relay passes on what it is given, so a field
 * it does not know would be a way to send a friend something nobody has checked.
 */
export function isPlainLook(value: unknown): value is PlainLook {
  if (!isRecord(value) || value['version'] !== 1 || !isBoolean(value['freckles'])) return false;
  if (Object.keys(value).length !== FIELD_COUNT) return false;
  const areSliders = SLIDERS.every((key) => {
    const slider = value[key];
    return isFiniteNumber(slider) && slider >= 0 && slider <= 1;
  });
  const areColours = COLOURS.every((key) => {
    const colour = value[key];
    return typeof colour === 'string' && HEX_COLOUR.test(colour);
  });
  return (
    areSliders &&
    areColours &&
    Object.entries(CHOICES).every(([key, options]) => isOneOf(value[key], options))
  );
}

/** The sendable part of a character, whatever else theirs has on it. */
export function plainLookOf(look: PlainLook): PlainLook {
  const plain: Record<string, unknown> = { version: 1, freckles: look.freckles };
  for (const key of SLIDERS) plain[key] = Math.round(look[key] * 1000) / 1000;
  for (const key of COLOURS) plain[key] = look[key];
  for (const key of Object.keys(CHOICES) as (keyof typeof CHOICES)[]) plain[key] = look[key];
  if (!isPlainLook(plain)) throw new Error('A look in use is not a look.');
  return Object.freeze(plain);
}
