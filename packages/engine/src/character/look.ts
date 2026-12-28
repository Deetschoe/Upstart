/**
 * What a player looks like beyond the shared appearance contract: face, hair, clothes and
 * the picture on the shirt.
 *
 * Kept in the engine and saved in this browser only. `AvatarAppearance` in `@upstart/shared`
 * is what goes over the relay, and pictures a player pasted must not leave the machine.
 */

import type { AvatarAppearance, AvatarId } from '@upstart/shared';

/** Millimetre-free 0..1 sliders: 0.5 is the authored middle, so a missing value is neutral. */
export type LookSlider = number;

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

/** Where a picture can go. Each is its own rectangle of the clothing texture. */
export const PRINT_AREAS = Object.freeze(['front', 'back', 'left-sleeve', 'right-sleeve'] as const);
export type PrintArea = (typeof PRINT_AREAS)[number];

/** One picture, or one line of text, on the clothes. Positions are 0..1 within the area. */
export interface PrintLayer {
  readonly id: string;
  readonly area: PrintArea;
  readonly kind: 'image' | 'text';
  /** An image's key in the picture store. Never a remote address. */
  readonly imageId?: string;
  readonly text?: string;
  readonly colour?: string;
  readonly x: number;
  readonly y: number;
  /** Width as a fraction of the area; height follows the picture's own proportions. */
  readonly scale: number;
  readonly rotationRad: number;
}

export interface CharacterLook {
  readonly version: 1;
  readonly skin: string;
  readonly build: LookSlider;
  readonly height: LookSlider;
  readonly headSize: LookSlider;
  readonly jaw: LookSlider;
  readonly nose: LookSlider;
  readonly eyeSize: LookSlider;
  readonly eyeSpacing: LookSlider;
  readonly eyeShape: EyeShape;
  readonly eyeColour: string;
  readonly browWeight: LookSlider;
  readonly browAngle: LookSlider;
  readonly mouth: MouthShape;
  readonly freckles: boolean;
  readonly hair: HairStyle;
  readonly hairColour: string;
  readonly facialHair: FacialHair;
  readonly top: Top;
  readonly topColour: string;
  readonly bottom: Bottom;
  readonly bottomColour: string;
  readonly shoeColour: string;
  readonly hat: Hat;
  readonly hatColour: string;
  readonly eyewear: Eyewear;
  readonly extra: Extra;
  readonly prints: readonly PrintLayer[];
}

/** How the dresser gets a picture's pixels: decoded already, or null when it is missing. */
export type PictureSource = (imageId: string) => CanvasImageSource | null;

/**
 * Clean, friendly and unremarkable: what a player who never opens the creator walks about in.
 * With a backpack, like everybody else in town.
 */
export const DEFAULT_LOOK: CharacterLook = Object.freeze({
  version: 1,
  skin: '#d9a27c',
  build: 0.5,
  height: 0.5,
  headSize: 0.5,
  jaw: 0.5,
  nose: 0.5,
  eyeSize: 0.5,
  eyeSpacing: 0.5,
  eyeShape: 'round',
  eyeColour: '#5a7d4e',
  browWeight: 0.5,
  browAngle: 0.5,
  mouth: 'smile',
  freckles: false,
  hair: 'short',
  hairColour: '#4a2f20',
  facialHair: 'none',
  top: 'tee',
  topColour: '#2f7f86',
  bottom: 'trousers',
  bottomColour: '#39455c',
  shoeColour: '#e8e2d6',
  hat: 'none',
  hatColour: '#d9573b',
  eyewear: 'none',
  extra: 'backpack',
  prints: Object.freeze([]),
});

/** Real skin, warm to cool and light to deep. Also the pool {@link randomLook} draws from. */
export const SKIN_COLOURS = Object.freeze([
  '#f6d5bd',
  '#eebf9c',
  '#d9a27c',
  '#c68a5e',
  '#a86f47',
  '#855334',
  '#633c27',
  '#472a1d',
] as const);

/** Natural first, then the colours that are only natural in the Haight. */
export const HAIR_COLOURS = Object.freeze([
  '#1f1a1b',
  '#4a2f20',
  '#7a4a2a',
  '#b5652f',
  '#d9b26a',
  '#a9a6a3',
  '#e36f9c',
  '#3f8f8a',
  '#6a55b8',
] as const);

export const EYE_COLOURS = Object.freeze([
  '#4a2f1e',
  '#7a5230',
  '#5a7d4e',
  '#3f7fae',
  '#6d7f8c',
] as const);

