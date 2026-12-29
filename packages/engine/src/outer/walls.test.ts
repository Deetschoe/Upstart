import { BufferAttribute, BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';

import { SF_SURFACE } from '../render/sf-shader.js';
import { paintLayer } from '../world/sf-surface.js';
import { measureWalls, withoutWalls } from './walls.js';

/** One wall 6 m long on a slope: 10 m high at its west end and 8 m at its east end. */
function wall(): BufferGeometry {
  const geometry = new BufferGeometry();
  const corners = [0, 0, 0, 6, 0, 2, 6, 0, 10, 0, 0, 10];
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
  geometry.setAttribute(
    'normal',
    new BufferAttribute(new Float32Array([0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0]), 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  paintLayer('building', geometry);
  return geometry;
}

describe('measureWalls', () => {
  it('finds again what the painter had measured', () => {
    const geometry = wall();
    const surface = geometry.getAttribute('surface').array;
    const painted = geometry.getAttribute('facade').array as Uint16Array;
    const facade = withoutWalls(painted, surface);
    expect([...facade].every((value) => value === 0)).toBe(true);

    // The painter works with up as `z` and north as `y`, the game with up as `y`.
    const model = geometry.getAttribute('position');
    const positions = Int16Array.from({ length: 12 }, (_, at) => {
      const vertex = Math.floor(at / 3);
      const metres = [model.getX(vertex), model.getZ(vertex), -model.getY(vertex)][at % 3]!;
      return metres * 32;
    });
    const indices = geometry.getIndex()!.array;
    measureWalls({ indices, positions, stepM: 1 / 32, surface, facade });
    expect([...facade]).toEqual([...painted]);
  });

  it('keeps what lawns and paving have there', () => {
    expect([...withoutWalls(new Uint16Array([1, 2, 3, 4]), [SF_SURFACE.ground, 0, 0, 0])]).toEqual([
      1, 2, 3, 4,
    ]);
  });
});
