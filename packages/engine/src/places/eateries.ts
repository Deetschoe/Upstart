/**
 * The shops round Valencia Street that have a room behind them.
 *
 * Their fronts are drawn with the rest of the street (`valencia/shopfront.ts`), so what is known
 * here is only where the door is: in the city's own metres, checked by the test against the
 * houses the street is laid out with.
 */

export type EateryId = 'arizmendi' | 'dumpling-story' | 'garden-creamery';

interface Foot {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
}

/** The wall is that far behind the plane of the door, which hangs in the depth of the front. */
export const EATERY_DOOR_OUT_M = 0.12;

export const EATERIES: readonly {
  readonly id: EateryId;
  readonly name: string;
  readonly foot: Foot;
}[] = Object.freeze([
  Object.freeze({
    id: 'arizmendi',
    name: 'Arizmendi Bakery',
    foot: Object.freeze({ x: -145.97, z: 2934.64, headingRad: 1.648 }),
  }),
  Object.freeze({
    id: 'dumpling-story',
    name: 'Dumpling Story',
    foot: Object.freeze({ x: -227.02, z: 1888.83, headingRad: 1.648 }),
  }),
  Object.freeze({
    id: 'garden-creamery',
    name: 'Garden Creamery',
    foot: Object.freeze({ x: -107.65, z: 2254.23, headingRad: 0.077 }),
  }),
]);

export const isEatery = (id: string): id is EateryId => EATERIES.some((each) => each.id === id);
