import { BufferAttribute, BufferGeometry, Mesh } from 'three';
import { describe, expect, it } from 'vitest';

import { inPieces } from './pieces.js';

/** Four triangles in a row along x, ten metres apart. */
function row(): Mesh {
  const at: number[] = [];
  for (let i = 0; i < 4; i += 1) at.push(i * 10, 0, 0, i * 10 + 1, 0, 0, i * 10, 1, 0);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  const mesh = new Mesh(geometry);
  mesh.name = 'row';
  mesh.position.set(5, 0, 0);
  return mesh;
}

describe('a mesh in pieces', () => {
  it('draws every triangle once, each piece only round its own', () => {
    const pieces = inPieces(row(), (x) => (x < 15 ? 0 : 1));
    expect(pieces.map(({ name }) => name)).toEqual(['row-0', 'row-1']);
    const corners = pieces.flatMap(({ geometry }) => [...(geometry.index?.array ?? [])]);
    expect(corners).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(pieces.every(({ geometry }) => (geometry.boundingSphere?.radius ?? 99) < 6)).toBe(true);
    expect(pieces.every(({ position }) => position.x === 5)).toBe(true);
  });

  it('shares its corners, so that whatever moves them moves them in all pieces', () => {
    const whole = row();
    for (const { geometry } of inPieces(whole, (_x, _y, _z, triangle) => triangle % 2))
      expect(geometry.getAttribute('position')).toBe(whole.geometry.getAttribute('position'));
  });
});