export const CLOTHES_COLOURS = Object.freeze([
  '#2f7f86',
  '#d9573b',
  '#e9b23c',
  '#3c5fa8',
  '#5b8f55',
  '#8a5aa8',
  '#e8e2d6',
  '#39455c',
  '#2a2c33',
  '#c98a8f',
] as const);

export interface LookPreset {
  readonly id: string;
  readonly name: string;
  readonly look: CharacterLook;
}

function preset(id: string, name: string, changes: Partial<CharacterLook>): LookPreset {
  return Object.freeze({ id, name, look: Object.freeze({ ...DEFAULT_LOOK, ...changes }) });
}

function slogan(id: string, area: PrintArea, text: string, colour: string, y: number): PrintLayer {
  return Object.freeze({
    id,
    area,
    kind: 'text',
    text,
    colour,
    x: 0.5,
    y,
    scale: 0.6,
    rotationRad: 0,
  });
}

/** San Francisco types, not San Francisco people. */
export const LOOK_PRESETS: readonly LookPreset[] = Object.freeze([
  preset('founder', 'Founder', {
    skin: '#eebf9c',
    hair: 'side-part',
    hairColour: '#7a4a2a',
    facialHair: 'stubble',
    top: 'hoodie',
    topColour: '#4b5260',
    bottom: 'trousers',
    bottomColour: '#2f3a52',
    shoeColour: '#e8e2d6',
    mouth: 'smirk',
    extra: 'lanyard',
    prints: Object.freeze([slogan('pitch', 'back', 'PRE-SEED', '#ffffff', 0.29)]),
  }),
  preset('cyclist', 'Cyclist', {
    skin: '#a86f47',
    build: 0.3,
    height: 0.6,
    hair: 'buzz',
    hairColour: '#1f1a1b',
    eyeColour: '#4a2f1e',
    top: 'long-sleeve',
    topColour: '#e9b23c',
    bottom: 'shorts',
    bottomColour: '#2a2c33',
    shoeColour: '#d9573b',
    eyewear: 'visor',
    extra: 'backpack',
    mouth: 'grin',
    prints: Object.freeze([slogan('hill', 'front', 'HILLS', '#2a2c33', 0.29)]),
  }),
  preset('skater', 'Skater', {
    skin: '#c68a5e',
    build: 0.42,
    hair: 'long',
    hairColour: '#e36f9c',
    eyeShape: 'sleepy',
    eyeColour: '#7a5230',
    top: 'tee',
    topColour: '#2a2c33',
    bottom: 'shorts',
    bottomColour: '#a08a5e',
    shoeColour: '#3c5fa8',
    hat: 'beanie',
    hatColour: '#5b8f55',
    freckles: true,
    // Narrow enough to fit between the two falls of long hair.
    prints: Object.freeze([{ ...slogan('fog', 'front', 'FOG', '#e36f9c', 0.4), scale: 0.42 }]),
  }),
  preset('barista', 'Barista', {
    skin: '#633c27',
    hair: 'bun',
    hairColour: '#1f1a1b',
    eyeShape: 'almond',
    eyeColour: '#4a2f1e',
    top: 'long-sleeve',
    topColour: '#e8e2d6',
    bottom: 'joggers',
    bottomColour: '#5f4a3c',
    shoeColour: '#2a2c33',
    eyewear: 'round',
    extra: 'tote',
    mouth: 'smile',
  }),
  preset('tourist', 'Tourist', {
    skin: '#f6d5bd',
    build: 0.85,
    height: 0.4,
    hair: 'short',
    hairColour: '#a9a6a3',
    facialHair: 'moustache',
    eyeColour: '#3f7fae',
    top: 'jacket',
    topColour: '#d9573b',
    bottom: 'shorts',
    bottomColour: '#c9b48a',
    shoeColour: '#e8e2d6',
    hat: 'bucket',
    hatColour: '#e9b23c',
    eyewear: 'shades',
    mouth: 'grin',
    // Nothing on their back, or nobody would get to read it.
    extra: 'none',
    prints: Object.freeze([slogan('sf', 'back', 'I GOT COLD', '#ffffff', 0.29)]),
  }),
  preset('night-shift', 'Night-shift engineer', {
    skin: '#d9a27c',
    hair: 'curly',
    hairColour: '#1f1a1b',
    facialHair: 'beard',
    eyeShape: 'sleepy',
    eyeColour: '#4a2f1e',
    browAngle: 0.35,
    top: 'vest',
    topColour: '#3b4668',
    bottom: 'joggers',
    bottomColour: '#4c4f57',
    shoeColour: '#5b8f55',
    hat: 'headphones',
    hatColour: '#2a2c33',
    eyewear: 'square',
    mouth: 'smile',
  }),
]);

