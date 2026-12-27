import { BufferAttribute, BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';

import { SF_SURFACE } from '../render/sf-shader.js';
import { paintLayer } from './sf-surface.js';

function mesh(positions: number[], index: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Ten units along, twelve metres high, on ground that rises two metres from one end to the other. */
const wall = (): BufferGeometry =>
  mesh([0, 0, 0, 10, 0, 2, 10, 0, 12, 0, 0, 12], [0, 1, 2, 0, 2, 3]);

describe('paintLayer', () => {
  it('measures a wall on a slope the same from both of its triangles', () => {
    const geometry = wall();
    paintLayer('Areas:building', geometry, 0.8);
    const facade = geometry.getAttribute('facade');
    // Along, in metres and not model units, from the west end.
    expect([0, 1, 2, 3].map((vertex) => facade.getX(vertex))).toEqual([0, 800, 800, 0]);
    expect([0, 1, 2, 3].map((vertex) => facade.getY(vertex))).toEqual([800, 800, 800, 800]);
    expect([0, 1, 2, 3].map((vertex) => facade.getZ(vertex))).toEqual([1200, 1000, 0, 0]);
    // Storeys are counted from the higher end of the foot, wherever on the wall they are read.
    expect([0, 1, 2, 3].map((vertex) => facade.getW(vertex))).toEqual([1000, 1000, 1000, 1000]);
  });

  it('gives a roof, a street, a pavement and the land different surfaces or colours', () => {
    const flat = (): BufferGeometry => mesh([0, 0, 5, 10, 0, 5, 10, 10, 5], [0, 1, 2]);
    const looks = ['Areas:building', 'Ways:highway', 'Ways:footway', 'TOPO'].map((name) => {
      const geometry = flat();
      paintLayer(name, geometry);
      const color = geometry.getAttribute('color');
      return {
        kind: geometry.getAttribute('surface').getX(0),
        color: [color.getX(0), color.getY(0), color.getZ(0)].join(),
      };
    });
    expect(looks.map((look) => look.kind)).toEqual([
      SF_SURFACE.roof,
      SF_SURFACE.road,
      SF_SURFACE.ground,
      SF_SURFACE.ground,
    ]);
    expect(new Set(looks.map((look) => look.color)).size).toBe(4);
  });
});
