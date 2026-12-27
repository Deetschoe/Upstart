import { describe, expect, it } from 'vitest';
import { modelId } from '@grandfun/shared';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import {
  STREET_TREE_MODEL_ID,
  createStreetTreeGeometry,
  createTileModelLibrary,
} from './tile-models.js';

/** Three dispatches a `dispose` event; it is the only observable side effect of freeing. */
function watchDispose(geometry: BufferGeometry): () => boolean {
  let disposed = false;
  geometry.addEventListener('dispose', () => {
    disposed = true;
  });
  return () => disposed;
}

describe('createStreetTreeGeometry', () => {
  it('is fifty-four triangles', () => {
    // Not a stylistic choice: the bake stands 1,822 trees and most can be in one view, so
    // every triangle spent on one tree costs about that many against a 350,000 budget.
    // A change that pushes this number up needs to have done that arithmetic.
    const geometry = createStreetTreeGeometry();

    expect(geometry.getAttribute('position').count).toBe(162);
    expect(geometry.getIndex()).toBeNull();
  });

  it('carries the attributes a vertex-coloured Lambert material needs', () => {
    const geometry = createStreetTreeGeometry();

    expect(geometry.getAttribute('normal').count).toBe(162);
    expect(geometry.getAttribute('color').count).toBe(162);
    // No uv, and there had better not be: tile geometry has no textures at all.
    expect(geometry.getAttribute('uv')).toBeUndefined();
  });

  it('sways at the crown and not at the pavement', () => {
    const geometry = createStreetTreeGeometry();
    const position = geometry.getAttribute('position');
    const sway = geometry.getAttribute('sway');

    for (let vertex = 0; vertex < position.count; vertex += 1) {
      expect(sway.getX(vertex)).toBeLessThanOrEqual(1);
      if (position.getY(vertex) === 0) {
        // Below zero: it stands still, and still dissolves in front of the camera.
        expect(sway.getX(vertex)).toBe(-1);
      }
    }
    expect(Math.max(...(sway.array as Float32Array))).toBeGreaterThan(0.8);
  });

  it('stands on the pavement with +y up', () => {
    const geometry = createStreetTreeGeometry();
    const box = geometry.boundingBox;

    // The trunk starts at the origin, so a placement's y is the ground under the tree
    // rather than the tree's centre.
    expect(box?.min.y).toBe(0);
    // ~5.2 m at scale 1: a street tree, not a redwood and not a shrub.
    expect(box?.max.y).toBeGreaterThan(4.5);
    expect(box?.max.y).toBeLessThan(6.5);
  });

  it('has unit normals on every face', () => {
    // A degenerate face writes NaN normals, and one NaN normal blackens the whole
    // instanced draw rather than the triangle that caused it.
    const normals = createStreetTreeGeometry().getAttribute('normal');

    for (let vertex = 0; vertex < normals.count; vertex += 1) {
      const length = Math.hypot(normals.getX(vertex), normals.getY(vertex), normals.getZ(vertex));
      expect(length).toBeCloseTo(1, 6);
    }
  });

  it('precomputes its bounds', () => {
    // `InstancedMesh.computeBoundingSphere` reads these once per tile, per model. Leaving
    // them null makes every tile walk the vertex buffer again.
    const geometry = createStreetTreeGeometry();

    expect(geometry.boundingBox).not.toBeNull();
    expect(geometry.boundingSphere).not.toBeNull();
  });

  it('returns a fresh geometry each call', () => {
    expect(createStreetTreeGeometry()).not.toBe(createStreetTreeGeometry());
  });
});

describe('createTileModelLibrary', () => {
  it('serves the model id this bake places', () => {
    // The manifests in `mission16th` name `mdl_streettree`; a rename on either side turns
    // 1,825 trees into a silent absence.
    expect(STREET_TREE_MODEL_ID).toBe('mdl_streettree');
    expect(createTileModelLibrary().geometry(STREET_TREE_MODEL_ID)).not.toBeNull();
  });

  it('hands every tile the same geometry object', () => {
    // The whole point of bucket 2. Two tiles that each built their own tree would cost two
    // vertex buffers and could not share a draw call within a tile either.
    const library = createTileModelLibrary();

    expect(library.geometry(STREET_TREE_MODEL_ID)).toBe(library.geometry(STREET_TREE_MODEL_ID));
  });

  it('returns null for a model it has no art for', () => {
    // Not an error: a bake may name props whose art ships later, and a missing bench is
    // not a reason to fail the tile it stands on.
    expect(createTileModelLibrary().geometry(modelId('parkbench'))).toBeNull();
  });

  it('prefers an override to the built-in tree', () => {
    const replacement = new BufferGeometry();
    const library = createTileModelLibrary(new Map([[STREET_TREE_MODEL_ID, replacement]]));

    expect(library.geometry(STREET_TREE_MODEL_ID)).toBe(replacement);
  });

  it('disposes what it built and nothing it was given', () => {
    const replacement = new BufferGeometry();
    replacement.setAttribute('position', new Float32BufferAttribute([0, 0, 0], 3));
    const overrideDisposed = watchDispose(replacement);

    const library = createTileModelLibrary(new Map([[modelId('parkbench'), replacement]]));
    const tree = library.geometry(STREET_TREE_MODEL_ID);
    if (tree === null) {
      throw new Error('Expected the library to build its own street tree');
    }
    const treeDisposed = watchDispose(tree);
    expect(library.geometry(modelId('parkbench'))).toBe(replacement);

    library.dispose();

    expect(treeDisposed()).toBe(true);
    // Whoever built the override owns it — the editor's model palette outlives the
    // streamer, and disposing its geometry would blank the palette on a teardown.
    expect(overrideDisposed()).toBe(false);
  });

  it('rebuilds after a dispose rather than serving a freed geometry', () => {
    const library = createTileModelLibrary();
    const first = library.geometry(STREET_TREE_MODEL_ID);
    library.dispose();
    const second = library.geometry(STREET_TREE_MODEL_ID);

    expect(second).not.toBeNull();
    expect(second).not.toBe(first);
  });
});
