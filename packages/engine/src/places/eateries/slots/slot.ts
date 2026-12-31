/** A restaurant before there is anything in it: a name, and where in the city it wants to be. */

export interface Slot {
  readonly id: string;
  readonly name: string;
  /** What it cooks, in a word or two: under its name on the map, and how it is searched for. */
  readonly cooks: string;
  /** The placement script looks for a wall outwards from here. */
  readonly near: { readonly x: number; readonly z: number };
  /** How much wall the front covers. At least 5.6: the board and the sign need the room. */
  readonly frontM: number;
  /** `valencia`: behind a front of `valencia/shops.ts`, which has a `room` of the same id. */
  readonly on?: 'valencia';
}

export const slot = <Id extends string>(
  id: Id,
  name: string,
  cooks: string,
  x: number,
  z: number,
  frontM: number,
  on?: 'valencia',
): Slot & { readonly id: Id } =>
  Object.freeze({
    id,
    name,
    cooks,
    near: Object.freeze({ x, z }),
    frontM,
    ...(on === undefined ? {} : { on }),
  });
