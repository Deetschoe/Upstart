import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import {
  BoxGeometry,
  BufferAttribute,
  Group,
  Mesh,
  PlaneGeometry,
  type BufferGeometry,
} from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { SF_SURFACE } from '../render/sf-shader.js';
import {
  SF_CHUNK_M,
  SF_GRID_M,
  SF_LODS,
  cutSfChunks,
  type SfChunk,
  type SfPart,
} from './sf-chunks.js';
import { paintLayer } from './sf-surface.js';

const STEPS = 20;
/** Land without a hill in it, so that all but its edge can go. */
function land(): Mesh<BufferGeometry> {
  // Every triangle with corners of its own, as `cutLand` leaves them.
  const geometry = new PlaneGeometry(SF_CHUNK_M - 2, SF_CHUNK_M - 2, STEPS, STEPS)
    .translate(SF_CHUNK_M / 2, SF_CHUNK_M / 2, 0)
    .toNonIndexed();
  const { count } = geometry.getAttribute('position');
  const surface = new Uint8Array(count * 4);
  for (let vertex = 0; vertex < count; vertex++) {
    surface[vertex * 4] = SF_SURFACE.grass;
  }
  geometry.setAttribute('surface', new BufferAttribute(surface, 4));
  const mesh = new Mesh<BufferGeometry>(geometry);
  mesh.name = 'EXPORT_GOOGLE_SAT_WM:topo';
  return mesh;
}

/** A house as the model has one: a box with its foot on the ground, up being `z`. */
function house(x: number, y: number, wide: number, high: number): Mesh<BufferGeometry> {
  const geometry = new BoxGeometry(wide, wide, high).translate(x, y, high / 2);
  const mesh = new Mesh<BufferGeometry>(geometry);
  mesh.name = 'Areas:building';
  paintLayer(mesh.name, geometry);
  return mesh;
}

const trianglesOf = (part: SfPart): number => part.indices.length / 3;

function kindsOf(part: SfPart): Set<number> {
  const surface = part.attributes.get('surface');
  return new Set(
    [...part.indices].map((vertex) => surface?.array[vertex * (surface.size || 1)] ?? -1),
  );
}

/** The points of the land that are on the edge of the square, in steps of the grid. */
function edgeOf(part: SfPart): Set<string> {
  const position = part.attributes.get('position')?.array ?? new Int16Array(0);
  const edge = (SF_CHUNK_M / 2 - 1) / SF_GRID_M;
  const points = new Set<string>();
  for (const vertex of part.indices) {
    const [x = 0, , z = 0] = position.subarray(vertex * 3, vertex * 3 + 3);
    if (Math.abs(x) === edge || Math.abs(z) === edge) {
      points.add(`${String(x)},${String(z)}`);
    }
  }
  return points;
}

describe('cutSfChunks', () => {
  let chunks: SfChunk[] = [];
  beforeAll(async () => {
    await MeshoptSimplifier.ready;
    const root = new Group();
    // The model's north is `y`, and the engine's is `-z`.
    root.rotation.x = -Math.PI / 2;
    root.add(land());
    root.add(house(100, 100, 20, 12), house(300, 300, 20, 30), house(400, 100, 7, 4));
    chunks = cutSfChunks(
      root,
      (indices, positions, errorM, keepEdge) =>
        MeshoptSimplifier.simplify(
          indices,
          positions,
          3,
          0,
          errorM,
          keepEdge ? ['ErrorAbsolute', 'LockBorder'] : ['ErrorAbsolute'],
        )[0],
    );
  });

  it('makes one square of what is in one, true and once for every distance', () => {
    expect(chunks.map(({ name }) => name)).toEqual(['0_-1']);
    expect(chunks[0]?.levels).toHaveLength(1 + SF_LODS.length);
  });

  it('leaves out more the further off it is seen from', () => {
    const [near = 0, ...copies] = (chunks[0]?.levels ?? []).map(trianglesOf);
    let before = near;
    for (const copy of copies) {
      expect(copy).toBeLessThan(before);
      before = copy;
    }
  });

  it('keeps the edge of the land where the next square has it, and the grass on it', () => {
    const [near, ...copies] = chunks[0]?.levels ?? [];
    expect(near).toBeDefined();
    const edge = edgeOf(near!);
    expect(edge.size).toBe(STEPS * 4);
    for (const copy of copies) {
      expect(edgeOf(copy)).toEqual(edge);
      expect(kindsOf(copy)).toContain(SF_SURFACE.grass);
    }
  });

  it('lifts the streets of each copy by more than its land may have risen into them', () => {
    for (const { liftM, landErrorM, roadErrorM } of SF_LODS) {
      expect(liftM).toBeGreaterThanOrEqual(landErrorM + roadErrorM);
    }
  });
});
