import { BufferAttribute, BufferGeometry, Mesh } from 'three';

import type { WorldHost } from '../runtime/world-layer.js';

/**
 * See `WorldLayer.standIns`. The realistic look puts its own disc where the sun is, so the plain
 * one's material may never have been drawn by the time somebody looks through the telescope.
 */
export function eyepieceStandIn(materials: WorldHost['materials']): Mesh {
  const geometry = new BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(9), 3));
  }
  return new Mesh(geometry, materials.get('sun-disc'));
}