/**
 * What a stranger might have on their head. No helmet: that comes off a bicycle with somebody.
 * The list is fixed too, because one more on it would give every stranger another face.
 */
const STREET_HATS = Object.freeze([
  'none',
  'cap',
  'beanie',
  'bucket',
  'headphones',
] as const satisfies readonly Hat[]);

/** What a stranger might have on them instead of a backpack. An apron means a job. */
const HAND_LUGGAGE = Object.freeze(['lanyard', 'tote'] as const satisfies readonly Extra[]);

function pick<T>(random: () => number, options: readonly T[], fallback: T): T {
  return options[Math.min(options.length - 1, Math.floor(random() * options.length))] ?? fallback;
}

/**
 * A plausible stranger. Sliders lean towards the middle (two rolls averaged) because a crowd
 * of extremes reads as a crowd of mistakes, and accessories are the exception for the same
 * reason.
 */
export function randomLook(random: () => number = Math.random): CharacterLook {
  const slider = (): number => Math.round(((random() + random()) / 2) * 100) / 100;
  const sometimes = <T>(chance: number, options: readonly T[], otherwise: T): T =>
    random() < chance ? pick(random, options, otherwise) : otherwise;
  const base = DEFAULT_LOOK;
  return {
    version: 1,
    skin: pick(random, SKIN_COLOURS, base.skin),
    build: slider(),
    height: slider(),
    headSize: slider(),
    jaw: slider(),
    nose: slider(),
    eyeSize: slider(),
    eyeSpacing: slider(),
    eyeShape: pick(random, EYE_SHAPES, base.eyeShape),
    eyeColour: pick(random, EYE_COLOURS, base.eyeColour),
    browWeight: slider(),
    browAngle: slider(),
    // A street where one in five is scowling is a street with something wrong with it.
    mouth: sometimes(0.6, MOUTH_SHAPES, 'smile'),
    freckles: random() < 0.2,
    hair: pick(random, HAIR_STYLES, base.hair),
    hairColour: pick(random, HAIR_COLOURS, base.hairColour),
    facialHair: sometimes(0.4, FACIAL_HAIR, 'none'),
    top: pick(random, TOPS, base.top),
    topColour: pick(random, CLOTHES_COLOURS, base.topColour),
    bottom: pick(random, BOTTOMS, base.bottom),
    bottomColour: pick(random, CLOTHES_COLOURS, base.bottomColour),
    shoeColour: pick(random, CLOTHES_COLOURS, base.shoeColour),
    hat: sometimes<Hat>(0.45, STREET_HATS, 'none'),
    hatColour: pick(random, CLOTHES_COLOURS, base.hatColour),
    eyewear: sometimes(0.4, EYEWEAR, 'none'),
    extra: random() < 0.55 ? 'backpack' : sometimes(0.4, HAND_LUGGAGE, 'none'),
    prints: [],
  };
}

/**
 * The same stranger for the same number, every time and on every screen.
 *
 * The relay carries another player's four colours and nothing else, so everybody who sees
 * player 12 has to work out for themselves that they have a beard, and come to the same answer.
 */
export function strangerLook(seed: number): CharacterLook {
  let state = seed | 0;
  // Mulberry32. Consecutive ids are the normal case, and it scatters them from the first draw.
  return randomLook(() => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  });
}

/** More layers than anybody places by hand, and few enough to redraw while one is dragged. */
export const MAX_PRINT_LAYERS = 24;
const MAX_PRINT_TEXT = 80;
const MAX_ID = 128;
const HEX = /^#[0-9a-f]{6}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function within(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

function colourOr(value: unknown, fallback: string): string {
  const text = typeof value === 'string' ? value.toLowerCase() : '';
  return HEX.test(text) ? text : fallback;
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.find((option) => option === value) ?? fallback;
}

function parsePrint(value: unknown): PrintLayer | null {
  if (!isRecord(value)) return null;
  const id = value['id'];
  const area = PRINT_AREAS.find((option) => option === value['area']);
  if (typeof id !== 'string' || id === '' || id.length > MAX_ID || area === undefined) return null;
  const placed = {
    id,
    area,
    x: within(value['x'], 0, 1, 0.5),
    y: within(value['y'], 0, 1, 0.5),
    scale: within(value['scale'], 0.02, 4, 0.5),
    rotationRad: within(value['rotationRad'], -Math.PI * 2, Math.PI * 2, 0),
  };
  if (value['kind'] === 'image') {
    const imageId = value['imageId'];
    if (typeof imageId !== 'string' || imageId === '' || imageId.length > MAX_ID) return null;
    return { ...placed, kind: 'image', imageId };
  }
  const text = value['text'];
  if (value['kind'] !== 'text' || typeof text !== 'string' || text.trim() === '') return null;
  return {
    ...placed,
    kind: 'text',
    text: text.slice(0, MAX_PRINT_TEXT),
    colour: colourOr(value['colour'], '#ffffff'),
  };
}

