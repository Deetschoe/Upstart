/**
 * The market hall in metres: x along the nave, z from the street through to the water. The nave
 * is as long and as high as it feels in the real one, with the shops behind arches on both sides
 * and a way through in the middle.
 */

export const NAVE = Object.freeze({
  /** One arch and the pier beside it. */
  bay: 6.4,
  /** An odd number, so that the way through is in the middle. */
  bays: 21,
  /** The two walls the nave runs between, and the outer walls behind the shops. */
  near: 9,
  far: 23,
  deep: 32,
  /** Undersides of the arches, the floor of the gallery, the eaves and the ridge. */
  spring: 3.1,
  rise: 1.5,
  gallery: 5.5,
  eaves: 11.6,
  ridge: 15.4,
  /** How far the wall above stands back behind the rail of the gallery. */
  back: 2.1,
});
export const HALF_LONG = (NAVE.bay * NAVE.bays) / 2;
/** Half as wide as the way through between the shops. */
export const WAY_HALF = 2.5;
