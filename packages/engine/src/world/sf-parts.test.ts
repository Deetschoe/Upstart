import { BufferAttribute, BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';

import { SF_SURFACE } from '../render/sf-shader.js';
import { SF_PARTS, markParts, sortByPart } from './sf-parts.js';

const WALL = SF_SURFACE.home;
const ROAD = SF_SURFACE.road;
const GLASS = 11;

/** One triangle for each kind, with corners of its own. */
function faces(kinds: readonly number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  const corners = kinds.length * 3;
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(corners * 3), 3));
  const surface = kinds.flatMap((kind) => [0, 1, 2].flatMap(() => [kind, 0, 0, 0]));
  geometry.setAttribute('surface', new BufferAttribute(new Uint8Array(surface), 4));
  geometry.setIndex(Array.from({ length: corners }, (_, i) => i));
  return geometry;
}

function list(geometry: BufferGeometry): number[] {
  return [...(geometry.getIndex()?.array ?? [])];
}

describe('the parts of a square', () => {
  it('come one after the other with every triangle still there', () => {
    const square = faces([ROAD, WALL, GLASS, WALL, ROAD]);
    sortByPart(square);
    expect(list(square)).toEqual([3, 4, 5, 9, 10, 11, 6, 7, 8, 0, 1, 2, 12, 13, 14]);
    expect(square.groups.map((g) => [SF_PARTS[g.materialIndex ?? -1], g.start, g.count])).toEqual([
      ['houses', 0, 6],
      ['landmarks', 6, 3],
      ['streets', 9, 6],
    ]);
  });

  it('draws a pavement with its street and not with the gardens', () => {
    const square = faces([SF_SURFACE.ground, SF_SURFACE.ground]);
    const facade = new Uint16Array(24);
    for (let corner = 0; corner < 3; corner += 1) {
      facade[corner * 4 + 3] = 2648;
    }
    square.setAttribute('facade', new BufferAttribute(facade, 4));
    sortByPart(square);
    expect(square.groups.map((g) => [SF_PARTS[g.materialIndex ?? -1], g.count])).toEqual([
      ['streets', 3],
      ['land', 3],
    ]);
  });

  it('takes no draw call for a part that is not there', () => {
    const square = faces([ROAD, WALL]);
    sortByPart(square);
    expect(square.groups).toHaveLength(2);
  });

  it('are found again in a shorter list', () => {
    const square = faces([WALL, WALL, ROAD]);
    sortByPart(square);
    square.setIndex([3, 4, 5, 6, 7, 8]);
    markParts(square);
    expect(square.groups).toEqual([
      { start: 0, count: 3, materialIndex: 0 },
      { start: 3, count: 3, materialIndex: 2 },
    ]);
  });

  it('are one for a distant square, and stay one in its shorter lists', () => {
    const square = faces([WALL, ROAD, WALL]);
    sortByPart(square, 'far');
    expect(square.groups).toEqual([
      { start: 0, count: 9, materialIndex: SF_PARTS.indexOf('distant') },
    ]);
  });

  it('keep the windows of a square half a kilometre off, and draw its ground in one go', () => {
    const square = faces([ROAD, WALL, SF_SURFACE.ground, GLASS]);
    sortByPart(square, 'middle');
    expect(square.groups.map((g) => [SF_PARTS[g.materialIndex ?? -1], g.count])).toEqual([
      ['houses', 3],
      ['landmarks', 3],
      ['distant', 6],
    ]);
  });

  it('draws a mesh with no list and no surfaces whole', () => {
    const plain = new BufferGeometry();
    plain.setAttribute('position', new BufferAttribute(new Float32Array(18), 3));
    sortByPart(plain);
    expect(list(plain)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(plain.groups).toEqual([{ start: 0, count: 6, materialIndex: 0 }]);
  });
});
