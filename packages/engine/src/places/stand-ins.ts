/** Small shapes that wear the materials of rooms and shopfronts before there is one to see. */

import { Mesh, type Material } from 'three';

import { PlaceBuilder } from './place-builder.js';
import { MONO } from './cafe-art.js';
import { HAND, SANS, SERIF, write } from './sheet.js';

/** Every handwriting a sign is painted in, in the weights it is painted in. */
const HANDS = Object.freeze([
  `600 13px ${SANS}`,
  `700 13px ${SANS}`,
  `700 50px ${SANS}`,
  `700 50px ${HAND}`,
  `700 50px ${SERIF}`,
  `700 50px ${MONO}`,
]);

/**
 * One in the street, where the city's shadow falls on it, and one in a room, where it does not:
 * those are two shaders. Built the way the real ones are, so that their data has the same shape.
 * Whatever casts a shadow of its own needs a third, for the picture from the sun.
 */
export function placeStandIns(materials: readonly Material[], castShadow = false): readonly Mesh[] {
  return materials.flatMap((material) =>
    [true, false].map((receiveShadow) => {
      const builder = new PlaceBuilder();
      builder.box(0, 0, 0, 0.1, 0.1, 0.1, {});
      const mesh = new Mesh(builder.build(), material);
      mesh.receiveShadow = receiveShadow;
      mesh.castShadow = castShadow;
      return mesh;
    }),
  );
}

/** The first word in a font waits about 10 ms for the system to find it. Not next to a café. */
export function findFonts(): void {
  const brush = document.createElement('canvas').getContext('2d');
  if (brush === null) return;
  for (const font of HANDS) write(brush, 'Aa', 0, 0, { font, colour: '#000' });
}
