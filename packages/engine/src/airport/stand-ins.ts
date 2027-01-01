/** One of each way the airport is drawn that nothing in the city is, for behind the loading screen. */

import { Color, InstancedMesh, Matrix4, type Mesh } from 'three';

import type { MaterialRegistry } from '../render/materials.js';
import { Shape } from './shape.js';

/**
 * Many of one thing in the paint of the buildings, with a colour each and without: the trucks and
 * the suitcases. First drawn at the wheel on 101, the four shaders of the two were a frame of
 * 133 ms.
 */
export function airportStandIns(materials: MaterialRegistry): readonly Mesh[] {
  return [false, true].map((isColoured) => {
    const crumb = new Shape(0, 0, 0);
    crumb.tri([0, 0, 0], [0.1, 0, 0], [0, 0.1, 0], 0x808080);
    const many = new InstancedMesh(crumb.geometry(), materials.get('buildings'), 1);
    many.setMatrixAt(0, new Matrix4());
    if (isColoured) many.setColorAt(0, new Color(1, 1, 1));
    many.castShadow = true;
    return many;
  });
}
