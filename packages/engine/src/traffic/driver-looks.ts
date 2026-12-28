/**
 * Who drives in this town, and what each of them looks like on their feet.
 *
 * There are two figures of every driver. The one at the wheel is a few boxes from the hips up
 * (`driver-shapes.ts`), and the one the player has just pulled out on to the road is a person like
 * any other. Both are made from the same line of the same list, or the driver would turn into
 * somebody else on the way out of the car.
 */

import {
  DEFAULT_LOOK,
  HAIR_COLOURS,
  SKIN_COLOURS,
  type CharacterLook,
  type HairStyle,
} from '../character/look.js';
import type { VehicleKind } from './vehicles.js';

export type Hair =
  'short' | 'side-part' | 'buzz' | 'bob' | 'long' | 'bun' | 'afro' | 'cap' | 'bald';

/** Somebody at a wheel, in the few facts both of their figures are made from. */
export interface Person {
  readonly skin: string;
  readonly hair: Hair;
  readonly hairColour: string;
  readonly shirt: number;
  readonly hasBeard?: boolean;
  readonly glasses?: 'clear' | 'dark';
  /** The cap or the helmet, where there is one. */
  readonly hat?: number;
}

const [PALE, FAIR, TAN, OLIVE, BRONZE, BROWN, DEEP, DARKEST] = SKIN_COLOURS;
const [BLACK, ESPRESSO, CHESTNUT, COPPER, BLOND, GREY, PINK, TEAL] = HAIR_COLOURS;

/** Everybody who drives. */
export const PEOPLE: readonly Person[] = Object.freeze([
  { skin: FAIR, hair: 'short', hairColour: ESPRESSO, shirt: 0x3f6ea5 },
  { skin: BROWN, hair: 'afro', hairColour: BLACK, shirt: 0xe0a63c },
  { skin: PALE, hair: 'long', hairColour: COPPER, shirt: 0x5b8a63 },
  { skin: OLIVE, hair: 'cap', hairColour: BLACK, shirt: 0xb9473f, hat: 0x2d4a73, hasBeard: true },
  { skin: TAN, hair: 'bun', hairColour: BLACK, shirt: 0xd8d3c6, glasses: 'clear' },
  { skin: DEEP, hair: 'buzz', hairColour: BLACK, shirt: 0x7a5aa0 },
  { skin: FAIR, hair: 'side-part', hairColour: BLOND, shirt: 0x34383f, glasses: 'dark' },
  { skin: BRONZE, hair: 'bob', hairColour: CHESTNUT, shirt: 0xcf6a7e },
  { skin: PALE, hair: 'bald', hairColour: GREY, shirt: 0x8a6f52, hasBeard: true },
  { skin: DARKEST, hair: 'long', hairColour: BLACK, shirt: 0x3f938c },
  { skin: TAN, hair: 'bob', hairColour: PINK, shirt: 0x3a3d47 },
  { skin: OLIVE, hair: 'side-part', hairColour: GREY, shirt: 0x9fb4c8 },
]);

const NAVY = 0x1c2742;
const PEAK = 0x141b2e;

/** Who drives a police car: in the navy of the ones who get out of it (`wanted/uniform.ts`). */
export const OFFICERS_AT_WHEEL: readonly Person[] = Object.freeze([
  { skin: FAIR, hair: 'cap', hairColour: CHESTNUT, shirt: NAVY, hat: PEAK, glasses: 'dark' },
  { skin: BROWN, hair: 'cap', hairColour: BLACK, shirt: NAVY, hat: PEAK, glasses: 'dark' },
  { skin: TAN, hair: 'cap', hairColour: ESPRESSO, shirt: NAVY, hat: PEAK, glasses: 'dark' },
]);

