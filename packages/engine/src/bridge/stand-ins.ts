/** One of each way the bridge is drawn, to be drawn once behind the loading screen. */

import { BufferAttribute, BufferGeometry, Color, InstancedMesh, Matrix4, Mesh } from 'three';

import type { MaterialRegistry } from '../render/materials.js';

function chip(ink: 3 | 4, hasNormals: boolean): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([0, 0, 0, 0.1, 0, 0, 0, 0.1, 0]), 3),
  );
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(3 * ink).fill(0.5), ink));
  if (hasNormals) {
    geometry.setAttribute(
      'normal',
      new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3),
    );
  }
  geometry.setIndex([0, 1, 2]);
  return geometry;
}

export function bridgeStandIns(materials: MaterialRegistry): readonly Mesh[] {
  const paint = materials.get('landmarks');
  const many = new InstancedMesh(chip(3, false), paint, 1);
  many.setMatrixAt(0, new Matrix4());
  many.setColorAt(0, new Color(1, 1, 1));
  return [true, false]
    .map((receiveShadow) => {
      const mesh = new Mesh(chip(3, false), paint);
      mesh.receiveShadow = receiveShadow;
      return mesh;
    })
    .concat(many, new Mesh(chip(4, true), materials.get('tyre-smoke')));
}
