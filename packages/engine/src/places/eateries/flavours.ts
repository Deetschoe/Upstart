/**
 * What is in the case at Garden Creamery: about as many as they have on a day, and the ones the
 * line is for. The colours are of the scoop itself and of what runs through it.
 */

export interface Flavour<Id extends string = string> {
  readonly id: Id;
  readonly name: string;
  readonly scoop: number;
  readonly swirl: number;
}

const flavour = <const Id extends string>(
  id: Id,
  name: string,
  scoop: number,
  swirl: number,
): Flavour<Id> => Object.freeze({ id, name, scoop, swirl });

export const FLAVOURS = Object.freeze([
  flavour('salty-kaya', 'Salty kaya', 0xe8cf8f, 0x9aa84a),
  flavour('ube', 'Ube', 0x8a63bd, 0xa98ad3),
  flavour('ube-pandan', 'Ube pandan', 0x8a63bd, 0x8fbf6a),
  flavour('hojicha', 'Hojicha', 0xa9805a, 0x7d5636),
  flavour('genmaicha', 'Genmaicha', 0xc9cf9a, 0xb48a50),
  flavour('black-sesame', 'Black sesame', 0x6a6766, 0x2f2d2e),
  flavour('lychee-tea', 'Lychee black tea', 0xeac3b2, 0xb9705a),
  flavour('haupia', 'Haupia', 0xfaf6ea, 0xe6dcc0),
  flavour('cantaloupe', 'Cantaloupe', 0xf6ad72, 0xfbd3a6),
  flavour('matcha', 'Matcha', 0x93b45a, 0x6f933c),
  flavour('thai-tea', 'Thai tea', 0xe88a3e, 0xf8d9b0),
  flavour('mango', 'Mango sticky rice', 0xf7bb3e, 0xfdf3d8),
  flavour('guava', 'Guava', 0xee7f86, 0xf9b7ae),
  flavour('passion-fruit', 'Passion fruit', 0xf4c94e, 0x3b2a1e),
  flavour('calamansi', 'Calamansi', 0xe9e48a, 0x9cbf4c),
  flavour('coconut-pandan', 'Coconut pandan', 0xa8d08c, 0xf8f6e6),
  flavour('taro', 'Taro', 0xc3aed2, 0x8f78a6),
  flavour('red-bean', 'Red bean', 0xcf9a8e, 0x7d2f2c),
  flavour('viet-coffee', 'Vietnamese coffee', 0x9a6b48, 0xf0dcb8),
  flavour('yuzu', 'Yuzu', 0xf6e69a, 0xf0c33a),
  flavour('strawberry', 'Strawberry', 0xf492a2, 0xd13a4c),
] as const);
export type FlavourId = (typeof FLAVOURS)[number]['id'];

/** What it is served in. */
export const VESSELS = Object.freeze(['cone', 'cup'] as const);
export type Vessel = (typeof VESSELS)[number];
export type Scoop = `${Vessel}-${FlavourId}`;

/** Which flavour, and in what, out of the name of its picture. */
export function scoopOf(
  art: string | undefined,
): { vessel: Vessel; flavour: Flavour<FlavourId> } | null {
  for (const vessel of VESSELS) {
    const flavour = FLAVOURS.find(({ id }) => art === `${vessel}-${id}`);
    if (flavour !== undefined) return { vessel, flavour };
  }
  return null;
}