/** Everybody on a bicycle. What they wear on top is the bicycle's own colour. */
export const RIDERS: readonly Person[] = Object.freeze([
  { skin: FAIR, hair: 'short', hairColour: ESPRESSO, shirt: 0, hat: 0xf2f2ee, glasses: 'dark' },
  { skin: BROWN, hair: 'short', hairColour: BLACK, shirt: 0, hat: 0xd9503f, hasBeard: true },
  { skin: OLIVE, hair: 'long', hairColour: CHESTNUT, shirt: 0, hat: 0x3c4450 },
  { skin: PALE, hair: 'long', hairColour: TEAL, shirt: 0, hat: 0xe8c84a, glasses: 'clear' },
  { skin: DEEP, hair: 'short', hairColour: BLACK, shirt: 0, hat: 0xf2f2ee },
  { skin: TAN, hair: 'bun', hairColour: BLACK, shirt: 0, hat: 0x4f9fd0 },
]);

/** What cyclists wear, by the look of the bicycle: the jacket is painted like bodywork is. */
export const JACKETS = Object.freeze([0xe3d43a, 0xe8743a, 0x4f9fd0, 0xd65a8a] as const);

const HAIR: Readonly<Record<Hair, HairStyle>> = Object.freeze({
  short: 'short',
  'side-part': 'side-part',
  buzz: 'buzz',
  bob: 'bob',
  long: 'long',
  bun: 'bun',
  afro: 'afro',
  // What shows at the back of a cap.
  cap: 'short',
  bald: 'none',
});
/** Out of sight at the wheel, so these only have to differ from one driver to the next. */
const TROUSERS = Object.freeze(['#39455c', '#2a2c33', '#5f4a3c', '#4c4f57', '#7b6f5a'] as const);
/** The tights they pedal in. */
const TIGHTS = '#2a2d35';

const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

/** The same person standing up. */
function standing(person: Person, index: number): CharacterLook {
  return {
    ...DEFAULT_LOOK,
    skin: person.skin,
    // Heights and builds nobody could have seen through a windscreen, a different one each.
    build: 0.3 + ((index * 5) % 7) * 0.07,
    height: 0.3 + ((index * 3) % 8) * 0.06,
    eyeColour: '#4a2f1e',
    mouth: 'neutral',
    hair: HAIR[person.hair],
    hairColour: person.hairColour,
    facialHair: person.hasBeard === true ? 'beard' : 'none',
    top: 'tee',
    topColour: css(person.shirt),
    bottomColour: TROUSERS[index % TROUSERS.length] ?? TROUSERS[0],
    hat: person.hair === 'cap' ? 'cap' : 'none',
    hatColour: css(person.hat ?? 0),
    eyewear:
      person.glasses === undefined ? 'none' : person.glasses === 'dark' ? 'shades' : 'square',
    extra: 'none',
  };
}

const DRIVERS: readonly CharacterLook[] = Object.freeze(
  PEOPLE.map((person, index) => Object.freeze(standing(person, index))),
);
const CYCLISTS: readonly CharacterLook[] = Object.freeze(
  RIDERS.map((person, index) =>
    Object.freeze({
      ...standing(person, index),
      build: 0.32,
      top: 'long-sleeve',
      bottom: 'joggers',
      bottomColour: TIGHTS,
      hat: 'helmet',
      extra: 'backpack',
    } satisfies CharacterLook),
  ),
);

/** Which of so many people is in this one. Neighbours in the list are not neighbours in the street. */
export function personIn(
  car: { readonly id: number; readonly look: number },
  count: number,
): number {
  return Math.abs(Math.imul(car.id + 1, 7) + car.look * 5) % Math.max(1, count);
}

/** Whoever is in this one, for when they are out of it. */
export function driverLook(car: {
  readonly id: number;
  readonly look: number;
  readonly kind: VehicleKind;
}): CharacterLook {
  if (car.kind !== 'cyclist') return DRIVERS[personIn(car, DRIVERS.length)] ?? DEFAULT_LOOK;
  const jacket = JACKETS[car.look % JACKETS.length] ?? JACKETS[0];
  const rider = CYCLISTS[personIn(car, CYCLISTS.length)] ?? DEFAULT_LOOK;
  return { ...rider, topColour: css(jacket) };
}