/**
 * Whatever was in storage, as a look that can be worn.
 *
 * Repairs field by field rather than rejecting: a look saved by an older build is missing the
 * options added since, and losing a character over one absent slider would be a worse answer
 * than the middle of that slider.
 */
export function parseCharacterLook(
  value: unknown,
  fallback: CharacterLook = DEFAULT_LOOK,
): CharacterLook {
  if (!isRecord(value)) return fallback;
  const slider = (key: string, otherwise: number): number => within(value[key], 0, 1, otherwise);
  const rawPrints = value['prints'];
  const prints: PrintLayer[] = [];
  const seen = new Set<string>();
  for (const entry of Array.isArray(rawPrints) ? rawPrints.slice(0, MAX_PRINT_LAYERS) : []) {
    const layer = parsePrint(entry);
    // The editor addresses layers by id, so a duplicate would move two at once.
    if (layer === null || seen.has(layer.id)) continue;
    seen.add(layer.id);
    prints.push(layer);
  }
  return {
    version: 1,
    skin: colourOr(value['skin'], fallback.skin),
    build: slider('build', fallback.build),
    height: slider('height', fallback.height),
    headSize: slider('headSize', fallback.headSize),
    jaw: slider('jaw', fallback.jaw),
    nose: slider('nose', fallback.nose),
    eyeSize: slider('eyeSize', fallback.eyeSize),
    eyeSpacing: slider('eyeSpacing', fallback.eyeSpacing),
    eyeShape: oneOf(value['eyeShape'], EYE_SHAPES, fallback.eyeShape),
    eyeColour: colourOr(value['eyeColour'], fallback.eyeColour),
    browWeight: slider('browWeight', fallback.browWeight),
    browAngle: slider('browAngle', fallback.browAngle),
    mouth: oneOf(value['mouth'], MOUTH_SHAPES, fallback.mouth),
    freckles: typeof value['freckles'] === 'boolean' ? value['freckles'] : fallback.freckles,
    hair: oneOf(value['hair'], HAIR_STYLES, fallback.hair),
    hairColour: colourOr(value['hairColour'], fallback.hairColour),
    facialHair: oneOf(value['facialHair'], FACIAL_HAIR, fallback.facialHair),
    top: oneOf(value['top'], TOPS, fallback.top),
    topColour: colourOr(value['topColour'], fallback.topColour),
    bottom: oneOf(value['bottom'], BOTTOMS, fallback.bottom),
    bottomColour: colourOr(value['bottomColour'], fallback.bottomColour),
    shoeColour: colourOr(value['shoeColour'], fallback.shoeColour),
    hat: oneOf(value['hat'], HATS, fallback.hat),
    hatColour: colourOr(value['hatColour'], fallback.hatColour),
    eyewear: oneOf(value['eyewear'], EYEWEAR, fallback.eyewear),
    extra: oneOf(value['extra'], EXTRAS, fallback.extra),
    prints,
  };
}

/**
 * The tint slots, by what they actually paint. Slots 1 and 2 are *both* shoes — measured off
 * the exported mesh, whose third primitive the old picker labelled "Hair".
 */
const TINT_TOP = 0;
const TINT_SHOE = 1;
const TINT_OTHER_SHOE = 2;
const TINT_BOTTOM = 3;
const TINT_SKIN = 4;

/** A look carrying whatever an old saved identity, or another player's roster entry, chose. */
export function lookFromAppearance(
  appearance: AvatarAppearance,
  base: CharacterLook = DEFAULT_LOOK,
): CharacterLook {
  const { tints } = appearance;
  return {
    ...base,
    topColour: colourOr(tints[TINT_TOP], base.topColour),
    shoeColour: colourOr(tints[TINT_SHOE] ?? tints[TINT_OTHER_SHOE], base.shoeColour),
    bottomColour: colourOr(tints[TINT_BOTTOM], base.bottomColour),
    skin: colourOr(tints[TINT_SKIN], base.skin),
  };
}

/** The part of a look the relay can carry: four colours, and never a picture. */
export function appearanceFromLook(look: CharacterLook, avatarId: AvatarId): AvatarAppearance {
  return {
    avatarId,
    tints: [look.topColour, look.shoeColour, look.shoeColour, look.bottomColour, look.skin],
  };
}
